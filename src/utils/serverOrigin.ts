export const SERVER_ORIGIN_STORAGE_KEY = 'bt_server_origin_v1';

function normalizeOrigin(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Resolves an optional remote backend origin for packaged mobile apps (Capacitor/Cordova)
 * or separated static deployments. Returns `null` when running on the same web origin.
 */
export function resolveConfiguredServerOrigin(explicitOverride?: string | null): string | null {
  const fromExplicit = normalizeOrigin(explicitOverride);
  if (fromExplicit) return fromExplicit;

  if (typeof window !== 'undefined') {
    try {
      const fromStorage = normalizeOrigin(window.localStorage.getItem(SERVER_ORIGIN_STORAGE_KEY));
      if (fromStorage) return fromStorage;
    } catch {
      // Ignore storage access restrictions
    }
  }

  try {
    const envOrigin = (import.meta as unknown as { env?: Record<string, unknown> })?.env
      ?.VITE_SERVER_ORIGIN;
    if (typeof envOrigin === 'string') {
      return normalizeOrigin(envOrigin);
    }
  } catch {
    // Ignore in pure Node test runner
  }

  return null;
}

export function resolveApiUrl(apiPath: string, serverOriginOverride?: string | null): string {
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const configured = resolveConfiguredServerOrigin(serverOriginOverride);
  if (configured) {
    return `${configured}${normalizedPath}`;
  }
  return normalizedPath;
}

export function resolveWsUrl(
  wsPath = '/ws',
  serverOriginOverride?: string | null,
  locationLike?: Pick<Location, 'protocol' | 'host'> | null
): string {
  const normalizedPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  const configured = resolveConfiguredServerOrigin(serverOriginOverride);
  if (configured) {
    const parsed = new URL(configured);
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${parsed.host}${normalizedPath}`;
  }

  const loc =
    locationLike ?? (typeof window !== 'undefined' ? window.location : null);
  if (!loc) return normalizedPath;
  const wsProto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${loc.host}${normalizedPath}`;
}

export function resolveInviteUrl(
  roomCode: string,
  serverOriginOverride?: string | null,
  locationOrigin?: string | null
): string {
  const cleanCode = roomCode.trim().toUpperCase();
  if (!cleanCode) return '';
  const configured = resolveConfiguredServerOrigin(serverOriginOverride);
  const baseOrigin =
    configured ??
    locationOrigin ??
    (typeof window !== 'undefined' ? window.location.origin : '');
  if (!baseOrigin) return `/?room=${cleanCode}`;
  return `${baseOrigin.replace(/\/+$/, '')}/?room=${cleanCode}`;
}
