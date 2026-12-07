import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  DAILY_FIRST_MATCH_BONUS,
  STARTER_COINS,
  STARTER_UNLOCKED_ITEM_IDS,
} from '../game/cosmetics';
import { AccountStoreError, LocalFileAccountStore } from './accountStore';

test('AccountStore: registration, duplicate prevention, password verification, and display name updates', async () => {
  const store = new LocalFileAccountStore(null);
  await store.init();

  const created = await store.createAccount({
    username: 'TyPhu_01',
    password: 'secret-password',
    displayName: 'Minh Khôi',
  });
  assert.equal(created.username, 'TyPhu_01');
  assert.equal(created.displayName, 'Minh Khôi');
  assert.equal(created.coins, STARTER_COINS);
  assert.deepEqual(created.unlockedItems, [...STARTER_UNLOCKED_ITEM_IDS]);

  await assert.rejects(
    () =>
      store.createAccount({
        username: 'typhu_01',
        password: 'another-password',
      }),
    (err: unknown) => err instanceof AccountStoreError && err.code === 'USERNAME_TAKEN'
  );

  const authFail = await store.authenticateUser('TyPhu_01', 'wrong-password');
  assert.equal(authFail, null);

  const authOk = await store.authenticateUser('typhu_01', 'secret-password');
  assert.equal(authOk?.accountId, created.accountId);

  const renamed = await store.updateDisplayName(created.accountId, 'Chủ Tịch Mới');
  assert.equal(renamed.displayName, 'Chủ Tịch Mới');
});

test('AccountStore: atomic purchase checks insufficient coins, already owned, concurrent buys, and equip ownership', async () => {
  const store = new LocalFileAccountStore(null);
  await store.init();

  const acc = await store.createAccount({
    username: 'shopper_1',
    password: 'password123',
  });

  // 1. Purchase valid item (180 Xu from 500 Xu -> 320 Xu)
  const afterBuy = await store.purchaseCosmeticItem(acc.accountId, 'diceSkin:ivory_royal');
  assert.equal(afterBuy.coins, STARTER_COINS - 180);
  assert.ok(afterBuy.unlockedItems.includes('diceSkin:ivory_royal'));

  // 2. Duplicate purchase fails cleanly
  await assert.rejects(
    () => store.purchaseCosmeticItem(acc.accountId, 'diceSkin:ivory_royal'),
    (err: unknown) => err instanceof AccountStoreError && err.code === 'ALREADY_OWNED'
  );

  // 3. Concurrent purchase of same item succeeds once & fails once
  const concurrent = await Promise.allSettled([
    store.purchaseCosmeticItem(acc.accountId, 'titleId:old_quarter_magnate'),
    store.purchaseCosmeticItem(acc.accountId, 'titleId:old_quarter_magnate'),
  ]);
  const fulfilled = concurrent.filter((r) => r.status === 'fulfilled');
  const rejected = concurrent.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);

  const currentAfterConcurrent = await store.findById(acc.accountId);
  assert.equal(currentAfterConcurrent?.coins, STARTER_COINS - 180 - 160); // 160 left

  // 4. Insufficient coins rejected
  await assert.rejects(
    () => store.purchaseCosmeticItem(acc.accountId, 'diceSkin:gold_9999'),
    (err: unknown) => err instanceof AccountStoreError && err.code === 'INSUFFICIENT_COINS'
  );

  // 5. Equipping unowned item rejected with ITEM_NOT_OWNED
  await assert.rejects(
    () => store.equipLoadout(acc.accountId, { diceSkin: 'gold_9999' }),
    (err: unknown) => err instanceof AccountStoreError && err.code === 'ITEM_NOT_OWNED'
  );

  // 6. Equipping owned items succeeds
  const equipped = await store.equipLoadout(acc.accountId, {
    diceSkin: 'ivory_royal',
    titleId: 'old_quarter_magnate',
    vaultStyle: 'cash',
  });
  assert.equal(equipped.loadout.diceSkin, 'ivory_royal');
  assert.equal(equipped.loadout.titleId, 'old_quarter_magnate');
  assert.equal(equipped.loadout.vaultStyle, 'cash');
});

test('AccountStore: match coin settlement enforces minimum turns, daily bonus once per UTC+7 day, idempotency, and disk persistence', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-account-store-'));
  const filePath = path.join(tmpDir, 'accounts.json');

  try {
    const store1 = new LocalFileAccountStore(filePath);
    await store1.init();
    const acc = await store1.createAccount({
      username: 'winner_pro',
      password: 'password123',
    });

    // Short match (<6 turns) gives 0 coins & does NOT consume daily bonus
    const shortRes = await store1.settleMatchReward({
      accountId: acc.accountId,
      matchKey: 'ROOM1:2',
      turnCount: 4,
      rankIndex: 0,
      isTeamMode: false,
      isTeamWinner: false,
      humanCount: 2,
      awardsCount: 1,
      wonMatch: true,
      dateKey: '2026-12-07',
    });
    assert.equal(shortRes.applied, true);
    assert.equal(shortRes.reward.eligible, false);
    assert.equal(shortRes.account?.coins, STARTER_COINS);
    assert.equal(shortRes.account?.lastDailyBonusDate, null);

    // Valid match >= 6 turns awards rank + awards + daily bonus
    const fullRes = await store1.settleMatchReward({
      accountId: acc.accountId,
      matchKey: 'ROOM1:3',
      turnCount: 9,
      rankIndex: 0,
      isTeamMode: false,
      isTeamWinner: false,
      humanCount: 2,
      awardsCount: 1,
      wonMatch: true,
      dateKey: '2026-12-07',
    });
    assert.equal(fullRes.applied, true);
    assert.equal(fullRes.reward.eligible, true);
    assert.equal(fullRes.reward.totalCoins, 180 + 30 + DAILY_FIRST_MATCH_BONUS);
    assert.equal(
      fullRes.account?.coins,
      STARTER_COINS + 180 + 30 + DAILY_FIRST_MATCH_BONUS
    );
    assert.equal(fullRes.account?.stats.wins, 1);
    assert.equal(fullRes.account?.stats.matchesPlayed, 1);

    // Duplicate matchKey is idempotent (no double payout)
    const dupRes = await store1.settleMatchReward({
      accountId: acc.accountId,
      matchKey: 'ROOM1:3',
      turnCount: 9,
      rankIndex: 0,
      isTeamMode: false,
      isTeamWinner: false,
      humanCount: 2,
      awardsCount: 1,
      wonMatch: true,
      dateKey: '2026-12-07',
    });
    assert.equal(dupRes.applied, false);
    assert.equal(
      dupRes.account?.coins,
      STARTER_COINS + 180 + 30 + DAILY_FIRST_MATCH_BONUS
    );

    // Second match same day gets no daily bonus
    const secondSameDay = await store1.settleMatchReward({
      accountId: acc.accountId,
      matchKey: 'ROOM1:4',
      turnCount: 8,
      rankIndex: 1,
      isTeamMode: false,
      isTeamWinner: false,
      humanCount: 2,
      awardsCount: 0,
      wonMatch: false,
      dateKey: '2026-12-07',
    });
    assert.equal(secondSameDay.reward.dailyBonusCoins, 0);
    assert.equal(secondSameDay.reward.totalCoins, 110);

    // Phase 2 cosmetic purchase + equip persists across reload
    await store1.purchaseCosmeticItem(acc.accountId, 'buildingTheme:indochine_heritage');
    await store1.purchaseCosmeticItem(acc.accountId, 'avatarAccessory:aviator_shades');
    await store1.equipLoadout(acc.accountId, {
      buildingTheme: 'indochine_heritage',
      avatarAccessory: 'aviator_shades',
    });
    await store1.close();

    // Reload from disk in fresh LocalFileAccountStore instance
    const store2 = new LocalFileAccountStore(filePath);
    await store2.init();
    const reloaded = await store2.findById(acc.accountId);
    assert.equal(
      reloaded?.coins,
      STARTER_COINS + 180 + 30 + DAILY_FIRST_MATCH_BONUS + 110 - 260 - 220
    );
    assert.equal(reloaded?.loadout.buildingTheme, 'indochine_heritage');
    assert.equal(reloaded?.loadout.avatarAccessory, 'aviator_shades');
    assert.equal(reloaded?.stats.matchesPlayed, 2);
    assert.equal(reloaded?.stats.wins, 1);
    await store2.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
