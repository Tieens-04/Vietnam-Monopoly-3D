import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { WebSocket } from 'ws';
import type { ServerToClientMessage } from '../game/onlineTypes';
import { createAppServer } from './appServer';
import { OnlineRoomManager } from './roomManager';

async function startServer(options: Parameters<typeof createAppServer>[0] = {}) {
  const created = await createAppServer({
    enableVite: false,
    ...options,
  });
  await new Promise<void>((resolve) => {
    created.httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = created.httpServer.address();
  assert.ok(addr && typeof addr === 'object');
  return {
    ...created,
    baseUrl: `http://127.0.0.1:${addr.port}`,
    wsUrl: `ws://127.0.0.1:${addr.port}/ws`,
  };
}

function connectWsClient(
  url: string,
  headers?: Record<string, string>
): Promise<{
  ws: WebSocket;
  inbox: ServerToClientMessage[];
  send: (msg: unknown) => void;
  waitFor: (predicate: (msg: ServerToClientMessage) => boolean, timeoutMs?: number) => Promise<ServerToClientMessage>;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, headers ? { headers } : undefined);
    const inbox: ServerToClientMessage[] = [];
    const waiters: Array<{
      predicate: (msg: ServerToClientMessage) => boolean;
      resolve: (msg: ServerToClientMessage) => void;
    }> = [];

    ws.on('message', (raw) => {
      const parsed = JSON.parse(raw.toString()) as ServerToClientMessage;
      inbox.push(parsed);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].predicate(parsed)) {
          const [w] = waiters.splice(i, 1);
          w.resolve(parsed);
        }
      }
    });
    ws.on('unexpected-response', (_req, res) => {
      reject(new Error(`HTTP_${res.statusCode ?? 0}`));
    });
    ws.on('error', reject);
    ws.on('open', () => {
      resolve({
        ws,
        inbox,
        send: (msg: unknown) => ws.send(JSON.stringify(msg)),
        waitFor: (predicate, timeoutMs = 4000) => {
          const found = inbox.find(predicate);
          if (found) return Promise.resolve(found);
          return new Promise((res, rej) => {
            const timer = setTimeout(
              () => rej(new Error('Timed out waiting for WebSocket message')),
              timeoutMs
            );
            waiters.push({
              predicate,
              resolve: (msg) => {
                clearTimeout(timer);
                res(msg);
              },
            });
          });
        },
      });
    });
  });
}

test('Static assets return 404 before SPA catch-all and SW validates static asset MIME/status', async () => {
  const srv = await startServer();
  try {
    for (const assetPath of ['/assets/missing-chunk.js', '/assets/models/missing.glb', '/assets/missing.css']) {
      const res = await fetch(`${srv.baseUrl}${assetPath}`);
      assert.equal(res.status, 404, `${assetPath} must return 404, not SPA index.html`);
      const body = await res.text();
      assert.doesNotMatch(body, /<!doctype html/i);
    }

    const distIndex = path.resolve(process.cwd(), 'dist', 'index.html');
    if (fs.existsSync(distIndex)) {
      const spaRes = await fetch(`${srv.baseUrl}/lobby`);
      assert.equal(spaRes.status, 200);
      assert.match(spaRes.headers.get('content-type') || '', /text\/html/);
    }
  } finally {
    await srv.close();
  }

  // Evaluate public/sw.js isValidStaticAssetResponse directly
  const swSource = fs.readFileSync(path.resolve(process.cwd(), 'public', 'sw.js'), 'utf8');
  const sandbox: Record<string, unknown> = {
    self: {
      location: { origin: 'https://game.example' },
      addEventListener: () => {},
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches: {
      open: async () => ({}),
      keys: async () => [],
      delete: async () => true,
      match: async () => undefined,
    },
    URL,
    Response,
  };
  vm.runInNewContext(swSource, sandbox);
  const isValid = sandbox.isValidStaticAssetResponse as (
    url: URL,
    res: { status: number; type?: string; headers?: { get: (k: string) => string | null } } | null
  ) => boolean;

  assert.equal(
    isValid(new URL('https://game.example/assets/app.js'), {
      status: 404,
      type: 'basic',
      headers: new Headers({ 'content-type': 'application/javascript' }),
    }),
    false
  );
  assert.equal(
    isValid(new URL('https://game.example/assets/app.js'), {
      status: 200,
      type: 'opaque',
      headers: new Headers({ 'content-type': 'application/javascript' }),
    }),
    false
  );
  assert.equal(
    isValid(new URL('https://game.example/assets/models/pawn_car.glb'), {
      status: 200,
      type: 'basic',
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
    }),
    false
  );
  assert.equal(
    isValid(new URL('https://game.example/assets/app.js'), {
      status: 200,
      type: 'basic',
      headers: new Headers({ 'content-type': 'application/javascript; charset=utf-8' }),
    }),
    true
  );
  assert.equal(
    isValid(new URL('https://game.example/index.html'), {
      status: 200,
      type: 'basic',
      headers: new Headers({ 'content-type': 'text/html' }),
    }),
    true
  );
});

test('WebSocket enforces Origin 403, per-IP connection cap 429, and CREATE_ROOM rate limit', async () => {
  const srv = await startServer({
    wsMaxClientsPerIp: 2,
    wsCreateRoomRateLimitMax: 2,
    wsCreateRoomRateLimitWindowMs: 60_000,
    wsAllowedOrigins: ['http://127.0.0.1'],
  });
  const openSockets: WebSocket[] = [];
  try {
    await assert.rejects(
      () => connectWsClient(srv.wsUrl, { Origin: 'https://evil-attacker.example' }),
      /HTTP_403/
    );

    const c1 = await connectWsClient(srv.wsUrl);
    openSockets.push(c1.ws);
    const c2 = await connectWsClient(srv.wsUrl);
    openSockets.push(c2.ws);

    await assert.rejects(() => connectWsClient(srv.wsUrl), /HTTP_429/);

    c1.send({ type: 'CREATE_ROOM', playerName: 'P1', tokenType: 'car', maxPlayers: 2, startingCash: 2_000_000, fillBots: true });
    await c1.waitFor((m) => m.type === 'ROOM_JOINED');

    c1.send({ type: 'CREATE_ROOM', playerName: 'P1', tokenType: 'car', maxPlayers: 2, startingCash: 2_000_000, fillBots: true });
    await c1.waitFor((m) => m.type === 'ROOM_JOINED', 4000);

    c1.send({ type: 'CREATE_ROOM', playerName: 'P1', tokenType: 'car', maxPlayers: 2, startingCash: 2_000_000, fillBots: true });
    const rateErr = await c1.waitFor((m) => m.type === 'ERROR');
    assert.equal(rateErr.type, 'ERROR');
    if (rateErr.type === 'ERROR') {
      assert.equal(rateErr.code, 'RATE_LIMITED');
    }
  } finally {
    for (const s of openSockets) {
      s.terminate();
    }
    await srv.close();
  }
});

test('OnlineRoomManager evicts idle rooms after TTL with ROOM_EXPIRED', async () => {
  const inbox = new Map<string, ServerToClientMessage[]>();
  const manager = new OnlineRoomManager(
    (clientId, msg) => {
      const arr = inbox.get(clientId) ?? [];
      arr.push(msg);
      inbox.set(clientId, arr);
    },
    {
      timingScale: 0,
      enableTickInterval: false,
      maxLobbyIdleMs: 35,
      maxGameoverIdleMs: 35,
    }
  );

  try {
    manager.handleClientMessage('c1', {
      type: 'CREATE_ROOM',
      playerName: 'IdleHost',
      tokenType: 'car',
      maxPlayers: 2,
      startingCash: 2_000_000,
      fillBots: false,
    });
    assert.equal(manager.getActiveRoomCount(), 1);
    await new Promise((r) => setTimeout(r, 60));
    manager.tickOneSecond();
    assert.equal(manager.getActiveRoomCount(), 0);
    const msgs = inbox.get('c1') ?? [];
    assert.ok(msgs.some((m) => m.type === 'ERROR' && m.code === 'ROOM_EXPIRED'));
  } finally {
    manager.dispose();
  }
});

test('HttpOnly Cookie authenticates WS room join, blocks duplicate account seat, revokes on logout, and protects /api/rtc-config TURN access', async () => {
  const prevTurnUrls = process.env.TURN_URLS;
  const prevTurnUser = process.env.TURN_USERNAME;
  const prevTurnCred = process.env.TURN_CREDENTIAL;
  process.env.TURN_URLS = 'turn:turn.example.test:3478';
  process.env.TURN_USERNAME = 'u-test';
  process.env.TURN_CREDENTIAL = 'p-test';

  const srv = await startServer({
    rtcConfigRateLimitMax: 4,
    rtcConfigRateLimitWindowMs: 60_000,
  });
  const openSockets: WebSocket[] = [];
  try {
    // Anonymous /api/rtc-config -> STUN only (no TURN leakage)
    const anonRtc = await fetch(`${srv.baseUrl}/api/rtc-config`);
    assert.equal(anonRtc.status, 200);
    const anonJson = (await anonRtc.json()) as { iceServers: Array<{ urls: string | string[] }> };
    assert.equal(
      anonJson.iceServers.some((s) => String(s.urls).includes('turn:')),
      false
    );

    // Register user and capture HttpOnly cookie
    const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'cookie_typhu', password: 'password123' }),
    });
    assert.equal(regRes.status, 201);
    const setCookie = regRes.headers.get('set-cookie') || '';
    const cookiePair = setCookie.split(';')[0];
    assert.match(cookiePair, /^bt_auth_token=/);

    // WS1 authenticates solely via HttpOnly Cookie (no authToken field in CREATE_ROOM JSON)
    const ws1 = await connectWsClient(srv.wsUrl, { Cookie: cookiePair });
    openSockets.push(ws1.ws);
    ws1.send({
      type: 'CREATE_ROOM',
      playerName: 'ChuTich',
      tokenType: 'car',
      maxPlayers: 2,
      startingCash: 2_000_000,
      fillBots: false,
    });
    const joined1 = await ws1.waitFor((m) => m.type === 'ROOM_JOINED');
    assert.equal(joined1.type, 'ROOM_JOINED');
    if (joined1.type !== 'ROOM_JOINED') return;

    const hydratedSnap = await ws1.waitFor(
      (m) => m.type === 'ROOM_SNAPSHOT' && m.snapshot.seats[0]?.accountUsername === 'cookie_typhu'
    );
    assert.equal(hydratedSnap.type, 'ROOM_SNAPSHOT');

    // Valid room session headers grant TURN credentials on /api/rtc-config
    const authedRtc = await fetch(`${srv.baseUrl}/api/rtc-config`, {
      headers: {
        'x-bt-room-code': joined1.roomCode,
        'x-bt-session-token': joined1.sessionToken,
      },
    });
    assert.equal(authedRtc.status, 200);
    const authedRtcJson = (await authedRtc.json()) as { iceServers: Array<{ urls: string | string[] }> };
    assert.equal(
      authedRtcJson.iceServers.some((s) => String(s.urls).includes('turn:turn.example.test:3478')),
      true
    );

    // Next 2 calls consume limit=4; 5th hits 429
    await fetch(`${srv.baseUrl}/api/rtc-config`);
    await fetch(`${srv.baseUrl}/api/rtc-config`);
    const rateLimitedRtc = await fetch(`${srv.baseUrl}/api/rtc-config`);
    assert.equal(rateLimitedRtc.status, 429);

    // WS2 with the SAME cookie trying to take a 2nd human seat receives ACCOUNT_ALREADY_SEATED
    const ws2 = await connectWsClient(srv.wsUrl, { Cookie: cookiePair });
    openSockets.push(ws2.ws);
    ws2.send({
      type: 'JOIN_ROOM',
      roomCode: joined1.roomCode,
      playerName: 'CloneSeat',
    });
    const dupSeatErr = await ws2.waitFor((m) => m.type === 'ERROR');
    assert.equal(dupSeatErr.type, 'ERROR');
    if (dupSeatErr.type === 'ERROR') {
      assert.equal(dupSeatErr.code, 'ACCOUNT_ALREADY_SEATED');
    }

    // Logout bumps tokenVersion; hydrateParticipantAccount detects mismatch and clears accountUsername
    const logoutRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookiePair },
    });
    assert.equal(logoutRes.status, 200);

    const ws3 = await connectWsClient(srv.wsUrl, { Cookie: cookiePair });
    openSockets.push(ws3.ws);
    ws3.send({
      type: 'CREATE_ROOM',
      playerName: 'RevokedCookieUser',
      tokenType: 'yacht',
      maxPlayers: 2,
      startingCash: 2_000_000,
      fillBots: false,
    });
    await ws3.waitFor((m) => m.type === 'ROOM_JOINED');
    const revokedClearedSnap = await ws3.waitFor(
      (m) => m.type === 'ROOM_SNAPSHOT' && (m.snapshot.seats[0]?.accountUsername ?? null) === null
    );
    assert.equal(revokedClearedSnap.type, 'ROOM_SNAPSHOT');
    if (revokedClearedSnap.type === 'ROOM_SNAPSHOT') {
      assert.equal(revokedClearedSnap.snapshot.seats[0]?.accountUsername ?? null, null);
    }
  } finally {
    for (const s of openSockets) {
      s.terminate();
    }
    await srv.close();
    if (prevTurnUrls === undefined) delete process.env.TURN_URLS;
    else process.env.TURN_URLS = prevTurnUrls;
    if (prevTurnUser === undefined) delete process.env.TURN_USERNAME;
    else process.env.TURN_USERNAME = prevTurnUser;
    if (prevTurnCred === undefined) delete process.env.TURN_CREDENTIAL;
    else process.env.TURN_CREDENTIAL = prevTurnCred;
  }
});
