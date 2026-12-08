import { BOARD_TILES } from './boardData';
import {
  applyChampionshipHost,
  applyEarthquakeToTile,
  applyPowerOutageToTile,
  applyShieldToTile,
  buildBotBuyQuipPayload,
  buildBotPenaltyQuipPayload,
  buildBotRentCollectedQuipPayload,
  calculateBankruptcyCreditorPayout,
  calculatePropertyInvestedValue,
  calculateTotalRealEstateValue,
  canBuyoutProperty,
  canPlayerDeclareBankruptcy,
  canUpgradeProperty,
  clearDisownedModifiers,
  evaluateMatchWinner,
  formatBusinessTourCompact,
  getNextActivePlayerIndex,
  getValidTacticalCardTargets,
  isValidTileIndex,
  isValidUpgradeTargetLevel,
  isValidWorldTourTarget,
  JAIL_FINE,
  MIN_BIG_RENT_FOR_QUIP,
  shouldGrantImmediateDoublesRoll,
  TURN_COUNTDOWN_SECONDS,
  validateChampionshipHostSelection,
  validateInitialPropertyPurchase,
  WORLD_TOUR_FEE,
  WORLD_TOUR_TILE_INDEX,
} from './rules';
import type {
  BotQuipPayload,
  GameLogEntry,
  MatchBoardModifiers,
  MatchMode,
  MatchWinnerResult,
  PendingDebt,
  PlayerState,
  PropertyState,
  TacticalCardActionKind,
  TurnPhase,
} from './types';

export interface MatchCoreState {
  players: PlayerState[];
  properties: Record<number, PropertyState>;
  boardModifiers: MatchBoardModifiers;
  matchMode: MatchMode;
  activePlayerIndex: number;
  turnPhase: TurnPhase;
  turnCount: number;
  pendingDebt: PendingDebt | null;
  pendingDebtQueue: PendingDebt[];
  debtReturnToPlayerIndex: number | null;
  pendingTacticalCard: TacticalCardActionKind | null;
  isFreeChampionship: boolean;
  matchWinnerResult: MatchWinnerResult | null;
}

export type MatchEngineAction =
  | { kind: 'PAY_JAIL_FINE' }
  | { kind: 'USE_JAIL_CARD' }
  | { kind: 'BUY_PROPERTY'; initialLevel: number }
  | { kind: 'SKIP_BUY' }
  | { kind: 'UPGRADE_PROPERTY'; targetLevel: number }
  | { kind: 'SKIP_UPGRADE' }
  | { kind: 'CONFIRM_BUYOUT' }
  | { kind: 'SKIP_BUYOUT' }
  | { kind: 'CONFIRM_CHAMPIONSHIP'; targetTile: number }
  | { kind: 'SKIP_CHAMPIONSHIP' }
  | { kind: 'SKIP_WORLD_TOUR' }
  | { kind: 'APPLY_TACTICAL_CARD'; targetTile: number }
  | { kind: 'SKIP_TACTICAL_CARD' }
  | { kind: 'SELL_AND_PAY_DEBT'; tileIndicesToSell: number[] }
  | { kind: 'DECLARE_BANKRUPTCY'; force?: boolean }
  | { kind: 'COMPLETE_TURN'; overridePlayerId?: number };

export type MatchEngineSoundKey =
  | 'cashPay'
  | 'cardDraw'
  | 'buyProperty'
  | 'buildHouse'
  | 'auctionGavel'
  | 'jailAlert'
  | 'bankruptSlump'
  | 'earthquakeImpact'
  | 'victoryFanfare';

export type MatchDomainEvent =
  | {
      kind: 'LOG';
      text: string;
      playerColor?: string;
      tone?: GameLogEntry['tone'];
      audience?: 'both' | 'online' | 'offline';
    }
  | {
      kind: 'SOUND';
      effect: MatchEngineSoundKey;
      level?: number;
      audience?: 'both' | 'online' | 'offline';
    }
  | { kind: 'STAT_SABOTAGE'; playerId: number }
  | {
      kind: 'STAT_RENT_PAID';
      payerId: number;
      creditorId: number | null;
      amount: number;
    }
  | { kind: 'BOT_QUIP'; payload: BotQuipPayload }
  | {
      kind: 'TOKEN_REACTION';
      playerId: number;
      reaction: 'buy_proud' | 'bankrupt';
    }
  | {
      kind: 'CAMERA_FOCUS';
      shot: 'special_event';
      tileIndex: number;
      shake: boolean;
    }
  | { kind: 'BUILDING_EVENT'; tileIndex: number; effect: 'quake' }
  | { kind: 'RESET_TURN_CLOCK'; seconds: number }
  | { kind: 'ENSURE_TURN_CLOCK_FLOOR'; minSeconds: number }
  | { kind: 'SET_ASSETS_MODAL'; open: boolean; onlyHuman?: boolean; playerId?: number }
  | { kind: 'CLEAR_SELECTED_TILE' }
  | { kind: 'MATCH_VICTORY'; result: MatchWinnerResult };

export type MatchReduceResult =
  | {
      ok: true;
      state: MatchCoreState;
      events: MatchDomainEvent[];
      /** True when a sub-decision completed inside the same turn phase (e.g. jail release) or transitioned phases, so server decisionRevision must advance. */
      revisionBumped: boolean;
      /** True when turn/phase moved or turn timer reset cleanly. */
      phaseChanged: boolean;
    }
  | {
      ok: false;
      code: 'INVALID_STATE' | 'INVALID_ACTION' | 'CANNOT_BANKRUPT';
      reason: string;
    };

function cloneCoreState(state: MatchCoreState): MatchCoreState {
  const properties: Record<number, PropertyState> = {};
  for (const [k, prop] of Object.entries(state.properties)) {
    properties[Number(k)] = { ...prop };
  }
  return {
    players: state.players.map((p) => ({ ...p })),
    properties,
    boardModifiers: {
      ...state.boardModifiers,
      festivalTileIndices: [...state.boardModifiers.festivalTileIndices],
      ...(state.boardModifiers.outageTileIndices
        ? { outageTileIndices: [...state.boardModifiers.outageTileIndices] }
        : {}),
      ...(state.boardModifiers.shieldedTileIndices
        ? { shieldedTileIndices: [...state.boardModifiers.shieldedTileIndices] }
        : {}),
    },
    matchMode: state.matchMode,
    activePlayerIndex: state.activePlayerIndex,
    turnPhase: state.turnPhase,
    turnCount: state.turnCount,
    pendingDebt: state.pendingDebt ? { ...state.pendingDebt } : null,
    pendingDebtQueue: state.pendingDebtQueue.map((d) => ({ ...d })),
    debtReturnToPlayerIndex: state.debtReturnToPlayerIndex,
    pendingTacticalCard: state.pendingTacticalCard,
    isFreeChampionship: state.isFreeChampionship,
    matchWinnerResult: state.matchWinnerResult,
  };
}

function fail(
  code: 'INVALID_STATE' | 'INVALID_ACTION' | 'CANNOT_BANKRUPT',
  reason: string
): MatchReduceResult {
  return { ok: false, code, reason };
}

function tryFinalizeVictory(
  state: MatchCoreState,
  events: MatchDomainEvent[]
): boolean {
  const result = evaluateMatchWinner(state.players, state.properties, state.matchMode);
  if (!result) return false;
  state.matchWinnerResult = result;
  state.turnPhase = 'GAME_OVER';
  events.push({ kind: 'MATCH_VICTORY', result });
  return true;
}

function enterRollPhase(
  state: MatchCoreState,
  player: PlayerState | undefined,
  events: MatchDomainEvent[]
): void {
  state.pendingTacticalCard = null;
  events.push({ kind: 'RESET_TURN_CLOCK', seconds: TURN_COUNTDOWN_SECONDS });

  if (!player || player.bankrupt) {
    state.turnPhase = 'AWAIT_ROLL';
    return;
  }

  if (player.pendingWorldTour && !player.inJail) {
    const hasValidTarget = BOARD_TILES.some((t) =>
      isValidWorldTourTarget(player, t.index, state.properties)
    );
    if (player.cash >= WORLD_TOUR_FEE && hasValidTarget) {
      events.push({
        kind: 'LOG',
        text: `✈️ ${player.name} kích hoạt vé Du Lịch Xuyên Việt — hãy chọn điểm đến trên bàn cờ (phí ${formatBusinessTourCompact(WORLD_TOUR_FEE)})!`,
        playerColor: player.color,
        tone: 'highlight',
      });
      state.turnPhase = 'WORLD_TOUR';
      return;
    }
    player.pendingWorldTour = false;
    events.push({
      kind: 'LOG',
      text: `${player.name} không thể thực hiện Du Lịch Xuyên Việt (thiếu phí ${formatBusinessTourCompact(WORLD_TOUR_FEE)} hoặc không còn điểm đến hợp lệ).`,
      playerColor: player.color,
      tone: 'neutral',
    });
  }

  state.turnPhase = 'AWAIT_ROLL';
}

function advanceToNextPlayerTurn(
  state: MatchCoreState,
  events: MatchDomainEvent[]
): void {
  state.pendingTacticalCard = null;
  events.push({ kind: 'CLEAR_SELECTED_TILE' });
  events.push({ kind: 'SET_ASSETS_MODAL', open: false });
  const nextIdx = getNextActivePlayerIndex(state.players, state.activePlayerIndex);
  state.activePlayerIndex = nextIdx;
  state.turnCount += 1;
  enterRollPhase(state, state.players[nextIdx], events);
}

function completeTurn(
  state: MatchCoreState,
  events: MatchDomainEvent[],
  overridePlayer?: PlayerState
): void {
  state.pendingTacticalCard = null;
  if (tryFinalizeVictory(state, events)) return;

  const activePlayer = overridePlayer ?? state.players[state.activePlayerIndex];
  if (activePlayer && shouldGrantImmediateDoublesRoll(activePlayer)) {
    events.push({
      kind: 'LOG',
      text: `${activePlayer.name} được thưởng thêm 1 lượt đổ xúc xắc nhờ ra đôi!`,
      playerColor: activePlayer.color,
      tone: 'highlight',
      audience: 'online',
    });
    events.push({
      kind: 'LOG',
      text: `🎲 ${activePlayer.name} được thưởng thêm 1 lượt đổ xúc xắc nhờ ra đôi!`,
      playerColor: activePlayer.color,
      tone: 'highlight',
      audience: 'offline',
    });
    enterRollPhase(state, activePlayer, events);
    return;
  }

  advanceToNextPlayerTurn(state, events);
}

function advanceAfterQueuedDebt(
  state: MatchCoreState,
  events: MatchDomainEvent[]
): boolean {
  if (state.debtReturnToPlayerIndex === null && state.pendingDebtQueue.length === 0) {
    return false;
  }

  while (state.pendingDebtQueue.length > 0) {
    const nextDebt = state.pendingDebtQueue.shift()!;
    const debtorIdx = state.players.findIndex(
      (p) => p.id === nextDebt.debtorId && !p.bankrupt
    );
    if (debtorIdx < 0) continue;

    const debtor = state.players[debtorIdx];
    const creditor =
      nextDebt.creditorId !== null
        ? state.players.find((p) => p.id === nextDebt.creditorId && !p.bankrupt) ?? null
        : null;
    if (nextDebt.creditorId !== null && !creditor) continue;

    if (debtor.cash >= nextDebt.amount) {
      debtor.cash -= nextDebt.amount;
      if (creditor) {
        creditor.cash += nextDebt.amount;
        if (nextDebt.originTileIndex !== undefined) {
          events.push({
            kind: 'STAT_RENT_PAID',
            payerId: debtor.id,
            creditorId: creditor.id,
            amount: nextDebt.amount,
          });
        }
      }
      events.push({ kind: 'SOUND', effect: 'cashPay' });
      events.push({
        kind: 'LOG',
        text: `${debtor.name} thanh toán đủ ${formatBusinessTourCompact(nextDebt.amount)} (${nextDebt.reason}).`,
        playerColor: debtor.color,
        tone: 'positive',
      });
      continue;
    }

    const ownedCount = Object.values(state.properties).filter(
      (pr) => pr.ownerId === debtor.id
    ).length;
    if (ownedCount === 0) {
      const payout = calculateBankruptcyCreditorPayout(
        debtor,
        nextDebt.creditorId,
        state.properties,
        nextDebt.amount
      );
      debtor.cash = 0;
      debtor.bankrupt = true;
      debtor.inJail = false;
      debtor.jailTurns = 0;
      debtor.doublesStreak = 0;
      debtor.pendingWorldTour = false;
      if (creditor) {
        creditor.cash += payout;
        if (nextDebt.originTileIndex !== undefined && payout > 0) {
          events.push({
            kind: 'STAT_RENT_PAID',
            payerId: debtor.id,
            creditorId: creditor.id,
            amount: payout,
          });
        }
      }
      events.push({
        kind: 'LOG',
        text: `💸 ${debtor.name} không đủ ${formatBusinessTourCompact(nextDebt.amount)} (${nextDebt.reason}) và không còn BĐS — tự động phá sản!`,
        playerColor: debtor.color,
        tone: 'negative',
      });
      if (tryFinalizeVictory(state, events)) return true;
      continue;
    }

    state.activePlayerIndex = debtorIdx;
    state.pendingDebt = nextDebt;
    state.turnPhase = 'DEBT_RESOLUTION';
    events.push({ kind: 'CLEAR_SELECTED_TILE' });
    events.push({ kind: 'ENSURE_TURN_CLOCK_FLOOR', minSeconds: 25 });
    events.push({ kind: 'SET_ASSETS_MODAL', open: true, onlyHuman: true, playerId: debtor.id });
    events.push({
      kind: 'LOG',
      text: `${debtor.name} thiếu tiền mặt để trả ${formatBusinessTourCompact(nextDebt.amount)} (${nextDebt.reason}) — cần bán tài sản hoặc phá sản!`,
      playerColor: debtor.color,
      tone: 'negative',
    });
    return true;
  }

  const returnIdx = state.debtReturnToPlayerIndex;
  state.debtReturnToPlayerIndex = null;
  state.pendingDebt = null;
  if (returnIdx !== null && state.players[returnIdx] && !state.players[returnIdx].bankrupt) {
    state.activePlayerIndex = returnIdx;
    completeTurn(state, events, state.players[returnIdx]);
  } else {
    advanceToNextPlayerTurn(state, events);
  }
  return true;
}

/**
 * Pure deterministic Business Tour state reducer shared by the authoritative
 * online room server and the offline match controller.
 */
export function reduceMatchAction(
  inputState: MatchCoreState,
  action: MatchEngineAction
): MatchReduceResult {
  const state = cloneCoreState(inputState);
  const events: MatchDomainEvent[] = [];
  const activePlayer = state.players[state.activePlayerIndex];

  switch (action.kind) {
    case 'PAY_JAIL_FINE': {
      if (state.turnPhase !== 'AWAIT_ROLL') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      if (!activePlayer || !activePlayer.inJail || activePlayer.cash < JAIL_FINE) {
        return fail('INVALID_ACTION', 'Không thể nộp phạt rời Đảo Hoang lúc này.');
      }
      activePlayer.cash -= JAIL_FINE;
      activePlayer.inJail = false;
      activePlayer.jailTurns = 0;
      activePlayer.doublesStreak = 0;
      events.push({ kind: 'SOUND', effect: 'cashPay' });
      events.push({
        kind: 'LOG',
        text: `${activePlayer.name} nộp phạt ${formatBusinessTourCompact(JAIL_FINE)} để rời khỏi Đảo Hoang ngay lập tức.`,
        playerColor: activePlayer.color,
        tone: 'highlight',
      });
      if (activePlayer.isBot) {
        const quip = buildBotPenaltyQuipPayload(
          activePlayer,
          'Tiền chuộc rời Đảo Hoang',
          JAIL_FINE
        );
        if (quip) {
          events.push({ kind: 'BOT_QUIP', payload: quip });
        }
      }
      return { ok: true, state, events, revisionBumped: true, phaseChanged: false };
    }

    case 'USE_JAIL_CARD': {
      if (state.turnPhase !== 'AWAIT_ROLL') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      if (!activePlayer || !activePlayer.inJail || activePlayer.jailFreeCards <= 0) {
        return fail('INVALID_ACTION', 'Không thể dùng Thẻ Thoát Đảo lúc này.');
      }
      activePlayer.jailFreeCards -= 1;
      activePlayer.inJail = false;
      activePlayer.jailTurns = 0;
      activePlayer.doublesStreak = 0;
      events.push({ kind: 'SOUND', effect: 'cardDraw' });
      events.push({
        kind: 'LOG',
        text: `${activePlayer.name} sử dụng Thẻ Thoát Đảo để rời Đảo Hoang!`,
        playerColor: activePlayer.color,
        tone: 'positive',
      });
      return { ok: true, state, events, revisionBumped: true, phaseChanged: false };
    }

    case 'BUY_PROPERTY': {
      if (state.turnPhase !== 'BUY_DECISION') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      if (!activePlayer) return fail('INVALID_STATE', 'Không tìm thấy người chơi.');
      const tile = BOARD_TILES[activePlayer.position];
      if (!tile) {
        completeTurn(state, events, activePlayer);
        return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
      }

      const buyCheck = validateInitialPropertyPurchase(
        activePlayer,
        tile.index,
        action.initialLevel
      );
      if (!buyCheck.allowed) {
        return fail('INVALID_ACTION', buyCheck.reason || 'Không thể mua bất động sản theo mức đã chọn.');
      }

      const { safeLevel, totalCost } = buyCheck;
      activePlayer.cash -= totalCost;
      state.properties[tile.index] = {
        tileIndex: tile.index,
        ownerId: activePlayer.id,
        level: safeLevel,
      };
      if (safeLevel > 0) {
        events.push({ kind: 'SOUND', effect: 'buildHouse', level: safeLevel });
      } else {
        events.push({ kind: 'SOUND', effect: 'buyProperty' });
      }
      events.push({ kind: 'TOKEN_REACTION', playerId: activePlayer.id, reaction: 'buy_proud' });

      const compactCost = formatBusinessTourCompact(totalCost);
      events.push({
        kind: 'LOG',
        text:
          safeLevel > 0
            ? `${activePlayer.name} mua ${tile.name} và xây ngay Nhà Cấp ${safeLevel} (-${compactCost})!`
            : `${activePlayer.name} mua thành công ${tile.name} với giá ${compactCost}!`,
        playerColor: activePlayer.color,
        tone: 'positive',
      });
      if (activePlayer.isBot) {
        const quip = buildBotBuyQuipPayload(
          activePlayer,
          tile.index,
          totalCost,
          state.properties,
          'DIRECT'
        );
        if (quip) {
          events.push({ kind: 'BOT_QUIP', payload: quip });
        }
      }
      completeTurn(state, events, activePlayer);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'SKIP_BUY': {
      if (state.turnPhase !== 'BUY_DECISION') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      if (activePlayer) {
        const tile = BOARD_TILES[activePlayer.position];
        events.push({
          kind: 'LOG',
          text: `${activePlayer.name} bỏ qua cơ hội mua ${tile?.name || ''}.`,
          playerColor: activePlayer.color,
        });
      }
      completeTurn(state, events, activePlayer);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'UPGRADE_PROPERTY': {
      if (state.turnPhase !== 'UPGRADE_DECISION') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      if (!activePlayer) return fail('INVALID_STATE', 'Không tìm thấy người chơi.');
      const tileIndex = activePlayer.position;
      const prop = state.properties[tileIndex];
      if (!isValidUpgradeTargetLevel(action.targetLevel, prop?.level ?? -1)) {
        return fail('INVALID_ACTION', 'Cấp độ nâng cấp không hợp lệ.');
      }
      const check = canUpgradeProperty(activePlayer, tileIndex, state.properties, {
        isOnTileLanding: true,
        targetLevel: action.targetLevel,
      });
      if (!check.allowed) {
        return fail('INVALID_ACTION', check.reason || 'Không thể nâng cấp lên cấp này.');
      }

      activePlayer.cash -= check.cost;
      state.properties[tileIndex] = {
        ...state.properties[tileIndex],
        level: action.targetLevel,
      };
      events.push({ kind: 'SOUND', effect: 'buildHouse', level: action.targetLevel });
      events.push({ kind: 'TOKEN_REACTION', playerId: activePlayer.id, reaction: 'buy_proud' });

      const tile = BOARD_TILES[tileIndex];
      const compactCost = formatBusinessTourCompact(check.cost);
      events.push({
        kind: 'LOG',
        text:
          action.targetLevel === 4
            ? `${activePlayer.name} nâng cấp ${tile.name} lên KHÁCH SẠN BIỂU TƯỢNG (Cấp 4 ★ · Miễn mua lại, -${compactCost})!`
            : `${activePlayer.name} nâng cấp ${tile.name} lên Nhà Cấp ${action.targetLevel} (-${compactCost}).`,
        playerColor: activePlayer.color,
        tone: 'positive',
        audience: 'online',
      });
      events.push({
        kind: 'LOG',
        text:
          action.targetLevel === 4
            ? `${activePlayer.name} nâng cấp ${tile.name} lên KHÁCH SẠN BIỂU TƯỢNG (Cấp 4 ★ · Miễn mua đứt & chống Động đất, -${compactCost})!`
            : `${activePlayer.name} nâng cấp ${tile.name} lên Nhà Cấp ${action.targetLevel} (-${compactCost}).`,
        playerColor: activePlayer.color,
        tone: 'positive',
        audience: 'offline',
      });
      completeTurn(state, events, activePlayer);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'SKIP_UPGRADE': {
      if (state.turnPhase !== 'UPGRADE_DECISION') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      completeTurn(state, events, activePlayer);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'CONFIRM_BUYOUT': {
      if (state.turnPhase !== 'BUYOUT_DECISION') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      if (!activePlayer) return fail('INVALID_STATE', 'Không tìm thấy người chơi.');
      const tileIndex = activePlayer.position;
      const prop = state.properties[tileIndex];
      const check = canBuyoutProperty(
        activePlayer,
        tileIndex,
        state.properties,
        state.boardModifiers,
        state.players,
        state.matchMode
      );
      if (!check.allowed || !prop || prop.ownerId === null) {
        return fail('INVALID_ACTION', check.reason || 'Không thể mua lại bất động sản này lúc này.');
      }

      const prevOwner = state.players.find((p) => p.id === prop.ownerId);
      activePlayer.cash -= check.cost;
      if (prevOwner) prevOwner.cash += check.cost;
      state.properties[tileIndex] = { ...prop, ownerId: activePlayer.id };
      events.push({ kind: 'STAT_SABOTAGE', playerId: activePlayer.id });
      events.push({ kind: 'SOUND', effect: 'auctionGavel' });

      const tile = BOARD_TILES[tileIndex];
      events.push({
        kind: 'LOG',
        text: `${activePlayer.name} chi ${formatBusinessTourCompact(check.cost)} (2×) THÂU TÓM ĐÔ THỊ ${tile.name} từ ${prevOwner?.name || 'đối thủ'}!`,
        playerColor: activePlayer.color,
        tone: 'highlight',
      });
      if (activePlayer.isBot) {
        const quip = buildBotBuyQuipPayload(
          activePlayer,
          tileIndex,
          check.cost,
          state.properties,
          'BUYOUT'
        );
        if (quip) {
          events.push({ kind: 'BOT_QUIP', payload: quip });
        }
      }
      completeTurn(state, events, activePlayer);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'SKIP_BUYOUT': {
      if (state.turnPhase !== 'BUYOUT_DECISION') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      completeTurn(state, events, activePlayer);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'CONFIRM_CHAMPIONSHIP': {
      if (state.turnPhase !== 'CHAMPIONSHIP_SELECTION') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      if (!activePlayer) return fail('INVALID_STATE', 'Không tìm thấy người chơi.');
      const champCheck = validateChampionshipHostSelection(
        activePlayer,
        action.targetTile,
        state.properties,
        state.isFreeChampionship
      );
      if (!champCheck.allowed) {
        return fail('INVALID_ACTION', champCheck.reason || 'Không thể đăng cai Cúp Quốc Gia tại ô này.');
      }

      const prop = state.properties[action.targetTile];
      const tile = BOARD_TILES[action.targetTile];
      const fee = champCheck.fee;
      activePlayer.cash -= fee;
      state.boardModifiers = applyChampionshipHost(state.boardModifiers, action.targetTile);
      state.isFreeChampionship = false;
      if (fee > 0) {
        events.push({ kind: 'SOUND', effect: 'cashPay' });
      }
      events.push({ kind: 'SOUND', effect: 'buildHouse', level: prop.level + 1 });
      events.push({
        kind: 'CAMERA_FOCUS',
        shot: 'special_event',
        tileIndex: action.targetTile,
        shake: false,
      });
      events.push({
        kind: 'LOG',
        text: `🏆 ${activePlayer.name} đăng cai Cúp Quốc Gia tại ${tile.name} (${state.boardModifiers.championshipMultiplier}× tiền thuê${fee > 0 ? `, phí -${formatBusinessTourCompact(fee)}` : ', miễn phí'})!`,
        playerColor: activePlayer.color,
        tone: 'highlight',
      });
      completeTurn(state, events, activePlayer);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'SKIP_CHAMPIONSHIP': {
      if (state.turnPhase !== 'CHAMPIONSHIP_SELECTION') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      state.isFreeChampionship = false;
      if (activePlayer) {
        events.push({
          kind: 'LOG',
          text: `${activePlayer.name} bỏ qua quyền đăng cai Cúp Quốc Gia.`,
          playerColor: activePlayer.color,
        });
      }
      completeTurn(state, events, activePlayer);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'SKIP_WORLD_TOUR': {
      if (state.turnPhase !== 'WORLD_TOUR') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      if (activePlayer) {
        activePlayer.pendingWorldTour = false;
        events.push({
          kind: 'LOG',
          text: `${activePlayer.name} bỏ qua chuyến bay Du Lịch Xuyên Việt và đổ xúc xắc như thường.`,
          playerColor: activePlayer.color,
        });
      }
      state.turnPhase = 'AWAIT_ROLL';
      events.push({ kind: 'ENSURE_TURN_CLOCK_FLOOR', minSeconds: 18 });
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'APPLY_TACTICAL_CARD': {
      if (state.turnPhase !== 'CARD_TARGET_SELECTION' || !state.pendingTacticalCard) {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      if (!isValidTileIndex(action.targetTile)) {
        return fail('INVALID_ACTION', 'Ô mục tiêu thẻ chiến thuật không hợp lệ.');
      }
      if (!activePlayer) return fail('INVALID_STATE', 'Không tìm thấy người chơi.');
      const kind = state.pendingTacticalCard;
      const validTargets = getValidTacticalCardTargets(
        kind,
        activePlayer.id,
        state.properties,
        state.boardModifiers,
        state.players,
        state.matchMode
      );
      if (!validTargets.includes(action.targetTile)) {
        return fail('INVALID_ACTION', 'Không thể áp dụng thẻ chiến thuật lên ô này.');
      }

      const tile = BOARD_TILES[action.targetTile];
      const prevLevel = state.properties[action.targetTile]?.level ?? 0;
      state.pendingTacticalCard = null;

      if (kind === 'SHIELD_CITY') {
        state.boardModifiers = applyShieldToTile(action.targetTile, state.boardModifiers);
        events.push({ kind: 'SOUND', effect: 'buildHouse', level: 4, audience: 'online' });
        events.push({ kind: 'SOUND', effect: 'buildHouse', level: 3, audience: 'offline' });
        events.push({
          kind: 'LOG',
          text: `🛡️ ${activePlayer.name} dựng Khiên Bảo Hộ tại ${tile.name} (miễn nhiễm Mua đứt 2× & chặn 1 đòn tấn công)!`,
          playerColor: activePlayer.color,
          tone: 'positive',
          audience: 'online',
        });
        events.push({
          kind: 'LOG',
          text: `🛡️ ${activePlayer.name} dựng Khiên Bảo Hộ cho ${tile.name} (chống Mua đứt 2× & chặn 1 đòn phá hoại)!`,
          playerColor: activePlayer.color,
          tone: 'positive',
          audience: 'offline',
        });
        completeTurn(state, events, activePlayer);
        return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
      }

      if (kind === 'POWER_OUTAGE') {
        const res = applyPowerOutageToTile(
          action.targetTile,
          state.properties,
          state.boardModifiers
        );
        state.boardModifiers = res.nextModifiers;
        events.push({ kind: 'STAT_SABOTAGE', playerId: activePlayer.id });
        events.push({
          kind: 'CAMERA_FOCUS',
          shot: 'special_event',
          tileIndex: action.targetTile,
          shake: false,
        });
        if (res.blockedByShield) {
          events.push({ kind: 'SOUND', effect: 'cardDraw', audience: 'online' });
          events.push({ kind: 'SOUND', effect: 'buildHouse', level: 2, audience: 'offline' });
          events.push({
            kind: 'LOG',
            text: `🛡️ Khiên Bảo Hộ tại ${tile.name} đã chặn đứng đòn Mất Điện của ${activePlayer.name} (Khiên đã tiêu hao)!`,
            playerColor: activePlayer.color,
            tone: 'highlight',
            audience: 'online',
          });
          events.push({
            kind: 'LOG',
            text: `🛡️ Khiên Bảo Hộ tại ${tile.name} đã chặn đứng sự cố Mất Điện từ ${activePlayer.name}!`,
            playerColor: activePlayer.color,
            tone: 'highlight',
            audience: 'offline',
          });
        } else {
          events.push({ kind: 'SOUND', effect: 'jailAlert' });
          events.push({
            kind: 'LOG',
            text: `⚡ ${activePlayer.name} kích hoạt Sự Cố Mất Điện tại ${tile.name} — tiền thuê về 0K trong lần ghé tiếp theo!`,
            playerColor: activePlayer.color,
            tone: 'highlight',
            audience: 'online',
          });
          events.push({
            kind: 'LOG',
            text: `⚡ CẮT ĐIỆN! ${activePlayer.name} làm ${tile.name} tê liệt điện lưới — miễn phí thuê (0K) cho lượt khách ghé thăm tiếp theo!`,
            playerColor: activePlayer.color,
            tone: 'highlight',
            audience: 'offline',
          });
        }
        completeTurn(state, events, activePlayer);
        return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
      }

      // EARTHQUAKE
      const eq = applyEarthquakeToTile(
        action.targetTile,
        state.properties,
        state.boardModifiers
      );
      state.properties = eq.nextProperties;
      state.boardModifiers = eq.nextModifiers;
      events.push({ kind: 'STAT_SABOTAGE', playerId: activePlayer.id });
      events.push({
        kind: 'CAMERA_FOCUS',
        shot: 'special_event',
        tileIndex: action.targetTile,
        shake: !eq.blockedByShield,
      });
      if (eq.blockedByShield) {
        events.push({ kind: 'SOUND', effect: 'cardDraw', audience: 'online' });
        events.push({ kind: 'SOUND', effect: 'buildHouse', level: 2, audience: 'offline' });
        events.push({
          kind: 'LOG',
          text: `🛡️ Khiên Bảo Hộ tại ${tile.name} đã chặn đứng Địa Chấn của ${activePlayer.name} (Khiên đã tiêu hao)!`,
          playerColor: activePlayer.color,
          tone: 'highlight',
          audience: 'online',
        });
        events.push({
          kind: 'LOG',
          text: `🛡️ Khiên Bảo Hộ tại ${tile.name} đã hấp thụ hoàn toàn cơn Địa Chấn của ${activePlayer.name}!`,
          playerColor: activePlayer.color,
          tone: 'highlight',
          audience: 'offline',
        });
      } else if (eq.destroyedToBank) {
        events.push({ kind: 'SOUND', effect: 'jailAlert', audience: 'online' });
        events.push({ kind: 'SOUND', effect: 'earthquakeImpact', audience: 'offline' });
        events.push({ kind: 'BUILDING_EVENT', tileIndex: action.targetTile, effect: 'quake' });
        events.push({
          kind: 'LOG',
          text: `🌋 Địa Chấn Thương Trường từ ${activePlayer.name} san phẳng khu đất trống ${tile.name} trở về Ngân hàng!`,
          playerColor: activePlayer.color,
          tone: 'highlight',
          audience: 'online',
        });
        events.push({
          kind: 'LOG',
          text: `🌋 ĐỊA CHẤN! ${activePlayer.name} san phẳng ${tile.name} — mảnh đất sụp đổ trả về Ngân hàng!`,
          playerColor: activePlayer.color,
          tone: 'highlight',
          audience: 'offline',
        });
      } else {
        events.push({ kind: 'SOUND', effect: 'jailAlert' });
        events.push({
          kind: 'LOG',
          text: `🌋 Địa Chấn Thương Trường từ ${activePlayer.name} hạ ${tile.name} xuống còn ${eq.newLevel === 0 ? 'Đất trống' : `Nhà Cấp ${eq.newLevel}`}!`,
          playerColor: activePlayer.color,
          tone: 'highlight',
          audience: 'online',
        });
        events.push({
          kind: 'LOG',
          text: `🌋 ĐỊA CHẤN! ${activePlayer.name} làm ${tile.name} giảm từ Nhà Cấp ${prevLevel} xuống ${eq.newLevel === 0 ? 'Đất trống' : `Nhà Cấp ${eq.newLevel}`}!`,
          playerColor: activePlayer.color,
          tone: 'highlight',
          audience: 'offline',
        });
      }
      completeTurn(state, events, activePlayer);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'SKIP_TACTICAL_CARD': {
      if (state.turnPhase !== 'CARD_TARGET_SELECTION') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      state.pendingTacticalCard = null;
      if (activePlayer) {
        events.push({
          kind: 'LOG',
          text: `${activePlayer.name} bỏ qua tác động của thẻ chiến thuật.`,
          playerColor: activePlayer.color,
          audience: 'online',
        });
        events.push({
          kind: 'LOG',
          text: `${activePlayer.name} bỏ qua việc sử dụng thẻ chiến thuật.`,
          playerColor: activePlayer.color,
          audience: 'offline',
        });
      }
      completeTurn(state, events, activePlayer);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'SELL_AND_PAY_DEBT': {
      const debt = state.pendingDebt;
      if (state.turnPhase !== 'DEBT_RESOLUTION' || !debt) {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      if (
        !Array.isArray(action.tileIndicesToSell) ||
        !action.tileIndicesToSell.every((n) => isValidTileIndex(n))
      ) {
        return fail('INVALID_ACTION', 'Danh sách bất động sản bán không hợp lệ.');
      }
      const debtor =
        (debt.debtorId !== undefined
          ? state.players.find((p) => p.id === debt.debtorId)
          : undefined) ?? activePlayer;
      if (!debtor) return fail('INVALID_STATE', 'Không tìm thấy người chơi.');

      const uniqueTiles = Array.from(new Set(action.tileIndicesToSell));
      let totalRefund = 0;
      let soldCount = 0;
      const nextProps: Record<number, PropertyState> = { ...state.properties };
      for (const tileIdx of uniqueTiles) {
        const prop = nextProps[tileIdx];
        if (!prop || prop.ownerId !== debtor.id) continue;
        totalRefund += calculatePropertyInvestedValue(tileIdx, prop.level);
        nextProps[tileIdx] = { tileIndex: tileIdx, ownerId: null, level: 0 };
        soldCount += 1;
      }

      const { amount, creditorId, reason, originTileIndex } = debt;
      const availableCash = Math.max(0, debtor.cash) + totalRefund;
      if (availableCash < amount) {
        return fail('INVALID_ACTION', 'Số tiền bán tài sản chưa đủ để thanh toán khoản nợ.');
      }

      state.properties = nextProps;
      state.boardModifiers = clearDisownedModifiers(state.boardModifiers, nextProps);
      debtor.cash = availableCash - amount;

      const creditor =
        creditorId !== null ? state.players.find((p) => p.id === creditorId) ?? null : null;
      if (creditor) {
        creditor.cash += amount;
        if (originTileIndex !== undefined) {
          events.push({
            kind: 'STAT_RENT_PAID',
            payerId: debtor.id,
            creditorId: creditor.id,
            amount,
          });
        }
      }

      events.push({ kind: 'SOUND', effect: 'cashPay' });
      events.push({
        kind: 'LOG',
        text:
          soldCount > 0
            ? `${debtor.name} bán ${soldCount} bất động sản cho Ngân hàng (+${formatBusinessTourCompact(totalRefund)} hoàn trả 100%) và thanh toán đủ ${formatBusinessTourCompact(amount)} (${reason})!`
            : `${debtor.name} đã thanh toán đủ khoản nợ ${formatBusinessTourCompact(amount)} (${reason})!`,
        playerColor: debtor.color,
        tone: 'positive',
      });

      if (creditor && creditor.isBot) {
        const quip = buildBotRentCollectedQuipPayload(
          creditor,
          debtor.name,
          debtor.position,
          amount,
          nextProps
        );
        if (quip) {
          events.push({ kind: 'BOT_QUIP', payload: quip });
        }
      } else if (debtor.isBot && amount >= MIN_BIG_RENT_FOR_QUIP) {
        const quip = buildBotPenaltyQuipPayload(debtor, reason, amount, creditor?.name);
        if (quip) {
          events.push({ kind: 'BOT_QUIP', payload: quip });
        }
      }

      state.pendingDebt = null;
      events.push({ kind: 'SET_ASSETS_MODAL', open: false });

      if (tryFinalizeVictory(state, events)) {
        return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
      }
      if (advanceAfterQueuedDebt(state, events)) {
        return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
      }

      if (
        originTileIndex !== undefined &&
        creditorId !== null &&
        canBuyoutProperty(
          debtor,
          originTileIndex,
          state.properties,
          state.boardModifiers,
          state.players,
          state.matchMode
        ).allowed
      ) {
        state.turnPhase = 'BUYOUT_DECISION';
        events.push({ kind: 'ENSURE_TURN_CLOCK_FLOOR', minSeconds: 18 });
        return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
      }

      completeTurn(state, events, debtor);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'DECLARE_BANKRUPTCY': {
      if (!action.force && state.turnPhase !== 'DEBT_RESOLUTION') {
        return fail('INVALID_STATE', 'Thao tác không hợp lệ ở pha hiện tại.');
      }
      const debt = state.pendingDebt;
      const debtor =
        (debt?.debtorId !== undefined
          ? state.players.find((p) => p.id === debt.debtorId)
          : undefined) ?? activePlayer;
      if (
        !debtor ||
        (!action.force &&
          !canPlayerDeclareBankruptcy(
            debtor,
            debt,
            state.properties,
            state.boardModifiers,
            state.players,
            state.matchMode
          ))
      ) {
        return fail('CANNOT_BANKRUPT', 'Bạn vẫn đủ tài sản để bán trả nợ — không thể tuyên bố phá sản.');
      }

      const creditorId = debt?.creditorId ?? null;
      const reason = debt?.reason;
      const originTileIndex = debt?.originTileIndex;
      const liquidatedPropertyValue = calculateTotalRealEstateValue(debtor.id, state.properties);
      const creditorPayout = calculateBankruptcyCreditorPayout(
        debtor,
        creditorId,
        state.properties,
        debt?.amount
      );

      debtor.cash = 0;
      debtor.bankrupt = true;
      debtor.inJail = false;
      debtor.jailTurns = 0;
      debtor.doublesStreak = 0;
      debtor.pendingWorldTour = false;

      const creditor =
        creditorId !== null ? state.players.find((p) => p.id === creditorId) ?? null : null;
      if (creditor) {
        creditor.cash += creditorPayout;
        if (originTileIndex !== undefined && creditorPayout > 0) {
          events.push({
            kind: 'STAT_RENT_PAID',
            payerId: debtor.id,
            creditorId: creditor.id,
            amount: creditorPayout,
          });
        }
      }

      for (const key of Object.keys(state.properties)) {
        const idx = Number(key);
        if (state.properties[idx].ownerId === debtor.id) {
          state.properties[idx] = { tileIndex: idx, ownerId: null, level: 0 };
        }
      }
      state.boardModifiers = clearDisownedModifiers(state.boardModifiers, state.properties);
      state.pendingDebt = null;
      state.pendingTacticalCard = null;
      events.push({ kind: 'SET_ASSETS_MODAL', open: false });
      events.push({ kind: 'SOUND', effect: 'jailAlert', audience: 'online' });
      events.push({ kind: 'SOUND', effect: 'bankruptSlump', audience: 'offline' });
      events.push({ kind: 'TOKEN_REACTION', playerId: debtor.id, reaction: 'bankrupt' });

      events.push({
        kind: 'LOG',
        text:
          creditor && creditorPayout > 0
            ? `${debtor.name} chính thức PHÁ SẢN! Chủ nợ ${creditor.name} nhận bồi thường ${formatBusinessTourCompact(creditorPayout)} (tiền mặt + thanh lý 100% BĐS); các ô đất trả về Ngân hàng.`
            : `${debtor.name} chính thức tuyên bố PHÁ SẢN! Toàn bộ bất động sản được trả về Ngân hàng.`,
        playerColor: debtor.color,
        tone: 'negative',
        audience: 'online',
      });
      events.push({
        kind: 'LOG',
        text: creditor
          ? `💥 ${debtor.name} PHÁ SẢN khi thanh toán ${reason ? `(${reason})` : 'nợ'}! ${creditor.name} nhận đền bù ${formatBusinessTourCompact(creditorPayout)}${liquidatedPropertyValue > 0 ? ` (gồm thanh lý BĐS ${formatBusinessTourCompact(liquidatedPropertyValue)})` : ''}; đất trả về Ngân hàng.`
          : `💥 ${debtor.name} chính thức PHÁ SẢN${reason ? ` (${reason})` : ''}! Toàn bộ bất động sản được trả về Ngân hàng.`,
        playerColor: debtor.color,
        tone: 'negative',
        audience: 'offline',
      });

      if (tryFinalizeVictory(state, events)) {
        return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
      }
      if (advanceAfterQueuedDebt(state, events)) {
        return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
      }
      advanceToNextPlayerTurn(state, events);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }

    case 'COMPLETE_TURN': {
      const override =
        action.overridePlayerId !== undefined
          ? state.players.find((p) => p.id === action.overridePlayerId)
          : undefined;
      completeTurn(state, events, override);
      return { ok: true, state, events, revisionBumped: true, phaseChanged: true };
    }
  }
}

export { WORLD_TOUR_TILE_INDEX };
