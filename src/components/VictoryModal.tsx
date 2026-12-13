import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Coins, Copy, Download, RotateCcw, Trophy } from 'lucide-react';
import { getTitleMeta, type MatchCoinRewardSummary } from '../game/cosmetics';
import { PostMatchAward, SeriesStandingEntry } from '../game/onlineTypes';
import {
  calculateNetWorth,
  formatBusinessTourSpaced,
  rankPlayersForVictory,
} from '../game/rules';
import {
  GraphicsQualityTier,
  MatchMode,
  PlayerState,
  PropertyState,
  TeamId,
  VictoryConditionKind,
} from '../game/types';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';
import { waitForGameFonts } from '../utils/fontLoader';
import {
  copyVictoryCardToClipboard,
  downloadVictoryCardPng,
  renderVictoryCardCanvas,
  type VictoryCardExportData,
} from '../utils/victoryCardExport';
import { PlayerAvatar3D } from './PlayerAvatar3D';

const ConfettiOverlay: React.FC<{ graphicsQualityTier?: GraphicsQualityTier }> = ({
  graphicsQualityTier = 'medium',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    syncSize();
    window.addEventListener('resize', syncSize);

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    let raf = 0;
    let startMs = 0;
    const MAX_DURATION_MS = 3200;
    const FADE_START_MS = 2400;
    const colors = ['#F5B800', '#66C61C', '#E91E63', '#29B6F6', '#FACC15', '#4ADE80'];
    const pieces = Array.from({ length: 72 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height,
      w: 8 + Math.random() * 6,
      h: 12 + Math.random() * 8,
      vy: 2.4 + Math.random() * 3.4,
      vx: (Math.random() - 0.5) * 2.2,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.14,
      color: colors[Math.floor(Math.random() * colors.length)],
    }));

    const draw = (nowMs: number) => {
      if (!startMs) startMs = nowMs;
      const elapsedMs = nowMs - startMs;
      if (elapsedMs >= MAX_DURATION_MS) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        raf = 0;
        return;
      }

      const alpha =
        elapsedMs >= FADE_START_MS
          ? Math.max(0, 1 - (elapsedMs - FADE_START_MS) / (MAX_DURATION_MS - FADE_START_MS))
          : 1;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.globalAlpha = alpha;
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        if (p.y > canvas.height + 20) {
          p.y = -20;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      ctx.restore();
      raf = requestAnimationFrame(draw);
    };

    const startOrStopForMotion = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      startMs = 0;
      if (graphicsQualityTier === 'low' || mediaQuery?.matches) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      } else {
        raf = requestAnimationFrame(draw);
      }
    };

    startOrStopForMotion();
    mediaQuery?.addEventListener?.('change', startOrStopForMotion);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncSize);
      mediaQuery?.removeEventListener?.('change', startOrStopForMotion);
    };
  }, [graphicsQualityTier]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-35"
    />
  );
};

export const VictoryModal: React.FC<{
  winner: PlayerState;
  victoryLabel?: string;
  victoryCondition?: VictoryConditionKind;
  matchMode?: MatchMode;
  winningTeamId?: TeamId;
  effectiveNetWorthByPlayerId?: Record<number, number>;
  effectiveCashByPlayerId?: Record<number, number>;
  players: PlayerState[];
  properties: Record<number, PropertyState>;
  turnCount: number;
  roomCode?: string;
  postMatchAwards?: PostMatchAward[];
  seriesStandings?: SeriesStandingEntry[];
  myCoinReward?: MatchCoinRewardSummary | null;
  isLoggedIn?: boolean;
  isOnlineMatch?: boolean;
  isOnlineHost?: boolean;
  graphicsQualityTier?: GraphicsQualityTier;
  trapFocus?: boolean;
  onlineChatNode?: React.ReactNode;
  onOpenAccountShop?: (tab?: 'account' | 'shop') => void;
  onReturnToOnlineLobby?: () => void;
  onPlayAgain: () => void;
}> = ({
  winner,
  victoryLabel,
  victoryCondition,
  matchMode = 'FFA',
  winningTeamId,
  effectiveNetWorthByPlayerId,
  effectiveCashByPlayerId,
  players,
  properties,
  turnCount,
  roomCode,
  postMatchAwards,
  seriesStandings,
  myCoinReward = null,
  isLoggedIn = false,
  isOnlineMatch = false,
  isOnlineHost = false,
  graphicsQualityTier = 'medium',
  trapFocus = true,
  onlineChatNode,
  onOpenAccountShop,
  onReturnToOnlineLobby,
  onPlayAgain,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, trapFocus);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const exportFeedbackTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (exportFeedbackTimerRef.current !== null) {
        window.clearTimeout(exportFeedbackTimerRef.current);
      }
    },
    []
  );

  const showExportFeedback = (message: string) => {
    if (exportFeedbackTimerRef.current !== null) {
      window.clearTimeout(exportFeedbackTimerRef.current);
    }
    setExportFeedback(message);
    exportFeedbackTimerRef.current = window.setTimeout(() => {
      exportFeedbackTimerRef.current = null;
      setExportFeedback(null);
    }, 4200);
  };

  const worthOf = (p: PlayerState): number =>
    effectiveNetWorthByPlayerId && p.id in effectiveNetWorthByPlayerId
      ? effectiveNetWorthByPlayerId[p.id]
      : calculateNetWorth(p, properties);

  const ranked = rankPlayersForVictory(
    players,
    properties,
    winner.id,
    matchMode,
    winningTeamId,
    effectiveNetWorthByPlayerId,
    effectiveCashByPlayerId
  );

  const isTeamVictory = matchMode === 'TEAMS_2V2' && winningTeamId !== undefined;
  const teamATotal = isTeamVictory
    ? players
        .filter((p) => p.teamId === 0)
        .reduce((acc, p) => acc + worthOf(p), 0)
    : 0;
  const teamBTotal = isTeamVictory
    ? players
        .filter((p) => p.teamId === 1)
        .reduce((acc, p) => acc + worthOf(p), 0)
    : 0;

  const sortedSeriesStandings = useMemo(
    () =>
      [...(seriesStandings ?? [])].sort(
        (a, b) =>
          b.seriesPoints - a.seriesPoints ||
          b.wins - a.wins ||
          a.playerName.localeCompare(b.playerName) ||
          a.participantId.localeCompare(b.participantId)
      ),
    [seriesStandings]
  );

  const buildExportData = (): VictoryCardExportData => {
    const exportWinnerName = isTeamVictory
      ? `Đội ${winningTeamId === 0 ? 'A (Xanh)' : 'B (Đỏ)'}`
      : winner.name;
    const exportVictoryLabel =
      victoryLabel ||
      (victoryCondition === 'TIME_LIMIT'
        ? `Hết giờ (20:00) · ${turnCount} Lượt Đấu`
        : `Chung cuộc · ${turnCount} Lượt Đấu`);

    return {
      roomCode,
      winnerName: exportWinnerName,
      victoryLabel: exportVictoryLabel,
      rankedPlayers: ranked.map((pl, idx) => {
        const titleMeta = getTitleMeta(pl.cosmetics?.titleId);
        return {
          rank: idx + 1,
          name: pl.name,
          color: pl.color,
          netWorthText: pl.bankrupt ? 'PHÁ SẢN' : formatBusinessTourSpaced(worthOf(pl)),
          isWinner: isTeamVictory
            ? !pl.bankrupt && pl.teamId === winningTeamId
            : pl.id === winner.id,
          ...(titleMeta.id !== 'none' && titleMeta.shortLabel
            ? { titleLabel: titleMeta.shortLabel }
            : {}),
        };
      }),
      awards: postMatchAwards ?? [],
      seriesStandings: sortedSeriesStandings,
    };
  };

  const cleanCode = roomCode?.trim().toLowerCase();
  const exportFilename = cleanCode
    ? `co-ty-phu-${cleanCode}-tong-ket.png`
    : 'co-ty-phu-tong-ket.png';

  const handleCopyVictoryCard = async () => {
    if (exportBusy) return;
    setExportBusy(true);
    try {
      await waitForGameFonts(1200).catch(() => false);
      const canvas = renderVictoryCardCanvas(buildExportData());
      const outcome = await copyVictoryCardToClipboard(canvas, exportFilename);
      showExportFeedback(
        outcome === 'copied'
          ? 'Đã copy ảnh vào Clipboard!'
          : 'Trình duyệt không hỗ trợ copy ảnh — đã tự tải file PNG!'
      );
    } catch {
      showExportFeedback('Không thể tạo ảnh lúc này — vui lòng thử lại!');
    } finally {
      setExportBusy(false);
    }
  };

  const handleDownloadVictoryCard = async () => {
    if (exportBusy) return;
    setExportBusy(true);
    try {
      await waitForGameFonts(1200).catch(() => false);
      const canvas = renderVictoryCardCanvas(buildExportData());
      downloadVictoryCardPng(canvas, exportFilename);
      showExportFeedback('Đã tải xuống ảnh PNG tổng kết!');
    } catch {
      showExportFeedback('Không thể tạo ảnh lúc này — vui lòng thử lại!');
    } finally {
      setExportBusy(false);
    }
  };

  return (
    <div
      data-testid="victory-modal"
      className="fixed inset-0 z-30 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/42 pointer-events-auto"
    >
      <ConfettiOverlay graphicsQualityTier={graphicsQualityTier} />
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="victory-modal-title"
        className="relative z-40 w-full max-w-xl max-h-[calc(100dvh-1.25rem)] flex flex-col bt-casual-modal rounded-2xl overflow-hidden animate-pop-in"
      >
        <div className="shrink-0 bt-header-sky px-4 sm:px-6 py-3.5 sm:py-4 text-center">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            Chung Cuộc · {turnCount} Lượt Đấu
            {victoryCondition === 'TIME_LIMIT' ? ' · Hết giờ (20:00)' : ''}
            {roomCode ? ` · Phòng ${roomCode}` : ''}
          </div>
          <h2
            id="victory-modal-title"
            className="font-display text-xl sm:text-2xl font-black uppercase text-amber-300 mt-1 flex items-center justify-center gap-2"
          >
            <Trophy className="h-6 w-6 text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              {isTeamVictory
                ? `Đội ${winningTeamId === 0 ? 'A (Xanh)' : 'B (Đỏ)'} Chiến Thắng!`
                : `${winner.name} Chiến Thắng!`}
            </span>
          </h2>
          {victoryCondition === 'TIME_LIMIT' && (
            <div className="mt-1 inline-block px-3 py-0.5 rounded-full bg-white/15 text-[11px] font-bold text-white">
              Hết giờ (20:00) — Tổng Tài Sản
            </div>
          )}
          {victoryLabel && (
            <p className="mt-1 text-xs font-semibold text-slate-200">{victoryLabel}</p>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-4 sm:p-5 space-y-3.5">
          {isTeamVictory && (
            <div className="grid grid-cols-2 gap-2">
              <div
                className={`p-2.5 rounded-xl border text-center ${
                  winningTeamId === 0
                    ? 'bg-sky-50 border-sky-400 ring-1 ring-sky-200'
                    : 'bg-white border-[#ded8ca]'
                }`}
              >
                <div className="text-[11px] font-extrabold uppercase text-sky-800 inline-flex items-center gap-1">
                  <span>Đội A (Xanh)</span>
                  {winningTeamId === 0 && <Trophy className="h-3 w-3 text-amber-600" aria-hidden="true" />}
                </div>
                <div className="font-mono-num text-sm sm:text-base font-black text-[#141c2b]">
                  {formatBusinessTourSpaced(teamATotal)}
                </div>
              </div>
              <div
                className={`p-2.5 rounded-xl border text-center ${
                  winningTeamId === 1
                    ? 'bg-rose-50 border-rose-400 ring-1 ring-rose-200'
                    : 'bg-white border-[#ded8ca]'
                }`}
              >
                <div className="text-[11px] font-extrabold uppercase text-rose-800 inline-flex items-center gap-1">
                  <span>Đội B (Đỏ)</span>
                  {winningTeamId === 1 && <Trophy className="h-3 w-3 text-amber-600" aria-hidden="true" />}
                </div>
                <div className="font-mono-num text-sm sm:text-base font-black text-[#141c2b]">
                  {formatBusinessTourSpaced(teamBTotal)}
                </div>
              </div>
            </div>
          )}

          <div className="rounded-xl bg-white border border-[#dad3c4] overflow-hidden">
            <div className="id-subheader-strip px-4 py-2 grid grid-cols-[46px_minmax(0,1fr)_auto] gap-2 text-[11px] font-extrabold uppercase tracking-wide">
              <span>Hạng</span>
              <span>Tỷ Phú</span>
              <span className="text-right">Tổng Tài Sản</span>
            </div>
            <div className="divide-y divide-[#ede8dc]">
              {ranked.map((pl, i) => {
                const worth = worthOf(pl);
                const isChamp = isTeamVictory
                  ? !pl.bankrupt && pl.teamId === winningTeamId
                  : pl.id === winner.id;
                return (
                  <div
                    key={pl.id}
                    data-testid={`victory-rank-row-${i + 1}`}
                    data-player-id={pl.id}
                    className={`px-4 py-2.5 grid grid-cols-[46px_minmax(0,1fr)_auto] gap-2 items-center text-sm ${
                      isChamp ? 'bg-amber-50/85' : ''
                    }`}
                  >
                    <span className="font-mono-num font-black text-[#525e73]">
                      #{i + 1}
                    </span>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar3D
                        archetype={pl.tokenType}
                        mood={
                          isChamp
                            ? 'celebrating'
                            : pl.bankrupt
                              ? 'bankrupt'
                              : 'idle'
                        }
                        phaseSeed={pl.id}
                        cosmetics={pl.cosmetics}
                        size="xs"
                      />
                      <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                        <span className="font-extrabold text-[#141c2b] truncate">
                          {pl.name}
                        </span>
                        {(() => {
                          const titleMeta = getTitleMeta(pl.cosmetics?.titleId);
                          if (titleMeta.id === 'none' || !titleMeta.shortLabel) return null;
                          return (
                            <span
                              className={`shrink-0 px-1.5 py-0.5 rounded-md border text-[9px] font-black uppercase ${titleMeta.badgeClass}`}
                            >
                              {titleMeta.shortLabel}
                            </span>
                          );
                        })()}
                        {matchMode === 'TEAMS_2V2' && pl.teamId !== undefined && (
                          <span
                            className={`shrink-0 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase border ${
                              pl.teamId === 0
                                ? 'bg-sky-50 text-sky-800 border-sky-200'
                                : 'bg-rose-50 text-rose-800 border-rose-200'
                            }`}
                          >
                            {pl.teamId === 0 ? 'Đội A' : 'Đội B'}
                          </span>
                        )}
                        {isChamp && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-amber-300/80 text-[10px] font-black uppercase tracking-wide text-[#141c2b]">
                            Vô địch
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-right font-black whitespace-nowrap ${
                        pl.bankrupt
                          ? 'font-display text-rose-600 text-xs uppercase tracking-wide'
                          : 'font-mono-num text-emerald-700'
                      }`}
                    >
                      {pl.bankrupt ? 'PHÁ SẢN' : formatBusinessTourSpaced(worth)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {isOnlineMatch && (myCoinReward || !isLoggedIn) && (
            <div
              data-testid="bt-victory-coin-reward"
              className="rounded-xl bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-300 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              {myCoinReward ? (
                myCoinReward.eligible ? (
                  <>
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Coins className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                        <span className="font-display text-xs sm:text-sm font-black text-amber-950">
                          Thưởng Xu Ván Đấu: +{myCoinReward.totalCoins} Xu
                        </span>
                        {myCoinReward.scaleFactor < 1 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-200/70 text-[10px] font-extrabold text-amber-900">
                            50% (Phòng 1 người + Bot)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-bold text-amber-900">
                        <span className="px-2 py-0.5 rounded-md bg-white border border-amber-200">
                          Hạng: +{myCoinReward.baseCoins} Xu
                        </span>
                        {myCoinReward.awardCoins > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-white border border-amber-200">
                            Danh hiệu ({myCoinReward.awardsCount}): +{myCoinReward.awardCoins} Xu
                          </span>
                        )}
                        {myCoinReward.dailyBonusCoins > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-900">
                            Ván đầu ngày: +{myCoinReward.dailyBonusCoins} Xu
                          </span>
                        )}
                      </div>
                    </div>
                    {onOpenAccountShop && (
                      <button
                        type="button"
                        onClick={() => onOpenAccountShop('shop')}
                        className="bt-btn-gold px-3 py-1.5 rounded-xl text-xs font-black uppercase shrink-0 cursor-pointer"
                      >
                        Mở Shop
                      </button>
                    )}
                  </>
                ) : (
                  <div className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <Coins className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                    <span>{myCoinReward.ineligibleReason}</span>
                  </div>
                )
              ) : (
                <>
                  <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <Coins className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
                    <span>Đăng nhập tài khoản để tích Xu và mở khóa Skin 3D ở các ván sau!</span>
                  </div>
                  {onOpenAccountShop && (
                    <button
                      type="button"
                      onClick={() => onOpenAccountShop('account')}
                      className="bt-btn-gold px-3 py-1.5 rounded-xl text-xs font-black uppercase shrink-0 cursor-pointer"
                    >
                      Đăng Nhập
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {postMatchAwards && postMatchAwards.length > 0 && (
            <div
              data-testid="bt-post-match-awards"
              className="rounded-xl bg-[#f3efe6] border border-[#dad3c4] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xs font-black uppercase tracking-wide text-[#141c2b]">
                  Danh hiệu Trận đấu
                </h3>
                <span className="text-[10px] font-bold text-[#64748b]">
                  Khoảnh khắc nổi bật
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {postMatchAwards.map((award) => (
                  <div
                    key={award.id}
                    data-testid={`bt-post-match-award-${award.id}`}
                    className="rounded-xl bg-white border border-[#ded8ca] p-2.5 flex items-start gap-2 min-w-0"
                    style={{
                      borderLeftWidth: '4px',
                      borderLeftColor: award.playerColor || '#F5B800',
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-black text-[#141c2b] truncate">
                          {award.title}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-md bg-[#efece4] text-[#141c2b] font-mono-num text-[10px] font-black shrink-0">
                          {award.valueLabel}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-[#334155] truncate">
                        {award.playerName}
                      </div>
                      <div className="text-[10px] font-medium text-[#64748b] leading-snug">
                        {award.subtitle}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {sortedSeriesStandings.length > 0 && (
            <div
              data-testid="bt-victory-series-standings"
              className="rounded-xl bg-white border border-[#dad3c4] overflow-hidden"
            >
              <div className="id-subheader-strip px-3.5 py-1.5 flex items-center justify-between text-[11px] font-extrabold uppercase">
                <span>Chuỗi trận phòng đấu</span>
                <span>Cúp · Điểm</span>
              </div>
              <div className="divide-y divide-[#ede8dc]">
                {sortedSeriesStandings.map((entry, idx) => (
                  <div
                    key={entry.participantId}
                    data-testid={`bt-victory-series-row-${idx + 1}`}
                    className={`px-3.5 py-2 flex items-center justify-between gap-2 text-xs ${
                      idx === 0 ? 'bg-amber-50/75' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-num font-black text-[#525e73] shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="font-extrabold text-[#141c2b] truncate">
                        {entry.playerName}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 font-mono-num font-black whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px]">
                        {entry.wins} Cúp
                      </span>
                      <span className="text-[#64748b] font-semibold text-[11px] hidden sm:inline">
                        {entry.matchesPlayed} trận
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#eae4d6] text-[#141c2b] text-[11px]">
                        {entry.seriesPoints} điểm
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl bg-[#f3efe6] border border-[#dad3c4] p-2.5 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="bt-copy-victory-card-btn"
                disabled={exportBusy}
                onClick={() => void handleCopyVictoryCard()}
                className="bt-btn-white py-2 px-3 rounded-xl text-xs font-extrabold uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55 whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Ảnh</span>
              </button>
              <button
                type="button"
                data-testid="bt-download-victory-card-btn"
                disabled={exportBusy}
                onClick={() => void handleDownloadVictoryCard()}
                className="bt-btn-gold py-2 px-3 rounded-xl text-xs font-black uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Tải Ảnh PNG</span>
              </button>
            </div>
            {exportFeedback && (
              <div
                role="status"
                aria-live="polite"
                data-testid="bt-victory-export-feedback"
                className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 text-center"
              >
                {exportFeedback}
              </div>
            )}
          </div>

          {isOnlineMatch && onlineChatNode && (
            <div className="pt-1">
              {onlineChatNode}
            </div>
          )}
        </div>

        <div className="shrink-0 px-4 sm:px-6 py-3 bg-[#f3efe6] border-t border-[#dad3c4]">
          {isOnlineMatch ? (
            <div className="space-y-2">
              {isOnlineHost && onReturnToOnlineLobby ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={onReturnToOnlineLobby}
                  className="bt-btn-green w-full py-2.5 sm:py-3 rounded-xl font-black text-sm sm:text-base uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer whitespace-normal sm:whitespace-nowrap leading-tight"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Về Sảnh Phòng Chơi Tiếp</span>
                </button>
              ) : (
                <div className="px-4 py-2 rounded-xl bg-white border border-[#ded8ca] text-xs font-bold text-[#525e73] text-center">
                  Đang chờ Chủ phòng mở ván mới...
                </div>
              )}
              <button
                type="button"
                onClick={onPlayAgain}
                className="id-btn-crimson w-full py-2 rounded-xl font-extrabold text-xs sm:text-sm uppercase tracking-wide cursor-pointer whitespace-nowrap"
              >
                Rời Phòng
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="bt-btn-green w-full py-2.5 sm:py-3 rounded-xl font-black text-sm sm:text-base uppercase tracking-wider cursor-pointer whitespace-nowrap"
            >
              Chơi Ván Mới
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
