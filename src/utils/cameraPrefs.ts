export const CINEMATIC_CAMERA_STORAGE_KEY = 'bt_vn_cinematic_camera';

/**
 * Loads the persisted smart-camera preference, defaulting to enabled (`true`)
 * so players immediately experience non-blocking Business Tour framing.
 */
export function loadSavedCinematicCameraPref(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage?.getItem(CINEMATIC_CAMERA_STORAGE_KEY);
    if (raw === 'false' || raw === '0') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveCinematicCameraPref(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(
      CINEMATIC_CAMERA_STORAGE_KEY,
      enabled ? 'true' : 'false'
    );
  } catch {
    // Ignore storage quota or security restrictions in sandboxed environments
  }
}
