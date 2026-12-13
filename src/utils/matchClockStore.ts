export function formatCountdownClock(seconds: number): string {
  const clamped = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface CountdownStore {
  getSeconds: () => number;
  setSeconds: (seconds: number) => void;
  subscribe: (listener: () => void) => () => void;
}

function normalizeSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return 0;
  return Math.max(0, Math.floor(seconds));
}

export function createCountdownStore(initialSeconds: number): CountdownStore {
  let currentSeconds = normalizeSeconds(initialSeconds);
  const listeners = new Set<() => void>();

  return {
    getSeconds: () => currentSeconds,
    setSeconds: (seconds: number) => {
      const next = normalizeSeconds(seconds);
      if (next === currentSeconds) return;
      currentSeconds = next;
      for (const listener of Array.from(listeners)) {
        listener();
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
