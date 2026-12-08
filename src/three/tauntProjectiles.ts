import * as THREE from 'three';
import { BoardTauntKind } from '../game/onlineTypes';
import { GraphicsQualityTier } from '../game/types';
import {
  AnimationDirector,
  createManagedGsapTimeline,
  ManagedVisualTimeline,
} from './animationDirector';
import { mergeGroupMeshesByMaterial } from './models';

export const POOL_TAUNT_SLOTS = 4;

const TILE_SURFACE_Y = 0.44;
const PROJ_BASE_SCALE = 1.32;
const TAUNT_KINDS: ReadonlyArray<BoardTauntKind> = [
  'slipper',
  'tomato',
  'confetti',
  'cash_stack',
];

const IMPACT_RING_COLORS: Record<BoardTauntKind, number> = {
  slipper: 0x0284c7,
  tomato: 0xdc2626,
  confetti: 0xf59e0b,
  cash_stack: 0x10b981,
};

export interface CreateTauntProjectilePoolOptions {
  scene: THREE.Scene;
  director: AnimationDirector;
  getQualityTier: () => GraphicsQualityTier;
  getReducedMotion: () => boolean;
}

export interface TauntProjectilePool {
  playTaunt(
    kind: BoardTauntKind,
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    onImpact?: () => void
  ): void;
  cancelAll(): void;
  dispose(): void;
  getActiveSlotCount(): number;
}

interface TauntSlot {
  root: THREE.Group;
  variantGroups: Record<BoardTauntKind, THREE.Group>;
  projGroups: Record<BoardTauntKind, THREE.Group>;
  tomatoBurstGroup: THREE.Group;
  tomatoDrops: THREE.Mesh[];
  tomatoSplatMesh: THREE.Mesh;
  confettiBurstGroup: THREE.Group;
  confettiChips: THREE.Mesh[];
  cashBurstGroup: THREE.Group;
  cashBills: THREE.Mesh[];
  impactRingMesh: THREE.Mesh;
  impactRingMat: THREE.MeshBasicMaterial;
  active: boolean;
  runToken: number;
  timeline: ManagedVisualTimeline | null;
  animProxy: { flight: number; impact: number; blink: number };
}

function addStaticMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

/**
 * Pre-allocated 4-slot 3D Board Taunt Projectile Pool (`slipper`, `tomato`, `confetti`, `cash_stack`).
 * Allocates all shared geometries, materials, and mesh slots once at init for 0-alloc gameplay.
 */
export function createTauntProjectilePool(
  options: CreateTauntProjectilePoolOptions
): TauntProjectilePool {
  const { scene, director, getQualityTier, getReducedMotion } = options;

  let disposed = false;
  let cursor = 0;
  const createdGeos: THREE.BufferGeometry[] = [];
  const createdMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    createdGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    createdMats.push(m);
    return m;
  };

  // Shared geometries & materials for the 4 BoardTauntKind variants
  // Build pre-merged prototype slices once so all 4 slots share identical batched BufferGeometries
  const buildMergedSlices = (
    populate: (proto: THREE.Group) => THREE.BufferGeometry[]
  ): Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> => {
    const proto = new THREE.Group();
    const tempGeos = populate(proto);
    mergeGroupMeshesByMaterial(proto, undefined, { bakeSingleMeshes: true });
    const slices: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
    proto.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !Array.isArray(obj.material) && obj.geometry) {
        trackGeo(obj.geometry);
        slices.push({ geo: obj.geometry, mat: obj.material });
      }
    });
    for (const tg of tempGeos) {
      if (!slices.some((s) => s.geo === tg)) {
        tg.dispose();
      }
    }
    return slices;
  };

  // 1. Slipper (Dép tổ ong xanh cổ điển)
  const slipperSoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.58,
      metalness: 0.05,
    })
  );
  const slipperStrapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.5,
      metalness: 0.05,
    })
  );
  const slipperHoleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0c4a6e,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const slipperSlices = buildMergedSlices((proto) => {
    const slipperSoleGeo = new THREE.BoxGeometry(0.32, 0.055, 0.4);
    const slipperCapGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.055, 10);
    const slipperStrapGeo = new THREE.TorusGeometry(0.145, 0.042, 6, 10, Math.PI);
    const slipperHoleGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.024, 6);
    addStaticMesh(proto, slipperSoleGeo, slipperSoleMat);
    const toeCap = addStaticMesh(proto, slipperCapGeo, slipperSoleMat);
    toeCap.position.set(0, 0, 0.2);
    const heelCap = addStaticMesh(proto, slipperCapGeo, slipperSoleMat);
    heelCap.position.set(0, 0, -0.2);
    const strap = addStaticMesh(proto, slipperStrapGeo, slipperStrapMat);
    strap.position.set(0, 0.02, 0.04);
    strap.scale.set(1.02, 0.72, 2.0);
    for (const [hx, hz] of [
      [-0.055, -0.02],
      [0.055, -0.02],
      [-0.055, 0.09],
      [0.055, 0.09],
    ] as const) {
      const hole = addStaticMesh(proto, slipperHoleGeo, slipperHoleMat);
      hole.position.set(hx, 0.132, hz);
    }
    return [slipperSoleGeo, slipperCapGeo, slipperStrapGeo, slipperHoleGeo];
  });

  // 2. Tomato (Cà chua + giọt vỡ + vệt nước bẹp)
  const tomatoDropGeo = trackGeo(new THREE.SphereGeometry(0.065, 6, 5));
  const tomatoSplatGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 0.028, 12));
  const tomatoSplatMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.25,
      metalness: 0.02,
    })
  );
  const tomatoRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.34,
      metalness: 0.05,
    })
  );
  const tomatoGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      roughness: 0.6,
      metalness: 0.04,
    })
  );
  const tomatoSlices = buildMergedSlices((proto) => {
    const tomatoBodyGeo = new THREE.SphereGeometry(0.22, 10, 8);
    const tomatoCalyxGeo = new THREE.ConeGeometry(0.09, 0.06, 5);
    const tomatoStemGeo = new THREE.CylinderGeometry(0.018, 0.024, 0.09, 5);
    const tomatoBody = addStaticMesh(proto, tomatoBodyGeo, tomatoRedMat);
    tomatoBody.scale.set(1, 0.82, 1);
    const calyx = addStaticMesh(proto, tomatoCalyxGeo, tomatoGreenMat);
    calyx.position.set(0, 0.18, 0);
    calyx.rotation.x = Math.PI;
    const stem = addStaticMesh(proto, tomatoStemGeo, tomatoGreenMat);
    stem.position.set(0, 0.23, 0);
    return [tomatoBodyGeo, tomatoCalyxGeo, tomatoStemGeo];
  });

  // 3. Confetti (Pháo giấy + mảnh sắc màu)
  const confettiConeGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.36, 8));
  const confettiChipGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.02, 0.07));
  const confettiConeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      metalness: 0.25,
    })
  );
  const confettiChipMats = [0xf43f5e, 0x38bdf8, 0xfacc15, 0x4ade80].map((hex) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        roughness: 0.42,
        metalness: 0.1,
      })
    )
  );

  // 4. Cash Stack (Cọc tiền buộc đai vàng)
  const cashGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      roughness: 0.48,
      metalness: 0.08,
    })
  );
  const cashDarkGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.55,
      metalness: 0.05,
    })
  );
  const cashBandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.28,
      metalness: 0.45,
    })
  );
  const cashBurstBillGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.014, 0.1));
  const impactRingGeo = trackGeo(new THREE.RingGeometry(0.18, 0.34, 20));
  impactRingGeo.rotateX(-Math.PI / 2);
  const cashSlices = buildMergedSlices((proto) => {
    const cashBlockGeo = new THREE.BoxGeometry(0.42, 0.14, 0.24);
    const cashBandGeo = new THREE.BoxGeometry(0.11, 0.152, 0.25);
    const cashTopBillGeo = new THREE.BoxGeometry(0.4, 0.018, 0.22);
    addStaticMesh(proto, cashBlockGeo, cashGreenMat);
    addStaticMesh(proto, cashBandGeo, cashBandMat);
    const topBillA = addStaticMesh(proto, cashTopBillGeo, cashDarkGreenMat);
    topBillA.position.set(0, 0.082, 0);
    topBillA.rotation.y = 0.13;
    const topBillB = addStaticMesh(proto, cashTopBillGeo, cashGreenMat);
    topBillB.position.set(0, 0.095, 0);
    topBillB.rotation.y = -0.11;
    return [cashBlockGeo, cashBandGeo, cashTopBillGeo];
  });

  const buildSlot = (): TauntSlot => {
    const root = new THREE.Group();
    root.visible = false;
    scene.add(root);

    // Slipper variant (3 merged meshes sharing cached prototype geometries)
    const slipperGroup = new THREE.Group();
    slipperGroup.visible = false;
    const slipperProj = new THREE.Group();
    for (const s of slipperSlices) {
      addStaticMesh(slipperProj, s.geo, s.mat);
    }
    slipperGroup.add(slipperProj);
    root.add(slipperGroup);

    // Tomato variant (2 merged meshes sharing cached prototype geometries)
    const tomatoGroup = new THREE.Group();
    tomatoGroup.visible = false;
    const tomatoProj = new THREE.Group();
    for (const s of tomatoSlices) {
      addStaticMesh(tomatoProj, s.geo, s.mat);
    }
    tomatoGroup.add(tomatoProj);

    const tomatoBurstGroup = new THREE.Group();
    tomatoBurstGroup.visible = false;
    const tomatoDrops: THREE.Mesh[] = [];
    for (let d = 0; d < 4; d++) {
      const drop = addStaticMesh(tomatoBurstGroup, tomatoDropGeo, tomatoRedMat);
      tomatoDrops.push(drop);
    }
    const tomatoSplatMesh = addStaticMesh(tomatoBurstGroup, tomatoSplatGeo, tomatoSplatMat);
    tomatoSplatMesh.position.set(0, -0.18, 0);
    tomatoGroup.add(tomatoBurstGroup);
    root.add(tomatoGroup);

    // Confetti variant
    const confettiGroup = new THREE.Group();
    confettiGroup.visible = false;
    const confettiProj = new THREE.Group();
    const cone = addStaticMesh(confettiProj, confettiConeGeo, confettiConeMat);
    cone.rotation.x = Math.PI;
    confettiGroup.add(confettiProj);

    const confettiBurstGroup = new THREE.Group();
    confettiBurstGroup.visible = false;
    const confettiChips: THREE.Mesh[] = [];
    for (let c = 0; c < 6; c++) {
      const chip = addStaticMesh(
        confettiBurstGroup,
        confettiChipGeo,
        confettiChipMats[c % confettiChipMats.length]
      );
      confettiChips.push(chip);
    }
    confettiGroup.add(confettiBurstGroup);
    root.add(confettiGroup);

    // Cash Stack variant (3 merged meshes sharing cached prototype geometries)
    const cashGroup = new THREE.Group();
    cashGroup.visible = false;
    const cashProj = new THREE.Group();
    for (const s of cashSlices) {
      addStaticMesh(cashProj, s.geo, s.mat);
    }
    cashGroup.add(cashProj);

    const cashBurstGroup = new THREE.Group();
    cashBurstGroup.visible = false;
    const cashBills: THREE.Mesh[] = [];
    for (let b = 0; b < 4; b++) {
      const bill = addStaticMesh(
        cashBurstGroup,
        cashBurstBillGeo,
        b === 0 ? cashBandMat : cashGreenMat
      );
      cashBills.push(bill);
    }
    cashGroup.add(cashBurstGroup);
    root.add(cashGroup);

    // Impact Ring (child index 4 so variantGroups remain indices 0..3)
    const impactRingMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const impactRingMesh = addStaticMesh(root, impactRingGeo, impactRingMat);
    impactRingMesh.visible = false;
    impactRingMesh.renderOrder = 5;

    return {
      root,
      variantGroups: {
        slipper: slipperGroup,
        tomato: tomatoGroup,
        confetti: confettiGroup,
        cash_stack: cashGroup,
      },
      projGroups: {
        slipper: slipperProj,
        tomato: tomatoProj,
        confetti: confettiProj,
        cash_stack: cashProj,
      },
      tomatoBurstGroup,
      tomatoDrops,
      tomatoSplatMesh,
      confettiBurstGroup,
      confettiChips,
      cashBurstGroup,
      cashBills,
      impactRingMesh,
      impactRingMat,
      active: false,
      runToken: 0,
      timeline: null,
      animProxy: { flight: 0, impact: 0, blink: 0 },
    };
  };

  const slots: TauntSlot[] = Array.from({ length: POOL_TAUNT_SLOTS }, buildSlot);

  const resetSlot = (slot: TauntSlot): void => {
    slot.active = false;
    slot.root.visible = false;
    slot.root.position.set(0, 0, 0);
    slot.root.rotation.set(0, 0, 0);
    slot.root.scale.setScalar(1);

    for (const kind of TAUNT_KINDS) {
      const vg = slot.variantGroups[kind];
      vg.visible = false;
      const pg = slot.projGroups[kind];
      pg.visible = true;
      pg.position.set(0, 0, 0);
      pg.rotation.set(0, 0, 0);
      pg.scale.setScalar(1);
    }

    slot.tomatoBurstGroup.visible = false;
    for (const drop of slot.tomatoDrops) {
      drop.position.set(0, 0, 0);
      drop.scale.setScalar(1);
    }
    slot.tomatoSplatMesh.position.set(0, -0.18, 0);
    slot.tomatoSplatMesh.scale.setScalar(0.2);

    slot.confettiBurstGroup.visible = false;
    for (let i = 0; i < slot.confettiChips.length; i++) {
      const chip = slot.confettiChips[i];
      chip.visible = true;
      chip.position.set(0, 0.18, 0);
      chip.rotation.set(0, i * 0.8, 0);
      chip.scale.setScalar(1);
    }

    slot.cashBurstGroup.visible = false;
    for (let i = 0; i < slot.cashBills.length; i++) {
      const bill = slot.cashBills[i];
      bill.position.set(0, 0.08, 0);
      bill.rotation.set(0, i * 0.7, 0);
      bill.scale.setScalar(1);
    }

    slot.impactRingMesh.visible = false;
    slot.impactRingMesh.position.set(0, 0, 0);
    slot.impactRingMesh.scale.setScalar(1);
    slot.impactRingMat.opacity = 0;
  };

  const claimSlotIndex = (): number => {
    for (let offset = 0; offset < POOL_TAUNT_SLOTS; offset++) {
      const idx = (cursor + offset) % POOL_TAUNT_SLOTS;
      if (!slots[idx].active) {
        cursor = (idx + 1) % POOL_TAUNT_SLOTS;
        return idx;
      }
    }
    const evicted = cursor;
    cursor = (cursor + 1) % POOL_TAUNT_SLOTS;
    return evicted;
  };

  const playTaunt = (
    kind: BoardTauntKind,
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    onImpact?: () => void
  ): void => {
    if (disposed) return;
    if (!Object.prototype.hasOwnProperty.call(slots[0].variantGroups, kind)) {
      return;
    }
    if (
      !Number.isFinite(fromX) ||
      !Number.isFinite(fromZ) ||
      !Number.isFinite(toX) ||
      !Number.isFinite(toZ)
    ) {
      return;
    }

    const slotIdx = claimSlotIndex();
    const slot = slots[slotIdx];
    slot.runToken += 1;
    const myToken = slot.runToken;

    if (slot.timeline) {
      slot.timeline.cancel();
      slot.timeline = null;
    }

    resetSlot(slot);
    slot.active = true;
    slot.root.visible = true;
    slot.variantGroups[kind].visible = true;
    slot.animProxy.flight = 0;
    slot.animProxy.impact = 0;
    slot.animProxy.blink = 0;

    const reduced = getReducedMotion();
    const tier = getQualityTier();
    const activeVariant = slot.variantGroups[kind];
    const activeProj = slot.projGroups[kind];
    activeProj.scale.setScalar(PROJ_BASE_SCALE);

    let impactNotified = false;
    const fireImpactOnce = (): void => {
      if (impactNotified || slot.runToken !== myToken) return;
      impactNotified = true;
      onImpact?.();
    };

    const finishSlot = (): void => {
      if (slot.runToken !== myToken) return;
      slot.timeline = null;
      resetSlot(slot);
    };

    if (reduced) {
      slot.root.position.set(toX, TILE_SURFACE_Y + 0.55, toZ);
      slot.root.rotation.set(0, 0, 0);
      slot.root.scale.setScalar(1);
      fireImpactOnce();

      const tl = createManagedGsapTimeline({
        id: `taunt:slot:${slotIdx}`,
        category: 'event',
        blocksIdleSleep: true,
        build: (g) => {
          g.to(
            slot.animProxy,
            {
              blink: 1,
              duration: 0.25,
              ease: 'none',
              onUpdate: () => {
                const u = slot.animProxy.blink;
                activeVariant.visible = u < 0.35 || u > 0.58;
              },
            },
            0
          );
        },
        onComplete: finishSlot,
        onCancel: finishSlot,
      });
      slot.timeline = tl;
      director.register(tl, 'cancel');
      return;
    }

    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const dist = Math.hypot(dx, dz);
    const yaw = dist > 1e-4 ? Math.atan2(dx, dz) : 0;
    const arcHeight = Math.min(3.5, Math.max(1.5, 1.4 + dist * 0.15));

    slot.root.position.set(fromX, TILE_SURFACE_Y + 0.52, fromZ);
    slot.root.rotation.set(0, yaw, 0);

    const confettiChipCount = tier === 'low' ? 3 : slot.confettiChips.length;
    if (kind === 'confetti') {
      slot.confettiBurstGroup.visible = true;
      for (let i = 0; i < slot.confettiChips.length; i++) {
        slot.confettiChips[i].visible = i < confettiChipCount;
      }
    }

    const tl = createManagedGsapTimeline({
      id: `taunt:slot:${slotIdx}`,
      category: 'event',
      blocksIdleSleep: true,
      build: (g) => {
        g.to(
          slot.animProxy,
          {
            flight: 1,
            duration: 0.52,
            ease: 'none',
            onUpdate: () => {
              const u = slot.animProxy.flight;
              const x = fromX + dx * u;
              const z = fromZ + dz * u;
              const y =
                TILE_SURFACE_Y +
                0.52 * (1 - u) +
                0.24 * u +
                Math.sin(u * Math.PI) * arcHeight;
              slot.root.position.set(x, y, z);

              if (kind === 'slipper') {
                activeProj.rotation.set(
                  u * Math.PI * 3.5,
                  0,
                  Math.sin(u * Math.PI * 2) * 0.25
                );
              } else if (kind === 'tomato') {
                activeProj.rotation.set(u * Math.PI * 2, 0, 0);
              } else if (kind === 'confetti') {
                activeProj.rotation.set(-0.35 + u * 0.7, 0, u * Math.PI * 1.5);
                for (let i = 0; i < slot.confettiChips.length; i++) {
                  const chip = slot.confettiChips[i];
                  if (!chip.visible) continue;
                  const a = (i / confettiChipCount) * Math.PI * 2;
                  const r = 0.06 + u * 0.16;
                  chip.position.set(
                    Math.cos(a) * r,
                    0.2 + u * 0.14,
                    Math.sin(a) * r
                  );
                  chip.rotation.set(u * 4 + i, a, u * 3);
                }
              } else {
                activeProj.rotation.set(
                  0,
                  u * Math.PI * 4,
                  Math.sin(u * Math.PI * 3) * 0.18
                );
              }
            },
          },
          0
        );

        g.to(
          slot.animProxy,
          {
            impact: 1,
            duration: 0.24,
            ease: 'power2.out',
            onStart: () => {
              fireImpactOnce();
            },
            onUpdate: () => {
              fireImpactOnce();
              const b = slot.animProxy.impact;
              const bounceY = Math.sin(b * Math.PI) * 0.28;
              slot.root.position.set(toX, TILE_SURFACE_Y + 0.24 + bounceY, toZ);

              // Shockwave ring flush on tile surface
              slot.impactRingMesh.visible = true;
              slot.impactRingMat.color.setHex(IMPACT_RING_COLORS[kind]);
              slot.impactRingMat.opacity = Math.max(0, 0.85 * (1 - b));
              slot.impactRingMesh.position.set(0, -0.21 - bounceY, 0);
              slot.impactRingMesh.scale.setScalar(0.85 + b * 2.4);

              if (kind === 'slipper') {
                activeProj.rotation.set(Math.PI * 3.5 + b * 0.6, 0, 0);
                const s = 1 + Math.sin(b * Math.PI) * 0.12;
                activeProj.scale.set(
                  PROJ_BASE_SCALE * s,
                  PROJ_BASE_SCALE * Math.max(0.85, 1 - Math.sin(b * Math.PI) * 0.12),
                  PROJ_BASE_SCALE * s
                );
              } else if (kind === 'tomato') {
                activeProj.scale.set(
                  PROJ_BASE_SCALE * (1 + b * 0.45),
                  PROJ_BASE_SCALE * Math.max(0.28, 1 - b * 0.72),
                  PROJ_BASE_SCALE * (1 + b * 0.45)
                );
                if (tier !== 'low') {
                  slot.tomatoBurstGroup.visible = true;
                  slot.tomatoSplatMesh.position.set(0, -0.2 - bounceY, 0);
                  slot.tomatoSplatMesh.scale.setScalar(0.45 + b * 0.85);
                  for (let d = 0; d < slot.tomatoDrops.length; d++) {
                    const drop = slot.tomatoDrops[d];
                    const a = (d / slot.tomatoDrops.length) * Math.PI * 2 + 0.35;
                    const radius = 0.18 + b * 0.48;
                    drop.position.set(
                      Math.cos(a) * radius,
                      0.06 + Math.sin(b * Math.PI) * 0.24,
                      Math.sin(a) * radius
                    );
                    drop.scale.setScalar(Math.max(0.35, 1 - b * 0.55));
                  }
                }
              } else if (kind === 'confetti') {
                activeProj.scale.setScalar(PROJ_BASE_SCALE * Math.max(0.4, 1 - b * 0.45));
                for (let i = 0; i < slot.confettiChips.length; i++) {
                  const chip = slot.confettiChips[i];
                  if (!chip.visible) continue;
                  const a = (i / confettiChipCount) * Math.PI * 2;
                  const r = 0.24 + b * 0.62;
                  chip.position.set(
                    Math.cos(a) * r,
                    0.26 + Math.sin(b * Math.PI) * 0.52 - b * 0.12,
                    Math.sin(a) * r
                  );
                  chip.rotation.set(4 + b * 6 + i, a + b * 2, 3 + b * 5);
                }
              } else {
                const s = 1 + Math.sin(b * Math.PI) * 0.16;
                activeProj.scale.setScalar(PROJ_BASE_SCALE * s);
                if (tier !== 'low') {
                  slot.cashBurstGroup.visible = true;
                  for (let i = 0; i < slot.cashBills.length; i++) {
                    const bill = slot.cashBills[i];
                    const a = (i / slot.cashBills.length) * Math.PI * 2 + 0.4;
                    const r = 0.18 + b * 0.48;
                    bill.position.set(
                      Math.cos(a) * r,
                      0.14 + Math.sin(b * Math.PI) * 0.38 - b * 0.08,
                      Math.sin(a) * r
                    );
                    bill.rotation.set(b * 3 + i, a + b * 2.5, b * 2.4);
                    bill.scale.setScalar(Math.max(0.45, 1 - b * 0.45));
                  }
                }
              }
            },
          },
          0.52
        );
      },
      onComplete: finishSlot,
      onCancel: finishSlot,
    });
    slot.timeline = tl;
    director.register(tl, 'cancel');
  };

  const cancelAll = (): void => {
    for (const slot of slots) {
      slot.runToken += 1;
      const tl = slot.timeline;
      slot.timeline = null;
      if (tl) {
        tl.cancel();
      }
      resetSlot(slot);
    }
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    cancelAll();
    for (const slot of slots) {
      scene.remove(slot.root);
    }
    for (const g of createdGeos) g.dispose();
    for (const m of createdMats) m.dispose();
  };

  const getActiveSlotCount = (): number => {
    let count = 0;
    for (const slot of slots) {
      if (slot.active) count += 1;
    }
    return count;
  };

  return {
    playTaunt,
    cancelAll,
    dispose,
    getActiveSlotCount,
  };
}
