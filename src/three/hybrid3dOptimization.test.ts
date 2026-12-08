import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import * as THREE from 'three';
import { createAnimationDirector } from './animationDirector';
import {
  applyOwnerColorTintToRig,
  disposeClonedRigMaterials,
} from './characterRigController';
import {
  CHARACTER_CLIP_NAMES,
  CHARACTER_CONTRACT_LIMITS,
  createGltfAssetPool,
  disposeSharedGltfAssetPool,
  getSharedGltfAssetPool,
  normalizeGltfTemplate,
  STATIC_LANDMARK_CONTRACT_LIMITS,
  TROPHY_PODIUM_CONTRACT_LIMITS,
  validateGltfAssetContract,
} from './gltfAssetPool';
import {
  CORNER_HERO_GLB_URLS,
  createCornerDiorama,
  createOwnershipBuildingSuite,
  createTokenFinishPedestalGroup,
  upgradeCornerDioramaHeroFromGltf,
  type NightLightingPalette,
} from './models';
import { createTauntProjectilePool, POOL_TAUNT_SLOTS } from './tauntProjectiles';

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

function countMeshes(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) count += 1;
  });
  return count;
}

test('all 9 Blender GLB models exist on disk with valid glTF magic header and strict size budgets', () => {
  const modelsDir = path.resolve(process.cwd(), 'public', 'assets', 'models');
  const expectedBudgets: Array<{ file: string; maxBytes: number }> = [
    { file: 'pawn_car.glb', maxBytes: 55 * 1024 },
    { file: 'pawn_yacht.glb', maxBytes: 55 * 1024 },
    { file: 'pawn_jet.glb', maxBytes: 55 * 1024 },
    { file: 'pawn_crown.glb', maxBytes: 55 * 1024 },
    { file: 'trophy_podium.glb', maxBytes: 30_720 },
    { file: 'corner_start_crest.glb', maxBytes: 22 * 1024 },
    { file: 'corner_island_mascot.glb', maxBytes: 22 * 1024 },
    { file: 'corner_stadium_trophy.glb', maxBytes: 22 * 1024 },
    { file: 'corner_world_jet.glb', maxBytes: 22 * 1024 },
  ];

  for (const { file, maxBytes } of expectedBudgets) {
    const fullPath = path.join(modelsDir, file);
    assert.equal(fs.existsSync(fullPath), true, `Missing GLB file: ${fullPath}`);
    const buf = fs.readFileSync(fullPath);
    assert.ok(buf.byteLength > 12, `${file} is unexpectedly tiny (${buf.byteLength} B)`);
    assert.ok(
      buf.byteLength <= maxBytes,
      `${file} size ${buf.byteLength} bytes exceeded budget ${maxBytes} bytes`
    );
    // Binary glTF magic 'glTF' = 0x46546C67 little-endian
    assert.equal(buf.readUInt32LE(0), 0x46546c67, `${file} missing binary glTF magic header`);
  }
});

test('validateGltfAssetContract, normalizeGltfTemplate, contract enforcement, and shared singleton pool behave safely', async () => {
  const makeStaticProp = (widthSegs = 1) => {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ roughness: 1.5, metalness: -0.2 });
    mat.envMapIntensity = Number.NaN;
    const mesh = new THREE.Mesh(
      widthSegs > 1
        ? new THREE.SphereGeometry(0.4, 32, 32)
        : new THREE.BoxGeometry(0.4, 0.4, 0.4),
      mat
    );
    group.add(mesh);
    return { group, mesh, mat };
  };

  // Static landmark contract enforces maxBones=0, maxTriangles=900
  const okStatic = makeStaticProp(1);
  assert.equal(
    validateGltfAssetContract(okStatic.group, [], STATIC_LANDMARK_CONTRACT_LIMITS).valid,
    true
  );
  normalizeGltfTemplate(okStatic.group);
  assert.equal(okStatic.mesh.geometry.userData.sharedStatic, true);
  assert.equal(okStatic.mat.userData.sharedStatic, true);
  assert.equal(okStatic.mat.roughness, 1);
  assert.equal(okStatic.mat.metalness, 0);
  assert.equal(okStatic.mat.envMapIntensity, 1);

  const highPolyStatic = makeStaticProp(32);
  assert.equal(
    validateGltfAssetContract(highPolyStatic.group, [], STATIC_LANDMARK_CONTRACT_LIMITS).valid,
    false
  );

  // Trophy podium contract enforces required clips & bone cap
  const trophyClips = ['podium_rise', 'trophy_idle'].map(
    (name) => new THREE.AnimationClip(name, 1, [])
  );
  assert.equal(
    validateGltfAssetContract(okStatic.group, trophyClips, TROPHY_PODIUM_CONTRACT_LIMITS).valid,
    true
  );
  assert.equal(
    validateGltfAssetContract(okStatic.group, [trophyClips[0]], TROPHY_PODIUM_CONTRACT_LIMITS).valid,
    false
  );

  // Character contract rejects missing clips
  assert.equal(
    validateGltfAssetContract(okStatic.group, trophyClips, CHARACTER_CONTRACT_LIMITS).valid,
    false
  );
  const fullCharClips = CHARACTER_CLIP_NAMES.map(
    (name) => new THREE.AnimationClip(name, 1, [])
  );
  assert.equal(
    validateGltfAssetContract(okStatic.group, fullCharClips, CHARACTER_CONTRACT_LIMITS).valid,
    true
  );

  // Pool returns null when contract fails and never passes unvalidated entries
  const pool = createGltfAssetPool({
    loadGltf: async (url) => ({
      url,
      scene: highPolyStatic.group,
      animations: [],
    }),
  });
  const origWarn = console.warn;
  const warns: string[] = [];
  console.warn = (...args: unknown[]) => {
    warns.push(args.map(String).join(' '));
  };
  try {
    const rejected = await pool.acquireClone(
      '/assets/models/oversized.glb',
      STATIC_LANDMARK_CONTRACT_LIMITS
    );
    assert.equal(rejected, null);
    assert.equal(warns.length, 1);
  } finally {
    console.warn = origWarn;
    pool.dispose();
  }

  // Singleton pool shares instance and ignores facade.dispose() until explicit teardown
  disposeSharedGltfAssetPool();
  const s1 = getSharedGltfAssetPool();
  const s2 = getSharedGltfAssetPool();
  assert.equal(s1, s2);
  s1.dispose();
  assert.equal(getSharedGltfAssetPool(), s1);
  disposeSharedGltfAssetPool();
  const s3 = getSharedGltfAssetPool();
  assert.notEqual(s3, s1);
  disposeSharedGltfAssetPool();
});

test('applyOwnerColorTintToRig preserves shared template materials and disposeClonedRigMaterials only frees suit clones', () => {
  const root = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ name: 'mat_suit' });
  const suitDarkMat = new THREE.MeshStandardMaterial({ name: 'mat_suit_dark' });
  const goldMat = new THREE.MeshStandardMaterial({ name: 'mat_gold' });
  const vcolMat = new THREE.MeshStandardMaterial({ name: 'mat_body_vcol' });

  let suitDisposed = 0;
  let goldDisposed = 0;
  let vcolDisposed = 0;
  suitMat.addEventListener('dispose', () => {
    suitDisposed += 1;
  });
  goldMat.addEventListener('dispose', () => {
    goldDisposed += 1;
  });
  vcolMat.addEventListener('dispose', () => {
    vcolDisposed += 1;
  });

  const geo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
  const mesh = new THREE.Mesh(geo, [suitMat, suitDarkMat, goldMat, vcolMat]);
  root.add(mesh);

  applyOwnerColorTintToRig(root, '#E91E63', 'gold_plated');
  const mats = mesh.material as THREE.Material[];
  assert.notEqual(mats[0], suitMat);
  assert.notEqual(mats[1], suitDarkMat);
  assert.equal(mats[2], goldMat);
  assert.equal(mats[3], vcolMat);
  assert.equal(mats[0].userData.rigInstanceCloned, true);
  assert.equal(mats[0].userData.sharedStatic, false);
  assert.equal(goldMat.userData.sharedStatic, true);
  assert.equal(vcolMat.userData.sharedStatic, true);

  let clonedSuitDisposed = 0;
  mats[0].addEventListener('dispose', () => {
    clonedSuitDisposed += 1;
  });

  disposeClonedRigMaterials(root);
  assert.equal(clonedSuitDisposed, 1);
  assert.equal(suitDisposed, 0);
  assert.equal(goldDisposed, 0);
  assert.equal(vcolDisposed, 0);

  geo.dispose();
  suitMat.dispose();
  suitDarkMat.dispose();
  goldMat.dispose();
  vcolMat.dispose();
});

test('createCornerDiorama shares static materials and upgradeCornerDioramaHeroFromGltf upgrades 4 corners with safe fallback', async () => {
  const palette = makeDummyNightPalette();
  const cornerResults = [0, 8, 16, 24].map((idx) =>
    createCornerDiorama(idx, 0.44, palette)
  );
  const totalMeshes = cornerResults.reduce((sum, c) => sum + countMeshes(c.group), 0);
  assert.ok(totalMeshes <= 42, `Expected 4 corners <= 42 meshes, got ${totalMeshes}`);

  // All corners share module-level sharedStatic materials
  let sharedMatCount = 0;
  for (const c of cornerResults) {
    c.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !Array.isArray(obj.material)) {
        if (obj.material.userData?.sharedStatic) sharedMatCount += 1;
      }
    });
  }
  assert.ok(sharedMatCount >= 4);

  // Valid GLB upgrade swaps centerpiece inside spinTarget / bobTarget
  const validPool = createGltfAssetPool({
    loadGltf: async (url) => {
      const g = new THREE.Group();
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.3, 0.3),
        new THREE.MeshStandardMaterial()
      );
      m.name = `hero:${url}`;
      g.add(m);
      return { url, scene: g, animations: [] };
    },
  });

  for (const c of cornerResults) {
    assert.ok(CORNER_HERO_GLB_URLS[c.anim.tileIndex]);
    const swapped = await upgradeCornerDioramaHeroFromGltf(c.anim, validPool);
    assert.equal(swapped, true);
    const pivot =
      c.anim.tileIndex === 0 || c.anim.tileIndex === 16
        ? c.anim.spinTarget
        : c.anim.bobTarget;
    assert.ok(pivot);
    assert.equal(pivot.children.length, 1);
  }
  validPool.dispose();

  // Rejected / missing GLB leaves procedural fallback intact
  const fallbackCorner = createCornerDiorama(0, 0.44, palette);
  const beforeMeshes = countMeshes(fallbackCorner.anim.spinTarget!);
  const failingPool = createGltfAssetPool({
    loadGltf: async () => {
      throw new Error('404');
    },
  });
  const upgraded = await upgradeCornerDioramaHeroFromGltf(
    fallbackCorner.anim,
    failingPool
  );
  assert.equal(upgraded, false);
  assert.equal(countMeshes(fallbackCorner.anim.spinTarget!), beforeMeshes);
  failingPool.dispose();
});

test('createOwnershipBuildingSuite caches merged geometries across instances and survives individual suite dispose()', () => {
  const palette = makeDummyNightPalette();
  const s1 = createOwnershipBuildingSuite(1.56, 2.2, 0.44, palette, 4, 'heritage');
  const s2 = createOwnershipBuildingSuite(1.56, 2.2, 0.44, palette, 4, 'heritage');

  assert.equal(s1.padMesh.geometry, s2.padMesh.geometry);
  assert.equal(s1.padMesh.geometry.userData.sharedStatic, true);

  const collectGeos = (root: THREE.Object3D): THREE.BufferGeometry[] => {
    const out: THREE.BufferGeometry[] = [];
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) out.push(obj.geometry);
    });
    return out;
  };

  const s1StarterGeos = collectGeos(s1.starterPavilion);
  const s2StarterGeos = collectGeos(s2.starterPavilion);
  assert.deepEqual(s1StarterGeos, s2StarterGeos);
  assert.ok(s1StarterGeos.every((g) => g.userData.sharedStatic === true));

  const s1HotelGeos = collectGeos(s1.hotel);
  const s2HotelGeos = collectGeos(s2.hotel);
  assert.deepEqual(s1HotelGeos, s2HotelGeos);

  let sharedGeoDisposed = 0;
  for (const g of s2HotelGeos) {
    g.addEventListener('dispose', () => {
      sharedGeoDisposed += 1;
    });
  }

  s1.dispose();
  assert.equal(
    sharedGeoDisposed,
    0,
    'Disposing one building suite must not dispose cached sharedStatic geometries'
  );

  // Verify single-mesh building transforms (roof/canopy/lantern) were baked instead of collapsing to origin
  s2.starterPavilion.updateMatrixWorld(true);
  const starterBounds = new THREE.Box3().setFromObject(s2.starterPavilion);
  assert.ok(
    starterBounds.max.y > 0.35,
    `Expected heritage starterPavilion max.y > 0.35 with baked roof transform, got ${starterBounds.max.y}`
  );
  s2.dispose();
});

test('midnight_neon pedestal spinRing and tauntProjectiles batch meshes and share merged geometries across slots', () => {
  const neonPed = createTokenFinishPedestalGroup('#29B6F6', 'midnight_neon');
  assert.ok(neonPed.spinRing);
  assert.equal(
    countMeshes(neonPed.spinRing),
    1,
    'midnight_neon spinRing 4 fins should batch into 1 draw call'
  );
  neonPed.dispose();

  const scene = new THREE.Scene();
  const director = createAnimationDirector();
  const tauntPool = createTauntProjectilePool({
    scene,
    director,
    getQualityTier: () => 'high',
    getReducedMotion: () => false,
  });

  assert.equal(scene.children.length, POOL_TAUNT_SLOTS);
  const slot0 = scene.children[0];
  const slot1 = scene.children[1];
  // variantGroups order in buildSlot: [slipper, tomato, confetti, cash_stack]
  const slipper0 = slot0.children[0].children[0];
  const slipper1 = slot1.children[0].children[0];
  const tomato0 = slot0.children[1].children[0];
  const cash0 = slot0.children[3].children[0];

  assert.ok(countMeshes(slipper0) <= 3, `Expected batched slipper <= 3 meshes, got ${countMeshes(slipper0)}`);
  assert.ok(countMeshes(tomato0) <= 2, `Expected batched tomato <= 2 meshes, got ${countMeshes(tomato0)}`);
  assert.ok(countMeshes(cash0) <= 3, `Expected batched cash_stack <= 3 meshes, got ${countMeshes(cash0)}`);

  const geos0: THREE.BufferGeometry[] = [];
  const geos1: THREE.BufferGeometry[] = [];
  slipper0.traverse((o) => {
    if (o instanceof THREE.Mesh) geos0.push(o.geometry);
  });
  slipper1.traverse((o) => {
    if (o instanceof THREE.Mesh) geos1.push(o.geometry);
  });
  assert.deepEqual(geos0, geos1, 'All taunt slots should share merged projectile geometries');

  // Verify baked single-mesh transforms on slipper strap, tomato body squash, and cash topBillA
  const slipperBoundsByMatCount = slipper0.children.map((m) => {
    const mesh = m as THREE.Mesh;
    mesh.geometry.computeBoundingBox();
    return mesh.geometry.boundingBox!.clone();
  });
  // TorusGeometry (6 radial segs) sits in XY plane; after position.y=0.02, position.z=0.04,
  // and scale.z=2.0, z span is ~0.145 (vs unbaked 0.073) and max.z is ~0.113 (vs 0.036).
  const strapBox = slipperBoundsByMatCount.find(
    (b) => b.max.z - b.min.z > 0.14 && b.max.z < 0.2 && b.max.x - b.min.x > 0.35
  );
  assert.ok(
    strapBox && strapBox.max.z > 0.1 && strapBox.min.y > 0.01,
    `Slipper strap single-mesh scale.z=2.0 & position.z=0.04 must be baked into geometry (boxes=${JSON.stringify(slipperBoundsByMatCount)})`
  );

  tomato0.children.forEach((m) => (m as THREE.Mesh).geometry.computeBoundingBox());
  const tomatoBodyBox = tomato0.children
    .map((m) => (m as THREE.Mesh).geometry.boundingBox!)
    .find((b) => b.max.x - b.min.x > 0.4);
  assert.ok(tomatoBodyBox, 'Expected tomato body mesh');
  const tomatoYHeight = tomatoBodyBox.max.y - tomatoBodyBox.min.y;
  assert.ok(
    tomatoYHeight < 0.39,
    `Expected tomato body squashed height ~0.36 (<0.39), got ${tomatoYHeight}`
  );

  cash0.children.forEach((m) => (m as THREE.Mesh).geometry.computeBoundingBox());
  const topBillBox = cash0.children
    .map((m) => (m as THREE.Mesh).geometry.boundingBox!)
    .find((b) => b.min.y > 0.05);
  assert.ok(
    topBillBox && topBillBox.min.y > 0.06,
    'Cash stack topBillA single-mesh elevation y=0.082 must be baked into geometry'
  );

  tauntPool.dispose();
  director.dispose();
});
