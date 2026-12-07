import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_COSMETIC_SLOTS,
  AWARD_BONUS_COINS,
  COSMETIC_CATALOG,
  DAILY_FIRST_MATCH_BONUS,
  DEFAULT_COSMETIC_LOADOUT,
  MIN_REWARD_TURNS,
  STARTER_UNLOCKED_ITEM_IDS,
  computeOnlineMatchCoinReward,
  formatVietnamDateKey,
  getAvatarAccessoryMeta,
  getAvatarBackdropMeta,
  getAvatarSuitMeta,
  getBuildingThemeMeta,
  getCosmeticItemId,
  getTokenFinishMeta,
  getTokenTrailMeta,
  sanitizeCosmeticLoadout,
} from './cosmetics';

test('COSMETIC_CATALOG defines unique itemIds across all 11 slots and starter defaults are free', () => {
  const seen = new Set<string>();
  const slots = new Set<string>();
  for (const item of COSMETIC_CATALOG) {
    assert.equal(seen.has(item.itemId), false, `Duplicate itemId: ${item.itemId}`);
    seen.add(item.itemId);
    slots.add(item.slot);
    assert.equal(item.itemId, getCosmeticItemId(item.slot, item.value));
    if (item.starterUnlocked) {
      assert.equal(item.priceCoins, 0);
      assert.ok(STARTER_UNLOCKED_ITEM_IDS.includes(item.itemId));
    }
  }
  assert.deepEqual(
    Array.from(slots).sort(),
    [...ALL_COSMETIC_SLOTS].sort()
  );
  for (const starterId of STARTER_UNLOCKED_ITEM_IDS) {
    assert.ok(seen.has(starterId), `Missing catalog entry for starter item: ${starterId}`);
  }
});

test('sanitizeCosmeticLoadout enforces ownership, preserves backward compat, and supports Phase 2 metadata', () => {
  const onlyStarter = sanitizeCosmeticLoadout(
    {
      diceSkin: 'gold_9999',
      vaultStyle: 'cash',
      hudFrame: 'neon_cyber',
      titleId: 'rookie_tycoon',
      flexVfx: 'golden_shower',
      buildingTheme: 'cyber_neon',
      tokenFinish: 'midnight_neon',
      tokenTrail: 'neon_ring',
      avatarSuit: 'imperial_gold',
      avatarAccessory: 'gold_crown',
      avatarBackdrop: 'golden_vault',
    },
    STARTER_UNLOCKED_ITEM_IDS
  );

  assert.deepEqual(onlyStarter, {
    ...DEFAULT_COSMETIC_LOADOUT,
    vaultStyle: 'cash',
    titleId: 'rookie_tycoon',
  });

  // Legacy Phase 1 5-field loadout safely receives Phase 2 defaults
  const legacyPhase1 = sanitizeCosmeticLoadout(
    {
      diceSkin: 'gold_9999',
      vaultStyle: 'bullion',
      hudFrame: 'obsidian_gold',
      titleId: 'property_emperor',
      flexVfx: 'golden_shower',
    },
    [
      ...STARTER_UNLOCKED_ITEM_IDS,
      'diceSkin:gold_9999',
      'vaultStyle:bullion',
      'hudFrame:obsidian_gold',
      'titleId:property_emperor',
      'flexVfx:golden_shower',
    ]
  );

  assert.deepEqual(legacyPhase1, {
    ...DEFAULT_COSMETIC_LOADOUT,
    diceSkin: 'gold_9999',
    vaultStyle: 'bullion',
    hudFrame: 'obsidian_gold',
    titleId: 'property_emperor',
    flexVfx: 'golden_shower',
  });

  const withPhase2Owned = sanitizeCosmeticLoadout(
    {
      buildingTheme: 'cyber_neon',
      tokenFinish: 'midnight_neon',
      tokenTrail: 'neon_ring',
      avatarSuit: 'imperial_gold',
      avatarAccessory: 'gold_crown',
      avatarBackdrop: 'golden_vault',
    },
    [
      ...STARTER_UNLOCKED_ITEM_IDS,
      'buildingTheme:cyber_neon',
      'tokenFinish:midnight_neon',
      'tokenTrail:neon_ring',
      'avatarSuit:imperial_gold',
      'avatarAccessory:gold_crown',
      'avatarBackdrop:golden_vault',
    ]
  );

  assert.deepEqual(withPhase2Owned, {
    ...DEFAULT_COSMETIC_LOADOUT,
    buildingTheme: 'cyber_neon',
    tokenFinish: 'midnight_neon',
    tokenTrail: 'neon_ring',
    avatarSuit: 'imperial_gold',
    avatarAccessory: 'gold_crown',
    avatarBackdrop: 'golden_vault',
  });

  const invalid = sanitizeCosmeticLoadout({
    diceSkin: 'hacked_skin' as never,
    vaultStyle: 'diamond' as never,
    buildingTheme: 'spaceship' as never,
    avatarAccessory: 'laser_sword' as never,
  });
  assert.deepEqual(invalid, DEFAULT_COSMETIC_LOADOUT);

  assert.equal(getBuildingThemeMeta('indochine_heritage').architectureOverride, 'heritage');
  assert.equal(getTokenFinishMeta('midnight_neon').showPedestalAura, true);
  assert.equal(getTokenTrailMeta('neon_ring').emitSparks, true);
  assert.equal(getAvatarSuitMeta('imperial_gold').suitHex, 0xd97706);
  assert.equal(getAvatarAccessoryMeta('gold_crown').id, 'gold_crown');
  assert.equal(getAvatarBackdropMeta('cyber_grid').isDark, true);
});

test('formatVietnamDateKey resolves UTC+7 calendar day accurately across midnight', () => {
  const beforeVnMidnight = Date.parse('2026-12-07T16:59:59.000Z');
  const atVnMidnight = Date.parse('2026-12-07T17:00:00.000Z');
  assert.equal(formatVietnamDateKey(beforeVnMidnight), '2026-12-07');
  assert.equal(formatVietnamDateKey(atVnMidnight), '2026-12-08');
});

test('computeOnlineMatchCoinReward handles minimum turns, FFA ranks, 2v2 teams, solo bot scaling, awards, and daily bonus', () => {
  const tooShort = computeOnlineMatchCoinReward({
    turnCount: MIN_REWARD_TURNS - 1,
    rankIndex: 0,
    isTeamMode: false,
    isTeamWinner: false,
    humanCount: 2,
    awardsCount: 2,
    eligibleForDailyBonus: true,
  });
  assert.equal(tooShort.eligible, false);
  assert.equal(tooShort.totalCoins, 0);

  const ffaFirstWithBonus = computeOnlineMatchCoinReward({
    turnCount: 8,
    rankIndex: 0,
    isTeamMode: false,
    isTeamWinner: false,
    humanCount: 3,
    awardsCount: 2,
    eligibleForDailyBonus: true,
  });
  assert.equal(ffaFirstWithBonus.eligible, true);
  assert.equal(ffaFirstWithBonus.baseCoins, 180);
  assert.equal(ffaFirstWithBonus.awardCoins, 2 * AWARD_BONUS_COINS);
  assert.equal(ffaFirstWithBonus.dailyBonusCoins, DAILY_FIRST_MATCH_BONUS);
  assert.equal(ffaFirstWithBonus.scaleFactor, 1);
  assert.equal(ffaFirstWithBonus.totalCoins, 180 + 60 + DAILY_FIRST_MATCH_BONUS);

  const ffaSecond = computeOnlineMatchCoinReward({
    turnCount: 10,
    rankIndex: 1,
    isTeamMode: false,
    isTeamWinner: false,
    humanCount: 2,
    awardsCount: 0,
    eligibleForDailyBonus: false,
  });
  assert.equal(ffaSecond.baseCoins, 110);
  assert.equal(ffaSecond.totalCoins, 110);

  const soloVsBots = computeOnlineMatchCoinReward({
    turnCount: 12,
    rankIndex: 0,
    isTeamMode: false,
    isTeamWinner: false,
    humanCount: 1,
    awardsCount: 1,
    eligibleForDailyBonus: false,
  });
  assert.equal(soloVsBots.scaleFactor, 0.5);
  assert.equal(soloVsBots.baseCoins, 90);
  assert.equal(soloVsBots.awardCoins, 15);
  assert.equal(soloVsBots.totalCoins, 105);

  const team2v2Loss = computeOnlineMatchCoinReward({
    turnCount: 10,
    rankIndex: 1,
    isTeamMode: true,
    isTeamWinner: false,
    humanCount: 4,
    awardsCount: 1,
    eligibleForDailyBonus: false,
  });
  assert.equal(team2v2Loss.baseCoins, 80);
  assert.equal(team2v2Loss.awardCoins, 30);
  assert.equal(team2v2Loss.totalCoins, 110);
});
