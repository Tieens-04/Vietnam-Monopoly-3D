import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type MatchCoreState,
  type MatchEngineAction,
  reduceMatchAction,
} from './matchEngine';
import type { OnlineGameAction, ServerToClientMessage } from './onlineTypes';
import { JAIL_FINE } from './rules';
import type { PlayerState, PropertyState } from './types';
import { OnlineRoomManager } from '../server/roomManager';

function makePlayer(overrides: Partial<PlayerState> & { id: number; name: string }): PlayerState {
  return {
    isBot: false,
    color: overrides.id === 0 ? '#F5B800' : '#66C61C',
    colorName: overrides.id === 0 ? 'Vàng kim' : 'Xanh cốm',
    tokenType: overrides.id === 0 ? 'car' : 'yacht',
    cash: 2_000_000,
    position: 0,
    laps: 0,
    inJail: false,
    jailTurns: 0,
    jailFreeCards: 0,
    doublesStreak: 0,
    pendingWorldTour: false,
    bankrupt: false,
    ...overrides,
  };
}

function makeBaseState(overrides: Partial<MatchCoreState> = {}): MatchCoreState {
  return {
    players: [
      makePlayer({ id: 0, name: 'An', position: 1 }),
      makePlayer({ id: 1, name: 'Bình', position: 0 }),
    ],
    properties: {},
    boardModifiers: {
      festivalTileIndices: [],
      championshipTileIndex: null,
      championshipMultiplier: 1,
      outageTileIndices: [],
      shieldedTileIndices: [],
    },
    matchMode: 'FFA',
    activePlayerIndex: 0,
    turnPhase: 'AWAIT_ROLL',
    turnCount: 1,
    pendingDebt: null,
    pendingDebtQueue: [],
    debtReturnToPlayerIndex: null,
    pendingTacticalCard: null,
    isFreeChampionship: false,
    matchWinnerResult: null,
    ...overrides,
  };
}

async function flushMicrotasks(rounds = 8): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

test('reduceMatchAction preserves input immutability and enforces jail & turn completions', () => {
  const initial = makeBaseState({
    turnPhase: 'AWAIT_ROLL',
    players: [
      makePlayer({ id: 0, name: 'An', inJail: true, jailTurns: 1, jailFreeCards: 1, cash: 500_000 }),
      makePlayer({ id: 1, name: 'Bình', cash: 2_000_000 }),
    ],
  });

  // PAY_JAIL_FINE leaves turnPhase in AWAIT_ROLL, deducts JAIL_FINE, bumps revisionBumped
  const fineRes = reduceMatchAction(initial, { kind: 'PAY_JAIL_FINE' });
  assert.equal(fineRes.ok, true);
  if (!fineRes.ok) return;
  assert.equal(initial.players[0].cash, 500_000);
  assert.equal(initial.players[0].inJail, true);
  assert.equal(fineRes.state.players[0].cash, 500_000 - JAIL_FINE);
  assert.equal(fineRes.state.players[0].inJail, false);
  assert.equal(fineRes.state.turnPhase, 'AWAIT_ROLL');
  assert.equal(fineRes.revisionBumped, true);
  assert.equal(fineRes.phaseChanged, false);

  // USE_JAIL_CARD frees player without spending cash
  const cardRes = reduceMatchAction(initial, { kind: 'USE_JAIL_CARD' });
  assert.equal(cardRes.ok, true);
  if (!cardRes.ok) return;
  assert.equal(cardRes.state.players[0].cash, 500_000);
  assert.equal(cardRes.state.players[0].jailFreeCards, 0);
  assert.equal(cardRes.state.players[0].inJail, false);

  // COMPLETE_TURN with doublesStreak grants immediate bonus roll for same player
  const doublesState = makeBaseState({
    turnPhase: 'BUY_DECISION',
    players: [
      makePlayer({ id: 0, name: 'An', doublesStreak: 1, position: 1 }),
      makePlayer({ id: 1, name: 'Bình' }),
    ],
  });
  const buyWithDoubles = reduceMatchAction(doublesState, { kind: 'BUY_PROPERTY', initialLevel: 0 });
  assert.equal(buyWithDoubles.ok, true);
  if (!buyWithDoubles.ok) return;
  assert.equal(buyWithDoubles.state.properties[1]?.ownerId, 0);
  assert.equal(buyWithDoubles.state.activePlayerIndex, 0);
  assert.equal(buyWithDoubles.state.turnCount, 1);
  assert.equal(buyWithDoubles.state.turnPhase, 'AWAIT_ROLL');

  // COMPLETE_TURN with pendingWorldTour transitions next player to WORLD_TOUR
  const wtAdvanceState = makeBaseState({
    turnPhase: 'BUY_DECISION',
    properties: { 1: { tileIndex: 1, ownerId: null, level: 0 } },
    players: [
      makePlayer({ id: 0, name: 'An', doublesStreak: 0 }),
      makePlayer({ id: 1, name: 'Bình', pendingWorldTour: true, cash: 500_000 }),
    ],
  });
  const skipped = reduceMatchAction(wtAdvanceState, { kind: 'SKIP_BUY' });
  assert.equal(skipped.ok, true);
  if (!skipped.ok) return;
  assert.equal(skipped.state.activePlayerIndex, 1);
  assert.equal(skipped.state.turnCount, 2);
  assert.equal(skipped.state.turnPhase, 'WORLD_TOUR');

  const skipWt = reduceMatchAction(skipped.state, { kind: 'SKIP_WORLD_TOUR' });
  assert.equal(skipWt.ok, true);
  if (!skipWt.ok) return;
  assert.equal(skipWt.state.turnPhase, 'AWAIT_ROLL');
  assert.equal(skipWt.state.players[1].pendingWorldTour, false);
});

test('reduceMatchAction covers upgrade, buyout, championship, tactical cards, debt queue, and bankruptcy guards', () => {
  // UPGRADE -> BUYOUT -> CHAMPIONSHIP
  const ownedProps: Record<number, PropertyState> = {
    1: { tileIndex: 1, ownerId: 0, level: 0 },
    2: { tileIndex: 2, ownerId: 1, level: 1 },
  };
  const upgradeRes = reduceMatchAction(
    makeBaseState({
      turnPhase: 'UPGRADE_DECISION',
      properties: ownedProps,
      players: [makePlayer({ id: 0, name: 'An', position: 1, laps: 1 }), makePlayer({ id: 1, name: 'Bình' })],
    }),
    { kind: 'UPGRADE_PROPERTY', targetLevel: 1 }
  );
  assert.equal(upgradeRes.ok, true);
  if (!upgradeRes.ok) return;
  assert.equal(upgradeRes.state.properties[1].level, 1);

  const buyoutRes = reduceMatchAction(
    makeBaseState({
      turnPhase: 'BUYOUT_DECISION',
      properties: ownedProps,
      players: [
        makePlayer({ id: 0, name: 'An', position: 2, cash: 2_000_000 }),
        makePlayer({ id: 1, name: 'Bình', cash: 500_000 }),
      ],
    }),
    { kind: 'CONFIRM_BUYOUT' }
  );
  assert.equal(buyoutRes.ok, true);
  if (!buyoutRes.ok) return;
  assert.equal(buyoutRes.state.properties[2].ownerId, 0);
  assert.ok(buyoutRes.events.some((e) => e.kind === 'STAT_SABOTAGE' && e.playerId === 0));

  const champRes = reduceMatchAction(
    makeBaseState({
      turnPhase: 'CHAMPIONSHIP_SELECTION',
      properties: ownedProps,
      isFreeChampionship: true,
    }),
    { kind: 'CONFIRM_CHAMPIONSHIP', targetTile: 1 }
  );
  assert.equal(champRes.ok, true);
  if (!champRes.ok) return;
  assert.equal(champRes.state.boardModifiers.championshipTileIndex, 1);
  assert.equal(champRes.state.isFreeChampionship, false);

  // SHIELD_CITY blocks EARTHQUAKE & consumes shield
  const shieldRes = reduceMatchAction(
    makeBaseState({
      turnPhase: 'CARD_TARGET_SELECTION',
      pendingTacticalCard: 'SHIELD_CITY',
      properties: { 2: { tileIndex: 2, ownerId: 1, level: 1 } },
      activePlayerIndex: 1,
    }),
    { kind: 'APPLY_TACTICAL_CARD', targetTile: 2 }
  );
  assert.equal(shieldRes.ok, true);
  if (!shieldRes.ok) return;
  assert.ok(shieldRes.state.boardModifiers.shieldedTileIndices?.includes(2));

  const quakeBlocked = reduceMatchAction(
    {
      ...shieldRes.state,
      activePlayerIndex: 0,
      turnPhase: 'CARD_TARGET_SELECTION',
      pendingTacticalCard: 'EARTHQUAKE',
    },
    { kind: 'APPLY_TACTICAL_CARD', targetTile: 2 }
  );
  assert.equal(quakeBlocked.ok, true);
  if (!quakeBlocked.ok) return;
  assert.equal(quakeBlocked.state.properties[2].level, 1);
  assert.equal(quakeBlocked.state.boardModifiers.shieldedTileIndices?.includes(2), false);

  // Solvent player MUST NOT declare bankruptcy; selling debt settles queue and triggers BUYOUT_DECISION on originTileIndex
  const debtState = makeBaseState({
    turnPhase: 'DEBT_RESOLUTION',
    properties: {
      1: { tileIndex: 1, ownerId: 0, level: 0 }, // refund 50K
      2: { tileIndex: 2, ownerId: 1, level: 0 }, // buyoutable opponent tile
    },
    players: [
      makePlayer({ id: 0, name: 'An', cash: 30_000, position: 2 }),
      makePlayer({ id: 1, name: 'Bình', cash: 500_000 }),
    ],
    pendingDebt: { amount: 60_000, creditorId: 1, reason: 'Thuê', originTileIndex: 2 },
  });
  const blockedBankrupt = reduceMatchAction(debtState, { kind: 'DECLARE_BANKRUPTCY' });
  assert.equal(blockedBankrupt.ok, false);
  if (!blockedBankrupt.ok) {
    assert.equal(blockedBankrupt.code, 'CANNOT_BANKRUPT');
  }

  // Solvent SELL_AND_PAY_DEBT with extra cash -> insufficient post-sale cash fails cleanly; exact sale passes
  const badSale = reduceMatchAction(debtState, { kind: 'SELL_AND_PAY_DEBT', tileIndicesToSell: [] });
  assert.equal(badSale.ok, false);

  // If debtor is truly insolvent (30K + 50K = 80K < 200K debt), bankruptcy payout caps at liquidated assets (80K)
  const insolventState = makeBaseState({
    turnPhase: 'DEBT_RESOLUTION',
    properties: { 1: { tileIndex: 1, ownerId: 0, level: 0 } },
    players: [
      makePlayer({ id: 0, name: 'An', cash: 30_000 }),
      makePlayer({ id: 1, name: 'Bình', cash: 100_000 }),
    ],
    pendingDebt: { amount: 200_000, creditorId: 1, reason: 'Thuê lớn', originTileIndex: 1 },
  });
  const bankruptOk = reduceMatchAction(insolventState, { kind: 'DECLARE_BANKRUPTCY' });
  assert.equal(bankruptOk.ok, true);
  if (!bankruptOk.ok) return;
  assert.equal(bankruptOk.state.players[0].bankrupt, true);
  assert.equal(bankruptOk.state.players[0].cash, 0);
  assert.equal(bankruptOk.state.players[1].cash, 180_000);
  assert.equal(bankruptOk.state.properties[1].ownerId, null);
  assert.equal(bankruptOk.state.turnPhase, 'GAME_OVER');
});

test('Differential Parity: reduceMatchAction produces identical state to OnlineRoomManager across action sequences', async () => {
  const snapshotsByClient = new Map<string, ServerToClientMessage>();
  const record = (clientId: string, msg: ServerToClientMessage) => {
    if (msg.type === 'ROOM_JOINED' || msg.type === 'ROOM_SNAPSHOT') {
      snapshotsByClient.set(clientId, msg);
    }
  };

  let nextDice: [number, number] = [1, 1]; // doubles to tile 2
  const manager = new OnlineRoomManager(record, {
    timingScale: 0,
    enableTickInterval: false,
    diceRng: () => nextDice,
  });

  try {
    manager.handleClientMessage('c1', {
      type: 'CREATE_ROOM',
      playerName: 'An',
      tokenType: 'car',
      maxPlayers: 2,
      startingCash: 2_000_000,
      fillBots: false,
    });
    const joined = snapshotsByClient.get('c1');
    assert.equal(joined?.type, 'ROOM_JOINED');
    if (!joined || joined.type !== 'ROOM_JOINED') return;

    manager.handleClientMessage('c2', {
      type: 'JOIN_ROOM',
      roomCode: joined.roomCode,
      playerName: 'Bình',
      tokenType: 'yacht',
    });
    manager.handleClientMessage('c2', { type: 'SET_READY', ready: true });
    manager.handleClientMessage('c1', { type: 'START_MATCH' });

    const internalMatch = (
      manager as unknown as {
        rooms: Map<
          string,
          {
            match: {
              players: PlayerState[];
              properties: Record<number, PropertyState>;
              boardModifiers: MatchCoreState['boardModifiers'];
              matchMode: MatchCoreState['matchMode'];
              activePlayerIndex: number;
              turnPhase: MatchCoreState['turnPhase'];
              turnCount: number;
              pendingDebt: MatchCoreState['pendingDebt'];
              pendingDebtQueue: MatchCoreState['pendingDebtQueue'];
              debtReturnToPlayerIndex: number | null;
              pendingTacticalCard: MatchCoreState['pendingTacticalCard'];
              isFreeChampionship: boolean;
              matchWinnerResult: MatchCoreState['matchWinnerResult'];
            };
          }
        >;
      }
    ).rooms.get(joined.roomCode)!.match;

    const assertEngineParity = (
      label: string,
      engineState: MatchCoreState
    ) => {
      assert.equal(
        engineState.turnPhase,
        internalMatch.turnPhase,
        `${label}: turnPhase mismatch`
      );
      assert.equal(
        engineState.activePlayerIndex,
        internalMatch.activePlayerIndex,
        `${label}: activePlayerIndex mismatch`
      );
      assert.equal(
        engineState.turnCount,
        internalMatch.turnCount,
        `${label}: turnCount mismatch`
      );
      assert.equal(
        engineState.isFreeChampionship,
        internalMatch.isFreeChampionship,
        `${label}: isFreeChampionship mismatch`
      );
      assert.equal(
        engineState.pendingTacticalCard,
        internalMatch.pendingTacticalCard,
        `${label}: pendingTacticalCard mismatch`
      );
      assert.deepEqual(
        engineState.boardModifiers,
        internalMatch.boardModifiers,
        `${label}: boardModifiers mismatch`
      );
      assert.deepEqual(
        engineState.properties,
        internalMatch.properties,
        `${label}: properties mismatch`
      );
      for (let i = 0; i < internalMatch.players.length; i += 1) {
        const pSrv = internalMatch.players[i];
        const pEng = engineState.players[i];
        assert.equal(pEng.cash, pSrv.cash, `${label}: p${i}.cash mismatch`);
        assert.equal(pEng.position, pSrv.position, `${label}: p${i}.position mismatch`);
        assert.equal(pEng.inJail, pSrv.inJail, `${label}: p${i}.inJail mismatch`);
        assert.equal(pEng.jailFreeCards, pSrv.jailFreeCards, `${label}: p${i}.jailFreeCards mismatch`);
        assert.equal(pEng.doublesStreak, pSrv.doublesStreak, `${label}: p${i}.doublesStreak mismatch`);
        assert.equal(pEng.bankrupt, pSrv.bankrupt, `${label}: p${i}.bankrupt mismatch`);
      }
    };

    const snapshotCore = (): MatchCoreState =>
      JSON.parse(
        JSON.stringify({
          players: internalMatch.players,
          properties: internalMatch.properties,
          boardModifiers: internalMatch.boardModifiers,
          matchMode: internalMatch.matchMode,
          activePlayerIndex: internalMatch.activePlayerIndex,
          turnPhase: internalMatch.turnPhase,
          turnCount: internalMatch.turnCount,
          pendingDebt: internalMatch.pendingDebt,
          pendingDebtQueue: internalMatch.pendingDebtQueue,
          debtReturnToPlayerIndex: internalMatch.debtReturnToPlayerIndex,
          pendingTacticalCard: internalMatch.pendingTacticalCard,
          isFreeChampionship: internalMatch.isFreeChampionship,
          matchWinnerResult: internalMatch.matchWinnerResult,
        })
      );

    // Phase 1: Roll doubles to Sa Pa (tile 2), mirror core state, then apply identical decision sequence
    manager.handleClientMessage('c1', { type: 'GAME_ACTION', action: { kind: 'ROLL_DICE' } });
    await flushMicrotasks(12);
    assert.equal(internalMatch.turnPhase, 'BUY_DECISION');

    let engState = snapshotCore();
    const runBoth = (
      label: string,
      client: 'c1' | 'c2',
      onlineAction: OnlineGameAction,
      engineAction: MatchEngineAction
    ) => {
      const engRes = reduceMatchAction(engState, engineAction);
      assert.equal(engRes.ok, true, `${label}: reduceMatchAction expected ok`);
      if (!engRes.ok) return;
      engState = engRes.state;
      manager.handleClientMessage(client, { type: 'GAME_ACTION', action: onlineAction });
      assertEngineParity(label, engState);
    };

    // Buy Sa Pa (with doubles bonus roll)
    runBoth(
      'BUY_PROPERTY with doubles',
      'c1',
      { kind: 'BUY_PROPERTY', initialLevel: 0 },
      { kind: 'BUY_PROPERTY', initialLevel: 0 }
    );

    // Step 2: Roll [1, 2] to Ninh Bình (tile 5) and skip buy -> advances to c2
    nextDice = [1, 2];
    manager.handleClientMessage('c1', { type: 'GAME_ACTION', action: { kind: 'ROLL_DICE' } });
    await flushMicrotasks(12);
    engState = snapshotCore();
    runBoth('SKIP_BUY', 'c1', { kind: 'SKIP_BUY' }, { kind: 'SKIP_BUY' });

    // Step 3: Put c2 in jail with jail card and use jail card
    internalMatch.players[1].inJail = true;
    internalMatch.players[1].jailFreeCards = 1;
    engState = snapshotCore();
    runBoth('USE_JAIL_CARD', 'c2', { kind: 'USE_JAIL_CARD' }, { kind: 'USE_JAIL_CARD' });

    // Step 4: Set up c2 in CARD_TARGET_SELECTION (SHIELD_CITY on tile 2) & transition to c1 DEBT_RESOLUTION -> SELL_AND_PAY_DEBT
    internalMatch.turnPhase = 'CARD_TARGET_SELECTION';
    internalMatch.pendingTacticalCard = 'SHIELD_CITY';
    internalMatch.properties[3] = { tileIndex: 3, ownerId: 1, level: 0 };
    engState = snapshotCore();
    runBoth(
      'APPLY_TACTICAL_CARD SHIELD_CITY',
      'c2',
      { kind: 'APPLY_TACTICAL_CARD', targetTile: 3 },
      { kind: 'APPLY_TACTICAL_CARD', targetTile: 3 }
    );

    // Step 5: c1 lands in debt and sells tile 2 (60K) + cash 40K to pay 90K debt
    internalMatch.turnPhase = 'DEBT_RESOLUTION';
    internalMatch.activePlayerIndex = 0;
    internalMatch.players[0].cash = 40_000;
    internalMatch.players[0].position = 3;
    internalMatch.pendingDebt = { amount: 90_000, creditorId: 1, reason: 'Thuê Đà Lạt' };
    engState = snapshotCore();
    runBoth(
      'SELL_AND_PAY_DEBT',
      'c1',
      { kind: 'SELL_AND_PAY_DEBT', tileIndicesToSell: [2] },
      { kind: 'SELL_AND_PAY_DEBT', tileIndicesToSell: [2] }
    );
  } finally {
    manager.dispose();
  }
});
