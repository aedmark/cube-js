import { RAGDOLL_JOINTS, createRagdollSkeleton } from '../ragdoll.mjs';
import {
  HALF,
  PENDULUM_LIMB_HORIZONTAL,
  PENDULUM_LIMB_STANDING,
  PENDULUM_SPLIT_PULL,
  PENDULUM_SUSPEND_Y,
  TRAP_CUTSCENE_TIMING,
  VORTEX_IMPALE_TIMES,
  clamp01,
  lerp,
  makeDropletSpriteMap,
  makeFabricMaps,
  makeFlameSpriteMap,
  makeSmokeSpriteMap,
  smooth01
} from './shared.mjs';

const PENDULUM_GRAPPLE_JOINTS = Object.freeze([
  RAGDOLL_JOINTS[0].pos, // pelvis
  RAGDOLL_JOINTS[1].pos, // spine
  RAGDOLL_JOINTS[2].pos, // chest
  RAGDOLL_JOINTS[3].pos, // head
  RAGDOLL_JOINTS[4].pos, // lShoulder
  Object.freeze([-0.72, 3.85, 0.55]), // lElbow
  PENDULUM_LIMB_STANDING[0], // lHand
  RAGDOLL_JOINTS[7].pos, // rShoulder
  Object.freeze([0.72, 3.85, 0.55]), // rElbow
  PENDULUM_LIMB_STANDING[1], // rHand
  RAGDOLL_JOINTS[10].pos, // lHip
  Object.freeze([-0.32, 1.50, 0.32]), // lKnee
  PENDULUM_LIMB_STANDING[2], // lFoot
  RAGDOLL_JOINTS[13].pos, // rHip
  Object.freeze([0.32, 1.50, 0.32]), // rKnee
  PENDULUM_LIMB_STANDING[3] // rFoot
]);

const HOOK_GRAPPLE_JOINTS = Object.freeze([
  RAGDOLL_JOINTS[0].pos, // pelvis
  RAGDOLL_JOINTS[1].pos, // spine
  RAGDOLL_JOINTS[2].pos, // chest
  RAGDOLL_JOINTS[3].pos, // head
  RAGDOLL_JOINTS[4].pos, // lShoulder
  Object.freeze([-0.74, 3.65, 0.45]), // lElbow
  Object.freeze([-0.62, 4.10, 0.95]), // lHand
  RAGDOLL_JOINTS[7].pos, // rShoulder
  Object.freeze([0.74, 3.65, 0.45]), // rElbow
  Object.freeze([0.62, 4.10, 0.95]), // rHand
  RAGDOLL_JOINTS[10].pos, // lHip
  Object.freeze([-0.32, 1.50, 0.30]), // lKnee
  Object.freeze([-0.34, 0.28, 0.48]), // lFoot
  RAGDOLL_JOINTS[13].pos, // rHip
  Object.freeze([0.32, 1.50, 0.30]), // rKnee
  Object.freeze([0.34, 0.28, 0.48]) // rFoot
]);

const VORTEX_GRAPPLE_JOINTS = Object.freeze([
  RAGDOLL_JOINTS[0].pos, // pelvis
  RAGDOLL_JOINTS[1].pos, // spine
  RAGDOLL_JOINTS[2].pos, // chest
  RAGDOLL_JOINTS[3].pos, // head
  RAGDOLL_JOINTS[4].pos, // lShoulder
  Object.freeze([-0.82, 3.75, 0.35]), // lElbow
  Object.freeze([-0.88, 3.60, 0.78]), // lHand
  RAGDOLL_JOINTS[7].pos, // rShoulder
  Object.freeze([0.82, 3.75, 0.35]), // rElbow
  Object.freeze([0.88, 3.60, 0.78]), // rHand
  RAGDOLL_JOINTS[10].pos, // lHip
  Object.freeze([-0.32, 1.50, 0.28]), // lKnee
  Object.freeze([-0.34, 0.28, 0.45]), // lFoot
  RAGDOLL_JOINTS[13].pos, // rHip
  Object.freeze([0.32, 1.50, 0.28]), // rKnee
  Object.freeze([0.34, 0.28, 0.45]) // rFoot
]);

const PENDULUM_HORIZ_JOINTS = Object.freeze([
  Object.freeze([0, PENDULUM_SUSPEND_Y, 0.35]), // pelvis
  Object.freeze([0, PENDULUM_SUSPEND_Y, -0.30]), // spine
  Object.freeze([0, PENDULUM_SUSPEND_Y, -1.05]), // chest
  Object.freeze([0, PENDULUM_SUSPEND_Y, -1.95]), // head
  Object.freeze([-0.64, PENDULUM_SUSPEND_Y, -1.08]), // lShoulder
  Object.freeze([-1.08, PENDULUM_SUSPEND_Y, -1.78]), // lElbow
  PENDULUM_LIMB_HORIZONTAL[0], // lHand
  Object.freeze([0.64, PENDULUM_SUSPEND_Y, -1.08]), // rShoulder
  Object.freeze([1.08, PENDULUM_SUSPEND_Y, -1.78]), // rElbow
  PENDULUM_LIMB_HORIZONTAL[1], // rHand
  Object.freeze([-0.27, PENDULUM_SUSPEND_Y, 0.48]), // lHip
  Object.freeze([-0.62, PENDULUM_SUSPEND_Y, 1.64]), // lKnee
  PENDULUM_LIMB_HORIZONTAL[2], // lFoot
  Object.freeze([0.27, PENDULUM_SUSPEND_Y, 0.48]), // rHip
  Object.freeze([0.62, PENDULUM_SUSPEND_Y, 1.64]), // rKnee
  PENDULUM_LIMB_HORIZONTAL[3] // rFoot
]);

export function createFallenFigure(T) {
  const group = new T.Group();
  group.name = 'Fallen explorer';
  group.visible = false;

  const ragdoll = createRagdollSkeleton();
  const { bumpMap, roughnessMap } = makeFabricMaps(T);
  const suitMat = new T.MeshStandardMaterial({
    color: '#353f48',
    metalness: 0.14,
    roughness: 0.80,
    bumpMap,
    bumpScale: 0.015,
    roughnessMap
  });
  const trimMat = new T.MeshStandardMaterial({
    color: '#6e808d',
    metalness: 0.22,
    roughness: 0.62,
    bumpMap,
    bumpScale: 0.01
  });
  const undershirtMat = new T.MeshStandardMaterial({
    color: '#1b2126',
    metalness: 0.08,
    roughness: 0.88
  });
  const strapMat = new T.MeshStandardMaterial({
    color: '#1c1e22',
    metalness: 0.24,
    roughness: 0.64
  });
  const metalMat = new T.MeshStandardMaterial({
    color: '#9aa8b4',
    metalness: 0.84,
    roughness: 0.28
  });
  const skinMat = new T.MeshStandardMaterial({
    color: '#a98a78',
    metalness: 0.04,
    roughness: 0.72
  });
  const hairMat = new T.MeshStandardMaterial({
    color: '#201c1a',
    metalness: 0.05,
    roughness: 0.88
  });
  const boneMat = new T.MeshStandardMaterial({
    color: '#ded6c4',
    emissive: new T.Color('#42c822'),
    emissiveIntensity: 0,
    metalness: 0.06,
    roughness: 0.62
  });
  const socketMat = new T.MeshStandardMaterial({
    color: '#121010',
    metalness: 0.02,
    roughness: 0.94
  });

  const fleshMeshes = [];
  const boneGroups = [];
  const makeMesh = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    fleshMeshes.push(mesh);
    return mesh;
  };
  const makeBoneGroup = (parent) => {
    const bg = new T.Group();
    bg.visible = false;
    parent.add(bg);
    boneGroups.push(bg);
    return bg;
  };
  const makeBone = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Articulated segments aligned directly to the live Verlet ragdoll joints
  const pelvisSeg = new T.Group();
  makeMesh(pelvisSeg, new T.BoxGeometry(0.92, 0.44, 0.52), suitMat, 0, 0.06, 0);
  makeMesh(pelvisSeg, new T.BoxGeometry(0.97, 0.14, 0.56), strapMat, 0, 0.22, 0);
  makeMesh(pelvisSeg, new T.BoxGeometry(0.18, 0.16, 0.06), metalMat, 0, 0.22, 0.28);
  makeMesh(pelvisSeg, new T.BoxGeometry(0.16, 0.22, 0.12), trimMat, 0.46, 0.12, 0.10);
  {
    const b = makeBoneGroup(pelvisSeg);
    makeBone(b, new T.BoxGeometry(0.22, 0.26, 0.16), boneMat, 0, 0.06, -0.09); // sacrum
    const wingL = makeBone(b, new T.BoxGeometry(0.32, 0.28, 0.10), boneMat, -0.26, 0.10, 0, 0, 0.35, -0.22);
    wingL.scale.set(1, 1, 0.9);
    const wingR = makeBone(b, new T.BoxGeometry(0.32, 0.28, 0.10), boneMat, 0.26, 0.10, 0, 0, -0.35, 0.22);
    wingR.scale.set(1, 1, 0.9);
    makeBone(b, new T.TorusGeometry(0.20, 0.048, 6, 12, Math.PI), boneMat, 0, -0.06, 0.06, 0.25, 0, Math.PI); // pubic arch
  }
  group.add(pelvisSeg);

  const spineSeg = new T.Group();
  makeMesh(spineSeg, new T.CylinderGeometry(0.41, 0.44, 0.72, 12), suitMat, 0, 0, 0);
  makeMesh(spineSeg, new T.BoxGeometry(0.06, 0.70, 0.04), metalMat, 0, 0, 0.41);
  {
    const b = makeBoneGroup(spineSeg);
    for (let v = 0; v < 4; v++) {
      const vy = -0.24 + v * 0.16;
      makeBone(b, new T.CylinderGeometry(0.11, 0.12, 0.10, 8), boneMat, 0, vy, -0.06);
      makeBone(b, new T.BoxGeometry(0.05, 0.06, 0.14), boneMat, 0, vy, -0.17);
    }
  }
  group.add(spineSeg);

  const chestSeg = new T.Group();
  const chestCenterMeshes = [
    makeMesh(chestSeg, new T.BoxGeometry(1.14, 0.76, 0.58), suitMat, 0, 0.02, 0),
    makeMesh(chestSeg, new T.BoxGeometry(0.06, 0.70, 0.05), metalMat, 0, 0, 0.29),
    makeMesh(chestSeg, new T.BoxGeometry(0.28, 0.28, 0.06), trimMat, -0.30, 0.06, 0.29),
    makeMesh(chestSeg, new T.BoxGeometry(0.28, 0.08, 0.07), strapMat, -0.30, 0.20, 0.29),
    makeMesh(chestSeg, new T.BoxGeometry(0.24, 0.14, 0.05), trimMat, 0.30, 0.14, 0.29)
  ];
  makeMesh(chestSeg, new T.CylinderGeometry(0.44, 0.42, 0.26, 12), suitMat, 0, 0.38, 0, 0, 0, Math.PI / 2);
  makeMesh(chestSeg, new T.CylinderGeometry(0.21, 0.24, 0.16, 12), trimMat, 0, 0.44, 0.02);
  makeMesh(chestSeg, new T.CylinderGeometry(0.17, 0.19, 0.17, 12), undershirtMat, 0, 0.45, 0.03);
  // See-through circular tunnel swapped in when the railgun punches the torso (kept out of fleshMeshes)
  const railHoleGroup = new T.Group();
  railHoleGroup.visible = false;
  const railCauterMat = new T.MeshStandardMaterial({
    color: '#3b0908',
    emissive: '#ff4a18',
    emissiveIntensity: 0,
    roughness: 0.32,
    metalness: 0.12
  });
  const railInnerMat = new T.MeshStandardMaterial({
    color: '#2a0505',
    emissive: '#d62e10',
    emissiveIntensity: 0.9,
    roughness: 0.42,
    side: T.BackSide
  });
  {
    const torsoShape = new T.Shape();
    torsoShape.moveTo(-0.57, -0.36);
    torsoShape.lineTo(0.57, -0.36);
    torsoShape.lineTo(0.57, 0.40);
    torsoShape.lineTo(-0.57, 0.40);
    torsoShape.closePath();
    const chestHole = new T.Path();
    chestHole.absarc(0, 0.02, 0.28, 0, Math.PI * 2, true);
    torsoShape.holes.push(chestHole);
    const punchedGeo = new T.ExtrudeGeometry(torsoShape, { depth: 0.58, bevelEnabled: false, curveSegments: 20 });
    punchedGeo.translate(0, 0, -0.29);
    const punchedMesh = new T.Mesh(punchedGeo, suitMat);
    punchedMesh.castShadow = true;
    punchedMesh.receiveShadow = true;
    railHoleGroup.add(punchedMesh);
    const rimGeo = new T.TorusGeometry(0.285, 0.045, 8, 22);
    const rimFront = new T.Mesh(rimGeo, railCauterMat);
    rimFront.position.set(0, 0.02, 0.29);
    const rimBack = new T.Mesh(rimGeo, railCauterMat);
    rimBack.position.set(0, 0.02, -0.29);
    const tunnelMesh = new T.Mesh(new T.CylinderGeometry(0.278, 0.278, 0.58, 20, 1, true), railInnerMat);
    tunnelMesh.rotation.x = Math.PI / 2;
    tunnelMesh.position.set(0, 0.02, 0);
    railHoleGroup.add(rimFront, rimBack, tunnelMesh);
  }
  chestSeg.add(railHoleGroup);
  {
    const b = makeBoneGroup(chestSeg);
    makeBone(b, new T.BoxGeometry(0.13, 0.54, 0.06), boneMat, 0, 0.02, 0.18); // sternum
    makeBone(b, new T.CylinderGeometry(0.09, 0.10, 0.72, 8), boneMat, 0, 0.04, -0.18); // thoracic spine
    for (let r = 0; r < 5; r++) {
      const ry = -0.22 + r * 0.12;
      const rx = 0.30 + (r === 2 ? 0.06 : r === 0 ? -0.02 : 0.02);
      const rib = makeBone(b, new T.TorusGeometry(rx, 0.030, 6, 14, Math.PI * 1.65), boneMat, 0, ry, 0, Math.PI / 2, 0, Math.PI * 0.68);
      rib.scale.set(1.15, 0.72, 1.0);
    }
    makeBone(b, new T.CylinderGeometry(0.034, 0.034, 0.42, 6), boneMat, -0.24, 0.34, 0.13, 0, 0, Math.PI * 0.46); // l clavicle
    makeBone(b, new T.CylinderGeometry(0.034, 0.034, 0.42, 6), boneMat, 0.24, 0.34, 0.13, 0, 0, -Math.PI * 0.46); // r clavicle
  }
  const neckStump = new T.Group();
  neckStump.position.set(0, 0.46, 0.02);
  neckStump.visible = false;
  const stumpMeatMat = new T.MeshStandardMaterial({
    color: '#78080c',
    emissive: new T.Color('#2a0204'),
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.08
  });
  makeBone(neckStump, new T.CylinderGeometry(0.145, 0.175, 0.15, 10), stumpMeatMat, 0, 0, 0);
  makeBone(neckStump, new T.CylinderGeometry(0.055, 0.065, 0.13, 8), boneMat, 0, 0.08, -0.03);
  chestSeg.add(neckStump);
  group.add(chestSeg);

  const headSeg = new T.Group();
  makeMesh(headSeg, new T.CylinderGeometry(0.14, 0.16, 0.26, 10), skinMat, 0, -0.22, 0);
  const cranium = makeMesh(headSeg, new T.SphereGeometry(0.28, 16, 14), skinMat, 0, 0.04, 0);
  cranium.scale.set(0.88, 1.04, 0.96);
  const jaw = makeMesh(headSeg, new T.BoxGeometry(0.32, 0.20, 0.30), skinMat, 0, -0.10, 0.07);
  jaw.rotation.x = 0.18;
  makeMesh(headSeg, new T.BoxGeometry(0.34, 0.06, 0.09), skinMat, 0, 0.09, 0.23);
  makeMesh(headSeg, new T.BoxGeometry(0.06, 0.13, 0.09), skinMat, 0, 0.01, 0.27, -0.15, 0, 0);
  makeMesh(headSeg, new T.SphereGeometry(0.055, 8, 8), skinMat, -0.25, 0.02, -0.02);
  makeMesh(headSeg, new T.SphereGeometry(0.055, 8, 8), skinMat, 0.25, 0.02, -0.02);
  const hair = makeMesh(headSeg, new T.SphereGeometry(0.29, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat, 0, 0.07, -0.03, -0.24, 0, 0);
  hair.scale.set(0.90, 1.02, 0.98);
  {
    const b = makeBoneGroup(headSeg);
    const skull = makeBone(b, new T.SphereGeometry(0.24, 14, 12), boneMat, 0, 0.06, -0.01);
    skull.scale.set(0.88, 1.02, 0.98);
    makeBone(b, new T.BoxGeometry(0.22, 0.16, 0.19), boneMat, 0, -0.11, 0.07, 0.14, 0, 0); // mandible/jaw
    makeBone(b, new T.BoxGeometry(0.18, 0.055, 0.05), boneMat, 0, -0.05, 0.17); // teeth bar
    makeBone(b, new T.SphereGeometry(0.056, 8, 8), socketMat, -0.085, 0.05, 0.18); // l orbit
    makeBone(b, new T.SphereGeometry(0.056, 8, 8), socketMat, 0.085, 0.05, 0.18); // r orbit
    makeBone(b, new T.BoxGeometry(0.05, 0.075, 0.05), socketMat, 0, -0.01, 0.20, 0.1, 0, 0); // nasal cavity
    makeBone(b, new T.CylinderGeometry(0.07, 0.08, 0.20, 8), boneMat, 0, -0.24, -0.04); // cervical spine
  }
  group.add(headSeg);

  function buildUpperArm() {
    const g = new T.Group();
    makeMesh(g, new T.SphereGeometry(0.17, 10, 10), suitMat, 0, 0.38, 0);
    makeMesh(g, new T.CapsuleGeometry(0.125, 0.58, 6, 10), suitMat, 0, 0, 0);
    makeMesh(g, new T.SphereGeometry(0.115, 10, 8), trimMat, 0, -0.40, -0.02);
    const b = makeBoneGroup(g);
    makeBone(b, new T.SphereGeometry(0.078, 8, 8), boneMat, 0, 0.37, 0);
    makeBone(b, new T.CylinderGeometry(0.042, 0.038, 0.72, 7), boneMat, 0, 0, 0);
    makeBone(b, new T.BoxGeometry(0.12, 0.06, 0.06), boneMat, 0, -0.37, 0);
    group.add(g);
    return g;
  }

  function buildForearm(side) {
    const g = new T.Group();
    makeMesh(g, new T.CapsuleGeometry(0.105, 0.56, 6, 10), suitMat, 0, 0.04, 0);
    makeMesh(g, new T.CylinderGeometry(0.10, 0.11, 0.10, 10), undershirtMat, 0, -0.32, 0);
    makeMesh(g, new T.BoxGeometry(0.12, 0.17, 0.15), skinMat, 0, -0.44, 0.01);
    makeMesh(g, new T.BoxGeometry(0.10, 0.15, 0.13), skinMat, -side * 0.02, -0.57, 0.03, 0.24, 0, 0);
    makeMesh(g, new T.BoxGeometry(0.05, 0.11, 0.05), skinMat, -side * 0.06, -0.45, 0.09, -0.3, 0, -side * 0.35);
    const b = makeBoneGroup(g);
    makeBone(b, new T.CylinderGeometry(0.028, 0.024, 0.68, 6), boneMat, -0.034, 0.02, 0); // radius
    makeBone(b, new T.CylinderGeometry(0.028, 0.024, 0.68, 6), boneMat, 0.034, 0.02, 0); // ulna
    makeBone(b, new T.BoxGeometry(0.09, 0.08, 0.05), boneMat, 0, -0.38, 0.01); // carpals
    for (let f = -1; f <= 1; f++) {
      makeBone(b, new T.CylinderGeometry(0.012, 0.010, 0.16, 5), boneMat, f * 0.032, -0.50, 0.03, 0.20, 0, -f * 0.14);
    }
    group.add(g);
    return g;
  }

  function buildThigh(side) {
    const g = new T.Group();
    makeMesh(g, new T.CapsuleGeometry(0.17, 0.88, 6, 10), suitMat, 0, 0, 0);
    makeMesh(g, new T.BoxGeometry(0.08, 0.36, 0.28), trimMat, side * 0.17, 0, 0.02);
    makeMesh(g, new T.BoxGeometry(0.22, 0.24, 0.13), strapMat, 0, -0.58, 0.12);
    const b = makeBoneGroup(g);
    makeBone(b, new T.SphereGeometry(0.09, 8, 8), boneMat, -side * 0.05, 0.50, 0); // femoral head
    makeBone(b, new T.CylinderGeometry(0.056, 0.048, 1.02, 7), boneMat, 0, 0, 0); // femur
    makeBone(b, new T.BoxGeometry(0.14, 0.08, 0.09), boneMat, 0, -0.52, 0); // condyles
    group.add(g);
    return g;
  }

  function buildShin() {
    const g = new T.Group();
    makeMesh(g, new T.CapsuleGeometry(0.14, 0.88, 6, 10), suitMat, 0, 0, 0);
    makeMesh(g, new T.CylinderGeometry(0.14, 0.15, 0.20, 10), strapMat, 0, -0.50, 0);
    const b = makeBoneGroup(g);
    makeBone(b, new T.CylinderGeometry(0.046, 0.038, 1.0, 7), boneMat, -0.022, 0, 0.01); // tibia
    makeBone(b, new T.CylinderGeometry(0.024, 0.020, 0.96, 6), boneMat, 0.048, -0.02, -0.01); // fibula
    makeBone(b, new T.BoxGeometry(0.12, 0.06, 0.07), boneMat, 0, -0.50, 0);
    group.add(g);
    return g;
  }

  function buildBoot() {
    const g = new T.Group();
    makeMesh(g, new T.CylinderGeometry(0.14, 0.15, 0.20, 10), strapMat, 0, 0.04, 0);
    makeMesh(g, new T.BoxGeometry(0.24, 0.16, 0.44), strapMat, 0, -0.06, 0.11);
    makeMesh(g, new T.SphereGeometry(0.12, 10, 8), strapMat, 0, -0.06, 0.28);
    makeMesh(g, new T.BoxGeometry(0.26, 0.06, 0.48), undershirtMat, 0, -0.15, 0.12);
    const b = makeBoneGroup(g);
    makeBone(b, new T.BoxGeometry(0.11, 0.10, 0.14), boneMat, 0, -0.06, -0.04); // calcaneus
    for (let m = -1; m <= 1; m++) {
      makeBone(b, new T.CylinderGeometry(0.016, 0.014, 0.30, 5), boneMat, m * 0.042, -0.08, 0.13, Math.PI / 2, 0, 0);
    }
    group.add(g);
    return g;
  }

  const leftUpperArm = buildUpperArm();
  const leftForearm = buildForearm(-1);
  const rightUpperArm = buildUpperArm();
  const rightForearm = buildForearm(1);
  const leftThigh = buildThigh(-1);
  const leftShin = buildShin();
  const leftBoot = buildBoot();
  const rightThigh = buildThigh(1);
  const rightShin = buildShin();
  const rightBoot = buildBoot();

  const scratchA = new T.Vector3();
  const scratchB = new T.Vector3();
  const scratchUp = new T.Vector3();
  const scratchRight = new T.Vector3();
  const scratchFwd = new T.Vector3();
  const scratchAltFwd = new T.Vector3();
  const scratchMat = new T.Matrix4();
  const worldUp = new T.Vector3(0, 1, 0);
  const torsoRight = new T.Vector3();
  const pelvisRight = new T.Vector3();

  const flameSpriteMap = makeFlameSpriteMap(T);
  const smokeSpriteMap = makeSmokeSpriteMap(T);
  const dropletSpriteMap = makeDropletSpriteMap(T);

  const trackedMats = [
    { mat: suitMat, baseColor: suitMat.color.clone(), baseRough: suitMat.roughness },
    { mat: trimMat, baseColor: trimMat.color.clone(), baseRough: trimMat.roughness },
    { mat: undershirtMat, baseColor: undershirtMat.color.clone(), baseRough: undershirtMat.roughness },
    { mat: strapMat, baseColor: strapMat.color.clone(), baseRough: strapMat.roughness },
    { mat: metalMat, baseColor: metalMat.color.clone(), baseRough: metalMat.roughness },
    { mat: skinMat, baseColor: skinMat.color.clone(), baseRough: skinMat.roughness },
    { mat: hairMat, baseColor: hairMat.color.clone(), baseRough: hairMat.roughness }
  ];
  const charColor = new T.Color('#141010');
  const scaldColor = new T.Color('#8f241e');
  const soakColor = new T.Color('#42080a');
  const jamColor = new T.Color('#850814');
  const meltColor = new T.Color('#4d6e35');
  const frostColor = new T.Color('#d8f4ff');

  const bodyFireJoints = ['pelvis', 'spine', 'chest', 'head', 'lShoulder', 'rShoulder', 'lElbow', 'rElbow', 'lKnee', 'rKnee', 'lFoot', 'rFoot'];
  const bodyFireCount = 72;
  const bodyFirePos = new Float32Array(bodyFireCount * 3);
  const bodyFireGeo = new T.BufferGeometry();
  const bodyFireAttr = new T.BufferAttribute(bodyFirePos, 3);
  bodyFireGeo.setAttribute('position', bodyFireAttr);
  const bodyFireMat = new T.PointsMaterial({
    color: new T.Color().setRGB(2.4, 1.15, 0.35),
    size: 0.92,
    map: flameSpriteMap,
    transparent: true,
    opacity: 0.90,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  const bodyFirePoints = new T.Points(bodyFireGeo, bodyFireMat);
  bodyFirePoints.visible = false;
  bodyFirePoints.frustumCulled = false;
  group.add(bodyFirePoints);

  const bodySmokeCount = 32;
  const bodySmokePos = new Float32Array(bodySmokeCount * 3);
  const bodySmokeGeo = new T.BufferGeometry();
  const bodySmokeAttr = new T.BufferAttribute(bodySmokePos, 3);
  bodySmokeGeo.setAttribute('position', bodySmokeAttr);
  const bodySmokeMat = new T.PointsMaterial({
    color: '#342c28',
    size: 1.55,
    map: smokeSpriteMap,
    transparent: true,
    opacity: 0.48,
    depthWrite: false
  });
  const bodySmokePoints = new T.Points(bodySmokeGeo, bodySmokeMat);
  bodySmokePoints.visible = false;
  bodySmokePoints.frustumCulled = false;
  group.add(bodySmokePoints);

  const bodyFireLight = new T.PointLight('#ff5c18', 0, 12, 1.8);
  bodyFireLight.visible = false;
  group.add(bodyFireLight);

  const meltPuddleMat = new T.MeshStandardMaterial({
    color: '#4f8c26',
    emissive: new T.Color('#42b820'),
    emissiveIntensity: 0.45,
    metalness: 0.18,
    roughness: 0.14,
    transparent: true,
    opacity: 0.88
  });
  const meltPuddle = new T.Mesh(new T.CylinderGeometry(1.0, 1.05, 0.04, 22), meltPuddleMat);
  meltPuddle.position.set(0, 0.025, 0);
  meltPuddle.visible = false;
  group.add(meltPuddle);

  const jamMoundMat = new T.MeshStandardMaterial({
    color: '#860814',
    emissive: new T.Color('#220205'),
    emissiveIntensity: 0.20,
    metalness: 0.06,
    roughness: 0.12
  });
  const jamMound = new T.Mesh(new T.SphereGeometry(1.15, 16, 10), jamMoundMat);
  jamMound.scale.set(1.25, 0.14, 1.35);
  jamMound.position.set(0, 0.05, 0);
  jamMound.visible = false;
  group.add(jamMound);

  const bodySteamCount = 64;
  const bodySteamPos = new Float32Array(bodySteamCount * 3);
  const bodySteamGeo = new T.BufferGeometry();
  const bodySteamAttr = new T.BufferAttribute(bodySteamPos, 3);
  bodySteamGeo.setAttribute('position', bodySteamAttr);
  const bodySteamMat = new T.PointsMaterial({
    color: new T.Color().setRGB(0.9, 2.2, 0.5),
    size: 0.72,
    map: dropletSpriteMap,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  const bodySteamPoints = new T.Points(bodySteamGeo, bodySteamMat);
  bodySteamPoints.visible = false;
  bodySteamPoints.frustumCulled = false;
  group.add(bodySteamPoints);

  const bodyArcCount = 48;
  const bodyArcPos = new Float32Array(bodyArcCount * 3);
  const bodyArcGeo = new T.BufferGeometry();
  const bodyArcAttr = new T.BufferAttribute(bodyArcPos, 3);
  bodyArcGeo.setAttribute('position', bodyArcAttr);
  const bodyArcPoints = new T.Points(bodyArcGeo, new T.PointsMaterial({
    color: '#b8e4ff',
    size: 0.42,
    map: dropletSpriteMap,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: T.AdditiveBlending
  }));
  bodyArcPoints.visible = false;
  bodyArcPoints.frustumCulled = false;
  group.add(bodyArcPoints);

  const allSegments = [
    pelvisSeg, spineSeg, chestSeg, headSeg,
    leftUpperArm, leftForearm, rightUpperArm, rightForearm,
    leftThigh, leftShin, leftBoot, rightThigh, rightShin, rightBoot
  ];
  const pieceRadii = [0.28, 0.28, 0.34, 0.30, 0.16, 0.14, 0.16, 0.14, 0.20, 0.18, 0.20, 0.20, 0.18, 0.20];
  const pieceImpulses = [
    [0.6, -0.4, 0.8, 1.5, 0.8, -1.2],
    [-0.9, 0.2, 1.2, -2.2, 1.2, 1.8],
    [-1.6, 0.8, -1.3, 2.4, -1.8, 2.0],
    [2.9, 2.6, 1.9, 6.5, 4.2, -5.0],
    [-3.4, 2.2, 1.1, -5.2, 3.0, 4.4],
    [-4.2, 1.6, 2.4, 7.0, -4.5, 3.2],
    [3.5, 2.4, -1.2, 5.4, -3.2, -4.6],
    [4.4, 1.8, -2.2, -6.8, 4.2, -3.5],
    [-1.8, 0.6, 1.6, 3.2, -2.0, 2.6],
    [-2.4, 0.4, 2.5, -4.8, 2.6, 3.4],
    [-2.8, 0.8, 3.0, 5.5, -3.4, 2.2],
    [1.9, 0.7, -1.4, -3.4, 2.2, -2.5],
    [2.5, 0.5, -2.3, 4.6, -2.8, -3.2],
    [2.9, 0.9, -2.8, -5.2, 3.6, -2.0]
  ];
  const pieces = allSegments.map((_, idx) => ({
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    wx: 0, wy: 0, wz: 0,
    qx: 0, qy: 0, qz: 0, qw: 1,
    r: pieceRadii[idx]
  }));
  const pieceQuat = new T.Quaternion();
  const pieceDeltaQuat = new T.Quaternion();
  const pieceAxis = new T.Vector3();
  const jointScratch = new T.Vector3();

  function orientFromAxes(obj, upAxis, refRight) {
    scratchUp.copy(upAxis);
    if (scratchUp.lengthSq() < 1e-8) return;
    scratchUp.normalize();
    scratchFwd.crossVectors(refRight, scratchUp);
    if (scratchFwd.lengthSq() < 1e-6) {
      scratchFwd.crossVectors(worldUp, scratchUp);
      if (scratchFwd.lengthSq() < 1e-6) scratchFwd.set(0, 0, 1);
    }
    scratchFwd.normalize();
    scratchRight.crossVectors(scratchUp, scratchFwd).normalize();
    scratchMat.makeBasis(scratchRight, scratchUp, scratchFwd);
    obj.quaternion.setFromRotationMatrix(scratchMat);
  }

  function syncSegment(obj, jointA, jointB, refRight, tMid = 0.5) {
    ragdoll.getJointPosition(jointA, scratchA);
    ragdoll.getJointPosition(jointB, scratchB);
    obj.position.lerpVectors(scratchA, scratchB, tMid);
    scratchUp.subVectors(scratchA, scratchB);
    orientFromAxes(obj, scratchUp, refRight);
  }

  function syncMeshes() {
    ragdoll.getJointPosition('rShoulder', scratchA);
    ragdoll.getJointPosition('lShoulder', scratchB);
    torsoRight.subVectors(scratchA, scratchB);
    if (torsoRight.lengthSq() < 1e-6) torsoRight.set(1, 0, 0);
    else torsoRight.normalize();

    ragdoll.getJointPosition('rHip', scratchA);
    ragdoll.getJointPosition('lHip', scratchB);
    pelvisRight.subVectors(scratchA, scratchB);
    if (pelvisRight.lengthSq() < 1e-6) pelvisRight.copy(torsoRight);
    else pelvisRight.normalize();

    syncSegment(pelvisSeg, 'spine', 'pelvis', pelvisRight, 1.0);
    syncSegment(spineSeg, 'chest', 'pelvis', torsoRight, 0.5);
    syncSegment(chestSeg, 'chest', 'spine', torsoRight, 0.15);
    syncSegment(headSeg, 'head', 'chest', torsoRight, 0.08);

    syncSegment(leftUpperArm, 'lShoulder', 'lElbow', torsoRight, 0.5);
    syncSegment(leftForearm, 'lElbow', 'lHand', torsoRight, 0.5);
    syncSegment(rightUpperArm, 'rShoulder', 'rElbow', torsoRight, 0.5);
    syncSegment(rightForearm, 'rElbow', 'rHand', torsoRight, 0.5);

    syncSegment(leftThigh, 'lHip', 'lKnee', pelvisRight, 0.5);
    syncSegment(leftShin, 'lKnee', 'lFoot', pelvisRight, 0.5);
    syncSegment(rightThigh, 'rHip', 'rKnee', pelvisRight, 0.5);
    syncSegment(rightShin, 'rKnee', 'rFoot', pelvisRight, 0.5);

    for (const [boot, kneeName, footName] of [
      [leftBoot, 'lKnee', 'lFoot'],
      [rightBoot, 'rKnee', 'rFoot']
    ]) {
      ragdoll.getJointPosition(kneeName, scratchA);
      ragdoll.getJointPosition(footName, scratchB);
      boot.position.copy(scratchB);
      scratchUp.subVectors(scratchA, scratchB).normalize();
      scratchAltFwd.crossVectors(pelvisRight, scratchUp);
      if (scratchAltFwd.y < -0.15) scratchAltFwd.negate();
      if (scratchAltFwd.lengthSq() < 1e-6) scratchAltFwd.set(0, 0, 1);
      scratchAltFwd.normalize();
      scratchRight.crossVectors(scratchUp, scratchAltFwd).normalize();
      scratchFwd.crossVectors(scratchRight, scratchUp).normalize();
      scratchMat.makeBasis(scratchRight, scratchUp, scratchFwd);
      boot.quaternion.setFromRotationMatrix(scratchMat);
    }
  }

  let launchedTrap = null;
  let lastSteppedElapsed = 0;
  let effectElapsed = 0;
  let burnProgress = 0;
  let meltProgress = 0;
  let jamProgress = 0;
  let freezeProgress = 0;
  let shockIntensity = 0;
  let severed = false;
  let ferroImpaled = false;
  let vortexGrappled = false;
  let dartGrappled = false;
  let maidenHeld = false;
  let mangleGrappled = false;
  let pieceSimElapsed = 0;

  function resetEffects() {
    effectElapsed = 0;
    burnProgress = 0;
    meltProgress = 0;
    jamProgress = 0;
    freezeProgress = 0;
    shockIntensity = 0;
    severed = false;
    ferroImpaled = false;
    vortexGrappled = false;
    dartGrappled = false;
    maidenHeld = false;
    mangleGrappled = false;
    pieceSimElapsed = 0;
    for (const seg of allSegments) {
      seg.visible = true;
      seg.scale.set(1, 1, 1);
    }
    for (const mesh of fleshMeshes) {
      mesh.visible = true;
      mesh.scale.set(1, 1, 1);
    }
    for (const bg of boneGroups) bg.visible = false;
    boneMat.emissiveIntensity = 0;
    railHoleGroup.visible = false;
    railCauterMat.emissiveIntensity = 0;
    neckStump.visible = false;
    headSeg.visible = true;
    headSeg.scale.set(1, 1, 1);
    for (const entry of trackedMats) {
      entry.mat.color.copy(entry.baseColor);
      entry.mat.roughness = entry.baseRough;
      entry.mat.emissive?.setHex(0x000000);
      if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = 0;
    }
    bodyFirePoints.visible = false;
    bodySmokePoints.visible = false;
    bodySmokeMat.color.set('#2b2726');
    bodyFireLight.visible = false;
    bodyFireLight.intensity = 0;
    meltPuddle.visible = false;
    meltPuddle.scale.set(1, 1, 1);
    jamMound.visible = false;
    jamMound.scale.set(1.25, 0.14, 1.35);
    bodySteamPoints.visible = false;
    bodyArcPoints.visible = false;
  }

  function stepSeveredPieces(targetElapsed, worldX, worldZ, worldYaw, severAt = 0.62, velScale = 0.82, spinScale = 0.80) {
    if (!severed) {
      severed = true;
      pieceSimElapsed = Math.max(0, targetElapsed - severAt);
      for (let i = 0; i < allSegments.length; i++) {
        const seg = allSegments[i];
        const p = pieces[i];
        const imp = pieceImpulses[i];
        p.x = seg.position.x;
        p.y = Math.max(p.r, seg.position.y);
        p.z = seg.position.z;
        p.qx = seg.quaternion.x;
        p.qy = seg.quaternion.y;
        p.qz = seg.quaternion.z;
        p.qw = seg.quaternion.w;
        p.vx = imp[0] * velScale;
        p.vy = imp[1] * velScale;
        p.vz = imp[2] * velScale;
        p.wx = imp[3] * spinScale;
        p.wy = imp[4] * spinScale;
        p.wz = imp[5] * spinScale;
      }
      if (pieceSimElapsed > 0) {
        const catchup = pieceSimElapsed;
        pieceSimElapsed = 0;
        const steps = Math.min(200, Math.ceil(catchup / (1 / 60)));
        const sub = steps > 0 ? catchup / steps : 0;
        for (let s = 0; s < steps; s++) stepSeveredSub(sub, worldX, worldZ, worldYaw);
      }
    } else {
      const delta = Math.max(0, targetElapsed - severAt - pieceSimElapsed);
      if (delta > 0) {
        const steps = Math.min(20, Math.ceil(delta / (1 / 60)));
        const sub = steps > 0 ? delta / steps : 0;
        for (let s = 0; s < steps; s++) stepSeveredSub(sub, worldX, worldZ, worldYaw);
        pieceSimElapsed = targetElapsed - severAt;
      }
    }

    for (let i = 0; i < allSegments.length; i++) {
      const seg = allSegments[i];
      const p = pieces[i];
      seg.position.set(p.x, p.y, p.z);
      seg.quaternion.set(p.qx, p.qy, p.qz, p.qw);
    }
  }

  function stepSeveredSub(dt, originX, originZ, worldYaw) {
    if (dt <= 0) return;
    const cosY = Math.cos(worldYaw);
    const sinY = Math.sin(worldYaw);
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      p.vy -= 32.2 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const spinSpeed = Math.hypot(p.wx, p.wy, p.wz);
      if (spinSpeed > 0.02) {
        pieceAxis.set(p.wx / spinSpeed, p.wy / spinSpeed, p.wz / spinSpeed);
        pieceDeltaQuat.setFromAxisAngle(pieceAxis, spinSpeed * dt);
        pieceQuat.set(p.qx, p.qy, p.qz, p.qw).premultiply(pieceDeltaQuat).normalize();
        p.qx = pieceQuat.x;
        p.qy = pieceQuat.y;
        p.qz = pieceQuat.z;
        p.qw = pieceQuat.w;
      }

      if (p.y <= p.r) {
        p.y = p.r;
        if (p.vy < 0) {
          p.vy = -p.vy > 1.6 ? -p.vy * 0.22 : 0;
          p.vx *= 0.66;
          p.vz *= 0.66;
          p.wx *= 0.55;
          p.wy *= 0.55;
          p.wz *= 0.55;
        } else {
          p.vx *= 0.88;
          p.vz *= 0.88;
          p.wx *= 0.78;
          p.wy *= 0.78;
          p.wz *= 0.78;
        }
      }

      const limit = HALF - p.r;
      let wx = originX + p.x * cosY + p.z * sinY;
      let wz = originZ - p.x * sinY + p.z * cosY;
      let hitWall = false;
      if (wx < -limit) { wx = -limit; hitWall = true; }
      else if (wx > limit) { wx = limit; hitWall = true; }
      if (wz < -limit) { wz = -limit; hitWall = true; }
      else if (wz > limit) { wz = limit; hitWall = true; }
      if (hitWall) {
        const dx = wx - originX;
        const dz = wz - originZ;
        p.x = dx * cosY - dz * sinY;
        p.z = dx * sinY + dz * cosY;
        p.vx *= -0.35;
        p.vz *= -0.35;
      }
    }
  }

  function updateBodyTrapEffects(trapType, tElapsed, worldX = 0, worldZ = 0, worldYaw = 0, phase = 'impact') {
    if (trapType === 'hatch-shear') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      if (tElapsed >= 0.16) {
        stepSeveredPieces(tElapsed, worldX, worldZ, worldYaw, 0.16, 1.05, 0.95);
      }
      return;
    }
    if (trapType === 'gamma-pulse') {
      const meltT = phase === 'fallen' ? 1.0 : smooth01(tElapsed / 0.36);
      const coolT = smooth01((tElapsed - 1.4) / 2.6);
      burnProgress = meltT;
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      jamMound.visible = false;
      bodyArcPoints.visible = false;
      const fleshScale = lerp(1.0, 0.08, meltT);
      const hideFlesh = meltT >= 0.88;
      for (const mesh of fleshMeshes) {
        mesh.visible = !hideFlesh;
        mesh.scale.set(fleshScale, fleshScale, fleshScale);
      }
      const showSkeleton = meltT > 0.10;
      for (const bg of boneGroups) bg.visible = showSkeleton;
      boneMat.emissive.setRGB(0.35, 0.85, 1.0);
      boneMat.emissiveIntensity = showSkeleton ? lerp(1.5, 0.08, coolT) : 0;

      bodySteamPoints.visible = coolT < 0.96;
      if (bodySteamPoints.visible) {
        for (let i = 0; i < bodySteamCount; i++) {
          const jName = bodyFireJoints[i % bodyFireJoints.length];
          ragdoll.getJointPosition(jName, jointScratch);
          const phaseS = ((tElapsed * 1.65 + i * 0.23) % 1.0);
          const ang = i * 2.399 + tElapsed * 0.9;
          const rad = 0.22 + phaseS * (0.45 + meltT * 1.25);
          bodySteamPos[i * 3] = jointScratch.x + Math.cos(ang) * rad;
          bodySteamPos[i * 3 + 1] = jointScratch.y + phaseS * 1.6;
          bodySteamPos[i * 3 + 2] = jointScratch.z + Math.sin(ang) * rad;
        }
        bodySteamAttr.needsUpdate = true;
        bodySteamMat.color.setRGB(0.75, 1.65, 2.2);
        bodySteamMat.opacity = lerp(0.68, 0.0, coolT);
      }
      return;
    }
    if (trapType === 'mangle-rollers') {
      const grindStartLocal = TRAP_CUTSCENE_TIMING.MANGLE_GRIND_START - TRAP_CUTSCENE_TIMING.MANGLE_CUT_AT;
      const grindDur = TRAP_CUTSCENE_TIMING.MANGLE_GRIND_END - TRAP_CUTSCENE_TIMING.MANGLE_GRIND_START;
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      jamMound.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      if (phase === 'fallen') {
        for (const seg of allSegments) seg.visible = false;
        return;
      }
      const lowerT = tElapsed < grindStartLocal ? 0 : smooth01((tElapsed - grindStartLocal) / Math.max(0.1, grindDur));
      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(soakColor, lowerT * 0.94);
        entry.mat.roughness = lerp(entry.baseRough, 0.16, lowerT);
      }
      // Suspended at +2.45 ft above the floor until grindStartLocal, then lowered feet-first into recessed drums
      const yOffset = lerp(2.45, -4.4, lowerT);
      for (const seg of allSegments) {
        seg.position.y += yOffset;
        seg.visible = seg.position.y > -0.28;
      }
      return;
    }
    if (trapType === 'kinetic-railgun') {
      const fireLocal = TRAP_CUTSCENE_TIMING.RAIL_FIRE_AT - TRAP_CUTSCENE_TIMING.RAIL_CUT_AT;
      const punched = phase === 'fallen' || tElapsed >= fireLocal;
      bodyFirePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      jamMound.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      if (punched) {
        for (const m of chestCenterMeshes) m.visible = false;
        railHoleGroup.visible = true;
        railCauterMat.emissiveIntensity = Math.max(0.28, 2.4 * Math.exp(-Math.max(0, tElapsed - fireLocal) * 0.55));
        for (const entry of trackedMats) {
          entry.mat.color.copy(entry.baseColor).lerp(charColor, 0.55);
          entry.mat.roughness = lerp(entry.baseRough, 0.85, 0.55);
        }
        bodySmokePoints.visible = true;
        for (let i = 0; i < bodySmokeCount; i++) {
          const phaseS = ((tElapsed * 0.85 + i * 0.27) % 1.0);
          const swirl = tElapsed * 1.1 + i;
          ragdoll.getJointPosition('chest', jointScratch);
          bodySmokePos[i * 3] = jointScratch.x + Math.cos(swirl) * (0.12 + phaseS * 0.48);
          bodySmokePos[i * 3 + 1] = jointScratch.y + phaseS * 2.2;
          bodySmokePos[i * 3 + 2] = jointScratch.z + Math.sin(swirl) * (0.12 + phaseS * 0.48);
        }
        bodySmokeAttr.needsUpdate = true;
        bodySmokeMat.opacity = 0.42;
      } else {
        for (const m of chestCenterMeshes) m.visible = true;
        railHoleGroup.visible = false;
        bodySmokePoints.visible = false;
      }
      return;
    }
    if (trapType === 'centrifuge-room') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      jamMound.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      const smearT = phase === 'fallen' ? 1.0 : smooth01(tElapsed / 2.2);
      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(soakColor, smearT * 0.88);
        entry.mat.roughness = lerp(entry.baseRough, 0.18, smearT);
      }
      return;
    }
    if (trapType === 'vacuum-breach') {
      const VAC_SUCK_ORDER = [3, 2, 1, 5, 4, 7, 6, 0, 8, 11, 9, 12, 10, 13];
      const fleshStart = TRAP_CUTSCENE_TIMING.VAC_EXTRUDE_AT - TRAP_CUTSCENE_TIMING.VAC_CUT_AT;
      const bonesStart = TRAP_CUTSCENE_TIMING.VAC_BONES_AT - TRAP_CUTSCENE_TIMING.VAC_CUT_AT;
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      jamMound.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;

      if (phase === 'fallen') {
        for (const mesh of fleshMeshes) mesh.visible = false;
        for (const bg of boneGroups) bg.visible = true;
        for (const seg of allSegments) seg.visible = false;
        return;
      }

      // Stage 1: flesh strips off into crimson ribbons, revealing the wet bone skeleton
      const fleshT = smooth01((tElapsed - fleshStart) / Math.max(0.1, bonesStart - fleshStart));
      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(soakColor, fleshT * 0.95);
        entry.mat.roughness = lerp(entry.baseRough, 0.14, fleshT);
      }
      const fleshScale = lerp(1.0, 0.05, fleshT);
      const hideFlesh = fleshT >= 0.88;
      for (const mesh of fleshMeshes) {
        mesh.visible = !hideFlesh;
        mesh.scale.set(fleshScale, fleshScale, fleshScale);
      }
      const showSkeleton = fleshT > 0.10;
      for (const bg of boneGroups) bg.visible = showSkeleton;
      boneMat.emissive.setRGB(0.24, 0.03, 0.04);
      boneMat.emissiveIntensity = showSkeleton ? 0.20 : 0;

      // Stage 2: individual bones snap off and get sucked through the grate one by one
      for (let orderIdx = 0; orderIdx < VAC_SUCK_ORDER.length; orderIdx++) {
        const seg = allSegments[VAC_SUCK_ORDER[orderIdx]];
        if (tElapsed < bonesStart) {
          seg.visible = true;
          seg.scale.set(1, 1, 1);
          continue;
        }
        const boneDelay = bonesStart + orderIdx * 0.12;
        const suckT = smooth01((tElapsed - boneDelay) / 0.24);
        if (suckT <= 0) {
          seg.visible = true;
          seg.scale.set(1, 1, 1);
        } else if (suckT >= 0.96) {
          seg.visible = false;
        } else {
          seg.visible = true;
          seg.position.set(
            lerp(seg.position.x, 0, suckT),
            lerp(seg.position.y, 3.98, suckT),
            lerp(seg.position.z, 0.56, suckT)
          );
          seg.scale.set(
            lerp(1.0, 0.16, suckT),
            lerp(1.0, 0.16, suckT),
            lerp(1.0, 2.4, suckT)
          );
        }
      }
      return;
    }
    if (trapType === 'iron-maiden') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      jamMound.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      const soakT = phase === 'fallen' ? 1.0 : smooth01(tElapsed / 1.6);
      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(soakColor, soakT * 0.92);
        entry.mat.roughness = lerp(entry.baseRough, 0.16, soakT);
        entry.mat.emissive?.setRGB(0.24, 0.02, 0.03);
        if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = soakT * 0.20;
      }
      return;
    }
    if (trapType === 'locust-swarm') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      jamMound.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      const stripT = phase === 'fallen' ? 1.0 : smooth01(tElapsed / 1.85);
      const fleshScale = lerp(1.0, 0.08, stripT);
      const hideFlesh = stripT >= 0.90;
      for (const mesh of fleshMeshes) {
        mesh.visible = !hideFlesh;
        mesh.scale.set(fleshScale, fleshScale, fleshScale);
      }
      const showSkeleton = stripT > 0.14;
      for (const bg of boneGroups) bg.visible = showSkeleton;
      boneMat.emissive.setRGB(0, 0, 0);
      boneMat.emissiveIntensity = 0;
      return;
    }
    if (trapType === 'sentry-turrets') {
      const soakT = phase === 'fallen' ? 1.0 : smooth01(tElapsed / 1.8);
      bodyFirePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      jamMound.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(soakColor, soakT * 0.88);
        entry.mat.roughness = lerp(entry.baseRough, 0.18, soakT);
        entry.mat.emissive?.setRGB(0.24, 0.02, 0.03);
        if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = soakT * 0.22;
      }
      if (phase === 'fallen' || tElapsed >= 1.85) {
        const pieceT = phase === 'fallen' ? Math.max(tElapsed, 3.2) : tElapsed;
        stepSeveredPieces(pieceT, worldX, worldZ, worldYaw, 1.85, 1.15, 0.95);
      }
      bodySmokePoints.visible = true;
      for (let i = 0; i < bodySmokeCount; i++) {
        const jName = bodyFireJoints[(i * 3) % bodyFireJoints.length];
        ragdoll.getJointPosition(jName, jointScratch);
        const phaseS = ((tElapsed * 0.62 + i * 0.29) % 1.0);
        const swirl = tElapsed * 0.9 + i;
        bodySmokePos[i * 3] = jointScratch.x + Math.cos(swirl) * (0.15 + phaseS * 0.65);
        bodySmokePos[i * 3 + 1] = jointScratch.y + 0.15 + phaseS * 2.2;
        bodySmokePos[i * 3 + 2] = jointScratch.z + Math.sin(swirl) * (0.15 + phaseS * 0.65);
      }
      bodySmokeAttr.needsUpdate = true;
      bodySmokeMat.opacity = 0.26 * soakT;
      return;
    }
    if (trapType === 'wall-press') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      jamProgress = phase === 'fallen' ? 1.0 : smooth01(tElapsed / 0.35);
      for (const seg of allSegments) {
        seg.scale.set(1.38, 0.14, 1.32);
        if (seg.position.y > 0.10) seg.position.y = 0.10;
      }
      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(jamColor, jamProgress * 0.94);
        entry.mat.roughness = lerp(entry.baseRough, 0.12, jamProgress);
        entry.mat.emissive?.setRGB(0.26, 0.02, 0.04);
        if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = jamProgress * 0.28;
      }
      ragdoll.getJointPosition('spine', jointScratch);
      jamMound.visible = jamProgress > 0.02;
      const ms = lerp(0.45, 1.18, jamProgress);
      jamMound.position.set(jointScratch.x, 0.05, jointScratch.z);
      jamMound.scale.set(1.25 * ms, 0.14 * lerp(0.65, 1.0, jamProgress), 1.35 * ms);
      return;
    }
    if (trapType === 'ferrofluid-orb') {
      const bleedT = clamp01((tElapsed - 0.35) / 1.4);
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(soakColor, bleedT * 0.68);
        entry.mat.roughness = lerp(entry.baseRough, 0.26, bleedT);
      }
      return;
    }
    if (trapType === 'sonic-shatter') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      const explodeAt = TRAP_CUTSCENE_TIMING.SONIC_EXPLODE_AT;
      if (tElapsed < explodeAt) {
        const swellT = smooth01(tElapsed / explodeAt);
        const tremor = Math.sin(tElapsed * 68) * 0.045 * swellT;
        headSeg.visible = true;
        neckStump.visible = false;
        headSeg.scale.setScalar(1.0 + swellT * 0.28 + tremor);
        skinMat.emissive.setRGB(0.72, 0.05, 0.06);
        skinMat.emissiveIntensity = swellT * 0.72;
      } else {
        headSeg.visible = false;
        headSeg.scale.set(1, 1, 1);
        neckStump.visible = true;
        const goreT = smooth01((tElapsed - explodeAt) / 0.85);
        for (const entry of trackedMats) {
          entry.mat.color.copy(entry.baseColor).lerp(soakColor, goreT * 0.72);
          entry.mat.roughness = lerp(entry.baseRough, 0.22, goreT);
        }
      }
      return;
    }
    if (trapType === 'laser-grid') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      const p2End = TRAP_CUTSCENE_TIMING.LASER_PASS2_END;
      const collapseAt = TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT;
      const t = phase === 'fallen' && tElapsed < collapseAt + 1.2 ? collapseAt + Math.max(1.2, tElapsed) : tElapsed;
      const heat = clamp01(1 - Math.max(0, t - p2End) / 3.2) * smooth01(t / 0.45);
      const goreT = t >= collapseAt ? smooth01((t - collapseAt) / 0.9) : 0;
      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(soakColor, goreT * 0.72);
        entry.mat.roughness = lerp(entry.baseRough, 0.22, goreT);
        entry.mat.emissive?.setRGB(1.0, 0.22, 0.05);
        if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = heat * 0.68;
      }
      if (t < collapseAt) {
        setStandingPose();
        if (t >= p2End) {
          const shiver = Math.sin(t * 36) * 0.015 * smooth01((t - p2End) / 0.35);
          for (let i = 1; i <= 9; i++) ragdoll.x[i] += shiver;
        }
        syncMeshes();
      } else {
        if (!severed) {
          setStandingPose();
          syncMeshes();
        }
        stepSeveredPieces(t, worldX, worldZ, worldYaw, collapseAt, 0.42, 0.34);
      }
      return;
    }
    if (trapType === 'cryo-vent') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      freezeProgress = clamp01(tElapsed / 0.85);
      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(frostColor, freezeProgress * 0.90);
        entry.mat.roughness = lerp(entry.baseRough, 0.16, freezeProgress);
        entry.mat.emissive?.setRGB(0.28, 0.72, 1.0);
        if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = freezeProgress * 0.48;
      }
      if (tElapsed >= 1.15) {
        stepSeveredPieces(tElapsed, worldX, worldZ, worldYaw, 1.15, 0.72, 0.95);
      }
      return;
    }
    if (trapType === 'tesla-arc') {
      bodyFirePoints.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      shockIntensity = tElapsed < 1.35
        ? (0.55 + 0.45 * Math.abs(Math.sin(tElapsed * 38)))
        : Math.max(0, 1 - (tElapsed - 1.35) / 1.4) * 0.35;
      const charT = clamp01(tElapsed / 2.2) * 0.42;
      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(charColor, charT);
        entry.mat.emissive?.setRGB(0.55, 0.78, 1.0);
        if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = shockIntensity * 0.95;
      }

      bodyArcPoints.visible = shockIntensity > 0.08;
      if (bodyArcPoints.visible) {
        for (let i = 0; i < bodyArcCount; i++) {
          const jName = bodyFireJoints[i % bodyFireJoints.length];
          ragdoll.getJointPosition(jName, jointScratch);
          const ang = tElapsed * 28 + i * 2.17;
          const rad = 0.06 + ((i * 0.19 + tElapsed * 4.5) % 0.28);
          bodyArcPos[i * 3] = jointScratch.x + Math.cos(ang) * rad;
          bodyArcPos[i * 3 + 1] = Math.max(0.06, jointScratch.y + Math.sin(ang * 1.3) * 0.22);
          bodyArcPos[i * 3 + 2] = jointScratch.z + Math.sin(ang) * rad;
        }
        bodyArcAttr.needsUpdate = true;
        bodyArcPoints.material.opacity = clamp01(shockIntensity);
      }

      ragdoll.getJointPosition('spine', jointScratch);
      bodyFireLight.visible = shockIntensity > 0.08;
      bodyFireLight.color.set('#b8d8ff');
      bodyFireLight.position.set(jointScratch.x, jointScratch.y + 0.6, jointScratch.z);
      bodyFireLight.intensity = shockIntensity * 28;

      bodySmokePoints.visible = true;
      for (let i = 0; i < bodySmokeCount; i++) {
        const jName = bodyFireJoints[(i * 3) % bodyFireJoints.length];
        ragdoll.getJointPosition(jName, jointScratch);
        const phase = ((tElapsed * 0.65 + i * 0.29) % 1.0);
        const swirl = tElapsed * 1.0 + i;
        bodySmokePos[i * 3] = jointScratch.x + Math.cos(swirl) * (0.15 + phase * 0.45);
        bodySmokePos[i * 3 + 1] = jointScratch.y + 0.25 + phase * 2.2;
        bodySmokePos[i * 3 + 2] = jointScratch.z + Math.sin(swirl) * (0.15 + phase * 0.45);
      }
      bodySmokeAttr.needsUpdate = true;
      bodySmokeMat.opacity = 0.12 + clamp01(tElapsed / 1.8) * 0.22;
      return;
    }
    if (trapType === 'flamethrower') {
      burnProgress = clamp01(tElapsed / 2.2);
      const extinguishT = smooth01((tElapsed - 3.2) / 3.0);
      const fireActive = extinguishT < 0.96;
      bodyFirePoints.visible = fireActive;
      bodySmokePoints.visible = true;
      bodyFireLight.visible = fireActive;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;

      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(charColor, burnProgress * 0.94);
        entry.mat.roughness = lerp(entry.baseRough, 0.96, burnProgress);
        entry.mat.emissive?.setRGB(1.0, 0.24, 0.04);
        if ('emissiveIntensity' in entry.mat) {
          const ember = tElapsed < 2.2 ? (0.45 + 0.35 * Math.sin(tElapsed * 18)) : lerp(0.45, 0.06, extinguishT);
          entry.mat.emissiveIntensity = burnProgress * ember;
        }
      }

      if (fireActive) {
        ragdoll.getJointPosition('spine', jointScratch);
        bodyFireLight.color.set('#ff5c18');
        bodyFireLight.position.set(jointScratch.x, jointScratch.y + 0.6, jointScratch.z);
        bodyFireLight.intensity = lerp(18, 0, extinguishT) + 5 * (1 - extinguishT) * Math.sin(tElapsed * 22);

        const flameHeight = lerp(1.15, 0.25, extinguishT);
        for (let i = 0; i < bodyFireCount; i++) {
          const jName = bodyFireJoints[i % bodyFireJoints.length];
          ragdoll.getJointPosition(jName, jointScratch);
          const phase = ((tElapsed * 2.1 + i * 0.17) % 1.0);
          const ang = i * 2.399 + tElapsed * 2.4;
          const rad = 0.08 + phase * 0.28;
          bodyFirePos[i * 3] = jointScratch.x + Math.cos(ang) * rad;
          bodyFirePos[i * 3 + 1] = Math.max(0.08, jointScratch.y + phase * flameHeight);
          bodyFirePos[i * 3 + 2] = jointScratch.z + Math.sin(ang) * rad;
        }
        bodyFireAttr.needsUpdate = true;
        bodyFireMat.opacity = lerp(0.94, 0, extinguishT);
      }

      bodySmokeMat.color.set('#14100e');
      for (let i = 0; i < bodySmokeCount; i++) {
        const jName = bodyFireJoints[(i * 3) % bodyFireJoints.length];
        ragdoll.getJointPosition(jName, jointScratch);
        const phase = ((tElapsed * 0.65 + i * 0.29) % 1.0);
        const swirl = tElapsed * 1.1 + i;
        bodySmokePos[i * 3] = jointScratch.x + Math.cos(swirl) * (0.15 + phase * 0.55);
        bodySmokePos[i * 3 + 1] = jointScratch.y + 0.25 + phase * 2.6;
        bodySmokePos[i * 3 + 2] = jointScratch.z + Math.sin(swirl) * (0.15 + phase * 0.55);
      }
      bodySmokeAttr.needsUpdate = true;
      bodySmokeMat.opacity = lerp(0.28 + burnProgress * 0.50, 0.46, extinguishT);
      return;
    }

    if (trapType === 'steam-autoclave') {
      const scaldProgress = clamp01(tElapsed / 1.8);
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = true;
      bodyArcPoints.visible = false;

      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(scaldColor, scaldProgress * 0.72);
        entry.mat.roughness = lerp(entry.baseRough, 0.22, scaldProgress);
      }

      for (let i = 0; i < bodySteamCount; i++) {
        const jName = bodyFireJoints[i % bodyFireJoints.length];
        ragdoll.getJointPosition(jName, jointScratch);
        const phase = ((tElapsed * 1.45 + i * 0.19) % 1.0);
        const swirl = tElapsed * 2.2 + i * 1.7;
        const rad = 0.14 + phase * 0.55;
        bodySteamPos[i * 3] = jointScratch.x + Math.cos(swirl) * rad;
        bodySteamPos[i * 3 + 1] = jointScratch.y + 0.08 + phase * 2.25;
        bodySteamPos[i * 3 + 2] = jointScratch.z + Math.sin(swirl) * rad;
      }
      bodySteamAttr.needsUpdate = true;
      bodySteamMat.opacity = 0.34 + scaldProgress * 0.44;
      return;
    }

    if (trapType === 'induction-furnace') {
      burnProgress = clamp01(tElapsed / 1.9);
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = true;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;

      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(charColor, burnProgress * 0.92);
        entry.mat.roughness = lerp(entry.baseRough, 0.96, burnProgress);
        entry.mat.emissive?.setRGB(1.0, lerp(0.22, 0.58, burnProgress), lerp(0.03, 0.14, burnProgress));
        if ('emissiveIntensity' in entry.mat) {
          const cool = clamp01((tElapsed - 2.1) / 1.4);
          const ember = lerp(1.85, 0.22, cool);
          entry.mat.emissiveIntensity = burnProgress * ember;
        }
      }

      for (let i = 0; i < bodySmokeCount; i++) {
        const jName = bodyFireJoints[(i * 3) % bodyFireJoints.length];
        ragdoll.getJointPosition(jName, jointScratch);
        const phase = ((tElapsed * 0.72 + i * 0.27) % 1.0);
        const swirl = tElapsed * 1.2 + i;
        bodySmokePos[i * 3] = jointScratch.x + Math.cos(swirl) * (0.12 + phase * 0.48);
        bodySmokePos[i * 3 + 1] = jointScratch.y + 0.20 + phase * 2.4;
        bodySmokePos[i * 3 + 2] = jointScratch.z + Math.sin(swirl) * (0.12 + phase * 0.48);
      }
      bodySmokeAttr.needsUpdate = true;
      bodySmokeMat.opacity = 0.16 + burnProgress * 0.34;
      return;
    }

    if (trapType === 'acid-spray') {
      meltProgress = clamp01((tElapsed - 0.30) / 2.1);
      const dissipate = smooth01((tElapsed - 3.0) / 3.0);
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      bodyArcPoints.visible = false;
      meltPuddle.visible = meltProgress > 0.02;
      bodySteamPoints.visible = dissipate < 0.96;

      // Dissolve suit/flesh meshes independently while keeping segment transforms live for the skeleton
      const fleshScale = lerp(1.0, 0.12, meltProgress);
      const hideFlesh = meltProgress >= 0.94;
      for (const mesh of fleshMeshes) {
        mesh.visible = !hideFlesh;
        mesh.scale.set(fleshScale, fleshScale, fleshScale);
      }
      const showSkeleton = meltProgress > 0.16;
      for (const bg of boneGroups) bg.visible = showSkeleton;
      boneMat.emissive.setRGB(0.26, 0.78, 0.14);
      boneMat.emissiveIntensity = showSkeleton ? (0.42 * (1 - dissipate) + 0.02) : 0;

      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(meltColor, meltProgress * 0.85);
        entry.mat.roughness = lerp(entry.baseRough, 0.16, meltProgress);
        entry.mat.emissive?.setRGB(0.24, 0.70, 0.12);
        if ('emissiveIntensity' in entry.mat) {
          entry.mat.emissiveIntensity = meltProgress * (1 - dissipate * 0.75) * (0.34 + 0.08 * Math.sin(tElapsed * 11));
        }
      }

      ragdoll.getJointPosition('spine', jointScratch);
      meltPuddle.position.set(jointScratch.x, 0.025, jointScratch.z);
      const puddleR = 0.35 + meltProgress * 2.25;
      meltPuddle.scale.set(puddleR, 1, puddleR * 1.12);
      meltPuddleMat.opacity = lerp(0.25 + meltProgress * 0.57, 0.14, dissipate);

      for (let i = 0; i < bodySteamCount; i++) {
        const jName = bodyFireJoints[i % bodyFireJoints.length];
        ragdoll.getJointPosition(jName, jointScratch);
        const phase = ((tElapsed * 1.35 + i * 0.23) % 1.0);
        const ang = i * 2.399 + tElapsed * 0.8;
        const rad = 0.18 + phase * (0.4 + meltProgress * 1.4);
        bodySteamPos[i * 3] = jointScratch.x + Math.cos(ang) * rad;
        bodySteamPos[i * 3 + 1] = 0.10 + phase * 1.85;
        bodySteamPos[i * 3 + 2] = jointScratch.z + Math.sin(ang) * rad;
      }
      bodySteamAttr.needsUpdate = true;
      bodySteamMat.opacity = lerp(0.30 + meltProgress * 0.42, 0.12, dissipate);
      return;
    }

    if (trapType === 'needle-loom') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      const t = phase === 'fallen' && tElapsed < 3.6 ? 2.40 + Math.max(1.2, tElapsed) : tElapsed;
      if (t >= 2.40) {
        stepSeveredPieces(t, worldX, worldZ, worldYaw, 2.40, 0.72, 0.65);
      }
      return;
    }

    if (trapType === 'floor-maw') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      if (tElapsed >= 0.42) {
        if (!severed && tElapsed > 0.65) {
          ragdoll.reset();
          syncMeshes();
        }
        stepSeveredPieces(tElapsed, worldX, worldZ, worldYaw, 0.42, 1.35, 1.35);
      }
      return;
    }

    if (trapType === 'hemorrhage-dart') {
      const bloatDur = TRAP_CUTSCENE_TIMING.DART_BURST_AT - TRAP_CUTSCENE_TIMING.DART_CUT_AT;
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      if (phase !== 'fallen' && tElapsed < bloatDur) {
        const bloat = smooth01(tElapsed / bloatDur);
        const pulse = 0.6 + 0.4 * Math.sin(tElapsed * 32);
        for (const seg of allSegments) {
          seg.scale.set(1 + bloat * 1.10, 1 + bloat * 0.36, 1 + bloat * 1.10);
        }
        for (const entry of trackedMats) {
          entry.mat.emissive?.setRGB(0.85, 0.08, 0.10);
          if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = bloat * (0.55 + 0.55 * pulse);
        }
      } else {
        for (const seg of allSegments) {
      seg.visible = true;
      seg.scale.set(1, 1, 1);
    }
        for (const entry of trackedMats) {
          entry.mat.color.copy(entry.baseColor).lerp(soakColor, 0.88);
          if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = 0.18;
        }
        const pieceT = phase === 'fallen' ? Math.max(tElapsed, bloatDur + 1.5) : tElapsed;
        stepSeveredPieces(pieceT, worldX, worldZ, worldYaw, bloatDur, 1.55, 1.35);
      }
      return;
    }

    resetEffects();
  }

  function setHeadVisible(visible) {
    headSeg.visible = Boolean(visible);
  }

  function resetPose() {
    ragdoll.reset();
    launchedTrap = null;
    lastSteppedElapsed = 0;
    headSeg.visible = true;
    resetEffects();
    syncMeshes();
  }

  const upperHalfSegs = [
    spineSeg, chestSeg, headSeg,
    leftUpperArm, leftForearm, rightUpperArm, rightForearm
  ];
  const lowerHalfSegs = [
    pelvisSeg, leftThigh, leftShin, leftBoot, rightThigh, rightShin, rightBoot
  ];

  const GRAPPLE_LIMB_INDICES = [
    [5, 6],   // lElbow, lHand
    [8, 9],   // rElbow, rHand
    [11, 12], // lKnee, lFoot
    [14, 15]  // rKnee, rFoot
  ];

  const GRAPPLE_SHOOT_OFFSETS = [0.95, 1.40, 0.00, 0.45];

  function updatePendulumFigure(phase, tElapsed) {
    resetEffects();
    effectElapsed = tElapsed;
    if (phase === 'grapple') {
      const ropeStart = TRAP_CUTSCENE_TIMING.PENDULUM_ROPE_START;
      const breath = Math.sin(tElapsed * 4.2) * 0.015;
      for (let i = 0; i < ragdoll.jointCount; i++) {
        const g = PENDULUM_GRAPPLE_JOINTS[i];
        ragdoll.x[i] = g[0];
        ragdoll.y[i] = g[1] + (i === 2 || i === 3 ? breath : 0);
        ragdoll.z[i] = g[2];
      }
      for (let r = 0; r < 4; r++) {
        const landAt = ropeStart + GRAPPLE_SHOOT_OFFSETS[r] + 0.35;
        if (tElapsed >= landAt) {
          const post = tElapsed - landAt;
          const jerk = Math.exp(-post * 5.0) * Math.sin(post * 32) * 0.09;
          const side = (r & 1) ? 1 : -1;
          const dirZ = r < 2 ? -1 : 1;
          const [midIdx, tipIdx] = GRAPPLE_LIMB_INDICES[r];
          ragdoll.x[tipIdx] += side * jerk * 0.7;
          ragdoll.z[tipIdx] += dirZ * jerk;
          ragdoll.x[midIdx] += side * jerk * 0.35;
          ragdoll.z[midIdx] += dirZ * jerk * 0.45;
        }
      }
      severed = false;
      syncMeshes();
      return;
    }

    const hoistDur = TRAP_CUTSCENE_TIMING.PENDULUM_SUSPEND_END - TRAP_CUTSCENE_TIMING.PENDULUM_CUT_AT;
    const bisectLocal = TRAP_CUTSCENE_TIMING.PENDULUM_BISECT_AT - TRAP_CUTSCENE_TIMING.PENDULUM_CUT_AT;
    const t = phase === 'fallen' && tElapsed < bisectLocal
      ? bisectLocal + Math.max(1.2, tElapsed)
      : tElapsed;

    if (t < hoistDur) {
      const hoistT = smooth01(t / hoistDur);
      for (let i = 0; i < ragdoll.jointCount; i++) {
        const s = PENDULUM_GRAPPLE_JOINTS[i];
        const h = PENDULUM_HORIZ_JOINTS[i];
        ragdoll.x[i] = lerp(s[0], h[0], hoistT);
        ragdoll.y[i] = lerp(s[1], h[1], hoistT);
        ragdoll.z[i] = lerp(s[2], h[2], hoistT);
      }
      severed = false;
      syncMeshes();
      return;
    }

    if (t < bisectLocal) {
      const strain = clamp01((t - hoistDur) / Math.max(0.1, bisectLocal - hoistDur));
      const quiver = Math.sin(t * 28) * 0.025 * strain;
      for (let i = 0; i < ragdoll.jointCount; i++) {
        const h = PENDULUM_HORIZ_JOINTS[i];
        ragdoll.x[i] = h[0] + (i < 10 ? quiver : -quiver * 0.6);
        ragdoll.y[i] = h[1] + Math.cos(t * 22 + i) * 0.015;
        ragdoll.z[i] = h[2];
      }
      severed = false;
      syncMeshes();
      return;
    }

    const post = t - bisectLocal;
    for (let i = 0; i < ragdoll.jointCount; i++) {
      const h = PENDULUM_HORIZ_JOINTS[i];
      ragdoll.x[i] = h[0];
      ragdoll.y[i] = h[1];
      ragdoll.z[i] = h[2];
    }
    syncMeshes();
    severed = true;

    const pullT = post < 0.48 ? smooth01(post / 0.24) : 1;
    const pullZ = PENDULUM_SPLIT_PULL * pullT;
    const dropT = post >= 0.48 ? smooth01((post - 0.48) / 0.55) : 0;
    const bounce = post > 0.90 && post < 1.25
      ? Math.sin(((post - 0.90) / 0.35) * Math.PI) * 0.14
      : 0;
    const currentY = lerp(PENDULUM_SUSPEND_Y, 0.30, dropT) + bounce;
    const dropY = PENDULUM_SUSPEND_Y - currentY;

    for (const seg of upperHalfSegs) {
      seg.position.y -= dropY;
      seg.position.z -= pullZ;
    }
    for (const seg of lowerHalfSegs) {
      seg.position.y -= dropY;
      seg.position.z += pullZ;
    }
  }

  const HOOK_LIMB_JOINTS = [
    [11, -1, 0], // 0: lKnee
    [14, 1, 0],  // 1: rKnee
    [6, -1, 0],  // 2: lHand
    [9, 1, 0],   // 3: rHand
    [5, -1, 0],  // 4: lElbow
    [8, 1, 0],   // 5: rElbow
    [4, 0, 1],   // 6: lShoulder
    [7, 0, 1],   // 7: rShoulder
    [2, 0, 1],   // 8: chest
    [3, 0, 1]    // 9: head
  ];

  function updateChainHooksFigure(phase, tElapsed, worldX, worldZ, worldYaw) {
    bodyFirePoints.visible = false;
    bodySmokePoints.visible = false;
    bodySmokeMat.color.set('#2b2726');
    bodyFireLight.visible = false;
    meltPuddle.visible = false;
    bodySteamPoints.visible = false;
    bodyArcPoints.visible = false;

    const t = phase === 'fallen' && tElapsed < 1.35 ? 1.35 + Math.max(0.4, tElapsed) : tElapsed;
    if (phase === 'grapple' || t < 1.35) {
      severed = false;
      for (let i = 0; i < ragdoll.jointCount; i++) {
        const g = HOOK_GRAPPLE_JOINTS[i];
        ragdoll.x[i] = g[0];
        ragdoll.y[i] = g[1];
        ragdoll.z[i] = g[2];
      }
      if (phase === 'grapple') {
        const volleyStart = TRAP_CUTSCENE_TIMING.HOOK_VOLLEY_START;
        for (let r = 0; r < 10; r++) {
          const landAt = volleyStart + r * 0.33 + 0.26;
          if (tElapsed >= landAt) {
            const post = tElapsed - landAt;
            const jerk = Math.exp(-post * 5.2) * Math.sin(post * 34) * 0.085;
            const [jIdx, sx, sz] = HOOK_LIMB_JOINTS[r];
            ragdoll.x[jIdx] += sx * jerk;
            ragdoll.z[jIdx] += sz * jerk + 0.02 * (r < 6 ? 1 : 0);
          }
        }
      } else {
        const strain = clamp01(t / 1.35);
        const tremor = Math.sin(t * 36) * 0.022 * strain;
        for (let i = 0; i < ragdoll.jointCount; i++) {
          if (i !== 0 && i !== 12 && i !== 15) {
            ragdoll.x[i] += (i & 1 ? 1 : -1) * tremor;
            ragdoll.z[i] += Math.cos(t * 28 + i) * 0.014 * strain;
          }
        }
      }
      syncMeshes();
      return;
    }

    if (!severed) {
      for (let i = 0; i < ragdoll.jointCount; i++) {
        const g = HOOK_GRAPPLE_JOINTS[i];
        ragdoll.x[i] = g[0];
        ragdoll.y[i] = g[1];
        ragdoll.z[i] = g[2];
      }
      syncMeshes();
    }
    stepSeveredPieces(t, worldX, worldZ, worldYaw, 1.35, 1.35, 1.15);
  }

  const VORTEX_IMPALE_JOINTS = [11, 14, 6, 9, 0, 1, 4, 7, 2, 3];

  function updateVortexGrapple(tElapsed) {
    resetEffects();
    effectElapsed = tElapsed;
    severed = false;
    const sway = Math.sin(tElapsed * 14) * 0.035;
    for (let i = 0; i < ragdoll.jointCount; i++) {
      const g = VORTEX_GRAPPLE_JOINTS[i];
      const upperScale = i <= 9 && i !== 0 ? 1.0 : 0.25;
      ragdoll.x[i] = g[0] + sway * upperScale;
      ragdoll.y[i] = g[1] + Math.cos(tElapsed * 11 + i) * 0.015 * upperScale;
      ragdoll.z[i] = g[2];
    }
    for (let r = 0; r < VORTEX_IMPALE_TIMES.length; r++) {
      const hitAt = VORTEX_IMPALE_TIMES[r];
      if (tElapsed >= hitAt) {
        const post = tElapsed - hitAt;
        const recoil = Math.exp(-post * 6.0) * Math.sin(post * 36) * 0.095;
        const jIdx = VORTEX_IMPALE_JOINTS[r];
        ragdoll.x[jIdx] += (r & 1 ? 1 : -1) * recoil;
        ragdoll.z[jIdx] -= Math.abs(recoil) * 0.7;
      }
    }
    syncMeshes();
  }

  function updateDartGrapple(elapsed) {
    bodyFirePoints.visible = false;
    bodySmokePoints.visible = false;
    bodyFireLight.visible = false;
    meltPuddle.visible = false;
    bodySteamPoints.visible = false;
    bodyArcPoints.visible = false;
    severed = false;
    setStandingPose();
    const pullAt = TRAP_CUTSCENE_TIMING.DART_PULL_AT;
    const reachT = smooth01((elapsed - (pullAt - 0.45)) / 0.45);
    const pullT = smooth01((elapsed - pullAt) / 0.48);
    const inspectT = Math.max(0, elapsed - (pullAt + 0.48));
    const swayX = Math.sin(inspectT * 1.9) * 0.08;
    const swayY = Math.cos(inspectT * 2.4) * 0.04;
    // fallenFigure is rotated Math.PI in Beat 1 (facing -Z), so local left arm (x < 0) is viewer's right arm
    const restEx = RAGDOLL_JOINTS[5].pos[0];
    const restEy = RAGDOLL_JOINTS[5].pos[1];
    const restEz = RAGDOLL_JOINTS[5].pos[2];
    const restHx = RAGDOLL_JOINTS[6].pos[0];
    const restHy = RAGDOLL_JOINTS[6].pos[1];
    const restHz = RAGDOLL_JOINTS[6].pos[2];
    const ex = lerp(lerp(restEx, -0.56, reachT), -0.48, pullT);
    const ey = lerp(lerp(restEy, 3.74, reachT), 4.55, pullT);
    const ez = lerp(lerp(restEz, 0.56, reachT), 0.90, pullT);
    const hx = lerp(lerp(restHx, -0.04, reachT), -0.04 - swayX, pullT);
    const hy = lerp(lerp(restHy, 4.13, reachT), 5.24 + swayY, pullT);
    const hz = lerp(lerp(restHz, 0.60, reachT), 1.18, pullT);
    ragdoll.x[5] = ex;
    ragdoll.y[5] = ey;
    ragdoll.z[5] = ez;
    ragdoll.x[6] = hx;
    ragdoll.y[6] = hy;
    ragdoll.z[6] = hz;
    syncMeshes();
  }

  function setStandingPose() {
    for (let i = 0; i < RAGDOLL_JOINTS.length; i++) {
      const [jx, jy, jz] = RAGDOLL_JOINTS[i].pos;
      ragdoll.x[i] = jx;
      ragdoll.y[i] = jy;
      ragdoll.z[i] = jz;
    }
  }

  function setPose(phase, elapsed = 0, trapType = 'ferrofluid-orb', dtSec = null, worldX = 0, worldZ = 0, worldYaw = 0, waterDepth = null) {
    if (phase === 'alert') {
      resetPose();
      return;
    }
    if (!ragdoll.isActive() || launchedTrap !== trapType) {
      ragdoll.launch(trapType);
      launchedTrap = trapType;
      lastSteppedElapsed = 0;
      resetEffects();
    }
    if (trapType === 'pendulum-scythes' || trapType === 'chain-hooks' || (trapType === 'shrapnel-vortex' && phase === 'grapple')) {
      if (typeof dtSec === 'number' && Number.isFinite(dtSec)) {
        const clamped = Math.min(0.05, Math.max(0, dtSec));
        effectElapsed += clamped;
      } else {
        effectElapsed = Math.max(0, elapsed);
        lastSteppedElapsed = effectElapsed;
      }
      if (trapType === 'pendulum-scythes') updatePendulumFigure(phase, effectElapsed);
      else if (trapType === 'chain-hooks') updateChainHooksFigure(phase, effectElapsed, worldX, worldZ, worldYaw);
      else {
        vortexGrappled = true;
        updateVortexGrapple(effectElapsed);
      }
      return;
    }
    if (trapType === 'hemorrhage-dart' && phase === 'grapple') {
      dartGrappled = true;
      effectElapsed = Math.max(0, elapsed);
      updateDartGrapple(effectElapsed);
      return;
    }
    if (trapType === 'hemorrhage-dart' && phase !== 'grapple' && dartGrappled) {
      dartGrappled = false;
      ragdoll.launch('hemorrhage-dart');
      lastSteppedElapsed = 0;
    }
    if (trapType === 'shrapnel-vortex' && phase !== 'grapple' && vortexGrappled) {
      vortexGrappled = false;
      ragdoll.launch('shrapnel-vortex');
      lastSteppedElapsed = 0;
    }
    if (trapType === 'mangle-rollers' && phase === 'grapple') {
      mangleGrappled = true;
      effectElapsed = Math.max(0, elapsed);
      setStandingPose();
      const grabT = smooth01((effectElapsed - 0.12) / 0.35);
      const hoistEnd = TRAP_CUTSCENE_TIMING.MANGLE_HOIST_END;
      const hoistT = effectElapsed < 0.55 ? 0 : smooth01((effectElapsed - 0.55) / Math.max(0.1, hoistEnd - 0.55));
      const liftY = 2.45 * hoistT;
      // Raise real arms up and forward so wrists/shackles sit directly in the Beat 1 camera frame
      ragdoll.x[5] = lerp(RAGDOLL_JOINTS[5].pos[0], -0.58, grabT);
      ragdoll.y[5] = lerp(RAGDOLL_JOINTS[5].pos[1], 5.15, grabT);
      ragdoll.z[5] = lerp(RAGDOLL_JOINTS[5].pos[2], 0.48, grabT);
      ragdoll.x[8] = lerp(RAGDOLL_JOINTS[8].pos[0], 0.58, grabT);
      ragdoll.y[8] = lerp(RAGDOLL_JOINTS[8].pos[1], 5.15, grabT);
      ragdoll.z[8] = lerp(RAGDOLL_JOINTS[8].pos[2], 0.48, grabT);
      ragdoll.x[6] = lerp(RAGDOLL_JOINTS[6].pos[0], -0.46, grabT);
      ragdoll.y[6] = lerp(RAGDOLL_JOINTS[6].pos[1], 5.95, grabT);
      ragdoll.z[6] = lerp(RAGDOLL_JOINTS[6].pos[2], 0.72, grabT);
      ragdoll.x[9] = lerp(RAGDOLL_JOINTS[9].pos[0], 0.46, grabT);
      ragdoll.y[9] = lerp(RAGDOLL_JOINTS[9].pos[1], 5.95, grabT);
      ragdoll.z[9] = lerp(RAGDOLL_JOINTS[9].pos[2], 0.72, grabT);
      const kick = Math.sin(effectElapsed * 22) * 0.30 * hoistT;
      ragdoll.z[11] = kick * 0.6;  ragdoll.z[14] = -kick * 0.6;
      ragdoll.z[12] = kick;        ragdoll.z[15] = -kick;
      for (let i = 0; i < ragdoll.jointCount; i++) ragdoll.y[i] += liftY;
      syncMeshes();
      return;
    }
    if (trapType === 'mangle-rollers' && phase !== 'grapple' && mangleGrappled) {
      mangleGrappled = false;
    }
    if (trapType === 'mangle-rollers' && phase === 'impact') {
      if (typeof dtSec === 'number' && Number.isFinite(dtSec)) {
        effectElapsed += Math.min(0.05, Math.max(0, dtSec));
      } else {
        effectElapsed = Math.max(0, elapsed);
        lastSteppedElapsed = effectElapsed;
      }
      setStandingPose();
      // Arms stretched straight overhead to the chain shackles; legs pedaling desperately in mid-air
      const kick = Math.sin(effectElapsed * 26) * 0.34;
      ragdoll.x[5] = -0.78; ragdoll.y[5] = 4.95; ragdoll.z[5] = 0;
      ragdoll.x[8] = 0.78;  ragdoll.y[8] = 4.95; ragdoll.z[8] = 0;
      ragdoll.x[6] = -0.78; ragdoll.y[6] = 5.80; ragdoll.z[6] = 0;
      ragdoll.x[9] = 0.78;  ragdoll.y[9] = 5.80; ragdoll.z[9] = 0;
      ragdoll.z[11] = kick * 0.6;  ragdoll.z[14] = -kick * 0.6;
      ragdoll.z[12] = kick;        ragdoll.z[15] = -kick;
      syncMeshes();
      updateBodyTrapEffects('mangle-rollers', effectElapsed, worldX, worldZ, worldYaw, phase);
      return;
    }
    if (trapType === 'iron-maiden' && phase === 'impact') {
      const openLocal = TRAP_CUTSCENE_TIMING.MAIDEN_OPEN_AT - TRAP_CUTSCENE_TIMING.MAIDEN_CUT_AT;
      const slamLocal = TRAP_CUTSCENE_TIMING.MAIDEN_SLAM_AT - TRAP_CUTSCENE_TIMING.MAIDEN_CUT_AT;
      if (elapsed < openLocal) {
        maidenHeld = true;
        if (typeof dtSec === 'number' && Number.isFinite(dtSec)) {
          effectElapsed += Math.min(0.05, Math.max(0, dtSec));
        } else {
          effectElapsed = Math.max(0, elapsed);
          lastSteppedElapsed = effectElapsed;
        }
        setStandingPose();
        if (effectElapsed < slamLocal) {
          // Panic hands raised bracing against closing spiked doors
          const p = Math.sin(effectElapsed * 18) * 0.14;
          ragdoll.x[5] = -0.96; ragdoll.y[5] = 4.25; ragdoll.z[5] = 0.35 + p;
          ragdoll.x[8] = 0.96;  ragdoll.y[8] = 4.25; ragdoll.z[8] = 0.35 - p;
          ragdoll.x[6] = -0.78; ragdoll.y[6] = 4.78; ragdoll.z[6] = 0.58;
          ragdoll.x[9] = 0.78;  ragdoll.y[9] = 4.78; ragdoll.z[9] = 0.58;
        } else {
          const sh = Math.sin(effectElapsed * 48) * 0.04;
          ragdoll.x[3] += sh;
          ragdoll.x[2] += sh;
        }
        syncMeshes();
        updateBodyTrapEffects('iron-maiden', Math.max(0, effectElapsed - slamLocal), worldX, worldZ, worldYaw, phase);
        return;
      }
      if (maidenHeld) {
        maidenHeld = false;
        ragdoll.launch('iron-maiden');
        lastSteppedElapsed = 0;
      }
    }
    if (trapType === 'vacuum-breach' && phase === 'impact') {
      if (typeof dtSec === 'number' && Number.isFinite(dtSec)) {
        effectElapsed += Math.min(0.05, Math.max(0, dtSec));
      } else {
        effectElapsed = Math.max(0, elapsed);
        lastSteppedElapsed = effectElapsed;
      }
      // Pinned face-first against the -Z grate (local +Z = grate), limbs flailing backward into the room (-Z)
      const flail = Math.sin(effectElapsed * 36) * 0.28;
      const vib = Math.sin(effectElapsed * 62) * 0.03;
      setStandingPose();
      ragdoll.x[0] = vib * 0.5; ragdoll.y[0] = 3.05; ragdoll.z[0] = 0.05;
      ragdoll.x[1] = vib * 0.7; ragdoll.y[1] = 3.55; ragdoll.z[1] = 0.22;
      ragdoll.x[2] = vib;       ragdoll.y[2] = 4.08; ragdoll.z[2] = 0.34;
      ragdoll.x[3] = vib;       ragdoll.y[3] = 4.72; ragdoll.z[3] = 0.44;
      ragdoll.x[4] = -0.64;     ragdoll.y[4] = 4.05; ragdoll.z[4] = 0.28;
      ragdoll.x[7] = 0.64;      ragdoll.y[7] = 4.05; ragdoll.z[7] = 0.28;
      ragdoll.x[5] = -0.95;     ragdoll.y[5] = 4.25 + flail * 0.4; ragdoll.z[5] = -0.35;
      ragdoll.x[8] = 0.95;      ragdoll.y[8] = 4.25 - flail * 0.4; ragdoll.z[8] = -0.35;
      ragdoll.x[6] = -1.12;     ragdoll.y[6] = 4.65 + flail * 0.6; ragdoll.z[6] = -0.82;
      ragdoll.x[9] = 1.12;      ragdoll.y[9] = 4.65 - flail * 0.6; ragdoll.z[9] = -0.82;
      ragdoll.x[10] = -0.28;    ragdoll.y[10] = 2.85; ragdoll.z[10] = -0.05;
      ragdoll.x[13] = 0.28;     ragdoll.y[13] = 2.85; ragdoll.z[13] = -0.05;
      ragdoll.x[11] = -0.38;    ragdoll.y[11] = 2.25 + Math.abs(flail) * 0.45; ragdoll.z[11] = -0.78;
      ragdoll.x[14] = 0.38;     ragdoll.y[14] = 2.25 + Math.abs(flail) * 0.45; ragdoll.z[14] = -0.78;
      ragdoll.x[12] = -0.42;    ragdoll.y[12] = 1.78 - flail * 0.5; ragdoll.z[12] = -1.55;
      ragdoll.x[15] = 0.42;     ragdoll.y[15] = 1.78 + flail * 0.5; ragdoll.z[15] = -1.55;
      syncMeshes();
      updateBodyTrapEffects('vacuum-breach', effectElapsed, worldX, worldZ, worldYaw, phase);
      return;
    }
    if (trapType === 'ferrofluid-orb' && phase === 'impact') {
      ferroImpaled = true;
      if (typeof dtSec === 'number' && Number.isFinite(dtSec)) {
        effectElapsed += Math.min(0.05, Math.max(0, dtSec));
      } else {
        effectElapsed = Math.max(0, elapsed);
        lastSteppedElapsed = effectElapsed;
      }
      setStandingPose();
      if (effectElapsed >= 0.05) {
        const amp = Math.min(0.032, (effectElapsed - 0.05) * 0.04);
        for (let i = 1; i <= 9; i++) {
          ragdoll.x[i] += Math.sin(effectElapsed * 24 + i * 1.1) * amp;
          ragdoll.z[i] += Math.cos(effectElapsed * 19 + i * 0.9) * amp * 0.7;
        }
      }
      syncMeshes();
      updateBodyTrapEffects('ferrofluid-orb', effectElapsed, worldX, worldZ, worldYaw, phase);
      return;
    }
    if (trapType === 'ferrofluid-orb' && phase === 'fallen' && ferroImpaled) {
      ferroImpaled = false;
      ragdoll.launch('ferrofluid-orb');
      lastSteppedElapsed = 0;
    }
    if (typeof dtSec === 'number' && Number.isFinite(dtSec)) {
      const clamped = Math.min(0.05, Math.max(0, dtSec));
      effectElapsed += clamped;
      ragdoll.step(clamped, worldX, worldZ, worldYaw, waterDepth);
    } else {
      const targetElapsed = (trapType === 'centrifuge-room' && phase === 'fallen')
        ? Math.max(Math.max(0, elapsed), 3.2)
        : Math.max(0, elapsed);
      effectElapsed = targetElapsed;
      const delta = Math.max(0, targetElapsed - lastSteppedElapsed);
      const steps = Math.min(240, Math.ceil(delta / (1 / 60)));
      const sub = steps > 0 ? delta / steps : 0;
      for (let i = 0; i < steps; i++) {
        ragdoll.step(sub, worldX, worldZ, worldYaw, waterDepth);
      }
      lastSteppedElapsed = targetElapsed;
    }
    if (!severed) syncMeshes();
    updateBodyTrapEffects(trapType, effectElapsed, worldX, worldZ, worldYaw, phase);
  }

  function getFocusLocal(out) {
    if (severed) {
      out.copy(chestSeg.position);
      return out;
    }
    ragdoll.getJointPosition('spine', out);
    return out;
  }

  function getEffectState() {
    return {
      burnProgress,
      meltProgress,
      jamProgress,
      freezeProgress,
      shockIntensity,
      severed,
      fireVisible: bodyFirePoints.visible,
      meltVisible: meltPuddle.visible,
      skeletonVisible: boneGroups[0]?.visible ?? false,
      headExploded: !headSeg.visible && neckStump.visible
    };
  }

  resetPose();
  group.userData.ragdoll = ragdoll;
  group.userData.segments = {
    pelvisSeg, spineSeg, chestSeg, headSeg,
    leftUpperArm, leftForearm, rightUpperArm, rightForearm,
    leftThigh, leftShin, leftBoot, rightThigh, rightShin, rightBoot
  };
  group.userData.setPose = setPose;
  group.userData.resetPose = resetPose;
  group.userData.setHeadVisible = setHeadVisible;
  group.userData.getFocusLocal = getFocusLocal;
  group.userData.getEffectState = getEffectState;

  return group;
}
