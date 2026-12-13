import type {
  DiceSkinId,
  MatchCoinRewardSummary,
  PlayerCosmeticLoadout,
} from './cosmetics';
import {
  BotQuipEventKind,
  GameLogEntry,
  LuckCard,
  MatchBoardModifiers,
  MatchMode,
  MatchWinnerResult,
  PendingDebt,
  PlayerSetupConfig,
  PlayerState,
  PropertyState,
  TacticalCardActionKind,
  TacticalDiceChoice,
  TeamId,
  TurnPhase,
} from './types';

export type TokenArchetype = PlayerSetupConfig['tokenType'];
export type OnlineRoomStatus = 'lobby' | 'playing' | 'gameover';
export type ParticipantRole = 'player' | 'spectator';
export type ChatChannel = 'ALL' | 'TEAM';
export type BotDifficulty = 'easy' | 'normal' | 'hard';
export type BoardTauntKind = 'slipper' | 'tomato' | 'confetti' | 'cash_stack';
export type TilePingIntent = 'TARGET' | 'DANGER' | 'TROPHY';

export interface PlayerMatchStats {
  jailVisits: number;
  maxSingleRentCollected: number;
  totalRentCollected: number;
  totalRentPaid: number;
  sabotageCount: number;
  worldTourFlights: number;
}

export interface PostMatchAward {
  id:
    | 'CHUA_DAO_HOANG'
    | 'TRUM_THU_HO'
    | 'THANH_PHA_HOAI'
    | 'NHA_TAI_TRO_VANG'
    | 'PHUOT_THU';
  icon: string;
  title: string;
  subtitle: string;
  playerId: number;
  playerName: string;
  playerColor: string;
  valueLabel: string;
}

export interface SeriesStandingEntry {
  participantId: string;
  playerName: string;
  tokenType: TokenArchetype | null;
  wins: number;
  matchesPlayed: number;
  seriesPoints: number;
}

export interface PendingSeatSwapRequest {
  requestId: string;
  fromParticipantId: string;
  fromSeatIndex: number;
  fromPlayerName: string;
  toParticipantId: string;
  toSeatIndex: number;
  expiresAt: number;
}

export interface PendingBotTakeoverRequest {
  requestId: string;
  requesterParticipantId: string;
  requesterName: string;
  targetPlayerId: number;
  targetBotName: string;
  expiresAt: number;
}

export interface RoomParticipantSummary {
  participantId: string;
  playerName: string;
  role: ParticipantRole;
  seatIndex: number | null;
  playerId: number | null;
  tokenType: TokenArchetype | null;
  connected: boolean;
  isHost: boolean;
  ready: boolean;
  micEnabled: boolean;
  accountUsername?: string | null;
  cosmetics?: PlayerCosmeticLoadout;
}

export interface RoomChatMessage {
  id: number;
  participantId: string;
  playerId: number | null;
  senderName: string;
  senderColor: string;
  role: ParticipantRole;
  channel: ChatChannel;
  teamId?: TeamId;
  text: string;
  createdAt: number;
}

export type RtcSignalPayload =
  | { kind: 'offer' | 'answer'; sdp: string }
  | { kind: 'ice'; candidate: RTCIceCandidateInit };

export interface LobbySeatInfo {
  seatIndex: number;
  occupiedByHuman: boolean;
  participantId?: string | null;
  playerName: string;
  tokenType: TokenArchetype;
  color: string;
  colorName: string;
  connected: boolean;
  isHost: boolean;
  ready?: boolean;
  teamId?: TeamId;
  accountUsername?: string | null;
  cosmetics?: PlayerCosmeticLoadout;
}

export interface OnlineActiveTokenMovement {
  playerId: number;
  fromTile: number;
  path: number[];
  totalDurationMs: number;
  remainingMs: number;
}

export interface OnlineMatchSnapshot {
  players: PlayerState[];
  properties: Record<number, PropertyState>;
  activePlayerIndex: number;
  turnPhase: TurnPhase;
  turnCount: number;
  /** Monotonic server revision incremented whenever decision state transitions (same-turn doubles/reroll/jail-pay safe). */
  decisionRevision?: number;
  lastDice: [number, number] | null;
  lastDiceSum: number;
  lastRentPaid: number;
  boardModifiers: MatchBoardModifiers;
  isFreeChampionship: boolean;
  pendingTacticalCard?: TacticalCardActionKind | null;
  turnTimeLeft: number;
  /** Remaining match countdown seconds (20:00 = 1200s) */
  matchTimeLeft: number;
  matchMode?: MatchMode;
  tacticalDiceEnabled?: boolean;
  festivalEnabled?: boolean;
  drawnCard: LuckCard | null;
  pendingDebt: PendingDebt | null;
  pendingDebtQueue?: PendingDebt[];
  debtReturnToPlayerIndex?: number | null;
  matchWinnerResult: MatchWinnerResult | null;
  postMatchAwards?: PostMatchAward[];
  matchCoinRewards?: Record<string, MatchCoinRewardSummary>;
  logs: GameLogEntry[];
  landingCueText: string | null;
  activeMovement?: OnlineActiveTokenMovement | null;
}

export interface OnlineRoomSnapshot {
  roomCode: string;
  status: OnlineRoomStatus;
  maxPlayers: 2 | 3 | 4;
  startingCash: number;
  fillBots: boolean;
  botDifficulty: BotDifficulty;
  matchMode?: MatchMode;
  tacticalDiceEnabled?: boolean;
  festivalEnabled?: boolean;
  seats: LobbySeatInfo[];
  participants: RoomParticipantSummary[];
  spectators: RoomParticipantSummary[];
  pendingSeatSwap: PendingSeatSwapRequest | null;
  pendingTakeoverRequest: PendingBotTakeoverRequest | null;
  chatHistory?: RoomChatMessage[];
  seriesStandings: SeriesStandingEntry[];
  hostSeatIndex: number;
  match: OnlineMatchSnapshot | null;
}

export type OnlineGameAction =
  | { kind: 'ROLL_DICE'; diceChoice?: TacticalDiceChoice }
  | { kind: 'REROLL_DICE' }
  | { kind: 'CONFIRM_ROLL_MOVE' }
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
  | { kind: 'SELECT_WORLD_TOUR'; targetTile: number }
  | { kind: 'SKIP_WORLD_TOUR' }
  | { kind: 'CONFIRM_CARD' }
  | { kind: 'APPLY_TACTICAL_CARD'; targetTile: number }
  | { kind: 'SKIP_TACTICAL_CARD' }
  | { kind: 'SELL_AND_PAY_DEBT'; tileIndicesToSell: number[] }
  | { kind: 'DECLARE_BANKRUPTCY' };

export type ClientToServerMessage =
  | {
      type: 'CREATE_ROOM';
      playerName: string;
      tokenType: TokenArchetype;
      maxPlayers: 2 | 3 | 4;
      startingCash: number;
      fillBots: boolean;
      botDifficulty?: BotDifficulty;
      matchMode?: MatchMode;
      tacticalDiceEnabled?: boolean;
      festivalEnabled?: boolean;
      authToken?: string;
    }
  | {
      type: 'JOIN_ROOM';
      roomCode: string;
      playerName: string;
      tokenType?: TokenArchetype;
      authToken?: string;
    }
  | {
      type: 'RECONNECT_ROOM';
      roomCode: string;
      sessionToken: string;
      authToken?: string;
    }
  | { type: 'LEAVE_ROOM' }
  | {
      type: 'UPDATE_LOBBY_SETTINGS';
      maxPlayers?: 2 | 3 | 4;
      startingCash?: number;
      fillBots?: boolean;
      botDifficulty?: BotDifficulty;
      matchMode?: MatchMode;
      tacticalDiceEnabled?: boolean;
      festivalEnabled?: boolean;
    }
  | {
      type: 'UPDATE_MY_PROFILE';
      playerName?: string;
      tokenType?: TokenArchetype;
    }
  | { type: 'MOVE_TO_SEAT'; targetSeatIndex: number }
  | { type: 'REQUEST_SEAT_SWAP'; targetSeatIndex: number }
  | { type: 'RESPOND_SEAT_SWAP'; requestId: string; accept: boolean }
  | { type: 'HOST_SWAP_SEATS'; seatA: number; seatB: number }
  | { type: 'MOVE_TO_SPECTATOR' }
  | { type: 'SET_READY'; ready: boolean }
  | { type: 'TRANSFER_HOST'; targetParticipantId: string }
  | { type: 'KICK_PARTICIPANT'; targetParticipantId: string }
  | { type: 'REQUEST_BOT_TAKEOVER'; targetPlayerId: number }
  | { type: 'RESPOND_BOT_TAKEOVER'; requestId: string; accept: boolean }
  | { type: 'START_MATCH' }
  | { type: 'RETURN_TO_LOBBY' }
  | { type: 'RECLAIM_CONTROL' }
  | {
      type: 'GAME_ACTION';
      action: OnlineGameAction;
      expectedTurnCount?: number;
      expectedPhase?: TurnPhase;
      expectedDecisionRevision?: number;
      actionId?: string;
    }
  | { type: 'SEND_EMOTE'; emoteText: string }
  | {
      type: 'SEND_CHAT_MESSAGE';
      channel: ChatChannel;
      text: string;
    }
  | {
      type: 'RTC_SIGNAL';
      targetParticipantId: string;
      signal: RtcSignalPayload;
    }
  | {
      type: 'UPDATE_VOICE_STATE';
      micEnabled: boolean;
    }
  | {
      type: 'SEND_BOARD_TAUNT';
      targetPlayerId: number;
      tauntKind: BoardTauntKind;
    }
  | {
      type: 'SEND_TILE_PING';
      tileIndex: number;
      intent: TilePingIntent;
    }
  | { type: 'RESET_SERIES_SCORE' }
  | { type: 'SYNC_ACCOUNT_SESSION'; authToken?: string | null }
  | { type: 'PING' };

export type OnlineSoundEffect =
  | 'cashGain'
  | 'cashPay'
  | 'buyProperty'
  | 'buildHouse'
  | 'auctionGavel'
  | 'cardDraw'
  | 'jailAlert'
  | 'victory';

export type OnlineVisualEvent =
  | {
      eventSeq: number;
      kind: 'DICE_ROLLED';
      playerId: number;
      die1: number;
      die2: number;
      diceSkin?: DiceSkinId;
    }
  | {
      eventSeq: number;
      kind: 'TOKEN_MOVED';
      playerId: number;
      path: number[];
      speedMultiplier: number;
    }
  | {
      eventSeq: number;
      kind: 'SOUND';
      effect: OnlineSoundEffect;
      level?: number;
    }
  | {
      eventSeq: number;
      kind: 'PLAYER_EMOTE';
      playerId: number;
      playerName: string;
      emoteText: string;
    }
  | {
      eventSeq: number;
      kind: 'BOT_QUIP';
      botId: number;
      botName: string;
      eventKind: BotQuipEventKind;
      status: 'loading' | 'ready';
      text: string;
    }
  | {
      eventSeq: number;
      kind: 'CHAT_MESSAGE';
      message: RoomChatMessage;
    }
  | {
      eventSeq: number;
      kind: 'BOARD_TAUNT';
      fromPlayerId: number;
      fromPlayerName: string;
      targetPlayerId: number;
      tauntKind: BoardTauntKind;
    }
  | {
      eventSeq: number;
      kind: 'TILE_PING';
      participantId: string;
      playerId: number | null;
      senderName: string;
      senderColor: string;
      tileIndex: number;
      intent: TilePingIntent;
    };

export type ServerToClientMessage =
  | {
      type: 'ROOM_JOINED';
      roomCode: string;
      sessionToken: string;
      yourParticipantId: string;
      yourSeatIndex: number | null;
      yourPlayerId: number | null;
      snapshot: OnlineRoomSnapshot;
    }
  | {
      type: 'ROOM_SNAPSHOT';
      yourParticipantId: string;
      yourSeatIndex: number | null;
      yourPlayerId: number | null;
      snapshot: OnlineRoomSnapshot;
    }
  | {
      type: 'GAME_EVENT';
      event: OnlineVisualEvent;
    }
  | {
      type: 'RTC_SIGNAL';
      fromParticipantId: string;
      signal: RtcSignalPayload;
    }
  | {
      type: 'VOICE_STATE_CHANGED';
      participantId: string;
      micEnabled: boolean;
    }
  | { type: 'LEFT_ROOM' }
  | {
      type: 'ERROR';
      code: string;
      message: string;
    }
  | { type: 'PONG' };
