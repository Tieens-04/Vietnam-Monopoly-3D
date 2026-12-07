import crypto from 'node:crypto';
import type { Request } from 'express';

export const AUTH_COOKIE_NAME = 'bt_auth_token';
export const AUTH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const DEV_LOCAL_AUTH_SECRET = 'bt-vn-dev-local-auth-secret-not-for-prod';
const RUNTIME_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
let warnedMissingProdSecret = false;

export function resolveAuthTokenSecret(explicitSecret?: string): string {
  if (explicitSecret && explicitSecret.trim().length > 0) {
    return explicitSecret.trim();
  }
  const fromEnv = process.env.AUTH_TOKEN_SECRET?.trim();
  if (fromEnv && fromEnv.length > 0) {
    return fromEnv;
  }
  if (process.env.NODE_ENV === 'production') {
    if (!warnedMissingProdSecret) {
      warnedMissingProdSecret = true;
      console.warn(
        '[auth] AUTH_TOKEN_SECRET is not set in production; using an ephemeral process secret (sessions will reset on server restart).'
      );
    }
    return RUNTIME_FALLBACK_SECRET;
  }
  return DEV_LOCAL_AUTH_SECRET;
}

export interface UsernameValidationResult {
  ok: boolean;
  username: string;
  usernameLower: string;
  error?: string;
}

export function validateUsername(raw: unknown): UsernameValidationResult {
  if (typeof raw !== 'string') {
    return {
      ok: false,
      username: '',
      usernameLower: '',
      error: 'Tên đăng nhập không hợp lệ.',
    };
  }
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_.-]{3,20}$/.test(trimmed)) {
    return {
      ok: false,
      username: '',
      usernameLower: '',
      error: 'Tên đăng nhập dài 3–20 ký tự, chỉ gồm chữ cái, số, ".", "_" hoặc "-".',
    };
  }
  return {
    ok: true,
    username: trimmed,
    usernameLower: trimmed.toLowerCase(),
  };
}

export interface PasswordValidationResult {
  ok: boolean;
  password: string;
  error?: string;
}

export function validatePassword(raw: unknown): PasswordValidationResult {
  if (typeof raw !== 'string' || raw.length < 6 || raw.length > 72) {
    return {
      ok: false,
      password: '',
      error: 'Mật khẩu phải dài từ 6 đến 72 ký tự.',
    };
  }
  return {
    ok: true,
    password: raw,
  };
}

export function sanitizeDisplayName(raw: unknown, fallbackUsername = 'Tỷ Phú'): string {
  const cleaned =
    typeof raw === 'string'
      ? raw
          .replace(/[\r\n\t\x00-\x1f\x7f<>]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 22)
      : '';
  return cleaned || fallbackUsername.slice(0, 22);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex || !/^[0-9a-f]+$/i.test(expectedHex)) {
    return false;
  }
  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, expectedBuf.length);
    if (derivedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export interface AuthTokenClaims {
  accountId: string;
  username: string;
  iat: number;
  exp: number;
}

interface RawAuthTokenPayload {
  sub: string;
  username: string;
  iat: number;
  exp: number;
}

export function signAuthToken(
  input: { accountId: string; username: string },
  secret: string,
  nowMs = Date.now(),
  ttlMs = AUTH_TOKEN_TTL_MS
): string {
  const payload: RawAuthTokenPayload = {
    sub: input.accountId,
    username: input.username,
    iat: nowMs,
    exp: nowMs + ttlMs,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifyAuthToken(
  token: string | null | undefined,
  secret: string,
  nowMs = Date.now()
): AuthTokenClaims | null {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx <= 0 || dotIdx >= trimmed.length - 1) return null;

  const encodedPayload = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig || providedSig.includes('.')) {
    return null;
  }

  try {
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(encodedPayload)
      .digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as Partial<RawAuthTokenPayload>;
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      parsed.sub.length === 0 ||
      typeof parsed.username !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number' ||
      parsed.exp <= nowMs
    ) {
      return null;
    }

    return {
      accountId: parsed.sub,
      username: parsed.username,
      iat: parsed.iat,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header || typeof header !== 'string') return out;
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

export function extractAuthTokenFromRequest(req: Pick<Request, 'headers'>): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookieHeader(req.headers.cookie);
  const fromCookie = cookies[AUTH_COOKIE_NAME];
  return fromCookie && fromCookie.trim().length > 0 ? fromCookie.trim() : null;
}
