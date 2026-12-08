import { useCallback, useEffect, useRef, useState } from 'react';
import {
  COSMETIC_CATALOG,
  DEFAULT_COSMETIC_LOADOUT,
  type CosmeticCatalogItem,
  type PlayerCosmeticLoadout,
  type PublicAccountProfile,
} from '../game/cosmetics';
import { resolveApiUrl, resolveConfiguredServerOrigin } from './serverOrigin';

export const AUTH_TOKEN_STORAGE_KEY = 'bt_vn_auth_token';

function isCrossOriginServer(): boolean {
  return resolveConfiguredServerOrigin() !== null;
}

export interface AccountActionResult {
  ok: boolean;
  error?: string;
}

function readStoredAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  if (!isCrossOriginServer()) {
    try {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
    return null;
  }
  try {
    const raw = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    return raw && raw.trim().length > 0 ? raw.trim() : null;
  } catch {
    return null;
  }
}

function writeStoredAuthToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token && isCrossOriginServer()) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or privacy mode restrictions
  }
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    const parsed = (await res.json()) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

export function useAccountSession() {
  const [authToken, setAuthToken] = useState<string | null>(() => readStoredAuthToken());
  const [account, setAccount] = useState<PublicAccountProfile | null>(null);
  const [catalog, setCatalog] = useState<CosmeticCatalogItem[]>(() => COSMETIC_CATALOG);
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const authTokenRef = useRef<string | null>(authToken);
  authTokenRef.current = authToken;

  const requestApi = useCallback(
    async (
      path: string,
      init: RequestInit = {},
      explicitToken?: string | null
    ): Promise<{ res: Response; data: Record<string, unknown> }> => {
      const token = explicitToken !== undefined ? explicitToken : authTokenRef.current;
      const headers = new Headers(init.headers);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      if (token && isCrossOriginServer()) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(resolveApiUrl(path), {
        ...init,
        headers,
        credentials: 'include',
      });
      const data = await parseJsonSafe(res);
      return { res, data };
    },
    []
  );

  const refreshAccount = useCallback(
    async (explicitToken?: string | null): Promise<PublicAccountProfile | null> => {
      try {
        const { res, data } = await requestApi('/api/auth/me', { method: 'GET' }, explicitToken);
        if (!res.ok) {
          return null;
        }
        const profile = (data.account as PublicAccountProfile | null) ?? null;
        setAccount(profile);
        if (!profile && (explicitToken ?? authTokenRef.current)) {
          writeStoredAuthToken(null);
          setAuthToken(null);
        }
        return profile;
      } catch {
        return null;
      }
    },
    [requestApi]
  );

  useEffect(() => {
    let active = true;
    const boot = async () => {
      setLoading(true);
      try {
        const [catalogRes, meRes] = await Promise.allSettled([
          requestApi('/api/cosmetics/catalog', { method: 'GET' }, null),
          requestApi('/api/auth/me', { method: 'GET' }),
        ]);

        if (!active) return;

        if (catalogRes.status === 'fulfilled' && catalogRes.value.res.ok) {
          const items = catalogRes.value.data.items;
          if (Array.isArray(items) && items.length > 0) {
            setCatalog(items as CosmeticCatalogItem[]);
          }
        }

        if (meRes.status === 'fulfilled' && meRes.value.res.ok) {
          const profile = (meRes.value.data.account as PublicAccountProfile | null) ?? null;
          setAccount(profile);
          if (!profile && authTokenRef.current) {
            writeStoredAuthToken(null);
            setAuthToken(null);
          }
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    void boot();
    return () => {
      active = false;
    };
  }, [requestApi]);

  const register = useCallback(
    async (
      username: string,
      password: string,
      displayName?: string
    ): Promise<AccountActionResult> => {
      setBusy(true);
      setError(null);
      try {
        const { res, data } = await requestApi(
          '/api/auth/register',
          {
            method: 'POST',
            body: JSON.stringify({ username, password, displayName }),
          },
          null
        );
        if (!res.ok) {
          const msg =
            typeof data.error === 'string'
              ? data.error
              : 'Không thể đăng ký tài khoản.';
          setError(msg);
          return { ok: false, error: msg };
        }
        const nextToken =
          isCrossOriginServer() && typeof data.authToken === 'string' ? data.authToken : null;
        const nextAccount = (data.account as PublicAccountProfile | null) ?? null;
        writeStoredAuthToken(nextToken);
        setAuthToken(nextToken);
        setAccount(nextAccount);
        return { ok: true };
      } catch {
        const msg = 'Lỗi kết nối máy chủ khi đăng ký.';
        setError(msg);
        return { ok: false, error: msg };
      } finally {
        setBusy(false);
      }
    },
    [requestApi]
  );

  const login = useCallback(
    async (username: string, password: string): Promise<AccountActionResult> => {
      setBusy(true);
      setError(null);
      try {
        const { res, data } = await requestApi(
          '/api/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({ username, password }),
          },
          null
        );
        if (!res.ok) {
          const msg =
            typeof data.error === 'string'
              ? data.error
              : 'Sai tên đăng nhập hoặc mật khẩu.';
          setError(msg);
          return { ok: false, error: msg };
        }
        const nextToken =
          isCrossOriginServer() && typeof data.authToken === 'string' ? data.authToken : null;
        const nextAccount = (data.account as PublicAccountProfile | null) ?? null;
        writeStoredAuthToken(nextToken);
        setAuthToken(nextToken);
        setAccount(nextAccount);
        return { ok: true };
      } catch {
        const msg = 'Lỗi kết nối máy chủ khi đăng nhập.';
        setError(msg);
        return { ok: false, error: msg };
      } finally {
        setBusy(false);
      }
    },
    [requestApi]
  );

  const logout = useCallback(async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await requestApi('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless of network errors
    } finally {
      writeStoredAuthToken(null);
      setAuthToken(null);
      setAccount(null);
      setBusy(false);
    }
  }, [requestApi]);

  const updateDisplayName = useCallback(
    async (displayName: string): Promise<AccountActionResult> => {
      setBusy(true);
      setError(null);
      try {
        const { res, data } = await requestApi('/api/account/profile', {
          method: 'PATCH',
          body: JSON.stringify({ displayName }),
        });
        if (!res.ok) {
          const msg =
            typeof data.error === 'string'
              ? data.error
              : 'Không thể cập nhật tên hiển thị.';
          setError(msg);
          return { ok: false, error: msg };
        }
        const nextAccount = (data.account as PublicAccountProfile | null) ?? null;
        setAccount(nextAccount);
        return { ok: true };
      } catch {
        const msg = 'Lỗi kết nối khi cập nhật tên hiển thị.';
        setError(msg);
        return { ok: false, error: msg };
      } finally {
        setBusy(false);
      }
    },
    [requestApi]
  );

  const purchaseItem = useCallback(
    async (itemId: string): Promise<AccountActionResult> => {
      setBusy(true);
      setError(null);
      try {
        const { res, data } = await requestApi('/api/shop/purchase', {
          method: 'POST',
          body: JSON.stringify({ itemId }),
        });
        if (!res.ok) {
          const msg =
            typeof data.error === 'string'
              ? data.error
              : 'Không thể mua vật phẩm này.';
          setError(msg);
          return { ok: false, error: msg };
        }
        const nextAccount = (data.account as PublicAccountProfile | null) ?? null;
        setAccount(nextAccount);
        return { ok: true };
      } catch {
        const msg = 'Lỗi kết nối khi mua vật phẩm.';
        setError(msg);
        return { ok: false, error: msg };
      } finally {
        setBusy(false);
      }
    },
    [requestApi]
  );

  const equipLoadout = useCallback(
    async (partialLoadout: Partial<PlayerCosmeticLoadout>): Promise<AccountActionResult> => {
      setBusy(true);
      setError(null);
      try {
        const { res, data } = await requestApi('/api/account/loadout', {
          method: 'PUT',
          body: JSON.stringify({ loadout: partialLoadout }),
        });
        if (!res.ok) {
          const msg =
            typeof data.error === 'string'
              ? data.error
              : 'Không thể trang bị vật phẩm.';
          setError(msg);
          return { ok: false, error: msg };
        }
        const nextAccount = (data.account as PublicAccountProfile | null) ?? null;
        setAccount(nextAccount);
        return { ok: true };
      } catch {
        const msg = 'Lỗi kết nối khi trang bị vật phẩm.';
        setError(msg);
        return { ok: false, error: msg };
      } finally {
        setBusy(false);
      }
    },
    [requestApi]
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const effectiveLoadout: PlayerCosmeticLoadout =
    account?.loadout ?? DEFAULT_COSMETIC_LOADOUT;

  return {
    account,
    authToken,
    catalog,
    effectiveLoadout,
    loading,
    busy,
    error,
    register,
    login,
    logout,
    refreshAccount,
    updateDisplayName,
    purchaseItem,
    equipLoadout,
    clearError,
  };
}
