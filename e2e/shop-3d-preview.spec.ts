import { expect, test } from '@playwright/test';
import { attachZeroErrorGuard } from './helpers';

test('AccountShopModal renders live interactive 3D and HUD previews across all Shop tabs without errors', async ({
  page,
}) => {
  const errors = attachZeroErrorGuard(page);

  await page.goto('/');
  await page.getByTestId('bt-open-account-shop-btn').click();
  await expect(page.getByTestId('bt-account-shop-modal')).toBeVisible();

  // 1. Default tab: diceSkin -> 3D preview canvas + action button
  const stage3d = page.getByTestId('bt-shop-3d-preview');
  await expect(stage3d).toBeVisible();
  const diceCanvas = stage3d.locator('canvas');
  await expect(diceCanvas).toBeVisible();
  const diceBox = await diceCanvas.boundingBox();
  expect(diceBox && diceBox.width >= 180 && diceBox.height >= 140).toBe(true);

  await page.getByTestId('bt-preview-btn-diceSkin:gold_9999').click();
  await expect(stage3d).toContainText('Vàng Ròng 9999');
  await page.getByTestId('bt-shop-3d-action-btn').click();

  // 2. Switch across all remaining 3D tabs and verify preview + "Thử"
  const threeDTabs: Array<{ slot: string; sampleItem: string; expectedTitle: string }> = [
    {
      slot: 'vaultStyle',
      sampleItem: 'vaultStyle:bullion',
      expectedTitle: 'Thỏi vàng & Chip',
    },
    {
      slot: 'buildingTheme',
      sampleItem: 'buildingTheme:cyber_neon',
      expectedTitle: 'Thành Phố Cyber Neon',
    },
    {
      slot: 'tokenFinish',
      sampleItem: 'tokenFinish:gold_plated',
      expectedTitle: 'Ánh Vàng Hoàng Kim',
    },
    {
      slot: 'tokenTrail',
      sampleItem: 'tokenTrail:neon_ring',
      expectedTitle: 'Vòng Sóng Neon',
    },
    {
      slot: 'flexVfx',
      sampleItem: 'flexVfx:golden_shower',
      expectedTitle: 'Mưa Vàng Tỷ Phú',
    },
  ];

  for (const tab of threeDTabs) {
    await page.getByTestId(`bt-shop-slot-${tab.slot}`).click();
    await expect(stage3d).toBeVisible();
    await expect(stage3d.locator('canvas')).toBeVisible();
    await page.getByTestId(`bt-preview-btn-${tab.sampleItem}`).click();
    await expect(stage3d).toContainText(tab.expectedTitle);
  }

  // 3. HUD Frame & Title live card preview
  await page.getByTestId('bt-shop-slot-hudFrame').click();
  const hudPreview = page.getByTestId('bt-shop-hud-preview');
  await expect(hudPreview).toBeVisible();
  await page.getByTestId('bt-preview-btn-hudFrame:neon_cyber').click();
  await expect(hudPreview).toContainText('Cyber Neon');

  // 4. Avatar Accessory 3D preview
  await page.getByTestId('bt-shop-slot-avatarAccessory').click();
  await expect(page.getByTestId('bt-shop-avatar-preview')).toBeVisible();
  await page.getByTestId('bt-preview-btn-avatarAccessory:gold_crown').click();

  expect(errors).toEqual([]);
});

test('ShopCosmeticPreview3D recovers cleanly after WEBGL_lose_context and AccountShopModal blocks global hotkeys', async ({
  page,
}) => {
  const errors = attachZeroErrorGuard(page);

  await page.addInitScript(() => {
    const win = window as unknown as {
      __btShopGlEntries?: Array<{
        canvas: HTMLCanvasElement;
        gl: WebGL2RenderingContext | WebGLRenderingContext;
      }>;
    };
    win.__btShopGlEntries = [];
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      const ctx = origGetContext.apply(this, [type, ...args] as never);
      if (ctx && (type === 'webgl2' || type === 'webgl')) {
        win.__btShopGlEntries!.push({
          canvas: this,
          gl: ctx as WebGL2RenderingContext | WebGLRenderingContext,
        });
      }
      return ctx;
    } as typeof HTMLCanvasElement.prototype.getContext;
  });

  await page.goto('/');
  await page.getByTestId('bt-open-account-shop-btn').click();
  await expect(page.getByTestId('bt-account-shop-modal')).toBeVisible();

  const stage3d = page.getByTestId('bt-shop-3d-preview');
  await expect(stage3d).toBeVisible();
  await expect(stage3d.locator('canvas')).toBeVisible();

  // Move focus off initial Close button onto dialog container, then press global hotkeys -> body attributes & modal must stay intact
  await page.evaluate(() => {
    const dialog = document.querySelector<HTMLElement>(
      '[role="dialog"][aria-labelledby="account-shop-modal-title"]'
    );
    dialog?.focus();
  });
  const beforeState = await page.locator('body').getAttribute('data-state');
  const beforeTheme = await page.locator('body').getAttribute('data-theme');
  const beforeCinematic = await page.locator('body').getAttribute('data-cinematic');
  for (const key of ['KeyN', 'KeyC', 'KeyP', 'KeyM', 'KeyR', 'Space']) {
    await page.keyboard.press(key);
  }
  await expect(page.getByTestId('bt-account-shop-modal')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-state', beforeState ?? 'title');
  await expect(page.locator('body')).toHaveAttribute('data-theme', beforeTheme ?? 'day');
  await expect(page.locator('body')).toHaveAttribute(
    'data-cinematic',
    beforeCinematic ?? 'on'
  );

  // Trigger real WebGL context loss on ShopCosmeticPreview3D canvas, then restore it
  const lost = await page.evaluate(() => {
    const win = window as unknown as {
      __btShopGlEntries?: Array<{
        canvas: HTMLCanvasElement;
        gl: WebGL2RenderingContext | WebGLRenderingContext;
      }>;
      __btShopLoseExt?: WEBGL_lose_context | null;
      __btShopLostGl?: WebGL2RenderingContext | WebGLRenderingContext | null;
    };
    const stageEl = document.querySelector('[data-testid="bt-shop-3d-preview"]');
    if (!stageEl) return false;
    const entry = (win.__btShopGlEntries ?? []).find(
      (item) => stageEl.contains(item.canvas) && !item.gl.isContextLost()
    );
    if (!entry) return false;
    const ext = entry.gl.getExtension('WEBGL_lose_context');
    if (!ext) return false;
    win.__btShopLoseExt = ext;
    win.__btShopLostGl = entry.gl;
    ext.loseContext();
    return entry.gl.isContextLost();
  });
  expect(lost).toBe(true);
  await expect(stage3d).toBeVisible();

  await page.evaluate(() => {
    const win = window as unknown as { __btShopLoseExt?: WEBGL_lose_context | null };
    win.__btShopLoseExt?.restoreContext();
  });

  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const stageEl = document.querySelector('[data-testid="bt-shop-3d-preview"]');
          const entries = (
            window as unknown as {
              __btShopGlEntries?: Array<{
                canvas: HTMLCanvasElement;
                gl: WebGL2RenderingContext | WebGLRenderingContext;
              }>;
            }
          ).__btShopGlEntries;
          return Boolean(
            stageEl &&
              entries?.some(
                (item) => stageEl.contains(item.canvas) && !item.gl.isContextLost()
              )
          );
        }),
      { timeout: 10_000 }
    )
    .toBe(true);

  await expect(stage3d.locator('canvas')).toBeVisible();
  const boxAfterRestore = await stage3d.locator('canvas').boundingBox();
  expect(boxAfterRestore && boxAfterRestore.width >= 180 && boxAfterRestore.height >= 140).toBe(
    true
  );

  await page.getByTestId('bt-preview-btn-diceSkin:gold_9999').click();
  await page.getByTestId('bt-shop-3d-action-btn').click();
  await expect(stage3d).toContainText('Vàng Ròng 9999');

  // Escape closes AccountShopModal cleanly without toggling background state
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('bt-account-shop-modal')).toBeHidden();

  expect(errors).toEqual([]);
});
