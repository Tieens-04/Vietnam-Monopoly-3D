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
