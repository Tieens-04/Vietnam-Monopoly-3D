import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHARACTER_PERSONAS } from '../game/avatarLogic';
import {
  getBuildingThemeMeta,
  getTokenFinishMeta,
  type BuildingThemeId,
  type BuildingVisualStyle,
  type TokenFinishId,
} from '../game/cosmetics';
import { formatCountdownClock } from '../game/rules';
import { RegionalArchitectureStyle } from '../game/visualTheme';
import {
  STATIC_LANDMARK_CONTRACT_LIMITS,
  type GltfAssetPool,
} from './gltfAssetPool';
import {
  create3DTaxGrassTexture,
  createBoulevardRoadTexture,
  createBusinessTourPitchTexture,
  createCardDeckTopTexture,
  createCountdownClockBoardTexture,
  createOuterPriceTabTexture,
  drawCountdownClockBoardToCanvas,
} from './textures';

export interface NightLightingPalette {
  houseWindowMat: THREE.MeshStandardMaterial;
  hotelWindowMat: THREE.MeshStandardMaterial;
  hotelBeaconMat: THREE.MeshStandardMaterial;
  skylineTowerMat: THREE.MeshStandardMaterial;
  cityBuildingWinMat: THREE.MeshStandardMaterial;
  streetLampBulbMat: THREE.MeshStandardMaterial;
  streetLampHaloMat: THREE.MeshBasicMaterial;
  lanternSilkMat: THREE.MeshStandardMaterial;
  fountainWaterMat: THREE.MeshStandardMaterial;
  balloonGlowMat: THREE.MeshStandardMaterial;
  tokenHeadlightMat: THREE.MeshStandardMaterial;
  oceanMat: THREE.MeshStandardMaterial;
  islandMat: THREE.MeshStandardMaterial;
  lawnMat: THREE.MeshStandardMaterial;
  starMat: THREE.PointsMaterial;
  skyDomeUniforms: {
    uNightFactor: { value: number };
    uLinearOutput: { value: number };
    uDayBlueTop: { value: THREE.Color };
    uDayBlueMid: { value: THREE.Color };
    uDayHorizon: { value: THREE.Color };
    uDayPinkMid: { value: THREE.Color };
    uDayPinkWarm: { value: THREE.Color };
    uNightTop: { value: THREE.Color };
    uNightBottom: { value: THREE.Color };
  };
}

export interface BoulevardCarAnim {
  group: THREE.Group;
  baseY: number;
  phase: number;
}

export interface ProtrudingPriceTabRefs {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  collarMat: THREE.MeshStandardMaterial;
  topMat: THREE.MeshStandardMaterial;
}

export interface OwnershipBuildingSuiteRefs {
  root: THREE.Group;
  architectureStyle: BuildingVisualStyle;
  buildBaseY: number;
  innerZ: number;
  padMesh: THREE.Mesh;
  padMat: THREE.MeshStandardMaterial;
  facadeMat: THREE.MeshPhysicalMaterial;
  roofMat: THREE.MeshPhysicalMaterial;
  starterPavilion: THREE.Group;
  houses: THREE.Group[];
  hotel: THREE.Group;
  shieldGroup: THREE.Group;
  levelBadgeMesh: THREE.Mesh;
  levelBadgeMat: THREE.MeshBasicMaterial;
  setOwnerTint: (ownerHex: string, buildingTheme?: BuildingThemeId) => void;
  setQualityOptions: (opts: {
    shadowsEnabled: boolean;
    clearcoatEnabled: boolean;
  }) => void;
  dispose: () => void;
}

export interface TokenFinishPedestalRefs {
  group: THREE.Group;
  spinRing: THREE.Object3D | null;
  dispose: () => void;
}

export interface CornerDioramaAnimRefs {
  tileIndex: number;
  bobTarget: THREE.Object3D | null;
  spinTarget: THREE.Object3D | null;
  baseBobY: number;
}

function createSoftGlowDiscTexture(
  innerRgba: string,
  midRgba: string,
  outerRgba = 'rgba(251, 191, 36, 0)'
): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    2,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.55, midRgba);
  grad.addColorStop(1, outerRgba);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNightLightingPalette(maxAnisotropy = 4): NightLightingPalette {
  const lampHaloTex = createSoftGlowDiscTexture(
    'rgba(254, 240, 138, 0.92)',
    'rgba(217, 119, 6, 0.42)',
    'rgba(217, 119, 6, 0)'
  );
  const tabletopTex = createBoulevardRoadTexture(maxAnisotropy);
  const pitchTex = createBusinessTourPitchTexture(maxAnisotropy);

  return {
    houseWindowMat: new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.45,
      metalness: 0.1,
      emissive: 0xfbbf24,
      emissiveIntensity: 0,
    }),
    hotelWindowMat: new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.35,
      metalness: 0.15,
      emissive: 0xfde047,
      emissiveIntensity: 0,
    }),
    hotelBeaconMat: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.35,
      metalness: 0.45,
      emissive: 0xfef08a,
      emissiveIntensity: 0,
    }),
    skylineTowerMat: new THREE.MeshStandardMaterial({
      color: 0x29b6f6,
      roughness: 0.5,
      metalness: 0.15,
      emissive: 0x5eead4,
      emissiveIntensity: 0,
    }),
    cityBuildingWinMat: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.5,
      metalness: 0.1,
      emissive: 0xfde047,
      emissiveIntensity: 0,
    }),
    streetLampBulbMat: new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      roughness: 0.4,
      metalness: 0.05,
      emissive: 0xfbbf24,
      emissiveIntensity: 0,
    }),
    streetLampHaloMat: new THREE.MeshBasicMaterial({
      map: lampHaloTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0,
    }),
    lanternSilkMat: new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      roughness: 0.65,
      metalness: 0.08,
      emissive: 0xf59e0b,
      emissiveIntensity: 0,
    }),
    fountainWaterMat: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.32,
      metalness: 0.12,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0,
    }),
    balloonGlowMat: new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      roughness: 0.68,
      metalness: 0.1,
      emissive: 0xf59e0b,
      emissiveIntensity: 0,
    }),
    tokenHeadlightMat: markSharedMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        roughness: 0.45,
        metalness: 0.15,
        emissive: 0xfde047,
        emissiveIntensity: 0,
      })
    ),
    oceanMat: new THREE.MeshStandardMaterial({
      color: 0xdcf0ff,
      roughness: 0.85,
      metalness: 0.02,
    }),
    islandMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tabletopTex,
      roughness: 0.7,
      metalness: 0.1,
      emissive: 0x000000,
      emissiveIntensity: 0,
    }),
    lawnMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pitchTex,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.08,
      emissive: 0x62c42c,
      emissiveIntensity: 0.06,
    }),
    starMat: new THREE.PointsMaterial({
      color: 0xfef9c3,
      size: 0.68,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      fog: false,
    }),
    skyDomeUniforms: {
      uNightFactor: { value: 0 },
      uLinearOutput: { value: 0 },
      uDayBlueTop: { value: new THREE.Color('#7CC6FE') },
      uDayBlueMid: { value: new THREE.Color('#B5E2FF') },
      uDayHorizon: { value: new THREE.Color('#FFF0F5') },
      uDayPinkMid: { value: new THREE.Color('#FFC6D9') },
      uDayPinkWarm: { value: new THREE.Color('#FFB5A7') },
      uNightTop: { value: new THREE.Color('#0B1638') },
      uNightBottom: { value: new THREE.Color('#232F6E') },
    },
  };
}

function markSharedGeo<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.sharedStatic = true;
  return geo;
}

function markSharedMat<T extends THREE.Material>(mat: T): T {
  mat.userData.sharedStatic = true;
  return mat;
}

/**
 * Builds a BoxGeometry whose 5 side/bottom faces (+X, -X, -Y, +Z, -Z) are batched into
 * Group 0 (`materialIndex = 0`) and whose +Y top face is in Group 1 (`materialIndex = 1`).
 * Cuts WebGL draw calls per textured tile/tab/card from 6 down to 2 with identical visuals!
 */
export function createTopCappedBoxGeometry(
  width: number,
  height: number,
  depth: number
): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(width, height, depth);
  const srcIndex = box.getIndex();
  if (!srcIndex || box.groups.length !== 6) return box;

  const srcArr = srcIndex.array;
  const reordered = new Uint16Array(srcArr.length);
  let writeCursor = 0;

  for (let g = 0; g < box.groups.length; g++) {
    if (g === 2) continue;
    const grp = box.groups[g];
    for (let k = 0; k < grp.count; k++) {
      reordered[writeCursor++] = srcArr[grp.start + k];
    }
  }
  const sideCount = writeCursor;

  const topGrp = box.groups[2];
  for (let k = 0; k < topGrp.count; k++) {
    reordered[writeCursor++] = srcArr[topGrp.start + k];
  }
  const topCount = topGrp.count;

  box.setIndex(new THREE.BufferAttribute(reordered, 1));
  box.clearGroups();
  box.addGroup(0, sideCount, 0);
  box.addGroup(sideCount, topCount, 1);
  return box;
}

/**
 * Merges static `THREE.Mesh` descendants inside `root` that share the exact same `Material`
 * instance (skipping excluded subtrees, multi-material meshes, and `depthWrite: false` decals).
 * Preserves local-to-root vertex positions, normals, UVs, and shadow flags while drastically
 * reducing per-frame WebGL draw calls during camera rotation.
 */
export function mergeGroupMeshesByMaterial(
  root: THREE.Group,
  excludeSubtrees?: Set<THREE.Object3D>,
  options?: { bakeSingleMeshes?: boolean }
): void {
  const savedPos = root.position.clone();
  const savedQuat = root.quaternion.clone();
  const savedScale = root.scale.clone();

  root.position.set(0, 0, 0);
  root.quaternion.identity();
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);

  const buckets = new Map<THREE.Material, THREE.Mesh[]>();
  const walk = (node: THREE.Object3D) => {
    if (excludeSubtrees?.has(node)) return;
    if (node instanceof THREE.Mesh) {
      if (
        !Array.isArray(node.material) &&
        node.material &&
        node.material.depthWrite !== false
      ) {
        let list = buckets.get(node.material);
        if (!list) {
          list = [];
          buckets.set(node.material, list);
        }
        list.push(node);
      }
    }
    for (let i = 0; i < node.children.length; i++) {
      walk(node.children[i]);
    }
  };
  walk(root);

  const identityMat = new THREE.Matrix4();
  for (const [mat, meshes] of buckets.entries()) {
    if (meshes.length < 2) {
      if (options?.bakeSingleMeshes && meshes.length === 1) {
        const m = meshes[0];
        if (!m.matrixWorld.equals(identityMat)) {
          const origGeo = m.geometry;
          const baked = origGeo.clone();
          baked.userData = {};
          baked.applyMatrix4(m.matrixWorld);
          if (!origGeo.userData?.sharedStatic) {
            origGeo.dispose();
          }
          m.geometry = baked;
          m.position.set(0, 0, 0);
          m.quaternion.identity();
          m.scale.set(1, 1, 1);
        }
        if (m.parent !== root) {
          m.parent?.remove(m);
          root.add(m);
        }
      }
      continue;
    }

    const bakedParts: THREE.BufferGeometry[] = [];
    let anyCastShadow = false;
    let anyReceiveShadow = false;

    for (const m of meshes) {
      if (m.castShadow) anyCastShadow = true;
      if (m.receiveShadow) anyReceiveShadow = true;

      const baked = m.geometry.index
        ? m.geometry.toNonIndexed()
        : m.geometry.clone();
      const posAttr = baked.getAttribute('position');
      if (!baked.hasAttribute('normal')) {
        baked.computeVertexNormals();
      }
      if (!baked.hasAttribute('uv') && posAttr) {
        baked.setAttribute(
          'uv',
          new THREE.Float32BufferAttribute(new Float32Array(posAttr.count * 2), 2)
        );
      }
      for (const attrName of Object.keys(baked.attributes)) {
        if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
          baked.deleteAttribute(attrName);
        }
      }
      baked.clearGroups();
      baked.applyMatrix4(m.matrixWorld);
      bakedParts.push(baked);
    }

    const mergedGeo = mergeGeometries(bakedParts, false);
    for (const bp of bakedParts) {
      bp.dispose();
    }
    if (!mergedGeo) continue;

    for (const m of meshes) {
      m.parent?.remove(m);
      if (m.geometry && !m.geometry.userData?.sharedStatic) {
        m.geometry.dispose();
      }
    }

    const mergedMesh = new THREE.Mesh(mergedGeo, mat);
    mergedMesh.castShadow = anyCastShadow;
    mergedMesh.receiveShadow = anyReceiveShadow;
    root.add(mergedMesh);
  }

  // Prune empty intermediate Groups left behind after merging
  const pruneEmptyGroups = (parent: THREE.Object3D) => {
    for (let i = parent.children.length - 1; i >= 0; i--) {
      const child = parent.children[i];
      if (excludeSubtrees?.has(child)) continue;
      if (child.type === 'Group') {
        pruneEmptyGroups(child);
        if (child.children.length === 0) {
          parent.remove(child);
        }
      }
    }
  };
  pruneEmptyGroups(root);

  root.position.copy(savedPos);
  root.quaternion.copy(savedQuat);
  root.scale.copy(savedScale);
}

const contactShadowTexCache = new Map<number, THREE.CanvasTexture>();

function createContactShadow(radius: number, opacity = 0.3): THREE.Mesh {
  let tex = contactShadowTexCache.get(opacity);
  if (!tex) {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      2,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, `rgba(15, 23, 42, ${opacity})`);
    grad.addColorStop(0.65, `rgba(15, 23, 42, ${opacity * 0.42})`);
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    tex = new THREE.CanvasTexture(canvas);
    tex.userData.sharedStatic = true;
    contactShadowTexCache.set(opacity, tex);
  }

  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.015;
  return mesh;
}

const SHARED_TAB_WALL_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: 0xf4f5f7,
    roughness: 0.7,
    metalness: 0.1,
  })
);
const SHARED_TAB_NECK_GEO = markSharedGeo(new THREE.BoxGeometry(1.04, 0.24, 0.38));
const SHARED_TAB_COLLAR_GEO = markSharedGeo(new THREE.BoxGeometry(1.44, 0.18, 1.04));
const SHARED_TAB_PLATE_GEO = markSharedGeo(
  createTopCappedBoxGeometry(1.34, 0.18, 0.92)
);

/**
 * Builds a chunky Business Tour 3D Price Tab extending OUTWARD from the outer edge of a tile.
 * Uses matte/toon-like PBR materials (roughness: 0.7, metalness: 0.1).
 */
export function createProtrudingPriceTab(
  initialLabel: string,
  accentHex: string,
  flip180: boolean,
  maxAnisotropy: number
): ProtrudingPriceTabRefs {
  const group = new THREE.Group();

  const isNegative = initialLabel.startsWith('-');
  const initialCollarColor = new THREE.Color(
    isNegative ? '#FB7185' : accentHex || '#CBD5E1'
  ).lerp(new THREE.Color('#FFFFFF'), isNegative ? 0.08 : 0.35);
  const collarMat = new THREE.MeshStandardMaterial({
    color: initialCollarColor,
    roughness: 0.58,
    metalness: 0.12,
  });

  const topTex = createOuterPriceTabTexture(
    initialLabel,
    accentHex,
    null,
    { isFestival: false, cupMultiplier: null },
    flip180,
    maxAnisotropy
  );
  const topMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: topTex,
    roughness: 0.68,
    metalness: 0.08,
  });

  // 1. Structural 3D bridge neck + 2. Chunky lower bevelled 3D collar (merged into 1 draw call!)
  const collarGroup = new THREE.Group();
  const neck = new THREE.Mesh(SHARED_TAB_NECK_GEO, collarMat);
  neck.position.set(0, 0.1, 1.35);
  neck.castShadow = true;
  collarGroup.add(neck);

  const lowerCollar = new THREE.Mesh(SHARED_TAB_COLLAR_GEO, collarMat);
  lowerCollar.position.set(0, 0.08, 1.81);
  lowerCollar.castShadow = true;
  lowerCollar.receiveShadow = true;
  collarGroup.add(lowerCollar);
  mergeGroupMeshesByMaterial(collarGroup);
  group.add(collarGroup);

  // 3. Raised #F4F5F7 3D price plate displaying bold dark-slate shorthand (200K, 1.2M)
  const hitMesh = new THREE.Mesh(SHARED_TAB_PLATE_GEO, [
    SHARED_TAB_WALL_MAT,
    topMat,
  ]);
  hitMesh.position.set(0, 0.22, 1.81);
  hitMesh.castShadow = true;
  hitMesh.receiveShadow = true;
  group.add(hitMesh);

  return { group, hitMesh, collarMat, topMat };
}

/**
 * Stylized 3D Character Pawns standing directly on the tiles in Business Tour fashion!
 * Each pawn wears a vibrant tailored suit in the player's signature color (#F5B800, #66C61C, #E91E63, #29B6F6)
 * with expressive chibi proportions and distinct character headwear.
 */
export function createPlayerTokenMesh(
  tokenType: 'car' | 'yacht' | 'jet' | 'crown',
  colorHex: string,
  palette?: NightLightingPalette,
  tokenFinish: TokenFinishId = 'classic'
): THREE.Group {
  const group = new THREE.Group();

  const finishMeta = getTokenFinishMeta(tokenFinish);
  const suitColor = new THREE.Color(colorHex);
  const styledSuitColor =
    finishMeta.suitTintMix > 0
      ? suitColor
          .clone()
          .lerp(new THREE.Color(finishMeta.suitTintHex), finishMeta.suitTintMix)
      : suitColor.clone();
  const darkSuitColor = styledSuitColor.clone().multiplyScalar(0.74);

  const suitMat = new THREE.MeshPhysicalMaterial({
    color: styledSuitColor,
    roughness: finishMeta.roughness,
    metalness: finishMeta.metalness,
    clearcoat: finishMeta.clearcoat,
    clearcoatRoughness: Math.max(0.06, finishMeta.roughness * 0.45),
    emissive: finishMeta.ownerEmissiveIntensity > 0 ? suitColor : 0x000000,
    emissiveIntensity: finishMeta.ownerEmissiveIntensity,
  });
  const suitDarkMat = new THREE.MeshStandardMaterial({
    color: darkSuitColor,
    roughness: Math.min(0.8, finishMeta.roughness + 0.14),
    metalness: finishMeta.metalness,
    emissive: finishMeta.ownerEmissiveIntensity > 0 ? suitColor : 0x000000,
    emissiveIntensity: finishMeta.ownerEmissiveIntensity * 0.65,
  });
  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.36,
    metalness: 0.08,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xfbd5bd,
    roughness: 0.62,
    metalness: 0.02,
    emissive: 0xffbfa3,
    emissiveIntensity: 0.05,
  });
  const blushMat = new THREE.MeshBasicMaterial({
    color: 0xff8fab,
    transparent: true,
    opacity: 0.45,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.22,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.26,
    metalness: 0.65,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.16,
    metalness: 0.2,
    clearcoat: 0.9,
  });
  const headlightMat = palette?.tokenHeadlightMat ?? goldMat;

  const hairHex =
    tokenType === 'car'
      ? 0x2a1810
      : tokenType === 'yacht'
        ? 0x1e293b
        : tokenType === 'jet'
          ? 0x4a2512
          : 0x6b2814;
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairHex,
    roughness: 0.58,
    metalness: 0.08,
  });

  group.add(createContactShadow(0.46, 0.38));

  // Glossy metallic-rimmed pedestal base + bespoke Business Tour vehicle/emblem mount!
  const baseGoldRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.39, 0.06, 24),
    goldMat
  );
  baseGoldRim.position.y = 0.03;
  baseGoldRim.castShadow = true;
  group.add(baseGoldRim);

  const baseDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.34, 0.05, 24),
    whiteMat
  );
  baseDisc.position.y = 0.068;
  group.add(baseDisc);

  const baseInner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 0.03, 24),
    suitMat
  );
  baseInner.position.y = 0.095;
  group.add(baseInner);

  // Signature Archetype Luxury Mount around Pedestal so all 4 tokens have unmistakable silhouettes!
  if (tokenType === 'car') {
    // Sleek Supercar front nose, fenders, wheels & glowing LED headlights
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.56), suitMat);
    hood.position.set(0, 0.14, 0.08);
    hood.castShadow = true;
    group.add(hood);

    const splitter = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.035, 0.14), goldMat);
    splitter.position.set(0, 0.09, 0.34);
    group.add(splitter);

    const wheelGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.06, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [
      [-0.24, 0.2],
      [0.24, 0.2],
      [-0.24, -0.14],
      [0.24, -0.14],
    ]) {
      const wheel = new THREE.Mesh(wheelGeo, shoeMat);
      wheel.position.set(wx, 0.1, wz);
      group.add(wheel);
    }

    for (const hx of [-0.14, 0.14]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.05), headlightMat);
      lamp.position.set(hx, 0.15, 0.36);
      group.add(lamp);
    }
  } else if (tokenType === 'yacht') {
    // Luxury Speed-Yacht pointed white hull bow + golden deck rail + windshield
    const hull = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 4), whiteMat);
    hull.rotation.x = Math.PI / 2;
    hull.rotation.z = Math.PI / 4;
    hull.scale.set(0.95, 1, 0.44);
    hull.position.set(0, 0.14, 0.16);
    hull.castShadow = true;
    group.add(hull);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.44), suitMat);
    stripe.position.set(0, 0.16, 0.02);
    group.add(stripe);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.08), glassMat);
    windshield.rotation.x = -0.35;
    windshield.position.set(0, 0.22, 0.18);
    group.add(windshield);
  } else if (tokenType === 'jet') {
    // Executive Jet swept wings + twin gold-trimmed turbofan engines
    const wings = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.04, 0.22), suitMat);
    wings.position.set(0, 0.15, -0.02);
    wings.castShadow = true;
    group.add(wings);

    const wingTips = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.1, 0.05), goldMat);
    wingTips.position.set(0, 0.19, -0.08);
    group.add(wingTips);

    const engGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.24, 12);
    engGeo.rotateX(Math.PI / 2);
    for (const ex of [-0.26, 0.26]) {
      const eng = new THREE.Mesh(engGeo, whiteMat);
      eng.position.set(ex, 0.12, 0.06);
      group.add(eng);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), headlightMat);
      glow.position.set(ex, 0.12, 0.18);
      group.add(glow);
    }
  } else {
    // Royal Crown Jewel Pedestal Cushion with 6 glowing golden spires around the rim
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), goldMat);
      jewel.position.set(Math.cos(a) * 0.31, 0.14, Math.sin(a) * 0.31);
      group.add(jewel);
    }
  }

  // Shoes & Legs standing proudly
  const legGeo = new THREE.CylinderGeometry(0.068, 0.062, 0.22, 10);
  const shoeGeo = new THREE.BoxGeometry(0.13, 0.07, 0.18);
  for (const lx of [-0.095, 0.095]) {
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(lx, 0.13, 0.025);
    shoe.castShadow = true;
    group.add(shoe);

    const leg = new THREE.Mesh(legGeo, suitDarkMat);
    leg.position.set(lx, 0.255, 0);
    leg.castShadow = true;
    group.add(leg);
  }

  const isFemale = CHARACTER_PERSONAS[tokenType]?.isFemale ?? (tokenType === 'yacht' || tokenType === 'crown');
  group.userData.isFemalePersona = isFemale;

  // Stylized Suit Torso + Crisp White Shirt V-Collar + Male Tie vs Female Pearl Necklace & Royal Brooch
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(isFemale ? 0.168 : 0.185, isFemale ? 0.148 : 0.158, 0.32, 16),
    suitMat
  );
  torso.scale.set(isFemale ? 1.02 : 1.08, 1, 0.84);
  torso.position.y = 0.495;
  torso.castShadow = true;
  group.add(torso);

  const shirtFront = new THREE.Mesh(
    new THREE.BoxGeometry(isFemale ? 0.118 : 0.13, 0.18, 0.04),
    whiteMat
  );
  shirtFront.position.set(0, 0.545, 0.132);
  group.add(shirtFront);

  if (isFemale) {
    group.userData.hasNecktie = false;
    const pearlNecklace = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.016, 8, 16, Math.PI * 1.15),
      whiteMat
    );
    pearlNecklace.rotation.x = Math.PI * 0.42;
    pearlNecklace.rotation.z = Math.PI * 0.92;
    pearlNecklace.position.set(0, 0.615, 0.115);
    group.add(pearlNecklace);

    const brooch = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.036, 0),
      goldMat
    );
    brooch.position.set(0, 0.555, 0.15);
    group.add(brooch);
  } else {
    group.userData.hasNecktie = true;
    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.14, 0.055),
      goldMat
    );
    tie.position.set(0, 0.525, 0.145);
    group.add(tie);
  }

  const armGeo = new THREE.CylinderGeometry(0.052, 0.046, 0.26, 10);
  const handGeo = new THREE.SphereGeometry(0.052, 10, 8);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, suitMat);
    arm.position.set(side * 0.225, 0.495, 0.01);
    arm.rotation.z = side * -0.22;
    arm.castShadow = true;
    group.add(arm);

    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.set(side * 0.255, 0.365, 0.02);
    group.add(hand);
  }

  // Expressive Chibi Head with Eye Catchlights & Rosy Cheeks
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.835;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.212, 20, 16), skinMat);
  head.scale.set(1.02, 0.98, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  const eyeGeo = new THREE.SphereGeometry(0.028, 10, 10);
  const catchGeo = new THREE.SphereGeometry(0.011, 8, 8);
  const blushGeo = new THREE.SphereGeometry(0.032, 8, 8);
  for (const ex of [-0.072, 0.072]) {
    const eye = new THREE.Mesh(eyeGeo, shoeMat);
    eye.position.set(ex, 0.015, 0.193);
    headGroup.add(eye);

    const catchLight = new THREE.Mesh(catchGeo, whiteMat);
    catchLight.position.set(ex + 0.009, 0.025, 0.214);
    headGroup.add(catchLight);

    const cheek = new THREE.Mesh(blushGeo, blushMat);
    cheek.scale.set(1.2, 0.65, 0.35);
    cheek.position.set(ex * 1.48, -0.032, 0.184);
    headGroup.add(cheek);
  }

  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.224, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.64),
    hairMat
  );
  hairBack.rotation.x = -0.22;
  hairBack.position.set(0, 0.02, -0.02);
  headGroup.add(hairBack);

  if (tokenType === 'car') {
    group.userData.hasSideHairLocks = false;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.22), hairMat);
    crest.position.set(0, 0.19, 0.04);
    crest.rotation.x = -0.18;
    headGroup.add(crest);

    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.065, 0.06), shoeMat);
    shades.position.set(0, 0.03, 0.196);
    headGroup.add(shades);
  } else if (tokenType === 'yacht') {
    group.userData.hasSideHairLocks = true;
    const bobLockGeo = new THREE.CapsuleGeometry(0.052, 0.16, 6, 10);
    for (const side of [-1, 1]) {
      const lock = new THREE.Mesh(bobLockGeo, hairMat);
      lock.position.set(side * 0.195, -0.06, 0.035);
      lock.rotation.z = side * 0.14;
      headGroup.add(lock);
    }

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.03, 18), whiteMat);
    brim.position.set(0, 0.16, 0);
    brim.rotation.x = -0.1;
    headGroup.add(brim);

    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.12, 16), suitMat);
    hatCrown.position.set(0, 0.22, -0.01);
    headGroup.add(hatCrown);
  } else if (tokenType === 'jet') {
    group.userData.hasSideHairLocks = false;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.035, 16), suitDarkMat);
    brim.position.set(0, 0.16, 0);
    headGroup.add(brim);

    const topHat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.18, 16), suitMat);
    topHat.position.set(0, 0.25, 0);
    headGroup.add(topHat);

    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.04, 16), goldMat);
    hatBand.position.set(0, 0.19, 0);
    headGroup.add(hatBand);
  } else {
    group.userData.hasSideHairLocks = true;
    // Flowing shoulder-length royal chestnut curls + golden 5-spire crown with emerald gem
    const royalLockGeo = new THREE.CapsuleGeometry(0.058, 0.22, 8, 10);
    for (const side of [-1, 1]) {
      const lock = new THREE.Mesh(royalLockGeo, hairMat);
      lock.position.set(side * 0.198, -0.095, 0.05);
      lock.rotation.z = side * 0.12;
      lock.rotation.x = 0.1;
      headGroup.add(lock);
    }

    const crownBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.145, 0.105, 14),
      goldMat
    );
    crownBase.position.y = 0.225;
    headGroup.add(crownBase);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.13, 6), goldMat);
      spike.position.set(Math.cos(a) * 0.12, 0.315, Math.sin(a) * 0.12);
      headGroup.add(spike);
    }
  }

  group.add(headGroup);
  mergeGroupMeshesByMaterial(group);
  return group;
}

const SHARED_PEDESTAL_AURA_DISC_GEO = markSharedGeo(
  (() => {
    const g = new THREE.RingGeometry(0.37, 0.53, 28);
    g.rotateX(-Math.PI / 2);
    return g;
  })()
);

/**
 * Builds sculpted 3D pedestal ornaments beneath a pawn for each TokenFinishId.
 * Returns a clean empty hidden group for `'classic'` so baseline pawn mesh counts stay untouched.
 */
export function createTokenFinishPedestalGroup(
  colorHex: string,
  tokenFinish: TokenFinishId = 'classic'
): TokenFinishPedestalRefs {
  const group = new THREE.Group();
  const createdGeos: THREE.BufferGeometry[] = [];
  const createdMats: THREE.Material[] = [];

  if (tokenFinish === 'classic') {
    group.visible = false;
    return {
      group,
      spinRing: null,
      dispose: () => {
        group.removeFromParent();
      },
    };
  }

  const finishMeta = getTokenFinishMeta(tokenFinish);
  const ownerColor = new THREE.Color(colorHex);
  const auraColor = ownerColor.clone();
  if (finishMeta.auraTintMix > 0) {
    auraColor.lerp(new THREE.Color(finishMeta.auraTintHex), finishMeta.auraTintMix);
  }

  const auraMat = new THREE.MeshBasicMaterial({
    color: auraColor,
    transparent: true,
    opacity: finishMeta.auraOpacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  createdMats.push(auraMat);

  const auraMesh = new THREE.Mesh(SHARED_PEDESTAL_AURA_DISC_GEO, auraMat);
  auraMesh.position.y = 0.018;
  group.add(auraMesh);

  let spinRing: THREE.Object3D | null = null;
  const staticContainer = new THREE.Group();
  group.add(staticContainer);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    createdGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    createdMats.push(m);
    return m;
  };

  if (tokenFinish === 'chrome_mirror') {
    const chromeMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf1f5f9,
        roughness: 0.12,
        metalness: 0.9,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        emissive: auraColor,
        emissiveIntensity: 0.08,
      })
    );
    const baseRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.45, 0.026, 10, 28)),
      chromeMat
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.026;
    staticContainer.add(baseRing);

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const fin = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.055, 0.045, 0.085)),
        chromeMat
      );
      fin.position.set(Math.sin(a) * 0.45, 0.045, Math.cos(a) * 0.45);
      fin.rotation.y = a;
      staticContainer.add(fin);
    }

    const gyroMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.14,
        metalness: 0.92,
        emissive: auraColor,
        emissiveIntensity: 0.28,
      })
    );
    const gyroGroup = new THREE.Group();
    gyroGroup.position.y = 0.14;
    const gyroRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.49, 0.015, 8, 28)),
      gyroMat
    );
    gyroRing.rotation.x = Math.PI / 2 + 0.18;
    gyroGroup.add(gyroRing);
    group.add(gyroGroup);
    spinRing = gyroGroup;
  } else if (tokenFinish === 'gold_plated') {
    const goldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfacc15,
        roughness: 0.16,
        metalness: 0.84,
        clearcoat: 0.92,
        emissive: 0x92400e,
        emissiveIntensity: 0.14,
      })
    );
    const rubyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: ownerColor,
        emissive: ownerColor,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.35,
      })
    );

    const medallionRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.45, 0.032, 10, 28)),
      goldMat
    );
    medallionRing.rotation.x = Math.PI / 2;
    medallionRing.position.y = 0.032;
    staticContainer.add(medallionRing);

    const studGeo = new THREE.OctahedronGeometry(0.032, 0);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const stud = new THREE.Mesh(studGeo, i % 2 === 0 ? goldMat : rubyMat);
      stud.position.set(Math.sin(a) * 0.45, 0.062, Math.cos(a) * 0.45);
      stud.rotation.y = a;
      staticContainer.add(stud);
    }
    studGeo.dispose();

    const haloGroup = new THREE.Group();
    haloGroup.position.y = 0.15;
    const haloRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.5, 0.016, 8, 28)),
      goldMat
    );
    haloRing.rotation.x = Math.PI / 2 - 0.14;
    haloGroup.add(haloRing);
    group.add(haloGroup);
    spinRing = haloGroup;
  } else if (tokenFinish === 'midnight_neon') {
    const darkHexMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.26,
        metalness: 0.72,
      })
    );
    const neonCol = ownerColor.clone().lerp(new THREE.Color(0x22d3ee), 0.38);
    const neonMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: neonCol,
        emissive: neonCol,
        emissiveIntensity: 1.05,
        roughness: 0.16,
        metalness: 0.3,
      })
    );

    const hexPlinth = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.47, 0.51, 0.04, 6)),
      darkHexMat
    );
    hexPlinth.position.y = 0.02;
    staticContainer.add(hexPlinth);

    const innerNeon = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.41, 0.014, 6, 24)),
      neonMat
    );
    innerNeon.rotation.x = Math.PI / 2;
    innerNeon.position.y = 0.046;
    staticContainer.add(innerNeon);

    const outerNeon = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.5, 0.018, 6, 6)),
      neonMat
    );
    outerNeon.rotation.x = Math.PI / 2;
    outerNeon.position.y = 0.032;
    staticContainer.add(outerNeon);

    const finGroup = new THREE.Group();
    finGroup.position.y = 0.13;
    const finGeo = new THREE.BoxGeometry(0.03, 0.14, 0.065);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const fin = new THREE.Mesh(finGeo, neonMat);
      fin.position.set(Math.sin(a) * 0.51, 0, Math.cos(a) * 0.51);
      fin.rotation.y = a;
      fin.rotation.z = 0.25;
      finGroup.add(fin);
    }
    mergeGroupMeshesByMaterial(finGroup);
    finGeo.dispose();
    finGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry && !obj.geometry.userData?.sharedStatic) {
        createdGeos.push(obj.geometry);
      }
    });
    group.add(finGroup);
    spinRing = finGroup;
  }

  mergeGroupMeshesByMaterial(staticContainer);
  staticContainer.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry && !obj.geometry.userData?.sharedStatic) {
      createdGeos.push(obj.geometry);
    }
  });

  const dispose = (): void => {
    group.removeFromParent();
    for (const geo of createdGeos) {
      if (!geo.userData?.sharedStatic) {
        geo.dispose();
      }
    }
    for (const mat of createdMats) {
      if (!mat.userData?.sharedStatic) {
        mat.dispose();
      }
    }
  };

  return { group, spinRing, dispose };
}

const SHARED_SHIELD_GOLD_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.35,
    metalness: 0.55,
  })
);
const SHARED_SHIELD_RUBY_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.45,
    metalness: 0.15,
  })
);
const SHARED_SHIELD_WHITE_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.5,
    metalness: 0.08,
  })
);

const SHARED_SHIELD_GEOS: {
  gold: THREE.BufferGeometry;
  ruby: THREE.BufferGeometry;
  white: THREE.BufferGeometry;
} = (() => {
  const proto = new THREE.Group();

  const upperGold = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.28, 0.08),
    SHARED_SHIELD_GOLD_MAT
  );
  upperGold.position.y = 0.12;
  proto.add(upperGold);

  const lowerGold = new THREE.Mesh(
    new THREE.ConeGeometry(0.295, 0.28, 4),
    SHARED_SHIELD_GOLD_MAT
  );
  lowerGold.rotation.z = Math.PI;
  lowerGold.rotation.y = Math.PI / 4;
  lowerGold.scale.set(1, 1, 0.28);
  lowerGold.position.y = -0.14;
  proto.add(lowerGold);

  const upperRed = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.21, 0.098),
    SHARED_SHIELD_RUBY_MAT
  );
  upperRed.position.y = 0.12;
  proto.add(upperRed);

  const lowerRed = new THREE.Mesh(
    new THREE.ConeGeometry(0.225, 0.21, 4),
    SHARED_SHIELD_RUBY_MAT
  );
  lowerRed.rotation.z = Math.PI;
  lowerRed.rotation.y = Math.PI / 4;
  lowerRed.scale.set(1, 1, 0.34);
  lowerRed.position.y = -0.11;
  proto.add(lowerRed);

  const vBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.2, 0.112),
    SHARED_SHIELD_WHITE_MAT
  );
  vBar.position.y = 0.07;
  proto.add(vBar);

  const hBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.07, 0.112),
    SHARED_SHIELD_WHITE_MAT
  );
  hBar.position.y = 0.09;
  proto.add(hBar);

  mergeGroupMeshesByMaterial(proto);

  let goldGeo: THREE.BufferGeometry | null = null;
  let rubyGeo: THREE.BufferGeometry | null = null;
  let whiteGeo: THREE.BufferGeometry | null = null;
  for (const ch of proto.children) {
    if (ch instanceof THREE.Mesh) {
      if (ch.material === SHARED_SHIELD_GOLD_MAT) goldGeo = markSharedGeo(ch.geometry);
      else if (ch.material === SHARED_SHIELD_RUBY_MAT) rubyGeo = markSharedGeo(ch.geometry);
      else if (ch.material === SHARED_SHIELD_WHITE_MAT) whiteGeo = markSharedGeo(ch.geometry);
    }
  }
  return {
    gold: goldGeo!,
    ruby: rubyGeo!,
    white: whiteGeo!,
  };
})();

/**
 * Floating 3D Gold/Red Protection Shield Icon bobbing above Level 4 Luxury Hotels.
 */
function createProtectionShieldModel(): THREE.Group {
  const shield = new THREE.Group();

  const goldBody = new THREE.Mesh(SHARED_SHIELD_GEOS.gold, SHARED_SHIELD_GOLD_MAT);
  goldBody.castShadow = true;
  shield.add(goldBody);

  const rubyFace = new THREE.Mesh(SHARED_SHIELD_GEOS.ruby, SHARED_SHIELD_RUBY_MAT);
  shield.add(rubyFace);

  const whiteCross = new THREE.Mesh(SHARED_SHIELD_GEOS.white, SHARED_SHIELD_WHITE_MAT);
  shield.add(whiteCross);

  return shield;
}

const SHARED_BUILDING_WHITE_TRIM_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.5,
    metalness: 0.08,
  })
);
const SHARED_BUILDING_GOLD_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.28,
    metalness: 0.62,
  })
);
const SHARED_STARTER_BASE_GEO = markSharedGeo(new THREE.BoxGeometry(0.46, 0.05, 0.38));
const SHARED_HOUSE_PLINTH_GEO = markSharedGeo(new THREE.BoxGeometry(0.36, 0.045, 0.36));
const SHARED_HOTEL_PLINTH_GEO = markSharedGeo(new THREE.BoxGeometry(1.08, 0.075, 0.56));
const SHARED_LEVEL_BADGE_GEO = markSharedGeo(new THREE.PlaneGeometry(0.46, 0.46));

type BuildingMatSlot =
  | 'whiteTrim'
  | 'gold'
  | 'facade'
  | 'roof'
  | 'accentGlow'
  | 'houseWindow'
  | 'hotelWindow'
  | 'hotelBeacon'
  | 'lanternSilk'
  | 'fountainWater';

interface CachedBuildingMeshSlice {
  slot: BuildingMatSlot;
  geometry: THREE.BufferGeometry;
  castShadow: boolean;
  receiveShadow: boolean;
}

interface CachedBuildingArchTemplate {
  starter: CachedBuildingMeshSlice[];
  houseSide: CachedBuildingMeshSlice[];
  houseCenter: CachedBuildingMeshSlice[];
  hotel: CachedBuildingMeshSlice[];
}

const BUILDING_SENTINEL_MATS: Record<BuildingMatSlot, THREE.Material> = {
  whiteTrim: markSharedMat(new THREE.MeshBasicMaterial()),
  gold: markSharedMat(new THREE.MeshBasicMaterial()),
  facade: markSharedMat(new THREE.MeshBasicMaterial()),
  roof: markSharedMat(new THREE.MeshBasicMaterial()),
  accentGlow: markSharedMat(new THREE.MeshBasicMaterial()),
  houseWindow: markSharedMat(new THREE.MeshBasicMaterial()),
  hotelWindow: markSharedMat(new THREE.MeshBasicMaterial()),
  hotelBeacon: markSharedMat(new THREE.MeshBasicMaterial()),
  lanternSilk: markSharedMat(new THREE.MeshBasicMaterial()),
  fountainWater: markSharedMat(new THREE.MeshBasicMaterial()),
};

const BUILDING_SENTINEL_TO_SLOT = new Map<THREE.Material, BuildingMatSlot>(
  (Object.entries(BUILDING_SENTINEL_MATS) as Array<[BuildingMatSlot, THREE.Material]>).map(
    ([slot, mat]) => [mat, slot]
  )
);

const SHARED_BUILDING_ARCH_CACHE = new Map<BuildingVisualStyle, CachedBuildingArchTemplate>();
const SHARED_BUILDING_PAD_GEOS = new Map<string, THREE.BoxGeometry>();

function getSharedBuildingPadGeo(tileWidth: number): THREE.BoxGeometry {
  const key = String(Math.round(tileWidth * 1000));
  let geo = SHARED_BUILDING_PAD_GEOS.get(key);
  if (!geo) {
    geo = markSharedGeo(new THREE.BoxGeometry(tileWidth - 0.18, 0.05, 0.74));
    SHARED_BUILDING_PAD_GEOS.set(key, geo);
  }
  return geo;
}

function finalizeMergedBuildingSlices(group: THREE.Group): CachedBuildingMeshSlice[] {
  mergeGroupMeshesByMaterial(group, undefined, { bakeSingleMeshes: true });
  const slices: CachedBuildingMeshSlice[] = [];
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material)) return;
    const slot = BUILDING_SENTINEL_TO_SLOT.get(obj.material);
    if (!slot) return;
    slices.push({
      slot,
      geometry: markSharedGeo(obj.geometry),
      castShadow: obj.castShadow,
      receiveShadow: obj.receiveShadow,
    });
  });
  return slices;
}

function getOrBuildBuildingArchTemplate(
  architectureStyle: BuildingVisualStyle
): CachedBuildingArchTemplate {
  const cached = SHARED_BUILDING_ARCH_CACHE.get(architectureStyle);
  if (cached) return cached;

  const whiteTrimMat = BUILDING_SENTINEL_MATS.whiteTrim;
  const goldMat = BUILDING_SENTINEL_MATS.gold;
  const facadeMat = BUILDING_SENTINEL_MATS.facade;
  const roofMat = BUILDING_SENTINEL_MATS.roof;
  const accentGlowMat = BUILDING_SENTINEL_MATS.accentGlow;
  const houseWindowMat = BUILDING_SENTINEL_MATS.houseWindow;
  const hotelWindowMat = BUILDING_SENTINEL_MATS.hotelWindow;
  const hotelBeaconMat = BUILDING_SENTINEL_MATS.hotelBeacon;
  const lanternSilkMat = BUILDING_SENTINEL_MATS.lanternSilk;
  const fountainWaterMat = BUILDING_SENTINEL_MATS.fountainWater;

  const starterProto = new THREE.Group();
  {
    const base = new THREE.Mesh(SHARED_STARTER_BASE_GEO, whiteTrimMat);
    base.position.y = 0.025;
    starterProto.add(base);

    if (architectureStyle === 'coastal') {
      const deckBody = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.3), facadeMat);
      deckBody.position.y = 0.15;
      deckBody.castShadow = true;
      starterProto.add(deckBody);

      const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.3, 0.18, 6), roofMat);
      canopy.position.y = 0.33;
      canopy.castShadow = true;
      starterProto.add(canopy);

      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.32), houseWindowMat);
      glass.position.y = 0.16;
      starterProto.add(glass);
    } else if (architectureStyle === 'heritage') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.21, 0.28), facadeMat);
      body.position.y = 0.155;
      body.castShadow = true;
      starterProto.add(body);

      const eaveSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.38), goldMat);
      eaveSkirt.position.y = 0.27;
      starterProto.add(eaveSkirt);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.2, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 0.38;
      roof.castShadow = true;
      starterProto.add(roof);

      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), lanternSilkMat);
      lantern.position.set(0, 0.21, 0.17);
      starterProto.add(lantern);
    } else if (architectureStyle === 'crystal_glass') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.26, 8), facadeMat);
      body.position.y = 0.18;
      body.castShadow = true;
      starterProto.add(body);

      const glassCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.2, 0.075, 8),
        houseWindowMat
      );
      glassCollar.position.y = 0.19;
      starterProto.add(glassCollar);

      const finCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.23, 0.14, 6), roofMat);
      finCrown.position.y = 0.37;
      finCrown.castShadow = true;
      starterProto.add(finCrown);

      const prismApex = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), accentGlowMat);
      prismApex.position.y = 0.49;
      starterProto.add(prismApex);
    } else if (architectureStyle === 'marble_gold') {
      const roundPlinth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.27, 0.05, 14),
        whiteTrimMat
      );
      roundPlinth.position.y = 0.05;
      starterProto.add(roundPlinth);

      for (let ci = 0; ci < 4; ci++) {
        const ca = (ci / 4) * Math.PI * 2 + Math.PI / 4;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.22, 8), whiteTrimMat);
        col.position.set(Math.sin(ca) * 0.16, 0.18, Math.cos(ca) * 0.16);
        col.castShadow = true;
        starterProto.add(col);
      }

      const innerSanctum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.12, 0.18, 10),
        facadeMat
      );
      innerSanctum.position.y = 0.16;
      starterProto.add(innerSanctum);

      const cornice = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.035, 14), goldMat);
      cornice.position.y = 0.3;
      starterProto.add(cornice);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        roofMat
      );
      dome.position.y = 0.31;
      dome.castShadow = true;
      starterProto.add(dome);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), accentGlowMat);
      orb.position.y = 0.5;
      starterProto.add(orb);
    } else if (architectureStyle === 'cyber_neon') {
      const hexPod = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.22, 6), facadeMat);
      hexPod.position.y = 0.16;
      hexPod.castShadow = true;
      starterProto.add(hexPod);

      for (const ry of [0.065, 0.26]) {
        const neonRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.23, 0.017, 6, 16),
          accentGlowMat
        );
        neonRing.rotation.x = Math.PI / 2;
        neonRing.position.y = ry;
        starterProto.add(neonRing);
      }

      const roofDish = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.21, 0.06, 6), roofMat);
      roofDish.position.y = 0.3;
      starterProto.add(roofDish);

      const holoNode = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), accentGlowMat);
      holoNode.position.y = 0.42;
      starterProto.add(holoNode);
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.25, 0.3), facadeMat);
      body.position.y = 0.175;
      body.castShadow = true;
      starterProto.add(body);

      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.34), roofMat);
      crown.position.y = 0.32;
      starterProto.add(crown);

      const win = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.32), houseWindowMat);
      win.position.y = 0.18;
      starterProto.add(win);
    }
  }

  const buildHouseVariant = (isCenter: boolean): CachedBuildingMeshSlice[] => {
    const hGroup = new THREE.Group();
    const plinth = new THREE.Mesh(SHARED_HOUSE_PLINTH_GEO, whiteTrimMat);
    plinth.position.y = 0.022;
    hGroup.add(plinth);

    if (architectureStyle === 'heritage') {
      const walls = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.3), facadeMat);
      walls.position.y = 0.175;
      walls.castShadow = true;
      walls.receiveShadow = true;
      hGroup.add(walls);

      const goldEave = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.038, 0.4), goldMat);
      goldEave.position.y = 0.315;
      hGroup.add(goldEave);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.31, 0.24, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 0.45;
      roof.castShadow = true;
      hGroup.add(roof);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), goldMat);
      finial.position.y = 0.58;
      hGroup.add(finial);

      const win = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.33), houseWindowMat);
      win.position.y = 0.18;
      hGroup.add(win);
    } else if (architectureStyle === 'coastal') {
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.33), whiteTrimMat);
      lower.position.y = 0.145;
      lower.castShadow = true;
      hGroup.add(lower);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.19, 0.26), facadeMat);
      upper.position.set(0, 0.33, -0.02);
      upper.castShadow = true;
      hGroup.add(upper);

      const terrace = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.12), roofMat);
      terrace.position.set(0, 0.25, 0.14);
      hGroup.add(terrace);

      const sunRoof = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.045, 0.31), roofMat);
      sunRoof.position.set(0, 0.445, -0.02);
      sunRoof.castShadow = true;
      hGroup.add(sunRoof);

      const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.35), houseWindowMat);
      win1.position.y = 0.15;
      const win2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.28), houseWindowMat);
      win2.position.set(0, 0.34, -0.02);
      hGroup.add(win1, win2);
    } else if (architectureStyle === 'crystal_glass') {
      const towerH = 0.4 + (isCenter ? 0.09 : 0);
      const hexTower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.135, 0.185, towerH, 6),
        facadeMat
      );
      hexTower.position.y = 0.045 + towerH / 2;
      hexTower.castShadow = true;
      hexTower.receiveShadow = true;
      hGroup.add(hexTower);

      for (const wy of [0.16, 0.3]) {
        const glassBand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.175, 0.182, 0.055, 6),
          houseWindowMat
        );
        glassBand.position.y = wy;
        hGroup.add(glassBand);
      }

      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, towerH * 0.72, 0.34), roofMat);
      fin.position.y = 0.08 + towerH * 0.45;
      fin.rotation.y = Math.PI / 6;
      hGroup.add(fin);

      const crownCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.15, 6), roofMat);
      crownCone.position.y = 0.045 + towerH + 0.075;
      crownCone.castShadow = true;
      hGroup.add(crownCone);

      const diamondTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), accentGlowMat);
      diamondTip.position.y = 0.045 + towerH + 0.18;
      hGroup.add(diamondTip);
    } else if (architectureStyle === 'marble_gold') {
      const sanctuary = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.25), facadeMat);
      sanctuary.position.set(0, 0.185, -0.02);
      sanctuary.castShadow = true;
      sanctuary.receiveShadow = true;
      hGroup.add(sanctuary);

      for (const cx of [-0.11, -0.036, 0.036, 0.11]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.023, 0.26, 8), whiteTrimMat);
        col.position.set(cx, 0.175, 0.135);
        col.castShadow = true;
        hGroup.add(col);
      }

      const architrave = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.038, 0.33), goldMat);
      architrave.position.y = 0.34;
      hGroup.add(architrave);

      const pediment = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.13, 4), roofMat);
      pediment.rotation.y = Math.PI / 4;
      pediment.position.y = 0.425;
      pediment.castShadow = true;
      hGroup.add(pediment);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), accentGlowMat);
      finial.position.y = 0.51;
      hGroup.add(finial);
    } else if (architectureStyle === 'cyber_neon') {
      const towerH = 0.38 + (isCenter ? 0.09 : 0);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.27, towerH, 0.28), facadeMat);
      body.position.y = 0.045 + towerH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      hGroup.add(body);

      for (const ny of [0.15, 0.29, 0.045 + towerH - 0.02]) {
        const neonBand = new THREE.Mesh(
          new THREE.BoxGeometry(0.3, 0.024, 0.31),
          accentGlowMat
        );
        neonBand.position.y = ny;
        hGroup.add(neonBand);
      }

      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.06, 0.32), roofMat);
      visor.position.y = 0.045 + towerH + 0.03;
      visor.rotation.x = -0.14;
      visor.castShadow = true;
      hGroup.add(visor);

      const antenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.02, 0.13, 6),
        accentGlowMat
      );
      antenna.position.set(0.08, 0.045 + towerH + 0.11, -0.06);
      hGroup.add(antenna);
    } else {
      const towerH = 0.36 + (isCenter ? 0.08 : 0);
      const walls = new THREE.Mesh(new THREE.BoxGeometry(0.3, towerH, 0.31), facadeMat);
      walls.position.y = 0.045 + towerH / 2;
      walls.castShadow = true;
      walls.receiveShadow = true;
      hGroup.add(walls);

      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.35), roofMat);
      roofCap.position.y = 0.045 + towerH + 0.022;
      roofCap.castShadow = true;
      hGroup.add(roofCap);

      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.1, 8), goldMat);
      spire.position.y = 0.045 + towerH + 0.09;
      hGroup.add(spire);

      for (const wy of [0.16, 0.3]) {
        const wBand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.33), houseWindowMat);
        wBand.position.y = wy;
        hGroup.add(wBand);
      }
    }
    return finalizeMergedBuildingSlices(hGroup);
  };

  const hotelProto = new THREE.Group();
  {
    const plinth = new THREE.Mesh(SHARED_HOTEL_PLINTH_GEO, whiteTrimMat);
    plinth.position.y = 0.037;
    plinth.castShadow = true;
    hotelProto.add(plinth);

    if (architectureStyle === 'heritage') {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.44), facadeMat);
      hall.position.y = 0.29;
      hall.castShadow = true;
      hall.receiveShadow = true;
      hotelProto.add(hall);

      for (const wx of [-0.42, 0.42]) {
        const pavilion = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.38), facadeMat);
        pavilion.position.set(wx, 0.24, 0);
        pavilion.castShadow = true;
        hotelProto.add(pavilion);

        const pRoof = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.18, 4), roofMat);
        pRoof.rotation.y = Math.PI / 4;
        pRoof.position.set(wx, 0.5, 0);
        hotelProto.add(pRoof);
      }

      const midEave = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.05, 0.54), goldMat);
      midEave.position.y = 0.53;
      hotelProto.add(midEave);

      const upperTier = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.34), facadeMat);
      upperTier.position.y = 0.67;
      upperTier.castShadow = true;
      hotelProto.add(upperTier);

      const topEave = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.045, 0.44), goldMat);
      topEave.position.y = 0.8;
      hotelProto.add(topEave);

      const imperialRoof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.26, 4), roofMat);
      imperialRoof.rotation.y = Math.PI / 4;
      imperialRoof.position.y = 0.95;
      imperialRoof.castShadow = true;
      hotelProto.add(imperialRoof);

      const pearlSpire = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), hotelBeaconMat);
      pearlSpire.position.y = 1.11;
      hotelProto.add(pearlSpire);

      for (const wy of [0.22, 0.38, 0.67]) {
        const wSpan = wy > 0.5 ? 0.32 : 0.52;
        const wb = new THREE.Mesh(
          new THREE.BoxGeometry(wSpan, 0.075, wy > 0.5 ? 0.36 : 0.46),
          hotelWindowMat
        );
        wb.position.y = wy;
        hotelProto.add(wb);
      }

      for (const lx of [-0.32, 0.32]) {
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), lanternSilkMat);
        lantern.position.set(lx, 0.46, 0.26);
        hotelProto.add(lantern);
      }
    } else if (architectureStyle === 'coastal') {
      for (const sx of [-0.26, 0.26]) {
        const sailTower = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.22, 0.72, 12),
          facadeMat
        );
        sailTower.scale.set(1.05, 1, 0.88);
        sailTower.position.set(sx, 0.43, 0);
        sailTower.castShadow = true;
        sailTower.receiveShadow = true;
        hotelProto.add(sailTower);

        for (const wy of [0.24, 0.42, 0.6]) {
          const glassRing = new THREE.Mesh(
            new THREE.CylinderGeometry(0.195, 0.205, 0.065, 12),
            hotelWindowMat
          );
          glassRing.scale.set(1.06, 1, 0.9);
          glassRing.position.set(sx, wy, 0);
          hotelProto.add(glassRing);
        }
      }

      const skyDeck = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.07, 0.38), whiteTrimMat);
      skyDeck.position.y = 0.82;
      skyDeck.castShadow = true;
      hotelProto.add(skyDeck);

      const infinityPool = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.03, 0.24),
        fountainWaterMat
      );
      infinityPool.position.y = 0.865;
      hotelProto.add(infinityPool);

      const crownBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), hotelBeaconMat);
      crownBeacon.position.y = 0.98;
      hotelProto.add(crownBeacon);
    } else if (architectureStyle === 'crystal_glass') {
      const centerSpire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.27, 0.92, 8),
        facadeMat
      );
      centerSpire.position.y = 0.535;
      centerSpire.castShadow = true;
      centerSpire.receiveShadow = true;
      hotelProto.add(centerSpire);

      for (const wy of [0.22, 0.42, 0.62, 0.8]) {
        const glassBand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.245, 0.255, 0.062, 8),
          hotelWindowMat
        );
        glassBand.position.y = wy;
        hotelProto.add(glassBand);
      }

      for (const sx of [-0.34, 0.34]) {
        const wing = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.62, 6), facadeMat);
        wing.position.set(sx, 0.385, 0.02);
        wing.castShadow = true;
        hotelProto.add(wing);

        const shard = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.22, 6), roofMat);
        shard.position.set(sx, 0.805, 0.02);
        shard.castShadow = true;
        hotelProto.add(shard);
      }

      const skyBridge = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.065, 0.22), whiteTrimMat);
      skyBridge.position.y = 0.56;
      hotelProto.add(skyBridge);

      const crownShard = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.26, 8), roofMat);
      crownShard.position.y = 1.125;
      crownShard.castShadow = true;
      hotelProto.add(crownShard);

      const diamondCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.105, 0), accentGlowMat);
      diamondCore.position.y = 1.32;
      hotelProto.add(diamondCore);
    } else if (architectureStyle === 'marble_gold') {
      const podium = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.5), whiteTrimMat);
      podium.position.y = 0.115;
      hotelProto.add(podium);

      const mainHall = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.4), facadeMat);
      mainHall.position.y = 0.375;
      mainHall.castShadow = true;
      mainHall.receiveShadow = true;
      hotelProto.add(mainHall);

      for (let ci = 0; ci < 6; ci++) {
        const cx = -0.24 + ci * 0.096;
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.024, 0.028, 0.38, 8),
          whiteTrimMat
        );
        col.position.set(cx, 0.345, 0.23);
        col.castShadow = true;
        hotelProto.add(col);
      }

      const frontArchitrave = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.055, 0.48), goldMat);
      frontArchitrave.position.y = 0.61;
      hotelProto.add(frontArchitrave);

      const porticoRoof = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.14, 4), roofMat);
      porticoRoof.rotation.y = Math.PI / 4;
      porticoRoof.position.set(0, 0.68, 0.12);
      hotelProto.add(porticoRoof);

      for (const px of [-0.39, 0.39]) {
        const wing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.32, 10), facadeMat);
        wing.position.set(px, 0.315, 0);
        wing.castShadow = true;
        hotelProto.add(wing);

        const wingRing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.15, 0.035, 10),
          goldMat
        );
        wingRing.position.set(px, 0.49, 0);
        hotelProto.add(wingRing);

        const miniDome = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
          roofMat
        );
        miniDome.position.set(px, 0.505, 0);
        hotelProto.add(miniDome);
      }

      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.25, 0.18, 14), whiteTrimMat);
      drum.position.y = 0.72;
      drum.castShadow = true;
      hotelProto.add(drum);

      const cupolaRing = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.25, 0.045, 14), goldMat);
      cupolaRing.position.y = 0.825;
      hotelProto.add(cupolaRing);

      const goldenCupola = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        roofMat
      );
      goldenCupola.position.y = 0.84;
      goldenCupola.castShadow = true;
      hotelProto.add(goldenCupola);

      const lanternSpire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.055, 0.18, 8),
        accentGlowMat
      );
      lanternSpire.position.y = 1.15;
      hotelProto.add(lanternSpire);
    } else if (architectureStyle === 'cyber_neon') {
      const cyberCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.33, 0.88, 6),
        facadeMat
      );
      cyberCore.position.y = 0.515;
      cyberCore.castShadow = true;
      cyberCore.receiveShadow = true;
      hotelProto.add(cyberCore);

      for (const [ry, rad] of [
        [0.24, 0.35],
        [0.52, 0.32],
        [0.8, 0.29],
      ] as Array<[number, number]>) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.022, 6, 18), accentGlowMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = ry;
        hotelProto.add(ring);
      }

      for (const px of [-0.39, 0.39]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.2), facadeMat);
        pylon.position.set(px, 0.385, 0);
        pylon.castShadow = true;
        hotelProto.add(pylon);

        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.14), accentGlowMat);
        blade.position.set(px, 0.78, 0);
        hotelProto.add(blade);
      }

      const roofCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.14, 6), roofMat);
      roofCap.position.y = 1.02;
      roofCap.castShadow = true;
      hotelProto.add(roofCap);

      const holoHalo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 8, 24), accentGlowMat);
      holoHalo.position.y = 1.16;
      holoHalo.rotation.set(Math.PI / 2 + 0.28, 0, 0.22);
      hotelProto.add(holoHalo);

      const coreCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), accentGlowMat);
      coreCrystal.position.y = 1.24;
      hotelProto.add(coreCrystal);
    } else {
      const centerCore = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.84, 0.38), facadeMat);
      centerCore.position.y = 0.49;
      centerCore.castShadow = true;
      centerCore.receiveShadow = true;
      hotelProto.add(centerCore);

      const bundleOffsets: Array<[number, number, number]> = [
        [-0.24, 0.56, 0],
        [0.24, 0.62, 0],
        [0, 0.68, -0.14],
        [-0.38, 0.38, 0.04],
        [0.38, 0.42, 0.04],
      ];
      for (const [bx, bh, bz] of bundleOffsets) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, bh, 0.28), facadeMat);
        col.position.set(bx, 0.075 + bh / 2, bz);
        col.castShadow = true;
        hotelProto.add(col);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.035, 0.29), roofMat);
        cap.position.set(bx, 0.075 + bh + 0.017, bz);
        hotelProto.add(cap);
      }

      for (const wy of [0.22, 0.38, 0.54, 0.7, 0.84]) {
        const wSpan = wy > 0.64 ? 0.3 : 0.64;
        const wb = new THREE.Mesh(new THREE.BoxGeometry(wSpan, 0.06, 0.4), hotelWindowMat);
        wb.position.y = wy;
        hotelProto.add(wb);
      }

      const crownTier = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 4), roofMat);
      crownTier.rotation.y = Math.PI / 4;
      crownTier.position.y = 1.02;
      crownTier.castShadow = true;
      hotelProto.add(crownTier);

      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.048, 0.26, 8),
        hotelBeaconMat
      );
      spire.position.y = 1.22;
      hotelProto.add(spire);
    }
  }

  const template: CachedBuildingArchTemplate = {
    starter: finalizeMergedBuildingSlices(starterProto),
    houseSide: buildHouseVariant(false),
    houseCenter: buildHouseVariant(true),
    hotel: finalizeMergedBuildingSlices(hotelProto),
  };
  SHARED_BUILDING_ARCH_CACHE.set(architectureStyle, template);
  return template;
}

/**
 * Full-Color Ownership 3D Building Suite placed on the inner half of each PROPERTY tile!
 * When a player buys a tile, tints the ENTIRE 3D building roof + facade + inner foundation pad
 * in the owner's vibrant signature color (#F5B800, #66C61C, #E91E63, #29B6F6).
 */
export function createOwnershipBuildingSuite(
  tileWidth: number,
  tileDepth: number,
  tileSurfaceY: number,
  palette: NightLightingPalette,
  _maxAnisotropy: number,
  architectureStyle: BuildingVisualStyle = 'metropolis'
): OwnershipBuildingSuiteRefs {
  const root = new THREE.Group();
  const innerZ = -tileDepth / 2 + 0.46;

  // Glossy tactile Clearcoat/PBR materials tinted dynamically to the owner's color!
  const padMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.55,
    metalness: 0.12,
  });
  const facadeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf5b800,
    roughness: 0.44,
    metalness: 0.12,
    clearcoat: 0.48,
    clearcoatRoughness: 0.22,
  });
  const roofMat = new THREE.MeshPhysicalMaterial({
    color: 0xd97706,
    roughness: 0.42,
    metalness: 0.18,
    clearcoat: 0.52,
    clearcoatRoughness: 0.2,
  });
  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.4,
  });
  const whiteTrimMat = SHARED_BUILDING_WHITE_TRIM_MAT;
  const goldMat = SHARED_BUILDING_GOLD_MAT;

  const slotMaterialMap: Record<BuildingMatSlot, THREE.Material> = {
    whiteTrim: whiteTrimMat,
    gold: goldMat,
    facade: facadeMat,
    roof: roofMat,
    accentGlow: accentGlowMat,
    houseWindow: palette.houseWindowMat,
    hotelWindow: palette.hotelWindowMat,
    hotelBeacon: palette.hotelBeaconMat,
    lanternSilk: palette.lanternSilkMat,
    fountainWater: palette.fountainWaterMat,
  };

  const instantiateSlices = (
    targetGroup: THREE.Group,
    slices: readonly CachedBuildingMeshSlice[]
  ) => {
    for (const slice of slices) {
      const mesh = new THREE.Mesh(slice.geometry, slotMaterialMap[slice.slot]);
      mesh.castShadow = slice.castShadow;
      mesh.receiveShadow = slice.receiveShadow;
      targetGroup.add(mesh);
    }
  };

  const archTemplate = getOrBuildBuildingArchTemplate(architectureStyle);

  const padMesh = new THREE.Mesh(getSharedBuildingPadGeo(tileWidth), padMat);
  padMesh.position.set(0, tileSurfaceY + 0.025, innerZ);
  padMesh.receiveShadow = true;
  padMesh.castShadow = true;
  padMesh.visible = false;
  root.add(padMesh);

  const buildBaseY = tileSurfaceY + 0.05;

  // Level 0 Starter Pavilion tailored to theme / regional style (shared cached merged geometries)
  const starterPavilion = new THREE.Group();
  starterPavilion.position.set(0, buildBaseY, innerZ);
  starterPavilion.visible = false;
  instantiateSlices(starterPavilion, archTemplate.starter);
  root.add(starterPavilion);

  // Level 1..3 Stylized Miniature Houses / Villas / Commercial Towers
  const houses: THREE.Group[] = [];
  const houseXs = [-(tileWidth * 0.28), 0, tileWidth * 0.28];
  for (let i = 0; i < 3; i++) {
    const hGroup = new THREE.Group();
    hGroup.position.set(houseXs[i], buildBaseY, innerZ);
    hGroup.visible = false;
    instantiateSlices(
      hGroup,
      i === 1 ? archTemplate.houseCenter : archTemplate.houseSide
    );
    root.add(hGroup);
    houses.push(hGroup);
  }

  // Level 4 Full-Color Grand Luxury Hotel!
  const hotel = new THREE.Group();
  hotel.position.set(0, buildBaseY, innerZ);
  hotel.visible = false;
  instantiateSlices(hotel, archTemplate.hotel);
  root.add(hotel);

  // Floating 3D Gold/Red Shield Icon above Protected Level 4 Properties
  const shieldGroup = createProtectionShieldModel();
  shieldGroup.position.set(0, buildBaseY + 1.48, innerZ);
  shieldGroup.visible = false;
  root.add(shieldGroup);

  // Clean Square Level Badge ("1", "2", "3", "★") floating above upgraded / hovered owned tiles (lazily allocated when level >= 1)
  const levelBadgeMat = new THREE.MeshBasicMaterial({
    map: null,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const levelBadgeMesh = new THREE.Mesh(SHARED_LEVEL_BADGE_GEO, levelBadgeMat);
  levelBadgeMesh.position.set(tileWidth * 0.29, buildBaseY + 0.82, innerZ + 0.16);
  levelBadgeMesh.visible = false;
  root.add(levelBadgeMesh);

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.castShadow) obj.userData.canCastShadow = true;
      if (obj.receiveShadow) obj.userData.canReceiveShadow = true;
    }
  });

  const _tmpBase = new THREE.Color();
  const _tmpFacade = new THREE.Color();
  const _tmpRoof = new THREE.Color();
  const _tmpTint = new THREE.Color();
  let clearcoatEnabled = true;
  let currentTheme: BuildingThemeId = 'regional_default';

  const setOwnerTint = (
    ownerHex: string,
    buildingTheme: BuildingThemeId = 'regional_default'
  ) => {
    currentTheme = buildingTheme;
    const meta = getBuildingThemeMeta(buildingTheme);

    _tmpBase.set(ownerHex);

    padMat.color.copy(_tmpBase);
    if (meta.padEmissiveOwnerIntensity > 0) {
      padMat.emissive.copy(_tmpBase);
      padMat.emissiveIntensity = meta.padEmissiveOwnerIntensity;
    } else {
      padMat.emissiveIntensity = 0;
    }

    _tmpFacade.copy(_tmpBase).lerp(_tmpTint.setHex(meta.facadeTintHex), meta.facadeTintMix);
    facadeMat.color.copy(_tmpFacade);
    facadeMat.roughness = meta.facadeRoughness;
    facadeMat.metalness = meta.facadeMetalness;
    const nextFacadeCoat = clearcoatEnabled ? meta.facadeClearcoat : 0;
    if ((facadeMat.clearcoat > 0) !== (nextFacadeCoat > 0)) {
      facadeMat.needsUpdate = true;
    }
    facadeMat.clearcoat = nextFacadeCoat;
    if (meta.facadeEmissiveOwnerIntensity > 0) {
      facadeMat.emissive.copy(_tmpBase);
      facadeMat.emissiveIntensity = meta.facadeEmissiveOwnerIntensity;
    } else {
      facadeMat.emissiveIntensity = 0;
    }

    _tmpRoof.copy(_tmpBase).lerp(_tmpTint.setHex(meta.roofTintHex), meta.roofTintMix);
    roofMat.color.copy(_tmpRoof);
    roofMat.roughness = meta.roofRoughness;
    roofMat.metalness = meta.roofMetalness;
    const nextRoofCoat = clearcoatEnabled ? meta.roofClearcoat : 0;
    if ((roofMat.clearcoat > 0) !== (nextRoofCoat > 0)) {
      roofMat.needsUpdate = true;
    }
    roofMat.clearcoat = nextRoofCoat;
    if (meta.roofEmissiveOwnerIntensity > 0) {
      roofMat.emissive.copy(_tmpBase);
      roofMat.emissiveIntensity = meta.roofEmissiveOwnerIntensity;
    } else {
      roofMat.emissiveIntensity = 0;
    }

    if (buildingTheme === 'cyber_neon') {
      _tmpTint.copy(_tmpBase).lerp(new THREE.Color(0x22d3ee), 0.34);
      accentGlowMat.color.copy(_tmpTint);
      accentGlowMat.emissive.copy(_tmpTint);
      accentGlowMat.emissiveIntensity = 1.05;
      accentGlowMat.roughness = 0.16;
      accentGlowMat.metalness = 0.35;
    } else if (buildingTheme === 'metropolis_glass') {
      accentGlowMat.color.setHex(0xbae6fd);
      accentGlowMat.emissive.setHex(0x38bdf8);
      accentGlowMat.emissiveIntensity = 0.55;
      accentGlowMat.roughness = 0.12;
      accentGlowMat.metalness = 0.35;
    } else if (buildingTheme === 'marble_gold') {
      accentGlowMat.color.setHex(0xfde047);
      accentGlowMat.emissive.setHex(0xb45309);
      accentGlowMat.emissiveIntensity = 0.22;
      accentGlowMat.roughness = 0.16;
      accentGlowMat.metalness = 0.85;
    } else {
      accentGlowMat.color.copy(_tmpBase);
      accentGlowMat.emissive.copy(_tmpBase);
      accentGlowMat.emissiveIntensity = 0.25;
      accentGlowMat.roughness = 0.25;
      accentGlowMat.metalness = 0.4;
    }
  };

  const setQualityOptions = (opts: {
    shadowsEnabled: boolean;
    clearcoatEnabled: boolean;
  }) => {
    clearcoatEnabled = opts.clearcoatEnabled;
    const meta = getBuildingThemeMeta(currentTheme);
    const nextFacadeClearcoat = opts.clearcoatEnabled ? meta.facadeClearcoat : 0;
    const nextRoofClearcoat = opts.clearcoatEnabled ? meta.roofClearcoat : 0;
    if ((facadeMat.clearcoat > 0) !== (nextFacadeClearcoat > 0)) {
      facadeMat.needsUpdate = true;
    }
    if ((roofMat.clearcoat > 0) !== (nextRoofClearcoat > 0)) {
      roofMat.needsUpdate = true;
    }
    facadeMat.clearcoat = nextFacadeClearcoat;
    roofMat.clearcoat = nextRoofClearcoat;

    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj !== levelBadgeMesh) {
        if (obj.userData.canCastShadow) {
          obj.castShadow = opts.shadowsEnabled;
        }
        if (obj.userData.canReceiveShadow) {
          obj.receiveShadow = opts.shadowsEnabled;
        }
      }
    });
  };

  const dispose = (): void => {
    root.removeFromParent();
    root.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh &&
        obj.geometry &&
        !obj.geometry.userData?.sharedStatic
      ) {
        obj.geometry.dispose();
      }
    });
    levelBadgeMat.map?.dispose();
    levelBadgeMat.map = null;
    padMat.dispose();
    facadeMat.dispose();
    roofMat.dispose();
    accentGlowMat.dispose();
    levelBadgeMat.dispose();
  };

  return {
    root,
    architectureStyle,
    buildBaseY,
    innerZ,
    padMesh,
    padMat,
    facadeMat,
    roofMat,
    starterPavilion,
    houses,
    hotel,
    shieldGroup,
    levelBadgeMesh,
    levelBadgeMat,
    setOwnerTint,
    setQualityOptions,
    dispose,
  };
}

export const CORNER_HERO_GLB_URLS: Readonly<Record<number, string>> = {
  0: '/assets/models/corner_start_crest.glb',
  8: '/assets/models/corner_island_mascot.glb',
  16: '/assets/models/corner_stadium_trophy.glb',
  24: '/assets/models/corner_world_jet.glb',
};

const SHARED_CORNER_WHITE_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65, metalness: 0.08 })
);
const SHARED_CORNER_GOLD_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38, metalness: 0.45 })
);
const SHARED_CORNER_RED_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.65, metalness: 0.1 })
);
const SHARED_CORNER_GREEN_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.68, metalness: 0.08 })
);
const SHARED_CORNER_CYAN_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({ color: 0x29b6f6, roughness: 0.45, metalness: 0.15 })
);
const SHARED_CORNER_SLATE_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.68, metalness: 0.12 })
);
const SHARED_CORNER_WATER_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.35, metalness: 0.1 })
);
const SHARED_CORNER_SAND_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.78, metalness: 0.04 })
);
const SHARED_CORNER_TRUNK_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8, metalness: 0.05 })
);
const SHARED_CORNER_FROND_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({ color: 0x66c61c, roughness: 0.66, metalness: 0.06 })
);
const SHARED_CORNER_MASCOT_ORANGE_MAT = markSharedMat(
  new THREE.MeshStandardMaterial({ color: 0xff5722, roughness: 0.62, metalness: 0.08 })
);

/**
 * Builds the 4 Distinct 3D Corner Dioramas of Business Tour:
 * - Corner 0 (Bottom): BẮT ĐẦU (START) — 3D celebratory arch/banner with golden star crest.
 * - Corner 8 (Left): ĐẢO HOANG (LOST ISLAND) — 3D tropical island with water rim, palm trees & animated mascot.
 * - Corner 16 (Top): CÚP QUỐC GIA (NATIONAL CHAMPIONSHIPS) — 3D miniature stadium dome & rotating trophy.
 * - Corner 24 (Right): DU LỊCH XUYÊN VIỆT (WORLD TOUR) — 3D terminal control tower & poised 3D airplane.
 */
export function createCornerDiorama(
  tileIndex: number,
  tileSurfaceY: number,
  palette?: NightLightingPalette
): {
  group: THREE.Group;
  anim: CornerDioramaAnimRefs;
} {
  const group = new THREE.Group();
  group.position.y = tileSurfaceY;

  const whiteMat = SHARED_CORNER_WHITE_MAT;
  const goldMat = SHARED_CORNER_GOLD_MAT;
  const redMat = SHARED_CORNER_RED_MAT;
  const greenMat = SHARED_CORNER_GREEN_MAT;
  const cyanMat = SHARED_CORNER_CYAN_MAT;
  const slateMat = SHARED_CORNER_SLATE_MAT;

  let bobTarget: THREE.Object3D | null = null;
  let spinTarget: THREE.Object3D | null = null;
  let baseBobY = 0;

  if (tileIndex === 0) {
    // CORNER 0: BẮT ĐẦU (START) — 3D Celebratory Arch & Festive Banner
    const archGroup = new THREE.Group();
    archGroup.rotation.y = Math.PI / 4;

    for (const px of [-0.98, 0.98]) {
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.32), goldMat);
      ped.position.set(px, 0.07, 0);
      ped.castShadow = true;
      archGroup.add(ped);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.125, 1.18, 14),
        whiteMat
      );
      pillar.position.set(px, 0.68, 0);
      pillar.castShadow = true;
      archGroup.add(pillar);

      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.128, 0.128, 0.14, 14),
        redMat
      );
      stripe.position.set(px, 0.95, 0);
      archGroup.add(stripe);
    }

    // Overhead celebratory ribbon beam
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.28, 0.26), redMat);
    topBeam.position.set(0, 1.34, 0);
    topBeam.castShadow = true;
    archGroup.add(topBeam);

    const innerBanner = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.18, 0.3), greenMat);
    innerBanner.position.set(0, 1.34, 0);
    archGroup.add(innerBanner);

    // Festive pennant flags under beam
    for (const fx of [-0.56, -0.28, 0, 0.28, 0.56]) {
      const flag = new THREE.Mesh(
        new THREE.ConeGeometry(0.085, 0.18, 4),
        Math.abs(fx) === 0.28 ? goldMat : whiteMat
      );
      flag.rotation.z = Math.PI;
      flag.position.set(fx, 1.12, 0);
      archGroup.add(flag);
    }

    // Spinning golden star emblem atop the START arch (wrapped in Group for clean Blender GLB upgrade)
    const starGroup = new THREE.Group();
    starGroup.position.set(0, 1.66, 0);
    const starCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldMat);
    starCrest.castShadow = true;
    starGroup.add(starCrest);
    archGroup.add(starGroup);
    spinTarget = starGroup;

    group.add(archGroup);
  } else if (tileIndex === 8) {
    // CORNER 8: ĐẢO HOANG / LOST ISLAND — Tropical Lagoon Rim, Sandy Mound, Twin Palm Trees & Animated Mascot
    const islandGroup = new THREE.Group();
    islandGroup.scale.setScalar(0.84);
    islandGroup.position.set(-0.26, 0, 0.22);

    const waterRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.13, 12, 28),
      SHARED_CORNER_WATER_MAT
    );
    waterRim.rotation.x = Math.PI / 2;
    waterRim.scale.set(1, 1, 0.42);
    waterRim.position.y = 0.04;
    islandGroup.add(waterRim);

    const sandMound = new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      SHARED_CORNER_SAND_MAT
    );
    sandMound.scale.set(1, 0.36, 1);
    sandMound.position.y = 0.01;
    sandMound.receiveShadow = true;
    islandGroup.add(sandMound);

    const trunkMat = SHARED_CORNER_TRUNK_MAT;
    const frondMat = SHARED_CORNER_FROND_MAT;

    const buildPalmTree = (leanX: number, leanZ: number, heightScale: number) => {
      const palm = new THREE.Group();
      for (let s = 0; s < 5; s++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.068 - s * 0.007, 0.08 - s * 0.007, 0.22, 8),
          trunkMat
        );
        seg.position.set(
          leanX * (s * s) * 0.035,
          0.1 + s * 0.19,
          leanZ * (s * s) * 0.035
        );
        seg.rotation.z = -leanX * s * 0.08;
        seg.rotation.x = leanZ * s * 0.08;
        seg.castShadow = true;
        palm.add(seg);
      }

      const crownTopX = leanX * 16 * 0.035;
      const crownTopY = 0.1 + 4.4 * 0.19;
      const crownTopZ = leanZ * 16 * 0.035;

      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2;
        const frondPivot = new THREE.Group();
        frondPivot.position.set(crownTopX, crownTopY, crownTopZ);
        frondPivot.rotation.y = a;

        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.58, 4), frondMat);
        leaf.rotation.x = Math.PI * 0.42;
        leaf.scale.set(1.1, 1, 0.25);
        leaf.position.set(0, -0.04, 0.26);
        leaf.castShadow = true;
        frondPivot.add(leaf);
        palm.add(frondPivot);
      }
      palm.scale.setScalar(heightScale);
      return palm;
    };

    const palm1 = buildPalmTree(-0.55, -0.35, 1.05);
    palm1.position.set(-0.28, 0.14, -0.22);
    islandGroup.add(palm1);

    const palm2 = buildPalmTree(0.6, -0.25, 0.82);
    palm2.position.set(0.32, 0.12, -0.28);
    islandGroup.add(palm2);

    // Animated Tropical Island Mascot (vibrant toucan/castaway buddy bobbing happily on the beach!)
    const mascot = new THREE.Group();
    baseBobY = 0.26;
    mascot.position.set(0.05, baseBobY, 0.22);
    mascot.rotation.y = Math.PI / 4;

    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 14, 12),
      SHARED_CORNER_MASCOT_ORANGE_MAT
    );
    body.scale.set(0.95, 1.15, 0.95);
    body.castShadow = true;
    mascot.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), whiteMat);
    belly.position.set(0, -0.02, 0.08);
    mascot.add(belly);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 8), goldMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.08, 0.22);
    mascot.add(beak);

    const floatRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 10, 18), redMat);
    floatRing.rotation.x = Math.PI / 2;
    floatRing.position.y = -0.08;
    mascot.add(floatRing);

    islandGroup.add(mascot);
    group.add(islandGroup);
    bobTarget = mascot;
  } else if (tileIndex === 16) {
    // CORNER 16: CÚP QUỐC GIA / NATIONAL CHAMPIONSHIPS — 3D Miniature Stadium Dome + Rotating Golden Cup
    const stadium = new THREE.Group();
    stadium.scale.setScalar(0.82);
    stadium.position.set(-0.2, 0, -0.2);

    const outerBowl = new THREE.Mesh(
      new THREE.CylinderGeometry(1.04, 0.86, 0.42, 24, 1, true),
      whiteMat
    );
    outerBowl.position.y = 0.22;
    outerBowl.castShadow = true;
    stadium.add(outerBowl);

    const blueBand = new THREE.Mesh(
      new THREE.CylinderGeometry(1.055, 0.98, 0.12, 24, 1, true),
      cyanMat
    );
    blueBand.position.y = 0.28;
    stadium.add(blueBand);

    // Sculpted Stadium Canopy Roof Ring
    const canopyRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.14, 12, 28),
      whiteMat
    );
    canopyRing.rotation.x = Math.PI / 2;
    canopyRing.scale.set(1, 1, 0.48);
    canopyRing.position.y = 0.44;
    canopyRing.castShadow = true;
    stadium.add(canopyRing);

    // Dome Arch Rib Spanning Over the Pitch
    const domeArch = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.06, 10, 24, Math.PI),
      goldMat
    );
    domeArch.rotation.y = Math.PI / 4;
    domeArch.position.y = 0.44;
    domeArch.castShadow = true;
    stadium.add(domeArch);

    // 4 Corner Floodlight Pylons
    for (const [lx, lz] of [
      [-0.72, -0.72],
      [0.72, -0.72],
      [-0.72, 0.72],
      [0.72, 0.72],
    ]) {
      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.038, 0.72, 8),
        slateMat
      );
      mast.position.set(lx, 0.42, lz);
      stadium.add(mast);

      const lampPanel = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.11, 0.065),
        palette?.streetLampBulbMat ?? whiteMat
      );
      lampPanel.position.set(lx, 0.8, lz);
      lampPanel.lookAt(0, 0.2, 0);
      stadium.add(lampPanel);
    }

    // Gleaming Rotating Golden Championship Trophy in Center Pitch
    const trophy = new THREE.Group();
    trophy.position.y = 0.06;

    const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.1, 14), slateMat);
    tBase.position.y = 0.05;
    trophy.add(tBase);

    const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.22, 12), goldMat);
    tStem.position.y = 0.2;
    trophy.add(tStem);

    const tGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), goldMat);
    tGlobe.position.y = 0.42;
    tGlobe.castShadow = true;
    trophy.add(tGlobe);

    stadium.add(trophy);
    spinTarget = trophy;
    group.add(stadium);
  } else if (tileIndex === 24) {
    // CORNER 24: DU LỊCH XUYÊN VIỆT (WORLD TOUR) — 3D Airport Terminal + Control Tower + Poised 3D Jetliner
    const airport = new THREE.Group();

    // Modern Curved Airport Terminal Building on Rear Edge
    const terminalBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.34, 0.46),
      whiteMat
    );
    terminalBody.position.set(-0.28, 0.17, -0.56);
    terminalBody.castShadow = true;
    airport.add(terminalBody);

    const terminalGlass = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 0.16, 0.48),
      cyanMat
    );
    terminalGlass.position.set(-0.28, 0.2, -0.56);
    airport.add(terminalGlass);

    const terminalRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 1.18, 14, 1, false, 0, Math.PI),
      cyanMat
    );
    terminalRoof.rotation.z = Math.PI / 2;
    terminalRoof.scale.set(0.55, 1, 1);
    terminalRoof.position.set(-0.28, 0.34, -0.56);
    airport.add(terminalRoof);

    // Control Tower with Spinning Radar
    const towerShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, 0.88, 12),
      whiteMat
    );
    towerShaft.position.set(0.52, 0.44, -0.58);
    towerShaft.castShadow = true;
    airport.add(towerShaft);

    const towerCab = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.16, 0.18, 12),
      cyanMat
    );
    towerCab.position.set(0.52, 0.92, -0.58);
    airport.add(towerCab);

    const towerCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.05, 12),
      whiteMat
    );
    towerCap.position.set(0.52, 1.03, -0.58);
    airport.add(towerCap);

    const radarGroup = new THREE.Group();
    radarGroup.position.set(0.52, 1.12, -0.58);
    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.06), goldMat);
    radarGroup.add(radarBar);
    airport.add(radarGroup);
    spinTarget = radarGroup;

    // Stylized 3D Passenger Jetliner Poised on Takeoff Climb!
    const jet = new THREE.Group();
    baseBobY = 0.54;
    jet.position.set(0.0, baseBobY, -0.06);
    jet.rotation.y = Math.PI / 4;
    jet.rotation.x = -0.22; // Climbing pitch!

    const fuselage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.12, 1.12, 14),
      whiteMat
    );
    fuselage.rotation.x = Math.PI / 2;
    fuselage.castShadow = true;
    jet.add(fuselage);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), whiteMat);
    nose.scale.set(1, 0.95, 1.45);
    nose.position.set(0, 0, 0.56);
    jet.add(nose);

    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.18), cyanMat);
    cockpit.position.set(0, 0.08, 0.52);
    jet.add(cockpit);

    const mainWings = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.045, 0.28), cyanMat);
    mainWings.position.set(0, -0.02, 0.06);
    mainWings.castShadow = true;
    jet.add(mainWings);

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.24), redMat);
    tailFin.position.set(0, 0.2, -0.44);
    jet.add(tailFin);

    const tailPlane = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.16), cyanMat);
    tailPlane.position.set(0, 0.06, -0.46);
    jet.add(tailPlane);

    airport.add(jet);
    bobTarget = jet;
    group.add(airport);
  }

  if (spinTarget instanceof THREE.Group) {
    mergeGroupMeshesByMaterial(spinTarget);
  }
  if (bobTarget instanceof THREE.Group) {
    mergeGroupMeshesByMaterial(bobTarget);
  }
  const excludedAnimTargets = new Set<THREE.Object3D>();
  if (spinTarget) excludedAnimTargets.add(spinTarget);
  if (bobTarget) excludedAnimTargets.add(bobTarget);
  mergeGroupMeshesByMaterial(group, excludedAnimTargets);

  return {
    group,
    anim: {
      tileIndex,
      bobTarget,
      spinTarget,
      baseBobY,
    },
  };
}

/**
 * Asynchronously upgrades a Corner Diorama's procedural hero centerpiece
 * (`0: Start Crest`, `8: Island Mascot`, `16: Stadium Trophy`, `24: World Jet`)
 * with its sculpted Blender `.glb` asset while keeping the procedural mesh as instant fallback.
 */
export async function upgradeCornerDioramaHeroFromGltf(
  anim: CornerDioramaAnimRefs,
  gltfPool: GltfAssetPool,
  options?: { isDisposed?: () => boolean; onSwapped?: () => void }
): Promise<boolean> {
  const url = CORNER_HERO_GLB_URLS[anim.tileIndex];
  if (!url) return false;
  const target =
    anim.tileIndex === 0 || anim.tileIndex === 16 ? anim.spinTarget : anim.bobTarget;
  if (!target) return false;

  const cloned = await gltfPool.acquireClone(url, STATIC_LANDMARK_CONTRACT_LIMITS);
  if (!cloned || options?.isDisposed?.()) return false;

  for (let i = target.children.length - 1; i >= 0; i--) {
    const child = target.children[i];
    child.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.geometry && !mesh.geometry.userData?.sharedStatic) {
        mesh.geometry.dispose();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m && !m.userData?.sharedStatic) m.dispose();
      }
    });
    target.remove(child);
  }

  target.add(cloned.scene);
  options?.onSwapped?.();
  return true;
}

/**
 * Builds the sleek low-profile inlaid 'CƠ HỘI' ('?') Card Deck Tray resting directly ON TOP OF THE BOARD
 * in the left wing of the sunken courtyard (symmetric with the Central Bank Reserve Vault on the right wing).
 */
function createInlaidCourtyardChanceDeck(maxAnisotropy: number): THREE.Group {
  const root = new THREE.Group();

  const trayBaseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.48,
    metalness: 0.32,
  });
  const goldRimMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.28,
    metalness: 0.6,
  });
  const feltMat = new THREE.MeshStandardMaterial({
    color: 0x7c2d12,
    roughness: 0.78,
    metalness: 0.06,
  });
  const accentBarMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.32,
    roughness: 0.32,
    metalness: 0.38,
  });

  root.add(createContactShadow(1.02, 0.24));

  // Low-profile slate & brushed-gold deck tray matching the Central Bank Vault aesthetic
  const trayW = 1.62;
  const trayD = 0.94;
  const trayFrame = new THREE.Group();

  const baseBox = new THREE.Mesh(new THREE.BoxGeometry(trayW, 0.072, trayD), trayBaseMat);
  baseBox.position.y = 0.036;
  baseBox.castShadow = true;
  baseBox.receiveShadow = true;
  trayFrame.add(baseBox);

  const feltBed = new THREE.Mesh(
    new THREE.BoxGeometry(trayW - 0.14, 0.018, trayD - 0.14),
    feltMat
  );
  feltBed.position.y = 0.076;
  feltBed.receiveShadow = true;
  trayFrame.add(feltBed);

  const rimThick = 0.064;
  const rimH = 0.104;
  const wallSpecs: Array<[number, number, number, number]> = [
    [0, -trayD / 2 + rimThick / 2, trayW, rimThick],
    [0, trayD / 2 - rimThick / 2, trayW, rimThick],
    [-trayW / 2 + rimThick / 2, 0, rimThick, trayD - rimThick * 2],
    [trayW / 2 - rimThick / 2, 0, rimThick, trayD - rimThick * 2],
  ];
  for (const [wx, wz, ww, wd] of wallSpecs) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(ww, rimH, wd), goldRimMat);
    rim.position.set(wx, rimH / 2 + 0.016, wz);
    rim.castShadow = true;
    rim.receiveShadow = true;
    trayFrame.add(rim);
  }

  const accentBar = new THREE.Mesh(
    new THREE.BoxGeometry(trayW * 0.66, 0.044, 0.042),
    accentBarMat
  );
  accentBar.position.set(0, 0.068, trayD / 2 + 0.015);
  trayFrame.add(accentBar);

  mergeGroupMeshesByMaterial(trayFrame);
  root.add(trayFrame);

  // Neat 3-card 'CƠ HỘI' ('?') deck stack nestled inside the recessed tray
  const cardSideMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.06,
  });
  const topTex = createCardDeckTopTexture('CHANCE', maxAnisotropy);
  const topMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: topTex,
    roughness: 0.54,
    metalness: 0.08,
  });

  const cardGeo = createTopCappedBoxGeometry(1.28, 0.055, 0.72);
  const mats = [cardSideMat, topMat];
  for (let i = 0; i < 3; i++) {
    const slice = new THREE.Mesh(cardGeo, mats);
    slice.position.set(
      (i - 1) * 0.018,
      0.112 + i * 0.058,
      (1 - i) * 0.014
    );
    slice.rotation.y = (i - 1) * 0.032;
    slice.castShadow = true;
    slice.receiveShadow = true;
    root.add(slice);
  }

  return root;
}

export interface CourtyardAnimatedRefs {
  clockBellLeft: THREE.Mesh;
  clockBellRight: THREE.Mesh;
  updateTaxDisplay: (mainText: string, subtitle?: string) => void;
  setCenterTextVisible: (visible: boolean) => void;
  updateCountdown: (
    secondsLeft: number,
    turnNumber: number,
    activeColorHex: string
  ) => void;
  refreshTextTextures: () => void;
  disposeDynamicTextures: () => void;
}

/**
 * Builds the Business Tour Sunken Center Grass Courtyard (#8CD756 to #A3E66A) inside [-5.68, +5.68]:
 * - Sunken down to y = 0.16 (0.28 units below the #F4F5F7 tile top surfaces at y = 0.44!).
 * - Sleek dark-gray 3D digital timer + active turn counter at the top inner corner (-3.72, 0.16, -3.72).
 * - Large, bold white flat-shaded 3D Tax/Pot text directly in the center of the grass.
 */
export function createCourtyardDiorama(
  palette: NightLightingPalette,
  maxAnisotropy = 4
): {
  group: THREE.Group;
  animated: CourtyardAnimatedRefs;
} {
  const group = new THREE.Group();
  const GRASS_Y = 0.16;

  // 1. Sunken Bright Lime-Green Checker/Lawn Courtyard Surface at y = 0.16
  const lawnGeo = new THREE.BoxGeometry(11.38, 0.32, 11.38);
  const lawn = new THREE.Mesh(lawnGeo, palette.lawnMat);
  lawn.position.y = GRASS_Y - 0.16;
  lawn.receiveShadow = true;
  group.add(lawn);

  // 2. Crisp #E2E8F0 Sunken Retaining Step Walls around [-5.68, +5.68] + Golden Coping & 4 Inner Corner Bollard Lights
  const innerStepGroup = new THREE.Group();
  const innerStepMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.66,
    metalness: 0.1,
  });
  const copingTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.34,
    metalness: 0.52,
  });
  const bollardSlateMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.5,
  });

  const stepWallThickness = 0.14;
  const stepWallSpan = 11.36;
  const stepEdge = 5.61;
  for (const [cx, cz, w, d] of [
    [0, -stepEdge, stepWallSpan, stepWallThickness],
    [0, stepEdge, stepWallSpan, stepWallThickness],
    [-stepEdge, 0, stepWallThickness, stepWallSpan - stepWallThickness * 2],
    [stepEdge, 0, stepWallThickness, stepWallSpan - stepWallThickness * 2],
  ] as const) {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.26, d),
      innerStepMat
    );
    wall.position.set(cx, GRASS_Y + 0.13, cz);
    wall.receiveShadow = true;
    wall.castShadow = true;
    innerStepGroup.add(wall);

    const goldLip = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.026, d + 0.016),
      copingTrimMat
    );
    goldLip.position.set(cx, GRASS_Y + 0.265, cz);
    innerStepGroup.add(goldLip);
  }

  // 4 Flush Recessed Inner-Corner Sconce Lights built into the sunken courtyard wall corners
  // (Stays strictly below TILE_SURFACE_Y = 0.44 so zero geometry ever peeks behind the BẮT ĐẦU arch!)
  const bollardHaloGeo = new THREE.PlaneGeometry(1.05, 1.05);
  bollardHaloGeo.rotateX(-Math.PI / 2);
  for (const [bx, bz] of [
    [-5.46, -5.46],
    [5.46, -5.46],
    [5.46, 5.46],
    [-5.46, 5.46],
  ] as const) {
    const sconceHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.16, 0.22),
      bollardSlateMat
    );
    sconceHousing.position.set(bx, GRASS_Y + 0.12, bz);
    innerStepGroup.add(sconceHousing);

    const lanternBulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.09, 0.16),
      palette.streetLampBulbMat
    );
    lanternBulb.position.set(bx, GRASS_Y + 0.13, bz);
    innerStepGroup.add(lanternBulb);

    const sconceCap = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.025, 0.24),
      copingTrimMat
    );
    sconceCap.position.set(bx, GRASS_Y + 0.21, bz);
    innerStepGroup.add(sconceCap);

    const halo = new THREE.Mesh(bollardHaloGeo, palette.streetLampHaloMat);
    halo.position.set(bx * 0.9, GRASS_Y + 0.012, bz * 0.9);
    innerStepGroup.add(halo);
  }
  mergeGroupMeshesByMaterial(innerStepGroup);
  group.add(innerStepGroup);

  // 2b. INLAID LEFT-WING 'CƠ HỘI' ('?') CARD DECK TRAY ON THE COURTYARD (Symmetric with Right-Wing Bank Reserve!)
  const courtyardChanceDeck = createInlaidCourtyardChanceDeck(maxAnisotropy);
  courtyardChanceDeck.position.set(-3.68, GRASS_Y, 1.06);
  courtyardChanceDeck.rotation.y = Math.PI / 4;
  group.add(courtyardChanceDeck);

  // 3. CENTER GRASS LARGE BOLD FLAT-SHADED WHITE 3D TOURNAMENT STATUS TEXT
  const taxGroup = new THREE.Group();
  taxGroup.position.set(0.08, GRASS_Y + 0.005, 0.08);
  taxGroup.rotation.y = Math.PI / 4; // Aligned horizontally to isometric diamond camera!

  let currentTaxStr = 'VIỆT NAM 3D';
  let currentSubStr = 'CỜ TỶ PHÚ';
  let taxShadowTex = create3DTaxGrassTexture(currentTaxStr, 'shadow', maxAnisotropy, currentSubStr);
  let taxExtrudeTex = create3DTaxGrassTexture(currentTaxStr, 'extrude', maxAnisotropy, currentSubStr);
  let taxCapTex = create3DTaxGrassTexture(currentTaxStr, 'cap', maxAnisotropy, currentSubStr);

  const taxPlaneGeo = new THREE.PlaneGeometry(6.32, 2.38);
  taxPlaneGeo.rotateX(-Math.PI / 2);

  const taxShadowMat = new THREE.MeshBasicMaterial({
    map: taxShadowTex,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const taxShadowMesh = new THREE.Mesh(taxPlaneGeo, taxShadowMat);
  taxShadowMesh.position.set(0.08, 0.005, 0.08);
  taxShadowMesh.renderOrder = 1;
  taxGroup.add(taxShadowMesh);

  const taxExtrudeMat = new THREE.MeshBasicMaterial({
    color: 0xdbe4ef,
    map: taxExtrudeTex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });

  const extrudeSlices = 7;
  for (let s = 0; s < extrudeSlices; s++) {
    const sliceMesh = new THREE.Mesh(taxPlaneGeo, taxExtrudeMat);
    sliceMesh.position.y = 0.014 + s * 0.016;
    sliceMesh.renderOrder = 2 + s;
    taxGroup.add(sliceMesh);
  }

  // Smooth anti-aliased top cap (toneMapped: true prevents over-blooming white text in HDR Night Mode!)
  const taxCapMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    map: taxCapTex,
    transparent: true,
    depthWrite: false,
    toneMapped: true,
  });
  const taxCapMesh = new THREE.Mesh(taxPlaneGeo, taxCapMat);
  taxCapMesh.position.y = 0.014 + extrudeSlices * 0.016;
  taxCapMesh.renderOrder = 12;
  taxGroup.add(taxCapMesh);

  group.add(taxGroup);

  const updateTaxDisplay = (mainText: string, subtitle = 'CÚP QUỐC GIA') => {
    if (mainText === currentTaxStr && subtitle === currentSubStr) return;
    currentTaxStr = mainText;
    currentSubStr = subtitle;

    const prevShadow = taxShadowTex;
    const prevExtrude = taxExtrudeTex;
    const prevCap = taxCapTex;

    taxShadowTex = create3DTaxGrassTexture(mainText, 'shadow', maxAnisotropy, subtitle);
    taxExtrudeTex = create3DTaxGrassTexture(mainText, 'extrude', maxAnisotropy, subtitle);
    taxCapTex = create3DTaxGrassTexture(mainText, 'cap', maxAnisotropy, subtitle);

    taxShadowMat.map = taxShadowTex;
    taxShadowMat.needsUpdate = true;
    taxExtrudeMat.map = taxExtrudeTex;
    taxExtrudeMat.needsUpdate = true;
    taxCapMat.map = taxCapTex;
    taxCapMat.needsUpdate = true;

    prevShadow.dispose();
    prevExtrude.dispose();
    prevCap.dispose();
  };

  // 4. INLAID LOW-PROFILE 3D DIGITAL TIMER / TURN COUNTER ON THE GRASS COURTYARD
  // Positioned cleanly in the upper-center apex of the courtyard so it NEVER occludes tiles behind it.
  const clockBoardGroup = new THREE.Group();
  clockBoardGroup.position.set(-2.9, GRASS_Y, -2.9);
  clockBoardGroup.rotation.y = Math.PI / 4;

  const darkGrayCasingMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.6,
    metalness: 0.18,
  });
  const darkSlateTrimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.55,
    metalness: 0.22,
  });

  clockBoardGroup.add(createContactShadow(1.65, 0.22));

  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(0, 0.1, 0);
  consoleGroup.rotation.x = 0.1; // Slight upward pitch toward isometric camera without rising above tile surface

  const basePlinth = new THREE.Mesh(
    new THREE.BoxGeometry(3.38, 0.1, 1.62),
    darkSlateTrimMat
  );
  basePlinth.position.set(0, 0, 0);
  basePlinth.castShadow = true;
  basePlinth.receiveShadow = true;
  consoleGroup.add(basePlinth);

  const clockCasing = new THREE.Mesh(
    new THREE.BoxGeometry(3.22, 0.1, 1.48),
    darkGrayCasingMat
  );
  clockCasing.position.set(0, 0.015, 0);
  clockCasing.castShadow = true;
  clockCasing.receiveShadow = true;
  consoleGroup.add(clockCasing);

  // Subtle low-profile status indicator nodes (kept compatible with clockBellLeft / clockBellRight refs)
  const nodeGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12);
  const clockBellLeft = new THREE.Mesh(nodeGeo, darkSlateTrimMat);
  clockBellLeft.position.set(-1.52, 0.058, -0.63);
  consoleGroup.add(clockBellLeft);

  const clockBellRight = new THREE.Mesh(nodeGeo, darkSlateTrimMat);
  clockBellRight.position.set(1.52, 0.058, -0.63);
  consoleGroup.add(clockBellRight);

  let lastClockSec = 45;
  let lastTurnNum = 1;
  let lastClockHex = '#F5B800';
  const clockScreenTex = createCountdownClockBoardTexture(
    formatCountdownClock(lastClockSec),
    lastTurnNum,
    lastClockSec,
    lastClockHex,
    maxAnisotropy
  );
  const clockCanvas = clockScreenTex.image as HTMLCanvasElement;
  const clockScreenMat = new THREE.MeshBasicMaterial({
    map: clockScreenTex,
  });
  const clockScreenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.06, 1.34),
    clockScreenMat
  );
  clockScreenMesh.position.set(0, 0.068, 0);
  clockScreenMesh.rotation.x = -Math.PI / 2;
  consoleGroup.add(clockScreenMesh);

  clockBoardGroup.add(consoleGroup);
  group.add(clockBoardGroup);

  const updateCountdown = (
    secondsLeft: number,
    turnNumber: number,
    activeColorHex: string
  ) => {
    const clampedSec = Math.max(0, Math.floor(secondsLeft));
    const safeTurn = Math.max(1, Math.floor(turnNumber));
    if (
      clampedSec === lastClockSec &&
      safeTurn === lastTurnNum &&
      activeColorHex === lastClockHex
    ) {
      return;
    }
    lastClockSec = clampedSec;
    lastTurnNum = safeTurn;
    lastClockHex = activeColorHex;

    drawCountdownClockBoardToCanvas(
      clockCanvas,
      formatCountdownClock(clampedSec),
      safeTurn,
      clampedSec,
      activeColorHex
    );
    clockScreenTex.needsUpdate = true;
  };

  const refreshTextTextures = () => {
    const savedTax = currentTaxStr;
    const savedSub = currentSubStr;
    currentTaxStr = '';
    updateTaxDisplay(savedTax, savedSub);

    const savedSec = lastClockSec;
    lastClockSec = -1;
    updateCountdown(savedSec, lastTurnNum, lastClockHex);
  };

  const disposeDynamicTextures = () => {
    taxShadowTex.dispose();
    taxExtrudeTex.dispose();
    taxCapTex.dispose();
    clockScreenTex.dispose();
  };

  return {
    group,
    animated: {
      clockBellLeft,
      clockBellRight,
      updateTaxDisplay,
      setCenterTextVisible: (visible: boolean) => {
        taxGroup.visible = visible;
      },
      updateCountdown,
      refreshTextTextures,
      disposeDynamicTextures,
    },
  };
}

/**
 * Clean, Distraction-Free Board Backdrop & Integrated Structural Tabletop Chassis:
 * - Zero floating objects outside the board (no loose branches, clouds, street lamps, or off-board trays).
 * - Smooth, serene studio/sky gradient backdrop (day & night) that keeps 100% visual focus on the 3D board.
 * - Beveled multi-tier stone & brushed-gold structural plinth hugging the exact 32-tile board footprint.
 */
export function createSurroundingVista(
  _woodBumpMap: THREE.Texture,
  palette: NightLightingPalette,
  _maxAnisotropy = 4
): {
  vista: THREE.Group;
  animatedCars: BoulevardCarAnim[];
} {
  const vista = new THREE.Group();

  // 1. Calm, Distraction-Free Studio Sky Gradient Dome (Day -> Night)
  const skyDomeGeo = new THREE.SphereGeometry(110, 40, 28);
  const skyDomeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms: palette.skyDomeUniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNightFactor;
      uniform float uLinearOutput;
      uniform vec3 uDayBlueTop;
      uniform vec3 uDayBlueMid;
      uniform vec3 uDayHorizon;
      uniform vec3 uDayPinkMid;
      uniform vec3 uDayPinkWarm;
      uniform vec3 uNightTop;
      uniform vec3 uNightBottom;
      varying vec3 vWorldDir;

      void main() {
        vec3 d = normalize(vWorldDir);

        // Smooth studio-grade isometric sky gradient with zero distracting cloud noise
        float viewVert = smoothstep(-0.78, -0.34, d.y);
        float viewCross = clamp((d.x - d.z) * 0.65 + 0.5, 0.0, 1.0);
        float blendT = clamp(viewVert * 0.72 + (1.0 - viewCross) * 0.28, 0.0, 1.0);

        vec3 pastelSky;
        if (blendT > 0.72) {
          float k = (blendT - 0.72) / 0.28;
          pastelSky = mix(uDayBlueMid, uDayBlueTop, smoothstep(0.0, 1.0, k));
        } else if (blendT > 0.44) {
          float k = (blendT - 0.44) / 0.28;
          pastelSky = mix(uDayHorizon, uDayBlueMid, smoothstep(0.0, 1.0, k));
        } else if (blendT > 0.2) {
          float k = (blendT - 0.2) / 0.24;
          pastelSky = mix(uDayPinkMid, uDayHorizon, smoothstep(0.0, 1.0, k));
        } else {
          float k = blendT / 0.2;
          pastelSky = mix(uDayPinkWarm, uDayPinkMid, smoothstep(0.0, 1.0, k));
        }

        vec3 nightSky = mix(uNightBottom, uNightTop, clamp(viewVert, 0.0, 1.0));
        vec3 finalLinear = max(mix(pastelSky, nightSky, clamp(uNightFactor, 0.0, 1.0)), vec3(0.0));

        // Avoid double-gamma encoding when rendering into HalfFloat EffectComposer + OutputPass!
        vec3 finalSrgb = pow(finalLinear, vec3(1.0 / 2.2));
        gl_FragColor = vec4(mix(finalSrgb, finalLinear, uLinearOutput), 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDome.renderOrder = -10;
  vista.add(skyDome);

  // 2. Unified Beveled Tabletop Chassis directly beneath the 32-Tile Board ([-8.36, +8.36])
  const chassisGroup = new THREE.Group();
  const chassisUpperMat = new THREE.MeshStandardMaterial({
    color: 0xdce4ee,
    roughness: 0.64,
    metalness: 0.12,
  });
  const chassisGoldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.34,
    metalness: 0.55,
  });
  const chassisLowerMat = new THREE.MeshStandardMaterial({
    color: 0xbac4d4,
    roughness: 0.7,
    metalness: 0.12,
  });

  const chassisGoldRim = new THREE.Mesh(
    new THREE.BoxGeometry(16.76, 0.055, 16.76),
    chassisGoldTrimMat
  );
  chassisGoldRim.position.y = -0.145;
  chassisGroup.add(chassisGoldRim);

  const chassisTop = new THREE.Mesh(
    new THREE.BoxGeometry(16.68, 0.24, 16.68),
    chassisUpperMat
  );
  chassisTop.position.y = -0.27;
  chassisTop.receiveShadow = true;
  chassisGroup.add(chassisTop);

  const chassisBottom = new THREE.Mesh(
    new THREE.BoxGeometry(16.08, 0.19, 16.08),
    chassisLowerMat
  );
  chassisBottom.position.y = -0.465;
  chassisGroup.add(chassisBottom);

  mergeGroupMeshesByMaterial(chassisGroup);
  vista.add(chassisGroup);

  const boardShadow = createContactShadow(9.45, 0.22);
  boardShadow.position.y = -0.57;
  vista.add(boardShadow);

  // 3. Subtle Distant Starry Night Sky Points (visible only in Night Mode)
  const starCount = 160;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = (i * 2.399963) % (Math.PI * 2);
    const elevation = -0.35 + ((i * 0.618034) % 1.15);
    const radius = 78 + (i % 7) * 2.5;
    const horiz = Math.cos(elevation * (Math.PI / 2)) * radius;
    starPositions[i * 3] = Math.cos(theta) * horiz;
    starPositions[i * 3 + 1] = Math.sin(elevation * (Math.PI / 2)) * 48;
    starPositions[i * 3 + 2] = Math.sin(theta) * horiz;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(starGeo, palette.starMat);
  vista.add(stars);

  return { vista, animatedCars: [] };
}
