import { expect, Page, test } from '@playwright/test';
import { attachZeroErrorGuard, getTileScreenPoint } from './helpers';

const CANDIDATE_INSPECT_TILES = [5, 6, 7, 11, 13, 19, 21, 27, 3];

async function openUnobstructedTileInspector(page: Page): Promise<number> {
  const viewport = page.viewportSize() ?? { width: 1440, height: 900 };
  for (const tileIdx of CANDIDATE_INSPECT_TILES) {
    const pt = await getTileScreenPoint(page, tileIdx);
    if (!pt) continue;
    if (
      pt.x < 40 ||
      pt.x > viewport.width - 40 ||
      pt.y < 40 ||
      pt.y > viewport.height - 40
    ) {
      continue;
    }
    const hitsCanvas = await page.evaluate(
      ({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS',
      pt
    );
    if (!hitsCanvas) continue;

    await page.mouse.click(pt.x, pt.y);
    const inspector = page.getByTestId('tile-inspector-card');
    try {
      await inspector.waitFor({ state: 'visible', timeout: 1500 });
      return tileIdx;
    } catch {
      // Try next tile if click missed raycast bounds
    }
  }
  throw new Error('Could not open TileInspectorCard on any candidate unobstructed tile');
}

test.describe('In-Match Player Interaction Effects Verification', () => {
  test('Avatar click overrides open tile inspector, all 4 taunt kinds show flying 3D overlay + impact decal + recoil + mood burst, and repeated emotes replay cleanly', async ({
    page,
  }) => {
    const errors = attachZeroErrorGuard(page);

    await page.goto('/?autostart=1&players=4&hotseat=1&quality=high');
    await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');
    await expect(page.locator('canvas[data-rendered-frames]')).toBeVisible();

    // 1. Open tile inspector first, then click opponent P1 avatar ring directly -> closes inspector & opens taunt popover
    await openUnobstructedTileInspector(page);
    await expect(page.getByTestId('tile-inspector-card')).toBeVisible();

    const p1AvatarRing = page.getByTestId('player-avatar-ring-1');
    await p1AvatarRing.click();
    await expect(page.getByTestId('tile-inspector-card')).toHaveCount(0);
    await expect(page.getByTestId('bt-taunt-popover-p1')).toBeVisible();

    // Close popover via its close button and verify outside click also works cleanly
    await page.getByRole('button', { name: 'Đóng bảng chọn ném đồ' }).click();
    await expect(page.getByTestId('bt-taunt-popover-p1')).toHaveCount(0);

    // 2. Test all 4 interaction kinds ('slipper', 'tomato', 'confetti', 'cash_stack')
    const tauntCases = [
      { kind: 'slipper', recoilClass: 'bt-avatar-hit-shake', expectedMood: 'stressed' },
      { kind: 'tomato', recoilClass: 'bt-avatar-hit-shake', expectedMood: 'stressed' },
      { kind: 'confetti', recoilClass: 'bt-avatar-joy-pop', expectedMood: 'celebrating' },
      { kind: 'cash_stack', recoilClass: 'bt-avatar-joy-pop', expectedMood: 'celebrating' },
    ] as const;

    const p1AvatarCanvasWrapper = p1AvatarRing.locator('[data-avatar-mood]');

    for (const tc of tauntCases) {
      const triggerBtn = page.getByTestId('bt-taunt-trigger-p1');
      await expect(triggerBtn).toBeEnabled({ timeout: 7000 });
      await triggerBtn.click();

      const popover = page.getByTestId('bt-taunt-popover-p1');
      await expect(popover).toBeVisible();
      await page.getByTestId(`bt-taunt-option-p1-${tc.kind}`).click();
      await expect(popover).toHaveCount(0);

      // Flight overlay and specific flight container must appear
      await expect(page.getByTestId('bt-avatar-taunt-overlay')).toBeVisible();
      const flightEl = page.getByTestId(`bt-avatar-taunt-flight-${tc.kind}`);
      await expect(flightEl).toBeVisible();

      // Wait for impact (~540ms flight): verify target avatar receives the exact recoil class, mood burst, and center impact SVG decal
      await expect(p1AvatarRing).toHaveClass(new RegExp(tc.recoilClass), { timeout: 2500 });
      await expect(p1AvatarCanvasWrapper).toHaveAttribute('data-avatar-mood', tc.expectedMood);
      await expect(flightEl.locator('svg').first()).toBeVisible();

      // Ensure flight completes and cleans up DOM cleanly (~1.46s total)
      await expect(flightEl).toHaveCount(0, { timeout: 3000 });
    }

    // 3. Test repeated emote playback & DOM remount replay on same emote
    await page.getByTestId('bt-btn-emotes').click();
    const emotePopover = page.getByTestId('bt-emote-popover');
    await expect(emotePopover).toBeVisible();
    await emotePopover.getByRole('button', { name: 'Cười sảng khoái' }).click();

    const p0EmoteContainer = page.getByTestId('player-emote-0');
    await expect(p0EmoteContainer).toBeVisible();
    const firstFloatHandle = await p0EmoteContainer
      .locator('.bt-emote-3d-float')
      .elementHandle();
    expect(firstFloatHandle).not.toBeNull();

    // Trigger the exact same emote again -> must remount .bt-emote-3d-float to replay the pop animation
    await page.getByTestId('bt-btn-emotes').click();
    await expect(emotePopover).toBeVisible();
    await emotePopover.getByRole('button', { name: 'Cười sảng khoái' }).click();
    await expect(p0EmoteContainer).toBeVisible();

    const isSameElement = await p0EmoteContainer
      .locator('.bt-emote-3d-float')
      .evaluate((el, prev) => el === prev, firstFloatHandle);
    expect(isSameElement).toBe(false);

    expect(errors).toEqual([]);
  });

  test('Reduced-motion interaction centers impact decal on target avatar and clears cleanly', async ({
    page,
  }) => {
    const errors = attachZeroErrorGuard(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });

    await page.goto('/?autostart=1&players=2&hotseat=1&quality=low');
    await expect(page.locator('body')).toHaveAttribute('data-state', 'playing');

    await page.getByTestId('bt-taunt-trigger-p1').click();
    await page.getByTestId('bt-taunt-option-p1-tomato').click();

    const flightEl = page.getByTestId('bt-avatar-taunt-flight-tomato');
    await expect(flightEl).toBeVisible();

    const decal = flightEl.locator('svg').first();
    await expect(decal).toBeVisible();
    const avatarBox = await page.getByTestId('player-avatar-ring-1').boundingBox();
    const decalBox = await decal.boundingBox();
    expect(avatarBox).not.toBeNull();
    expect(decalBox).not.toBeNull();
    if (avatarBox && decalBox) {
      const avatarCx = avatarBox.x + avatarBox.width / 2;
      const avatarCy = avatarBox.y + avatarBox.height / 2;
      const decalCx = decalBox.x + decalBox.width / 2;
      const decalCy = decalBox.y + decalBox.height / 2;
      expect(Math.abs(decalCx - avatarCx)).toBeLessThanOrEqual(24);
      expect(Math.abs(decalCy - avatarCy)).toBeLessThanOrEqual(24);
    }

    await expect(flightEl).toHaveCount(0, { timeout: 2500 });
    expect(errors).toEqual([]);
  });
});
