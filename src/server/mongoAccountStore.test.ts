import assert from 'node:assert/strict';
import test from 'node:test';
import type { Collection } from 'mongodb';
import {
  DAILY_FIRST_MATCH_BONUS,
  STARTER_COINS,
} from '../game/cosmetics';
import {
  AccountStoreError,
  MongoAccountStore,
  type MongoAccountDocument,
} from './accountStore';
import { initAccountStoreWithRetry } from './appServer';

function cloneDoc(doc: MongoAccountDocument): MongoAccountDocument {
  return {
    ...doc,
    unlockedItems: [...doc.unlockedItems],
    loadout: { ...doc.loadout },
    stats: { ...doc.stats },
    settledMatchKeys: [...doc.settledMatchKeys],
  };
}

function createInMemoryMongoAccountCollection(): Collection<MongoAccountDocument> {
  const docs = new Map<string, MongoAccountDocument>();

  const matchesFilter = (doc: MongoAccountDocument, filter: Record<string, unknown>): boolean => {
    for (const [key, cond] of Object.entries(filter)) {
      const value = (doc as unknown as Record<string, unknown>)[key];
      if (cond !== null && typeof cond === 'object' && !Array.isArray(cond)) {
        const ops = cond as Record<string, unknown>;
        if ('$gte' in ops && !(typeof value === 'number' && value >= Number(ops.$gte))) {
          return false;
        }
        if ('$ne' in ops) {
          if (Array.isArray(value)) {
            if (value.includes(ops.$ne)) return false;
          } else if (value === ops.$ne) {
            return false;
          }
        }
      } else if (value !== cond) {
        return false;
      }
    }
    return true;
  };

  const applyUpdate = (doc: MongoAccountDocument, update: Record<string, unknown>): void => {
    if (update.$inc && typeof update.$inc === 'object') {
      for (const [k, deltaRaw] of Object.entries(update.$inc as Record<string, number>)) {
        const delta = Number(deltaRaw);
        if (k === 'stats.matchesPlayed') {
          doc.stats.matchesPlayed += delta;
        } else if (k === 'stats.wins') {
          doc.stats.wins += delta;
        } else if (k === 'coins') {
          doc.coins += delta;
        } else if (k === 'tokenVersion') {
          doc.tokenVersion = (doc.tokenVersion ?? 0) + delta;
        }
      }
    }
    if (update.$addToSet && typeof update.$addToSet === 'object') {
      for (const [k, item] of Object.entries(update.$addToSet as Record<string, unknown>)) {
        if (k === 'unlockedItems' && typeof item === 'string' && !doc.unlockedItems.includes(item)) {
          doc.unlockedItems.push(item);
        }
      }
    }
    if (update.$push && typeof update.$push === 'object') {
      for (const [k, spec] of Object.entries(update.$push as Record<string, unknown>)) {
        if (k === 'settledMatchKeys' && spec && typeof spec === 'object') {
          const pushSpec = spec as { $each?: string[]; $slice?: number };
          const items = Array.isArray(pushSpec.$each) ? pushSpec.$each : [];
          doc.settledMatchKeys.push(...items);
          if (typeof pushSpec.$slice === 'number' && pushSpec.$slice < 0) {
            doc.settledMatchKeys = doc.settledMatchKeys.slice(pushSpec.$slice);
          }
        }
      }
    }
    if (update.$set && typeof update.$set === 'object') {
      Object.assign(doc, update.$set as Partial<MongoAccountDocument>);
    }
  };

  const fake = {
    createIndex: async () => 'usernameLower_1',
    insertOne: async (doc: MongoAccountDocument) => {
      await Promise.resolve();
      if (docs.has(doc._id)) {
        const err = new Error('Duplicate _id') as Error & { code: number };
        err.code = 11000;
        throw err;
      }
      for (const existing of docs.values()) {
        if (existing.usernameLower === doc.usernameLower) {
          const err = new Error('Duplicate usernameLower') as Error & { code: number };
          err.code = 11000;
          throw err;
        }
      }
      docs.set(doc._id, cloneDoc(doc));
      return { acknowledged: true, insertedId: doc._id };
    },
    findOne: async (filter: Record<string, unknown>) => {
      await Promise.resolve();
      for (const doc of docs.values()) {
        if (matchesFilter(doc, filter)) {
          return cloneDoc(doc);
        }
      }
      return null;
    },
    findOneAndUpdate: async (
      filter: Record<string, unknown>,
      update: Record<string, unknown>,
      options?: { returnDocument?: 'before' | 'after' }
    ) => {
      // Yield once so concurrent async callers interleave before hitting Mongo's atomic doc lock
      await Promise.resolve();
      for (const [id, doc] of docs.entries()) {
        if (matchesFilter(doc, filter)) {
          const before = cloneDoc(doc);
          applyUpdate(doc, update);
          docs.set(id, doc);
          return options?.returnDocument === 'before' ? before : cloneDoc(doc);
        }
      }
      return null;
    },
  };

  return fake as unknown as Collection<MongoAccountDocument>;
}

test('MongoAccountStore: registration, auth, display name, tokenVersion revocation, and atomic purchase concurrency', async () => {
  const col = createInMemoryMongoAccountCollection();
  const store = new MongoAccountStore('mongodb://127.0.0.1:27017/test', col);
  await store.init();

  const acc = await store.createAccount({
    username: 'MongoTyPhu_01',
    password: 'strong-password-1',
    displayName: 'Đại Gia',
  });
  assert.equal(acc.coins, STARTER_COINS);
  assert.equal(await store.getTokenVersion(acc.accountId), 0);

  await assert.rejects(
    () =>
      store.createAccount({
        username: 'mongotyphu_01',
        password: 'another-password-1',
      }),
    (err: unknown) => err instanceof AccountStoreError && err.code === 'USERNAME_TAKEN' && err.statusCode === 409
  );

  assert.equal(await store.authenticateUser('mongotyphu_01', 'wrong'), null);
  const authOk = await store.authenticateUser('mongotyphu_01', 'strong-password-1');
  assert.equal(authOk?.accountId, acc.accountId);

  const renamed = await store.updateDisplayName(acc.accountId, 'Tổng Tài');
  assert.equal(renamed.displayName, 'Tổng Tài');

  // Revoke sessions bumps tokenVersion atomically
  assert.equal(await store.revokeSessions(acc.accountId), 1);
  assert.equal(await store.revokeSessions(acc.accountId), 2);
  assert.equal(await store.getTokenVersion(acc.accountId), 2);

  // Two concurrent purchases of the SAME item: strictly 1 succeeds, 1 fails with ALREADY_OWNED
  const concurrentSame = await Promise.allSettled([
    store.purchaseCosmeticItem(acc.accountId, 'diceSkin:ivory_royal'),
    store.purchaseCosmeticItem(acc.accountId, 'diceSkin:ivory_royal'),
  ]);
  assert.equal(concurrentSame.filter((r) => r.status === 'fulfilled').length, 1);
  const sameReject = concurrentSame.find((r) => r.status === 'rejected') as PromiseRejectedResult;
  assert.ok(sameReject.reason instanceof AccountStoreError);
  assert.equal(sameReject.reason.code, 'ALREADY_OWNED');

  // After 180 Xu spent (320 remaining), two concurrent 180+ Xu purchases can only fill ONE!
  // Purchase titleId:old_quarter_magnate (160) & flexVfx:spark_gold (220) -> 160 + 220 = 380 > 320!
  const raceDiff = await Promise.allSettled([
    store.purchaseCosmeticItem(acc.accountId, 'titleId:old_quarter_magnate'),
    store.purchaseCosmeticItem(acc.accountId, 'flexVfx:spark_gold'),
  ]);
  assert.equal(raceDiff.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(raceDiff.filter((r) => r.status === 'rejected').length, 1);
  const finalAcc = await store.findById(acc.accountId);
  assert.ok(finalAcc && finalAcc.coins >= 0);
});

test('MongoAccountStore: concurrent settleMatchReward is strictly idempotent and daily bonus grants once per day', async () => {
  const col = createInMemoryMongoAccountCollection();
  const store = new MongoAccountStore('mongodb://127.0.0.1:27017/test', col);
  await store.init();

  const acc = await store.createAccount({
    username: 'MongoSettler',
    password: 'strong-password-2',
  });

  // Concurrent double-settlement of same matchKey -> strictly 1 applied: true
  const [resA, resB] = await Promise.all([
    store.settleMatchReward({
      accountId: acc.accountId,
      matchKey: 'ROOMX:1',
      turnCount: 10,
      rankIndex: 0,
      isTeamMode: false,
      isTeamWinner: false,
      humanCount: 2,
      awardsCount: 1,
      wonMatch: true,
      dateKey: '2026-12-08',
    }),
    store.settleMatchReward({
      accountId: acc.accountId,
      matchKey: 'ROOMX:1',
      turnCount: 10,
      rankIndex: 0,
      isTeamMode: false,
      isTeamWinner: false,
      humanCount: 2,
      awardsCount: 1,
      wonMatch: true,
      dateKey: '2026-12-08',
    }),
  ]);

  const appliedCount = [resA, resB].filter((r) => r.applied).length;
  assert.equal(appliedCount, 1);
  const appliedReward = [resA, resB].find((r) => r.applied)!.reward;
  assert.equal(appliedReward.dailyBonusCoins, DAILY_FIRST_MATCH_BONUS);

  const afterFirst = await store.findById(acc.accountId);
  assert.equal(afterFirst?.coins, STARTER_COINS + appliedReward.totalCoins);
  assert.equal(afterFirst?.stats.matchesPlayed, 1);
  assert.equal(afterFirst?.stats.wins, 1);

  // Second match on SAME UTC+7 dateKey gives base/rank reward WITHOUT duplicate daily bonus
  const secondSameDay = await store.settleMatchReward({
    accountId: acc.accountId,
    matchKey: 'ROOMX:2',
    turnCount: 10,
    rankIndex: 0,
    isTeamMode: false,
    isTeamWinner: false,
    humanCount: 2,
    awardsCount: 0,
    wonMatch: true,
    dateKey: '2026-12-08',
  });
  assert.equal(secondSameDay.applied, true);
  assert.equal(secondSameDay.reward.dailyBonusCoins, 0);
});

test('initAccountStoreWithRetry retries transient failures and fails fast when all attempts fail', async () => {
  let attempts = 0;
  await initAccountStoreWithRetry(
    {
      init: async () => {
        attempts += 1;
        if (attempts < 3) {
          throw new Error(`transient-${attempts}`);
        }
      },
    },
    { maxAttempts: 3, backoffMs: [5, 5] }
  );
  assert.equal(attempts, 3);

  await assert.rejects(
    () =>
      initAccountStoreWithRetry(
        {
          init: async () => {
            throw new Error('mongo-unreachable');
          },
        },
        { maxAttempts: 3, backoffMs: [5, 5] }
      ),
    (err: unknown) => err instanceof Error && err.message === 'mongo-unreachable'
  );
});
