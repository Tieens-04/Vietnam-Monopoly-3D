import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { COSMETIC_CATALOG, type PlayerCosmeticLoadout } from '../game/cosmetics';
import type { BotQuipPayload } from '../game/types';
import { generateOfflineBotQuip } from '../game/visualTheme';
import {
  AccountStoreError,
  LocalFileAccountStore,
  createAccountStore,
  type AccountStore,
} from './accountStore';
import {
  AUTH_COOKIE_NAME,
  AUTH_TOKEN_TTL_MS,
  AuthBusyError,
  extractAuthTokenFromRequest,
  resolveAuthTokenSecret,
  signAuthToken,
  verifyAuthToken,
  type AuthTokenClaims,
} from './authService';
import { attachMultiplayerWebSocketServer, type MultiplayerWsServerHandle } from './wsServer';
import { resolveTrustProxyHops } from './wsSecurity';

interface BotQuipRequestBody {
  sessionId?: unknown;
  botId?: unknown;
  botName?: unknown;
  botPersona?: unknown;
  eventKind?: unknown;
  tileName?: unknown;
  amount?: unknown;
  botCashAfter?: unknown;
  extraContext?: unknown;
}

const BT_PROMPT_MULTIPLIER = 1;
const DEFAULT_BOT_QUIP_RATE_LIMIT_MAX = 20;
const DEFAULT_BOT_QUIP_RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_AUTH_RATE_LIMIT_MAX = 25;
const DEFAULT_AUTH_RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_ACCOUNT_API_RATE_LIMIT_MAX = 60;
const DEFAULT_ACCOUNT_API_RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_RTC_CONFIG_RATE_LIMIT_MAX = 12;
const DEFAULT_RTC_CONFIG_RATE_LIMIT_WINDOW_MS = 60_000;

function createIpRateLimiter(maxRequests: number, windowMs: number): (ip: string) => boolean {
  const timestampsByIp = new Map<string, number[]>();
  return (ip: string) => {
    const now = Date.now();
    const list = timestampsByIp.get(ip) ?? [];
    while (list.length > 0 && now - list[0] >= windowMs) {
      list.shift();
    }
    if (list.length >= maxRequests) {
      timestampsByIp.set(ip, list);
      return false;
    }
    list.push(now);
    timestampsByIp.set(ip, list);
    if (timestampsByIp.size > 1000) {
      for (const [k, ts] of timestampsByIp) {
        if (ts.length === 0 || now - ts[ts.length - 1] >= windowMs) {
          timestampsByIp.delete(k);
        }
      }
    }
    return true;
  };
}

function isHttpsRequest(req: Request): boolean {
  return (
    req.secure ||
    (Boolean(req.app?.get('trust proxy')) && req.headers['x-forwarded-proto'] === 'https')
  );
}

function setAuthCookie(req: Request, res: Response, token: string): void {
  const isSecure = isHttpsRequest(req);
  const maxAgeSec = Math.floor(AUTH_TOKEN_TTL_MS / 1000);
  const parts = [
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearAuthCookie(req: Request, res: Response): void {
  const isSecure = isHttpsRequest(req);
  const parts = [
    `${AUTH_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function handleAccountRouteError(res: Response, err: unknown): void {
  if (err instanceof AuthBusyError) {
    res.status(err.statusCode).json({ error: err.message, code: 'AUTH_BUSY' });
    return;
  }
  if (err instanceof AccountStoreError) {
    res.status(err.statusCode).json({ error: err.message, code: err.code });
    return;
  }
  res.status(500).json({ error: 'Đã có lỗi máy chủ khi xử lý tài khoản.' });
}

function sanitizePromptField(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ')
    .replace(/[`<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function isValidEventKind(
  val: unknown
): val is 'BUY_PRIME_LAND' | 'COLLECT_BIG_RENT' | 'PAY_PENALTY' {
  return (
    val === 'BUY_PRIME_LAND' ||
    val === 'COLLECT_BIG_RENT' ||
    val === 'PAY_PENALTY'
  );
}

function formatPromptCompact(rawDollars: number): string {
  const absScaled = Math.abs(rawDollars) * BT_PROMPT_MULTIPLIER;
  if (absScaled < 1000) return '0K';
  if (absScaled >= 1_000_000) {
    const millions = Math.round((absScaled / 1_000_000) * 100) / 100;
    return `${Number(millions.toFixed(2))}M`;
  }
  return `${Math.round(absScaled / 1000)}K`;
}

function formatPromptSpaced(rawDollars: number): string {
  const scaled = Math.round(rawDollars * BT_PROMPT_MULTIPLIER);
  if (scaled === 0) return '0';
  const sign = scaled < 0 ? '-' : '';
  const grouped = String(Math.abs(scaled)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${grouped}`;
}

const SYSTEM_INSTRUCTION = [
  'Bạn là AI nhập vai một tỷ phú đối thủ đang chơi Cờ Tỷ Phú Việt Nam 3D (luật Business Tour).',
  'Nhiệm vụ: Viết ĐÚNG 1 câu bình luận ngắn gọn bằng Tiếng Việt (từ 8 đến 20 từ, chỉ 1 câu duy nhất, không xuống dòng, không bọc dấu ngoặc kép, không dùng markdown hay hashtag).',
  'Tuyệt đối KHÔNG dùng ký hiệu đô la ($); nếu nhắc đến tiền hãy dùng đúng định dạng K hoặc M (ví dụ 600K, 1.2M).',
  'Câu nói phải thể hiện rõ cá tính riêng của Bot, nhắc khéo tới địa danh hoặc số tiền vừa xảy ra, hài hước, tự nhiên và dí dỏm đúng chất đại gia bất động sản.',
].join(' ');

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const missingErr = new Error(
      'Chưa tìm thấy GEMINI_API_KEY hợp lệ. Hãy kiểm tra khóa API trong bảng Settings > Secrets.'
    ) as Error & { statusCode?: number };
    missingErr.statusCode = 401;
    throw missingErr;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildEventPrompt(body: {
  botName: string;
  botPersona: string;
  eventKind: 'BUY_PRIME_LAND' | 'COLLECT_BIG_RENT' | 'PAY_PENALTY';
  tileName: string;
  amount: number;
  botCashAfter: number;
  extraContext: string;
}): string {
  const compactAmt = formatPromptCompact(body.amount);
  const spacedCash = formatPromptSpaced(body.botCashAfter);
  const eventDesc =
    body.eventKind === 'BUY_PRIME_LAND'
      ? `Vừa chốt mua thành công bất động sản "${body.tileName}" với mức chi ${compactAmt}.`
      : body.eventKind === 'COLLECT_BIG_RENT'
        ? `Vừa thu được khoản tiền thuê đậm ${compactAmt} tại "${body.tileName}".`
        : `Vừa bị trừ/phạt khoản tiền ${compactAmt} vì "${body.tileName}".`;

  return [
    `Tên Bot: ${body.botName}`,
    `Cá tính: ${body.botPersona}`,
    `Sự kiện vừa xảy ra: ${eventDesc}`,
    `Ngữ cảnh ván đấu: ${body.extraContext} Số dư tiền mặt còn lại của Bot: ${spacedCash}.`,
    'Hãy buông 1 câu bình luận hài hước đúng ngữ cảnh ngay lúc này:',
  ].join('\n');
}

function cleanQuipOutput(raw: string): string {
  return raw
    .replace(/^["'“”‘’\s]+|["'“”‘’\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const recentBotQuips = new Map<string, string>();
const MAX_RECENT_QUIPS = 200;

async function generateQuipWithRetry(prompt: string): Promise<string> {
  const ai = getGeminiClient();
  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; timeoutMs: number }> = [
    {
      model: 'gemini-3.5-flash-lite',
      thinkingLevel: ThinkingLevel.MINIMAL,
      timeoutMs: 9000,
    },
    {
      model: 'gemini-3.1-flash-lite',
      thinkingLevel: ThinkingLevel.LOW,
      timeoutMs: 14000,
    },
  ];

  let lastError: unknown = null;

  for (let i = 0; i < attempts.length; i++) {
    const candidate = attempts[i];
    try {
      const response = await ai.models.generateContent({
        model: candidate.model,
        contents: prompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          thinkingConfig: {
            thinkingLevel: candidate.thinkingLevel,
          },
          abortSignal: AbortSignal.timeout(candidate.timeoutMs),
        },
      });

      const cleaned = cleanQuipOutput(response.text ?? '');
      if (!cleaned) {
        throw new Error('Mô hình trả về phản hồi rỗng.');
      }
      return cleaned;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isAuthOrQuota =
        /API_KEY_INVALID|PERMISSION_DENIED|API key not valid|RESOURCE_EXHAUSTED|quota|429|401|403/i.test(
          msg
        );
      if (isAuthOrQuota || i === attempts.length - 1) {
        throw err;
      }
    }
  }

  throw lastError;
}

async function generateBotQuipText(body: BotQuipRequestBody): Promise<string> {
  const botName = sanitizePromptField(body.botName, 30);
  const eventKind = body.eventKind;
  const tileName = sanitizePromptField(body.tileName, 60);
  const amount = Number(body.amount ?? 0);

  if (!botName || !tileName || !isValidEventKind(eventKind)) {
    throw new Error('Thiếu thông tin sự kiện hợp lệ để tạo bình luận cho Bot AI.');
  }

  const parsedBotId = Number(body.botId);
  const botIdNum = Number.isInteger(parsedBotId) && parsedBotId >= 0 ? parsedBotId : -1;
  const sessionKey = sanitizePromptField(body.sessionId, 64) || 'default';
  const quipCacheKey = botIdNum >= 0 ? `${sessionKey}:${botIdNum}` : '';
  const prevQuip = quipCacheKey ? recentBotQuips.get(quipCacheKey) : undefined;
  const antiRepeatNote = prevQuip
    ? ` (Lưu ý: không lặp lại cách diễn đạt của câu trước đó: "${sanitizePromptField(prevQuip, 160)}")`
    : '';

  const botPersona =
    sanitizePromptField(body.botPersona, 120) || 'Tỷ phú đầu tư bất động sản hóm hỉnh.';
  const extraContext = sanitizePromptField(body.extraContext, 200);

  const prompt = buildEventPrompt({
    botName,
    botPersona,
    eventKind,
    tileName,
    amount: Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0,
    botCashAfter: Number.isFinite(Number(body.botCashAfter))
      ? Math.round(Number(body.botCashAfter))
      : 0,
    extraContext: `${extraContext}${antiRepeatNote}`,
  });

  const quip = await generateQuipWithRetry(prompt);
  if (quipCacheKey) {
    if (recentBotQuips.size >= MAX_RECENT_QUIPS) {
      const oldestKey = recentBotQuips.keys().next().value;
      if (oldestKey !== undefined) {
        recentBotQuips.delete(oldestKey);
      }
    }
    recentBotQuips.set(quipCacheKey, quip);
  }
  return quip;
}

async function generateOptionalOnlineBotQuip(payload: BotQuipPayload): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return generateOfflineBotQuip(payload);
  }
  try {
    return await generateBotQuipText(payload);
  } catch {
    return generateOfflineBotQuip(payload);
  }
}

async function handleBotQuip(req: Request, res: Response): Promise<void> {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    res.status(400).json({ error: 'Dữ liệu yêu cầu không hợp lệ.' });
    return;
  }

  const body = req.body as BotQuipRequestBody;
  if (
    typeof body.botName !== 'string' ||
    typeof body.tileName !== 'string' ||
    !isValidEventKind(body.eventKind) ||
    (body.botPersona !== undefined && typeof body.botPersona !== 'string') ||
    (body.extraContext !== undefined && typeof body.extraContext !== 'string') ||
    (body.sessionId !== undefined && typeof body.sessionId !== 'string') ||
    (body.botId !== undefined && (typeof body.botId !== 'number' || !Number.isFinite(body.botId))) ||
    (body.amount !== undefined && (typeof body.amount !== 'number' || !Number.isFinite(body.amount))) ||
    (body.botCashAfter !== undefined &&
      (typeof body.botCashAfter !== 'number' || !Number.isFinite(body.botCashAfter)))
  ) {
    res.status(400).json({
      error: 'Thiếu thông tin sự kiện hợp lệ để tạo bình luận cho Bot AI.',
    });
    return;
  }

  const botName = sanitizePromptField(body.botName, 30);
  const tileName = sanitizePromptField(body.tileName, 60);
  const eventKind = body.eventKind;

  if (!botName || !tileName) {
    res.status(400).json({
      error: 'Thiếu thông tin sự kiện hợp lệ để tạo bình luận cho Bot AI.',
    });
    return;
  }

  const sanitizedBody: BotQuipRequestBody = {
    sessionId: sanitizePromptField(body.sessionId, 64),
    botId: body.botId ?? 1,
    botName,
    botPersona: sanitizePromptField(body.botPersona, 120) || 'Tỷ phú đầu tư bất động sản hóm hỉnh.',
    eventKind,
    tileName,
    amount: Math.max(0, Math.round(body.amount ?? 0)),
    botCashAfter: Math.round(body.botCashAfter ?? 0),
    extraContext: sanitizePromptField(body.extraContext, 200),
  };

  const fallbackPayload: BotQuipPayload = {
    botId: Number(sanitizedBody.botId ?? 1),
    botName,
    botPersona: String(sanitizedBody.botPersona),
    eventKind,
    tileName,
    amount: Number(sanitizedBody.amount ?? 0),
    botCashAfter: Number(sanitizedBody.botCashAfter ?? 0),
    extraContext: String(sanitizedBody.extraContext ?? ''),
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(200).json({ quip: generateOfflineBotQuip(fallbackPayload) });
    return;
  }

  try {
    const quip = await generateBotQuipText(sanitizedBody);
    res.status(200).json({ quip });
  } catch {
    res.status(200).json({ quip: generateOfflineBotQuip(fallbackPayload) });
  }
}

/**
 * Builds the WebRTC ICE server list with default STUN servers plus optional
 * TURN configuration from `TURN_URLS`, `TURN_USERNAME`, and `TURN_CREDENTIAL`.
 */
export function buildDefaultStunServers(): RTCIceServer[] {
  return [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
}

export function buildRtcIceServers(): RTCIceServer[] {
  const iceServers: RTCIceServer[] = buildDefaultStunServers();

  const turnUrls = (process.env.TURN_URLS ?? '')
    .split(',')
    .map((url) => url.trim())
    .filter((url) => url.length > 0);

  if (turnUrls.length > 0) {
    const turnServer: RTCIceServer = {
      urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls,
    };
    const turnUsername = process.env.TURN_USERNAME?.trim();
    const turnCredential = process.env.TURN_CREDENTIAL?.trim();
    if (turnUsername) {
      turnServer.username = turnUsername;
    }
    if (turnCredential) {
      turnServer.credential = turnCredential;
    }
    iceServers.push(turnServer);
  }

  return iceServers;
}

const RTC_DYNAMIC_CACHE_TTL_MS = 10 * 60_000;
const RTC_DYNAMIC_FETCH_TIMEOUT_MS = 3500;
let cachedDynamicIce: { cacheKey: string; expiresAt: number; servers: RTCIceServer[] } | null = null;

function sanitizeIceServerEntries(raw: unknown): RTCIceServer[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { iceServers?: unknown }).iceServers)
      ? (raw as { iceServers: unknown[] }).iceServers
      : [];

  const valid: RTCIceServer[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const entry = item as Record<string, unknown>;
    let urls: string | string[] | null = null;
    if (typeof entry.urls === 'string' && /^(stuns?|turns?):/i.test(entry.urls.trim())) {
      urls = entry.urls.trim();
    } else if (Array.isArray(entry.urls)) {
      const filtered = entry.urls
        .filter((u): u is string => typeof u === 'string' && /^(stuns?|turns?):/i.test(u.trim()))
        .map((u) => u.trim());
      if (filtered.length > 0) {
        urls = filtered.length === 1 ? filtered[0] : filtered;
      }
    }
    if (!urls) continue;
    const server: RTCIceServer = { urls };
    if (typeof entry.username === 'string' && entry.username.length > 0) {
      server.username = entry.username;
    }
    if (typeof entry.credential === 'string' && entry.credential.length > 0) {
      server.credential = entry.credential;
    }
    valid.push(server);
  }
  return valid;
}

function mergeIceServers(base: RTCIceServer[], extra: RTCIceServer[]): RTCIceServer[] {
  const seenUrls = new Set<string>();
  for (const s of base) {
    const list = Array.isArray(s.urls) ? s.urls : [s.urls];
    for (const u of list) seenUrls.add(u);
  }
  const merged = [...base];
  for (const s of extra) {
    const list = Array.isArray(s.urls) ? s.urls : [s.urls];
    const hasTurn = list.some((u) => /^turns?:/i.test(u));
    const hasNewUrl = list.some((u) => !seenUrls.has(u));
    if (hasTurn || hasNewUrl) {
      merged.push(s);
      for (const u of list) seenUrls.add(u);
    }
  }
  return merged;
}

/**
 * Resolves WebRTC ICE servers including optional dynamic TURN credentials from
 * Cloudflare Calls (`CF_TURN_KEY_ID` + `CF_TURN_API_TOKEN`), Metered
 * (`METERED_TURN_DOMAIN` + `METERED_API_KEY`), or `RTC_ICE_CONFIG_URL`.
 */
export async function resolveRtcIceServers(
  fetchImpl: typeof fetch = fetch
): Promise<RTCIceServer[]> {
  const baseServers = buildRtcIceServers();
  const hasStaticTurn = baseServers.some((s) => {
    const list = Array.isArray(s.urls) ? s.urls : [s.urls];
    return list.some((u) => /^turns?:/i.test(u));
  });
  if (hasStaticTurn) {
    return baseServers;
  }

  const cfKeyId = process.env.CF_TURN_KEY_ID?.trim() ?? '';
  const cfToken = process.env.CF_TURN_API_TOKEN?.trim() ?? '';
  const meteredDomain = process.env.METERED_TURN_DOMAIN?.trim() ?? '';
  const meteredKey = process.env.METERED_API_KEY?.trim() ?? '';
  const customUrl = process.env.RTC_ICE_CONFIG_URL?.trim() ?? '';

  let providerUrl = '';
  let fetchInit: RequestInit | undefined;
  if (cfKeyId && cfToken) {
    providerUrl = `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfKeyId)}/credentials/generate-ice-servers`;
    fetchInit = {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ttl: 3600 }),
    };
  } else if (meteredDomain && meteredKey) {
    const cleanHost = meteredDomain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    providerUrl = `https://${cleanHost}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`;
  } else if (customUrl && /^https?:\/\//i.test(customUrl)) {
    providerUrl = customUrl;
  }

  if (!providerUrl) {
    return baseServers;
  }

  const cacheKey = `${providerUrl}:${cfToken ? 'cf' : meteredKey ? 'm' : 'u'}`;
  const now = Date.now();
  if (cachedDynamicIce && cachedDynamicIce.cacheKey === cacheKey && now < cachedDynamicIce.expiresAt) {
    return mergeIceServers(baseServers, cachedDynamicIce.servers);
  }

  try {
    const res = await fetchImpl(providerUrl, {
      ...fetchInit,
      signal: AbortSignal.timeout(RTC_DYNAMIC_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      return baseServers;
    }
    const data: unknown = await res.json();
    const dynamicServers = sanitizeIceServerEntries(data);
    if (dynamicServers.length > 0) {
      cachedDynamicIce = {
        cacheKey,
        expiresAt: now + RTC_DYNAMIC_CACHE_TTL_MS,
        servers: dynamicServers,
      };
      return mergeIceServers(baseServers, dynamicServers);
    }
  } catch {
    // Fall back to default STUN servers if dynamic TURN fetch fails or times out
  }

  return baseServers;
}

export interface CreateAppServerOptions {
  enableVite?: boolean;
  botQuipRateLimitMax?: number;
  botQuipRateLimitWindowMs?: number;
  authRateLimitMax?: number;
  authRateLimitWindowMs?: number;
  accountApiRateLimitMax?: number;
  accountApiRateLimitWindowMs?: number;
  rtcConfigRateLimitMax?: number;
  rtcConfigRateLimitWindowMs?: number;
  wsMaxClients?: number;
  wsMaxClientsPerIp?: number;
  wsAllowedOrigins?: string[];
  wsCreateRoomRateLimitMax?: number;
  wsCreateRoomRateLimitWindowMs?: number;
  generateBotQuip?: (payload: BotQuipPayload) => Promise<string | null>;
  accountStore?: AccountStore;
  authTokenSecret?: string;
}

export interface CreatedAppServer {
  app: express.Express;
  httpServer: http.Server;
  wsHandle: MultiplayerWsServerHandle;
  accountStore: AccountStore;
  close: () => Promise<void>;
}

const STATIC_ASSET_EXT_RE =
  /\.(?:js|mjs|cjs|css|map|glb|gltf|bin|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|wasm|mp3|ogg|wav|webmanifest)$/i;

export async function initAccountStoreWithRetry(
  store: Pick<AccountStore, 'init'>,
  options: {
    maxAttempts?: number;
    backoffMs?: number[];
  } = {}
): Promise<void> {
  const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
  const backoffMs = options.backoffMs ?? [1000, 2500];
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await store.init();
      return;
    } catch (err) {
      lastError = err;
      if (attempt >= maxAttempts) {
        break;
      }
      const delayMs = backoffMs[Math.min(attempt - 1, backoffMs.length - 1)] ?? 1000;
      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError;
}

export function assertMongoRequirement(
  backendKind: AccountStore['backendKind'],
  env: NodeJS.ProcessEnv = process.env
): void {
  if (env.REQUIRE_MONGODB === 'true' && backendKind !== 'mongodb') {
    throw new Error('REQUIRE_MONGODB=true requires MONGODB_URI to be configured.');
  }
}

export function canFallbackToLocalAccountStore(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return env.REQUIRE_MONGODB !== 'true' && env.ALLOW_MONGO_LOCAL_FALLBACK === 'true';
}

export async function createAppServer(
  options: CreateAppServerOptions = {}
): Promise<CreatedAppServer> {
  const app = express();
  app.disable('x-powered-by');
  const trustProxyHops = resolveTrustProxyHops();
  if (trustProxyHops > 0) {
    app.set('trust proxy', trustProxyHops);
  }

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '32kb' }));
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({ error: 'JSON không hợp lệ.' });
      return;
    }
    if (
      err &&
      typeof err === 'object' &&
      'type' in err &&
      (err as { type?: string }).type === 'entity.too.large'
    ) {
      res.status(413).json({ error: 'Dữ liệu quá lớn.' });
      return;
    }
    next(err);
  });

  const isTestRuntime =
    process.env.NODE_ENV === 'test' ||
    Boolean(process.env.NODE_TEST_CONTEXT) ||
    process.argv.some((arg) => arg.includes('.test.'));

  const localAccountFilePath = path.resolve(process.cwd(), '.data', 'accounts.json');
  let accountStore: AccountStore =
    options.accountStore ??
    (isTestRuntime
      ? new LocalFileAccountStore(null)
      : createAccountStore({
          mongoUri: process.env.MONGODB_URI,
          localFilePath: localAccountFilePath,
        }));
  if (!options.accountStore && !isTestRuntime) {
    assertMongoRequirement(accountStore.backendKind, process.env);
  }
  try {
    if (!options.accountStore && accountStore.backendKind === 'mongodb') {
      await initAccountStoreWithRetry(accountStore);
    } else {
      await accountStore.init();
    }
  } catch (err) {
    if (
      options.accountStore ||
      accountStore.backendKind !== 'mongodb' ||
      !canFallbackToLocalAccountStore(process.env)
    ) {
      await accountStore.close().catch(() => {});
      throw err;
    }
    console.error(
      '[accounts] MongoDB connection failed after retries; falling back to local file store (ALLOW_MONGO_LOCAL_FALLBACK=true):',
      err instanceof Error ? err.message : err
    );
    await accountStore.close().catch(() => {});
    accountStore = new LocalFileAccountStore(localAccountFilePath);
    await accountStore.init();
  }

  const tokenSecret = resolveAuthTokenSecret(options.authTokenSecret);
  const httpServer = http.createServer(app);
  const wsHandle = attachMultiplayerWebSocketServer(httpServer, {
    generateBotQuip: options.generateBotQuip ?? generateOptionalOnlineBotQuip,
    accountStore,
    verifyAuthToken: (token) => verifyAuthToken(token, tokenSecret),
    trustProxy: trustProxyHops,
    maxClients: options.wsMaxClients,
    maxClientsPerIp: options.wsMaxClientsPerIp,
    allowedOrigins: options.wsAllowedOrigins,
    createRoomRateLimitMax: options.wsCreateRoomRateLimitMax,
    createRoomRateLimitWindowMs: options.wsCreateRoomRateLimitWindowMs,
  });

  const checkBotQuipLimit = createIpRateLimiter(
    options.botQuipRateLimitMax ?? DEFAULT_BOT_QUIP_RATE_LIMIT_MAX,
    options.botQuipRateLimitWindowMs ?? DEFAULT_BOT_QUIP_RATE_LIMIT_WINDOW_MS
  );
  const checkAuthLimit = createIpRateLimiter(
    options.authRateLimitMax ?? DEFAULT_AUTH_RATE_LIMIT_MAX,
    options.authRateLimitWindowMs ?? DEFAULT_AUTH_RATE_LIMIT_WINDOW_MS
  );
  const checkAccountApiLimit = createIpRateLimiter(
    options.accountApiRateLimitMax ?? DEFAULT_ACCOUNT_API_RATE_LIMIT_MAX,
    options.accountApiRateLimitWindowMs ?? DEFAULT_ACCOUNT_API_RATE_LIMIT_WINDOW_MS
  );
  const checkRtcConfigLimit = createIpRateLimiter(
    options.rtcConfigRateLimitMax ?? DEFAULT_RTC_CONFIG_RATE_LIMIT_MAX,
    options.rtcConfigRateLimitWindowMs ?? DEFAULT_RTC_CONFIG_RATE_LIMIT_WINDOW_MS
  );

  const authenticateRequest = async (req: Request): Promise<AuthTokenClaims | null> => {
    const token = extractAuthTokenFromRequest(req);
    const claims = verifyAuthToken(token, tokenSecret);
    if (!claims) return null;
    const currentVersion = await accountStore.getTokenVersion(claims.accountId);
    if (currentVersion === null || currentVersion !== claims.tokenVersion) {
      return null;
    }
    return claims;
  };

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      rooms: wsHandle.roomManager.getActiveRoomCount(),
      accountBackend: accountStore.backendKind,
    });
  });

  app.get('/api/cosmetics/catalog', (_req: Request, res: Response) => {
    res.status(200).json({ items: COSMETIC_CATALOG });
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAuthLimit(ip)) {
      res.status(429).json({ error: 'Thao tác đăng ký quá nhanh. Vui lòng thử lại sau.' });
      return;
    }
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ error: 'Dữ liệu đăng ký không hợp lệ.' });
      return;
    }
    const body = req.body as { username?: unknown; password?: unknown; displayName?: unknown };
    try {
      const account = await accountStore.createAccount({
        username: typeof body.username === 'string' ? body.username : '',
        password: typeof body.password === 'string' ? body.password : '',
        displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
      });
      const authToken = signAuthToken(
        { accountId: account.accountId, username: account.username, tokenVersion: 0 },
        tokenSecret
      );
      setAuthCookie(req, res, authToken);
      res.status(201).json({ authToken, account });
    } catch (err) {
      handleAccountRouteError(res, err);
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAuthLimit(ip)) {
      res.status(429).json({ error: 'Thử đăng nhập quá nhiều lần. Vui lòng chờ 1 phút.' });
      return;
    }
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ error: 'Dữ liệu đăng nhập không hợp lệ.' });
      return;
    }
    const body = req.body as { username?: unknown; password?: unknown };
    const username = typeof body.username === 'string' ? body.username : '';
    const password = typeof body.password === 'string' ? body.password : '';
    try {
      const account = await accountStore.authenticateUser(username, password);
      if (!account) {
        res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
        return;
      }
      const tokenVersion = (await accountStore.getTokenVersion(account.accountId)) ?? 0;
      const authToken = signAuthToken(
        { accountId: account.accountId, username: account.username, tokenVersion },
        tokenSecret
      );
      setAuthCookie(req, res, authToken);
      res.status(200).json({ authToken, account });
    } catch (err) {
      handleAccountRouteError(res, err);
    }
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAuthLimit(ip)) {
      res.status(429).json({ error: 'Thao tác đăng xuất quá nhanh. Vui lòng thử lại sau.' });
      return;
    }
    try {
      const claims = await authenticateRequest(req);
      if (claims) {
        await accountStore.revokeSessions(claims.accountId).catch(() => null);
      }
    } catch {
      // Still clear auth cookie idempotently if account store lookup fails
    }
    clearAuthCookie(req, res);
    res.status(200).json({ ok: true });
  });

  app.get('/api/auth/me', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAccountApiLimit(ip)) {
      res.status(429).json({ error: 'Quá nhiều yêu cầu tài khoản. Vui lòng thử lại sau.' });
      return;
    }
    try {
      const claims = await authenticateRequest(req);
      if (!claims) {
        res.status(200).json({ account: null });
        return;
      }
      const account = await accountStore.findById(claims.accountId);
      res.status(200).json({ account });
    } catch (err) {
      handleAccountRouteError(res, err);
    }
  });

  app.patch('/api/account/profile', async (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAccountApiLimit(ip)) {
      res.status(429).json({ error: 'Quá nhiều yêu cầu tài khoản. Vui lòng thử lại sau.' });
      return;
    }
    let claims: AuthTokenClaims | null = null;
    try {
      claims = await authenticateRequest(req);
    } catch (err) {
      handleAccountRouteError(res, err);
      return;
    }
    if (!claims) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để cập nhật hồ sơ.' });
      return;
    }
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ error: 'Dữ liệu cập nhật không hợp lệ.' });
      return;
    }
    const body = req.body as { displayName?: unknown };
    if (typeof body.displayName !== 'string') {
      res.status(400).json({ error: 'Tên hiển thị không hợp lệ.' });
      return;
    }
    try {
      const account = await accountStore.updateDisplayName(claims.accountId, body.displayName);
      res.status(200).json({ account });
    } catch (err) {
      handleAccountRouteError(res, err);
    }
  });

  app.post('/api/shop/purchase', async (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAccountApiLimit(ip)) {
      res.status(429).json({ error: 'Quá nhiều yêu cầu tài khoản. Vui lòng thử lại sau.' });
      return;
    }
    let claims: AuthTokenClaims | null = null;
    try {
      claims = await authenticateRequest(req);
    } catch (err) {
      handleAccountRouteError(res, err);
      return;
    }
    if (!claims) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để mua vật phẩm trong Shop.' });
      return;
    }
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ error: 'Yêu cầu mua hàng không hợp lệ.' });
      return;
    }
    const body = req.body as { itemId?: unknown };
    if (typeof body.itemId !== 'string' || !body.itemId.trim()) {
      res.status(400).json({ error: 'Thiếu mã vật phẩm cần mua.' });
      return;
    }
    try {
      const account = await accountStore.purchaseCosmeticItem(
        claims.accountId,
        body.itemId.trim()
      );
      res.status(200).json({ account });
    } catch (err) {
      handleAccountRouteError(res, err);
    }
  });

  app.put('/api/account/loadout', async (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAccountApiLimit(ip)) {
      res.status(429).json({ error: 'Quá nhiều yêu cầu tài khoản. Vui lòng thử lại sau.' });
      return;
    }
    let claims: AuthTokenClaims | null = null;
    try {
      claims = await authenticateRequest(req);
    } catch (err) {
      handleAccountRouteError(res, err);
      return;
    }
    if (!claims) {
      res.status(401).json({ error: 'Vui lòng đăng nhập để đổi trang bị.' });
      return;
    }
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ error: 'Dữ liệu trang bị không hợp lệ.' });
      return;
    }
    const raw = req.body as { loadout?: unknown } & Record<string, unknown>;
    const loadoutPayload =
      raw.loadout && typeof raw.loadout === 'object' && !Array.isArray(raw.loadout)
        ? (raw.loadout as Partial<PlayerCosmeticLoadout>)
        : (raw as Partial<PlayerCosmeticLoadout>);
    try {
      const account = await accountStore.equipLoadout(claims.accountId, loadoutPayload);
      res.status(200).json({ account });
    } catch (err) {
      handleAccountRouteError(res, err);
    }
  });

  app.get('/api/rtc-config', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkRtcConfigLimit(ip)) {
      res.status(429).json({
        error: 'Quá nhiều yêu cầu cấu hình thoại. Vui lòng thử lại sau.',
      });
      return;
    }

    const roomCodeHeader = req.headers['x-bt-room-code'];
    const sessionTokenHeader = req.headers['x-bt-session-token'];
    const roomCode = typeof roomCodeHeader === 'string' ? roomCodeHeader : '';
    const sessionToken = typeof sessionTokenHeader === 'string' ? sessionTokenHeader : '';
    const hasRoomSession = wsHandle.roomManager.hasValidParticipantSession(roomCode, sessionToken);
    let hasAccountAuth = false;
    if (!hasRoomSession) {
      try {
        hasAccountAuth = (await authenticateRequest(req)) !== null;
      } catch {
        hasAccountAuth = false;
      }
    }

    if (!hasRoomSession && !hasAccountAuth) {
      res.status(200).json({
        iceServers: buildDefaultStunServers(),
      });
      return;
    }

    const iceServers = await resolveRtcIceServers();
    res.status(200).json({
      iceServers,
    });
  });

  app.post('/api/bot-quip', (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkBotQuipLimit(ip)) {
      res.status(429).json({
        error: 'Quá nhiều yêu cầu bình luận Bot AI. Vui lòng thử lại sau.',
      });
      return;
    }
    void handleBotQuip(req, res);
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const isProd = process.env.NODE_ENV === 'production' || import.meta.url.endsWith('.js');
  const shouldUseVite = options.enableVite ?? !isProd;
  let viteClose: (() => Promise<void>) | null = null;

  if (shouldUseVite) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    viteClose = () => vite.close();
  } else {
    const distCandidates = [
      path.resolve(__dirname, 'dist'),
      path.resolve(process.cwd(), 'dist'),
    ];
    const distPath = distCandidates.find((d) => fs.existsSync(d)) || distCandidates[0];
    if (fs.existsSync(distPath)) {
      app.use(
        express.static(distPath, {
          setHeaders: (res, filePath) => {
            if (filePath.endsWith(`${path.sep}sw.js`) || filePath.endsWith('/sw.js')) {
              res.setHeader('Cache-Control', 'no-cache');
            } else if (filePath.endsWith('.webmanifest')) {
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            }
          },
        })
      );
    }
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (
        (req.method === 'GET' || req.method === 'HEAD') &&
        (req.path.startsWith('/assets/') ||
          req.path.startsWith('/icons/') ||
          STATIC_ASSET_EXT_RE.test(req.path))
      ) {
        res.status(404).type('text/plain').send('Static asset not found');
        return;
      }
      next();
    });
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  const close = async () => {
    await wsHandle.close();
    await accountStore.close();
    if (viteClose) {
      await viteClose();
    }
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });
  };

  return { app, httpServer, wsHandle, accountStore, close };
}

export async function startServer(): Promise<http.Server> {
  const { httpServer, close } = await createAppServer();
  const port = Number(process.env.PORT) || 3000;
  await new Promise<void>((resolve) => {
    httpServer.listen(port, '0.0.0.0', () => {
      console.log(`Server running on http://0.0.0.0:${port}`);
      resolve();
    });
  });

  let shuttingDown = false;
  const handleShutdownSignal = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] Received ${signal}, shutting down gracefully...`);
    const forceTimer = setTimeout(() => {
      console.error('[server] Graceful shutdown timed out, forcing exit.');
      process.exit(1);
    }, 8_000);
    forceTimer.unref();
    void close()
      .then(() => {
        clearTimeout(forceTimer);
        process.exit(0);
      })
      .catch((err) => {
        clearTimeout(forceTimer);
        console.error('[server] Shutdown error:', err);
        process.exit(1);
      });
  };
  process.once('SIGTERM', () => handleShutdownSignal('SIGTERM'));
  process.once('SIGINT', () => handleShutdownSignal('SIGINT'));

  return httpServer;
}

const isServerEntrypoint = (() => {
  const entry = process.argv[1] ? path.resolve(process.argv[1]) : '';
  const self = path.resolve(fileURLToPath(import.meta.url));
  return (
    entry === self ||
    entry.endsWith(`${path.sep}server.ts`) ||
    entry.endsWith(`${path.sep}server.js`)
  );
})();

if (process.env.NODE_ENV !== 'test' && isServerEntrypoint) {
  void startServer();
}
