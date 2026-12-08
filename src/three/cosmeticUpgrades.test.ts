import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  getDiceSkinMeta,
  resolveBuildingVisualStyle,
  type BuildingThemeId,
  type BuildingVisualStyle,
  type DiceSkinId,
  type TokenFinishId,
} from '../game/cosmetics';
import { DICE_BOX_FACE_VALUES } from '../game/rules';
import type { CurrencyStyleId } from '../game/types';
import {
  createOwnershipBuildingSuite,
  createTokenFinishPedestalGroup,
  type NightLightingPalette,
} from './models';
import { applyDiceMaterialQuality, createDiceFaceMaterials } from './textures';
import { createVaultPreviewDiorama } from './treasurySystem';

function installMinimalCanvasDomStub(): () => void {
  const prevDoc = (globalThis as Record<string, unknown>).document;
  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const ctxStub = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'round',
    lineCap: 'round',
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    globalAlpha: 1,
    createLinearGradient: () => gradStub,
    createRadialGradient: () => gradStub,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    setLineDash: noop,
    fillText: noop,
    strokeText: noop,
    measureText: (s: string) => ({ width: s.length * 8 }),
  };

  (globalThis as Record<string, unknown>).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 64,
          height: 64,
          getContext: () => ctxStub,
        };
      }
      return {};
    },
  };

  return () => {
    if (prevDoc === undefined) {
      delete (globalThis as Record<string, unknown>).document;
    } else {
      (globalThis as Record<string, unknown>).document = prevDoc;
    }
  };
}

function makeDummyNightPalette(): NightLightingPalette {
  const dummyMat = new THREE.MeshStandardMaterial();
  return {
    houseWindowMat: dummyMat,
    hotelWindowMat: dummyMat,
    hotelBeaconMat: dummyMat,
    skylineTowerMat: dummyMat,
    cityBuildingWinMat: dummyMat,
    streetLampBulbMat: dummyMat,
    streetLampHaloMat: new THREE.MeshBasicMaterial(),
    lanternSilkMat: dummyMat,
    fountainWaterMat: dummyMat,
    balloonGlowMat: dummyMat,
    tokenHeadlightMat: dummyMat,
    oceanMat: dummyMat,
    islandMat: dummyMat,
    lawnMat: dummyMat,
    starMat: new THREE.PointsMaterial(),
    skyDomeUniforms: {
      uNightFactor: { value: 0 },
      uLinearOutput: { value: 0 },
      uDayBlueTop: { value: new THREE.Color() },
      uDayBlueMid: { value: new THREE.Color() },
      uDayHorizon: { value: new THREE.Color() },
      uDayPinkMid: { value: new THREE.Color() },
      uDayPinkWarm: { value: new THREE.Color() },
      uNightTop: { value: new THREE.Color() },
      uNightBottom: { value: new THREE.Color() },
    },
  };
}

function countGroupVertices(obj: THREE.Object3D): number {
  let count = 0;
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      const pos = child.geometry.getAttribute('position');
      if (pos) count += pos.count;
    }
  });
  return count;
}

test('resolveBuildingVisualStyle maps each BuildingThemeId to distinct visual architecture', () => {
  const cases: Array<[BuildingThemeId, BuildingVisualStyle]> = [
    ['regional_default', 'heritage'],
    ['indochine_heritage', 'heritage'],
    ['coastal_resort', 'coastal'],
    ['metropolis_glass', 'crystal_glass'],
    ['marble_gold', 'marble_gold'],
    ['cyber_neon', 'cyber_neon'],
  ];
  for (const [theme, expected] of cases) {
    assert.equal(resolveBuildingVisualStyle(theme, 'heritage'), expected);
  }
  assert.equal(resolveBuildingVisualStyle('regional_default', 'coastal'), 'coastal');
  assert.equal(resolveBuildingVisualStyle('regional_default', 'metropolis'), 'metropolis');
});

test('createOwnershipBuildingSuite generates distinct 3D geometries for crystal_glass, marble_gold, and cyber_neon', () => {
  const palette = makeDummyNightPalette();
  const styles: BuildingVisualStyle[] = [
    'heritage',
    'coastal',
    'metropolis',
    'crystal_glass',
    'marble_gold',
    'cyber_neon',
  ];

  const hotelVertexCounts = new Map<BuildingVisualStyle, number>();
  for (const style of styles) {
    const suite = createOwnershipBuildingSuite(1.6, 2.6, 0.44, palette, 4, style);
    assert.equal(suite.architectureStyle, style);
    assert.ok(suite.starterPavilion.children.length > 0, `${style}: expected Lv0 pavilion geometry`);
    assert.equal(suite.houses.length, 3);
    for (const h of suite.houses) {
      assert.ok(h.children.length > 0, `${style}: expected house geometry`);
    }
    assert.ok(suite.hotel.children.length > 0, `${style}: expected Lv4 hotel geometry`);

    hotelVertexCounts.set(style, countGroupVertices(suite.hotel));

    suite.setOwnerTint('#F5B800', style === 'crystal_glass' ? 'metropolis_glass' : style === 'marble_gold' ? 'marble_gold' : style === 'cyber_neon' ? 'cyber_neon' : 'regional_default');
    suite.setQualityOptions({ shadowsEnabled: true, clearcoatEnabled: true });
    suite.setQualityOptions({ shadowsEnabled: false, clearcoatEnabled: false });
    suite.dispose();
  }

  // Distinct architectures must not collapse to identical vertex counts
  const distinctCounts = new Set([
    hotelVertexCounts.get('metropolis'),
    hotelVertexCounts.get('crystal_glass'),
    hotelVertexCounts.get('marble_gold'),
    hotelVertexCounts.get('cyber_neon'),
  ]);
  assert.equal(distinctCounts.size, 4);
});

test('createTokenFinishPedestalGroup builds distinct ornamental pedestals and disposes cleanly', () => {
  const classic = createTokenFinishPedestalGroup('#F5B800', 'classic');
  assert.equal(classic.group.visible, false);
  assert.equal(classic.spinRing, null);
  classic.dispose();

  const ornamental: TokenFinishId[] = ['chrome_mirror', 'gold_plated', 'midnight_neon'];
  for (const finish of ornamental) {
    const ped = createTokenFinishPedestalGroup('#29B6F6', finish);
    assert.equal(ped.group.visible, true);
    assert.notEqual(ped.spinRing, null, `${finish}: expected animated spinRing`);
    assert.ok(countGroupVertices(ped.group) > 100, `${finish}: expected sculpted 3D pedestal geometry`);
    ped.dispose();
  }
});

test('createVaultPreviewDiorama builds 3D currency pools across all 4 CurrencyStyleIds and disposes cleanly', () => {
  const restore = installMinimalCanvasDomStub();
  try {
    const styles: CurrencyStyleId[] = ['mixed', 'cash', 'coins', 'bullion'];
    for (const style of styles) {
      const diorama = createVaultPreviewDiorama(style, '#E91E63', 2_450_000, 4);
      const instancedCount = diorama.group.children.filter(
        (c) => c instanceof THREE.InstancedMesh
      ).length;
      assert.ok(instancedCount >= 1, `${style}: expected at least 1 InstancedMesh currency pool`);
      diorama.dispose();
    }
  } finally {
    restore();
  }
});

test('createDiceFaceMaterials creates <=256px textures across all 6 DiceSkinIds', () => {
  const restore = installMinimalCanvasDomStub();
  try {
    const skins: DiceSkinId[] = [
      'classic',
      'ivory_royal',
      'imperial_jade',
      'neon_crystal',
      'obsidian_fire',
      'gold_9999',
    ];
    for (const skin of skins) {
      const mats = createDiceFaceMaterials(DICE_BOX_FACE_VALUES, 4, skin);
      assert.equal(mats.length, 6);
      for (const m of mats) {
        const img = m.map?.image as { width: number; height: number } | undefined;
        assert.ok(img && img.width <= 256 && img.height <= 256, `${skin}: texture exceeded 256x256`);
        m.map?.dispose();
        m.bumpMap?.dispose();
        m.dispose();
      }
    }
  } finally {
    restore();
  }
});

test('applyDiceMaterialQuality clamps glare in Low/Medium modes and preserves specular richness in High across all 6 DiceSkinIds', () => {
  const restore = installMinimalCanvasDomStub();
  try {
    const skins: DiceSkinId[] = [
      'classic',
      'ivory_royal',
      'imperial_jade',
      'neon_crystal',
      'obsidian_fire',
      'gold_9999',
    ];
    for (const skin of skins) {
      const meta = getDiceSkinMeta(skin);
      const mats = createDiceFaceMaterials(DICE_BOX_FACE_VALUES, 4, skin, {
        clearcoatEnabled: false,
        envMapEnabled: false,
      });

      // Low tier: clearcoat off, matte roughness, clamped metalness & specularIntensity
      for (const m of mats) {
        assert.equal(m.clearcoat, 0, `${skin} low: clearcoat should be 0`);
        assert.ok(m.roughness >= 0.54, `${skin} low: roughness ${m.roughness} < 0.54`);
        assert.ok(m.metalness <= 0.22, `${skin} low: metalness ${m.metalness} > 0.22`);
        assert.ok(
          m.specularIntensity <= 0.35,
          `${skin} low: specularIntensity ${m.specularIntensity} > 0.35`
        );
      }

      // Medium tier: clearcoat off, environment map enabled (no shader recompile)
      const versionsBeforeMedium = mats.map((m) => m.version);
      applyDiceMaterialQuality(mats, skin, {
        clearcoatEnabled: false,
        envMapEnabled: true,
      });
      mats.forEach((m, idx) => {
        assert.equal(m.clearcoat, 0, `${skin} medium: clearcoat should be 0`);
        assert.ok(m.roughness >= 0.4, `${skin} medium: roughness ${m.roughness} < 0.4`);
        assert.equal(m.version, versionsBeforeMedium[idx], `${skin} medium: version should not bump`);
      });

      // High tier: clearcoat enabled (toggled from 0 -> >0 increments material.version), metalness restored
      const versionsBeforeHigh = mats.map((m) => m.version);
      applyDiceMaterialQuality(mats, skin, {
        clearcoatEnabled: true,
        envMapEnabled: true,
      });
      mats.forEach((m, idx) => {
        assert.equal(m.clearcoat, meta.clearcoat, `${skin} high: clearcoat mismatch`);
        assert.ok(
          m.clearcoatRoughness >= 0.18,
          `${skin} high: clearcoatRoughness ${m.clearcoatRoughness} < 0.18`
        );
        assert.equal(m.metalness, meta.metalness, `${skin} high: metalness mismatch`);
        assert.ok(
          m.version > versionsBeforeHigh[idx],
          `${skin} high: version should increment on clearcoat toggle`
        );
        m.map?.dispose();
        m.bumpMap?.dispose();
        m.dispose();
      });
    }
  } finally {
    restore();
  }
});
