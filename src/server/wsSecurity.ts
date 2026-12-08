import type http from 'node:http';

export function extractClientIp(
  req: Pick<http.IncomingMessage, 'headers' | 'socket'>,
  trustProxy: boolean
): string {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    if (typeof raw === 'string' && raw.trim().length > 0) {
      const first = raw.split(',')[0]?.trim();
      if (first) return first;
    }
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function parseAllowedOriginsEnv(raw = process.env.ALLOWED_ORIGINS): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  const out: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      out.push(new URL(trimmed).origin.toLowerCase());
    } catch {
      // Ignore malformed origin entries
    }
  }
  return out;
}

const MOBILE_SHELL_ORIGINS = new Set(['capacitor://localhost', 'ionic://localhost']);

function isLoopbackHost(hostname: string): boolean {
  const clean = hostname.toLowerCase();
  return clean === 'localhost' || clean === '127.0.0.1' || clean === '[::1]' || clean === '::1';
}

export function isAllowedWebSocketOrigin(
  req: Pick<http.IncomingMessage, 'headers'>,
  options: {
    allowedOrigins?: readonly string[];
    isProduction?: boolean;
  } = {}
): boolean {
  const originHeader = req.headers.origin;
  if (typeof originHeader !== 'string' || originHeader.trim().length === 0) {
    // Allow non-browser WebSocket clients (Node tests, native tools) that omit Origin.
    return true;
  }

  const trimmedOrigin = originHeader.trim();
  const normalizedLower = trimmedOrigin.toLowerCase();
  if (MOBILE_SHELL_ORIGINS.has(normalizedLower)) {
    return true;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(trimmedOrigin);
  } catch {
    return false;
  }

  const reqHost = typeof req.headers.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
  if (reqHost && parsedOrigin.host.toLowerCase() === reqHost) {
    return true;
  }

  const allowList = options.allowedOrigins ?? parseAllowedOriginsEnv();
  if (allowList.some((allowed) => allowed.toLowerCase() === parsedOrigin.origin.toLowerCase())) {
    return true;
  }

  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  if (!isProduction && isLoopbackHost(parsedOrigin.hostname)) {
    return true;
  }

  return false;
}

export function createFixedWindowIpLimiter(
  maxRequests: number,
  windowMs: number
): (ip: string, nowMs?: number) => boolean {
  const buckets = new Map<string, number[]>();
  return (ip: string, nowMs = Date.now()) => {
    const key = ip || 'unknown';
    const list = buckets.get(key) ?? [];
    while (list.length > 0 && nowMs - list[0] >= windowMs) {
      list.shift();
    }
    if (list.length >= maxRequests) {
      buckets.set(key, list);
      return false;
    }
    list.push(nowMs);
    buckets.set(key, list);
    if (buckets.size > 2000) {
      for (const [k, ts] of buckets) {
        if (ts.length === 0 || nowMs - ts[ts.length - 1] >= windowMs) {
          buckets.delete(k);
        }
      }
    }
    return true;
  };
}
