import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MatchClockPill } from '../components/MatchClockPill';
import { MonopolyCanvas } from '../components/MonopolyCanvas';
import { VoiceControlBar } from '../components/VoiceControlBar';
import {
  readPrefersReducedMotion as directorReadReducedMotion,
  subscribePrefersReducedMotion as directorSubscribeReducedMotion,
} from '../three/animationDirector';
import {
  CINEMATIC_CAMERA_STORAGE_KEY as directorCamKey,
  loadSavedCinematicCameraPref as directorLoadCamPref,
  saveCinematicCameraPref as directorSaveCamPref,
} from '../three/cameraDirector';
import {
  emitAvatarMoodBurst,
  registerAvatarEngineBridge,
  setAvatarGraphicsTier,
  setAvatarOrbitSuspended,
  subscribeAvatarMoodBurst,
} from './avatarBridge';
import {
  CINEMATIC_CAMERA_STORAGE_KEY,
  loadSavedCinematicCameraPref,
  saveCinematicCameraPref,
} from './cameraPrefs';
import { createCountdownStore, formatCountdownClock } from './matchClockStore';
import {
  readPrefersReducedMotion,
  subscribePrefersReducedMotion,
} from './motionPrefs';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');

test('A01-08: CountdownStore deduplicates ticks and MatchClockPill renders urgent state cleanly', () => {
  assert.equal(formatCountdownClock(1200), '20:00');
  assert.equal(formatCountdownClock(59), '00:59');
  assert.equal(formatCountdownClock(0), '00:00');
  assert.equal(formatCountdownClock(-4), '00:00');

  const store = createCountdownStore(1200.9);
  assert.equal(store.getSeconds(), 1200);

  let notifications = 0;
  const unsub = store.subscribe(() => {
    notifications += 1;
  });

  // Same integer second must not notify subscribers
  store.setSeconds(1200);
  store.setSeconds(1200.2);
  assert.equal(notifications, 0);

  store.setSeconds(1199);
  assert.equal(store.getSeconds(), 1199);
  assert.equal(notifications, 1);

  const normalHtml = renderToStaticMarkup(React.createElement(MatchClockPill, { store }));
  assert.match(normalHtml, /data-testid="bt-match-clock"/);
  assert.match(normalHtml, /role="timer"/);
  assert.match(normalHtml, /19:59/);
  assert.doesNotMatch(normalHtml, /text-rose-600/);

  store.setSeconds(59);
  assert.equal(notifications, 2);
  const urgentHtml = renderToStaticMarkup(React.createElement(MatchClockPill, { store }));
  assert.match(urgentHtml, /00:59/);
  assert.match(urgentHtml, /text-rose-600/);

  unsub();
  store.setSeconds(10);
  assert.equal(notifications, 2);
});

test('A01-08: MonopolyCanvas, MatchClockPill, and VoiceControlBar are memoized and App isolates 1Hz clocks', () => {
  const reactMemoSymbol = Symbol.for('react.memo');
  assert.equal((MatchClockPill as unknown as { $$typeof?: symbol }).$$typeof, reactMemoSymbol);
  assert.equal((VoiceControlBar as unknown as { $$typeof?: symbol }).$$typeof, reactMemoSymbol);
  assert.equal((MonopolyCanvas as unknown as { $$typeof?: symbol }).$$typeof, reactMemoSymbol);

  const appSource = fs.readFileSync(path.join(ROOT_DIR, 'src/App.tsx'), 'utf8');
  const canvasSource = fs.readFileSync(path.join(ROOT_DIR, 'src/components/MonopolyCanvas.tsx'), 'utf8');

  assert.doesNotMatch(appSource, /\bturnTimeLeft=\{/);
  assert.doesNotMatch(appSource, /\bsetOnlineDisplayTimeLeft\b/);
  assert.doesNotMatch(appSource, /\bsetOnlineDisplayMatchTimeLeft\b/);
  assert.match(appSource, /<MatchClockPill\s+store=\{matchClockStoreRef\.current!\}\s*\/>/);
  assert.match(appSource, /const matchVoiceBarNode = useMemo\(/);
  assert.match(canvasSource, /updateTurnClock:\s*\(seconds:\s*number\)\s*=>\s*void/);
  assert.match(canvasSource, /initialTurnTimeLeft\?:\s*number/);
  assert.doesNotMatch(canvasSource, /\n\s*turnTimeLeft:\s*number;/);
});

test('A01-03: Pure motionPrefs, cameraPrefs, and avatarBridge work without Three.js or GSAP and replay late engine registration', () => {
  assert.equal(directorCamKey, CINEMATIC_CAMERA_STORAGE_KEY);
  assert.equal(directorLoadCamPref, loadSavedCinematicCameraPref);
  assert.equal(directorSaveCamPref, saveCinematicCameraPref);
  assert.equal(directorReadReducedMotion, readPrefersReducedMotion);
  assert.equal(directorSubscribeReducedMotion, subscribePrefersReducedMotion);

  const prevWindow = (globalThis as Record<string, unknown>).window;
  try {
    const store = new Map<string, string>();
    const listeners = new Set<(e: MediaQueryListEvent) => void>();
    let matches = false;

    (globalThis as Record<string, unknown>).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
      matchMedia: () => ({
        get matches() {
          return matches;
        },
        addEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => {
          listeners.add(cb);
        },
        removeEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => {
          listeners.delete(cb);
        },
      }),
    };

    assert.equal(loadSavedCinematicCameraPref(), true);
    saveCinematicCameraPref(false);
    assert.equal(store.get(CINEMATIC_CAMERA_STORAGE_KEY), 'false');
    assert.equal(loadSavedCinematicCameraPref(), false);
    saveCinematicCameraPref(true);
    assert.equal(loadSavedCinematicCameraPref(), true);

    assert.equal(readPrefersReducedMotion(), false);
    const observed: boolean[] = [];
    const unsubMotion = subscribePrefersReducedMotion((next) => observed.push(next));
    matches = true;
    for (const cb of listeners) cb({ matches: true } as MediaQueryListEvent);
    assert.deepEqual(observed, [false, true]);
    unsubMotion();
    assert.equal(listeners.size, 0);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as Record<string, unknown>).window;
    } else {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  }

  const received: Array<{ playerId: number; mood: string }> = [];
  const unsubBad = subscribeAvatarMoodBurst(() => {
    throw new Error('listener boom');
  });
  const unsubGood = subscribeAvatarMoodBurst((b) => {
    received.push({ playerId: b.playerId, mood: b.mood });
  });
  emitAvatarMoodBurst({ playerId: 2, mood: 'celebrating', durationMs: 900 });
  assert.deepEqual(received, [{ playerId: 2, mood: 'celebrating' }]);
  unsubBad();
  unsubGood();

  // Simulate App setting graphics tier & orbit state before lazy PlayerAvatar3D loads
  setAvatarGraphicsTier('medium');
  setAvatarOrbitSuspended(true);

  const calls: Array<string> = [];
  const unregister = registerAvatarEngineBridge({
    setQualityTier: (tier) => calls.push(`tier:${tier}`),
    setOrbitSuspended: (suspended) => calls.push(`orbit:${suspended}`),
  });
  assert.deepEqual(calls, ['tier:medium', 'orbit:true']);

  setAvatarGraphicsTier('high');
  setAvatarOrbitSuspended(false);
  assert.deepEqual(calls, ['tier:medium', 'orbit:true', 'tier:high', 'orbit:false']);
  unregister();
});

test('A01-03: Production dist/index.html eager JS stays within PERFORMANCE-BUDGET ceiling (<= 1,420 KiB raw / <= 410 KiB gzip)', (t) => {
  const distIndex = path.join(ROOT_DIR, 'dist/index.html');
  if (!fs.existsSync(distIndex)) {
    t.skip('dist/index.html not built yet');
    return;
  }

  const html = fs.readFileSync(distIndex, 'utf8');
  const eagerJsHrefs = Array.from(html.matchAll(/(?:src|href)="([^"]+\.js)"/g)).map((m) => m[1]);
  assert.ok(eagerJsHrefs.length >= 1, 'Expected at least 1 eager JS chunk in dist/index.html');

  let totalRaw = 0;
  let totalGzip = 0;
  for (const href of eagerJsHrefs) {
    assert.doesNotMatch(href, /vendor-three|vendor-motion/, `Forbidden heavy chunk preloaded eagerly: ${href}`);
    const filePath = path.join(ROOT_DIR, 'dist', href.replace(/^\//, ''));
    const buf = fs.readFileSync(filePath);
    totalRaw += buf.length;
    totalGzip += zlib.gzipSync(buf, { level: 6 }).length;
  }

  assert.ok(
    totalRaw <= 1420 * 1024,
    `Eager JS raw ${(totalRaw / 1024).toFixed(2)} KiB exceeds 1,420 KiB ceiling`
  );
  assert.ok(
    totalGzip <= 410 * 1024,
    `Eager JS gzip ${(totalGzip / 1024).toFixed(2)} KiB exceeds 410 KiB ceiling`
  );
});

test('A01-09: main.tsx mounts createRoot immediately without awaiting waitForGameFonts(4000)', () => {
  const mainSource = fs.readFileSync(path.join(ROOT_DIR, 'src/main.tsx'), 'utf8');
  const canvasSource = fs.readFileSync(path.join(ROOT_DIR, 'src/components/MonopolyCanvas.tsx'), 'utf8');
  const fontLoaderSource = fs.readFileSync(path.join(ROOT_DIR, 'src/utils/fontLoader.ts'), 'utf8');

  assert.doesNotMatch(mainSource, /waitForGameFonts/);
  assert.match(mainSource, /whenAllGameFontsLoaded\(\)/);
  assert.match(mainSource, /createRoot\(document\.getElementById\('root'\)!\)\.render\(<App \/>\)/);
  assert.match(fontLoaderSource, /export function waitForGameFonts\(/);
  assert.match(canvasSource, /whenAllGameFontsLoaded\(\)\.then\(/);
  assert.match(canvasSource, /courtyardAnim\.refreshTextTextures\(\)/);
});
