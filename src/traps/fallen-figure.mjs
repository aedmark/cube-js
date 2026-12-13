import { createRagdollSkeleton } from '../ragdoll.mjs';
import {
  HALF, clamp01, lerp, makeDropletSpriteMap, makeFabricMaps, makeFlameSpriteMap, makeSmokeSpriteMap, smooth01
} from './shared.mjs';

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

  const makeMesh = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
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
  group.add(pelvisSeg);

  const spineSeg = new T.Group();
  makeMesh(spineSeg, new T.CylinderGeometry(0.41, 0.44, 0.72, 12), suitMat, 0, 0, 0);
  makeMesh(spineSeg, new T.BoxGeometry(0.06, 0.70, 0.04), metalMat, 0, 0, 0.41);
  group.add(spineSeg);

  const chestSeg = new T.Group();
  makeMesh(chestSeg, new T.BoxGeometry(1.14, 0.76, 0.58), suitMat, 0, 0.02, 0);
  makeMesh(chestSeg, new T.CylinderGeometry(0.44, 0.42, 0.26, 12), suitMat, 0, 0.38, 0, 0, 0, Math.PI / 2);
  makeMesh(chestSeg, new T.BoxGeometry(0.06, 0.70, 0.05), metalMat, 0, 0, 0.29);
  makeMesh(chestSeg, new T.BoxGeometry(0.28, 0.28, 0.06), trimMat, -0.30, 0.06, 0.29);
  makeMesh(chestSeg, new T.BoxGeometry(0.28, 0.08, 0.07), strapMat, -0.30, 0.20, 0.29);
  makeMesh(chestSeg, new T.BoxGeometry(0.24, 0.14, 0.05), trimMat, 0.30, 0.14, 0.29);
  makeMesh(chestSeg, new T.CylinderGeometry(0.21, 0.24, 0.16, 12), trimMat, 0, 0.44, 0.02);
  makeMesh(chestSeg, new T.CylinderGeometry(0.17, 0.19, 0.17, 12), undershirtMat, 0, 0.45, 0.03);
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
  group.add(headSeg);

  function buildUpperArm() {
    const g = new T.Group();
    makeMesh(g, new T.SphereGeometry(0.17, 10, 10), suitMat, 0, 0.38, 0);
    makeMesh(g, new T.CapsuleGeometry(0.125, 0.58, 6, 10), suitMat, 0, 0, 0);
    makeMesh(g, new T.SphereGeometry(0.115, 10, 8), trimMat, 0, -0.40, -0.02);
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
    group.add(g);
    return g;
  }

  function buildThigh(side) {
    const g = new T.Group();
    makeMesh(g, new T.CapsuleGeometry(0.17, 0.88, 6, 10), suitMat, 0, 0, 0);
    makeMesh(g, new T.BoxGeometry(0.08, 0.36, 0.28), trimMat, side * 0.17, 0, 0.02);
    makeMesh(g, new T.BoxGeometry(0.22, 0.24, 0.13), strapMat, 0, -0.58, 0.12);
    group.add(g);
    return g;
  }

  function buildShin() {
    const g = new T.Group();
    makeMesh(g, new T.CapsuleGeometry(0.14, 0.88, 6, 10), suitMat, 0, 0, 0);
    makeMesh(g, new T.CylinderGeometry(0.14, 0.15, 0.20, 10), strapMat, 0, -0.50, 0);
    group.add(g);
    return g;
  }

  function buildBoot() {
    const g = new T.Group();
    makeMesh(g, new T.CylinderGeometry(0.14, 0.15, 0.20, 10), strapMat, 0, 0.04, 0);
    makeMesh(g, new T.BoxGeometry(0.24, 0.16, 0.44), strapMat, 0, -0.06, 0.11);
    makeMesh(g, new T.SphereGeometry(0.12, 10, 8), strapMat, 0, -0.06, 0.28);
    makeMesh(g, new T.BoxGeometry(0.26, 0.06, 0.48), undershirtMat, 0, -0.15, 0.12);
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
  let freezeProgress = 0;
  let shockIntensity = 0;
  let severed = false;
  let pieceSimElapsed = 0;

  function resetEffects() {
    effectElapsed = 0;
    burnProgress = 0;
    meltProgress = 0;
    freezeProgress = 0;
    shockIntensity = 0;
    severed = false;
    pieceSimElapsed = 0;
    for (const seg of allSegments) seg.scale.set(1, 1, 1);
    for (const entry of trackedMats) {
      entry.mat.color.copy(entry.baseColor);
      entry.mat.roughness = entry.baseRough;
      entry.mat.emissive?.setHex(0x000000);
      if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = 0;
    }
    bodyFirePoints.visible = false;
    bodySmokePoints.visible = false;
    bodyFireLight.visible = false;
    bodyFireLight.intensity = 0;
    meltPuddle.visible = false;
    meltPuddle.scale.set(1, 1, 1);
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

  function updateBodyTrapEffects(trapType, tElapsed, worldX = 0, worldZ = 0, worldYaw = 0) {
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
    if (trapType === 'razor-wire') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      if (tElapsed >= 0.62) {
        stepSeveredPieces(tElapsed, worldX, worldZ, worldYaw, 0.62, 0.82, 0.80);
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
      const heat = clamp01(1 - Math.max(0, tElapsed - 0.5) / 3.2) * smooth01(tElapsed / 0.35);
      for (const entry of trackedMats) {
        entry.mat.emissive?.setRGB(1.0, 0.28, 0.06);
        if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = heat * 0.72;
      }
      if (tElapsed >= 0.72) {
        stepSeveredPieces(tElapsed, worldX, worldZ, worldYaw, 0.72, 0.36, 0.30);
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
      bodyFirePoints.visible = true;
      bodySmokePoints.visible = true;
      bodyFireLight.visible = true;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;

      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(charColor, burnProgress * 0.88);
        entry.mat.roughness = lerp(entry.baseRough, 0.95, burnProgress);
        entry.mat.emissive?.setRGB(1.0, 0.24, 0.04);
        if ('emissiveIntensity' in entry.mat) {
          const ember = tElapsed < 2.2 ? (0.45 + 0.35 * Math.sin(tElapsed * 18)) : 0.22;
          entry.mat.emissiveIntensity = burnProgress * ember;
        }
      }

      ragdoll.getJointPosition('spine', jointScratch);
      bodyFireLight.color.set('#ff5c18');
      bodyFireLight.position.set(jointScratch.x, jointScratch.y + 0.6, jointScratch.z);
      bodyFireLight.intensity = (tElapsed < 2.0 ? 22 : 10) + 6 * Math.sin(tElapsed * 22);

      for (let i = 0; i < bodyFireCount; i++) {
        const jName = bodyFireJoints[i % bodyFireJoints.length];
        ragdoll.getJointPosition(jName, jointScratch);
        const phase = ((tElapsed * 2.1 + i * 0.17) % 1.0);
        const ang = i * 2.399 + tElapsed * 2.4;
        const rad = 0.08 + phase * 0.28;
        bodyFirePos[i * 3] = jointScratch.x + Math.cos(ang) * rad;
        bodyFirePos[i * 3 + 1] = Math.max(0.08, jointScratch.y + phase * 1.15);
        bodyFirePos[i * 3 + 2] = jointScratch.z + Math.sin(ang) * rad;
      }
      bodyFireAttr.needsUpdate = true;
      bodyFireMat.opacity = tElapsed < 2.5 ? 0.90 : 0.62;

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
      bodySmokeMat.opacity = 0.18 + burnProgress * 0.36;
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
        entry.mat.emissive?.setRGB(1.0, 0.22, 0.03);
        if ('emissiveIntensity' in entry.mat) {
          const ember = tElapsed < 2.2 ? (0.58 + 0.28 * Math.sin(tElapsed * 24)) : 0.16;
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

    if (trapType === 'gamma-pulse') {
      burnProgress = clamp01(tElapsed / 2.1);
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = true;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;

      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(charColor, burnProgress * 0.84);
        entry.mat.roughness = lerp(entry.baseRough, 0.92, burnProgress);
        entry.mat.emissive?.setRGB(0.16, 0.66, 1.0);
        if ('emissiveIntensity' in entry.mat) {
          const rad = tElapsed < 2.4 ? (0.72 + 0.24 * Math.sin(tElapsed * 36)) : 0.18;
          entry.mat.emissiveIntensity = burnProgress * rad;
        }
      }

      for (let i = 0; i < bodySmokeCount; i++) {
        const jName = bodyFireJoints[(i * 3) % bodyFireJoints.length];
        ragdoll.getJointPosition(jName, jointScratch);
        const phase = ((tElapsed * 0.68 + i * 0.29) % 1.0);
        const swirl = tElapsed * 1.4 + i;
        bodySmokePos[i * 3] = jointScratch.x + Math.cos(swirl) * (0.10 + phase * 0.42);
        bodySmokePos[i * 3 + 1] = jointScratch.y + 0.18 + phase * 2.1;
        bodySmokePos[i * 3 + 2] = jointScratch.z + Math.sin(swirl) * (0.10 + phase * 0.42);
      }
      bodySmokeAttr.needsUpdate = true;
      bodySmokeMat.opacity = 0.14 + burnProgress * 0.26;
      return;
    }

    if (trapType === 'acid-spray') {
      meltProgress = clamp01((tElapsed - 0.30) / 2.6);
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      bodyArcPoints.visible = false;
      meltPuddle.visible = meltProgress > 0.02;
      bodySteamPoints.visible = true;

      const scaleY = lerp(1.0, 0.16, meltProgress);
      const scaleXZ = lerp(1.0, 1.34, meltProgress);
      for (const seg of allSegments) {
        seg.scale.set(scaleXZ, scaleY, scaleXZ);
        if (meltProgress > 0) {
          seg.position.y = lerp(seg.position.y, 0.07, meltProgress * 0.85);
        }
      }

      for (const entry of trackedMats) {
        entry.mat.color.copy(entry.baseColor).lerp(meltColor, meltProgress * 0.85);
        entry.mat.roughness = lerp(entry.baseRough, 0.16, meltProgress);
        entry.mat.emissive?.setRGB(0.24, 0.70, 0.12);
        if ('emissiveIntensity' in entry.mat) {
          entry.mat.emissiveIntensity = meltProgress * (0.34 + 0.08 * Math.sin(tElapsed * 11));
        }
      }

      ragdoll.getJointPosition('spine', jointScratch);
      meltPuddle.position.set(jointScratch.x, 0.025, jointScratch.z);
      const puddleR = 0.35 + meltProgress * 2.25;
      meltPuddle.scale.set(puddleR, 1, puddleR * 1.12);
      meltPuddleMat.opacity = 0.25 + meltProgress * 0.65;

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
      bodySteamMat.opacity = 0.30 + meltProgress * 0.45;
      return;
    }

    if (trapType === 'chain-hooks') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      if (tElapsed >= 1.35) {
        stepSeveredPieces(tElapsed, worldX, worldZ, worldYaw, 1.35, 1.35, 1.15);
      }
      return;
    }

    if (trapType === 'pendulum-scythes') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      if (tElapsed >= 0.40) {
        stepSeveredPieces(tElapsed, worldX, worldZ, worldYaw, 0.40, 0.92, 0.72);
      }
      return;
    }

    if (trapType === 'needle-loom') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      if (tElapsed >= 0.46) {
        stepSeveredPieces(tElapsed, worldX, worldZ, worldYaw, 0.46, 0.58, 0.45);
      }
      return;
    }

    if (trapType === 'hemorrhage-dart') {
      bodyFirePoints.visible = false;
      bodySmokePoints.visible = false;
      bodyFireLight.visible = false;
      meltPuddle.visible = false;
      bodySteamPoints.visible = false;
      bodyArcPoints.visible = false;
      if (tElapsed < 1.05) {
        const bloat = smooth01(tElapsed / 1.05);
        const pulse = 0.6 + 0.4 * Math.sin(tElapsed * 28);
        for (const seg of allSegments) {
          seg.scale.set(1 + bloat * 0.72, 1 + bloat * 0.24, 1 + bloat * 0.72);
        }
        for (const entry of trackedMats) {
          entry.mat.emissive?.setRGB(0.78, 0.08, 0.10);
          if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = bloat * (0.45 + 0.45 * pulse);
        }
      } else {
        for (const seg of allSegments) seg.scale.set(1, 1, 1);
        for (const entry of trackedMats) {
          entry.mat.color.copy(entry.baseColor).lerp(charColor, 0.35);
          if ('emissiveIntensity' in entry.mat) entry.mat.emissiveIntensity = 0.15;
        }
        stepSeveredPieces(tElapsed, worldX, worldZ, worldYaw, 1.05, 1.45, 1.25);
      }
      return;
    }

    resetEffects();
  }

  function resetPose() {
    ragdoll.reset();
    launchedTrap = null;
    lastSteppedElapsed = 0;
    resetEffects();
    syncMeshes();
  }

  function setPose(phase, elapsed = 0, trapType = 'razor-wire', dtSec = null, worldX = 0, worldZ = 0, worldYaw = 0) {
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
    if (typeof dtSec === 'number' && Number.isFinite(dtSec)) {
      const clamped = Math.min(0.05, Math.max(0, dtSec));
      effectElapsed += clamped;
      ragdoll.step(clamped, worldX, worldZ, worldYaw);
    } else {
      const targetElapsed = Math.max(0, elapsed);
      effectElapsed = targetElapsed;
      const delta = Math.max(0, targetElapsed - lastSteppedElapsed);
      const steps = Math.min(240, Math.ceil(delta / (1 / 60)));
      const sub = steps > 0 ? delta / steps : 0;
      for (let i = 0; i < steps; i++) {
        ragdoll.step(sub, worldX, worldZ, worldYaw);
      }
      lastSteppedElapsed = targetElapsed;
    }
    if (!severed) syncMeshes();
    updateBodyTrapEffects(trapType, effectElapsed, worldX, worldZ, worldYaw);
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
      freezeProgress,
      shockIntensity,
      severed,
      fireVisible: bodyFirePoints.visible,
      meltVisible: meltPuddle.visible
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
  group.userData.getFocusLocal = getFocusLocal;
  group.userData.getEffectState = getEffectState;

  return group;
}
