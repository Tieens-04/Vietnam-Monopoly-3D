import type { AvatarMood } from '../game/avatarLogic';
import type { GraphicsQualityTier } from '../game/types';

export interface AvatarMoodBurst {
  playerId: number;
  mood: AvatarMood;
  durationMs?: number;
}

type AvatarMoodBurstListener = (burst: AvatarMoodBurst) => void;

export interface AvatarEngineBridgeHandlers {
  setQualityTier: (tier: GraphicsQualityTier) => void;
  setOrbitSuspended: (suspended: boolean) => void;
}

const avatarMoodBurstListeners = new Set<AvatarMoodBurstListener>();
let registeredEngine: AvatarEngineBridgeHandlers | null = null;
let latestGraphicsTier: GraphicsQualityTier | null = null;
let latestOrbitSuspended = false;

export function emitAvatarMoodBurst(burst: AvatarMoodBurst): void {
  if (avatarMoodBurstListeners.size === 0) return;
  for (const listener of Array.from(avatarMoodBurstListeners)) {
    try {
      listener(burst);
    } catch {
      // Isolate mood UI listener errors from 3D board loop
    }
  }
}

export function subscribeAvatarMoodBurst(
  listener: AvatarMoodBurstListener
): () => void {
  avatarMoodBurstListeners.add(listener);
  return () => {
    avatarMoodBurstListeners.delete(listener);
  };
}

export function setAvatarGraphicsTier(tier: GraphicsQualityTier): void {
  latestGraphicsTier = tier;
  registeredEngine?.setQualityTier(tier);
}

export function setAvatarOrbitSuspended(suspended: boolean): void {
  latestOrbitSuspended = suspended;
  registeredEngine?.setOrbitSuspended(suspended);
}

export function registerAvatarEngineBridge(
  handlers: AvatarEngineBridgeHandlers
): () => void {
  registeredEngine = handlers;
  if (latestGraphicsTier !== null) {
    handlers.setQualityTier(latestGraphicsTier);
  }
  if (latestOrbitSuspended) {
    handlers.setOrbitSuspended(true);
  }
  return () => {
    if (registeredEngine === handlers) {
      registeredEngine = null;
    }
  };
}
