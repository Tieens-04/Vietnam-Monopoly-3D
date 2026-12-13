import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BoardTauntKind,
  BotDifficulty,
  ChatChannel,
  ClientToServerMessage,
  OnlineGameAction,
  OnlineRoomSnapshot,
  OnlineVisualEvent,
  RoomChatMessage,
  RoomParticipantSummary,
  RtcSignalPayload,
  ServerToClientMessage,
  TilePingIntent,
  TokenArchetype,
} from '../game/onlineTypes';
import { TOTAL_TILES } from '../game/rules';
import type { MatchMode } from '../game/types';
import { resolveInviteUrl, resolveWsUrl } from './serverOrigin';

const SESSION_STORAGE_KEY = 'bt_online_session_v1';
const PLAYER_NAME_STORAGE_KEY = 'bt_player_name_v1';

export const BOARD_TAUNT_COOLDOWN_MS = 4000;
export const TILE_PING_COOLDOWN_MS = 2500;

export type OnlineConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

interface StoredSession {
  roomCode: string;
  sessionToken: string;
}

function readStoredSession(): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      parsed.roomCode.length >= 4 &&
      typeof parsed.sessionToken === 'string' &&
      parsed.sessionToken.length >= 8
    ) {
      return { roomCode: parsed.roomCode.toUpperCase(), sessionToken: parsed.sessionToken };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeStoredSession(session: StoredSession | null): void {
  try {
    if (session) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function readInitialInviteCode(): string | null {
  if (typeof window === 'undefined') return null;
  const code = new URLSearchParams(window.location.search).get('room');
  if (!code) return null;
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return clean.length >= 4 ? clean : null;
}

function syncRoomQueryParam(roomCode: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (roomCode) {
      url.searchParams.set('room', roomCode);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore history errors
  }
}

export interface UseOnlineMultiplayerOptions {
  skipInitialAutoReconnect?: boolean;
  authToken?: string | null;
  onRtcSignal?: (fromParticipantId: string, signal: RtcSignalPayload) => void;
  onChatMessage?: (message: RoomChatMessage) => void;
}

export function useOnlineMultiplayer(
  onVisualEvent?: (event: OnlineVisualEvent) => void,
  options?: UseOnlineMultiplayerOptions
) {
  const skipInitialAutoReconnect = Boolean(options?.skipInitialAutoReconnect);
  const [initialInviteCode] = useState<string | null>(() => readInitialInviteCode());
  const [savedPlayerName, setSavedPlayerName] = useState<string>(() => {
    try {
      return window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [connectionStatus, setConnectionStatus] = useState<OnlineConnectionStatus>('idle');
  const [isSynced, setIsSynced] = useState<boolean>(false);
  const [roomSnapshot, setRoomSnapshot] = useState<OnlineRoomSnapshot | null>(null);
  const [yourParticipantId, setYourParticipantId] = useState<string | null>(null);
  const [yourSeatIndex, setYourSeatIndex] = useState<number | null>(null);
  const [yourPlayerId, setYourPlayerId] = useState<number | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(
    () => readStoredSession()?.sessionToken ?? null
  );
  const [chatMessages, setChatMessages] = useState<RoomChatMessage[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorSeq, setErrorSeq] = useState<number>(0);
  const [snapshotSeq, setSnapshotSeq] = useState<number>(0);
  const [tauntCooldownUntil, setTauntCooldownUntil] = useState<number>(0);
  const [pingCooldownUntil, setPingCooldownUntil] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingQueueRef = useRef<ClientToServerMessage[]>([]);
  const roomSnapshotRef = useRef<OnlineRoomSnapshot | null>(null);
  const isSyncedRef = useRef<boolean>(false);
  const yourSeatIndexRef = useRef<number | null>(null);
  const yourPlayerIdRef = useRef<number | null>(null);
  const tauntCooldownUntilRef = useRef<number>(0);
  const pingCooldownUntilRef = useRef<number>(0);
  const actionSeqRef = useRef<number>(0);
  const sessionRef = useRef<StoredSession | null>(readStoredSession());
  const intentionalCloseRef = useRef<boolean>(false);
  const reconnectTimerRef = useRef<number>(0);
  const reconnectAttemptsRef = useRef<number>(0);
  const lastEventSeqRef = useRef<number>(0);
  const seenChatIdsRef = useRef<Set<number>>(new Set());
  const onVisualEventRef = useRef(onVisualEvent);
  onVisualEventRef.current = onVisualEvent;
  const onRtcSignalRef = useRef(options?.onRtcSignal);
  onRtcSignalRef.current = options?.onRtcSignal;
  const onChatMessageRef = useRef(options?.onChatMessage);
  onChatMessageRef.current = options?.onChatMessage;
  const authTokenRef = useRef<string | null>(options?.authToken ?? null);
  authTokenRef.current = options?.authToken ?? null;

  const applySyncedRoomSnapshot = useCallback(
    (msg: Extract<ServerToClientMessage, { type: 'ROOM_JOINED' | 'ROOM_SNAPSHOT' }>) => {
      const incomingHistory = msg.snapshot.chatHistory;
      if (Array.isArray(incomingHistory)) {
        const history = [...incomingHistory];
        seenChatIdsRef.current = new Set(history.map((m) => m.id));
        setChatMessages(history);
      } else if (msg.type === 'ROOM_JOINED') {
        seenChatIdsRef.current = new Set();
        setChatMessages([]);
      }
      roomSnapshotRef.current = msg.snapshot;
      isSyncedRef.current = true;
      yourSeatIndexRef.current = msg.yourSeatIndex;
      yourPlayerIdRef.current = msg.yourPlayerId;
      setIsSynced(true);
      setConnectionStatus('connected');
      setYourParticipantId(msg.yourParticipantId ?? null);
      setYourSeatIndex(msg.yourSeatIndex);
      setYourPlayerId(msg.yourPlayerId);
      setRoomSnapshot(msg.snapshot);
      setSnapshotSeq((prev) => prev + 1);
    },
    []
  );

  const clearActiveRoomState = useCallback((clearStoredSession: boolean) => {
    sessionRef.current = null;
    roomSnapshotRef.current = null;
    isSyncedRef.current = false;
    yourSeatIndexRef.current = null;
    yourPlayerIdRef.current = null;
    tauntCooldownUntilRef.current = 0;
    pingCooldownUntilRef.current = 0;
    lastEventSeqRef.current = 0;
    seenChatIdsRef.current = new Set();
    setIsSynced(false);
    if (clearStoredSession) {
      writeStoredSession(null);
    }
    syncRoomQueryParam(null);
    setRoomSnapshot(null);
    setYourParticipantId(null);
    setYourSeatIndex(null);
    setYourPlayerId(null);
    setSessionToken(null);
    setChatMessages([]);
    setTauntCooldownUntil(0);
    setPingCooldownUntil(0);
  }, []);

  const rememberPlayerName = useCallback((name: string) => {
    const trimmed = name.trim().slice(0, 22);
    setSavedPlayerName(trimmed);
    try {
      if (trimmed) {
        window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, trimmed);
      }
    } catch {
      // ignore
    }
  }, []);

  const openSocket = useCallback((isReconnect = false) => {
    if (typeof window === 'undefined') return;
    const current = wsRef.current;
    if (current && (current.readyState === WebSocket.OPEN || current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    intentionalCloseRef.current = false;
    setConnectionStatus(isReconnect ? 'reconnecting' : 'connecting');

    const wsUrl = resolveWsUrl('/ws');
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      reconnectAttemptsRef.current = 0;

      // Filter queue to room bootstrap messages only — never replay stale in-match actions across reconnects.
      const bootstrapQueued = pendingQueueRef.current.filter(
        (m) => m.type === 'CREATE_ROOM' || m.type === 'JOIN_ROOM' || m.type === 'RECONNECT_ROOM'
      );
      pendingQueueRef.current = [];

      const hasRoomInitQueued = bootstrapQueued.length > 0;
      if (!hasRoomInitQueued && sessionRef.current) {
        // Stay in 'reconnecting' & unsynced until the server responds with a fresh ROOM_JOINED / ROOM_SNAPSHOT.
        isSyncedRef.current = false;
        setIsSynced(false);
        setConnectionStatus('reconnecting');
        ws.send(
          JSON.stringify({
            type: 'RECONNECT_ROOM',
            roomCode: sessionRef.current.roomCode,
            sessionToken: sessionRef.current.sessionToken,
            ...(authTokenRef.current ? { authToken: authTokenRef.current } : {}),
          } satisfies ClientToServerMessage)
        );
      } else {
        setConnectionStatus('connected');
      }

      for (const msg of bootstrapQueued) {
        ws.send(JSON.stringify(msg));
      }
    };

    ws.onmessage = (evt) => {
      if (wsRef.current !== ws) return;
      let msg: ServerToClientMessage;
      try {
        msg = JSON.parse(String(evt.data)) as ServerToClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'PONG') return;

      if (msg.type === 'ROOM_JOINED') {
        const stored: StoredSession = {
          roomCode: msg.roomCode,
          sessionToken: msg.sessionToken,
        };
        sessionRef.current = stored;
        setSessionToken(msg.sessionToken);
        writeStoredSession(stored);
        syncRoomQueryParam(msg.roomCode);
        lastEventSeqRef.current = 0;
        tauntCooldownUntilRef.current = 0;
        pingCooldownUntilRef.current = 0;
        setTauntCooldownUntil(0);
        setPingCooldownUntil(0);
        applySyncedRoomSnapshot(msg);
        setErrorMessage(null);
        return;
      }

      if (msg.type === 'ROOM_SNAPSHOT') {
        applySyncedRoomSnapshot(msg);
        return;
      }

      if (msg.type === 'GAME_EVENT') {
        if (msg.event.eventSeq > lastEventSeqRef.current) {
          lastEventSeqRef.current = msg.event.eventSeq;
          if (msg.event.kind === 'CHAT_MESSAGE') {
            const chatMsg = msg.event.message;
            if (!seenChatIdsRef.current.has(chatMsg.id)) {
              seenChatIdsRef.current.add(chatMsg.id);
              setChatMessages((prev) =>
                prev.some((existing) => existing.id === chatMsg.id) ? prev : [...prev, chatMsg]
              );
              onChatMessageRef.current?.(chatMsg);
            }
          }
          onVisualEventRef.current?.(msg.event);
        }
        return;
      }

      if (msg.type === 'RTC_SIGNAL') {
        onRtcSignalRef.current?.(msg.fromParticipantId, msg.signal);
        return;
      }

      if (msg.type === 'VOICE_STATE_CHANGED') {
        const prevSnap = roomSnapshotRef.current;
        if (!prevSnap) return;
        const patchList = (list: RoomParticipantSummary[]): RoomParticipantSummary[] =>
          list.map((p) =>
            p.participantId === msg.participantId ? { ...p, micEnabled: msg.micEnabled } : p
          );
        const nextSnap: OnlineRoomSnapshot = {
          ...prevSnap,
          participants: patchList(prevSnap.participants),
          spectators: patchList(prevSnap.spectators),
        };
        roomSnapshotRef.current = nextSnap;
        setRoomSnapshot(nextSnap);
        return;
      }

      if (msg.type === 'LEFT_ROOM') {
        clearActiveRoomState(true);
        setErrorMessage(null);
        return;
      }

      if (msg.type === 'ERROR') {
        if (
          msg.code === 'ROOM_NOT_FOUND' ||
          msg.code === 'ROOM_EXPIRED' ||
          msg.code === 'SESSION_EXPIRED' ||
          msg.code === 'NOT_IN_ROOM' ||
          msg.code === 'SESSION_REPLACED' ||
          msg.code === 'KICKED_BY_HOST'
        ) {
          clearActiveRoomState(msg.code !== 'SESSION_REPLACED');
          if (wsRef.current?.readyState === WebSocket.OPEN) {
            setConnectionStatus('connected');
          }
        }
        setErrorMessage(msg.message);
        setErrorSeq((prev) => prev + 1);
      }
    };

    ws.onclose = () => {
      if (wsRef.current !== ws) {
        return;
      }
      wsRef.current = null;
      isSyncedRef.current = false;
      setIsSynced(false);
      // Drop any non-bootstrap messages that shouldn't survive a socket close.
      pendingQueueRef.current = pendingQueueRef.current.filter(
        (m) => m.type === 'CREATE_ROOM' || m.type === 'JOIN_ROOM' || m.type === 'RECONNECT_ROOM'
      );
      if (intentionalCloseRef.current) {
        setConnectionStatus('idle');
        return;
      }

      if (sessionRef.current) {
        const attempt = reconnectAttemptsRef.current++;
        const delayMs = Math.min(6000, 1000 * Math.pow(1.6, attempt));
        setConnectionStatus('reconnecting');
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = window.setTimeout(() => {
          openSocket(true);
        }, delayMs);
      } else {
        setConnectionStatus('idle');
      }
    };

    ws.onerror = () => {
      // Handled by onclose
    };
  }, [applySyncedRoomSnapshot, clearActiveRoomState]);

  const sendMessage = useCallback(
    (msg: ClientToServerMessage): boolean => {
      const isBootstrapMessage =
        msg.type === 'CREATE_ROOM' || msg.type === 'JOIN_ROOM' || msg.type === 'RECONNECT_ROOM';
      const ws = wsRef.current;

      if (isBootstrapMessage) {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(msg));
          return true;
        }
        pendingQueueRef.current.push(msg);
        openSocket(Boolean(sessionRef.current));
        return true;
      }

      // Live in-room / in-match actions require an OPEN socket synced with the latest server snapshot.
      if (ws && ws.readyState === WebSocket.OPEN && isSyncedRef.current) {
        ws.send(JSON.stringify(msg));
        return true;
      }

      const shouldSuppressOfflineToast =
        msg.type === 'SEND_EMOTE' ||
        msg.type === 'SEND_BOARD_TAUNT' ||
        msg.type === 'SEND_TILE_PING' ||
        msg.type === 'RTC_SIGNAL' ||
        msg.type === 'UPDATE_VOICE_STATE' ||
        msg.type === 'SYNC_ACCOUNT_SESSION';

      if (!shouldSuppressOfflineToast) {
        if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
          openSocket(Boolean(sessionRef.current));
        }
        setErrorMessage('Đang đồng bộ lại kết nối máy chủ, vui lòng thử lại sau giây lát.');
        setErrorSeq((prev) => prev + 1);
      }
      return false;
    },
    [openSocket]
  );

  // Auto-reconnect on mount if there is a stored session matching the URL (and not in explicit offline autostart/demo mode)
  useEffect(() => {
    const stored = sessionRef.current;
    if (stored && skipInitialAutoReconnect && !initialInviteCode) {
      sessionRef.current = null;
    } else if (stored && initialInviteCode && initialInviteCode !== stored.roomCode) {
      sessionRef.current = null;
    } else if (stored && (!initialInviteCode || initialInviteCode === stored.roomCode)) {
      openSocket(true);
    }

    const pingInterval = window.setInterval(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'PING' } satisfies ClientToServerMessage));
      }
    }, 20_000);

    return () => {
      intentionalCloseRef.current = true;
      window.clearTimeout(reconnectTimerRef.current);
      window.clearInterval(pingInterval);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [initialInviteCode, openSocket, skipInitialAutoReconnect]);

  const ensureConnected = useCallback(() => {
    openSocket(false);
  }, [openSocket]);

  const createRoom = useCallback(
    (opts: {
      playerName: string;
      tokenType: TokenArchetype;
      maxPlayers: 2 | 3 | 4;
      startingCash: number;
      fillBots: boolean;
      botDifficulty?: BotDifficulty;
      matchMode?: MatchMode;
      tacticalDiceEnabled?: boolean;
      festivalEnabled?: boolean;
    }) => {
      rememberPlayerName(opts.playerName);
      setErrorMessage(null);
      sendMessage({
        type: 'CREATE_ROOM',
        playerName: opts.playerName,
        tokenType: opts.tokenType,
        maxPlayers: opts.maxPlayers,
        startingCash: opts.startingCash,
        fillBots: opts.fillBots,
        botDifficulty: opts.botDifficulty,
        matchMode: opts.matchMode,
        tacticalDiceEnabled: opts.tacticalDiceEnabled,
        festivalEnabled: opts.festivalEnabled,
        ...(authTokenRef.current ? { authToken: authTokenRef.current } : {}),
      });
    },
    [rememberPlayerName, sendMessage]
  );

  const joinRoom = useCallback(
    (opts: { roomCode: string; playerName: string; tokenType?: TokenArchetype }) => {
      rememberPlayerName(opts.playerName);
      setErrorMessage(null);
      sendMessage({
        type: 'JOIN_ROOM',
        roomCode: opts.roomCode.trim().toUpperCase(),
        playerName: opts.playerName,
        tokenType: opts.tokenType,
        ...(authTokenRef.current ? { authToken: authTokenRef.current } : {}),
      });
    },
    [rememberPlayerName, sendMessage]
  );

  const leaveRoom = useCallback(() => {
    const hadSession = Boolean(sessionRef.current);
    const ws = wsRef.current;
    if (hadSession && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'LEAVE_ROOM' } satisfies ClientToServerMessage));
    }
    pendingQueueRef.current = [];
    window.clearTimeout(reconnectTimerRef.current);
    clearActiveRoomState(true);
    setErrorMessage(null);
  }, [clearActiveRoomState]);

  const updateLobbySettings = useCallback(
    (patch: {
      maxPlayers?: 2 | 3 | 4;
      startingCash?: number;
      fillBots?: boolean;
      botDifficulty?: BotDifficulty;
      matchMode?: MatchMode;
      tacticalDiceEnabled?: boolean;
      festivalEnabled?: boolean;
    }) => {
      sendMessage({ type: 'UPDATE_LOBBY_SETTINGS', ...patch });
    },
    [sendMessage]
  );

  const updateMyProfile = useCallback(
    (patch: { playerName?: string; tokenType?: TokenArchetype }) => {
      if (patch.playerName) rememberPlayerName(patch.playerName);
      sendMessage({ type: 'UPDATE_MY_PROFILE', ...patch });
    },
    [rememberPlayerName, sendMessage]
  );

  const moveToSeat = useCallback(
    (targetSeatIndex: number): boolean => {
      return sendMessage({ type: 'MOVE_TO_SEAT', targetSeatIndex });
    },
    [sendMessage]
  );

  const requestSeatSwap = useCallback(
    (targetSeatIndex: number): boolean => {
      return sendMessage({ type: 'REQUEST_SEAT_SWAP', targetSeatIndex });
    },
    [sendMessage]
  );

  const respondSeatSwap = useCallback(
    (requestId: string, accept: boolean): boolean => {
      return sendMessage({ type: 'RESPOND_SEAT_SWAP', requestId, accept });
    },
    [sendMessage]
  );

  const hostSwapSeats = useCallback(
    (seatA: number, seatB: number): boolean => {
      return sendMessage({ type: 'HOST_SWAP_SEATS', seatA, seatB });
    },
    [sendMessage]
  );

  const moveToSpectator = useCallback((): boolean => {
    return sendMessage({ type: 'MOVE_TO_SPECTATOR' });
  }, [sendMessage]);

  const setReady = useCallback(
    (ready: boolean): boolean => {
      return sendMessage({ type: 'SET_READY', ready });
    },
    [sendMessage]
  );

  const transferHost = useCallback(
    (targetParticipantId: string): boolean => {
      return sendMessage({ type: 'TRANSFER_HOST', targetParticipantId });
    },
    [sendMessage]
  );

  const kickParticipant = useCallback(
    (targetParticipantId: string): boolean => {
      return sendMessage({ type: 'KICK_PARTICIPANT', targetParticipantId });
    },
    [sendMessage]
  );

  const requestBotTakeover = useCallback(
    (targetPlayerId: number): boolean => {
      return sendMessage({ type: 'REQUEST_BOT_TAKEOVER', targetPlayerId });
    },
    [sendMessage]
  );

  const respondBotTakeover = useCallback(
    (requestId: string, accept: boolean): boolean => {
      return sendMessage({ type: 'RESPOND_BOT_TAKEOVER', requestId, accept });
    },
    [sendMessage]
  );

  const startMatch = useCallback(() => {
    setErrorMessage(null);
    sendMessage({ type: 'START_MATCH' });
  }, [sendMessage]);

  const returnToLobby = useCallback(() => {
    setErrorMessage(null);
    sendMessage({ type: 'RETURN_TO_LOBBY' });
  }, [sendMessage]);

  const reclaimControl = useCallback(() => {
    setErrorMessage(null);
    sendMessage({ type: 'RECLAIM_CONTROL' });
  }, [sendMessage]);

  const sendGameAction = useCallback(
    (action: OnlineGameAction) => {
      const match = roomSnapshotRef.current?.match;
      const actionId = `act-${++actionSeqRef.current}-${Date.now().toString(36)}`;
      return sendMessage({
        type: 'GAME_ACTION',
        action,
        expectedTurnCount: match?.turnCount,
        expectedPhase: match?.turnPhase,
        expectedDecisionRevision: match?.decisionRevision,
        actionId,
      });
    },
    [sendMessage]
  );

  const sendEmote = useCallback(
    (emoteText: string) => {
      sendMessage({ type: 'SEND_EMOTE', emoteText });
    },
    [sendMessage]
  );

  const sendBoardTaunt = useCallback(
    (targetPlayerId: number, tauntKind: BoardTauntKind): boolean => {
      if (roomSnapshotRef.current && yourSeatIndexRef.current === null) {
        return false;
      }
      if (!Number.isInteger(targetPlayerId) || targetPlayerId < 0) {
        return false;
      }
      if (yourPlayerIdRef.current !== null && targetPlayerId === yourPlayerIdRef.current) {
        return false;
      }
      const now = Date.now();
      if (now < tauntCooldownUntilRef.current) {
        return false;
      }
      const sent = sendMessage({
        type: 'SEND_BOARD_TAUNT',
        targetPlayerId,
        tauntKind,
      });
      if (sent) {
        const until = now + BOARD_TAUNT_COOLDOWN_MS;
        tauntCooldownUntilRef.current = until;
        setTauntCooldownUntil(until);
      }
      return sent;
    },
    [sendMessage]
  );

  const sendTilePing = useCallback(
    (tileIndex: number, intent: TilePingIntent): boolean => {
      if (!Number.isInteger(tileIndex) || tileIndex < 0 || tileIndex >= TOTAL_TILES) {
        return false;
      }
      const now = Date.now();
      if (now < pingCooldownUntilRef.current) {
        return false;
      }
      const sent = sendMessage({
        type: 'SEND_TILE_PING',
        tileIndex,
        intent,
      });
      if (sent) {
        const until = now + TILE_PING_COOLDOWN_MS;
        pingCooldownUntilRef.current = until;
        setPingCooldownUntil(until);
      }
      return sent;
    },
    [sendMessage]
  );

  const resetSeriesScore = useCallback((): boolean => {
    return sendMessage({ type: 'RESET_SERIES_SCORE' });
  }, [sendMessage]);

  const syncAccountSession = useCallback(
    (authToken?: string | null): boolean => {
      return sendMessage(
        authToken !== undefined
          ? { type: 'SYNC_ACCOUNT_SESSION', authToken }
          : { type: 'SYNC_ACCOUNT_SESSION' }
      );
    },
    [sendMessage]
  );

  const refreshSocketForCookieSync = useCallback((): void => {
    if (typeof window === 'undefined') return;
    const current = wsRef.current;
    if (!current) return;
    intentionalCloseRef.current = true;
    wsRef.current = null;
    isSyncedRef.current = false;
    setIsSynced(false);
    try {
      current.close();
    } catch {
      // ignore close errors
    }
    openSocket(Boolean(sessionRef.current));
  }, [openSocket]);

  const sendChatMessage = useCallback(
    (channel: ChatChannel, text: string): boolean => {
      return sendMessage({ type: 'SEND_CHAT_MESSAGE', channel, text });
    },
    [sendMessage]
  );

  const sendRtcSignal = useCallback(
    (targetParticipantId: string, signal: RtcSignalPayload): boolean => {
      return sendMessage({ type: 'RTC_SIGNAL', targetParticipantId, signal });
    },
    [sendMessage]
  );

  const updateVoiceState = useCallback(
    (micEnabled: boolean): boolean => {
      return sendMessage({ type: 'UPDATE_VOICE_STATE', micEnabled });
    },
    [sendMessage]
  );

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  const getInviteUrl = useCallback((): string => {
    if (!roomSnapshot || typeof window === 'undefined') return '';
    return resolveInviteUrl(roomSnapshot.roomCode);
  }, [roomSnapshot]);

  const isSpectator = Boolean(roomSnapshot && yourSeatIndex === null);

  return {
    connectionStatus,
    isSynced,
    isSpectator,
    roomSnapshot,
    yourParticipantId,
    yourSeatIndex,
    yourPlayerId,
    sessionToken,
    chatMessages,
    errorMessage,
    errorSeq,
    snapshotSeq,
    tauntCooldownUntil,
    pingCooldownUntil,
    initialInviteCode,
    savedPlayerName,
    ensureConnected,
    createRoom,
    joinRoom,
    leaveRoom,
    updateLobbySettings,
    updateMyProfile,
    moveToSeat,
    requestSeatSwap,
    respondSeatSwap,
    hostSwapSeats,
    moveToSpectator,
    setReady,
    transferHost,
    kickParticipant,
    requestBotTakeover,
    respondBotTakeover,
    startMatch,
    returnToLobby,
    reclaimControl,
    sendGameAction,
    sendEmote,
    sendBoardTaunt,
    sendTilePing,
    resetSeriesScore,
    syncAccountSession,
    refreshSocketForCookieSync,
    sendChatMessage,
    sendRtcSignal,
    updateVoiceState,
    clearError,
    getInviteUrl,
  };
}
