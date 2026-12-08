import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { soundEngine } from '../audio/soundEngine';
import type { MonopolyCanvasHandle } from '../components/MonopolyCanvas';
import {
  type MatchCoreState,
  type MatchEngineAction,
  type MatchEngineSoundKey,
  type MatchReduceResult,
  reduceMatchAction,
} from '../game/matchEngine';
import type { OnlineGameAction } from '../game/onlineTypes';
import { canPlayerDeclareBankruptcy } from '../game/rules';
import type {
  BotQuipPayload,
  GameLogEntry,
  GameScreenState,
  MatchBoardModifiers,
  MatchMode,
  MatchWinnerResult,
  PendingDebt,
  PlayerState,
  PropertyState,
  TacticalCardActionKind,
  TacticalDiceChoice,
  TurnPhase,
} from '../game/types';

export interface UseOfflineMatchControllerDeps {
  isOnlineMatchRef: MutableRefObject<boolean>;
  isActivelyControlledByMeRef: MutableRefObject<boolean>;
  viewTurnPhaseRef: MutableRefObject<TurnPhase>;
  viewPendingDebtRef: MutableRefObject<PendingDebt | null>;
  viewPlayersRef: MutableRefObject<PlayerState[]>;
  viewActiveIdxRef: MutableRefObject<number>;
  viewPropertiesRef: MutableRefObject<Record<number, PropertyState>>;
  viewBoardModifiersRef: MutableRefObject<MatchBoardModifiers>;
  viewMatchModeRef: MutableRefObject<MatchMode>;
  screenStateRef: MutableRefObject<GameScreenState>;
  turnPhaseRef: MutableRefObject<TurnPhase>;
  playersRef: MutableRefObject<PlayerState[]>;
  activeIdxRef: MutableRefObject<number>;
  turnCountRef: MutableRefObject<number>;
  propertiesRef: MutableRefObject<Record<number, PropertyState>>;
  boardModifiersRef: MutableRefObject<MatchBoardModifiers>;
  matchModeRef: MutableRefObject<MatchMode>;
  pendingDebtRef: MutableRefObject<PendingDebt | null>;
  pendingDebtQueueRef: MutableRefObject<PendingDebt[]>;
  debtReturnToPlayerIndexRef: MutableRefObject<number | null>;
  pendingTacticalCardRef: MutableRefObject<TacticalCardActionKind | null>;
  isFreeChampionshipRef: MutableRefObject<boolean>;
  selectedDiceChoiceRef: MutableRefObject<TacticalDiceChoice>;
  canvasRef: MutableRefObject<MonopolyCanvasHandle | null>;
  submitOnlineDecision: () => boolean;
  sendOnlineGameAction: (action: OnlineGameAction) => boolean;
  commitPlayers: (
    updater: PlayerState[] | ((prev: PlayerState[]) => PlayerState[])
  ) => PlayerState[];
  commitProperties: (
    updater:
      | Record<number, PropertyState>
      | ((prev: Record<number, PropertyState>) => Record<number, PropertyState>)
  ) => Record<number, PropertyState>;
  commitBoardModifiers: (
    updater:
      | MatchBoardModifiers
      | ((prev: MatchBoardModifiers) => MatchBoardModifiers)
  ) => MatchBoardModifiers;
  commitTurnPhase: (next: TurnPhase) => void;
  commitScreenState: (next: GameScreenState) => void;
  commitPendingDebt: (next: PendingDebt | null) => void;
  commitPendingTacticalCard: (val: TacticalCardActionKind | null) => void;
  setFreeChampionshipFlag: (val: boolean) => void;
  setMatchWinnerResult: Dispatch<SetStateAction<MatchWinnerResult | null>>;
  setActivePlayerIndex: Dispatch<SetStateAction<number>>;
  setTurnCount: Dispatch<SetStateAction<number>>;
  setSelectedTileIndex: Dispatch<SetStateAction<number | null>>;
  setShowAssetsModal: Dispatch<SetStateAction<boolean>>;
  setSelectedDiceChoice: Dispatch<SetStateAction<TacticalDiceChoice>>;
  resetTurnClock: (seconds: number) => void;
  ensureTurnClockFloor: (minSeconds: number) => void;
  addLog: (
    text: string,
    playerColor?: string,
    tone?: GameLogEntry['tone']
  ) => void;
  triggerBotQuip: (payload: BotQuipPayload | null) => void;
}

function playOfflineEngineSound(effect: MatchEngineSoundKey, level?: number): void {
  switch (effect) {
    case 'cashPay':
      soundEngine.playCashPay();
      break;
    case 'cardDraw':
      soundEngine.playCardDraw();
      break;
    case 'buyProperty':
      soundEngine.playBuyProperty();
      break;
    case 'buildHouse':
      soundEngine.playBuildHouse(level ?? 1);
      break;
    case 'auctionGavel':
      soundEngine.playAuctionGavel();
      break;
    case 'jailAlert':
      soundEngine.playJailAlert();
      break;
    case 'bankruptSlump':
      soundEngine.playBankruptSlump();
      break;
    case 'earthquakeImpact':
      soundEngine.playEarthquakeImpact();
      break;
    case 'victoryFanfare':
      soundEngine.playVictoryFanfare();
      break;
  }
}

/**
 * Encapsulates offline turn/decision handlers (delegating pure state transitions
 * to `reduceMatchAction`) alongside online action forwarding while preserving UI side effects.
 */
export function useOfflineMatchController(deps: UseOfflineMatchControllerDeps) {
  const {
    isOnlineMatchRef,
    isActivelyControlledByMeRef,
    viewTurnPhaseRef,
    viewPendingDebtRef,
    viewPlayersRef,
    viewActiveIdxRef,
    viewPropertiesRef,
    viewBoardModifiersRef,
    viewMatchModeRef,
    screenStateRef,
    turnPhaseRef,
    playersRef,
    activeIdxRef,
    turnCountRef,
    propertiesRef,
    boardModifiersRef,
    matchModeRef,
    pendingDebtRef,
    pendingDebtQueueRef,
    debtReturnToPlayerIndexRef,
    pendingTacticalCardRef,
    isFreeChampionshipRef,
    selectedDiceChoiceRef,
    canvasRef,
    submitOnlineDecision,
    sendOnlineGameAction,
    commitPlayers,
    commitProperties,
    commitBoardModifiers,
    commitTurnPhase,
    commitScreenState,
    commitPendingDebt,
    commitPendingTacticalCard,
    setFreeChampionshipFlag,
    setMatchWinnerResult,
    setActivePlayerIndex,
    setTurnCount,
    setSelectedTileIndex,
    setShowAssetsModal,
    setSelectedDiceChoice,
    resetTurnClock,
    ensureTurnClockFloor,
    addLog,
    triggerBotQuip,
  } = deps;

  const readCoreState = useCallback(
    (overrides?: Partial<MatchCoreState>): MatchCoreState => ({
      players: playersRef.current,
      properties: propertiesRef.current,
      boardModifiers: boardModifiersRef.current,
      matchMode: matchModeRef.current,
      activePlayerIndex: activeIdxRef.current,
      turnPhase: turnPhaseRef.current,
      turnCount: turnCountRef.current,
      pendingDebt: pendingDebtRef.current,
      pendingDebtQueue: pendingDebtQueueRef.current,
      debtReturnToPlayerIndex: debtReturnToPlayerIndexRef.current,
      pendingTacticalCard: pendingTacticalCardRef.current,
      isFreeChampionship: isFreeChampionshipRef.current,
      matchWinnerResult: null,
      ...overrides,
    }),
    []
  );

  const applyEngineOutcome = useCallback(
    (outcome: Extract<MatchReduceResult, { ok: true }>): void => {
      const { state, events, phaseChanged } = outcome;
      const prevActiveIdx = activeIdxRef.current;
      const prevTurnCount = turnCountRef.current;

      commitPlayers(state.players);
      commitProperties(state.properties);
      commitBoardModifiers(state.boardModifiers);
      commitPendingDebt(state.pendingDebt);
      pendingDebtQueueRef.current = state.pendingDebtQueue;
      debtReturnToPlayerIndexRef.current = state.debtReturnToPlayerIndex;
      commitPendingTacticalCard(state.pendingTacticalCard);
      setFreeChampionshipFlag(state.isFreeChampionship);

      if (state.activePlayerIndex !== prevActiveIdx) {
        activeIdxRef.current = state.activePlayerIndex;
        setActivePlayerIndex(state.activePlayerIndex);
      }
      if (state.turnCount !== prevTurnCount) {
        turnCountRef.current = state.turnCount;
        setTurnCount(state.turnCount);
      }

      let victoryTriggered = false;
      for (const ev of events) {
        switch (ev.kind) {
          case 'SOUND':
            if (ev.audience !== 'online') {
              playOfflineEngineSound(ev.effect, ev.level);
            }
            break;
          case 'TOKEN_REACTION':
            canvasRef.current?.dispatchAnimationCue({
              kind: 'TOKEN_REACTION',
              playerId: ev.playerId,
              reaction: ev.reaction,
            });
            break;
          case 'CAMERA_FOCUS':
            canvasRef.current?.dispatchAnimationCue({
              kind: 'CAMERA_FOCUS',
              shot: ev.shot,
              tileIndex: ev.tileIndex,
              shake: ev.shake,
            });
            break;
          case 'BUILDING_EVENT':
            canvasRef.current?.dispatchAnimationCue({
              kind: 'BUILDING_EVENT',
              tileIndex: ev.tileIndex,
              effect: ev.effect,
            });
            break;
          case 'BOT_QUIP':
            triggerBotQuip(ev.payload);
            break;
          case 'LOG':
            if (ev.audience !== 'online') {
              addLog(ev.text, ev.playerColor, ev.tone);
            }
            break;
          case 'RESET_TURN_CLOCK':
            resetTurnClock(ev.seconds);
            selectedDiceChoiceRef.current = 'NORMAL';
            setSelectedDiceChoice('NORMAL');
            break;
          case 'ENSURE_TURN_CLOCK_FLOOR':
            ensureTurnClockFloor(ev.minSeconds);
            break;
          case 'SET_ASSETS_MODAL':
            if (!ev.open) {
              setShowAssetsModal(false);
            } else if (!ev.onlyHuman || !state.players.find((p) => p.id === ev.playerId)?.isBot) {
              setShowAssetsModal(true);
            }
            break;
          case 'CLEAR_SELECTED_TILE':
            setSelectedTileIndex(null);
            break;
          case 'MATCH_VICTORY':
            victoryTriggered = true;
            setMatchWinnerResult(ev.result);
            soundEngine.playVictoryFanfare();
            addLog(
              `🏆 ${ev.result.winner.name} VÔ ĐỊCH — ${ev.result.label}`,
              ev.result.winner.color,
              'highlight'
            );
            commitTurnPhase('GAME_OVER');
            commitScreenState('gameover');
            break;
          default:
            break;
        }
      }

      if (!victoryTriggered && phaseChanged && turnPhaseRef.current !== state.turnPhase) {
        commitTurnPhase(state.turnPhase);
      }
    },
    [
      addLog,
      commitBoardModifiers,
      commitPendingDebt,
      commitPendingTacticalCard,
      commitPlayers,
      commitProperties,
      commitScreenState,
      commitTurnPhase,
      ensureTurnClockFloor,
      resetTurnClock,
      setActivePlayerIndex,
      setFreeChampionshipFlag,
      setMatchWinnerResult,
      setSelectedDiceChoice,
      setSelectedTileIndex,
      setShowAssetsModal,
      setTurnCount,
      triggerBotQuip,
    ]
  );

  const runOfflineAction = useCallback(
    (
      action: MatchEngineAction,
      options?: { overrides?: Partial<MatchCoreState>; botFallback?: boolean }
    ): boolean => {
      const core = readCoreState(options?.overrides);
      const res = reduceMatchAction(core, action);
      if (!res.ok) {
        if (options?.botFallback) {
          const active = core.players[core.activePlayerIndex];
          if (active?.isBot) {
            if (action.kind === 'CONFIRM_CHAMPIONSHIP') {
              setFreeChampionshipFlag(false);
            }
            const completed = reduceMatchAction(
              action.kind === 'CONFIRM_CHAMPIONSHIP' ? { ...core, isFreeChampionship: false } : core,
              { kind: 'COMPLETE_TURN', overridePlayerId: active.id }
            );
            if (completed.ok) {
              applyEngineOutcome(completed);
              return true;
            }
          }
        }
        return false;
      }
      applyEngineOutcome(res);
      return true;
    },
    [applyEngineOutcome, readCoreState, setFreeChampionshipFlag]
  );

  const completeTurnAfterAction = useCallback(
    (overridePlayer?: PlayerState) => {
      runOfflineAction({
        kind: 'COMPLETE_TURN',
        overridePlayerId: overridePlayer?.id,
      });
    },
    [runOfflineAction]
  );

  const executePlayerBankruptcyOffline = useCallback(
    (player: PlayerState, creditorId: number | null, reason?: string, debtAmount?: number) => {
      const debtorIdx = playersRef.current.findIndex((p) => p.id === player.id);
      const activeIdx = debtorIdx >= 0 ? debtorIdx : activeIdxRef.current;
      const syntheticDebt: PendingDebt = pendingDebtRef.current ?? {
        amount: debtAmount ?? Number.MAX_SAFE_INTEGER,
        creditorId,
        reason: reason ?? 'nợ',
        debtorId: player.id,
      };
      runOfflineAction(
        { kind: 'DECLARE_BANKRUPTCY', force: true },
        {
          overrides: {
            activePlayerIndex: activeIdx,
            pendingDebt: syntheticDebt,
          },
        }
      );
    },
    [runOfflineAction]
  );

  const handlePayJailFine = useCallback(() => {
    if (isOnlineMatchRef.current) {
      if (
        isActivelyControlledByMeRef.current &&
        viewTurnPhaseRef.current === 'AWAIT_ROLL' &&
        submitOnlineDecision()
      ) {
        sendOnlineGameAction({ kind: 'PAY_JAIL_FINE' });
      }
      return;
    }
    if (screenStateRef.current !== 'playing' || turnPhaseRef.current !== 'AWAIT_ROLL') {
      return;
    }
    runOfflineAction({ kind: 'PAY_JAIL_FINE' });
  }, [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]);

  const handleUseJailCard = useCallback(() => {
    if (isOnlineMatchRef.current) {
      if (
        isActivelyControlledByMeRef.current &&
        viewTurnPhaseRef.current === 'AWAIT_ROLL' &&
        submitOnlineDecision()
      ) {
        sendOnlineGameAction({ kind: 'USE_JAIL_CARD' });
      }
      return;
    }
    if (screenStateRef.current !== 'playing' || turnPhaseRef.current !== 'AWAIT_ROLL') {
      return;
    }
    runOfflineAction({ kind: 'USE_JAIL_CARD' });
  }, [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]);

  const handleBuyProperty = useCallback(
    (requestedInitialLevel: number = 0) => {
      if (isOnlineMatchRef.current) {
        if (
          isActivelyControlledByMeRef.current &&
          viewTurnPhaseRef.current === 'BUY_DECISION' &&
          submitOnlineDecision()
        ) {
          sendOnlineGameAction({ kind: 'BUY_PROPERTY', initialLevel: requestedInitialLevel });
        }
        return;
      }
      runOfflineAction(
        { kind: 'BUY_PROPERTY', initialLevel: requestedInitialLevel },
        { botFallback: true }
      );
    },
    [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]
  );

  const handleSkipBuy = useCallback(() => {
    if (isOnlineMatchRef.current) {
      if (
        isActivelyControlledByMeRef.current &&
        viewTurnPhaseRef.current === 'BUY_DECISION' &&
        submitOnlineDecision()
      ) {
        sendOnlineGameAction({ kind: 'SKIP_BUY' });
      }
      return;
    }
    runOfflineAction({ kind: 'SKIP_BUY' });
  }, [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]);

  const handleOnTileUpgrade = useCallback(
    (targetLevel: number) => {
      if (isOnlineMatchRef.current) {
        if (
          isActivelyControlledByMeRef.current &&
          viewTurnPhaseRef.current === 'UPGRADE_DECISION' &&
          submitOnlineDecision()
        ) {
          sendOnlineGameAction({ kind: 'UPGRADE_PROPERTY', targetLevel });
        }
        return;
      }
      runOfflineAction({ kind: 'UPGRADE_PROPERTY', targetLevel }, { botFallback: true });
    },
    [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]
  );

  const handleSkipOnTileUpgrade = useCallback(() => {
    if (isOnlineMatchRef.current) {
      if (
        isActivelyControlledByMeRef.current &&
        viewTurnPhaseRef.current === 'UPGRADE_DECISION' &&
        submitOnlineDecision()
      ) {
        sendOnlineGameAction({ kind: 'SKIP_UPGRADE' });
      }
      return;
    }
    runOfflineAction({ kind: 'SKIP_UPGRADE' });
  }, [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]);

  const handleConfirmBuyout = useCallback(() => {
    if (isOnlineMatchRef.current) {
      if (
        isActivelyControlledByMeRef.current &&
        viewTurnPhaseRef.current === 'BUYOUT_DECISION' &&
        submitOnlineDecision()
      ) {
        sendOnlineGameAction({ kind: 'CONFIRM_BUYOUT' });
      }
      return;
    }
    runOfflineAction({ kind: 'CONFIRM_BUYOUT' }, { botFallback: true });
  }, [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]);

  const handleSkipBuyout = useCallback(() => {
    if (isOnlineMatchRef.current) {
      if (
        isActivelyControlledByMeRef.current &&
        viewTurnPhaseRef.current === 'BUYOUT_DECISION' &&
        submitOnlineDecision()
      ) {
        sendOnlineGameAction({ kind: 'SKIP_BUYOUT' });
      }
      return;
    }
    runOfflineAction({ kind: 'SKIP_BUYOUT' });
  }, [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]);

  const handleConfirmChampionship = useCallback(
    (targetTile: number) => {
      if (isOnlineMatchRef.current) {
        if (
          isActivelyControlledByMeRef.current &&
          viewTurnPhaseRef.current === 'CHAMPIONSHIP_SELECTION' &&
          submitOnlineDecision()
        ) {
          sendOnlineGameAction({ kind: 'CONFIRM_CHAMPIONSHIP', targetTile });
        }
        return;
      }
      runOfflineAction({ kind: 'CONFIRM_CHAMPIONSHIP', targetTile }, { botFallback: true });
    },
    [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]
  );

  const handleSkipChampionship = useCallback(() => {
    if (isOnlineMatchRef.current) {
      if (
        isActivelyControlledByMeRef.current &&
        viewTurnPhaseRef.current === 'CHAMPIONSHIP_SELECTION' &&
        submitOnlineDecision()
      ) {
        sendOnlineGameAction({ kind: 'SKIP_CHAMPIONSHIP' });
      }
      return;
    }
    runOfflineAction({ kind: 'SKIP_CHAMPIONSHIP' });
  }, [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]);

  const handleSkipWorldTour = useCallback(() => {
    if (isOnlineMatchRef.current) {
      if (
        isActivelyControlledByMeRef.current &&
        viewTurnPhaseRef.current === 'WORLD_TOUR' &&
        submitOnlineDecision()
      ) {
        sendOnlineGameAction({ kind: 'SKIP_WORLD_TOUR' });
      }
      return;
    }
    runOfflineAction({ kind: 'SKIP_WORLD_TOUR' });
  }, [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]);

  const handleApplyTacticalCard = useCallback(
    (targetTile: number) => {
      if (isOnlineMatchRef.current) {
        if (
          isActivelyControlledByMeRef.current &&
          viewTurnPhaseRef.current === 'CARD_TARGET_SELECTION' &&
          submitOnlineDecision()
        ) {
          sendOnlineGameAction({ kind: 'APPLY_TACTICAL_CARD', targetTile });
        }
        return;
      }
      runOfflineAction({ kind: 'APPLY_TACTICAL_CARD', targetTile });
    },
    [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]
  );

  const handleSkipTacticalCard = useCallback(() => {
    if (isOnlineMatchRef.current) {
      if (
        isActivelyControlledByMeRef.current &&
        viewTurnPhaseRef.current === 'CARD_TARGET_SELECTION' &&
        submitOnlineDecision()
      ) {
        sendOnlineGameAction({ kind: 'SKIP_TACTICAL_CARD' });
      }
      return;
    }
    runOfflineAction({ kind: 'SKIP_TACTICAL_CARD' });
  }, [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]);

  const handleExecuteDebtSaleAndPay = useCallback(
    (tileIndicesToSell: number[]) => {
      if (isOnlineMatchRef.current) {
        if (
          isActivelyControlledByMeRef.current &&
          viewTurnPhaseRef.current === 'DEBT_RESOLUTION' &&
          submitOnlineDecision()
        ) {
          sendOnlineGameAction({ kind: 'SELL_AND_PAY_DEBT', tileIndicesToSell });
        }
        return;
      }
      runOfflineAction({ kind: 'SELL_AND_PAY_DEBT', tileIndicesToSell });
    },
    [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]
  );

  const handleDeclareBankruptcy = useCallback(() => {
    if (isOnlineMatchRef.current) {
      const activeDebt = viewPendingDebtRef.current;
      const player =
        (activeDebt?.debtorId !== undefined
          ? viewPlayersRef.current.find((p) => p.id === activeDebt.debtorId)
          : undefined) ?? viewPlayersRef.current[viewActiveIdxRef.current];
      if (
        !player ||
        !canPlayerDeclareBankruptcy(
          player,
          activeDebt,
          viewPropertiesRef.current,
          viewBoardModifiersRef.current,
          viewPlayersRef.current,
          viewMatchModeRef.current
        )
      ) {
        return;
      }
      if (
        isActivelyControlledByMeRef.current &&
        viewTurnPhaseRef.current === 'DEBT_RESOLUTION' &&
        submitOnlineDecision()
      ) {
        sendOnlineGameAction({ kind: 'DECLARE_BANKRUPTCY' });
      }
      return;
    }
    runOfflineAction({ kind: 'DECLARE_BANKRUPTCY' });
  }, [runOfflineAction, sendOnlineGameAction, submitOnlineDecision]);

  return {
    completeTurnAfterAction,
    executePlayerBankruptcyOffline,
    handlePayJailFine,
    handleUseJailCard,
    handleBuyProperty,
    handleSkipBuy,
    handleOnTileUpgrade,
    handleSkipOnTileUpgrade,
    handleConfirmBuyout,
    handleSkipBuyout,
    handleConfirmChampionship,
    handleSkipChampionship,
    handleSkipWorldTour,
    handleApplyTacticalCard,
    handleSkipTacticalCard,
    handleExecuteDebtSaleAndPay,
    handleDeclareBankruptcy,
  };
}
