import { BOARD_TILES } from './boardData';
import {
  areTeammates,
  calculateRent,
  calculateTaxAmount,
  canBuyoutProperty,
  canUpgradeProperty,
  clearTileOutage,
  isPurchasableTile,
} from './rules';
import {
  MatchBoardModifiers,
  MatchMode,
  PendingDebt,
  PlayerState,
  PropertyState,
  TileDefinition,
  TileKind,
  TurnPhase,
} from './types';

export type TileLandingOutcome =
  | { kind: 'END_TURN' }
  | { kind: 'LOST_ISLAND' }
  | { kind: 'CHAMPIONSHIP_SELECT' }
  | { kind: 'CHAMPIONSHIP_NO_CITY' }
  | { kind: 'WORLD_TOUR_READY' }
  | { kind: 'TAX_EXEMPT' }
  | { kind: 'TAX_PAY'; amount: number }
  | { kind: 'BUY_UNAFFORDABLE'; price: number }
  | { kind: 'BUY_OPPORTUNITY'; price: number }
  | { kind: 'OWN_UPGRADE' }
  | { kind: 'OWN_NO_UPGRADE'; isResort: boolean }
  | { kind: 'TEAMMATE_SAFE'; owner: PlayerState }
  | {
      kind: 'OPPONENT_OUTAGE';
      owner: PlayerState;
      nextModifiers: MatchBoardModifiers;
      canOfferBuyout: boolean;
    }
  | { kind: 'OPPONENT_RENT'; owner: PlayerState; rent: number }
  | { kind: 'CHANCE_CARD' };

export function classifyTileLandingOutcome(input: {
  tile: TileDefinition;
  player: PlayerState;
  players: readonly PlayerState[];
  properties: Record<number, PropertyState>;
  matchMode: MatchMode;
  boardModifiers: MatchBoardModifiers;
}): TileLandingOutcome {
  const { tile, player, players, properties, matchMode, boardModifiers } = input;

  if (tile.kind === TileKind.START) {
    return { kind: 'END_TURN' };
  }

  if (tile.kind === TileKind.LOST_ISLAND) {
    return { kind: 'LOST_ISLAND' };
  }

  if (tile.kind === TileKind.WORLD_CHAMPIONSHIPS) {
    const ownsCity = Object.values(properties).some(
      (pr) =>
        pr.ownerId === player.id && BOARD_TILES[pr.tileIndex]?.kind === TileKind.PROPERTY
    );
    return ownsCity ? { kind: 'CHAMPIONSHIP_SELECT' } : { kind: 'CHAMPIONSHIP_NO_CITY' };
  }

  if (tile.kind === TileKind.WORLD_TOUR) {
    return { kind: 'WORLD_TOUR_READY' };
  }

  if (tile.kind === TileKind.TAX) {
    const amount = calculateTaxAmount(player.id, properties);
    return amount <= 0 ? { kind: 'TAX_EXEMPT' } : { kind: 'TAX_PAY', amount };
  }

  if (isPurchasableTile(tile)) {
    const prop = properties[tile.index];
    if (!prop || prop.ownerId === null) {
      const price = tile.price || 0;
      return player.cash < price
        ? { kind: 'BUY_UNAFFORDABLE', price }
        : { kind: 'BUY_OPPORTUNITY', price };
    }

    if (prop.ownerId === player.id) {
      const upgradeCheck = canUpgradeProperty(player, tile.index, properties, {
        isOnTileLanding: true,
      });
      return upgradeCheck.allowed
        ? { kind: 'OWN_UPGRADE' }
        : { kind: 'OWN_NO_UPGRADE', isResort: tile.kind === TileKind.RESORT };
    }

    const owner = players.find((p) => p.id === prop.ownerId && !p.bankrupt);
    if (!owner) {
      return { kind: 'END_TURN' };
    }

    if (matchMode === 'TEAMS_2V2' && areTeammates(player, owner)) {
      return { kind: 'TEAMMATE_SAFE', owner };
    }

    const isOutage = Boolean(boardModifiers.outageTileIndices?.includes(tile.index));
    if (isOutage) {
      const nextModifiers = clearTileOutage(boardModifiers, tile.index);
      const canOfferBuyout = canBuyoutProperty(
        player,
        tile.index,
        properties,
        nextModifiers,
        players as PlayerState[],
        matchMode
      ).allowed;
      return {
        kind: 'OPPONENT_OUTAGE',
        owner,
        nextModifiers,
        canOfferBuyout,
      };
    }

    const rent = calculateRent(
      tile.index,
      properties,
      boardModifiers,
      players as PlayerState[],
      matchMode,
      player.id
    );
    return { kind: 'OPPONENT_RENT', owner, rent };
  }

  if (tile.kind === TileKind.CHANCE) {
    return { kind: 'CHANCE_CARD' };
  }

  return { kind: 'END_TURN' };
}

export interface CollectFromAllPlan {
  totalCollected: number;
  immediateDeductions: Array<{ playerId: number; amount: number }>;
  instantBankrupts: Array<{ playerId: number; leftoverCash: number }>;
  debtQueue: PendingDebt[];
}

export function buildCollectFromAllDebtQueue(input: {
  collector: PlayerState;
  players: readonly PlayerState[];
  properties: Record<number, PropertyState>;
  matchMode: MatchMode;
  amountEach: number;
  reason: string;
}): CollectFromAllPlan {
  const { collector, players, properties, matchMode, amountEach, reason } = input;
  let totalCollected = 0;
  const immediateDeductions: Array<{ playerId: number; amount: number }> = [];
  const instantBankrupts: Array<{ playerId: number; leftoverCash: number }> = [];
  const debtQueue: PendingDebt[] = [];

  for (const opp of players) {
    if (opp.id === collector.id || opp.bankrupt) continue;
    if (matchMode === 'TEAMS_2V2' && areTeammates(collector, opp)) continue;

    if (opp.cash >= amountEach) {
      immediateDeductions.push({ playerId: opp.id, amount: amountEach });
      totalCollected += amountEach;
      continue;
    }

    const ownedCount = Object.values(properties).filter((pr) => pr.ownerId === opp.id).length;
    if (ownedCount === 0) {
      const leftoverCash = Math.max(0, opp.cash);
      instantBankrupts.push({ playerId: opp.id, leftoverCash });
      totalCollected += leftoverCash;
    } else {
      debtQueue.push({
        amount: amountEach,
        creditorId: collector.id,
        debtorId: opp.id,
        reason,
      });
    }
  }

  return {
    totalCollected,
    immediateDeductions,
    instantBankrupts,
    debtQueue,
  };
}

export type PhaseTimeoutDecision =
  | 'ROLL_DICE'
  | 'CONFIRM_ROLL_MOVE'
  | 'SKIP_BUY'
  | 'SKIP_UPGRADE'
  | 'SKIP_BUYOUT'
  | 'SKIP_CHAMPIONSHIP'
  | 'SKIP_WORLD_TOUR'
  | 'CONFIRM_CARD'
  | 'SKIP_TACTICAL_CARD'
  | 'AUTO_RESOLVE_DEBT';

export function resolvePhaseTimeoutDefaultDecision(
  phase: TurnPhase
): PhaseTimeoutDecision | null {
  switch (phase) {
    case 'AWAIT_ROLL':
      return 'ROLL_DICE';
    case 'REROLL_DECISION':
      return 'CONFIRM_ROLL_MOVE';
    case 'BUY_DECISION':
      return 'SKIP_BUY';
    case 'UPGRADE_DECISION':
      return 'SKIP_UPGRADE';
    case 'BUYOUT_DECISION':
      return 'SKIP_BUYOUT';
    case 'CHAMPIONSHIP_SELECTION':
      return 'SKIP_CHAMPIONSHIP';
    case 'WORLD_TOUR':
      return 'SKIP_WORLD_TOUR';
    case 'CARD_REVEAL':
      return 'CONFIRM_CARD';
    case 'CARD_TARGET_SELECTION':
      return 'SKIP_TACTICAL_CARD';
    case 'DEBT_RESOLUTION':
      return 'AUTO_RESOLVE_DEBT';
    default:
      return null;
  }
}

export function countUniqueHumanParticipants(
  participants: ReadonlyArray<{ accountId?: string | null; participantId: string }>
): number {
  return new Set(
    participants.map((p) => (p.accountId ? `acc:${p.accountId}` : `p:${p.participantId}`))
  ).size;
}
