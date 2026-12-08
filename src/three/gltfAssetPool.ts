import * as THREE from 'three';
import type { GLTFLoader as GLTFLoaderType } from 'three/addons/loaders/GLTFLoader.js';

export const CHARACTER_CLIP_NAMES = [
  'idle_loop',
  'anticipation',
  'hop_takeoff',
  'hop_airborne',
  'hop_land',
  'corner_bank',
  'celebrate_short',
  'proud_gesture',
  'stressed_slump',
  'jailed_loop',
  'victory_dance',
  'defeat_slump',
] as const;

export type CharacterClipName = (typeof CHARACTER_CLIP_NAMES)[number];

export interface GltfAssetTemplate {
  readonly url: string;
  readonly scene: THREE.Group;
  readonly animations: THREE.AnimationClip[];
}

export interface GltfClonedInstance {
  readonly url: string;
  readonly scene: THREE.Object3D;
  readonly animations: THREE.AnimationClip[];
}

export interface GltfContractLimits {
  maxBones: number;
  maxTriangles: number;
  requiredClips: readonly string[];
}

export interface GltfContractValidationResult {
  valid: boolean;
  boneCount: number;
  triangleCount: number;
  missingClips: string[];
  issues: string[];
}

export interface GltfAssetPoolOptions {
  /** Custom loader injection for deterministic tests or offline bundling. */
  loadGltf?: (url: string) => Promise<GltfAssetTemplate>;
}

export interface GltfAssetPool {
  load: (
    url: string,
    contractLimits?: Partial<GltfContractLimits>
  ) => Promise<GltfAssetTemplate | null>;
  acquireClone: (
    url: string,
    contractLimits?: Partial<GltfContractLimits>
  ) => Promise<GltfClonedInstance | null>;
  getCachedSync: (url: string) => GltfAssetTemplate | null;
  dispose: () => void;
}

export const DEFAULT_CONTRACT_LIMITS: GltfContractLimits = {
  maxBones: 12,
  maxTriangles: 1800,
  requiredClips: CHARACTER_CLIP_NAMES,
};

export const CHARACTER_CONTRACT_LIMITS: GltfContractLimits = DEFAULT_CONTRACT_LIMITS;

export const TROPHY_PODIUM_CONTRACT_LIMITS: GltfContractLimits = {
  maxBones: 4,
  maxTriangles: 1200,
  requiredClips: ['podium_rise', 'trophy_idle'],
};

export const STATIC_LANDMARK_CONTRACT_LIMITS: GltfContractLimits = {
  maxBones: 0,
  maxTriangles: 900,
  requiredClips: [],
};

/**
 * Validates triangle budget, bone cap, and clip names for `.glb` assets
 * so low-end iGPU devices never receive oversized meshes or broken rigs.
 */
export function validateGltfAssetContract(
  scene: THREE.Object3D,
  animations: readonly THREE.AnimationClip[],
  limits: Partial<GltfContractLimits> = {}
): GltfContractValidationResult {
  const maxBones = limits.maxBones ?? DEFAULT_CONTRACT_LIMITS.maxBones;
  const maxTriangles = limits.maxTriangles ?? DEFAULT_CONTRACT_LIMITS.maxTriangles;
  const requiredClips = limits.requiredClips ?? DEFAULT_CONTRACT_LIMITS.requiredClips;

  let boneCount = 0;
  let triangleCount = 0;

  scene.traverse((obj) => {
    if ((obj as THREE.Bone).isBone || obj instanceof THREE.Bone) {
      boneCount += 1;
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const geo = mesh.geometry;
      if (geo.index) {
        triangleCount += Math.floor(geo.index.count / 3);
      } else {
        const pos = geo.getAttribute('position');
        if (pos) {
          triangleCount += Math.floor(pos.count / 3);
        }
      }
    }
  });

  const clipNames = new Set(animations.map((clip) => clip.name));
  const missingClips = requiredClips.filter((name) => !clipNames.has(name));
  const issues: string[] = [];

  if (boneCount > maxBones) {
    issues.push(`Bone count ${boneCount} exceeds limit ${maxBones}`);
  }
  if (triangleCount > maxTriangles) {
    issues.push(`Triangle count ${triangleCount} exceeds limit ${maxTriangles}`);
  }
  if (missingClips.length > 0) {
    issues.push(`Missing clips: ${missingClips.join(', ')}`);
  }

  return {
    valid: issues.length === 0,
    boneCount,
    triangleCount,
    missingClips,
    issues,
  };
}

/**
 * Backward-compatible alias enforcing `CHARACTER_CONTRACT_LIMITS` by default.
 */
export function validateCharacterGltfContract(
  scene: THREE.Object3D,
  animations: readonly THREE.AnimationClip[],
  limits: Partial<GltfContractLimits> = {}
): GltfContractValidationResult {
  return validateGltfAssetContract(scene, animations, {
    ...CHARACTER_CONTRACT_LIMITS,
    ...limits,
  });
}

/**
 * Marks cached GLTF template geometries and materials as `sharedStatic = true`
 * and normalizes PBR values for consistent lighting across WebGLRenderers.
 */
export function normalizeGltfTemplate(scene: THREE.Object3D): void {
  const clamp01 = (v: number): number =>
    Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5;

  const normalizeMat = (mat: THREE.Material) => {
    mat.userData = { ...mat.userData, sharedStatic: true };
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.roughness = clamp01(mat.roughness);
      mat.metalness = clamp01(mat.metalness);
      if (!Number.isFinite(mat.envMapIntensity)) {
        mat.envMapIntensity = 1.0;
      }
    }
  };

  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (mesh.geometry) {
      mesh.geometry.userData = { ...mesh.geometry.userData, sharedStatic: true };
    }
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach(normalizeMat);
    } else if (mesh.material) {
      normalizeMat(mesh.material);
    }
  });
}

function disposeUnsharedSubtreeResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry && !mesh.geometry.userData?.sharedStatic) {
      mesh.geometry.dispose();
    }
    const disposeMaterial = (material: THREE.Material) => {
      if (material.userData?.sharedStatic) return;
      const std = material as THREE.MeshStandardMaterial;
      if (std.map && !std.map.userData?.sharedStatic) std.map.dispose();
      if (std.normalMap && !std.normalMap.userData?.sharedStatic) std.normalMap.dispose();
      if (std.roughnessMap && !std.roughnessMap.userData?.sharedStatic) {
        std.roughnessMap.dispose();
      }
      if (std.emissiveMap && !std.emissiveMap.userData?.sharedStatic) {
        std.emissiveMap.dispose();
      }
      material.dispose();
    };
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach(disposeMaterial);
    } else if (mesh.material) {
      disposeMaterial(mesh.material);
    }
  });
}

function disposeTemplateResourcesForce(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry && !geos.has(mesh.geometry)) {
      geos.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const collectMat = (m: THREE.Material) => {
      if (mats.has(m)) return;
      mats.add(m);
      const std = m as THREE.MeshStandardMaterial;
      for (const tex of [std.map, std.normalMap, std.roughnessMap, std.emissiveMap]) {
        if (tex && !texs.has(tex)) {
          texs.add(tex);
          tex.dispose();
        }
      }
      m.dispose();
    };
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach(collectMat);
    } else if (mesh.material) {
      collectMat(mesh.material);
    }
  });
}

/**
 * In-memory GLTF template cache with concurrent request deduplication,
 * `SkeletonUtils.clone` instantiation, and graceful `null` fallback when assets are
 * absent or fail to load so procedural pawns stay usable immediately.
 */
export function createGltfAssetPool(options: GltfAssetPoolOptions = {}): GltfAssetPool {
  const cache = new Map<string, GltfAssetTemplate>();
  const inFlight = new Map<string, Promise<GltfAssetTemplate | null>>();
  let loaderInstance: GLTFLoaderType | null = null;
  let cloneSkeletonFn: ((src: THREE.Object3D) => THREE.Object3D) | null = null;
  let disposed = false;

  const loadViaGltfLoader = async (url: string): Promise<GltfAssetTemplate> => {
    if (!loaderInstance) {
      const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
      loaderInstance = new GLTFLoader();
    }
    const gltf = await loaderInstance.loadAsync(url);
    return {
      url,
      scene: gltf.scene,
      animations: gltf.animations ?? [],
    };
  };

  const ensureCloneSkeleton = async (): Promise<(src: THREE.Object3D) => THREE.Object3D> => {
    if (!cloneSkeletonFn) {
      const { clone } = await import('three/addons/utils/SkeletonUtils.js');
      cloneSkeletonFn = clone;
    }
    return cloneSkeletonFn;
  };

  const rawLoader = options.loadGltf ?? loadViaGltfLoader;
  const warnedInvalidUrls = new Set<string>();

  const satisfiesContract = (
    url: string,
    template: GltfAssetTemplate,
    contractLimits?: Partial<GltfContractLimits>
  ): boolean => {
    if (!contractLimits) return true;
    const res = validateGltfAssetContract(
      template.scene,
      template.animations,
      contractLimits
    );
    if (!res.valid && !warnedInvalidUrls.has(url)) {
      warnedInvalidUrls.add(url);
      console.warn(`[gltfAssetPool] Rejected ${url}: ${res.issues.join('; ')}`);
    }
    return res.valid;
  };

  const load = (
    url: string,
    contractLimits?: Partial<GltfContractLimits>
  ): Promise<GltfAssetTemplate | null> => {
    if (disposed) return Promise.resolve(null);
    const cached = cache.get(url);
    if (cached) {
      return Promise.resolve(
        satisfiesContract(url, cached, contractLimits) ? cached : null
      );
    }

    let promise = inFlight.get(url);
    if (!promise) {
      promise = rawLoader(url)
        .then((template) => {
          inFlight.delete(url);
          if (disposed) {
            disposeUnsharedSubtreeResources(template.scene);
            return null;
          }
          normalizeGltfTemplate(template.scene);
          cache.set(url, template);
          return template;
        })
        .catch(() => {
          inFlight.delete(url);
          return null;
        });

      inFlight.set(url, promise);
    }

    if (!contractLimits) return promise;
    return promise.then((template) => {
      if (!template) return null;
      return satisfiesContract(url, template, contractLimits) ? template : null;
    });
  };

  const acquireClone = async (
    url: string,
    contractLimits?: Partial<GltfContractLimits>
  ): Promise<GltfClonedInstance | null> => {
    const [template, cloneFn] = await Promise.all([
      load(url, contractLimits),
      ensureCloneSkeleton(),
    ]);
    if (!template || disposed) return null;
    try {
      return {
        url: template.url,
        scene: cloneFn(template.scene),
        animations: template.animations,
      };
    } catch {
      return null;
    }
  };

  const getCachedSync = (url: string): GltfAssetTemplate | null => {
    if (disposed) return null;
    return cache.get(url) ?? null;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const template of cache.values()) {
      disposeTemplateResourcesForce(template.scene);
    }
    cache.clear();
    inFlight.clear();
    warnedInvalidUrls.clear();
    loaderInstance = null;
  };

  return {
    load,
    acquireClone,
    getCachedSync,
    dispose,
  };
}

let sharedSingletonPoolRaw: GltfAssetPool | null = null;
let sharedSingletonPoolFacade: GltfAssetPool | null = null;

/**
 * Returns a single shared GLTF template pool across the main board and Shop preview
 * stages. Its `.dispose()` is a safe no-op so unmounting one canvas never breaks
 * cached templates in another canvas.
 */
export function getSharedGltfAssetPool(): GltfAssetPool {
  if (!sharedSingletonPoolRaw || !sharedSingletonPoolFacade) {
    const raw = createGltfAssetPool();
    sharedSingletonPoolRaw = raw;
    sharedSingletonPoolFacade = {
      load: raw.load,
      acquireClone: raw.acquireClone,
      getCachedSync: raw.getCachedSync,
      dispose: () => {
        // Shared template cache persists across canvas mount/unmount boundaries.
      },
    };
  }
  return sharedSingletonPoolFacade;
}

/**
 * Explicitly tears down the shared GLTF template singleton (used by tests or full app teardown).
 */
export function disposeSharedGltfAssetPool(): void {
  sharedSingletonPoolRaw?.dispose();
  sharedSingletonPoolRaw = null;
  sharedSingletonPoolFacade = null;
}
