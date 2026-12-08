import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RotateCcw, Sparkles, Dices } from 'lucide-react';
import type { GraphicsQualityTier } from '../game/types';
import { CHARACTER_PERSONAS, type AvatarArchetypeId } from '../game/avatarLogic';
import {
  getBuildingThemeMeta,
  getDiceSkinMeta,
  getFlexVfxMeta,
  getTokenFinishMeta,
  getTokenTrailMeta,
  resolveBuildingVisualStyle,
  type BuildingThemeId,
  type CosmeticRarity,
  type PlayerCosmeticLoadout,
} from '../game/cosmetics';
import { DICE_BOX_FACE_VALUES } from '../game/rules';
import type { CurrencyStyleId } from '../game/types';
import type { RegionalArchitectureStyle } from '../game/visualTheme';
import {
  applyOwnerColorTintToRig,
  computeHopKinematics,
  disposeClonedRigMaterials,
} from '../three/characterRigController';
import {
  CHARACTER_CONTRACT_LIMITS,
  getSharedGltfAssetPool,
} from '../three/gltfAssetPool';
import {
  createOwnershipBuildingSuite,
  createPlayerTokenMesh,
  createTokenFinishPedestalGroup,
  type NightLightingPalette,
} from '../three/models';
import { createDiceFaceMaterials } from '../three/textures';
import { createVaultPreviewDiorama } from '../three/treasurySystem';

export type Shop3DPreviewSlot =
  | 'diceSkin'
  | 'vaultStyle'
  | 'buildingTheme'
  | 'tokenFinish'
  | 'tokenTrail'
  | 'flexVfx';

export interface ShopCosmeticPreview3DProps {
  slot: Shop3DPreviewSlot;
  loadout: PlayerCosmeticLoadout;
  itemName: string;
  itemDescription: string;
  itemRarityLabel: string;
  itemRarityClass: string;
  isPreviewing: boolean;
  onResetPreview?: () => void;
  archetype: AvatarArchetypeId;
  onArchetypeChange: (arch: AvatarArchetypeId) => void;
  graphicsQualityTier?: GraphicsQualityTier;
}

const PREVIEW_OWNER_SWATCHES: readonly string[] = [
  '#F5B800',
  '#66C61C',
  '#E91E63',
  '#29B6F6',
];

const PREVIEW_ARCHETYPES: readonly AvatarArchetypeId[] = [
  'car',
  'yacht',
  'jet',
  'crown',
];

const REGION_OPTIONS: Array<{ id: RegionalArchitectureStyle; label: string }> = [
  { id: 'heritage', label: 'Đông Dương' },
  { id: 'coastal', label: 'Biển Đảo' },
  { id: 'metropolis', label: 'Siêu Đô Thị' },
];

const VAULT_CASH_OPTIONS: Array<{ cash: number; label: string }> = [
  { cash: 550_000, label: '550K' },
  { cash: 2_450_000, label: '2.45M' },
  { cash: 6_200_000, label: '6.2M' },
];

function createPreviewNightPalette(): {
  palette: NightLightingPalette;
  dispose: () => void;
} {
  const houseWindowMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.25,
    metalness: 0.2,
    emissive: 0xfde047,
    emissiveIntensity: 0.52,
  });
  const hotelWindowMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.2,
    metalness: 0.25,
    emissive: 0xfef08a,
    emissiveIntensity: 0.68,
  });
  const hotelBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.24,
    metalness: 0.55,
    emissive: 0xfef08a,
    emissiveIntensity: 0.55,
  });
  const lanternSilkMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    roughness: 0.5,
    metalness: 0.1,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.45,
  });
  const fountainWaterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.22,
    metalness: 0.18,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
  });
  const tokenHeadlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    roughness: 0.35,
    metalness: 0.2,
    emissive: 0xfde047,
    emissiveIntensity: 0.45,
  });
  const dummyMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const dummyBasicMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.2 });

  const palette: NightLightingPalette = {
    houseWindowMat,
    hotelWindowMat,
    hotelBeaconMat,
    skylineTowerMat: dummyMat,
    cityBuildingWinMat: dummyMat,
    streetLampBulbMat: dummyMat,
    streetLampHaloMat: dummyBasicMat,
    lanternSilkMat,
    fountainWaterMat,
    balloonGlowMat: dummyMat,
    tokenHeadlightMat,
    oceanMat: dummyMat,
    islandMat: dummyMat,
    lawnMat: dummyMat,
    starMat,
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

  return {
    palette,
    dispose: () => {
      houseWindowMat.dispose();
      hotelWindowMat.dispose();
      hotelBeaconMat.dispose();
      lanternSilkMat.dispose();
      fountainWaterMat.dispose();
      tokenHeadlightMat.dispose();
      dummyMat.dispose();
      dummyBasicMat.dispose();
      starMat.dispose();
    },
  };
}

function disposeThreeSubtree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry && !mesh.geometry.userData?.sharedStatic) {
      mesh.geometry.dispose();
    }
    const disposeMat = (m: THREE.Material) => {
      if (m.userData?.sharedStatic) return;
      const std = m as THREE.MeshStandardMaterial;
      if (std.map && !std.map.userData?.sharedStatic) std.map.dispose();
      if (std.bumpMap && !std.bumpMap.userData?.sharedStatic) std.bumpMap.dispose();
      if (std.normalMap && !std.normalMap.userData?.sharedStatic) std.normalMap.dispose();
      if (std.roughnessMap && !std.roughnessMap.userData?.sharedStatic) std.roughnessMap.dispose();
      if (std.emissiveMap && !std.emissiveMap.userData?.sharedStatic) std.emissiveMap.dispose();
      m.dispose();
    };
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach(disposeMat);
    } else if (mesh.material) {
      disposeMat(mesh.material);
    }
  });
}

export const ShopCosmeticPreview3D: React.FC<ShopCosmeticPreview3DProps> = ({
  slot,
  loadout,
  itemName,
  itemDescription,
  itemRarityLabel,
  itemRarityClass,
  isPreviewing,
  onResetPreview,
  archetype,
  onArchetypeChange,
  graphicsQualityTier = 'medium',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextRestoreSeq, setContextRestoreSeq] = useState(0);

  const [previewColor, setPreviewColor] = useState<string>(PREVIEW_OWNER_SWATCHES[0]);
  const [buildingLevel, setBuildingLevel] = useState<0 | 3 | 4>(4);
  const [regionStyle, setRegionStyle] = useState<RegionalArchitectureStyle>('metropolis');
  const [vaultCash, setVaultCash] = useState<number>(VAULT_CASH_OPTIONS[1].cash);
  const [actionBurstToken, setActionBurstToken] = useState<number>(0);

  // Refs holding mutable stage runtime objects without re-creating the WebGLRenderer
  const runtimeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    turntable: THREE.Group;
    userYaw: number;
    userPitch: number;
    dragging: boolean;
    lastX: number;
    lastY: number;
    disposed: boolean;
    contextLost: boolean;
    subjectCleanup: (() => void) | null;
    updateTick: ((dt: number, elapsed: number) => void) | null;
    burstTimeLeft: number;
  } | null>(null);

  const cameraConfig = useMemo(() => {
    switch (slot) {
      case 'diceSkin':
        return { pos: [0, 1.35, 3.3] as const, targetY: 0.25, fov: 36 };
      case 'vaultStyle':
        return { pos: [0, 1.85, 3.15] as const, targetY: 0.16, fov: 36 };
      case 'buildingTheme':
        return { pos: [0, 1.68, 3.15] as const, targetY: 0.48, fov: 36 };
      case 'tokenFinish':
        return { pos: [0, 1.45, 3.05] as const, targetY: 0.56, fov: 35 };
      case 'tokenTrail':
        return { pos: [0, 1.65, 3.55] as const, targetY: 0.45, fov: 37 };
      case 'flexVfx':
        return { pos: [0, 1.6, 3.35] as const, targetY: 0.55, fov: 36 };
    }
  }, [slot]);

  // 1. Initialize single reused WebGLRenderer + studio lighting once per tier/restore
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isLowQuality = graphicsQualityTier === 'low';
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isLowQuality,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(200, container.clientWidth || 236);
    const height = Math.max(168, container.clientHeight || 184);
    renderer.setPixelRatio(isLowQuality ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'w-full h-full block touch-none cursor-grab active:cursor-grabbing';
    renderer.domElement.setAttribute('aria-label', 'Khung xem trước mô hình 3D tương tác');
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    let envRT: THREE.WebGLRenderTarget | null = null;
    if (!isLowQuality) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();
      pmrem.dispose();
    }

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 1.5, 3.2);
    camera.lookAt(0, 0.4, 0);

    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, isLowQuality ? 1.15 : 0.88);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.75);
    keyLight.position.set(2.8, 4.4, 3.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-3.2, 2.2, -2.8);
    scene.add(rimLight);

    const turntable = new THREE.Group();
    scene.add(turntable);

    // Subtle studio stage plinth disc beneath every object
    const discGeo = new THREE.CylinderGeometry(1.18, 1.24, 0.07, 40);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.36,
      metalness: 0.52,
    });
    const discMesh = new THREE.Mesh(discGeo, discMat);
    discMesh.position.y = -0.036;
    turntable.add(discMesh);

    const rimRingGeo = new THREE.TorusGeometry(1.19, 0.014, 8, 44);
    const rimRingMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.5,
      roughness: 0.25,
      metalness: 0.65,
    });
    const rimRingMesh = new THREE.Mesh(rimRingGeo, rimRingMat);
    rimRingMesh.rotation.x = Math.PI / 2;
    rimRingMesh.position.y = -0.002;
    turntable.add(rimRingMesh);

    const rtState = {
      renderer,
      scene,
      camera,
      turntable,
      userYaw: 0.42,
      userPitch: 0.06,
      dragging: false,
      lastX: 0,
      lastY: 0,
      disposed: false,
      contextLost: false,
      subjectCleanup: null as (() => void) | null,
      updateTick: null as ((dt: number, elapsed: number) => void) | null,
      burstTimeLeft: 0,
    };
    runtimeRef.current = rtState;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      rtState.contextLost = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      setWebglUnavailable(true);
    };
    const onContextRestored = () => {
      rtState.contextLost = false;
      setWebglUnavailable(false);
      setContextRestoreSeq((n) => n + 1);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const onPointerDown = (e: PointerEvent) => {
      rtState.dragging = true;
      rtState.lastX = e.clientX;
      rtState.lastY = e.clientY;
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable in synthetic tests
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!rtState.dragging) return;
      const dx = e.clientX - rtState.lastX;
      const dy = e.clientY - rtState.lastY;
      rtState.lastX = e.clientX;
      rtState.lastY = e.clientY;
      rtState.userYaw += dx * 0.013;
      rtState.userPitch = Math.max(-0.24, Math.min(0.32, rtState.userPitch + dy * 0.008));
    };
    const onPointerUp = (e: PointerEvent) => {
      rtState.dragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    let resizeObs: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect;
        if (!rect || rect.width < 40 || rect.height < 40) return;
        camera.aspect = rect.width / rect.height;
        camera.updateProjectionMatrix();
        renderer.setSize(rect.width, rect.height, false);
      });
      resizeObs.observe(container);
    }

    const reducedMotionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    const minFrameIntervalMs = isLowQuality ? 33.3 : 0;

    const frame = (now: number) => {
      if (rtState.disposed || rtState.contextLost) return;
      rafId = window.requestAnimationFrame(frame);

      if (document.hidden) {
        lastTime = now;
        return;
      }
      if (minFrameIntervalMs > 0 && now - lastTime < minFrameIntervalMs) {
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (!rtState.dragging && !reducedMotionQuery?.matches) {
        rtState.userYaw += dt * 0.52;
      }
      if (rtState.burstTimeLeft > 0) {
        rtState.burstTimeLeft = Math.max(0, rtState.burstTimeLeft - dt);
      }

      turntable.rotation.y = rtState.userYaw;
      turntable.rotation.x = rtState.userPitch;
      rtState.updateTick?.(dt, elapsed);
      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(frame);

    return () => {
      rtState.disposed = true;
      window.cancelAnimationFrame(rafId);
      rafId = 0;
      resizeObs?.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);

      rtState.subjectCleanup?.();
      rtState.subjectCleanup = null;
      rtState.updateTick = null;

      discGeo.dispose();
      discMat.dispose();
      rimRingGeo.dispose();
      rimRingMat.dispose();
      envRT?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      runtimeRef.current = null;
    };
  }, [graphicsQualityTier, contextRestoreSeq]);

  // 2. Trigger roll/flex burst animation when button clicked
  useEffect(() => {
    if (actionBurstToken <= 0 || !runtimeRef.current) return;
    runtimeRef.current.burstTimeLeft = 0.9;
  }, [actionBurstToken]);

  // 3. Rebuild displayed 3D subject cleanly whenever slot or cosmetic preview config changes
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt || rt.disposed) return;

    rt.subjectCleanup?.();
    rt.subjectCleanup = null;
    rt.updateTick = null;

    rt.camera.fov = cameraConfig.fov;
    rt.camera.position.set(cameraConfig.pos[0], cameraConfig.pos[1], cameraConfig.pos[2]);
    rt.camera.lookAt(0, cameraConfig.targetY, 0);
    rt.camera.updateProjectionMatrix();

    const subjectGroup = new THREE.Group();
    rt.turntable.add(subjectGroup);

    let cancelled = false;
    const cleanups: Array<() => void> = [];

    if (slot === 'diceSkin') {
      const skinMeta = getDiceSkinMeta(loadout.diceSkin);
      const mats = createDiceFaceMaterials(DICE_BOX_FACE_VALUES, 4, loadout.diceSkin);
      const diceGeo = new RoundedBoxGeometry(0.68, 0.68, 0.68, 5, 0.11);

      const die1 = new THREE.Mesh(diceGeo, mats);
      die1.position.set(-0.42, 0.44, 0.08);
      die1.rotation.set(0.32, 0.45, -0.18);

      const die2 = new THREE.Mesh(diceGeo, mats);
      die2.position.set(0.42, 0.5, -0.1);
      die2.rotation.set(-0.28, -0.52, 0.24);

      subjectGroup.add(die1, die2);

      const haloGeo = new THREE.TorusGeometry(0.95, 0.018, 8, 36);
      const haloMat = new THREE.MeshStandardMaterial({
        color: skinMeta.ringHex,
        emissive: skinMeta.sparkHex,
        emissiveIntensity: 0.72,
        roughness: 0.2,
        metalness: 0.4,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.03;
      subjectGroup.add(halo);

      const sparkGeo = new THREE.OctahedronGeometry(0.048, 0);
      const sparkMat = new THREE.MeshStandardMaterial({
        color: skinMeta.sparkHex,
        emissive: skinMeta.sparkHex,
        emissiveIntensity: 0.9,
      });
      const sparks: THREE.Mesh[] = [];
      for (let i = 0; i < 6; i++) {
        const sp = new THREE.Mesh(sparkGeo, sparkMat);
        subjectGroup.add(sp);
        sparks.push(sp);
      }

      rt.updateTick = (_dt, elapsed) => {
        const burst = rt.burstTimeLeft;
        if (burst > 0) {
          const u = 1 - burst / 0.9;
          const hop = Math.sin(u * Math.PI) * 0.68;
          die1.position.y = 0.44 + hop;
          die2.position.y = 0.5 + hop * 0.92;
          die1.rotation.set(0.32 + u * Math.PI * 4, 0.45 + u * Math.PI * 3, -0.18);
          die2.rotation.set(-0.28 - u * Math.PI * 3, -0.52 + u * Math.PI * 4, 0.24);
          halo.scale.setScalar(1 + Math.sin(u * Math.PI) * 0.18);
        } else {
          die1.position.y = 0.44 + Math.sin(elapsed * 2.1) * 0.05;
          die2.position.y = 0.5 + Math.cos(elapsed * 1.9) * 0.05;
          die1.rotation.y = 0.45 + elapsed * 0.35;
          die2.rotation.x = -0.28 + elapsed * 0.3;
          halo.scale.setScalar(1 + Math.sin(elapsed * 2.4) * 0.03);
        }
        sparks.forEach((sp, idx) => {
          const a = elapsed * 1.3 + (idx / sparks.length) * Math.PI * 2;
          sp.position.set(
            Math.cos(a) * 0.94,
            0.3 + Math.sin(elapsed * 2.6 + idx) * 0.22,
            Math.sin(a) * 0.94
          );
          sp.rotation.y = a * 2;
        });
      };

      cleanups.push(() => {
        diceGeo.dispose();
        haloGeo.dispose();
        haloMat.dispose();
        sparkGeo.dispose();
        sparkMat.dispose();
        for (const m of mats) {
          m.map?.dispose();
          m.bumpMap?.dispose();
          m.dispose();
        }
      });
    } else if (slot === 'vaultStyle') {
      const diorama = createVaultPreviewDiorama(
        loadout.vaultStyle as CurrencyStyleId,
        previewColor,
        vaultCash,
        4
      );
      diorama.group.scale.setScalar(0.95);
      subjectGroup.add(diorama.group);
      cleanups.push(() => diorama.dispose());
    } else if (slot === 'buildingTheme') {
      const { palette, dispose: disposePalette } = createPreviewNightPalette();
      const visualStyle = resolveBuildingVisualStyle(
        loadout.buildingTheme as BuildingThemeId,
        regionStyle
      );
      const suite = createOwnershipBuildingSuite(1.56, 2.2, 0, palette, 4, visualStyle);
      suite.setOwnerTint(previewColor, loadout.buildingTheme);
      suite.setQualityOptions({
        shadowsEnabled: false,
        clearcoatEnabled: graphicsQualityTier !== 'low',
      });

      // Center the building on the studio turntable (offset away from innerZ)
      suite.root.position.set(0, 0, -suite.innerZ);
      suite.padMesh.visible = true;
      suite.starterPavilion.visible = buildingLevel === 0;
      suite.houses.forEach((h) => {
        h.visible = buildingLevel === 3;
      });
      suite.hotel.visible = buildingLevel === 4;
      suite.shieldGroup.visible = buildingLevel === 4;
      suite.shieldGroup.position.y = suite.buildBaseY + 1.5;

      // Ground tile plaque under the building
      const tilePlinthGeo = new THREE.BoxGeometry(1.54, 0.08, 1.05);
      const tilePlinthMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.55,
        metalness: 0.08,
      });
      const tilePlinth = new THREE.Mesh(tilePlinthGeo, tilePlinthMat);
      tilePlinth.position.set(0, -0.02, 0);
      subjectGroup.add(tilePlinth);
      subjectGroup.add(suite.root);

      rt.updateTick = (_dt, elapsed) => {
        if (suite.shieldGroup.visible) {
          suite.shieldGroup.position.y =
            suite.buildBaseY + 1.5 + Math.sin(elapsed * 2.6) * 0.05;
          suite.shieldGroup.rotation.y = elapsed * 0.9;
        }
      };

      cleanups.push(() => {
        tilePlinthGeo.dispose();
        tilePlinthMat.dispose();
        suite.dispose();
        disposePalette();
      });
    } else if (slot === 'tokenFinish' || slot === 'tokenTrail' || slot === 'flexVfx') {
      const { palette, dispose: disposePalette } = createPreviewNightPalette();
      const pawnSlot = new THREE.Group();
      subjectGroup.add(pawnSlot);

      const finishId = loadout.tokenFinish;
      const fallbackPawn = createPlayerTokenMesh(
        archetype,
        previewColor,
        palette,
        finishId
      );
      fallbackPawn.scale.setScalar(1.05);
      pawnSlot.add(fallbackPawn);

      let glbRig: THREE.Object3D | null = null;
      let mixer: THREE.AnimationMixer | null = null;

      void getSharedGltfAssetPool()
        .acquireClone(`/assets/models/pawn_${archetype}.glb`, CHARACTER_CONTRACT_LIMITS)
        .then((cloned) => {
          if (cancelled || !cloned) return;
          applyOwnerColorTintToRig(cloned.scene, previewColor, finishId);
          cloned.scene.scale.setScalar(1.05);
          pawnSlot.remove(fallbackPawn);
          disposeThreeSubtree(fallbackPawn);
          pawnSlot.add(cloned.scene);
          glbRig = cloned.scene;

          const idleClip =
            cloned.animations.find((c) => c.name === 'victory_dance') ??
            cloned.animations.find((c) => c.name === 'idle_loop');
          if (idleClip) {
            mixer = new THREE.AnimationMixer(cloned.scene);
            mixer.clipAction(idleClip).play();
          }
        });

      const pedestal = createTokenFinishPedestalGroup(previewColor, finishId);
      pedestal.group.scale.setScalar(1.12);
      subjectGroup.add(pedestal.group);

      if (slot === 'tokenTrail') {
        const trailMeta = getTokenTrailMeta(loadout.tokenTrail);
        const trailGroup = new THREE.Group();
        subjectGroup.add(trailGroup);

        const ringGeo = new THREE.RingGeometry(0.24, 0.34, 24);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: trailMeta.ringHex,
          transparent: true,
          opacity: trailMeta.ringOpacity,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const rings: THREE.Mesh[] = [];
        for (let i = 0; i < 3; i++) {
          const rm = new THREE.Mesh(ringGeo, ringMat.clone());
          rm.position.y = 0.025;
          trailGroup.add(rm);
          rings.push(rm);
        }

        const sparkGeo = new THREE.OctahedronGeometry(0.05, 0);
        const sparkMat = new THREE.MeshStandardMaterial({
          color: trailMeta.sparkHex,
          emissive: trailMeta.sparkHex,
          emissiveIntensity: 0.9,
        });
        const sparks: THREE.Mesh[] = [];
        if (trailMeta.emitSparks) {
          for (let i = 0; i < 6; i++) {
            const sp = new THREE.Mesh(sparkGeo, sparkMat);
            trailGroup.add(sp);
            sparks.push(sp);
          }
        }

        rt.updateTick = (dt, elapsed) => {
          mixer?.update(dt);
          if (pedestal.spinRing) {
            pedestal.spinRing.rotation.y = elapsed * 1.1;
          }
          // Rhythmic continuous hop arc showing trail rings & sparks behind the hopping pawn
          const cycle = (elapsed * 0.72) % 1;
          const kin = computeHopKinematics(cycle, false, 1);
          pawnSlot.position.set(0, kin.heightY * 0.78, 0);
          pawnSlot.scale.set(kin.scaleX, kin.scaleY, kin.scaleZ);

          rings.forEach((rm, idx) => {
            const phase = (elapsed * 0.85 + idx / rings.length) % 1;
            const s = 0.75 + phase * trailMeta.ringMaxScale;
            rm.scale.setScalar(s);
            const mat = rm.material as THREE.MeshBasicMaterial;
            mat.opacity = (1 - phase) * trailMeta.ringOpacity;
          });

          sparks.forEach((sp, idx) => {
            const p = (elapsed * 1.3 + idx / sparks.length) % 1;
            const angle = idx * 1.04 + elapsed * 1.2;
            sp.position.set(
              Math.cos(angle) * (0.28 + p * 0.62),
              0.12 + p * 0.85,
              Math.sin(angle) * (0.28 + p * 0.62)
            );
            sp.scale.setScalar(Math.max(0.15, 1 - p));
            sp.rotation.y = elapsed * 3;
          });
        };

        cleanups.push(() => {
          ringGeo.dispose();
          ringMat.dispose();
          rings.forEach((r) => (r.material as THREE.Material).dispose());
          sparkGeo.dispose();
          sparkMat.dispose();
        });
      } else if (slot === 'flexVfx') {
        const flexMeta = getFlexVfxMeta(loadout.flexVfx);
        const flexColor = new THREE.Color(flexMeta.ringHex);
        const auraWaveGeo = new THREE.TorusGeometry(0.68, 0.025, 8, 32);
        const auraWaveMat = new THREE.MeshStandardMaterial({
          color: flexColor,
          emissive: flexColor,
          emissiveIntensity: 1.0,
          transparent: true,
          opacity: 0.85,
        });
        const waves: THREE.Mesh[] = [];
        for (let i = 0; i < 3; i++) {
          const w = new THREE.Mesh(auraWaveGeo, auraWaveMat.clone());
          w.rotation.x = Math.PI / 2;
          subjectGroup.add(w);
          waves.push(w);
        }

        const gemGeo = new THREE.OctahedronGeometry(0.065, 0);
        const gemMat = new THREE.MeshStandardMaterial({
          color: flexColor,
          emissive: flexColor,
          emissiveIntensity: 0.95,
          metalness: 0.4,
          roughness: 0.18,
        });
        const gems: THREE.Mesh[] = [];
        for (let i = 0; i < 8; i++) {
          const gm = new THREE.Mesh(gemGeo, gemMat);
          subjectGroup.add(gm);
          gems.push(gm);
        }

        rt.updateTick = (dt, elapsed) => {
          mixer?.update(dt);
          const burstBoost = rt.burstTimeLeft > 0 ? 1.55 : 1;
          if (pedestal.spinRing) {
            pedestal.spinRing.rotation.y = elapsed * 1.15 * burstBoost;
          }
          waves.forEach((w, idx) => {
            const p = (elapsed * 0.7 * burstBoost + idx / waves.length) % 1;
            w.position.y = 0.06 + p * 1.08;
            w.scale.setScalar(0.85 + Math.sin(p * Math.PI) * 0.42);
            (w.material as THREE.MeshStandardMaterial).opacity = (1 - p) * 0.9;
          });
          gems.forEach((gm, idx) => {
            const a = elapsed * 1.45 * burstBoost + (idx / gems.length) * Math.PI * 2;
            const r = 0.72 + Math.sin(elapsed * 2 + idx) * 0.14;
            gm.position.set(
              Math.cos(a) * r,
              0.28 + ((elapsed * 0.65 + idx * 0.18) % 1) * 0.95,
              Math.sin(a) * r
            );
            gm.rotation.set(a, a * 1.5, 0);
          });
        };

        cleanups.push(() => {
          auraWaveGeo.dispose();
          auraWaveMat.dispose();
          waves.forEach((w) => (w.material as THREE.Material).dispose());
          gemGeo.dispose();
          gemMat.dispose();
        });
      } else {
        // tokenFinish: showcase GLB pawn + custom 3D pedestal + spin ring
        const finishMeta = getTokenFinishMeta(finishId);
        rt.updateTick = (dt, elapsed) => {
          mixer?.update(dt);
          if (pedestal.spinRing) {
            pedestal.spinRing.rotation.y = elapsed * (finishMeta.id === 'midnight_neon' ? 1.45 : 0.95);
          }
        };
      }

      cleanups.push(() => {
        if (mixer && glbRig) {
          mixer.stopAllAction();
          mixer.uncacheRoot(glbRig);
        }
        if (glbRig) {
          disposeClonedRigMaterials(glbRig);
        } else {
          disposeThreeSubtree(pawnSlot);
        }
        pedestal.dispose();
        disposePalette();
      });
    }

    rt.subjectCleanup = () => {
      cancelled = true;
      cleanups.forEach((fn) => fn());
      rt.turntable.remove(subjectGroup);
    };

    return () => {
      rt.subjectCleanup?.();
      rt.subjectCleanup = null;
    };
  }, [slot, loadout.diceSkin, loadout.vaultStyle, loadout.buildingTheme, loadout.tokenFinish, loadout.tokenTrail, loadout.flexVfx, archetype, previewColor, buildingLevel, regionStyle, vaultCash, cameraConfig, graphicsQualityTier, contextRestoreSeq]);

  const showOwnerSwatches =
    slot === 'buildingTheme' ||
    slot === 'tokenFinish' ||
    slot === 'vaultStyle';

  const showArchetypeSwitcher =
    slot === 'tokenFinish' || slot === 'tokenTrail' || slot === 'flexVfx';

  return (
    <div
      data-testid="bt-shop-3d-preview"
      className="rounded-2xl bg-white border border-[#ded8ca] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
    >
      {/* Left: 360° Interactive WebGL Turntable Stage */}
      <div className="relative w-full sm:w-[236px] h-[182px] shrink-0 rounded-xl overflow-hidden border border-slate-700/80 bg-[radial-gradient(circle_at_50%_32%,#1e293b_0%,#0f172a_65%,#020617_100%)] shadow-inner">
        <div ref={mountRef} className="w-full h-full" />

        {webglUnavailable && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-slate-900/90 text-slate-200 text-xs font-bold gap-1">
            <Sparkles className="h-5 w-5 text-amber-300" aria-hidden="true" />
            <span>{itemName}</span>
            <span className="text-[10px] text-slate-400">
              Trình duyệt tạm tắt WebGL — vẫn xem và mua trang bị bình thường.
            </span>
          </div>
        )}

        <div className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-950/65 border border-white/15 text-[9.5px] font-extrabold uppercase tracking-wider text-sky-200">
          3D · Kéo để xoay 360°
        </div>

        {(slot === 'diceSkin' || slot === 'flexVfx') && !webglUnavailable && (
          <button
            type="button"
            data-testid="bt-shop-3d-action-btn"
            onClick={() => setActionBurstToken((n) => n + 1)}
            className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10.5px] font-black uppercase shadow-sm inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            {slot === 'diceSkin' ? (
              <>
                <Dices className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Tung thử</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Kích hoạt Flex</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Right: Metadata + Live Interactive Inspection Controls */}
      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748b]">
              Xem Trước 3D Trực Tiếp {isPreviewing ? '· Đang Thử' : '· Đang Trang Bị'}
            </div>
            <h3 className="font-display text-sm sm:text-base font-black text-[#141c2b] truncate">
              {itemName}
            </h3>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold uppercase ${itemRarityClass}`}
            >
              {itemRarityLabel}
            </span>
            {isPreviewing && onResetPreview && (
              <button
                type="button"
                data-testid="bt-shop-reset-preview-btn"
                onClick={onResetPreview}
                className="px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Đặt lại</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-[11.5px] font-medium text-[#475569] leading-snug">
          {itemDescription}
        </p>

        {/* Slot-specific interactive controls */}
        <div className="flex flex-col gap-1.5 pt-0.5">
          {slot === 'buildingTheme' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {([
                { lv: 0, label: 'Lv0 Khởi đầu' },
                { lv: 3, label: 'Lv3 Khu nhà' },
                { lv: 4, label: 'Lv4 Khách sạn' },
              ] as const).map(({ lv, label }) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setBuildingLevel(lv)}
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold border cursor-pointer transition-colors ${
                    buildingLevel === lv
                      ? 'bg-[#182232] border-[#0f172a] text-white'
                      : 'bg-[#f3efe6] border-[#d5cec0] text-[#424d61] hover:bg-[#e9e3d5]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {slot === 'buildingTheme' && loadout.buildingTheme === 'regional_default' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10.5px] font-bold text-[#64748b]">Vùng:</span>
              {REGION_OPTIONS.map((reg) => (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => setRegionStyle(reg.id)}
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold border cursor-pointer transition-colors ${
                    regionStyle === reg.id
                      ? 'bg-sky-700 border-sky-800 text-white'
                      : 'bg-[#f3efe6] border-[#d5cec0] text-[#424d61] hover:bg-[#e9e3d5]'
                  }`}
                >
                  {reg.label}
                </button>
              ))}
            </div>
          )}

          {slot === 'vaultStyle' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10.5px] font-bold text-[#64748b]">Mức quỹ:</span>
              {VAULT_CASH_OPTIONS.map((opt) => (
                <button
                  key={opt.cash}
                  type="button"
                  onClick={() => setVaultCash(opt.cash)}
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold border cursor-pointer transition-colors ${
                    vaultCash === opt.cash
                      ? 'bg-[#182232] border-[#0f172a] text-white'
                      : 'bg-[#f3efe6] border-[#d5cec0] text-[#424d61] hover:bg-[#e9e3d5]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {showArchetypeSwitcher && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {PREVIEW_ARCHETYPES.map((arch) => (
                <button
                  key={arch}
                  type="button"
                  onClick={() => onArchetypeChange(arch)}
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold border cursor-pointer transition-colors ${
                    archetype === arch
                      ? 'bg-[#182232] border-[#0f172a] text-white'
                      : 'bg-[#f3efe6] border-[#d5cec0] text-[#424d61] hover:bg-[#e9e3d5]'
                  }`}
                >
                  {CHARACTER_PERSONAS[arch].personaName}
                </button>
              ))}
            </div>
          )}

          {showOwnerSwatches && (
            <div className="flex items-center gap-2 pt-0.5">
              <span className="text-[10.5px] font-bold text-[#64748b]">Màu chủ:</span>
              <div className="flex items-center gap-1.5">
                {PREVIEW_OWNER_SWATCHES.map((hex) => {
                  const active = previewColor === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Xem với màu người chơi ${hex}`}
                      onClick={() => setPreviewColor(hex)}
                      className={`h-5 w-5 rounded-full border-2 cursor-pointer transition-transform ${
                        active ? 'border-[#141c2b] scale-110 shadow-xs' : 'border-white shadow-2xs'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
