import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { soundEngine } from '../audio/soundEngine';
import type { ActionDockMenuKind } from '../components/ActionDock';
import type { MonopolyCanvasHandle } from '../components/MonopolyCanvas';
import type { GameScreenState, PendingDebt, TurnPhase } from '../game/types';

export interface UseGlobalBoardHotkeysOptions {
  isAccountShopOpen: boolean;
  showRulebookModal: boolean;
  openActionMenu: ActionDockMenuKind;
  effectiveOpenTauntTargetPlayerId: number | null;
  viewScreenState: GameScreenState;
  selectedTileIndex: number | null;
  showAssetsModal: boolean;
  viewPendingDebt: PendingDebt | null;
  isOnlineMatchRef: MutableRefObject<boolean>;
  onlinePauseOpenRef: MutableRefObject<boolean>;
  screenStateRef: MutableRefObject<GameScreenState>;
  canvasRef: MutableRefObject<MonopolyCanvasHandle | null>;
  isOnlineDecisionPendingAckRef: MutableRefObject<boolean>;
  isActivelyControlledByMeRef: MutableRefObject<boolean>;
  viewTurnPhaseRef: MutableRefObject<TurnPhase>;
  setShowRulebookModal: Dispatch<SetStateAction<boolean>>;
  setOpenActionMenu: Dispatch<SetStateAction<ActionDockMenuKind>>;
  setOpenTauntTargetPlayerId: Dispatch<SetStateAction<number | null>>;
  setOnlinePauseOpen: Dispatch<SetStateAction<boolean>>;
  setSelectedTileIndex: Dispatch<SetStateAction<number | null>>;
  setShowAssetsModal: Dispatch<SetStateAction<boolean>>;
  commitScreenState: (next: GameScreenState) => void;
  setSoundMuted: Dispatch<SetStateAction<boolean>>;
  handleToggleCinematic: () => void;
  handleToggleNightMode: () => void;
  handleRollDice: () => Promise<void> | void;
  handleConfirmRollMove: () => Promise<void> | void;
  handleConfirmCard: () => Promise<void> | void;
}

const INTERACTIVE_OR_CHAT_SELECTOR =
  'button, a, select, input, textarea, [role="tab"], [role="button"], [contenteditable="true"], [data-online-chat-drawer="true"]';

export function useGlobalBoardHotkeys(options: UseGlobalBoardHotkeysOptions): void {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const isInteractiveTarget = (target: EventTarget | null): boolean =>
      target instanceof HTMLElement && Boolean(target.closest(INTERACTIVE_OR_CHAT_SELECTOR));

    const onKeyDown = (e: KeyboardEvent) => {
      const opt = optionsRef.current;

      if (opt.isAccountShopOpen) {
        return;
      }

      if (e.code === 'Escape') {
        if (opt.showRulebookModal) {
          e.preventDefault();
          opt.setShowRulebookModal(false);
          return;
        }
        if (opt.openActionMenu !== 'none') {
          e.preventDefault();
          opt.setOpenActionMenu('none');
          return;
        }
        if (opt.effectiveOpenTauntTargetPlayerId !== null) {
          e.preventDefault();
          opt.setOpenTauntTargetPlayerId(null);
          return;
        }
        if (opt.viewScreenState === 'title') {
          return;
        }
        if (opt.isOnlineMatchRef.current && opt.onlinePauseOpenRef.current) {
          e.preventDefault();
          opt.setOnlinePauseOpen(false);
          return;
        }
        if (opt.selectedTileIndex !== null) {
          e.preventDefault();
          opt.setSelectedTileIndex(null);
          return;
        }
        if (opt.showAssetsModal && !opt.viewPendingDebt) {
          e.preventDefault();
          opt.setShowAssetsModal(false);
          return;
        }
        if (opt.viewScreenState === 'gameover') {
          return;
        }
        e.preventDefault();
        if (opt.isOnlineMatchRef.current) {
          opt.setOnlinePauseOpen((prev) => !prev);
          return;
        }
        if (opt.screenStateRef.current === 'playing') {
          opt.commitScreenState('paused');
        } else if (opt.screenStateRef.current === 'paused') {
          opt.commitScreenState('playing');
        }
        return;
      }

      if (opt.showRulebookModal || opt.viewScreenState === 'title') {
        return;
      }

      if (isInteractiveTarget(e.target) || isInteractiveTarget(document.activeElement)) {
        return;
      }

      if (e.code === 'KeyP') {
        if (opt.viewScreenState === 'gameover') return;
        if (opt.isOnlineMatchRef.current && opt.onlinePauseOpenRef.current) {
          opt.setOnlinePauseOpen(false);
          return;
        }
        if (opt.selectedTileIndex !== null) {
          opt.setSelectedTileIndex(null);
          return;
        }
        if (opt.showAssetsModal && !opt.viewPendingDebt) {
          opt.setShowAssetsModal(false);
          return;
        }
        if (opt.isOnlineMatchRef.current) {
          opt.setOnlinePauseOpen((prev) => !prev);
          return;
        }
        if (opt.screenStateRef.current === 'playing') {
          opt.commitScreenState('paused');
        } else if (opt.screenStateRef.current === 'paused') {
          opt.commitScreenState('playing');
        }
        return;
      }

      if (opt.viewScreenState !== 'playing') return;

      if (e.code === 'KeyR') {
        opt.canvasRef.current?.resetCamera();
      } else if (e.code === 'KeyC') {
        opt.handleToggleCinematic();
      } else if (e.code === 'KeyN') {
        opt.handleToggleNightMode();
      } else if (e.code === 'KeyM') {
        opt.setSoundMuted((prev) => {
          const next = !prev;
          soundEngine.setMuted(next);
          return next;
        });
      } else if (e.code === 'Space' || e.code === 'Enter') {
        if (
          opt.showAssetsModal ||
          opt.openActionMenu !== 'none' ||
          opt.effectiveOpenTauntTargetPlayerId !== null ||
          opt.isOnlineDecisionPendingAckRef.current
        ) {
          return;
        }
        if (opt.isActivelyControlledByMeRef.current) {
          if (e.code === 'Space' && opt.viewTurnPhaseRef.current === 'AWAIT_ROLL') {
            e.preventDefault();
            void opt.handleRollDice();
          } else if (opt.viewTurnPhaseRef.current === 'REROLL_DECISION') {
            e.preventDefault();
            void opt.handleConfirmRollMove();
          } else if (opt.viewTurnPhaseRef.current === 'CARD_REVEAL') {
            e.preventDefault();
            void opt.handleConfirmCard();
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
