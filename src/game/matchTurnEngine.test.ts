import assert from 'node:assert/strict';
import test from 'node:test';
import { BOARD_TILES, DEFAULT_PLAYER_CONFIGS } from './boardData';
import {
  buildCollectFromAllDebtQueue,
  classifyTileLandingOutcome,
  countUniqueHumanParticipants,
  resolvePhaseTimeoutDefaultDecision,
} from './matchTurnEngine';
import {
  applyPowerOutageToTile,
  calculateRent,
  calculateTaxAmount,
  createDefaultBoardModifiers,
  createInitialPlayers,
  createInitialProperties,
} from './rules';
import { TileKind, type MatchMode, type TurnPhase } from './types';

function createSamplePlayers(matchMode: MatchMode = 'FFA') {
  const configs = DEFAULT_PLAYER_CONFIGS.map((cfg) => ({
    ...cfg,
    enabled: true,
    isBot: cfg.id > 0,
  }));
  return createInitialPlayers(configs, 2_000_000, matchMode);
}

test('classifyTileLandingOutcome covers Start, Island, Championships, World Tour, Tax, Buy, Upgrade, Teammate, Outage, Rent, and Chance', () => {
  const startTile = BOARD_TILES.find((t) => t.kind === TileKind.START)!;
  const islandTile = BOARD_TILES.find((t) => t.kind === TileKind.LOST_ISLAND)!;
  const champTile = BOARD_TILES.find((t) => t.kind === TileKind.WORLD_CHAMPIONSHIPS)!;
  const worldTourTile = BOARD_TILES.find((t) => t.kind === TileKind.WORLD_TOUR)!;
  const taxTile = BOARD_TILES.find((t) => t.kind === TileKind.TAX)!;
  const chanceTile = BOARD_TILES.find((t) => t.kind === TileKind.CHANCE)!;
  const propertyTile = BOARD_TILES.find((t) => t.kind === TileKind.PROPERTY)!;
  const resortTile = BOARD_TILES.find((t) => t.kind === TileKind.RESORT)!;

  {
    const players = createSamplePlayers('FFA');
    const props = createInitialProperties();
    const mods = createDefaultBoardModifiers();

    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: startTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'END_TURN' }
    );

    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: islandTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'LOST_ISLAND' }
    );

    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: worldTourTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'WORLD_TOUR_READY' }
    );

    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: chanceTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'CHANCE_CARD' }
    );

    // Resort alone is NOT enough to host World Championships (must own a PROPERTY city)
    props[resortTile.index].ownerId = players[0].id;
    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: champTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'CHAMPIONSHIP_NO_CITY' }
    );

    // Tax on zero assets? Clear resort first
    props[resortTile.index].ownerId = null;
    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: taxTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'TAX_EXEMPT' }
    );

    // Owning a city unlocks Championship and triggers Tax
    props[propertyTile.index].ownerId = players[0].id;
    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: champTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'CHAMPIONSHIP_SELECT' }
    );
    const expectedTax = calculateTaxAmount(players[0].id, props);
    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: taxTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'TAX_PAY', amount: expectedTax }
    );
  }

  // Buy unaffordable vs affordable, Own upgrade vs capped Lv4 hotel / resort
  {
    const players = createSamplePlayers('FFA');
    const props = createInitialProperties();
    const mods = createDefaultBoardModifiers();

    players[0].cash = 10_000;
    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: propertyTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'BUY_UNAFFORDABLE', price: propertyTile.price || 0 }
    );

    players[0].cash = 2_000_000;
    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: propertyTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'BUY_OPPORTUNITY', price: propertyTile.price || 0 }
    );

    props[propertyTile.index] = { tileIndex: propertyTile.index, ownerId: players[0].id, level: 0 };
    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: propertyTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'OWN_UPGRADE' }
    );

    props[propertyTile.index].level = 4;
    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: propertyTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'OWN_NO_UPGRADE', isResort: false }
    );

    props[resortTile.index] = { tileIndex: resortTile.index, ownerId: players[0].id, level: 0 };
    assert.deepEqual(
      classifyTileLandingOutcome({
        tile: resortTile,
        player: players[0],
        players,
        properties: props,
        matchMode: 'FFA',
        boardModifiers: mods,
      }),
      { kind: 'OWN_NO_UPGRADE', isResort: true }
    );
  }

  // Teammate safe + Outage clears & offers buyout + Normal opponent rent
  {
    const players = createSamplePlayers('TEAMS_2V2');
    // Players 0 & 1 are Team 0 vs Players 2 & 3 on Team 1 in createInitialPlayers TEAMS_2V2
    const teammate = players.find((p) => p.id !== players[0].id && p.teamId === players[0].teamId)!;
    const opponent = players.find((p) => p.teamId !== players[0].teamId)!;
    const props = createInitialProperties();
    const baseMods = createDefaultBoardModifiers();

    props[propertyTile.index] = { tileIndex: propertyTile.index, ownerId: teammate.id, level: 1 };
    const mateOutcome = classifyTileLandingOutcome({
      tile: propertyTile,
      player: players[0],
      players,
      properties: props,
      matchMode: 'TEAMS_2V2',
      boardModifiers: baseMods,
    });
    assert.equal(mateOutcome.kind, 'TEAMMATE_SAFE');

    props[propertyTile.index] = { tileIndex: propertyTile.index, ownerId: opponent.id, level: 1 };
    const outageResult = applyPowerOutageToTile(propertyTile.index, props, baseMods);
    const outageOutcome = classifyTileLandingOutcome({
      tile: propertyTile,
      player: players[0],
      players,
      properties: props,
      matchMode: 'TEAMS_2V2',
      boardModifiers: outageResult.nextModifiers,
    });
    assert.equal(outageOutcome.kind, 'OPPONENT_OUTAGE');
    if (outageOutcome.kind === 'OPPONENT_OUTAGE') {
      assert.equal(outageOutcome.nextModifiers.outageTileIndices?.includes(propertyTile.index), false);
      assert.equal(outageOutcome.canOfferBuyout, true);
    }

    const normalOutcome = classifyTileLandingOutcome({
      tile: propertyTile,
      player: players[0],
      players,
      properties: props,
      matchMode: 'TEAMS_2V2',
      boardModifiers: baseMods,
    });
    assert.equal(normalOutcome.kind, 'OPPONENT_RENT');
    if (normalOutcome.kind === 'OPPONENT_RENT') {
      assert.equal(
        normalOutcome.rent,
        calculateRent(propertyTile.index, props, baseMods, players, 'TEAMS_2V2', players[0].id)
      );
    }
  }
});

test('buildCollectFromAllDebtQueue handles solvent deductions, 0-property instant bankruptcy, debt queuing, and 2v2 teammate exemption', () => {
  const propA = BOARD_TILES.find((t) => t.kind === TileKind.PROPERTY)!;
  const players = createSamplePlayers('FFA');
  const props = createInitialProperties();

  // P0 collects 150_000 from everyone:
  // P1 has 500_000 -> immediate deduction 150_000
  // P2 has 40_000 & 0 props -> instant bankrupt contributing 40_000
  // P3 has 20_000 & owns propA -> queued debt 150_000
  players[1].cash = 500_000;
  players[2].cash = 40_000;
  players[3].cash = 20_000;
  props[propA.index] = { tileIndex: propA.index, ownerId: players[3].id, level: 0 };

  const planFfa = buildCollectFromAllDebtQueue({
    collector: players[0],
    players,
    properties: props,
    matchMode: 'FFA',
    amountEach: 150_000,
    reason: 'Quà Lễ Hội',
  });
  assert.equal(planFfa.totalCollected, 190_000);
  assert.deepEqual(planFfa.immediateDeductions, [{ playerId: players[1].id, amount: 150_000 }]);
  assert.deepEqual(planFfa.instantBankrupts, [{ playerId: players[2].id, leftoverCash: 40_000 }]);
  assert.deepEqual(planFfa.debtQueue, [
    {
      amount: 150_000,
      creditorId: players[0].id,
      debtorId: players[3].id,
      reason: 'Quà Lễ Hội',
    },
  ]);

  // In TEAMS_2V2, teammates (same teamId) are exempt even when rich
  const teamPlayers = createSamplePlayers('TEAMS_2V2');
  const teamMate = teamPlayers.find((p) => p.id !== teamPlayers[0].id && p.teamId === teamPlayers[0].teamId)!;
  const opps = teamPlayers.filter((p) => p.teamId !== teamPlayers[0].teamId);
  teamMate.cash = 999_999;
  for (const o of opps) {
    o.cash = 200_000;
  }
  const plan2v2 = buildCollectFromAllDebtQueue({
    collector: teamPlayers[0],
    players: teamPlayers,
    properties: createInitialProperties(),
    matchMode: 'TEAMS_2V2',
    amountEach: 100_000,
    reason: 'Thưởng Đồng Đội',
  });
  assert.equal(plan2v2.immediateDeductions.some((d) => d.playerId === teamMate.id), false);
  assert.equal(plan2v2.immediateDeductions.length, opps.length);
  assert.equal(plan2v2.totalCollected, opps.length * 100_000);
});

test('resolvePhaseTimeoutDefaultDecision and countUniqueHumanParticipants cover all phases and duplicate accounts', () => {
  const expected: Array<[TurnPhase, ReturnType<typeof resolvePhaseTimeoutDefaultDecision>]> = [
    ['AWAIT_ROLL', 'ROLL_DICE'],
    ['REROLL_DECISION', 'CONFIRM_ROLL_MOVE'],
    ['BUY_DECISION', 'SKIP_BUY'],
    ['UPGRADE_DECISION', 'SKIP_UPGRADE'],
    ['BUYOUT_DECISION', 'SKIP_BUYOUT'],
    ['CHAMPIONSHIP_SELECTION', 'SKIP_CHAMPIONSHIP'],
    ['WORLD_TOUR', 'SKIP_WORLD_TOUR'],
    ['CARD_REVEAL', 'CONFIRM_CARD'],
    ['CARD_TARGET_SELECTION', 'SKIP_TACTICAL_CARD'],
    ['DEBT_RESOLUTION', 'AUTO_RESOLVE_DEBT'],
    ['ROLLING_DICE', null],
    ['MOVING_TOKEN', null],
    ['GAME_OVER', null],
  ];
  for (const [phase, decision] of expected) {
    assert.equal(resolvePhaseTimeoutDefaultDecision(phase), decision);
  }

  assert.equal(
    countUniqueHumanParticipants([
      { participantId: 'p1', accountId: 'acc-1' },
      { participantId: 'p2', accountId: 'acc-1' },
      { participantId: 'p3', accountId: null },
      { participantId: 'p4' },
    ]),
    3
  );
});
