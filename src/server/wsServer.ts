import crypto from 'node:crypto';
import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientToServerMessage, ServerToClientMessage } from '../game/onlineTypes';
import type { BotQuipPayload } from '../game/types';
import type { AccountStore } from './accountStore';
import { extractAuthTokenFromRequest, type AuthTokenClaims } from './authService';
import { OnlineRoomManager } from './roomManager';
import {
  createFixedWindowIpLimiter,
  extractClientIp,
  isAllowedWebSocketOrigin,
} from './wsSecurity';

const MAX_WS_PAYLOAD_BYTES = 32 * 1024;
const DEFAULT_MAX_WS_CLIENTS = 512;
const DEFAULT_MAX_WS_CLIENTS_PER_IP = 12;
const DEFAULT_RATE_LIMIT_MAX_MESSAGES = 40;
const DEFAULT_RTC_RATE_LIMIT_MAX_MESSAGES = 120;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 5000;
const DEFAULT_CREATE_ROOM_RATE_LIMIT_MAX = 6;
const DEFAULT_CREATE_ROOM_RATE_LIMIT_WINDOW_MS = 60_000;

interface TrackedSocket extends WebSocket {
  isAlive?: boolean;
  clientId?: string;
}

interface UpgradeClientMeta {
  ip: string;
  cookieAuthToken: string | null;
}

export interface MultiplayerWsServerHandle {
  roomManager: OnlineRoomManager;
  wss: WebSocketServer;
  close: () => Promise<void>;
}

function sendSafe(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

export function attachMultiplayerWebSocketServer(
  httpServer: http.Server,
  options: {
    generateBotQuip?: (payload: BotQuipPayload) => Promise<string | null>;
    timingScale?: number;
    maxClients?: number;
    maxClientsPerIp?: number;
    allowedOrigins?: string[];
    trustProxy?: boolean;
    createRoomRateLimitMax?: number;
    createRoomRateLimitWindowMs?: number;
    rateLimitMaxMessages?: number;
    rtcRateLimitMaxMessages?: number;
    rateLimitWindowMs?: number;
    accountStore?: AccountStore;
    verifyAuthToken?: (token: string) => AuthTokenClaims | null;
  } = {}
): MultiplayerWsServerHandle {
  const clients = new Map<string, TrackedSocket>();
  const connectionsByIp = new Map<string, number>();
  const upgradeMetaByReq = new WeakMap<http.IncomingMessage, UpgradeClientMeta>();
  const maxClients = options.maxClients ?? DEFAULT_MAX_WS_CLIENTS;
  const maxClientsPerIp = options.maxClientsPerIp ?? DEFAULT_MAX_WS_CLIENTS_PER_IP;
  const trustProxy =
    options.trustProxy ??
    (process.env.NODE_ENV === 'production' ||
      process.env.TRUST_PROXY === '1' ||
      process.env.TRUST_PROXY === 'true');
  const rateLimitMaxMessages = options.rateLimitMaxMessages ?? DEFAULT_RATE_LIMIT_MAX_MESSAGES;
  const rtcRateLimitMaxMessages =
    options.rtcRateLimitMaxMessages ?? DEFAULT_RTC_RATE_LIMIT_MAX_MESSAGES;
  const rateLimitWindowMs = options.rateLimitWindowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS;
  const checkCreateRoomLimit = createFixedWindowIpLimiter(
    options.createRoomRateLimitMax ?? DEFAULT_CREATE_ROOM_RATE_LIMIT_MAX,
    options.createRoomRateLimitWindowMs ?? DEFAULT_CREATE_ROOM_RATE_LIMIT_WINDOW_MS
  );

  const roomManager = new OnlineRoomManager(
    (clientId, msg: ServerToClientMessage) => {
      const ws = clients.get(clientId);
      if (ws) {
        sendSafe(ws, msg);
      }
    },
    {
      generateBotQuip: options.generateBotQuip,
      timingScale: options.timingScale,
      accountStore: options.accountStore,
      verifyAuthToken: options.verifyAuthToken,
    }
  );

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  const onUpgrade = (req: http.IncomingMessage, socket: import('node:stream').Duplex, head: Buffer) => {
    let pathname = '/';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      pathname = '/';
    }
    if (pathname !== '/ws') {
      // Leave non-/ws upgrades untouched (e.g. Vite HMR WebSocket in dev)
      return;
    }

    if (!isAllowedWebSocketOrigin(req, { allowedOrigins: options.allowedOrigins })) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const clientIp = extractClientIp(req, trustProxy);
    if ((connectionsByIp.get(clientIp) ?? 0) >= maxClientsPerIp) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    upgradeMetaByReq.set(req, {
      ip: clientIp,
      cookieAuthToken: extractAuthTokenFromRequest(req),
    });

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  };

  httpServer.on('upgrade', onUpgrade);

  wss.on('connection', (rawWs: WebSocket, req?: http.IncomingMessage) => {
    const ws = rawWs as TrackedSocket;
    if (clients.size >= maxClients) {
      sendSafe(ws, {
        type: 'ERROR',
        code: 'SERVER_BUSY',
        message: 'Máy chủ đang quá tải kết nối. Vui lòng thử lại sau.',
      });
      ws.close(1013, 'Server busy');
      return;
    }

    const meta = (req ? upgradeMetaByReq.get(req) : undefined) ?? {
      ip: req ? extractClientIp(req, trustProxy) : 'unknown',
      cookieAuthToken: req ? extractAuthTokenFromRequest(req) : null,
    };
    const clientIp = meta.ip;
    connectionsByIp.set(clientIp, (connectionsByIp.get(clientIp) ?? 0) + 1);

    const clientId = crypto.randomUUID();
    ws.clientId = clientId;
    ws.isAlive = true;
    clients.set(clientId, ws);
    roomManager.registerClientConnection(clientId, meta);

    const msgTimestamps: number[] = [];
    const rtcMsgTimestamps: number[] = [];
    let rateViolations = 0;
    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      clients.delete(clientId);
      const curCount = connectionsByIp.get(clientIp) ?? 0;
      if (curCount <= 1) {
        connectionsByIp.delete(clientIp);
      } else {
        connectionsByIp.set(clientIp, curCount - 1);
      }
      roomManager.unregisterClientConnection(clientId);
      roomManager.handleDisconnect(clientId);
    };

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (data) => {
      const now = Date.now();

      let parsed: unknown = null;
      let parseError = false;
      try {
        parsed = JSON.parse(String(data));
      } catch {
        parseError = true;
      }

      const isValidEnvelope =
        !parseError &&
        Boolean(parsed) &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        typeof (parsed as { type?: unknown }).type === 'string';

      // Check RTC_SIGNAL before mutating the gameplay bucket so trickle ICE bursts cannot drop game messages.
      const isRtcSignal = isValidEnvelope && (parsed as { type: string }).type === 'RTC_SIGNAL';
      const timestamps = isRtcSignal ? rtcMsgTimestamps : msgTimestamps;
      const bucketMax = isRtcSignal ? rtcRateLimitMaxMessages : rateLimitMaxMessages;

      while (timestamps.length > 0 && now - timestamps[0] >= rateLimitWindowMs) {
        timestamps.shift();
      }
      if (timestamps.length >= bucketMax) {
        rateViolations += 1;
        sendSafe(ws, {
          type: 'ERROR',
          code: 'RATE_LIMITED',
          message: 'Bạn gửi thao tác quá nhanh. Vui lòng chậm lại.',
        });
        if (rateViolations >= 5) {
          ws.close(1008, 'Rate limit exceeded');
        }
        return;
      }
      timestamps.push(now);

      if (parseError) {
        sendSafe(ws, {
          type: 'ERROR',
          code: 'BAD_JSON',
          message: 'Dữ liệu gửi lên không hợp lệ.',
        });
        return;
      }

      if (!isValidEnvelope) {
        sendSafe(ws, {
          type: 'ERROR',
          code: 'BAD_MESSAGE',
          message: 'Định dạng thông điệp không hợp lệ.',
        });
        return;
      }

      const envelope = parsed as ClientToServerMessage;
      if (envelope.type === 'CREATE_ROOM' && !checkCreateRoomLimit(clientIp, now)) {
        sendSafe(ws, {
          type: 'ERROR',
          code: 'RATE_LIMITED',
          message: 'Bạn tạo phòng quá nhanh. Vui lòng thử lại sau ít phút.',
        });
        return;
      }

      try {
        roomManager.handleClientMessage(clientId, envelope);
      } catch {
        sendSafe(ws, {
          type: 'ERROR',
          code: 'BAD_MESSAGE',
          message: 'Không thể xử lý yêu cầu.',
        });
      }
    });

    ws.on('close', cleanup);
    ws.on('error', cleanup);
  });

  const keepalive = setInterval(() => {
    for (const ws of clients.values()) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      if (ws.readyState === WebSocket.OPEN) {
        ws.ping();
      }
    }
  }, 25_000);

  const close = async () => {
    clearInterval(keepalive);
    httpServer.off('upgrade', onUpgrade);
    roomManager.dispose();
    for (const ws of clients.values()) {
      ws.terminate();
    }
    clients.clear();
    await new Promise<void>((resolve) => {
      wss.close(() => resolve());
    });
  };

  return { roomManager, wss, close };
}
