import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { MongoClient, type Collection } from 'mongodb';
import {
  ALL_COSMETIC_SLOTS,
  DEFAULT_COSMETIC_LOADOUT,
  STARTER_COINS,
  STARTER_UNLOCKED_ITEM_IDS,
  computeOnlineMatchCoinReward,
  findCosmeticItem,
  formatVietnamDateKey,
  getCosmeticItemId,
  sanitizeCosmeticLoadout,
  type MatchCoinRewardSummary,
  type PlayerCosmeticLoadout,
  type PublicAccountProfile,
} from '../game/cosmetics';
import {
  hashPasswordAsync,
  sanitizeDisplayName,
  validatePassword,
  validateUsername,
  verifyPasswordAsync,
} from './authService';

export class AccountStoreError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, statusCode: number, message: string) {
    super(message);
    this.name = 'AccountStoreError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface AccountRecord {
  accountId: string;
  username: string;
  usernameLower: string;
  displayName: string;
  passwordHash: string;
  tokenVersion: number;
  coins: number;
  unlockedItems: string[];
  loadout: PlayerCosmeticLoadout;
  stats: {
    matchesPlayed: number;
    wins: number;
  };
  lastDailyBonusDate: string | null;
  settledMatchKeys: string[];
  createdAt: number;
  updatedAt: number;
}

export interface MongoAccountDocument {
  _id: string;
  username: string;
  usernameLower: string;
  displayName: string;
  passwordHash: string;
  tokenVersion?: number;
  coins: number;
  unlockedItems: string[];
  loadout: PlayerCosmeticLoadout;
  stats: {
    matchesPlayed: number;
    wins: number;
  };
  lastDailyBonusDate: string | null;
  settledMatchKeys: string[];
  createdAt: number;
  updatedAt: number;
}

export interface CreateAccountInput {
  username: string;
  password: string;
  displayName?: string;
}

export interface SettleMatchRewardInput {
  accountId: string;
  matchKey: string;
  turnCount: number;
  rankIndex: number;
  isTeamMode: boolean;
  isTeamWinner: boolean;
  humanCount: number;
  awardsCount: number;
  wonMatch: boolean;
  dateKey?: string;
}

export interface SettleMatchRewardResult {
  applied: boolean;
  reward: MatchCoinRewardSummary;
  account: PublicAccountProfile | null;
}

export interface AccountStore {
  readonly backendKind: 'mongodb' | 'local';
  init: () => Promise<void>;
  close: () => Promise<void>;
  createAccount: (input: CreateAccountInput) => Promise<PublicAccountProfile>;
  authenticateUser: (username: string, password: string) => Promise<PublicAccountProfile | null>;
  findById: (accountId: string) => Promise<PublicAccountProfile | null>;
  getTokenVersion: (accountId: string) => Promise<number | null>;
  revokeSessions: (accountId: string) => Promise<number | null>;
  updateDisplayName: (accountId: string, displayName: string) => Promise<PublicAccountProfile>;
  purchaseCosmeticItem: (accountId: string, itemId: string) => Promise<PublicAccountProfile>;
  equipLoadout: (
    accountId: string,
    partialLoadout: Partial<PlayerCosmeticLoadout>
  ) => Promise<PublicAccountProfile>;
  settleMatchReward: (input: SettleMatchRewardInput) => Promise<SettleMatchRewardResult>;
}

const COSMETIC_SLOTS = ALL_COSMETIC_SLOTS;

function mergeUnlockedItems(existing: readonly string[] | undefined): string[] {
  return Array.from(new Set([...STARTER_UNLOCKED_ITEM_IDS, ...(existing ?? [])]));
}

export function toPublicAccountProfile(record: AccountRecord): PublicAccountProfile {
  const unlockedItems = mergeUnlockedItems(record.unlockedItems);
  return {
    accountId: record.accountId,
    username: record.username,
    displayName: record.displayName,
    coins: Math.max(0, Math.floor(record.coins || 0)),
    unlockedItems,
    loadout: sanitizeCosmeticLoadout(record.loadout, unlockedItems),
    stats: {
      matchesPlayed: Math.max(0, Math.floor(record.stats?.matchesPlayed ?? 0)),
      wins: Math.max(0, Math.floor(record.stats?.wins ?? 0)),
    },
    lastDailyBonusDate: record.lastDailyBonusDate ?? null,
  };
}

function normalizeTokenVersion(raw: unknown): number {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 ? raw : 0;
}

function fromMongoDoc(doc: MongoAccountDocument): AccountRecord {
  const unlockedItems = mergeUnlockedItems(doc.unlockedItems);
  return {
    accountId: doc._id,
    username: doc.username,
    usernameLower: doc.usernameLower,
    displayName: doc.displayName,
    passwordHash: doc.passwordHash,
    tokenVersion: normalizeTokenVersion(doc.tokenVersion),
    coins: doc.coins,
    unlockedItems,
    loadout: sanitizeCosmeticLoadout(doc.loadout, unlockedItems),
    stats: {
      matchesPlayed: doc.stats?.matchesPlayed ?? 0,
      wins: doc.stats?.wins ?? 0,
    },
    lastDailyBonusDate: doc.lastDailyBonusDate ?? null,
    settledMatchKeys: Array.isArray(doc.settledMatchKeys) ? [...doc.settledMatchKeys] : [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function buildValidatedNextLoadout(
  current: PlayerCosmeticLoadout,
  unlockedItems: readonly string[],
  partialLoadout: Partial<PlayerCosmeticLoadout>
): PlayerCosmeticLoadout {
  if (!partialLoadout || typeof partialLoadout !== 'object' || Array.isArray(partialLoadout)) {
    throw new AccountStoreError('INVALID_INPUT', 400, 'Dữ liệu trang bị không hợp lệ.');
  }

  const unlockedSet = new Set(mergeUnlockedItems(unlockedItems));
  const merged: PlayerCosmeticLoadout = { ...current };

  for (const slot of COSMETIC_SLOTS) {
    if (!(slot in partialLoadout) || partialLoadout[slot] === undefined) {
      continue;
    }
    const rawVal = partialLoadout[slot];
    if (typeof rawVal !== 'string') {
      throw new AccountStoreError('INVALID_INPUT', 400, 'Giá trị trang bị không hợp lệ.');
    }
    const itemId = getCosmeticItemId(slot, rawVal);
    if (!findCosmeticItem(itemId)) {
      throw new AccountStoreError('ITEM_NOT_FOUND', 404, 'Không tìm thấy vật phẩm trang bị.');
    }
    if (!unlockedSet.has(itemId)) {
      throw new AccountStoreError(
        'ITEM_NOT_OWNED',
        403,
        'Bạn chưa sở hữu vật phẩm này. Hãy mua trong Shop trước!'
      );
    }
    (merged as unknown as Record<string, string>)[slot] = rawVal;
  }

  return sanitizeCosmeticLoadout(merged, Array.from(unlockedSet));
}

function createZeroIneligibleReward(turnCount: number): MatchCoinRewardSummary {
  return computeOnlineMatchCoinReward({
    turnCount,
    rankIndex: 0,
    isTeamMode: false,
    isTeamWinner: false,
    humanCount: 1,
    awardsCount: 0,
    eligibleForDailyBonus: false,
  });
}

export class LocalFileAccountStore implements AccountStore {
  readonly backendKind = 'local' as const;
  private readonly filePath: string | null;
  private readonly recordsById = new Map<string, AccountRecord>();
  private readonly idByUsernameLower = new Map<string, string>();
  private initialized = false;
  private persistDirty = false;
  private persistLoopPromise: Promise<void> | null = null;

  constructor(filePath: string | null = null) {
    this.filePath = filePath;
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    if (!this.filePath) return;

    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = await fs.promises.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return;

      for (const entry of parsed) {
        if (!entry || typeof entry !== 'object') continue;
        const rec = entry as Partial<AccountRecord>;
        if (!rec.accountId || !rec.usernameLower || !rec.username || !rec.passwordHash) {
          continue;
        }
        const unlockedItems = mergeUnlockedItems(rec.unlockedItems);
        const normalized: AccountRecord = {
          accountId: String(rec.accountId),
          username: String(rec.username),
          usernameLower: String(rec.usernameLower),
          displayName: sanitizeDisplayName(rec.displayName, String(rec.username)),
          passwordHash: String(rec.passwordHash),
          tokenVersion: normalizeTokenVersion(rec.tokenVersion),
          coins: Number.isFinite(rec.coins) ? Math.max(0, Math.floor(rec.coins!)) : 0,
          unlockedItems,
          loadout: sanitizeCosmeticLoadout(rec.loadout, unlockedItems),
          stats: {
            matchesPlayed: rec.stats?.matchesPlayed ?? 0,
            wins: rec.stats?.wins ?? 0,
          },
          lastDailyBonusDate: rec.lastDailyBonusDate ?? null,
          settledMatchKeys: Array.isArray(rec.settledMatchKeys)
            ? rec.settledMatchKeys.slice(-30)
            : [],
          createdAt: rec.createdAt ?? Date.now(),
          updatedAt: rec.updatedAt ?? Date.now(),
        };
        this.recordsById.set(normalized.accountId, normalized);
        this.idByUsernameLower.set(normalized.usernameLower, normalized.accountId);
      }
    } catch {
      // Start clean if local persistence file is unreadable or corrupted
    }
  }

  async close(): Promise<void> {
    this.schedulePersist();
    await this.flushPersist();
  }

  private schedulePersist(): void {
    if (!this.filePath) return;
    this.persistDirty = true;
    if (!this.persistLoopPromise) {
      this.persistLoopPromise = this.runPersistLoop().finally(() => {
        this.persistLoopPromise = null;
      });
    }
  }

  private async runPersistLoop(): Promise<void> {
    while (this.persistDirty) {
      this.persistDirty = false;
      if (!this.filePath) return;
      const dir = path.dirname(this.filePath);
      await fs.promises.mkdir(dir, { recursive: true });
      const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.${Math.random()
        .toString(36)
        .slice(2, 7)}.tmp`;
      const serialized = JSON.stringify(Array.from(this.recordsById.values()), null, 2);
      await fs.promises.writeFile(tmpPath, serialized, 'utf8');
      await fs.promises.rename(tmpPath, this.filePath);
    }
  }

  async flushPersist(): Promise<void> {
    while (this.persistDirty || this.persistLoopPromise) {
      if (!this.persistLoopPromise && this.persistDirty) {
        this.schedulePersist();
      }
      if (this.persistLoopPromise) {
        await this.persistLoopPromise;
      }
    }
  }

  async createAccount(input: CreateAccountInput): Promise<PublicAccountProfile> {
    await this.init();
    const userCheck = validateUsername(input.username);
    if (!userCheck.ok) {
      throw new AccountStoreError('INVALID_INPUT', 400, userCheck.error ?? 'Tên đăng nhập không hợp lệ.');
    }
    const passCheck = validatePassword(input.password);
    if (!passCheck.ok) {
      throw new AccountStoreError('INVALID_INPUT', 400, passCheck.error ?? 'Mật khẩu không hợp lệ.');
    }
    if (this.idByUsernameLower.has(userCheck.usernameLower)) {
      throw new AccountStoreError('USERNAME_TAKEN', 409, 'Tên đăng nhập này đã có người sử dụng.');
    }

    const passwordHash = await hashPasswordAsync(passCheck.password);
    if (this.idByUsernameLower.has(userCheck.usernameLower)) {
      throw new AccountStoreError('USERNAME_TAKEN', 409, 'Tên đăng nhập này đã có người sử dụng.');
    }

    const now = Date.now();
    const record: AccountRecord = {
      accountId: crypto.randomUUID(),
      username: userCheck.username,
      usernameLower: userCheck.usernameLower,
      displayName: sanitizeDisplayName(input.displayName, userCheck.username),
      passwordHash,
      tokenVersion: 0,
      coins: STARTER_COINS,
      unlockedItems: [...STARTER_UNLOCKED_ITEM_IDS],
      loadout: { ...DEFAULT_COSMETIC_LOADOUT },
      stats: {
        matchesPlayed: 0,
        wins: 0,
      },
      lastDailyBonusDate: null,
      settledMatchKeys: [],
      createdAt: now,
      updatedAt: now,
    };

    this.recordsById.set(record.accountId, record);
    this.idByUsernameLower.set(record.usernameLower, record.accountId);
    this.schedulePersist();
    return toPublicAccountProfile(record);
  }

  async authenticateUser(
    username: string,
    password: string
  ): Promise<PublicAccountProfile | null> {
    await this.init();
    const trimmed = typeof username === 'string' ? username.trim().toLowerCase() : '';
    if (!trimmed || typeof password !== 'string') return null;
    const id = this.idByUsernameLower.get(trimmed);
    if (!id) return null;
    const rec = this.recordsById.get(id);
    if (!rec) return null;
    if (!(await verifyPasswordAsync(password, rec.passwordHash))) {
      return null;
    }
    return toPublicAccountProfile(rec);
  }

  async findById(accountId: string): Promise<PublicAccountProfile | null> {
    await this.init();
    const rec = this.recordsById.get(accountId);
    return rec ? toPublicAccountProfile(rec) : null;
  }

  async getTokenVersion(accountId: string): Promise<number | null> {
    await this.init();
    const rec = this.recordsById.get(accountId);
    return rec ? normalizeTokenVersion(rec.tokenVersion) : null;
  }

  async revokeSessions(accountId: string): Promise<number | null> {
    await this.init();
    const rec = this.recordsById.get(accountId);
    if (!rec) return null;
    rec.tokenVersion = normalizeTokenVersion(rec.tokenVersion) + 1;
    rec.updatedAt = Date.now();
    this.schedulePersist();
    return rec.tokenVersion;
  }

  async updateDisplayName(
    accountId: string,
    displayName: string
  ): Promise<PublicAccountProfile> {
    await this.init();
    const rec = this.recordsById.get(accountId);
    if (!rec) {
      throw new AccountStoreError('NOT_FOUND', 404, 'Không tìm thấy tài khoản.');
    }
    rec.displayName = sanitizeDisplayName(displayName, rec.username);
    rec.updatedAt = Date.now();
    this.schedulePersist();
    return toPublicAccountProfile(rec);
  }

  async purchaseCosmeticItem(
    accountId: string,
    itemId: string
  ): Promise<PublicAccountProfile> {
    await this.init();
    const item = findCosmeticItem(itemId);
    if (!item) {
      throw new AccountStoreError('ITEM_NOT_FOUND', 404, 'Không tìm thấy vật phẩm trong Shop.');
    }
    const rec = this.recordsById.get(accountId);
    if (!rec) {
      throw new AccountStoreError('NOT_FOUND', 404, 'Không tìm thấy tài khoản.');
    }
    const unlockedSet = new Set(mergeUnlockedItems(rec.unlockedItems));
    if (unlockedSet.has(itemId) || item.starterUnlocked || item.priceCoins <= 0) {
      throw new AccountStoreError('ALREADY_OWNED', 409, 'Bạn đã sở hữu vật phẩm này rồi.');
    }
    if (rec.coins < item.priceCoins) {
      throw new AccountStoreError(
        'INSUFFICIENT_COINS',
        400,
        `Không đủ Xu! Cần ${item.priceCoins} Xu (bạn đang có ${rec.coins} Xu).`
      );
    }

    rec.coins -= item.priceCoins;
    unlockedSet.add(itemId);
    rec.unlockedItems = Array.from(unlockedSet);
    rec.updatedAt = Date.now();
    this.schedulePersist();
    return toPublicAccountProfile(rec);
  }

  async equipLoadout(
    accountId: string,
    partialLoadout: Partial<PlayerCosmeticLoadout>
  ): Promise<PublicAccountProfile> {
    await this.init();
    const rec = this.recordsById.get(accountId);
    if (!rec) {
      throw new AccountStoreError('NOT_FOUND', 404, 'Không tìm thấy tài khoản.');
    }
    const nextLoadout = buildValidatedNextLoadout(
      rec.loadout,
      rec.unlockedItems,
      partialLoadout
    );
    rec.loadout = nextLoadout;
    rec.updatedAt = Date.now();
    this.schedulePersist();
    return toPublicAccountProfile(rec);
  }

  async settleMatchReward(input: SettleMatchRewardInput): Promise<SettleMatchRewardResult> {
    await this.init();
    const rec = this.recordsById.get(input.accountId);
    if (!rec) {
      return {
        applied: false,
        reward: createZeroIneligibleReward(input.turnCount),
        account: null,
      };
    }

    if (rec.settledMatchKeys.includes(input.matchKey)) {
      return {
        applied: false,
        reward: createZeroIneligibleReward(input.turnCount),
        account: toPublicAccountProfile(rec),
      };
    }

    const dateKey = input.dateKey ?? formatVietnamDateKey();
    const eligibleForDailyBonus =
      input.turnCount >= 6 && rec.lastDailyBonusDate !== dateKey;
    const reward = computeOnlineMatchCoinReward({
      turnCount: input.turnCount,
      rankIndex: input.rankIndex,
      isTeamMode: input.isTeamMode,
      isTeamWinner: input.isTeamWinner,
      humanCount: input.humanCount,
      awardsCount: input.awardsCount,
      eligibleForDailyBonus,
    });

    rec.settledMatchKeys = [...rec.settledMatchKeys, input.matchKey].slice(-30);
    if (reward.eligible) {
      rec.coins += reward.totalCoins;
      rec.stats.matchesPlayed += 1;
      if (input.wonMatch) {
        rec.stats.wins += 1;
      }
      if (reward.dailyBonusCoins > 0) {
        rec.lastDailyBonusDate = dateKey;
      }
    }
    rec.updatedAt = Date.now();
    this.schedulePersist();

    return {
      applied: true,
      reward,
      account: toPublicAccountProfile(rec),
    };
  }
}

export class MongoAccountStore implements AccountStore {
  readonly backendKind = 'mongodb' as const;
  private readonly uri: string;
  private client: MongoClient | null = null;
  private collection: Collection<MongoAccountDocument> | null = null;
  private initPromise: Promise<void> | null = null;

  constructor(uri: string, injectedCollection?: Collection<MongoAccountDocument>) {
    this.uri = uri;
    if (injectedCollection) {
      this.collection = injectedCollection;
    }
  }

  async init(): Promise<void> {
    if (this.collection) return;
    if (this.initPromise) {
      await this.initPromise;
      return;
    }

    this.initPromise = (async () => {
      const client = new MongoClient(this.uri, {
        serverSelectionTimeoutMS: 12000,
      });
      try {
        await client.connect();
        const db = client.db();
        const col = db.collection<MongoAccountDocument>('accounts');
        await col.createIndex({ usernameLower: 1 }, { unique: true });
        this.client = client;
        this.collection = col;
      } catch (err) {
        await client.close().catch(() => {});
        throw err;
      }
    })();

    try {
      await this.initPromise;
    } finally {
      this.initPromise = null;
    }
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
      this.collection = null;
    }
  }

  private async getCollection(): Promise<Collection<MongoAccountDocument>> {
    await this.init();
    if (!this.collection) {
      throw new Error('MongoDB accounts collection is not initialized.');
    }
    return this.collection;
  }

  async createAccount(input: CreateAccountInput): Promise<PublicAccountProfile> {
    const col = await this.getCollection();
    const userCheck = validateUsername(input.username);
    if (!userCheck.ok) {
      throw new AccountStoreError('INVALID_INPUT', 400, userCheck.error ?? 'Tên đăng nhập không hợp lệ.');
    }
    const passCheck = validatePassword(input.password);
    if (!passCheck.ok) {
      throw new AccountStoreError('INVALID_INPUT', 400, passCheck.error ?? 'Mật khẩu không hợp lệ.');
    }

    const passwordHash = await hashPasswordAsync(passCheck.password);
    const now = Date.now();
    const doc: MongoAccountDocument = {
      _id: crypto.randomUUID(),
      username: userCheck.username,
      usernameLower: userCheck.usernameLower,
      displayName: sanitizeDisplayName(input.displayName, userCheck.username),
      passwordHash,
      tokenVersion: 0,
      coins: STARTER_COINS,
      unlockedItems: [...STARTER_UNLOCKED_ITEM_IDS],
      loadout: { ...DEFAULT_COSMETIC_LOADOUT },
      stats: {
        matchesPlayed: 0,
        wins: 0,
      },
      lastDailyBonusDate: null,
      settledMatchKeys: [],
      createdAt: now,
      updatedAt: now,
    };

    try {
      await col.insertOne(doc);
    } catch (err) {
      const code = (err as { code?: number } | null)?.code;
      if (code === 11000) {
        throw new AccountStoreError('USERNAME_TAKEN', 409, 'Tên đăng nhập này đã có người sử dụng.');
      }
      throw err;
    }

    return toPublicAccountProfile(fromMongoDoc(doc));
  }

  async authenticateUser(
    username: string,
    password: string
  ): Promise<PublicAccountProfile | null> {
    const col = await this.getCollection();
    const trimmed = typeof username === 'string' ? username.trim().toLowerCase() : '';
    if (!trimmed || typeof password !== 'string') return null;
    const doc = await col.findOne({ usernameLower: trimmed });
    if (!doc) return null;
    if (!(await verifyPasswordAsync(password, doc.passwordHash))) {
      return null;
    }
    return toPublicAccountProfile(fromMongoDoc(doc));
  }

  async findById(accountId: string): Promise<PublicAccountProfile | null> {
    const col = await this.getCollection();
    const doc = await col.findOne({ _id: accountId });
    return doc ? toPublicAccountProfile(fromMongoDoc(doc)) : null;
  }

  async getTokenVersion(accountId: string): Promise<number | null> {
    const col = await this.getCollection();
    const doc = await col.findOne({ _id: accountId });
    return doc ? normalizeTokenVersion(doc.tokenVersion) : null;
  }

  async revokeSessions(accountId: string): Promise<number | null> {
    const col = await this.getCollection();
    const updated = await col.findOneAndUpdate(
      { _id: accountId },
      {
        $inc: { tokenVersion: 1 },
        $set: { updatedAt: Date.now() },
      },
      { returnDocument: 'after' }
    );
    return updated ? normalizeTokenVersion(updated.tokenVersion) : null;
  }

  async updateDisplayName(
    accountId: string,
    displayName: string
  ): Promise<PublicAccountProfile> {
    const col = await this.getCollection();
    const existing = await col.findOne({ _id: accountId });
    if (!existing) {
      throw new AccountStoreError('NOT_FOUND', 404, 'Không tìm thấy tài khoản.');
    }
    const cleanName = sanitizeDisplayName(displayName, existing.username);
    const updated = await col.findOneAndUpdate(
      { _id: accountId },
      { $set: { displayName: cleanName, updatedAt: Date.now() } },
      { returnDocument: 'after' }
    );
    if (!updated) {
      throw new AccountStoreError('NOT_FOUND', 404, 'Không tìm thấy tài khoản.');
    }
    return toPublicAccountProfile(fromMongoDoc(updated));
  }

  async purchaseCosmeticItem(
    accountId: string,
    itemId: string
  ): Promise<PublicAccountProfile> {
    const item = findCosmeticItem(itemId);
    if (!item) {
      throw new AccountStoreError('ITEM_NOT_FOUND', 404, 'Không tìm thấy vật phẩm trong Shop.');
    }
    if (item.starterUnlocked || item.priceCoins <= 0) {
      throw new AccountStoreError('ALREADY_OWNED', 409, 'Bạn đã sở hữu vật phẩm này rồi.');
    }

    const col = await this.getCollection();
    const updated = await col.findOneAndUpdate(
      {
        _id: accountId,
        coins: { $gte: item.priceCoins },
        unlockedItems: { $ne: itemId },
      },
      {
        $inc: { coins: -item.priceCoins },
        $addToSet: { unlockedItems: itemId },
        $set: { updatedAt: Date.now() },
      },
      { returnDocument: 'after' }
    );

    if (updated) {
      return toPublicAccountProfile(fromMongoDoc(updated));
    }

    const current = await col.findOne({ _id: accountId });
    if (!current) {
      throw new AccountStoreError('NOT_FOUND', 404, 'Không tìm thấy tài khoản.');
    }
    if (mergeUnlockedItems(current.unlockedItems).includes(itemId)) {
      throw new AccountStoreError('ALREADY_OWNED', 409, 'Bạn đã sở hữu vật phẩm này rồi.');
    }
    throw new AccountStoreError(
      'INSUFFICIENT_COINS',
      400,
      `Không đủ Xu! Cần ${item.priceCoins} Xu (bạn đang có ${current.coins} Xu).`
    );
  }

  async equipLoadout(
    accountId: string,
    partialLoadout: Partial<PlayerCosmeticLoadout>
  ): Promise<PublicAccountProfile> {
    const col = await this.getCollection();
    const existing = await col.findOne({ _id: accountId });
    if (!existing) {
      throw new AccountStoreError('NOT_FOUND', 404, 'Không tìm thấy tài khoản.');
    }
    const nextLoadout = buildValidatedNextLoadout(
      existing.loadout,
      existing.unlockedItems,
      partialLoadout
    );
    const updated = await col.findOneAndUpdate(
      { _id: accountId },
      { $set: { loadout: nextLoadout, updatedAt: Date.now() } },
      { returnDocument: 'after' }
    );
    if (!updated) {
      throw new AccountStoreError('NOT_FOUND', 404, 'Không tìm thấy tài khoản.');
    }
    return toPublicAccountProfile(fromMongoDoc(updated));
  }

  async settleMatchReward(input: SettleMatchRewardInput): Promise<SettleMatchRewardResult> {
    const col = await this.getCollection();
    const existing = await col.findOne({ _id: input.accountId });
    if (!existing) {
      return {
        applied: false,
        reward: createZeroIneligibleReward(input.turnCount),
        account: null,
      };
    }

    if (existing.settledMatchKeys.includes(input.matchKey)) {
      return {
        applied: false,
        reward: createZeroIneligibleReward(input.turnCount),
        account: toPublicAccountProfile(fromMongoDoc(existing)),
      };
    }

    const dateKey = input.dateKey ?? formatVietnamDateKey();
    const trySettle = async (allowDailyBonus: boolean): Promise<SettleMatchRewardResult> => {
      const reward = computeOnlineMatchCoinReward({
        turnCount: input.turnCount,
        rankIndex: input.rankIndex,
        isTeamMode: input.isTeamMode,
        isTeamWinner: input.isTeamWinner,
        humanCount: input.humanCount,
        awardsCount: input.awardsCount,
        eligibleForDailyBonus: allowDailyBonus,
      });

      const filter: Record<string, unknown> = {
        _id: input.accountId,
        settledMatchKeys: { $ne: input.matchKey },
      };
      if (reward.dailyBonusCoins > 0) {
        filter.lastDailyBonusDate = { $ne: dateKey };
      }

      const update: Record<string, unknown> = {
        $push: {
          settledMatchKeys: {
            $each: [input.matchKey],
            $slice: -30,
          },
        },
        $set: {
          updatedAt: Date.now(),
          ...(reward.dailyBonusCoins > 0 ? { lastDailyBonusDate: dateKey } : {}),
        },
      };
      if (reward.eligible) {
        update.$inc = {
          coins: reward.totalCoins,
          'stats.matchesPlayed': 1,
          'stats.wins': input.wonMatch ? 1 : 0,
        };
      }

      const updated = await col.findOneAndUpdate(filter, update, {
        returnDocument: 'after',
      });
      if (!updated) {
        const latest = await col.findOne({ _id: input.accountId });
        if (!latest) {
          return {
            applied: false,
            reward: createZeroIneligibleReward(input.turnCount),
            account: null,
          };
        }
        if (latest.settledMatchKeys.includes(input.matchKey)) {
          return {
            applied: false,
            reward: createZeroIneligibleReward(input.turnCount),
            account: toPublicAccountProfile(fromMongoDoc(latest)),
          };
        }
        if (allowDailyBonus && latest.lastDailyBonusDate === dateKey) {
          return trySettle(false);
        }
        return {
          applied: false,
          reward: createZeroIneligibleReward(input.turnCount),
          account: toPublicAccountProfile(fromMongoDoc(latest)),
        };
      }

      return {
        applied: true,
        reward,
        account: toPublicAccountProfile(fromMongoDoc(updated)),
      };
    };

    const canClaimDaily = input.turnCount >= 6 && existing.lastDailyBonusDate !== dateKey;
    return trySettle(canClaimDaily);
  }
}

export function createAccountStore(options?: {
  mongoUri?: string | null;
  localFilePath?: string | null;
}): AccountStore {
  const uri = options?.mongoUri?.trim();
  if (uri) {
    return new MongoAccountStore(uri);
  }
  return new LocalFileAccountStore(options?.localFilePath ?? null);
}
