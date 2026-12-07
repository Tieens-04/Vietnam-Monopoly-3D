import type { CurrencyStyleId } from './types';
import type { RegionalArchitectureStyle } from './visualTheme';

export type DiceSkinId =
  | 'classic'
  | 'ivory_royal'
  | 'imperial_jade'
  | 'neon_crystal'
  | 'obsidian_fire'
  | 'gold_9999';

export type HudFrameId =
  | 'default'
  | 'emerald_jade'
  | 'neon_cyber'
  | 'gold_royal'
  | 'obsidian_gold';

export type TitleId =
  | 'none'
  | 'rookie_tycoon'
  | 'old_quarter_magnate'
  | 'golden_landlord'
  | 'monopoly_shark'
  | 'property_emperor';

export type FlexVfxId =
  | 'classic'
  | 'jade_aurora'
  | 'neon_pulse'
  | 'golden_shower';

export type BuildingThemeId =
  | 'regional_default'
  | 'indochine_heritage'
  | 'coastal_resort'
  | 'metropolis_glass'
  | 'marble_gold'
  | 'cyber_neon';

export type BuildingVisualStyle =
  | RegionalArchitectureStyle
  | 'crystal_glass'
  | 'marble_gold'
  | 'cyber_neon';

export function resolveBuildingVisualStyle(
  theme: BuildingThemeId,
  regionalDefault: RegionalArchitectureStyle
): BuildingVisualStyle {
  switch (theme) {
    case 'indochine_heritage':
      return 'heritage';
    case 'coastal_resort':
      return 'coastal';
    case 'metropolis_glass':
      return 'crystal_glass';
    case 'marble_gold':
      return 'marble_gold';
    case 'cyber_neon':
      return 'cyber_neon';
    case 'regional_default':
    default:
      return regionalDefault;
  }
}

export type TokenFinishId =
  | 'classic'
  | 'chrome_mirror'
  | 'gold_plated'
  | 'midnight_neon';

export type TokenTrailId =
  | 'classic'
  | 'gold_spark'
  | 'neon_ring'
  | 'jade_petal';

export type AvatarSuitId =
  | 'classic'
  | 'ivory_tuxedo'
  | 'emerald_velvet'
  | 'midnight_cyber'
  | 'imperial_gold';

export type AvatarAccessoryId =
  | 'none'
  | 'aviator_shades'
  | 'royal_monocle'
  | 'fedora_hat'
  | 'neon_headset'
  | 'gold_crown';

export type AvatarBackdropId =
  | 'classic'
  | 'sunset_saigon'
  | 'jade_palace'
  | 'cyber_grid'
  | 'golden_vault';

export type CosmeticSlot =
  | 'diceSkin'
  | 'vaultStyle'
  | 'hudFrame'
  | 'titleId'
  | 'flexVfx'
  | 'buildingTheme'
  | 'tokenFinish'
  | 'tokenTrail'
  | 'avatarSuit'
  | 'avatarAccessory'
  | 'avatarBackdrop';

export const ALL_COSMETIC_SLOTS: readonly CosmeticSlot[] = [
  'diceSkin',
  'vaultStyle',
  'hudFrame',
  'titleId',
  'flexVfx',
  'buildingTheme',
  'tokenFinish',
  'tokenTrail',
  'avatarSuit',
  'avatarAccessory',
  'avatarBackdrop',
];

export type CosmeticRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface PlayerCosmeticLoadout {
  diceSkin: DiceSkinId;
  vaultStyle: CurrencyStyleId;
  hudFrame: HudFrameId;
  titleId: TitleId;
  flexVfx: FlexVfxId;
  buildingTheme: BuildingThemeId;
  tokenFinish: TokenFinishId;
  tokenTrail: TokenTrailId;
  avatarSuit: AvatarSuitId;
  avatarAccessory: AvatarAccessoryId;
  avatarBackdrop: AvatarBackdropId;
}

export interface CosmeticCatalogItem {
  itemId: string;
  slot: CosmeticSlot;
  value: string;
  name: string;
  description: string;
  rarity: CosmeticRarity;
  priceCoins: number;
  starterUnlocked: boolean;
  previewPrimary: string;
  previewSecondary: string;
}

export interface MatchCoinRewardSummary {
  eligible: boolean;
  ineligibleReason?: string;
  baseCoins: number;
  awardCoins: number;
  dailyBonusCoins: number;
  scaleFactor: number;
  totalCoins: number;
  awardsCount: number;
}

export interface PublicAccountProfile {
  accountId: string;
  username: string;
  displayName: string;
  coins: number;
  unlockedItems: string[];
  loadout: PlayerCosmeticLoadout;
  stats: {
    matchesPlayed: number;
    wins: number;
  };
  lastDailyBonusDate: string | null;
}

export const STARTER_COINS = 500;
export const MIN_REWARD_TURNS = 6;
export const DAILY_FIRST_MATCH_BONUS = 120;
export const AWARD_BONUS_COINS = 30;

export const DEFAULT_COSMETIC_LOADOUT: PlayerCosmeticLoadout = {
  diceSkin: 'classic',
  vaultStyle: 'mixed',
  hudFrame: 'default',
  titleId: 'none',
  flexVfx: 'classic',
  buildingTheme: 'regional_default',
  tokenFinish: 'classic',
  tokenTrail: 'classic',
  avatarSuit: 'classic',
  avatarAccessory: 'none',
  avatarBackdrop: 'classic',
};

export function getCosmeticItemId(slot: CosmeticSlot, value: string): string {
  return `${slot}:${value}`;
}

export const STARTER_UNLOCKED_ITEM_IDS: readonly string[] = [
  getCosmeticItemId('diceSkin', 'classic'),
  getCosmeticItemId('vaultStyle', 'mixed'),
  getCosmeticItemId('vaultStyle', 'cash'),
  getCosmeticItemId('hudFrame', 'default'),
  getCosmeticItemId('titleId', 'none'),
  getCosmeticItemId('titleId', 'rookie_tycoon'),
  getCosmeticItemId('flexVfx', 'classic'),
  getCosmeticItemId('buildingTheme', 'regional_default'),
  getCosmeticItemId('tokenFinish', 'classic'),
  getCosmeticItemId('tokenTrail', 'classic'),
  getCosmeticItemId('avatarSuit', 'classic'),
  getCosmeticItemId('avatarAccessory', 'none'),
  getCosmeticItemId('avatarBackdrop', 'classic'),
];

export interface DiceSkinMeta {
  id: DiceSkinId;
  name: string;
  shortLabel: string;
  baseStops: [string, string, string];
  pipFillHex: string;
  pipHighlightHex: string;
  pipEmissiveHex: number;
  pipEmissiveIntensity: number;
  sparkHex: number;
  ringHex: number;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
}

export const DICE_SKIN_META: Record<DiceSkinId, DiceSkinMeta> = {
  classic: {
    id: 'classic',
    name: 'Hồng Ngọc Kinh Điển',
    shortLabel: 'Hồng Ngọc',
    baseStops: ['#FF5C97', '#E91E63', '#B8144D'],
    pipFillHex: '#FFFFFF',
    pipHighlightHex: '#FCE7F3',
    pipEmissiveHex: 0x000000,
    pipEmissiveIntensity: 0,
    sparkHex: 0xfde047,
    ringHex: 0xffffff,
    roughness: 0.22,
    metalness: 0.08,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  },
  ivory_royal: {
    id: 'ivory_royal',
    name: 'Ngà Hoàng Gia',
    shortLabel: 'Ngà Hoàng Gia',
    baseStops: ['#FFFDF7', '#F5EFE0', '#DED2B8'],
    pipFillHex: '#B45309',
    pipHighlightHex: '#FDE68A',
    pipEmissiveHex: 0x451a03,
    pipEmissiveIntensity: 0.06,
    sparkHex: 0xfbbf24,
    ringHex: 0xfef3c7,
    roughness: 0.26,
    metalness: 0.05,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  },
  imperial_jade: {
    id: 'imperial_jade',
    name: 'Ngọc Bích Cố Đô',
    shortLabel: 'Ngọc Bích',
    baseStops: ['#34D399', '#059669', '#064E3B'],
    pipFillHex: '#FEF3C7',
    pipHighlightHex: '#FDE047',
    pipEmissiveHex: 0x064e3b,
    pipEmissiveIntensity: 0.1,
    sparkHex: 0x34d399,
    ringHex: 0x6ee7b7,
    roughness: 0.18,
    metalness: 0.14,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
  },
  neon_crystal: {
    id: 'neon_crystal',
    name: 'Pha Lê Neon',
    shortLabel: 'Pha Lê Neon',
    baseStops: ['#38BDF8', '#2563EB', '#1E1B4B'],
    pipFillHex: '#67E8F9',
    pipHighlightHex: '#ECFEFF',
    pipEmissiveHex: 0x0ea5e9,
    pipEmissiveIntensity: 0.28,
    sparkHex: 0x38bdf8,
    ringHex: 0x22d3ee,
    roughness: 0.12,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  },
  obsidian_fire: {
    id: 'obsidian_fire',
    name: 'Hắc Diện Thạch Lửa',
    shortLabel: 'Hắc Thạch Lửa',
    baseStops: ['#334155', '#0F172A', '#020617'],
    pipFillHex: '#FB923C',
    pipHighlightHex: '#FDE047',
    pipEmissiveHex: 0xea580c,
    pipEmissiveIntensity: 0.35,
    sparkHex: 0xf97316,
    ringHex: 0xfb923c,
    roughness: 0.36,
    metalness: 0.35,
    clearcoat: 0.68,
    clearcoatRoughness: 0.18,
  },
  gold_9999: {
    id: 'gold_9999',
    name: 'Vàng Ròng 9999',
    shortLabel: 'Vàng 9999',
    baseStops: ['#FDE68A', '#F59E0B', '#B45309'],
    pipFillHex: '#1E293B',
    pipHighlightHex: '#475569',
    pipEmissiveHex: 0x78350f,
    pipEmissiveIntensity: 0.08,
    sparkHex: 0xfde047,
    ringHex: 0xfacc15,
    roughness: 0.18,
    metalness: 0.72,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
  },
};

export interface HudFrameMeta {
  id: HudFrameId;
  name: string;
  shortLabel: string;
  accentHex: string;
  secondaryHex: string;
  cardBg: string;
  borderHex: string;
  shadowCss: string;
  lobbyBgClass: string;
}

export const HUD_FRAME_META: Record<HudFrameId, HudFrameMeta> = {
  default: {
    id: 'default',
    name: 'Khung Ngà Tinh Tế',
    shortLabel: 'Chuẩn',
    accentHex: '#64748B',
    secondaryHex: '#E2E8F0',
    cardBg: 'rgba(250, 248, 243, 0.96)',
    borderHex: '#d5cec0',
    shadowCss: '0 3px 0 rgba(20, 28, 43, 0.08), 0 8px 18px -6px rgba(20, 28, 43, 0.2)',
    lobbyBgClass: 'bg-white border-slate-200',
  },
  emerald_jade: {
    id: 'emerald_jade',
    name: 'Viền Ngọc Lục Bảo',
    shortLabel: 'Ngọc Lục Bảo',
    accentHex: '#10B981',
    secondaryHex: '#A7F3D0',
    cardBg: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
    borderHex: '#10b981',
    shadowCss: '0 3px 0 #059669, 0 10px 22px -6px rgba(16, 185, 129, 0.32)',
    lobbyBgClass: 'bg-gradient-to-br from-emerald-50 to-teal-50 border-emerald-400',
  },
  neon_cyber: {
    id: 'neon_cyber',
    name: 'Viền Cyber Neon',
    shortLabel: 'Cyber Neon',
    accentHex: '#06B6D4',
    secondaryHex: '#6366F1',
    cardBg: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)',
    borderHex: '#22d3ee',
    shadowCss: '0 0 0 1px rgba(34, 211, 238, 0.45), 0 10px 24px -4px rgba(14, 165, 233, 0.45)',
    lobbyBgClass: 'bg-gradient-to-br from-slate-900 to-indigo-950 border-cyan-400 text-white',
  },
  gold_royal: {
    id: 'gold_royal',
    name: 'Khung Vàng Hoàng Gia',
    shortLabel: 'Vàng Hoàng Gia',
    accentHex: '#F59E0B',
    secondaryHex: '#FDE68A',
    cardBg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
    borderHex: '#f59e0b',
    shadowCss: '0 3px 0 #d97706, 0 12px 26px -6px rgba(245, 158, 11, 0.38)',
    lobbyBgClass: 'bg-gradient-to-br from-amber-50 to-yellow-100 border-amber-400',
  },
  obsidian_gold: {
    id: 'obsidian_gold',
    name: 'Hắc Kim Đế Vương',
    shortLabel: 'Hắc Kim',
    accentHex: '#FBBF24',
    secondaryHex: '#1E293B',
    cardBg: 'linear-gradient(135deg, #18181b 0%, #27272a 100%)',
    borderHex: '#fbbf24',
    shadowCss: '0 3px 0 #b45309, 0 12px 26px -4px rgba(251, 191, 36, 0.35)',
    lobbyBgClass: 'bg-gradient-to-br from-zinc-900 to-stone-900 border-amber-400 text-amber-50',
  },
};

export interface TitleMeta {
  id: TitleId;
  name: string;
  shortLabel: string;
  badgeClass: string;
  colorHex: string;
}

export const TITLE_META: Record<TitleId, TitleMeta> = {
  none: {
    id: 'none',
    name: 'Không Danh Hiệu',
    shortLabel: '',
    badgeClass: '',
    colorHex: '#64748B',
  },
  rookie_tycoon: {
    id: 'rookie_tycoon',
    name: 'Tân Thủ Khởi Nghiệp',
    shortLabel: 'Tân Thủ Khởi Nghiệp',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
    colorHex: '#0284C7',
  },
  old_quarter_magnate: {
    id: 'old_quarter_magnate',
    name: 'Trùm Phố Cổ',
    shortLabel: 'Trùm Phố Cổ',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    colorHex: '#D97706',
  },
  golden_landlord: {
    id: 'golden_landlord',
    name: 'Đại Gia Bất Động Sản',
    shortLabel: 'Đại Gia BĐS',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-400',
    colorHex: '#059669',
  },
  monopoly_shark: {
    id: 'monopoly_shark',
    name: 'Cá Mập Thương Trường',
    shortLabel: 'Cá Mập Thương Trường',
    badgeClass: 'bg-indigo-100 text-indigo-900 border-indigo-400',
    colorHex: '#4F46E5',
  },
  property_emperor: {
    id: 'property_emperor',
    name: 'Hoàng Đế Tỷ Phú',
    shortLabel: 'Hoàng Đế Tỷ Phú',
    badgeClass: 'bg-gradient-to-r from-amber-300 to-yellow-200 text-amber-950 border-amber-500',
    colorHex: '#B45309',
  },
};

export interface FlexVfxMeta {
  id: FlexVfxId;
  name: string;
  shortLabel: string;
  ringHex: string;
  glowHex: string;
  badgeText: string;
}

export const FLEX_VFX_META: Record<FlexVfxId, FlexVfxMeta> = {
  classic: {
    id: 'classic',
    name: 'Hào Quang Chuẩn',
    shortLabel: 'Chuẩn',
    ringHex: '#94A3B8',
    glowHex: 'rgba(148, 163, 184, 0.35)',
    badgeText: '✨',
  },
  jade_aurora: {
    id: 'jade_aurora',
    name: 'Cực Quang Ngọc Bích',
    shortLabel: 'Cực Quang Ngọc',
    ringHex: '#10B981',
    glowHex: 'rgba(16, 185, 129, 0.52)',
    badgeText: '🌿',
  },
  neon_pulse: {
    id: 'neon_pulse',
    name: 'Xung Nhịp Neon',
    shortLabel: 'Xung Neon',
    ringHex: '#06B6D4',
    glowHex: 'rgba(6, 182, 212, 0.56)',
    badgeText: '⚡',
  },
  golden_shower: {
    id: 'golden_shower',
    name: 'Mưa Vàng Tỷ Phú',
    shortLabel: 'Mưa Vàng',
    ringHex: '#F59E0B',
    glowHex: 'rgba(245, 158, 11, 0.65)',
    badgeText: '👑',
  },
};

export interface BuildingThemeMeta {
  id: BuildingThemeId;
  name: string;
  shortLabel: string;
  architectureOverride: RegionalArchitectureStyle | null;
  facadeTintHex: number;
  facadeTintMix: number;
  facadeRoughness: number;
  facadeMetalness: number;
  facadeClearcoat: number;
  facadeEmissiveOwnerIntensity: number;
  roofTintHex: number;
  roofTintMix: number;
  roofRoughness: number;
  roofMetalness: number;
  roofClearcoat: number;
  roofEmissiveOwnerIntensity: number;
  padEmissiveOwnerIntensity: number;
}

export const BUILDING_THEME_META: Record<BuildingThemeId, BuildingThemeMeta> = {
  regional_default: {
    id: 'regional_default',
    name: 'Kiến Trúc Vùng Miền',
    shortLabel: 'Theo vùng',
    architectureOverride: null,
    facadeTintHex: 0xffffff,
    facadeTintMix: 0.16,
    facadeRoughness: 0.44,
    facadeMetalness: 0.12,
    facadeClearcoat: 0.48,
    facadeEmissiveOwnerIntensity: 0,
    roofTintHex: 0x000000,
    roofTintMix: 0.2,
    roofRoughness: 0.42,
    roofMetalness: 0.18,
    roofClearcoat: 0.52,
    roofEmissiveOwnerIntensity: 0,
    padEmissiveOwnerIntensity: 0,
  },
  indochine_heritage: {
    id: 'indochine_heritage',
    name: 'Biệt Phủ Đông Dương',
    shortLabel: 'Đông Dương',
    architectureOverride: 'heritage',
    facadeTintHex: 0xfef3c7,
    facadeTintMix: 0.28,
    facadeRoughness: 0.36,
    facadeMetalness: 0.14,
    facadeClearcoat: 0.65,
    facadeEmissiveOwnerIntensity: 0,
    roofTintHex: 0x92400e,
    roofTintMix: 0.22,
    roofRoughness: 0.38,
    roofMetalness: 0.24,
    roofClearcoat: 0.6,
    roofEmissiveOwnerIntensity: 0,
    padEmissiveOwnerIntensity: 0,
  },
  coastal_resort: {
    id: 'coastal_resort',
    name: 'Khu Nghỉ Dưỡng Biển',
    shortLabel: 'Resort Biển',
    architectureOverride: 'coastal',
    facadeTintHex: 0xf8fafc,
    facadeTintMix: 0.36,
    facadeRoughness: 0.32,
    facadeMetalness: 0.08,
    facadeClearcoat: 0.62,
    facadeEmissiveOwnerIntensity: 0,
    roofTintHex: 0x0284c7,
    roofTintMix: 0.18,
    roofRoughness: 0.34,
    roofMetalness: 0.16,
    roofClearcoat: 0.68,
    roofEmissiveOwnerIntensity: 0,
    padEmissiveOwnerIntensity: 0,
  },
  metropolis_glass: {
    id: 'metropolis_glass',
    name: 'Cao Ốc Kính Pha Lê',
    shortLabel: 'Kính Pha Lê',
    architectureOverride: 'metropolis',
    facadeTintHex: 0xe0f2fe,
    facadeTintMix: 0.38,
    facadeRoughness: 0.14,
    facadeMetalness: 0.32,
    facadeClearcoat: 0.96,
    facadeEmissiveOwnerIntensity: 0,
    roofTintHex: 0x38bdf8,
    roofTintMix: 0.16,
    roofRoughness: 0.18,
    roofMetalness: 0.45,
    roofClearcoat: 0.95,
    roofEmissiveOwnerIntensity: 0,
    padEmissiveOwnerIntensity: 0,
  },
  marble_gold: {
    id: 'marble_gold',
    name: 'Cẩm Thạch Mạ Vàng',
    shortLabel: 'Cẩm Thạch Vàng',
    architectureOverride: null,
    facadeTintHex: 0xfff8e7,
    facadeTintMix: 0.56,
    facadeRoughness: 0.22,
    facadeMetalness: 0.22,
    facadeClearcoat: 0.88,
    facadeEmissiveOwnerIntensity: 0,
    roofTintHex: 0xf59e0b,
    roofTintMix: 0.32,
    roofRoughness: 0.2,
    roofMetalness: 0.68,
    roofClearcoat: 0.9,
    roofEmissiveOwnerIntensity: 0,
    padEmissiveOwnerIntensity: 0,
  },
  cyber_neon: {
    id: 'cyber_neon',
    name: 'Thành Phố Cyber Neon',
    shortLabel: 'Cyber Neon',
    architectureOverride: 'metropolis',
    facadeTintHex: 0x0f172a,
    facadeTintMix: 0.72,
    facadeRoughness: 0.24,
    facadeMetalness: 0.55,
    facadeClearcoat: 0.9,
    facadeEmissiveOwnerIntensity: 0.26,
    roofTintHex: 0x1e293b,
    roofTintMix: 0.22,
    roofRoughness: 0.2,
    roofMetalness: 0.6,
    roofClearcoat: 0.92,
    roofEmissiveOwnerIntensity: 0.44,
    padEmissiveOwnerIntensity: 0.26,
  },
};

export interface TokenFinishMeta {
  id: TokenFinishId;
  name: string;
  shortLabel: string;
  suitTintHex: number;
  suitTintMix: number;
  roughness: number;
  metalness: number;
  clearcoat: number;
  ownerEmissiveIntensity: number;
  showPedestalAura: boolean;
  auraTintHex: number;
  auraTintMix: number;
  auraOpacity: number;
}

export const TOKEN_FINISH_META: Record<TokenFinishId, TokenFinishMeta> = {
  classic: {
    id: 'classic',
    name: 'Sơn Bóng Tiêu Chuẩn',
    shortLabel: 'Chuẩn',
    suitTintHex: 0xffffff,
    suitTintMix: 0,
    roughness: 0.38,
    metalness: 0.14,
    clearcoat: 0.65,
    ownerEmissiveIntensity: 0,
    showPedestalAura: false,
    auraTintHex: 0xffffff,
    auraTintMix: 0,
    auraOpacity: 0,
  },
  chrome_mirror: {
    id: 'chrome_mirror',
    name: 'Crom Ánh Gương',
    shortLabel: 'Crom Gương',
    suitTintHex: 0xf1f5f9,
    suitTintMix: 0.26,
    roughness: 0.14,
    metalness: 0.84,
    clearcoat: 1.0,
    ownerEmissiveIntensity: 0.04,
    showPedestalAura: true,
    auraTintHex: 0xe2e8f0,
    auraTintMix: 0.35,
    auraOpacity: 0.58,
  },
  gold_plated: {
    id: 'gold_plated',
    name: 'Ánh Vàng Hoàng Kim',
    shortLabel: 'Ánh Vàng',
    suitTintHex: 0xfbbf24,
    suitTintMix: 0.34,
    roughness: 0.18,
    metalness: 0.78,
    clearcoat: 0.95,
    ownerEmissiveIntensity: 0.08,
    showPedestalAura: true,
    auraTintHex: 0xfde047,
    auraTintMix: 0.42,
    auraOpacity: 0.68,
  },
  midnight_neon: {
    id: 'midnight_neon',
    name: 'Hắc Kim Phát Sáng',
    shortLabel: 'Hắc Neon',
    suitTintHex: 0x0f172a,
    suitTintMix: 0.56,
    roughness: 0.22,
    metalness: 0.62,
    clearcoat: 0.94,
    ownerEmissiveIntensity: 0.38,
    showPedestalAura: true,
    auraTintHex: 0x22d3ee,
    auraTintMix: 0.25,
    auraOpacity: 0.8,
  },
};

export interface TokenTrailMeta {
  id: TokenTrailId;
  name: string;
  shortLabel: string;
  ringHex: number;
  sparkHex: number;
  ringOpacity: number;
  ringMaxScale: number;
  emitSparks: boolean;
}

export const TOKEN_TRAIL_META: Record<TokenTrailId, TokenTrailMeta> = {
  classic: {
    id: 'classic',
    name: 'Bụi Nhẹ Tiêu Chuẩn',
    shortLabel: 'Chuẩn',
    ringHex: 0xf8fafc,
    sparkHex: 0xf8fafc,
    ringOpacity: 0.48,
    ringMaxScale: 1.35,
    emitSparks: false,
  },
  gold_spark: {
    id: 'gold_spark',
    name: 'Tia Vàng Tỷ Phú',
    shortLabel: 'Tia Vàng',
    ringHex: 0xfacc15,
    sparkHex: 0xfde047,
    ringOpacity: 0.68,
    ringMaxScale: 1.56,
    emitSparks: true,
  },
  neon_ring: {
    id: 'neon_ring',
    name: 'Vòng Sóng Neon',
    shortLabel: 'Sóng Neon',
    ringHex: 0x22d3ee,
    sparkHex: 0x38bdf8,
    ringOpacity: 0.72,
    ringMaxScale: 1.62,
    emitSparks: true,
  },
  jade_petal: {
    id: 'jade_petal',
    name: 'Lục Bảo Lưu Quang',
    shortLabel: 'Ngọc Lục Bảo',
    ringHex: 0x34d399,
    sparkHex: 0x6ee7b7,
    ringOpacity: 0.7,
    ringMaxScale: 1.58,
    emitSparks: true,
  },
};

export interface AvatarSuitMeta {
  id: AvatarSuitId;
  name: string;
  shortLabel: string;
  suitHex: number | null;
  lapelHex: number | null;
  accentHex: number | null;
  lapelEmissiveHex: number;
  lapelEmissiveIntensity: number;
}

export const AVATAR_SUIT_META: Record<AvatarSuitId, AvatarSuitMeta> = {
  classic: {
    id: 'classic',
    name: 'Vest Mặc Định Nhân Vật',
    shortLabel: 'Mặc định',
    suitHex: null,
    lapelHex: null,
    accentHex: null,
    lapelEmissiveHex: 0x000000,
    lapelEmissiveIntensity: 0,
  },
  ivory_tuxedo: {
    id: 'ivory_tuxedo',
    name: 'Tuxedo Trắng Ngà',
    shortLabel: 'Tuxedo Ngà',
    suitHex: 0xf8fafc,
    lapelHex: 0x1e293b,
    accentHex: 0xf59e0b,
    lapelEmissiveHex: 0x000000,
    lapelEmissiveIntensity: 0,
  },
  emerald_velvet: {
    id: 'emerald_velvet',
    name: 'Nhung Ngọc Lục Bảo',
    shortLabel: 'Nhung Ngọc',
    suitHex: 0x059669,
    lapelHex: 0x064e3b,
    accentHex: 0xfde047,
    lapelEmissiveHex: 0x064e3b,
    lapelEmissiveIntensity: 0.08,
  },
  midnight_cyber: {
    id: 'midnight_cyber',
    name: 'Áo Choàng Cyber Đêm',
    shortLabel: 'Cyber Đêm',
    suitHex: 0x0f172a,
    lapelHex: 0x06b6d4,
    accentHex: 0x38bdf8,
    lapelEmissiveHex: 0x0891b2,
    lapelEmissiveIntensity: 0.36,
  },
  imperial_gold: {
    id: 'imperial_gold',
    name: 'Hoàng Bào Vàng Ròng',
    shortLabel: 'Hoàng Bào',
    suitHex: 0xd97706,
    lapelHex: 0x18181b,
    accentHex: 0xfef08a,
    lapelEmissiveHex: 0xb45309,
    lapelEmissiveIntensity: 0.14,
  },
};

export interface AvatarAccessoryMeta {
  id: AvatarAccessoryId;
  name: string;
  shortLabel: string;
}

export const AVATAR_ACCESSORY_META: Record<AvatarAccessoryId, AvatarAccessoryMeta> = {
  none: {
    id: 'none',
    name: 'Không Phụ Kiện',
    shortLabel: 'Mặc định',
  },
  aviator_shades: {
    id: 'aviator_shades',
    name: 'Kính Phi Công Vàng',
    shortLabel: 'Kính Phi Công',
  },
  royal_monocle: {
    id: 'royal_monocle',
    name: 'Kính Một Mắt Hoàng Gia',
    shortLabel: 'Kính Một Mắt',
  },
  fedora_hat: {
    id: 'fedora_hat',
    name: 'Mũ Phớt Tài Phiệt',
    shortLabel: 'Mũ Phớt',
  },
  neon_headset: {
    id: 'neon_headset',
    name: 'Tai Nghe Cyber Neon',
    shortLabel: 'Tai Nghe Neon',
  },
  gold_crown: {
    id: 'gold_crown',
    name: 'Vương Miện Đế Vương 24K',
    shortLabel: 'Vương Miện 24K',
  },
};

export interface AvatarBackdropMeta {
  id: AvatarBackdropId;
  name: string;
  shortLabel: string;
  gradient: [string, string] | null;
  isDark: boolean;
}

export const AVATAR_BACKDROP_META: Record<AvatarBackdropId, AvatarBackdropMeta> = {
  classic: {
    id: 'classic',
    name: 'Nền Chân Dung Chuẩn',
    shortLabel: 'Mặc định',
    gradient: null,
    isDark: false,
  },
  sunset_saigon: {
    id: 'sunset_saigon',
    name: 'Hoàng Hôn Sài Gòn',
    shortLabel: 'Hoàng Hôn',
    gradient: ['#ffedd5', '#f97316'],
    isDark: false,
  },
  jade_palace: {
    id: 'jade_palace',
    name: 'Cung Điện Ngọc Bích',
    shortLabel: 'Ngọc Bích',
    gradient: ['#d1fae5', '#059669'],
    isDark: false,
  },
  cyber_grid: {
    id: 'cyber_grid',
    name: 'Ánh Đêm Cyber',
    shortLabel: 'Cyber Đêm',
    gradient: ['#0f172a', '#1d4ed8'],
    isDark: true,
  },
  golden_vault: {
    id: 'golden_vault',
    name: 'Kho Vàng Tỷ Phú',
    shortLabel: 'Kho Vàng',
    gradient: ['#fef3c7', '#d97706'],
    isDark: false,
  },
};

export const COSMETIC_CATALOG: CosmeticCatalogItem[] = [
  // Dice Skins
  {
    itemId: getCosmeticItemId('diceSkin', 'classic'),
    slot: 'diceSkin',
    value: 'classic',
    name: DICE_SKIN_META.classic.name,
    description: 'Bộ xúc xắc hồng ngọc sơn bóng mặc định.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#E91E63',
    previewSecondary: '#FFFFFF',
  },
  {
    itemId: getCosmeticItemId('diceSkin', 'ivory_royal'),
    slot: 'diceSkin',
    value: 'ivory_royal',
    name: DICE_SKIN_META.ivory_royal.name,
    description: 'Xúc xắc ngà voi cổ điển chấm vàng đồng sang trọng.',
    rarity: 'rare',
    priceCoins: 180,
    starterUnlocked: false,
    previewPrimary: '#F5EFE0',
    previewSecondary: '#B45309',
  },
  {
    itemId: getCosmeticItemId('diceSkin', 'imperial_jade'),
    slot: 'diceSkin',
    value: 'imperial_jade',
    name: DICE_SKIN_META.imperial_jade.name,
    description: 'Ngọc bích xanh mướt cùng tia sáng ngọc lục bảo khi tung.',
    rarity: 'rare',
    priceCoins: 280,
    starterUnlocked: false,
    previewPrimary: '#059669',
    previewSecondary: '#FEF3C7',
  },
  {
    itemId: getCosmeticItemId('diceSkin', 'neon_crystal'),
    slot: 'diceSkin',
    value: 'neon_crystal',
    name: DICE_SKIN_META.neon_crystal.name,
    description: 'Pha lê xanh lam phát sáng chấm neon cực nổi bật.',
    rarity: 'epic',
    priceCoins: 420,
    starterUnlocked: false,
    previewPrimary: '#2563EB',
    previewSecondary: '#67E8F9',
  },
  {
    itemId: getCosmeticItemId('diceSkin', 'obsidian_fire'),
    slot: 'diceSkin',
    value: 'obsidian_fire',
    name: DICE_SKIN_META.obsidian_fire.name,
    description: 'Đá núi lửa đen tuyền cùng chấm dung nham rực lửa.',
    rarity: 'epic',
    priceCoins: 550,
    starterUnlocked: false,
    previewPrimary: '#0F172A',
    previewSecondary: '#FB923C',
  },
  {
    itemId: getCosmeticItemId('diceSkin', 'gold_9999'),
    slot: 'diceSkin',
    value: 'gold_9999',
    name: DICE_SKIN_META.gold_9999.name,
    description: 'Xúc xắc vàng 9999 ánh kim lấp lánh đẳng cấp đại gia.',
    rarity: 'legendary',
    priceCoins: 750,
    starterUnlocked: false,
    previewPrimary: '#F59E0B',
    previewSecondary: '#1E293B',
  },

  // Vault Styles
  {
    itemId: getCosmeticItemId('vaultStyle', 'mixed'),
    slot: 'vaultStyle',
    value: 'mixed',
    name: 'Hỗn hợp Thực tế',
    description: 'Tiền chẵn xếp cọc Polymer, tiền lẻ xếp cột Xu kim loại.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#0EA5B7',
    previewSecondary: '#FACC15',
  },
  {
    itemId: getCosmeticItemId('vaultStyle', 'cash'),
    slot: 'vaultStyle',
    value: 'cash',
    name: 'Tiền mặt Polymer',
    description: 'Cọc tiền Polymer 500K · 200K · 100K đóng đai sang trọng.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#22C55E',
    previewSecondary: '#0EA5B7',
  },
  {
    itemId: getCosmeticItemId('vaultStyle', 'coins'),
    slot: 'vaultStyle',
    value: 'coins',
    name: 'Tiền xu Kim loại',
    description: 'Cột xu Vàng ròng · Bạc sáng · Đồng đỏ dập nổi riêng của bạn.',
    rarity: 'rare',
    priceCoins: 220,
    starterUnlocked: false,
    previewPrimary: '#FACC15',
    previewSecondary: '#E2E8F0',
  },
  {
    itemId: getCosmeticItemId('vaultStyle', 'bullion'),
    slot: 'vaultStyle',
    value: 'bullion',
    name: 'Thỏi vàng & Chip',
    description: 'Thỏi vàng 9999 bóng gương kèm chồng Chip Tỷ phú bay trên bàn.',
    rarity: 'epic',
    priceCoins: 480,
    starterUnlocked: false,
    previewPrimary: '#FBBF24',
    previewSecondary: '#EF4444',
  },

  // HUD Frames
  {
    itemId: getCosmeticItemId('hudFrame', 'default'),
    slot: 'hudFrame',
    value: 'default',
    name: HUD_FRAME_META.default.name,
    description: 'Thẻ thông tin nền ngà ấm tiêu chuẩn.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#FAF8F3',
    previewSecondary: '#64748B',
  },
  {
    itemId: getCosmeticItemId('hudFrame', 'emerald_jade'),
    slot: 'hudFrame',
    value: 'emerald_jade',
    name: HUD_FRAME_META.emerald_jade.name,
    description: 'Khung thẻ ngọc lục bảo thanh lịch tỏa sáng nhẹ.',
    rarity: 'rare',
    priceCoins: 200,
    starterUnlocked: false,
    previewPrimary: '#10B981',
    previewSecondary: '#A7F3D0',
  },
  {
    itemId: getCosmeticItemId('hudFrame', 'neon_cyber'),
    slot: 'hudFrame',
    value: 'neon_cyber',
    name: HUD_FRAME_META.neon_cyber.name,
    description: 'Nền tối viền Cyan Neon tương lai nổi bật ở góc màn hình.',
    rarity: 'epic',
    priceCoins: 360,
    starterUnlocked: false,
    previewPrimary: '#0F172A',
    previewSecondary: '#22D3EE',
  },
  {
    itemId: getCosmeticItemId('hudFrame', 'gold_royal'),
    slot: 'hudFrame',
    value: 'gold_royal',
    name: HUD_FRAME_META.gold_royal.name,
    description: 'Khung thẻ dát vàng hoàng gia rực rỡ.',
    rarity: 'epic',
    priceCoins: 520,
    starterUnlocked: false,
    previewPrimary: '#F59E0B',
    previewSecondary: '#FEF3C7',
  },
  {
    itemId: getCosmeticItemId('hudFrame', 'obsidian_gold'),
    slot: 'hudFrame',
    value: 'obsidian_gold',
    name: HUD_FRAME_META.obsidian_gold.name,
    description: 'Khung Hắc Kim Đế Vương viền vàng kim quyền lực.',
    rarity: 'legendary',
    priceCoins: 780,
    starterUnlocked: false,
    previewPrimary: '#18181B',
    previewSecondary: '#FBBF24',
  },

  // Titles
  {
    itemId: getCosmeticItemId('titleId', 'none'),
    slot: 'titleId',
    value: 'none',
    name: TITLE_META.none.name,
    description: 'Ẩn danh hiệu bên dưới tên nhân vật.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#94A3B8',
    previewSecondary: '#E2E8F0',
  },
  {
    itemId: getCosmeticItemId('titleId', 'rookie_tycoon'),
    slot: 'titleId',
    value: 'rookie_tycoon',
    name: TITLE_META.rookie_tycoon.name,
    description: 'Danh hiệu khởi đầu dành cho tỷ phú mới gia nhập.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#0284C7',
    previewSecondary: '#E0F2FE',
  },
  {
    itemId: getCosmeticItemId('titleId', 'old_quarter_magnate'),
    slot: 'titleId',
    value: 'old_quarter_magnate',
    name: TITLE_META.old_quarter_magnate.name,
    description: 'Khẳng định bản lĩnh tay chơi sành sỏi phố cổ.',
    rarity: 'rare',
    priceCoins: 160,
    starterUnlocked: false,
    previewPrimary: '#D97706',
    previewSecondary: '#FEF3C7',
  },
  {
    itemId: getCosmeticItemId('titleId', 'golden_landlord'),
    slot: 'titleId',
    value: 'golden_landlord',
    name: TITLE_META.golden_landlord.name,
    description: 'Chuyên gia thâu tóm đất vàng khắp bản đồ Việt Nam.',
    rarity: 'rare',
    priceCoins: 320,
    starterUnlocked: false,
    previewPrimary: '#059669',
    previewSecondary: '#D1FAE5',
  },
  {
    itemId: getCosmeticItemId('titleId', 'monopoly_shark'),
    slot: 'titleId',
    value: 'monopoly_shark',
    name: TITLE_META.monopoly_shark.name,
    description: 'Nỗi khiếp sợ ở mọi thương vụ mua lại 2x.',
    rarity: 'epic',
    priceCoins: 500,
    starterUnlocked: false,
    previewPrimary: '#4F46E5',
    previewSecondary: '#E0E7FF',
  },
  {
    itemId: getCosmeticItemId('titleId', 'property_emperor'),
    slot: 'titleId',
    value: 'property_emperor',
    name: TITLE_META.property_emperor.name,
    description: 'Danh hiệu tối thượng hiển thị trên cả HUD lẫn Victory Card.',
    rarity: 'legendary',
    priceCoins: 800,
    starterUnlocked: false,
    previewPrimary: '#B45309',
    previewSecondary: '#FDE047',
  },

  // Flex VFX
  {
    itemId: getCosmeticItemId('flexVfx', 'classic'),
    slot: 'flexVfx',
    value: 'classic',
    name: FLEX_VFX_META.classic.name,
    description: 'Hiệu ứng lóe sáng tiêu chuẩn khi thu tiền lớn hoặc xây Khách sạn.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#94A3B8',
    previewSecondary: '#F8FAFC',
  },
  {
    itemId: getCosmeticItemId('flexVfx', 'jade_aurora'),
    slot: 'flexVfx',
    value: 'jade_aurora',
    name: FLEX_VFX_META.jade_aurora.name,
    description: 'Sóng cực quang xanh ngọc bùng lên trên thẻ mỗi lần hốt bạc.',
    rarity: 'rare',
    priceCoins: 240,
    starterUnlocked: false,
    previewPrimary: '#10B981',
    previewSecondary: '#6EE7B7',
  },
  {
    itemId: getCosmeticItemId('flexVfx', 'neon_pulse'),
    slot: 'flexVfx',
    value: 'neon_pulse',
    name: FLEX_VFX_META.neon_pulse.name,
    description: 'Xung điện neon chớp sáng khi bạn xây Khách sạn hoặc thu tiền thuê đậm.',
    rarity: 'epic',
    priceCoins: 390,
    starterUnlocked: false,
    previewPrimary: '#06B6D4',
    previewSecondary: '#818CF8',
  },
  {
    itemId: getCosmeticItemId('flexVfx', 'golden_shower'),
    slot: 'flexVfx',
    value: 'golden_shower',
    name: FLEX_VFX_META.golden_shower.name,
    description: 'Hào quang hoàng kim rực rỡ phô diễn đẳng cấp tỷ phú mỗi pha ăn tiền lớn.',
    rarity: 'legendary',
    priceCoins: 640,
    starterUnlocked: false,
    previewPrimary: '#F59E0B',
    previewSecondary: '#FDE047',
  },

  // Building Themes (Phase 2)
  {
    itemId: getCosmeticItemId('buildingTheme', 'regional_default'),
    slot: 'buildingTheme',
    value: 'regional_default',
    name: BUILDING_THEME_META.regional_default.name,
    description: 'Giữ kiến trúc đặc trưng Bắc - Trung - Nam của từng ô đất và viền màu chủ sở hữu.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#94A3B8',
    previewSecondary: '#E2E8F0',
  },
  {
    itemId: getCosmeticItemId('buildingTheme', 'indochine_heritage'),
    slot: 'buildingTheme',
    value: 'indochine_heritage',
    name: BUILDING_THEME_META.indochine_heritage.name,
    description: 'Biến toàn bộ công trình bạn sở hữu thành mái ngói cổ điển Đông Dương sang trọng.',
    rarity: 'rare',
    priceCoins: 260,
    starterUnlocked: false,
    previewPrimary: '#D97706',
    previewSecondary: '#FEF3C7',
  },
  {
    itemId: getCosmeticItemId('buildingTheme', 'coastal_resort'),
    slot: 'buildingTheme',
    value: 'coastal_resort',
    name: BUILDING_THEME_META.coastal_resort.name,
    description: 'Dinh thự biển với ban công Địa Trung Hải tinh tế kết hợp màu đội rõ nét.',
    rarity: 'rare',
    priceCoins: 280,
    starterUnlocked: false,
    previewPrimary: '#0284C7',
    previewSecondary: '#F8FAFC',
  },
  {
    itemId: getCosmeticItemId('buildingTheme', 'metropolis_glass'),
    slot: 'buildingTheme',
    value: 'metropolis_glass',
    name: BUILDING_THEME_META.metropolis_glass.name,
    description: 'Tháp kính pha lê siêu bóng phủ clearcoat hiện đại mang đậm dấu ấn chủ sở hữu.',
    rarity: 'epic',
    priceCoins: 340,
    starterUnlocked: false,
    previewPrimary: '#38BDF8',
    previewSecondary: '#E0F2FE',
  },
  {
    itemId: getCosmeticItemId('buildingTheme', 'marble_gold'),
    slot: 'buildingTheme',
    value: 'marble_gold',
    name: BUILDING_THEME_META.marble_gold.name,
    description: 'Mặt tiền đá cẩm thạch ngà phối mái ánh vàng đẳng cấp, vẫn nổi bật màu người chơi.',
    rarity: 'epic',
    priceCoins: 480,
    starterUnlocked: false,
    previewPrimary: '#F59E0B',
    previewSecondary: '#FFF8E7',
  },
  {
    itemId: getCosmeticItemId('buildingTheme', 'cyber_neon'),
    slot: 'buildingTheme',
    value: 'cyber_neon',
    name: BUILDING_THEME_META.cyber_neon.name,
    description: 'Tòa nhà hắc thạch công nghệ cao phát sáng viền neon theo chính màu của bạn.',
    rarity: 'legendary',
    priceCoins: 580,
    starterUnlocked: false,
    previewPrimary: '#0F172A',
    previewSecondary: '#22D3EE',
  },

  // Token Finishes (Phase 2)
  {
    itemId: getCosmeticItemId('tokenFinish', 'classic'),
    slot: 'tokenFinish',
    value: 'classic',
    name: TOKEN_FINISH_META.classic.name,
    description: 'Lớp sơn bóng tiêu chuẩn giữ trọn sắc màu đặc trưng của từng nhân vật.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#64748B',
    previewSecondary: '#F8FAFC',
  },
  {
    itemId: getCosmeticItemId('tokenFinish', 'chrome_mirror'),
    slot: 'tokenFinish',
    value: 'chrome_mirror',
    name: TOKEN_FINISH_META.chrome_mirror.name,
    description: 'Phủ kim loại crom phản chiếu ánh sáng kèm vòng hào quang quanh bệ đứng.',
    rarity: 'rare',
    priceCoins: 240,
    starterUnlocked: false,
    previewPrimary: '#CBD5E1',
    previewSecondary: '#FFFFFF',
  },
  {
    itemId: getCosmeticItemId('tokenFinish', 'gold_plated'),
    slot: 'tokenFinish',
    value: 'gold_plated',
    name: TOKEN_FINISH_META.gold_plated.name,
    description: 'Ánh kim mạ vàng sang trọng trên bộ vest quân cờ cùng vòng sáng dưới chân.',
    rarity: 'epic',
    priceCoins: 420,
    starterUnlocked: false,
    previewPrimary: '#F59E0B',
    previewSecondary: '#FEF08A',
  },
  {
    itemId: getCosmeticItemId('tokenFinish', 'midnight_neon'),
    slot: 'tokenFinish',
    value: 'midnight_neon',
    name: TOKEN_FINISH_META.midnight_neon.name,
    description: 'Lớp giáp hắc kim phát sáng hào quang theo màu chủ sở hữu trên bàn cờ.',
    rarity: 'legendary',
    priceCoins: 520,
    starterUnlocked: false,
    previewPrimary: '#0F172A',
    previewSecondary: '#22D3EE',
  },

  // Token Hop Trails (Phase 2)
  {
    itemId: getCosmeticItemId('tokenTrail', 'classic'),
    slot: 'tokenTrail',
    value: 'classic',
    name: TOKEN_TRAIL_META.classic.name,
    description: 'Vòng bụi trắng nhẹ mỗi bước quân cờ tiếp đất.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#94A3B8',
    previewSecondary: '#F8FAFC',
  },
  {
    itemId: getCosmeticItemId('tokenTrail', 'gold_spark'),
    slot: 'tokenTrail',
    value: 'gold_spark',
    name: TOKEN_TRAIL_META.gold_spark.name,
    description: 'Tỏa tia sáng vàng lấp lánh mỗi bước di chuyển qua từng ô đất.',
    rarity: 'rare',
    priceCoins: 220,
    starterUnlocked: false,
    previewPrimary: '#FACC15',
    previewSecondary: '#FEF9C3',
  },
  {
    itemId: getCosmeticItemId('tokenTrail', 'neon_ring'),
    slot: 'tokenTrail',
    value: 'neon_ring',
    name: TOKEN_TRAIL_META.neon_ring.name,
    description: 'Vòng sóng xung kích xanh neon kèm tia năng lượng sau mỗi bước nhảy.',
    rarity: 'epic',
    priceCoins: 340,
    starterUnlocked: false,
    previewPrimary: '#06B6D4',
    previewSecondary: '#A5F3FC',
  },
  {
    itemId: getCosmeticItemId('tokenTrail', 'jade_petal'),
    slot: 'tokenTrail',
    value: 'jade_petal',
    name: TOKEN_TRAIL_META.jade_petal.name,
    description: 'Vệt ngọc lục bảo phát tán tinh thể xanh mượt mà khi di chuyển.',
    rarity: 'epic',
    priceCoins: 380,
    starterUnlocked: false,
    previewPrimary: '#10B981',
    previewSecondary: '#A7F3D0',
  },

  // Avatar Suit Palettes (Phase 2)
  {
    itemId: getCosmeticItemId('avatarSuit', 'classic'),
    slot: 'avatarSuit',
    value: 'classic',
    name: AVATAR_SUIT_META.classic.name,
    description: 'Trang phục vest nguyên bản gắn liền với tính cách từng tỷ phú.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#64748B',
    previewSecondary: '#CBD5E1',
  },
  {
    itemId: getCosmeticItemId('avatarSuit', 'ivory_tuxedo'),
    slot: 'avatarSuit',
    value: 'ivory_tuxedo',
    name: AVATAR_SUIT_META.ivory_tuxedo.name,
    description: 'Bộ tuxedo trắng ngà ve đen cổ điển điểm nhấn khuy vàng tinh tế.',
    rarity: 'rare',
    priceCoins: 260,
    starterUnlocked: false,
    previewPrimary: '#F8FAFC',
    previewSecondary: '#1E293B',
  },
  {
    itemId: getCosmeticItemId('avatarSuit', 'emerald_velvet'),
    slot: 'avatarSuit',
    value: 'emerald_velvet',
    name: AVATAR_SUIT_META.emerald_velvet.name,
    description: 'Áo vest nhung xanh lục bảo sang trọng phối phụ kiện vàng kim.',
    rarity: 'rare',
    priceCoins: 320,
    starterUnlocked: false,
    previewPrimary: '#059669',
    previewSecondary: '#FDE047',
  },
  {
    itemId: getCosmeticItemId('avatarSuit', 'midnight_cyber'),
    slot: 'avatarSuit',
    value: 'midnight_cyber',
    name: AVATAR_SUIT_META.midnight_cyber.name,
    description: 'Vest đen tuyền với đường viền cổ áo neon xanh phát quang hiện đại.',
    rarity: 'epic',
    priceCoins: 440,
    starterUnlocked: false,
    previewPrimary: '#0F172A',
    previewSecondary: '#06B6D4',
  },
  {
    itemId: getCosmeticItemId('avatarSuit', 'imperial_gold'),
    slot: 'avatarSuit',
    value: 'imperial_gold',
    name: AVATAR_SUIT_META.imperial_gold.name,
    description: 'Bộ lễ phục vàng hoàng gia phối ve đen quyền lực trên chân dung 3D.',
    rarity: 'legendary',
    priceCoins: 560,
    starterUnlocked: false,
    previewPrimary: '#D97706',
    previewSecondary: '#FEF08A',
  },

  // Avatar 3D Accessories (Phase 2)
  {
    itemId: getCosmeticItemId('avatarAccessory', 'none'),
    slot: 'avatarAccessory',
    value: 'none',
    name: AVATAR_ACCESSORY_META.none.name,
    description: 'Giữ diện mạo gọn gàng nguyên bản của nhân vật 3D.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#94A3B8',
    previewSecondary: '#E2E8F0',
  },
  {
    itemId: getCosmeticItemId('avatarAccessory', 'aviator_shades'),
    slot: 'avatarAccessory',
    value: 'aviator_shades',
    name: AVATAR_ACCESSORY_META.aviator_shades.name,
    description: 'Cặp kính mát phi công gọng vàng phản chiếu phong thái doanh nhân.',
    rarity: 'rare',
    priceCoins: 220,
    starterUnlocked: false,
    previewPrimary: '#1E293B',
    previewSecondary: '#FBBF24',
  },
  {
    itemId: getCosmeticItemId('avatarAccessory', 'royal_monocle'),
    slot: 'avatarAccessory',
    value: 'royal_monocle',
    name: AVATAR_ACCESSORY_META.royal_monocle.name,
    description: 'Kính một mắt gọng vàng kèm dây xích mảnh đầy chất quý tộc.',
    rarity: 'rare',
    priceCoins: 280,
    starterUnlocked: false,
    previewPrimary: '#F59E0B',
    previewSecondary: '#BAE6FD',
  },
  {
    itemId: getCosmeticItemId('avatarAccessory', 'fedora_hat'),
    slot: 'avatarAccessory',
    value: 'fedora_hat',
    name: AVATAR_ACCESSORY_META.fedora_hat.name,
    description: 'Mũ phớt vành rộng đai vàng lịch lãm nghiêng nhẹ đầy phong cách.',
    rarity: 'epic',
    priceCoins: 360,
    starterUnlocked: false,
    previewPrimary: '#334155',
    previewSecondary: '#FACC15',
  },
  {
    itemId: getCosmeticItemId('avatarAccessory', 'neon_headset'),
    slot: 'avatarAccessory',
    value: 'neon_headset',
    name: AVATAR_ACCESSORY_META.neon_headset.name,
    description: 'Tai nghe chụp đầu viền đèn LED xanh cyan phát sáng nổi bật.',
    rarity: 'epic',
    priceCoins: 440,
    starterUnlocked: false,
    previewPrimary: '#0F172A',
    previewSecondary: '#22D3EE',
  },
  {
    itemId: getCosmeticItemId('avatarAccessory', 'gold_crown'),
    slot: 'avatarAccessory',
    value: 'gold_crown',
    name: AVATAR_ACCESSORY_META.gold_crown.name,
    description: 'Vương miện vàng 24K nạm hồng ngọc tôn vinh ngôi vị bá chủ sàn đấu.',
    rarity: 'legendary',
    priceCoins: 620,
    starterUnlocked: false,
    previewPrimary: '#F59E0B',
    previewSecondary: '#F43F5E',
  },

  // Avatar Card Backdrops (Phase 2)
  {
    itemId: getCosmeticItemId('avatarBackdrop', 'classic'),
    slot: 'avatarBackdrop',
    value: 'classic',
    name: AVATAR_BACKDROP_META.classic.name,
    description: 'Phông nền chân dung theo tông màu mặc định của từng nhân vật.',
    rarity: 'common',
    priceCoins: 0,
    starterUnlocked: true,
    previewPrimary: '#E2E8F0',
    previewSecondary: '#FFFFFF',
  },
  {
    itemId: getCosmeticItemId('avatarBackdrop', 'sunset_saigon'),
    slot: 'avatarBackdrop',
    value: 'sunset_saigon',
    name: AVATAR_BACKDROP_META.sunset_saigon.name,
    description: 'Ánh chiều cam rực rỡ làm nổi bật chân dung 3D trên HUD và sảnh.',
    rarity: 'rare',
    priceCoins: 180,
    starterUnlocked: false,
    previewPrimary: '#F97316',
    previewSecondary: '#FFEDD5',
  },
  {
    itemId: getCosmeticItemId('avatarBackdrop', 'jade_palace'),
    slot: 'avatarBackdrop',
    value: 'jade_palace',
    name: AVATAR_BACKDROP_META.jade_palace.name,
    description: 'Phông nền xanh ngọc thanh lịch dịu mắt mang hơi thở cung đình.',
    rarity: 'rare',
    priceCoins: 240,
    starterUnlocked: false,
    previewPrimary: '#059669',
    previewSecondary: '#D1FAE5',
  },
  {
    itemId: getCosmeticItemId('avatarBackdrop', 'cyber_grid'),
    slot: 'avatarBackdrop',
    value: 'cyber_grid',
    name: AVATAR_BACKDROP_META.cyber_grid.name,
    description: 'Nền xanh thẫm tương lai cực hợp với vest và kính cyber neon.',
    rarity: 'epic',
    priceCoins: 360,
    starterUnlocked: false,
    previewPrimary: '#0F172A',
    previewSecondary: '#1D4ED8',
  },
  {
    itemId: getCosmeticItemId('avatarBackdrop', 'golden_vault'),
    slot: 'avatarBackdrop',
    value: 'golden_vault',
    name: AVATAR_BACKDROP_META.golden_vault.name,
    description: 'Hào quang kho vàng rực rỡ phía sau nhân vật trên mọi bảng xếp hạng.',
    rarity: 'legendary',
    priceCoins: 480,
    starterUnlocked: false,
    previewPrimary: '#D97706',
    previewSecondary: '#FEF3C7',
  },
];

const CATALOG_BY_ID = new Map<string, CosmeticCatalogItem>(
  COSMETIC_CATALOG.map((item) => [item.itemId, item])
);

export function findCosmeticItem(itemId: string): CosmeticCatalogItem | null {
  return CATALOG_BY_ID.get(itemId) ?? null;
}

export function getDiceSkinMeta(id?: DiceSkinId | null): DiceSkinMeta {
  if (id && id in DICE_SKIN_META) {
    return DICE_SKIN_META[id];
  }
  return DICE_SKIN_META.classic;
}

export function getHudFrameMeta(id?: HudFrameId | null): HudFrameMeta {
  if (id && id in HUD_FRAME_META) {
    return HUD_FRAME_META[id];
  }
  return HUD_FRAME_META.default;
}

export function getTitleMeta(id?: TitleId | null): TitleMeta {
  if (id && id in TITLE_META) {
    return TITLE_META[id];
  }
  return TITLE_META.none;
}

export function getFlexVfxMeta(id?: FlexVfxId | null): FlexVfxMeta {
  if (id && id in FLEX_VFX_META) {
    return FLEX_VFX_META[id];
  }
  return FLEX_VFX_META.classic;
}

export function getBuildingThemeMeta(id?: BuildingThemeId | null): BuildingThemeMeta {
  if (id && id in BUILDING_THEME_META) {
    return BUILDING_THEME_META[id];
  }
  return BUILDING_THEME_META.regional_default;
}

export function getTokenFinishMeta(id?: TokenFinishId | null): TokenFinishMeta {
  if (id && id in TOKEN_FINISH_META) {
    return TOKEN_FINISH_META[id];
  }
  return TOKEN_FINISH_META.classic;
}

export function getTokenTrailMeta(id?: TokenTrailId | null): TokenTrailMeta {
  if (id && id in TOKEN_TRAIL_META) {
    return TOKEN_TRAIL_META[id];
  }
  return TOKEN_TRAIL_META.classic;
}

export function getAvatarSuitMeta(id?: AvatarSuitId | null): AvatarSuitMeta {
  if (id && id in AVATAR_SUIT_META) {
    return AVATAR_SUIT_META[id];
  }
  return AVATAR_SUIT_META.classic;
}

export function getAvatarAccessoryMeta(id?: AvatarAccessoryId | null): AvatarAccessoryMeta {
  if (id && id in AVATAR_ACCESSORY_META) {
    return AVATAR_ACCESSORY_META[id];
  }
  return AVATAR_ACCESSORY_META.none;
}

export function getAvatarBackdropMeta(id?: AvatarBackdropId | null): AvatarBackdropMeta {
  if (id && id in AVATAR_BACKDROP_META) {
    return AVATAR_BACKDROP_META[id];
  }
  return AVATAR_BACKDROP_META.classic;
}

export function isValidVaultStyle(val: unknown): val is CurrencyStyleId {
  return val === 'mixed' || val === 'cash' || val === 'coins' || val === 'bullion';
}

export function sanitizeCosmeticLoadout(
  raw: Partial<PlayerCosmeticLoadout> | null | undefined,
  unlockedItemIds?: readonly string[]
): PlayerCosmeticLoadout {
  const unlockedSet = unlockedItemIds ? new Set(unlockedItemIds) : null;
  const isAllowed = (slot: CosmeticSlot, value: string): boolean => {
    const id = getCosmeticItemId(slot, value);
    if (!CATALOG_BY_ID.has(id)) return false;
    if (!unlockedSet) return true;
    return unlockedSet.has(id) || STARTER_UNLOCKED_ITEM_IDS.includes(id);
  };

  const resolveSlot = <T extends string>(
    slot: CosmeticSlot,
    rawValue: unknown,
    fallback: T
  ): T => {
    const str = typeof rawValue === 'string' ? rawValue : '';
    return isAllowed(slot, str) ? (str as T) : fallback;
  };

  return {
    diceSkin: resolveSlot('diceSkin', raw?.diceSkin, DEFAULT_COSMETIC_LOADOUT.diceSkin),
    vaultStyle: resolveSlot('vaultStyle', raw?.vaultStyle, DEFAULT_COSMETIC_LOADOUT.vaultStyle),
    hudFrame: resolveSlot('hudFrame', raw?.hudFrame, DEFAULT_COSMETIC_LOADOUT.hudFrame),
    titleId: resolveSlot('titleId', raw?.titleId, DEFAULT_COSMETIC_LOADOUT.titleId),
    flexVfx: resolveSlot('flexVfx', raw?.flexVfx, DEFAULT_COSMETIC_LOADOUT.flexVfx),
    buildingTheme: resolveSlot(
      'buildingTheme',
      raw?.buildingTheme,
      DEFAULT_COSMETIC_LOADOUT.buildingTheme
    ),
    tokenFinish: resolveSlot(
      'tokenFinish',
      raw?.tokenFinish,
      DEFAULT_COSMETIC_LOADOUT.tokenFinish
    ),
    tokenTrail: resolveSlot(
      'tokenTrail',
      raw?.tokenTrail,
      DEFAULT_COSMETIC_LOADOUT.tokenTrail
    ),
    avatarSuit: resolveSlot(
      'avatarSuit',
      raw?.avatarSuit,
      DEFAULT_COSMETIC_LOADOUT.avatarSuit
    ),
    avatarAccessory: resolveSlot(
      'avatarAccessory',
      raw?.avatarAccessory,
      DEFAULT_COSMETIC_LOADOUT.avatarAccessory
    ),
    avatarBackdrop: resolveSlot(
      'avatarBackdrop',
      raw?.avatarBackdrop,
      DEFAULT_COSMETIC_LOADOUT.avatarBackdrop
    ),
  };
}

/**
 * Computes calendar date key (YYYY-MM-DD) in Vietnam timezone (UTC+7).
 */
export function formatVietnamDateKey(timestampMs = Date.now()): string {
  const shifted = new Date(timestampMs + 7 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

export interface ComputeMatchCoinRewardInput {
  turnCount: number;
  rankIndex: number;
  isTeamMode: boolean;
  isTeamWinner: boolean;
  humanCount: number;
  awardsCount: number;
  eligibleForDailyBonus: boolean;
}

export function computeOnlineMatchCoinReward(
  input: ComputeMatchCoinRewardInput
): MatchCoinRewardSummary {
  const safeTurns = Number.isFinite(input.turnCount) ? Math.floor(input.turnCount) : 0;
  if (safeTurns < MIN_REWARD_TURNS) {
    return {
      eligible: false,
      ineligibleReason: `Ván đấu cần tối thiểu ${MIN_REWARD_TURNS} lượt mới được tính thưởng Xu.`,
      baseCoins: 0,
      awardCoins: 0,
      dailyBonusCoins: 0,
      scaleFactor: 0,
      totalCoins: 0,
      awardsCount: 0,
    };
  }

  const rawBase = input.isTeamMode
    ? input.isTeamWinner
      ? 180
      : 80
    : input.rankIndex === 0
      ? 180
      : input.rankIndex === 1
        ? 110
        : 80;

  const safeAwards = Math.max(0, Math.floor(input.awardsCount || 0));
  const rawAward = safeAwards * AWARD_BONUS_COINS;
  const scaleFactor = input.humanCount >= 2 ? 1 : 0.5;
  const baseCoins = Math.round(rawBase * scaleFactor);
  const awardCoins = Math.round(rawAward * scaleFactor);
  const dailyBonusCoins = input.eligibleForDailyBonus ? DAILY_FIRST_MATCH_BONUS : 0;
  const totalCoins = baseCoins + awardCoins + dailyBonusCoins;

  return {
    eligible: true,
    baseCoins,
    awardCoins,
    dailyBonusCoins,
    scaleFactor,
    totalCoins,
    awardsCount: safeAwards,
  };
}
