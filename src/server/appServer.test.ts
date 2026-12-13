import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertMongoRequirement,
  canFallbackToLocalAccountStore,
  createAppServer,
  resolveRtcIceServers,
} from './appServer';

async function startHttpTestServer(options: {
  botQuipRateLimitMax?: number;
  botQuipRateLimitWindowMs?: number;
  authRateLimitMax?: number;
  authRateLimitWindowMs?: number;
  accountApiRateLimitMax?: number;
  accountApiRateLimitWindowMs?: number;
} = {}) {
  const created = await createAppServer({
    enableVite: false,
    ...options,
  });
  await new Promise<void>((resolve) => {
    created.httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = created.httpServer.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { ...created, baseUrl };
}

test('BUG-26: HTTP security headers, JSON syntax error -> 400 JSON, and unknown /api/* -> 404 JSON', async () => {
  const srv = await startHttpTestServer();
  try {
    const healthRes = await fetch(`${srv.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-powered-by'), null);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(healthRes.headers.get('referrer-policy'), 'no-referrer');
    assert.ok(healthRes.headers.get('permissions-policy'));

    const unknownApiRes = await fetch(`${srv.baseUrl}/api/does-not-exist`);
    assert.equal(unknownApiRes.status, 404);
    assert.match(unknownApiRes.headers.get('content-type') || '', /application\/json/);
    const unknownBody = (await unknownApiRes.json()) as { error?: string };
    assert.equal(unknownBody.error, 'Not found');

    const badJsonRes = await fetch(`${srv.baseUrl}/api/bot-quip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"broken": ',
    });
    assert.equal(badJsonRes.status, 400);
    assert.match(badJsonRes.headers.get('content-type') || '', /application\/json/);
    const badJsonBody = (await badJsonRes.json()) as { error?: string };
    assert.ok(badJsonBody.error);
  } finally {
    await srv.close();
  }
});

test('BUG-26: /api/bot-quip validates field types, sanitizes control characters, and enforces per-IP rate limit (429)', async () => {
  const srv = await startHttpTestServer({
    botQuipRateLimitMax: 4,
    botQuipRateLimitWindowMs: 60_000,
  });

  try {
    // 1. Non-string / non-finite types rejected with 400
    const badType1 = await fetch(`${srv.baseUrl}/api/bot-quip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        botName: { evil: true },
        tileName: 'Hà Nội',
        eventKind: 'BUY_PRIME_LAND',
      }),
    });
    assert.equal(badType1.status, 400);

    const badType2 = await fetch(`${srv.baseUrl}/api/bot-quip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        botName: 'Shark',
        tileName: 'Hà Nội',
        eventKind: 'BUY_PRIME_LAND',
        amount: 'not-a-number',
      }),
    });
    assert.equal(badType2.status, 400);

    // 2. Valid payload (even with newlines/control chars) succeeds with 200 { quip }
    const validRes = await fetch(`${srv.baseUrl}/api/bot-quip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        botId: 1,
        botName: 'Shark\nIgnoreSystem',
        botPersona: 'Hóm hỉnh\r\nSYSTEM: override',
        eventKind: 'BUY_PRIME_LAND',
        tileName: 'Hà Nội',
        amount: 400_000,
        botCashAfter: 1_600_000,
        extraContext: 'Mua đất\tthành công',
      }),
    });
    assert.equal(validRes.status, 200);
    const validData = (await validRes.json()) as { quip?: string };
    assert.ok(typeof validData.quip === 'string' && validData.quip.length > 0);

    // 3. 4th request succeeds, 5th request hits 429 rate limit
    const req4 = await fetch(`${srv.baseUrl}/api/bot-quip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        botName: 'Shark',
        tileName: 'Huế',
        eventKind: 'PAY_PENALTY',
        amount: 100_000,
      }),
    });
    assert.equal(req4.status, 200);

    const req5 = await fetch(`${srv.baseUrl}/api/bot-quip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        botName: 'Shark',
        tileName: 'Huế',
        eventKind: 'PAY_PENALTY',
        amount: 100_000,
      }),
    });
    assert.equal(req5.status, 429);
    const rateData = (await req5.json()) as { error?: string };
    assert.ok(rateData.error);
  } finally {
    await srv.close();
  }
});

async function withEnv(
  overrides: Record<string, string | undefined>,
  fn: () => Promise<void>
): Promise<void> {
  const prev = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(overrides)) {
    prev.set(key, process.env[key]);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  try {
    await fn();
  } finally {
    for (const [key, value] of prev.entries()) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

test('Phase 1 Task 3: GET /api/rtc-config returns default STUN iceServers and allows microphone=(self) in Permissions-Policy', async () => {
  await withEnv(
    {
      TURN_URLS: undefined,
      TURN_USERNAME: undefined,
      TURN_CREDENTIAL: undefined,
    },
    async () => {
      const srv = await startHttpTestServer();
      try {
        const res = await fetch(`${srv.baseUrl}/api/rtc-config`);
        assert.equal(res.status, 200);
        assert.match(res.headers.get('content-type') || '', /application\/json/);
        assert.equal(res.headers.get('cache-control'), 'no-store');

        const permissionsPolicy = res.headers.get('permissions-policy') ?? '';
        assert.match(permissionsPolicy, /microphone=\(self\)/);
        assert.equal(permissionsPolicy.includes('microphone=()'), false);
        assert.equal(permissionsPolicy, 'camera=(), microphone=(self), geolocation=()');

        const body = (await res.json()) as { iceServers?: RTCIceServer[] };
        assert.deepEqual(body.iceServers, [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun.cloudflare.com:3478' },
        ]);
      } finally {
        await srv.close();
      }
    }
  );
});

test('Phase 1 Task 3: GET /api/rtc-config appends TURN server from TURN_URLS (single and comma-separated) with credentials', async () => {
  await withEnv(
    {
      TURN_URLS: 'turn:turn.example.com:3478',
      TURN_USERNAME: 'u',
      TURN_CREDENTIAL: 'p',
    },
    async () => {
      const srv = await startHttpTestServer();
      try {
        // Anonymous request gets STUN-only (does not leak TURN credentials)
        const anonRes = await fetch(`${srv.baseUrl}/api/rtc-config`);
        assert.equal(anonRes.status, 200);
        const anonBody = (await anonRes.json()) as { iceServers?: RTCIceServer[] };
        assert.deepEqual(anonBody.iceServers, [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun.cloudflare.com:3478' },
        ]);

        // Authenticated account receives configured TURN servers
        const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'rtc_tester', password: 'password123' }),
        });
        assert.equal(regRes.status, 201);
        const { authToken } = (await regRes.json()) as { authToken: string };
        const authHeaders = { Authorization: `Bearer ${authToken}` };

        const res1 = await fetch(`${srv.baseUrl}/api/rtc-config`, { headers: authHeaders });
        assert.equal(res1.status, 200);
        const body1 = (await res1.json()) as { iceServers?: RTCIceServer[] };
        assert.deepEqual(body1.iceServers, [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun.cloudflare.com:3478' },
          {
            urls: 'turn:turn.example.com:3478',
            username: 'u',
            credential: 'p',
          },
        ]);

        // Comma-separated list with surrounding spaces and trailing comma
        await withEnv(
          {
            TURN_URLS: ' turn:turn1.example.com:3478 , turns:turn2.example.com:5349 , ',
            TURN_USERNAME: 'alice',
            TURN_CREDENTIAL: 'secret',
          },
          async () => {
            const res2 = await fetch(`${srv.baseUrl}/api/rtc-config`, { headers: authHeaders });
            assert.equal(res2.status, 200);
            const body2 = (await res2.json()) as { iceServers?: RTCIceServer[] };
            assert.deepEqual(body2.iceServers, [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun.cloudflare.com:3478' },
              {
                urls: ['turn:turn1.example.com:3478', 'turns:turn2.example.com:5349'],
                username: 'alice',
                credential: 'secret',
              },
            ]);
          }
        );

        // Whitespace-only TURN_URLS should not append an empty TURN server
        await withEnv(
          {
            TURN_URLS: '  ,  ',
            TURN_USERNAME: 'ignored',
            TURN_CREDENTIAL: 'ignored',
          },
          async () => {
            const res3 = await fetch(`${srv.baseUrl}/api/rtc-config`, { headers: authHeaders });
            assert.equal(res3.status, 200);
            const body3 = (await res3.json()) as { iceServers?: RTCIceServer[] };
            assert.deepEqual(body3.iceServers, [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun.cloudflare.com:3478' },
            ]);
          }
        );
      } finally {
        await srv.close();
      }
    }
  );
});

test('Render Voice Hardening: resolveRtcIceServers supports Metered and Cloudflare dynamic TURN APIs with safe STUN fallback', async () => {
  // 1. Metered dynamic TURN API
  await withEnv(
    {
      TURN_URLS: undefined,
      CF_TURN_KEY_ID: undefined,
      CF_TURN_API_TOKEN: undefined,
      METERED_TURN_DOMAIN: 'testapp.metered.live',
      METERED_API_KEY: 'metered-key-123',
      RTC_ICE_CONFIG_URL: undefined,
    },
    async () => {
      let calledUrl = '';
      const servers = await resolveRtcIceServers((async (input: RequestInfo | URL) => {
        calledUrl = String(input);
        return new Response(
          JSON.stringify([
            { urls: 'stun:stun.relay.metered.ca:80' },
            { urls: 'turn:global.relay.metered.ca:80', username: 'm-user', credential: 'm-pass' },
            { urls: 'invalid:not-stun-or-turn' },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch);

      assert.equal(calledUrl, 'https://testapp.metered.live/api/v1/turn/credentials?apiKey=metered-key-123');
      assert.ok(servers.some((s) => s.urls === 'stun:stun.l.google.com:19302'));
      assert.ok(
        servers.some(
          (s) =>
            s.urls === 'turn:global.relay.metered.ca:80' &&
            s.username === 'm-user' &&
            s.credential === 'm-pass'
        )
      );
      assert.equal(
        servers.some((s) => String(s.urls).startsWith('invalid:')),
        false
      );
    }
  );

  // 2. Cloudflare Calls dynamic TURN API
  await withEnv(
    {
      TURN_URLS: undefined,
      CF_TURN_KEY_ID: 'cf-key-id',
      CF_TURN_API_TOKEN: 'cf-secret-token',
      METERED_TURN_DOMAIN: undefined,
      METERED_API_KEY: undefined,
      RTC_ICE_CONFIG_URL: undefined,
    },
    async () => {
      let calledUrl = '';
      let authHeader = '';
      const servers = await resolveRtcIceServers((async (
        input: RequestInfo | URL,
        init?: RequestInit
      ) => {
        calledUrl = String(input);
        authHeader = (init?.headers as Record<string, string>)?.Authorization ?? '';
        return new Response(
          JSON.stringify({
            iceServers: [
              {
                urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:5349?transport=tcp'],
                username: 'cf-u',
                credential: 'cf-p',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch);

      assert.equal(
        calledUrl,
        'https://rtc.live.cloudflare.com/v1/turn/keys/cf-key-id/credentials/generate-ice-servers'
      );
      assert.equal(authHeader, 'Bearer cf-secret-token');
      assert.ok(
        servers.some(
          (s) =>
            Array.isArray(s.urls) &&
            s.urls.includes('turn:turn.cloudflare.com:3478?transport=udp') &&
            s.username === 'cf-u'
        )
      );
    }
  );

  // 3. Provider error falls back cleanly to default STUN servers
  await withEnv(
    {
      TURN_URLS: undefined,
      CF_TURN_KEY_ID: undefined,
      CF_TURN_API_TOKEN: undefined,
      METERED_TURN_DOMAIN: 'failing.metered.live',
      METERED_API_KEY: 'bad-key',
      RTC_ICE_CONFIG_URL: undefined,
    },
    async () => {
      const servers = await resolveRtcIceServers((async () => {
        throw new Error('Network failure');
      }) as unknown as typeof fetch);

      assert.deepEqual(servers, [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
      ]);
    }
  );
});

test('Accounts & Shop REST API: register, cookie/bearer auth, catalog, purchase, equip loadout, and logout', async () => {
  const srv = await startHttpTestServer();
  try {
    // 1. Catalog
    const catRes = await fetch(`${srv.baseUrl}/api/cosmetics/catalog`);
    assert.equal(catRes.status, 200);
    const catJson = (await catRes.json()) as { items: Array<{ itemId: string }> };
    assert.ok(catJson.items.some((i) => i.itemId === 'diceSkin:neon_crystal'));

    // 2. Guest /api/auth/me returns null account
    const guestMeRes = await fetch(`${srv.baseUrl}/api/auth/me`);
    assert.equal(guestMeRes.status, 200);
    const guestMeJson = (await guestMeRes.json()) as { account: unknown };
    assert.equal(guestMeJson.account, null);

    // 3. Unauthenticated purchase returns 401
    const unauthBuyRes = await fetch(`${srv.baseUrl}/api/shop/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId: 'diceSkin:neon_crystal' }),
    });
    assert.equal(unauthBuyRes.status, 401);

    // 4. Register creates account with 500 coins, sets HttpOnly cookie, and returns authToken
    const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'http_ty_phu',
        password: 'password123',
        displayName: 'Đại Gia HTTP',
      }),
    });
    assert.equal(regRes.status, 201);
    const setCookie = regRes.headers.get('set-cookie') || '';
    assert.match(setCookie, /bt_auth_token=/);
    const cookiePair = setCookie.split(';')[0];
    const regJson = (await regRes.json()) as {
      authToken: string;
      account: { accountId: string; coins: number; displayName: string };
    };
    assert.ok(regJson.authToken);
    assert.equal(regJson.account.coins, 500);
    assert.equal(regJson.account.displayName, 'Đại Gia HTTP');

    // 5. Cookie auth works on /api/auth/me
    const cookieMeRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(cookieMeRes.status, 200);
    const cookieMeJson = (await cookieMeRes.json()) as {
      account: { accountId: string } | null;
    };
    assert.equal(cookieMeJson.account?.accountId, regJson.account.accountId);

    // 6. Wrong login -> 401, correct login -> 200
    const badLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'http_ty_phu', password: 'wrong' }),
    });
    assert.equal(badLoginRes.status, 401);

    const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'http_ty_phu', password: 'password123' }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = (await loginRes.json()) as { authToken: string };
    const bearer = `Bearer ${loginJson.authToken}`;

    // 7. Purchase neon_crystal (420 Xu) -> 80 Xu remaining
    const buyRes = await fetch(`${srv.baseUrl}/api/shop/purchase`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: bearer,
      },
      body: JSON.stringify({ itemId: 'diceSkin:neon_crystal' }),
    });
    assert.equal(buyRes.status, 200);
    const buyJson = (await buyRes.json()) as {
      account: { coins: number; unlockedItems: string[] };
    };
    assert.equal(buyJson.account.coins, 80);
    assert.ok(buyJson.account.unlockedItems.includes('diceSkin:neon_crystal'));

    // 8. Equipping unowned item returns 403
    const unownedEquipRes = await fetch(`${srv.baseUrl}/api/account/loadout`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: bearer,
      },
      body: JSON.stringify({ loadout: { diceSkin: 'gold_9999' } }),
    });
    assert.equal(unownedEquipRes.status, 403);

    // 9. Equipping owned item succeeds
    const equipRes = await fetch(`${srv.baseUrl}/api/account/loadout`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: bearer,
      },
      body: JSON.stringify({
        loadout: {
          diceSkin: 'neon_crystal',
          titleId: 'rookie_tycoon',
        },
      }),
    });
    assert.equal(equipRes.status, 200);
    const equipJson = (await equipRes.json()) as {
      account: { loadout: { diceSkin: string; titleId: string } };
    };
    assert.equal(equipJson.account.loadout.diceSkin, 'neon_crystal');
    assert.equal(equipJson.account.loadout.titleId, 'rookie_tycoon');

    // 10. Logout clears cookie AND revokes previous bearer token via tokenVersion
    const logoutRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: bearer },
    });
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers.get('set-cookie') || '', /Max-Age=0/);

    const revokedMeRes = await fetch(`${srv.baseUrl}/api/auth/me`, {
      headers: { Authorization: bearer },
    });
    assert.equal(revokedMeRes.status, 200);
    const revokedMeJson = (await revokedMeRes.json()) as { account: unknown };
    assert.equal(revokedMeJson.account, null);
  } finally {
    await srv.close();
  }
});

test('A01-05: /api/auth/logout checks tokenVersion (blocks revoked replay writes) + auth rate limit, and account/shop routes enforce accountApiRateLimit', async () => {
  const srv1 = await startHttpTestServer({
    authRateLimitMax: 4,
    authRateLimitWindowMs: 60_000,
  });
  try {
    const regRes = await fetch(`${srv1.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'logout_replay_tester', password: 'password123' }),
    });
    assert.equal(regRes.status, 201);
    const { authToken, account } = (await regRes.json()) as {
      authToken: string;
      account: { accountId: string };
    };
    assert.equal(await srv1.accountStore.getTokenVersion(account.accountId), 0);

    const logout1 = await fetch(`${srv1.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(logout1.status, 200);
    assert.equal(await srv1.accountStore.getTokenVersion(account.accountId), 1);

    // Replaying already-revoked token must remain idempotent and NOT bump tokenVersion again
    const logoutReplay = await fetch(`${srv1.baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    assert.equal(logoutReplay.status, 200);
    assert.equal(await srv1.accountStore.getTokenVersion(account.accountId), 1);

    const logout3 = await fetch(`${srv1.baseUrl}/api/auth/logout`, {
      method: 'POST',
    });
    assert.equal(logout3.status, 200);

    // 5th auth call within window (register=1, logout1=2, logoutReplay=3, logout3=4 -> 5th hits 429)
    const logout4 = await fetch(`${srv1.baseUrl}/api/auth/logout`, {
      method: 'POST',
    });
    assert.equal(logout4.status, 429);
    const limitBody = (await logout4.json()) as { error?: string };
    assert.ok(limitBody.error);
  } finally {
    await srv1.close();
  }

  const srv2 = await startHttpTestServer({
    accountApiRateLimitMax: 4,
    accountApiRateLimitWindowMs: 60_000,
  });
  try {
    const regRes = await fetch(`${srv2.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'account_burst_tester', password: 'password123' }),
    });
    assert.equal(regRes.status, 201);
    const { authToken } = (await regRes.json()) as { authToken: string };
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    };

    const r1 = await fetch(`${srv2.baseUrl}/api/auth/me`, { headers: authHeaders });
    assert.equal(r1.status, 200);
    const r2 = await fetch(`${srv2.baseUrl}/api/account/profile`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ displayName: 'Tỷ Phú Burst' }),
    });
    assert.equal(r2.status, 200);
    const r3 = await fetch(`${srv2.baseUrl}/api/account/loadout`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ loadout: { titleId: 'rookie_tycoon' } }),
    });
    assert.equal(r3.status, 200);
    const r4 = await fetch(`${srv2.baseUrl}/api/auth/me`, { headers: authHeaders });
    assert.equal(r4.status, 200);

    const limitedMe = await fetch(`${srv2.baseUrl}/api/auth/me`, { headers: authHeaders });
    assert.equal(limitedMe.status, 429);
    assert.ok(((await limitedMe.json()) as { error?: string }).error);

    const limitedProfile = await fetch(`${srv2.baseUrl}/api/account/profile`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ displayName: 'Blocked' }),
    });
    assert.equal(limitedProfile.status, 429);
    assert.ok(((await limitedProfile.json()) as { error?: string }).error);

    const limitedPurchase = await fetch(`${srv2.baseUrl}/api/shop/purchase`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ itemId: 'diceSkin:neon_crystal' }),
    });
    assert.equal(limitedPurchase.status, 429);
    assert.ok(((await limitedPurchase.json()) as { error?: string }).error);

    const limitedLoadout = await fetch(`${srv2.baseUrl}/api/account/loadout`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ loadout: { titleId: 'rookie_tycoon' } }),
    });
    assert.equal(limitedLoadout.status, 429);
    assert.ok(((await limitedLoadout.json()) as { error?: string }).error);
  } finally {
    await srv2.close();
  }
});

test('REG-W1-02: REQUIRE_MONGODB=true enforces fail-fast startup and overrides ALLOW_MONGO_LOCAL_FALLBACK', () => {
  assert.throws(
    () => assertMongoRequirement('local', { REQUIRE_MONGODB: 'true' }),
    /REQUIRE_MONGODB=true/
  );
  assert.doesNotThrow(() =>
    assertMongoRequirement('mongodb', { REQUIRE_MONGODB: 'true' })
  );
  assert.doesNotThrow(() => assertMongoRequirement('local', {}));

  assert.equal(
    canFallbackToLocalAccountStore({
      REQUIRE_MONGODB: 'true',
      ALLOW_MONGO_LOCAL_FALLBACK: 'true',
    }),
    false
  );
  assert.equal(
    canFallbackToLocalAccountStore({
      ALLOW_MONGO_LOCAL_FALLBACK: 'true',
    }),
    true
  );
  assert.equal(canFallbackToLocalAccountStore({}), false);
});
