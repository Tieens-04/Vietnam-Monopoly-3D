import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Coins,
  Crown,
  Dices,
  Footprints,
  Frame,
  Gem,
  Glasses,
  Lock,
  LogIn,
  LogOut,
  Palette,
  Shirt,
  ShoppingBag,
  Sparkles,
  Trophy,
  User,
  UserPlus,
  Vault,
  X,
} from 'lucide-react';
import { CHARACTER_PERSONAS, type AvatarArchetypeId } from '../game/avatarLogic';
import {
  getHudFrameMeta,
  getTitleMeta,
  STARTER_UNLOCKED_ITEM_IDS,
  type CosmeticCatalogItem,
  type CosmeticRarity,
  type CosmeticSlot,
  type PlayerCosmeticLoadout,
} from '../game/cosmetics';
import type { GraphicsQualityTier } from '../game/types';
import type { useAccountSession } from '../utils/accountClient';
import { PlayerAvatar3D } from './PlayerAvatar3D';
import {
  ShopCosmeticPreview3D,
  type Shop3DPreviewSlot,
} from './ShopCosmeticPreview3D';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';

export interface AccountShopModalProps {
  accountSession: ReturnType<typeof useAccountSession>;
  initialTab?: 'account' | 'shop';
  isMatchLocked?: boolean;
  graphicsQualityTier?: GraphicsQualityTier;
  onClose: () => void;
}

const SLOT_TABS: Array<{
  slot: CosmeticSlot;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { slot: 'diceSkin', label: 'Xúc xắc 3D', icon: Dices },
  { slot: 'vaultStyle', label: 'Khay tiền 3D', icon: Vault },
  { slot: 'hudFrame', label: 'Khung HUD', icon: Frame },
  { slot: 'titleId', label: 'Danh hiệu', icon: Crown },
  { slot: 'flexVfx', label: 'Hiệu ứng Flex', icon: Sparkles },
  { slot: 'buildingTheme', label: 'Nhà 3D', icon: Building2 },
  { slot: 'tokenFinish', label: 'Chất liệu Quân', icon: Gem },
  { slot: 'tokenTrail', label: 'Vệt Bước', icon: Footprints },
  { slot: 'avatarSuit', label: 'Vest Avatar', icon: Shirt },
  { slot: 'avatarAccessory', label: 'Phụ kiện 3D', icon: Glasses },
  { slot: 'avatarBackdrop', label: 'Nền Avatar', icon: Palette },
];

const AVATAR_PREVIEW_ARCHETYPES: readonly AvatarArchetypeId[] = [
  'car',
  'yacht',
  'jet',
  'crown',
];

const RARITY_META: Record<
  CosmeticRarity,
  { label: string; badgeClass: string }
> = {
  common: {
    label: 'Phổ thông',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  rare: {
    label: 'Hiếm',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
  },
  epic: {
    label: 'Sử thi',
    badgeClass: 'bg-violet-100 text-violet-800 border-violet-300',
  },
  legendary: {
    label: 'Huyền thoại',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-400',
  },
};

export const AccountShopModal: React.FC<AccountShopModalProps> = ({
  accountSession,
  initialTab = 'shop',
  isMatchLocked = false,
  graphicsQualityTier = 'medium',
  onClose,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, true);

  const [activeTab, setActiveTab] = useState<'account' | 'shop'>(initialTab);
  const [activeSlot, setActiveSlot] = useState<CosmeticSlot>('diceSkin');
  const [previewArchetype, setPreviewArchetype] = useState<AvatarArchetypeId>('car');
  const [previewOverride, setPreviewOverride] =
    useState<Partial<PlayerCosmeticLoadout> | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [editingDisplayName, setEditingDisplayName] = useState(
    accountSession.account?.displayName ?? ''
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const account = accountSession.account;

  useEffect(() => {
    setEditingDisplayName(account?.displayName ?? '');
  }, [account?.displayName]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const unlockedSet = useMemo(() => {
    return new Set([
      ...STARTER_UNLOCKED_ITEM_IDS,
      ...(account?.unlockedItems ?? []),
    ]);
  }, [account?.unlockedItems]);

  const filteredItems = useMemo(
    () => accountSession.catalog.filter((item) => item.slot === activeSlot),
    [accountSession.catalog, activeSlot]
  );

  const isAvatarSlot =
    activeSlot === 'avatarSuit' ||
    activeSlot === 'avatarAccessory' ||
    activeSlot === 'avatarBackdrop';

  const is3DObjectSlot =
    activeSlot === 'diceSkin' ||
    activeSlot === 'vaultStyle' ||
    activeSlot === 'buildingTheme' ||
    activeSlot === 'tokenFinish' ||
    activeSlot === 'tokenTrail' ||
    activeSlot === 'flexVfx';

  const isHudSlot = activeSlot === 'hudFrame' || activeSlot === 'titleId';

  const livePreviewLoadout = useMemo<PlayerCosmeticLoadout>(
    () => ({
      ...accountSession.effectiveLoadout,
      ...previewOverride,
    }),
    [accountSession.effectiveLoadout, previewOverride]
  );

  const activePreviewItem = useMemo(() => {
    const activeVal = livePreviewLoadout[activeSlot];
    return (
      filteredItems.find((item) => item.value === activeVal) ??
      filteredItems[0] ??
      null
    );
  }, [filteredItems, livePreviewLoadout, activeSlot]);

  const activeHudFrameMeta = getHudFrameMeta(livePreviewLoadout.hudFrame);
  const activeTitleMeta = getTitleMeta(livePreviewLoadout.titleId);

  useEffect(() => {
    setPreviewOverride(null);
  }, [activeSlot, activeTab]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);
    accountSession.clearError();
    if (authMode === 'register') {
      const res = await accountSession.register(
        username,
        password,
        displayName.trim() || undefined
      );
      if (res.ok) {
        setPassword('');
        setStatusNotice('Đăng ký thành công! Bạn đã nhận +500 Xu tân thủ.');
      }
    } else {
      const res = await accountSession.login(username, password);
      if (res.ok) {
        setPassword('');
        setStatusNotice('Đăng nhập thành công!');
      }
    }
  };

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);
    const res = await accountSession.updateDisplayName(editingDisplayName);
    if (res.ok) {
      setStatusNotice('Đã lưu tên hiển thị mới!');
    }
  };

  const handleBuyOrEquip = async (item: CosmeticCatalogItem) => {
    setStatusNotice(null);
    accountSession.clearError();
    if (!account) {
      setActiveTab('account');
      return;
    }
    const owned = unlockedSet.has(item.itemId) || item.starterUnlocked;
    if (!owned) {
      const res = await accountSession.purchaseItem(item.itemId);
      if (res.ok) {
        setStatusNotice(`Đã mua "${item.name}" thành công!`);
      }
      return;
    }
    if (isMatchLocked) {
      setStatusNotice('Trận đấu đang diễn ra — bạn có thể trang bị ở Phòng chờ sau khi xong ván.');
      return;
    }
    const res = await accountSession.equipLoadout({
      [item.slot]: item.value,
    });
    if (res.ok) {
      setPreviewOverride(null);
      setStatusNotice(`Đã trang bị "${item.name}"!`);
    }
  };

  return (
    <div
      data-testid="bt-account-shop-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/55 pointer-events-auto"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-shop-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[calc(100dvh-1.25rem)] flex flex-col bt-casual-modal rounded-[22px] overflow-hidden animate-pop-in"
      >
        {/* Header */}
        <div className="shrink-0 bt-header-sky px-4 sm:px-5 py-3 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center shrink-0">
              <ShoppingBag className="h-5 w-5 text-amber-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="account-shop-modal-title"
                className="font-display text-sm sm:text-lg font-black uppercase tracking-wide text-white truncate"
              >
                Tài Khoản &amp; Shop Trang Bị
              </h2>
              <p className="text-[11px] font-semibold text-slate-300 truncate">
                {account
                  ? `@${account.username} · ${account.displayName}`
                  : 'Chế độ Khách · Đăng nhập để tích Xu & đồng bộ trang bị'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {account ? (
              <div
                data-testid="bt-account-coin-balance"
                className="px-2.5 py-1 rounded-xl bg-amber-400/20 border border-amber-300/60 text-amber-200 font-mono-num text-xs font-black inline-flex items-center gap-1"
              >
                <Coins className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                <span>{account.coins} Xu</span>
              </div>
            ) : (
              <span className="px-2.5 py-1 rounded-xl bg-white/10 border border-white/20 text-slate-200 text-[11px] font-bold">
                Khách
              </span>
            )}
            <button
              type="button"
              data-testid="bt-close-account-shop-btn"
              onClick={onClose}
              aria-label="Đóng cửa sổ Tài khoản và Shop"
              className="icon-hit-target h-8 w-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Main Tab Switcher */}
        <div className="shrink-0 px-4 pt-2.5 pb-1.5 bg-[#f3efe6] border-b border-[#dad3c4]">
          <div className="bt-segment-well grid grid-cols-2 gap-1 p-1 rounded-xl max-w-md mx-auto">
            <button
              type="button"
              data-testid="bt-modal-tab-shop"
              aria-pressed={activeTab === 'shop'}
              onClick={() => {
                setActiveTab('shop');
                accountSession.clearError();
                setStatusNotice(null);
              }}
              className={`py-1.5 px-3 rounded-lg text-xs font-extrabold uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                activeTab === 'shop'
                  ? 'bg-[#182232] text-white shadow-xs'
                  : 'text-[#4b566a] hover:bg-white/60'
              }`}
            >
              <ShoppingBag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Shop &amp; Tủ Đồ</span>
            </button>
            <button
              type="button"
              data-testid="bt-modal-tab-account"
              aria-pressed={activeTab === 'account'}
              onClick={() => {
                setActiveTab('account');
                accountSession.clearError();
                setStatusNotice(null);
              }}
              className={`py-1.5 px-3 rounded-lg text-xs font-extrabold uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                activeTab === 'account'
                  ? 'bg-[#182232] text-white shadow-xs'
                  : 'text-[#4b566a] hover:bg-white/60'
              }`}
            >
              <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{account ? 'Hồ Sơ Cá Nhân' : 'Đăng Nhập / Đăng Ký'}</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto slim-scroll p-4 space-y-3 bg-[#faf8f3]">
          {accountSession.error && (
            <div
              role="alert"
              data-testid="bt-account-shop-error"
              className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center justify-between gap-2"
            >
              <span>{accountSession.error}</span>
              <button
                type="button"
                onClick={accountSession.clearError}
                className="text-rose-800 hover:underline text-[11px] shrink-0 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          )}

          {statusNotice && (
            <div
              role="status"
              data-testid="bt-account-shop-notice"
              className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center justify-between gap-2"
            >
              <span>{statusNotice}</span>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                className="text-emerald-900 hover:underline text-[11px] shrink-0 cursor-pointer"
              >
                Ẩn
              </button>
            </div>
          )}

          {activeTab === 'account' ? (
            !account ? (
              <div className="max-w-md mx-auto rounded-2xl bg-white border border-[#ded8ca] p-4 sm:p-5 space-y-4 shadow-2xs">
                <div className="flex items-center justify-center gap-2 p-1 rounded-xl bg-[#f3efe6]">
                  <button
                    type="button"
                    data-testid="bt-auth-mode-login"
                    onClick={() => {
                      setAuthMode('login');
                      accountSession.clearError();
                      setStatusNotice(null);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold uppercase cursor-pointer transition-all ${
                      authMode === 'login'
                        ? 'bg-[#182232] text-white'
                        : 'text-[#4b566a] hover:bg-white/70'
                    }`}
                  >
                    Đăng Nhập
                  </button>
                  <button
                    type="button"
                    data-testid="bt-auth-mode-register"
                    onClick={() => {
                      setAuthMode('register');
                      accountSession.clearError();
                      setStatusNotice(null);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold uppercase cursor-pointer transition-all ${
                      authMode === 'register'
                        ? 'bg-[#182232] text-white'
                        : 'text-[#4b566a] hover:bg-white/70'
                    }`}
                  >
                    Đăng Ký (+500 Xu)
                  </button>
                </div>

                <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-3">
                  <div>
                    <label
                      htmlFor="bt-auth-username"
                      className="block text-[11px] font-bold text-[#525e73] mb-1"
                    >
                      Tên đăng nhập (3–20 ký tự, không dấu)
                    </label>
                    <input
                      id="bt-auth-username"
                      data-testid="bt-auth-username-input"
                      type="text"
                      required
                      minLength={3}
                      maxLength={20}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="vd: ty_phu_ha_noi"
                      className="w-full px-3 py-2 rounded-xl border border-[#d5cec0] bg-white text-sm font-bold text-[#141c2b] focus:outline-none focus:ring-2 focus:ring-[#182232]/25"
                    />
                  </div>

                  {authMode === 'register' && (
                    <div>
                      <label
                        htmlFor="bt-auth-display-name"
                        className="block text-[11px] font-bold text-[#525e73] mb-1"
                      >
                        Tên hiển thị trên bàn cờ (tùy chọn)
                      </label>
                      <input
                        id="bt-auth-display-name"
                        data-testid="bt-auth-displayname-input"
                        type="text"
                        maxLength={22}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="vd: Hoàng Tử Đất Vàng"
                        className="w-full px-3 py-2 rounded-xl border border-[#d5cec0] bg-white text-sm font-bold text-[#141c2b] focus:outline-none focus:ring-2 focus:ring-[#182232]/25"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="bt-auth-password"
                      className="block text-[11px] font-bold text-[#525e73] mb-1"
                    >
                      Mật khẩu (tối thiểu 6 ký tự)
                    </label>
                    <input
                      id="bt-auth-password"
                      data-testid="bt-auth-password-input"
                      type="password"
                      required
                      minLength={6}
                      maxLength={72}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 rounded-xl border border-[#d5cec0] bg-white text-sm font-bold text-[#141c2b] focus:outline-none focus:ring-2 focus:ring-[#182232]/25"
                    />
                  </div>

                  <button
                    type="submit"
                    data-testid="bt-auth-submit-btn"
                    disabled={accountSession.busy}
                    className="bt-btn-green w-full py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-55"
                  >
                    {authMode === 'register' ? (
                      <>
                        <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Tạo Tài Khoản &amp; Nhận 500 Xu</span>
                      </>
                    ) : (
                      <>
                        <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Đăng Nhập Ngay</span>
                      </>
                    )}
                  </button>
                </form>

                <p className="text-[11px] font-medium text-[#64748b] text-center leading-relaxed">
                  Không cần xác nhận email. Chơi Khách vẫn vào phòng bình thường; tài khoản giúp bạn tích Xu mỗi trận Online và giữ trang bị trên mọi thiết bị.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl bg-white border border-[#ded8ca] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display text-lg font-black text-[#141c2b]">
                        {account.displayName}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-600">
                        @{account.username}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-bold text-[#525e73] flex-wrap">
                      <span className="inline-flex items-center gap-1 text-amber-700">
                        <Coins className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                        <span>{account.coins} Xu</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Trophy className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        <span>
                          {account.stats.wins} Thắng / {account.stats.matchesPlayed} Trận
                        </span>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid="bt-auth-logout-btn"
                    disabled={accountSession.busy}
                    onClick={() => void accountSession.logout()}
                    className="id-btn-crimson px-3.5 py-2 rounded-xl text-xs font-extrabold uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Đăng Xuất</span>
                  </button>
                </div>

                <form
                  onSubmit={(e) => void handleSaveDisplayName(e)}
                  className="rounded-2xl bg-white border border-[#ded8ca] p-4 flex flex-col sm:flex-row sm:items-end gap-2.5"
                >
                  <div className="flex-1">
                    <label
                      htmlFor="bt-profile-displayname"
                      className="block text-[11px] font-bold text-[#525e73] mb-1"
                    >
                      Cập nhật Tên Hiển Thị
                    </label>
                    <input
                      id="bt-profile-displayname"
                      type="text"
                      maxLength={22}
                      value={editingDisplayName}
                      onChange={(e) => setEditingDisplayName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#d5cec0] bg-[#faf8f3] text-xs font-bold text-[#141c2b]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={accountSession.busy || !editingDisplayName.trim()}
                    className="bt-btn-white px-4 py-2 rounded-xl text-xs font-extrabold uppercase cursor-pointer disabled:opacity-50"
                  >
                    Lưu Tên
                  </button>
                </form>

                <div className="rounded-2xl bg-[#f3efe6] border border-[#dad3c4] p-3.5 space-y-1.5 text-xs text-[#334155]">
                  <div className="font-display font-black uppercase text-[#141c2b] text-xs">
                    Cách Kiếm Xu Trong Phòng Online
                  </div>
                  <ul className="space-y-1 text-[11.5px] font-medium list-disc pl-4">
                    <li>Thắng trận (hoặc Đội thắng 2v2): <strong>+180 Xu</strong> · Hạng 2 FFA: <strong>+110 Xu</strong> · Hoàn thành trận: <strong>+80 Xu</strong>.</li>
                    <li>Mỗi danh hiệu Post-Match Award đạt được cuối trận: <strong>+30 Xu</strong>.</li>
                    <li>Thưởng trận đầu tiên mỗi ngày (UTC+7): <strong>+120 Xu</strong>.</li>
                    <li>Áp dụng cho ván Online từ <strong>6 lượt</strong> trở lên (phòng 1 người + Bot nhận 50% thưởng cơ bản).</li>
                  </ul>
                </div>
              </div>
            )
          ) : (
            <div className="space-y-3">
              {!account && (
                <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-bold text-amber-950">
                  <span>
                    Đăng nhập hoặc đăng ký (+500 Xu miễn phí) để mua đồ Shop và khoe trong phòng Online!
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('account')}
                    className="bt-btn-gold px-3 py-1.5 rounded-lg text-[11px] font-black uppercase cursor-pointer shrink-0"
                  >
                    Đăng Nhập / Đăng Ký
                  </button>
                </div>
              )}

              {isMatchLocked && (
                <div className="px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-sky-900 flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Trận đấu đang diễn ra: bạn vẫn mua được vật phẩm mới, nhưng việc đổi trang bị được khóa đến khi về Phòng chờ.
                  </span>
                </div>
              )}

              {/* Category Filter Pills */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {SLOT_TABS.map(({ slot, label, icon: Icon }) => {
                  const active = activeSlot === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      data-testid={`bt-shop-slot-${slot}`}
                      aria-pressed={active}
                      onClick={() => setActiveSlot(slot)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#182232] border-[#0f172a] text-white shadow-2xs'
                          : 'bg-white border-[#d5cec0] text-[#424d61] hover:bg-[#f3efe6]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              {(activeSlot === 'buildingTheme' || activeSlot === 'tokenFinish') && (
                <div className="px-3.5 py-2 rounded-xl bg-white border border-[#ded8ca] text-[11.5px] font-semibold text-[#475569]">
                  Màu chữ ký của người chơi và màu đội (2v2) luôn được giữ làm viền nhấn trên nền đất, mái nhà và vòng quân cờ để dễ phân biệt trên bàn đấu.
                </div>
              )}

              {is3DObjectSlot && activePreviewItem && (
                <ShopCosmeticPreview3D
                  slot={activeSlot as Shop3DPreviewSlot}
                  loadout={livePreviewLoadout}
                  itemName={activePreviewItem.name}
                  itemDescription={activePreviewItem.description}
                  itemRarityLabel={RARITY_META[activePreviewItem.rarity].label}
                  itemRarityClass={RARITY_META[activePreviewItem.rarity].badgeClass}
                  isPreviewing={Boolean(previewOverride?.[activeSlot])}
                  onResetPreview={
                    previewOverride ? () => setPreviewOverride(null) : undefined
                  }
                  archetype={previewArchetype}
                  onArchetypeChange={setPreviewArchetype}
                  graphicsQualityTier={graphicsQualityTier}
                />
              )}

              {isHudSlot && (
                <div
                  data-testid="bt-shop-hud-preview"
                  className="rounded-2xl bg-white border border-[#ded8ca] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div
                    className="flex items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 min-w-0 flex-1 max-w-md transition-all"
                    style={{
                      background: activeHudFrameMeta.cardBg,
                      borderColor: activeHudFrameMeta.borderHex,
                      boxShadow: activeHudFrameMeta.shadowCss,
                    }}
                  >
                    <PlayerAvatar3D
                      archetype={previewArchetype}
                      mood="celebrating"
                      isActive
                      cosmetics={livePreviewLoadout}
                      size="md"
                      className="shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`font-display text-sm font-black truncate ${
                            activeHudFrameMeta.id === 'neon_cyber' ||
                            activeHudFrameMeta.id === 'obsidian_gold'
                              ? 'text-white'
                              : 'text-[#141c2b]'
                          }`}
                        >
                          {account?.displayName || 'Tỷ Phú Việt Nam'}
                        </span>
                        {activeTitleMeta.shortLabel && (
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10px] font-extrabold ${activeTitleMeta.badgeClass}`}
                          >
                            {activeTitleMeta.shortLabel}
                          </span>
                        )}
                      </div>
                      <div
                        className={`font-mono-num text-xs font-extrabold ${
                          activeHudFrameMeta.id === 'neon_cyber' ||
                          activeHudFrameMeta.id === 'obsidian_gold'
                            ? 'text-amber-300'
                            : 'text-emerald-700'
                        }`}
                      >
                        2.45M · Khung: {activeHudFrameMeta.shortLabel}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {previewOverride && (
                      <button
                        type="button"
                        data-testid="bt-shop-reset-preview-btn"
                        onClick={() => setPreviewOverride(null)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold border border-amber-300 bg-amber-50 text-amber-800 cursor-pointer"
                      >
                        Đặt lại thử
                      </button>
                    )}
                  </div>
                </div>
              )}

              {isAvatarSlot && (
                <div
                  data-testid="bt-shop-avatar-preview"
                  className="rounded-2xl bg-white border border-[#ded8ca] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar3D
                      archetype={previewArchetype}
                      mood="celebrating"
                      isActive
                      cosmetics={livePreviewLoadout}
                      size="lg"
                      className="!border-2 !border-white shadow-md shrink-0"
                      ariaLabel={`Xem trước Avatar 3D ${CHARACTER_PERSONAS[previewArchetype].personaName}`}
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="font-display text-xs font-black uppercase tracking-wide text-[#141c2b]">
                        Xem Trước Avatar 3D Trực Tiếp
                      </div>
                      <p className="text-[11px] font-medium text-[#525e73]">
                        {CHARACTER_PERSONAS[previewArchetype].personaName} · Nhấn{' '}
                        <strong>Thử</strong> ở từng món để phối vest, phụ kiện và nền ngay tại đây.
                      </p>
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        {AVATAR_PREVIEW_ARCHETYPES.map((arch) => {
                          const selected = previewArchetype === arch;
                          return (
                            <button
                              key={arch}
                              type="button"
                              onClick={() => setPreviewArchetype(arch)}
                              className={`px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold border cursor-pointer transition-colors ${
                                selected
                                  ? 'bg-[#182232] border-[#0f172a] text-white'
                                  : 'bg-[#f3efe6] border-[#d5cec0] text-[#424d61] hover:bg-[#e9e3d5]'
                              }`}
                            >
                              {CHARACTER_PERSONAS[arch].personaName}
                            </button>
                          );
                        })}
                        {previewOverride && (
                          <button
                            type="button"
                            onClick={() => setPreviewOverride(null)}
                            className="px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold border border-amber-300 bg-amber-50 text-amber-800 cursor-pointer"
                          >
                            Đặt lại thử
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Catalog Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {filteredItems.map((item) => {
                  const isOwned = unlockedSet.has(item.itemId) || item.starterUnlocked;
                  const isEquipped =
                    accountSession.effectiveLoadout[item.slot] === item.value;
                  const isPreviewing = previewOverride?.[item.slot] === item.value;
                  const rarity = RARITY_META[item.rarity];
                  const canAfford = Boolean(account && account.coins >= item.priceCoins);

                  return (
                    <div
                      key={item.itemId}
                      data-testid={`bt-shop-item-${item.itemId}`}
                      className={`rounded-2xl border p-3 flex flex-col justify-between gap-2.5 transition-all ${
                        isEquipped
                          ? 'bg-emerald-50/70 border-emerald-400 ring-1 ring-emerald-300'
                          : isPreviewing
                            ? 'bg-amber-50/60 border-amber-400 ring-1 ring-amber-300'
                            : 'bg-white border-[#ded8ca]'
                      }`}
                    >
                      <div
                        className="flex items-start gap-3 cursor-pointer"
                        onClick={() =>
                          setPreviewOverride((prev) =>
                            prev?.[item.slot] === item.value
                              ? null
                              : { [item.slot]: item.value }
                          )
                        }
                      >
                        {/* Dual-tone Color Swatch */}
                        <div
                          className="h-11 w-11 rounded-xl border-2 border-white shadow-sm shrink-0 flex items-center justify-center relative overflow-hidden"
                          style={{
                            background: `linear-gradient(135deg, ${item.previewPrimary} 0%, ${item.previewSecondary} 100%)`,
                          }}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-white/80 shadow-xs"
                            style={{ backgroundColor: item.previewSecondary }}
                          />
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-1.5 flex-wrap">
                            <span className="font-display text-xs sm:text-[13px] font-black text-[#141c2b] truncate">
                              {item.name}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded-md border text-[9px] font-extrabold uppercase shrink-0 ${rarity.badgeClass}`}
                            >
                              {rarity.label}
                            </span>
                          </div>
                          <p className="text-[11px] font-medium text-[#525e73] leading-snug">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#efeae0]">
                        <span className="font-mono-num text-xs font-black text-[#141c2b] inline-flex items-center gap-1">
                          {item.priceCoins <= 0 ? (
                            <span className="text-emerald-700">Miễn phí</span>
                          ) : (
                            <>
                              <Coins className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                              <span>{item.priceCoins} Xu</span>
                            </>
                          )}
                        </span>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-testid={`bt-preview-btn-${item.itemId}`}
                            onClick={() =>
                              setPreviewOverride((prev) =>
                                prev?.[item.slot] === item.value
                                  ? null
                                  : { [item.slot]: item.value }
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border cursor-pointer transition-colors ${
                              isPreviewing
                                ? 'bg-amber-100 border-amber-400 text-amber-900'
                                : 'bg-[#f3efe6] border-[#d5cec0] text-[#334155] hover:bg-[#e9e3d5]'
                            }`}
                          >
                            {isPreviewing ? 'Đang thử' : 'Thử'}
                          </button>

                          {isEquipped ? (
                            <span className="px-3 py-1 rounded-lg bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-black uppercase inline-flex items-center gap-1">
                              <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                              <span>Đang Dùng</span>
                            </span>
                          ) : !account ? (
                            <button
                              type="button"
                              onClick={() => setActiveTab('account')}
                              className="bt-btn-white px-3 py-1 rounded-lg text-[11px] font-extrabold uppercase cursor-pointer"
                            >
                              Đăng nhập để mua
                            </button>
                          ) : isOwned ? (
                            <button
                              type="button"
                              data-testid={`bt-equip-btn-${item.itemId}`}
                              disabled={accountSession.busy || isMatchLocked}
                              onClick={() => void handleBuyOrEquip(item)}
                              className="bt-btn-green px-3 py-1 rounded-lg text-[11px] font-black uppercase cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              {isMatchLocked ? 'Khóa trong trận' : 'Trang Bị'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              data-testid={`bt-buy-btn-${item.itemId}`}
                              disabled={accountSession.busy || !canAfford}
                              onClick={() => void handleBuyOrEquip(item)}
                              className="bt-btn-gold px-3 py-1 rounded-lg text-[11px] font-black uppercase cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              {canAfford ? `Mua · ${item.priceCoins} Xu` : `Thiếu Xu`}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
