import {
  FLOOR_HATCH_TOP,
  HALF,
  LOOM_STAGE_Z,
  PENDULUM_LIMB_HORIZONTAL,
  PENDULUM_LIMB_STANDING,
  PENDULUM_SPLIT_PULL,
  TRAP_CUTSCENE_TIMING,
  VORTEX_IMPALE_TIMES,
  chamberFloorY,
  clamp01,
  createBloodPool,
  createWallBloodSplatters,
  lerp,
  smooth01
} from './shared.mjs';

export function createAcousticTraps(T, { root, trapLight, maps }) {
  const { smokeSpriteMap, puffMap, dropletSpriteMap, bloodSplatterMap } = maps ?? {};
  // P22-01: COUNTERWEIGHTED PENDULUM & LIMB-BINDING WINCH ROPES ('pendulum-scythes')
  const pendulumGroup = new T.Group();
  pendulumGroup.visible = false;

  const trackMat = new T.MeshStandardMaterial({
    color: '#22262e',
    metalness: 0.86,
    roughness: 0.34
  });
  const ironMat = new T.MeshStandardMaterial({
    color: '#17191f',
    metalness: 0.78,
    roughness: 0.48
  });
  const bladeMat = new T.MeshStandardMaterial({
    color: '#9ca8b6',
    metalness: 0.94,
    roughness: 0.16,
    side: T.DoubleSide
  });
  const honedEdgeMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(2.6, 2.7, 2.9),
    transparent: true,
    opacity: 0.92
  });
  const ropeMat = new T.MeshStandardMaterial({
    color: '#d4bc8e',
    emissive: '#3a2c18',
    emissiveIntensity: 0.45,
    metalness: 0.06,
    roughness: 0.85
  });
  const aftermathMat = new T.MeshBasicMaterial({
    color: '#4c0b0b',
    transparent: true,
    opacity: 0,
    depthWrite: false
  });

  // Overhead ceiling guide track running along Z (slid in X to align over pendulumTargetX)
  const trackGroup = new T.Group();
  const beam = new T.Mesh(new T.BoxGeometry(1.32, 0.36, HALF * 1.85), trackMat);
  beam.position.set(0, HALF - 0.22, 0);
  trackGroup.add(beam);

  const railGeo = new T.BoxGeometry(0.10, 0.16, HALF * 1.82);
  for (const sx of [-0.52, 0.52]) {
    const rail = new T.Mesh(railGeo, bladeMat);
    rail.position.set(sx, HALF - 0.42, 0);
    trackGroup.add(rail);
  }
  pendulumGroup.add(trackGroup);

  // Telescoping guide columns connecting ceiling track to descending carriage
  const colGeo = new T.BoxGeometry(0.14, 1.0, 0.14);
  const guideCols = [];
  for (const sx of [-0.46, 0.46]) {
    const col = new T.Mesh(colGeo, bladeMat);
    col.position.set(sx, HALF - 0.54, 0);
    pendulumGroup.add(col);
    guideCols.push({ mesh: col, sx });
  }

  // Descending carriage centered at (pendulumTargetX, HALF - 0.65 - carriageDrop, pendulumTargetZ)
  const carriageGroup = new T.Group();
  carriageGroup.position.set(0, HALF - 0.65, 0);
  const housing = new T.Mesh(new T.BoxGeometry(1.36, 0.42, 0.86), ironMat);
  carriageGroup.add(housing);

  const axle = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 1.04, 12), bladeMat);
  axle.rotation.x = Math.PI / 2;
  carriageGroup.add(axle);

  const armPivot = new T.Group();
  const counterweight = new T.Mesh(new T.BoxGeometry(0.68, 0.86, 0.32), ironMat);
  counterweight.position.set(0, 0.62, 0);
  armPivot.add(counterweight);

  const collar = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 0.28, 12), trackMat);
  collar.rotation.x = Math.PI / 2;
  armPivot.add(collar);

  const ARM_LEN = 5.6;
  const MAX_DROP = 5.10;
  const shaft = new T.Mesh(new T.BoxGeometry(0.18, ARM_LEN, 0.12), trackMat);
  shaft.position.set(0, -ARM_LEN * 0.5, 0);
  armPivot.add(shaft);

  // Heavy curved single crescent scythe whose cutting edge sits at y = -ARM_LEN at angle 0
  const bladeGroup = new T.Group();
  bladeGroup.position.set(0, -ARM_LEN, 0);
  const segGeo = new T.BoxGeometry(1.18, 0.48, 0.05);
  const edgeGeo = new T.BoxGeometry(1.20, 0.08, 0.058);
  for (let i = -1; i <= 1; i++) {
    const seg = new T.Mesh(segGeo, bladeMat);
    seg.position.set(i * 0.96, 0.24 + Math.abs(i) * 0.16, 0);
    seg.rotation.z = i * 0.26;
    bladeGroup.add(seg);

    const edge = new T.Mesh(edgeGeo, honedEdgeMat);
    edge.position.set(i * 0.96, 0.04 + Math.abs(i) * 0.16, 0);
    edge.rotation.z = i * 0.26;
    bladeGroup.add(edge);
  }
  armPivot.add(bladeGroup);
  carriageGroup.add(armPivot);
  pendulumGroup.add(carriageGroup);

  // 4 wall-mounted winches & braided hemp ropes targeting wrists (-Z) and ankles (+Z)
  const ROPE_COUNT = 4;
  const ROPE_SEGS = 16;
  const ropeAnchorSpecs = [
    { dx: -2.35, wallZ: -HALF + 0.08, ny: -HALF + 3.05, nz: 1 },
    { dx: 2.35, wallZ: -HALF + 0.08, ny: -HALF + 3.05, nz: 1 },
    { dx: -2.15, wallZ: HALF - 0.08, ny: -HALF + 2.85, nz: -1 },
    { dx: 2.15, wallZ: HALF - 0.08, ny: -HALF + 2.85, nz: -1 }
  ];
  const winches = [];
  const ropeCuffs = [];
  const winchRingMats = [];
  const cuffLockMats = [];
  const winchCollarGeo = new T.CylinderGeometry(0.36, 0.42, 0.14, 14);
  const winchDrumGeo = new T.CylinderGeometry(0.20, 0.20, 0.20, 12);
  const winchRingGeo = new T.TorusGeometry(0.32, 0.028, 6, 16);
  const cuffGeo = new T.TorusGeometry(0.16, 0.042, 8, 16);
  const cuffLockGeo = new T.TorusGeometry(0.185, 0.020, 6, 16);
  for (let i = 0; i < ROPE_COUNT; i++) {
    const winch = new T.Group();
    const collarMesh = new T.Mesh(winchCollarGeo, ironMat);
    collarMesh.rotation.x = Math.PI / 2;
    winch.add(collarMesh);

    const drumMesh = new T.Mesh(winchDrumGeo, trackMat);
    drumMesh.rotation.z = Math.PI / 2;
    drumMesh.position.z = ropeAnchorSpecs[i].nz * 0.10;
    winch.add(drumMesh);

    const winchRingMat = new T.MeshBasicMaterial({ color: '#7a1e14' });
    const ringMesh = new T.Mesh(winchRingGeo, winchRingMat);
    ringMesh.position.z = ropeAnchorSpecs[i].nz * 0.09;
    winch.add(ringMesh);
    winchRingMats.push(winchRingMat);

    pendulumGroup.add(winch);
    winches.push(winch);

    const cuffGroup = new T.Group();
    const cuffShackle = new T.Mesh(cuffGeo, bladeMat);
    cuffGroup.add(cuffShackle);
    const cuffLockMat = new T.MeshBasicMaterial({ color: '#c8341c' });
    const cuffLockRing = new T.Mesh(cuffLockGeo, cuffLockMat);
    cuffGroup.add(cuffLockRing);
    cuffLockMats.push(cuffLockMat);

    pendulumGroup.add(cuffGroup);
    ropeCuffs.push(cuffGroup);
  }

  const ropeSegGeo = new T.CylinderGeometry(0.065, 0.065, 1.0, 8);
  const ropeMesh = new T.InstancedMesh(ropeSegGeo, ropeMat, ROPE_COUNT * ROPE_SEGS);
  ropeMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  pendulumGroup.add(ropeMesh);

  const ropeUpAxis = new T.Vector3(0, 1, 0);
  const ropeAnchorVec = new T.Vector3();
  const ropeTargetVec = new T.Vector3();
  const ropeTipVec = new T.Vector3();
  const ropePrevPos = new T.Vector3();
  const ropeNextPos = new T.Vector3();
  const ropeDir = new T.Vector3();
  const ropeMid = new T.Vector3();
  const ropeQuat = new T.Quaternion();
  const ropeScale = new T.Vector3(1, 1, 1);
  const ropeMat4 = new T.Matrix4();

  const ropeExtArr = [0.04, 0.04, 0.04, 0.04];
  const ropeSagArr = [0.18, 0.18, 0.18, 0.18];
  const ropeVibArr = [0, 0, 0, 0];
  const ropeTipPositions = [
    new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()
  ];

  const floorScore = new T.Mesh(new T.PlaneGeometry(3.4, 2.2), aftermathMat);
  floorScore.rotation.x = -Math.PI / 2;
  floorScore.position.set(0, FLOOR_HATCH_TOP - 0.002, 0);
  pendulumGroup.add(floorScore);

  const PENDULUM_BLOOD_COUNT = 140;
  const pendulumBloodPos = new Float32Array(PENDULUM_BLOOD_COUNT * 3);
  const pendulumBloodGeo = new T.BufferGeometry();
  const pendulumBloodAttr = new T.BufferAttribute(pendulumBloodPos, 3);
  pendulumBloodGeo.setAttribute('position', pendulumBloodAttr);
  const pendulumBloodMat = new T.PointsMaterial({
    color: '#b60c14',
    map: dropletSpriteMap || puffMap || null,
    size: 0.44,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const pendulumBloodPoints = new T.Points(pendulumBloodGeo, pendulumBloodMat);
  pendulumBloodPoints.frustumCulled = false;
  pendulumGroup.add(pendulumBloodPoints);

  const pendulumBloodPool = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 3.0,
    hatchRadius: 2.18,
    color: '#780910'
  });
  pendulumGroup.add(pendulumBloodPool.group);

  const pendulumWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 12,
    seed: 0x2201,
    walls: ['+x', '-x']
  });
  pendulumGroup.add(pendulumWallBlood.group);

  const pendulumBloodSeeds = [];
  let pLcg = 0x71e4b2a1;
  const pRand = () => {
    pLcg = (Math.imul(pLcg, 1664525) + 1013904223) >>> 0;
    return pLcg / 0xffffffff;
  };
  for (let i = 0; i < PENDULUM_BLOOD_COUNT; i++) {
    const dirX = (pRand() > 0.3 ? 1 : -1) * (1.2 + pRand() * 4.4);
    pendulumBloodSeeds.push({
      vx: dirX,
      vy: 1.5 + pRand() * 4.5,
      vz: (pRand() - 0.5) * 2.8,
      phase: pRand(),
      offsetX: (pRand() - 0.5) * 0.55
    });
  }

  root.add(pendulumGroup);

  let pendulumTargetX = 0;
  let pendulumTargetZ = 0;
  let pendulumSwingAngle = 0;
  let pendulumDrop = 0;
  let pendulumRopeExt = 0;

  function winchXFor(i) {
    return Math.max(-HALF + 0.6, Math.min(HALF - 0.6, pendulumTargetX + ropeAnchorSpecs[i].dx));
  }

  function writePendulumRopes(elapsed) {
    let extSum = 0;
    for (let i = 0; i < ROPE_COUNT; i++) {
      const spec = ropeAnchorSpecs[i];
      const wx = winchXFor(i);
      winches[i].position.set(wx, spec.ny, spec.wallZ);

      const ext = clamp01(ropeExtArr[i]);
      extSum += ext;
      const sag = ropeSagArr[i];
      const vib = ropeVibArr[i];

      ropeAnchorVec.set(wx, spec.ny, spec.wallZ + spec.nz * 0.12);
      ropeTargetVec.copy(ropeTipPositions[i]);
      ropeTipVec.lerpVectors(ropeAnchorVec, ropeTargetVec, ext);

      ropeCuffs[i].position.copy(ropeTipVec);
      ropeDir.subVectors(ropeTargetVec, ropeAnchorVec);
      if (ropeDir.lengthSq() > 1e-6) {
        ropeDir.normalize();
        ropeQuat.setFromUnitVectors(ropeUpAxis, ropeDir);
        ropeCuffs[i].quaternion.copy(ropeQuat);
      }

      ropePrevPos.copy(ropeAnchorVec);
      for (let s = 0; s < ROPE_SEGS; s++) {
        const frac = (s + 1) / ROPE_SEGS;
        ropeNextPos.lerpVectors(ropeAnchorVec, ropeTipVec, frac);
        const catenary = 4 * frac * (1 - frac);
        ropeNextPos.y -= sag * catenary * ext;
        if (vib > 0) {
          ropeNextPos.x += Math.sin(elapsed * 44 + i * 2.1 + s * 0.7) * vib * catenary;
          ropeNextPos.y += Math.cos(elapsed * 39 + i * 1.5 + s * 0.6) * vib * 0.5 * catenary;
        }
        ropeNextPos.y = Math.max(-HALF + 0.08, ropeNextPos.y);

        ropeMid.lerpVectors(ropePrevPos, ropeNextPos, 0.5);
        ropeDir.subVectors(ropeNextPos, ropePrevPos);
        const segLen = ropeDir.length();
        if (segLen > 1e-5) {
          ropeDir.multiplyScalar(1 / segLen);
          ropeQuat.setFromUnitVectors(ropeUpAxis, ropeDir);
          ropeScale.set(1, segLen + 0.015, 1);
          ropeMat4.compose(ropeMid, ropeQuat, ropeScale);
        } else {
          ropeScale.set(0.001, 0.001, 0.001);
          ropeMat4.compose(ropePrevPos, ropeQuat, ropeScale);
        }
        ropeMesh.setMatrixAt(i * ROPE_SEGS + s, ropeMat4);
        ropePrevPos.copy(ropeNextPos);
      }
    }
    ropeMesh.instanceMatrix.needsUpdate = true;
    pendulumRopeExt = extSum / ROPE_COUNT;
  }

  // P22-02: CENTRIFUGAL GLASS TORNADO ('shrapnel-vortex')
  const SHARD_COUNT = 180;
  const dummy = new T.Object3D();
  const vortexGroup = new T.Group();
  vortexGroup.visible = false;

  const louverGroup = new T.Group();
  louverGroup.position.set(0, FLOOR_HATCH_TOP - 0.004, 0);
  const louverRing = new T.Mesh(new T.RingGeometry(1.05, 1.52, 24), trackMat);
  louverRing.rotation.x = -Math.PI / 2;
  louverGroup.add(louverRing);
  const louverFlaps = [];
  const flapGeo = new T.BoxGeometry(1.12, 0.06, 0.32);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const flapPivot = new T.Group();
    flapPivot.rotation.y = a;
    const flap = new T.Mesh(flapGeo, ironMat);
    flap.position.set(1.22, 0.02, 0);
    flapPivot.add(flap);
    louverGroup.add(flapPivot);
    louverFlaps.push(flap);
  }
  vortexGroup.add(louverGroup);

  const funnelMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(0.65, 1.45, 1.85),
    transparent: true,
    opacity: 0,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const funnelMesh = new T.Mesh(new T.CylinderGeometry(4.6, 1.35, 11.0, 18, 1, true), funnelMat);
  funnelMesh.position.set(0, -HALF + 5.6, 0);
  vortexGroup.add(funnelMesh);

  const shardMat = new T.MeshPhysicalMaterial({
    color: '#9ad4e0',
    emissive: '#102832',
    emissiveIntensity: 0.14,
    metalness: 0.12,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 1.0,
    ior: 1.52,
    transparent: true,
    opacity: 0.44,
    side: T.DoubleSide,
    depthWrite: false
  });
  const shardShape = new T.Shape();
  shardShape.moveTo(0.01, 0.28);
  shardShape.lineTo(0.11, 0.04);
  shardShape.lineTo(0.07, -0.22);
  shardShape.lineTo(-0.08, -0.18);
  shardShape.lineTo(-0.12, 0.08);
  shardShape.closePath();
  const shardGeo = new T.ExtrudeGeometry(shardShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1
  });
  shardGeo.center();
  const shardsMesh = new T.InstancedMesh(shardGeo, shardMat, SHARD_COUNT);
  shardsMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  shardsMesh.frustumCulled = false;
  vortexGroup.add(shardsMesh);

  const shardParams = [];
  let lcg = 0x51a7f319;
  const nextRand = () => {
    lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0;
    return lcg / 0xffffffff;
  };
  for (let i = 0; i < SHARD_COUNT; i++) {
    const restAng = nextRand() * Math.PI * 2;
    const restDist = 1.4 + nextRand() * (HALF - 2.1);
    shardParams.push({
      angle0: nextRand() * Math.PI * 2,
      baseRadius: i < 36 ? (0.85 + (i / 36) * 0.80) : (1.55 + nextRand() * 3.05),
      heightFrac: nextRand(),
      orbitSpeed: 3.4 + nextRand() * 4.2,
      spinSpeed: (nextRand() - 0.5) * 14.0,
      scale: 0.75 + nextRand() * 0.75,
      restX: Math.max(-HALF + 0.45, Math.min(HALF - 0.45, Math.cos(restAng) * restDist)),
      restZ: Math.max(-HALF + 0.45, Math.min(HALF - 0.45, Math.sin(restAng) * restDist)),
      restRotY: nextRand() * Math.PI * 2
    });
  }

  // Visible swirling wind-gust ribbons + dense helical wind wisps
  const WIND_ARC_COUNT = 8;
  const windRibbonMat = new T.MeshBasicMaterial({
    color: '#a6e6f8',
    transparent: true,
    opacity: 0,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const windRibbonGeo = new T.TorusGeometry(1.0, 0.055, 6, 22, Math.PI * 0.72);
  const windRibbons = [];
  for (let i = 0; i < WIND_ARC_COUNT; i++) {
    const ribbon = new T.Mesh(windRibbonGeo, windRibbonMat);
    const radius = 1.3 + (i / (WIND_ARC_COUNT - 1)) * 3.1;
    ribbon.rotation.x = Math.PI / 2 + (i & 1 ? 0.14 : -0.14);
    ribbon.scale.set(radius, radius, 1);
    vortexGroup.add(ribbon);
    windRibbons.push({
      mesh: ribbon,
      baseY: -HALF + 1.0 + (i / (WIND_ARC_COUNT - 1)) * 8.5,
      phase: i * 0.85,
      speed: 5.5 + (i % 3) * 1.6
    });
  }

  const WIND_WISP_COUNT = 120;
  const windWispPos = new Float32Array(WIND_WISP_COUNT * 3);
  const windWispGeo = new T.BufferGeometry();
  const windWispAttr = new T.BufferAttribute(windWispPos, 3);
  windWispGeo.setAttribute('position', windWispAttr);
  const windWispMat = new T.PointsMaterial({
    color: '#c4eef8',
    map: smokeSpriteMap || puffMap || null,
    size: 0.95,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const windWispPoints = new T.Points(windWispGeo, windWispMat);
  windWispPoints.frustumCulled = false;
  vortexGroup.add(windWispPoints);
  const windWispSeeds = [];
  for (let i = 0; i < WIND_WISP_COUNT; i++) {
    windWispSeeds.push({
      angle0: nextRand() * Math.PI * 2,
      radius: 0.95 + nextRand() * 3.65,
      heightFrac: nextRand(),
      speed: 4.2 + nextRand() * 4.5,
      phase: nextRand()
    });
  }

  // 10 impaling glass dagger shards distributed across legs, arms, abdomen, ribs, shoulders, chest & throat
  const VORTEX_IMPALE_TARGETS = [
    [-0.32, 1.38, 0.34], // lShin / knee
    [0.30, 2.22, 0.26],  // rThigh
    [-0.84, 3.62, 0.64], // lForearm / wrist
    [0.84, 3.65, 0.62],  // rForearm / wrist
    [-0.18, 2.96, 0.36], // lower abdomen / hip
    [0.28, 3.62, 0.34],  // rRibs / torso
    [-0.64, 4.35, 0.16], // lShoulder
    [0.64, 4.35, 0.16],  // rShoulder
    [0.04, 4.12, 0.36],  // center chest / sternum
    [-0.08, 4.72, 0.22]  // throat / collarbone
  ];
  const VORTEX_IMPALE_APPROACH = [
    { ang: -0.75, scale: 0.85 },
    { ang: 0.72, scale: 0.90 },
    { ang: -1.10, scale: 0.82 },
    { ang: 1.08, scale: 0.84 },
    { ang: -0.35, scale: 0.98 },
    { ang: 0.42, scale: 1.04 },
    { ang: -0.95, scale: 0.92 },
    { ang: 0.92, scale: 0.94 },
    { ang: 0.12, scale: 1.12 },
    { ang: -0.22, scale: 0.88 }
  ];
  const impaleDaggers = [];
  const daggerShape = new T.Shape();
  daggerShape.moveTo(0.0, 0.62);
  daggerShape.lineTo(0.14, -0.02);
  daggerShape.lineTo(0.09, -0.56);
  daggerShape.lineTo(-0.02, -0.44);
  daggerShape.lineTo(-0.12, -0.52);
  daggerShape.lineTo(-0.11, 0.14);
  daggerShape.closePath();
  const daggerGeo = new T.ExtrudeGeometry(daggerShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 1
  });
  daggerGeo.translate(0, 0, -0.011);
  const daggerEdgeGeo = new T.EdgesGeometry(daggerGeo, 24);
  const daggerEdgeMat = new T.LineBasicMaterial({
    color: '#e6faff',
    transparent: true,
    opacity: 0.58
  });
  const daggerUp = new T.Vector3(0, 1, 0);
  const daggerDir = new T.Vector3();
  const daggerFrom = new T.Vector3();
  const daggerTo = new T.Vector3();
  for (let i = 0; i < VORTEX_IMPALE_TARGETS.length; i++) {
    const spec = VORTEX_IMPALE_APPROACH[i];
    const dagger = new T.Mesh(daggerGeo, shardMat);
    dagger.scale.setScalar(spec.scale);
    dagger.add(new T.LineSegments(daggerEdgeGeo, daggerEdgeMat));
    dagger.visible = false;
    vortexGroup.add(dagger);
    const [tx, ty, tz] = VORTEX_IMPALE_TARGETS[i];
    const srcAng = spec.ang;
    impaleDaggers.push({
      mesh: dagger,
      fromX: Math.sin(srcAng) * 4.6,
      fromY: -HALF + 0.02 + ty + (i & 1 ? 0.55 : -0.35),
      fromZ: Math.cos(srcAng) * 4.6,
      toX: tx,
      toY: -HALF + 0.02 + ty,
      toZ: tz
    });
  }

  // Vortex arterial blood mist & spreading puddle
  const VORTEX_BLOOD_COUNT = 140;
  const vortexBloodPos = new Float32Array(VORTEX_BLOOD_COUNT * 3);
  const vortexBloodGeo = new T.BufferGeometry();
  const vortexBloodAttr = new T.BufferAttribute(vortexBloodPos, 3);
  vortexBloodGeo.setAttribute('position', vortexBloodAttr);
  const vortexBloodMat = new T.PointsMaterial({
    color: '#b40c14',
    map: dropletSpriteMap || puffMap || null,
    size: 0.42,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const vortexBloodPoints = new T.Points(vortexBloodGeo, vortexBloodMat);
  vortexBloodPoints.frustumCulled = false;
  vortexGroup.add(vortexBloodPoints);

  const vortexBloodPool = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 3.1,
    hatchRadius: 2.18,
    color: '#780910'
  });
  vortexGroup.add(vortexBloodPool.group);

  const vortexWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 16,
    seed: 0x2202,
    walls: ['+x', '-x', '+z', '-z']
  });
  vortexGroup.add(vortexWallBlood.group);

  const vortexBloodSeeds = [];
  for (let i = 0; i < VORTEX_BLOOD_COUNT; i++) {
    vortexBloodSeeds.push({
      site: i % VORTEX_IMPALE_TARGETS.length,
      vx: (nextRand() - 0.5) * 3.8,
      vy: 0.8 + nextRand() * 3.2,
      vz: (nextRand() - 0.5) * 3.8,
      ang: nextRand() * Math.PI * 2,
      rad: 0.9 + nextRand() * 2.1,
      phase: nextRand()
    });
  }
  root.add(vortexGroup);

  let vortexTargetX = 0;
  let vortexTargetZ = 0;
  let vortexIntensity = 0;

  // P22-03: RAZOR PIANO-WIRE CEILING-FULCRUM ACCORDION PENDULUM ('needle-loom')
  const LOOM_WIRE_COUNT = 20;
  const LOOM_BLOOD_COUNT = 90;
  const LOOM_ACCORDION_LINKS = 6;
  const LOOM_MAX_LENGTH = 13.10;
  const LOOM_FLUSH_LENGTH = 6.55;
  const LOOM_FOLDED_LENGTH = 1.15;
  const LOOM_LINK_LEN = LOOM_MAX_LENGTH / LOOM_ACCORDION_LINKS;
  const LOOM_PIVOT_Y = HALF - 0.24;
  const LOOM_FLUSH_ANGLE = -Math.PI / 2;
  const LOOM_VERTICAL_ANGLE = 0;
  const loomGroup = new T.Group();
  loomGroup.visible = false;

  const wireMat = new T.MeshStandardMaterial({
    color: '#dce2e8',
    metalness: 0.96,
    roughness: 0.12,
    emissive: '#3a4048',
    emissiveIntensity: 0.08
  });
  const loomFrameMat = new T.MeshStandardMaterial({
    color: '#2c3138',
    metalness: 0.88,
    roughness: 0.34
  });

  // Heavy ceiling fulcrum mount, bearing pillow blocks, and horizontal steel axle
  const ceilingPlate = new T.Mesh(new T.BoxGeometry(10.4, 0.20, 1.35), trackMat);
  ceilingPlate.position.set(0, HALF - 0.10, 0);
  loomGroup.add(ceilingPlate);

  const bearingGeo = new T.BoxGeometry(0.42, 0.34, 0.68);
  for (const sx of [-1, 1]) {
    const bearing = new T.Mesh(bearingGeo, loomFrameMat);
    bearing.position.set(sx * 4.65, HALF - 0.22, 0);
    loomGroup.add(bearing);
  }

  const fulcrumAxle = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 10.0, 12), bladeMat);
  fulcrumAxle.rotation.z = Math.PI / 2;
  fulcrumAxle.position.set(0, LOOM_PIVOT_Y, 0);
  loomGroup.add(fulcrumAxle);

  // Swinging ceiling fulcrum group with hinged accordion scissor-links and wire grid
  const loomPivot = new T.Group();
  loomPivot.position.set(0, LOOM_PIVOT_Y, 0);
  loomPivot.rotation.x = LOOM_FLUSH_ANGLE;

  const accordionLinkGeo = new T.BoxGeometry(0.16, LOOM_LINK_LEN, 0.14);
  const loomAccordionLinks = [];
  for (const sx of [-1, 1]) {
    const sideLinks = [];
    for (let k = 0; k < LOOM_ACCORDION_LINKS; k++) {
      const link = new T.Mesh(accordionLinkGeo, loomFrameMat);
      link.position.set(sx * 4.65, -(k + 0.5) * LOOM_LINK_LEN, 0);
      loomPivot.add(link);
      sideLinks.push(link);
    }
    loomAccordionLinks.push(sideLinks);
  }

  const crossBarGeo = new T.BoxGeometry(9.48, 0.16, 0.18);
  const loomTopBar = new T.Mesh(crossBarGeo, loomFrameMat);
  const loomBottomBar = new T.Mesh(crossBarGeo, loomFrameMat);
  loomPivot.add(loomTopBar, loomBottomBar);

  const wireHGeo = new T.CylinderGeometry(0.011, 0.011, 9.30, 6);
  const wireVGeo = new T.CylinderGeometry(0.011, 0.011, 6.25, 6);
  const loomWiresH = [];
  const loomWiresV = [];
  for (let i = 0; i < 10; i++) {
    const wh = new T.Mesh(wireHGeo, wireMat);
    wh.rotation.z = Math.PI / 2;
    wh.position.set(0, -6.55 + (i / 9) * 6.0, 0);
    loomPivot.add(wh);
    loomWiresH.push(wh);

    const wv = new T.Mesh(wireVGeo, wireMat);
    wv.position.set(-4.2 + (i / 9) * 8.4, -3.45, 0);
    loomPivot.add(wv);
    loomWiresV.push(wv);
  }
  loomGroup.add(loomPivot);

  function applyLoomAccordion(length, vibAmp, elapsed) {
    const clampedLen = Math.max(0.6, Math.min(LOOM_MAX_LENGTH, length));
    const ratio = clamp01(clampedLen / LOOM_MAX_LENGTH);
    const linkAngle = Math.acos(ratio);
    const pleatZ = Math.sin(linkAngle) * LOOM_LINK_LEN;
    const stepY = clampedLen / LOOM_ACCORDION_LINKS;
    for (let s = 0; s < loomAccordionLinks.length; s++) {
      const sideLinks = loomAccordionLinks[s];
      for (let k = 0; k < LOOM_ACCORDION_LINKS; k++) {
        const link = sideLinks[k];
        link.position.y = -(k + 0.5) * stepY;
        // Pleats fold toward -Z_local so flush-ceiling pose hangs cleanly inside the room
        link.position.z = -pleatZ * 0.5;
        link.rotation.x = (k & 1 ? -1 : 1) * linkAngle;
      }
    }

    const gridTopY = clampedLen >= LOOM_FLUSH_LENGTH
      ? -lerp(0.35, 6.85, clamp01((clampedLen - LOOM_FLUSH_LENGTH) / LOOM_FLUSH_LENGTH))
      : -0.35 * (clampedLen / LOOM_FLUSH_LENGTH);
    const gridBottomY = -clampedLen;
    const gridSpan = Math.max(0.25, gridTopY - gridBottomY);
    const wireSpan = Math.max(0.18, gridSpan - 0.24);
    const wireBottomY = gridBottomY + 0.12;
    const centerY = (gridTopY + gridBottomY) * 0.5;
    const scaleY = Math.max(0.04, wireSpan / 6.25);

    loomTopBar.position.set(0, gridTopY, 0);
    loomBottomBar.position.set(0, gridBottomY, 0);
    for (let i = 0; i < 10; i++) {
      const vib = Math.sin(elapsed * 68 + i * 1.3) * vibAmp;
      loomWiresH[i].position.y = wireBottomY + (i / 9) * wireSpan + vib;
      loomWiresV[i].position.set(-4.2 + (i / 9) * 8.4 + vib * 0.7, centerY, 0);
      loomWiresV[i].scale.y = scaleY;
    }
  }
  applyLoomAccordion(LOOM_FLUSH_LENGTH, 0, 0);

  const loomBloodPool = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 3.1,
    hatchRadius: 2.32,
    color: '#5c0507'
  });
  loomGroup.add(loomBloodPool.group);

  const loomWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 16,
    seed: 403,
    walls: ['+x', '-x', '-z', '+z']
  });
  loomGroup.add(loomWallBlood.group);

  const loomBloodPos = new Float32Array(LOOM_BLOOD_COUNT * 3);
  const loomBloodGeo = new T.BufferGeometry();
  const loomBloodAttr = new T.BufferAttribute(loomBloodPos, 3);
  loomBloodGeo.setAttribute('position', loomBloodAttr);
  const loomBloodMat = new T.PointsMaterial({
    color: '#a80910',
    map: dropletSpriteMap || puffMap || null,
    size: 0.36,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const loomBloodPoints = new T.Points(loomBloodGeo, loomBloodMat);
  loomBloodPoints.visible = false;
  loomBloodPoints.frustumCulled = false;
  loomGroup.add(loomBloodPoints);

  const loomBloodSeeds = [];
  for (let i = 0; i < LOOM_BLOOD_COUNT; i++) {
    const ang = nextRand() * Math.PI * 2;
    const rad = 0.25 + nextRand() * 1.95;
    loomBloodSeeds.push({
      startX: Math.cos(ang) * rad * 0.45,
      startY: -HALF + 1.4 + nextRand() * 3.8,
      startZ: Math.sin(ang) * rad * 0.45,
      endX: Math.cos(ang) * rad,
      endZ: Math.sin(ang) * rad,
      delay: nextRand() * 0.32,
      speed: 1.35 + nextRand() * 0.9
    });
  }
  root.add(loomGroup);

  let loomTargetX = 0;
  let loomTargetZ = LOOM_STAGE_Z;
  let loomTension = 0;
  let loomSwingAngle = LOOM_FLUSH_ANGLE;
  let loomFoldProgress = 0;
  let loomLength = LOOM_FLUSH_LENGTH;
  let loomCarriageZ = -Math.sin(LOOM_FLUSH_ANGLE) * LOOM_FLUSH_LENGTH;

  // P22-04: SUPERHEATED STEAM AUTOCLAVE BELL ('steam-autoclave')
  const STEAM_PARTICLE_COUNT = 220;
  const STEAM_BELL_TOP_Y = HALF + 0.5;
  const STEAM_BELL_TRAVEL = STEAM_BELL_TOP_Y - FLOOR_HATCH_TOP;
  const steamGroup = new T.Group();
  steamGroup.visible = false;

  const brassMat = new T.MeshStandardMaterial({
    color: '#9b7b44',
    metalness: 0.85,
    roughness: 0.30
  });
  const steamGlassMat = new T.MeshStandardMaterial({
    color: '#d8e4ec',
    metalness: 0.12,
    roughness: 0.14,
    transparent: true,
    opacity: 0.22,
    side: T.DoubleSide,
    depthWrite: false
  });
  const STEAM_JET_COUNT = 180;
  const STEAM_BELL_NOZZLES = [
    { ang: 0, yLocal: 3.80 },
    { ang: Math.PI * 0.5, yLocal: 3.80 },
    { ang: Math.PI, yLocal: 3.80 },
    { ang: Math.PI * 1.5, yLocal: 3.80 },
    { ang: Math.PI * 0.25, yLocal: 1.65 },
    { ang: Math.PI * 1.25, yLocal: 1.65 }
  ];
  const steamJetMat = new T.PointsMaterial({
    color: '#f4f8fb',
    map: smokeSpriteMap || puffMap || null,
    size: 1.85,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const steamCondensateMat = new T.MeshBasicMaterial({
    color: '#b8c8d4',
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const manifoldGeoX = new T.CylinderGeometry(0.14, 0.14, HALF * 1.75, 10);
  const manifoldGeoZ = new T.CylinderGeometry(0.14, 0.14, HALF * 1.75, 10);
  const nozzleGeo = new T.CylinderGeometry(0.08, 0.12, 0.36, 8);
  for (const sgn of [-1, 1]) {
    const pipeX = new T.Mesh(manifoldGeoX, trackMat);
    pipeX.rotation.z = Math.PI / 2;
    pipeX.position.set(0, -HALF + 3.6, sgn * (HALF - 0.16));
    steamGroup.add(pipeX);

    const pipeZ = new T.Mesh(manifoldGeoZ, trackMat);
    pipeZ.rotation.x = Math.PI / 2;
    pipeZ.position.set(sgn * (HALF - 0.16), -HALF + 3.6, 0);
    steamGroup.add(pipeZ);

    for (const off of [-3.6, 0, 3.6]) {
      const nX = new T.Mesh(nozzleGeo, brassMat);
      nX.rotation.x = sgn * (Math.PI / 2);
      nX.position.set(off, -HALF + 3.6, sgn * (HALF - 0.28));
      const nZ = new T.Mesh(nozzleGeo, brassMat);
      nZ.rotation.z = -sgn * (Math.PI / 2);
      nZ.position.set(sgn * (HALF - 0.28), -HALF + 3.6, off);
      steamGroup.add(nX, nZ);
    }

    // Ceiling corner pressure-relief valves
    for (const sz of [-1, 1]) {
      const valve = new T.Mesh(nozzleGeo, brassMat);
      valve.position.set(sgn * (HALF - 0.9), HALF - 0.18, sz * (HALF - 0.9));
      steamGroup.add(valve);
    }
  }

  // Descending pressurized glass & steel autoclave bell centered over the floor hatch
  const steamBell = new T.Group();
  steamBell.position.set(0, STEAM_BELL_TOP_Y, 0);
  const bellCylinder = new T.Mesh(new T.CylinderGeometry(2.45, 2.45, 7.6, 24, 1, true), steamGlassMat);
  bellCylinder.position.y = 3.8;
  steamBell.add(bellCylinder);

  const bellRingGeo = new T.TorusGeometry(2.50, 0.16, 10, 24);
  for (const ry of [0.12, 1.65, 3.8, 7.55]) {
    const ring = new T.Mesh(bellRingGeo, trackMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    steamBell.add(ring);
  }
  const bellCap = new T.Mesh(new T.CylinderGeometry(2.55, 2.55, 0.35, 24), ironMat);
  bellCap.position.y = 7.72;
  steamBell.add(bellCap);

  const bellRibGeo = new T.BoxGeometry(0.16, 7.5, 0.16);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rib = new T.Mesh(bellRibGeo, trackMat);
    rib.position.set(Math.cos(a) * 2.48, 3.85, Math.sin(a) * 2.48);
    steamBell.add(rib);
  }

  // Physical machined brass injector nozzles bolted onto the bell's steel rings
  const nozzleCollarGeo = new T.CylinderGeometry(0.17, 0.17, 0.14, 10);
  for (const nSpec of STEAM_BELL_NOZZLES) {
    const pivot = new T.Group();
    pivot.rotation.y = nSpec.ang;
    const collar = new T.Mesh(nozzleCollarGeo, trackMat);
    collar.rotation.z = Math.PI / 2;
    collar.position.set(2.48, nSpec.yLocal, 0);
    const nozzle = new T.Mesh(nozzleGeo, brassMat);
    nozzle.rotation.z = Math.PI / 2;
    nozzle.position.set(2.44, nSpec.yLocal, 0);
    pivot.add(collar, nozzle);
    steamBell.add(pivot);
  }
  steamGroup.add(steamBell);

  const steamJetPos = new Float32Array(STEAM_JET_COUNT * 3);
  const steamJetGeo = new T.BufferGeometry();
  const steamJetAttr = new T.BufferAttribute(steamJetPos, 3);
  steamJetGeo.setAttribute('position', steamJetAttr);
  const steamJetPoints = new T.Points(steamJetGeo, steamJetMat);
  steamJetPoints.visible = false;
  steamJetPoints.frustumCulled = false;
  steamGroup.add(steamJetPoints);

  const steamJetSeeds = [];
  for (let i = 0; i < STEAM_JET_COUNT; i++) {
    steamJetSeeds.push({
      nozzleIdx: i % STEAM_BELL_NOZZLES.length,
      phase: nextRand(),
      speed: 2.4 + nextRand() * 1.4,
      jitterLat: (nextRand() - 0.5) * 0.65,
      jitterY: (nextRand() - 0.5) * 0.55
    });
  }

  const steamBellPiston = new T.Mesh(new T.CylinderGeometry(0.32, 0.38, 1.0, 10), ironMat);
  steamBellPiston.visible = false;
  steamGroup.add(steamBellPiston);

  const steamCondensateDisc = new T.Mesh(new T.CircleGeometry(2.34, 24), steamCondensateMat);
  steamCondensateDisc.rotation.x = -Math.PI / 2;
  steamCondensateDisc.position.set(0, FLOOR_HATCH_TOP + 0.006, 0);
  steamGroup.add(steamCondensateDisc);

  const hazeMat = new T.MeshBasicMaterial({
    color: '#e8eef2',
    transparent: true,
    opacity: 0,
    side: T.BackSide,
    depthWrite: false
  });
  const hazeShell = new T.Mesh(new T.BoxGeometry(HALF * 1.94, HALF * 1.94, HALF * 1.94), hazeMat);
  steamGroup.add(hazeShell);

  const steamPos = new Float32Array(STEAM_PARTICLE_COUNT * 3);
  const steamGeo = new T.BufferGeometry();
  const steamPosAttr = new T.BufferAttribute(steamPos, 3);
  steamGeo.setAttribute('position', steamPosAttr);
  const steamPointsMat = new T.PointsMaterial({
    color: '#f0f4f8',
    map: smokeSpriteMap || puffMap || null,
    size: 4.8,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const steamPoints = new T.Points(steamGeo, steamPointsMat);
  steamGroup.add(steamPoints);

  const steamSeeds = [];
  for (let i = 0; i < STEAM_PARTICLE_COUNT; i++) {
    const wall = i % 4;
    const lane = (nextRand() - 0.5) * 9.5;
    steamSeeds.push({
      wall,
      lane,
      heightOffset: (nextRand() - 0.5) * 3.8,
      speed: 0.7 + nextRand() * 1.1,
      phase: nextRand() * Math.PI * 2,
      swirlR: 0.5 + nextRand() * 1.75,
      reliefCorner: i % 4
    });
  }
  root.add(steamGroup);

  let steamPressure = 0;
  let steamBellDrop = 0;

  // P22-05: DESCENDING HELICAL INDUCTION FOUNDRY COIL ('induction-furnace')
  const KILN_COIL_COUNT = 12;
  const KILN_SPARK_COUNT = 80;
  const KILN_HELIX_TOP_Y = HALF + 0.4;
  const KILN_HELIX_TRAVEL = KILN_HELIX_TOP_Y - (FLOOR_HATCH_TOP + 0.05);
  const kilnGroup = new T.Group();
  kilnGroup.visible = false;

  const coilMat = new T.MeshStandardMaterial({
    color: '#3a221c',
    metalness: 0.88,
    roughness: 0.26,
    emissive: new T.Color('#ff2404'),
    emissiveIntensity: 0
  });
  for (const r of [1.6, 3.1, 4.6]) {
    const coilGeo = new T.TorusGeometry(r, 0.09, 8, 28);
    for (const sgn of [-1, 1]) {
      const cZ = new T.Mesh(coilGeo, coilMat);
      cZ.position.set(0, 0, sgn * (HALF - 0.14));
      kilnGroup.add(cZ);

      const cX = new T.Mesh(coilGeo, coilMat);
      cX.rotation.y = Math.PI / 2;
      cX.position.set(sgn * (HALF - 0.14), 0, 0);
      kilnGroup.add(cX);
    }
  }

  const helixMat = new T.MeshStandardMaterial({
    color: '#8c4424',
    metalness: 0.92,
    roughness: 0.20,
    emissive: new T.Color('#ff2804'),
    emissiveIntensity: 0
  });
  const kilnHelix = new T.Group();
  kilnHelix.position.set(0, KILN_HELIX_TOP_Y, 0);
  const helixTurnGeo = new T.TorusGeometry(2.15, 0.14, 10, 32);
  for (let i = 0; i < 7; i++) {
    const turn = new T.Mesh(helixTurnGeo, helixMat);
    turn.rotation.x = Math.PI / 2 + 0.07;
    turn.position.y = 0.55 + (i / 6) * 5.40;
    kilnHelix.add(turn);
  }
  const busColGeo = new T.CylinderGeometry(0.11, 0.11, 5.8, 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const col = new T.Mesh(busColGeo, ironMat);
    col.position.set(Math.cos(a) * 2.38, 3.25, Math.sin(a) * 2.38);
    kilnHelix.add(col);
  }
  const busTopRing = new T.Mesh(new T.TorusGeometry(2.38, 0.16, 10, 28), helixMat);
  busTopRing.rotation.x = Math.PI / 2;
  busTopRing.position.y = 6.25;
  kilnHelix.add(busTopRing);
  kilnGroup.add(kilnHelix);

  const kilnConduits = [];
  const conduitGeo = new T.CylinderGeometry(0.14, 0.14, 1.0, 8);
  for (const sx of [-2.38, 2.38]) {
    const rod = new T.Mesh(conduitGeo, trackMat);
    rod.visible = false;
    kilnGroup.add(rod);
    kilnConduits.push({ mesh: rod, sx });
  }

  const kilnSparkPos = new Float32Array(KILN_SPARK_COUNT * 3);
  const kilnSparkGeo = new T.BufferGeometry();
  const kilnSparkAttr = new T.BufferAttribute(kilnSparkPos, 3);
  kilnSparkGeo.setAttribute('position', kilnSparkAttr);
  const kilnSparkMat = new T.PointsMaterial({
    color: '#ffbe64',
    map: puffMap || null,
    size: 0.34,
    blending: T.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const kilnSparks = new T.Points(kilnSparkGeo, kilnSparkMat);
  kilnSparks.frustumCulled = false;
  kilnGroup.add(kilnSparks);

  const kilnSparkSeeds = [];
  for (let i = 0; i < KILN_SPARK_COUNT; i++) {
    kilnSparkSeeds.push({
      ang: nextRand() * Math.PI * 2,
      yLocal: 0.6 + nextRand() * 5.2,
      speed: 2.2 + nextRand() * 2.8,
      phase: nextRand()
    });
  }

  const irShellMat = new T.MeshBasicMaterial({
    color: '#ff3c08',
    transparent: true,
    opacity: 0,
    side: T.BackSide,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const irShell = new T.Mesh(new T.BoxGeometry(HALF * 1.92, HALF * 1.92, HALF * 1.92), irShellMat);
  kilnGroup.add(irShell);

  const kilnCharMat = new T.MeshBasicMaterial({
    color: '#0e0a09',
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const kilnCharHatch = new T.Mesh(new T.CircleGeometry(2.34, 28), kilnCharMat);
  kilnCharHatch.rotation.x = -Math.PI / 2;
  kilnCharHatch.position.set(0, FLOOR_HATCH_TOP + 0.005, 0);
  kilnGroup.add(kilnCharHatch);

  const kilnCharRing = new T.Mesh(new T.RingGeometry(2.35, 3.6, 28), kilnCharMat);
  kilnCharRing.rotation.x = -Math.PI / 2;
  kilnCharRing.position.set(0, -HALF + 0.025, 0);
  kilnGroup.add(kilnCharRing);

  root.add(kilnGroup);

  let kilnHeat = 0;
  let kilnCoilDrop = 0;

  // P22-06: CEILING IRIS & COUNTER-AUGER SHREDDER ('floor-maw')
  const MAW_PLATE_COUNT = 8;
  const MAW_SPARK_COUNT = 64;
  const MAW_BLOOD_COUNT = 140;
  const MAW_HEAD_TOP_Y = HALF - 0.35;
  const MAW_HEAD_DROP_TRAVEL = 12.50;
  const mawGroup = new T.Group();
  mawGroup.visible = false;

  const mawCeiling = new T.Group();
  mawCeiling.position.set(0, HALF, 0);

  const pitMat = new T.MeshBasicMaterial({ color: '#040507', side: T.DoubleSide });
  const pitDisc = new T.Mesh(new T.CircleGeometry(3.75, 16), pitMat);
  pitDisc.rotation.x = Math.PI / 2;
  pitDisc.position.y = -0.015;
  mawCeiling.add(pitDisc);

  const mawCollar = new T.Mesh(new T.RingGeometry(3.55, 4.15, 16), trackMat);
  mawCollar.rotation.x = Math.PI / 2;
  mawCollar.position.y = -0.026;
  mawCeiling.add(mawCollar);

  const irisPlates = [];
  const plateGeo = new T.BoxGeometry(2.25, 0.08, 1.45);
  for (let i = 0; i < MAW_PLATE_COUNT; i++) {
    const a = (i / MAW_PLATE_COUNT) * Math.PI * 2;
    const pivot = new T.Group();
    pivot.rotation.y = a;
    const plate = new T.Mesh(plateGeo, ironMat);
    plate.position.set(1.25, -0.045, 0);
    pivot.add(plate);
    mawCeiling.add(pivot);
    irisPlates.push(plate);
  }
  mawGroup.add(mawCeiling);

  const mawPiston = new T.Mesh(new T.CylinderGeometry(0.46, 0.54, 1.0, 12), ironMat);
  mawPiston.position.set(0, HALF - 0.25, 0);
  mawPiston.scale.y = 0.5;
  mawGroup.add(mawPiston);

  const mawHead = new T.Group();
  mawHead.position.set(0, MAW_HEAD_TOP_Y, 0);
  const mawDrum = new T.Mesh(new T.CylinderGeometry(2.35, 1.95, 0.72, 16), trackMat);
  mawHead.add(mawDrum);

  function buildAugerRing(radius, toothCount, spinDir = 1) {
    const ring = new T.Group();
    ring.position.y = -0.22;
    const toothGeo = new T.ConeGeometry(0.18, 0.78, 4);
    for (let i = 0; i < toothCount; i++) {
      const a = (i / toothCount) * Math.PI * 2;
      const tooth = new T.Mesh(toothGeo, bladeMat);
      tooth.position.set(Math.cos(a) * radius, -0.18, Math.sin(a) * radius);
      // Point blades downward and inward toward center
      tooth.rotation.x = Math.PI - Math.sin(a) * 0.55 * spinDir;
      tooth.rotation.z = Math.cos(a) * 0.55;
      ring.add(tooth);
    }
    return ring;
  }

  const augerOuter = buildAugerRing(2.45, 12, 1);
  const augerInner = buildAugerRing(1.45, 12, -1);
  const centerSpike = new T.Mesh(new T.ConeGeometry(0.55, 1.15, 6), bladeMat);
  centerSpike.rotation.x = Math.PI;
  centerSpike.position.y = -0.55;
  augerInner.add(centerSpike);
  mawHead.add(augerOuter, augerInner);
  mawGroup.add(mawHead);

  const mawSparkPos = new Float32Array(MAW_SPARK_COUNT * 3);
  const mawSparkGeo = new T.BufferGeometry();
  const mawSparkAttr = new T.BufferAttribute(mawSparkPos, 3);
  mawSparkGeo.setAttribute('position', mawSparkAttr);
  const mawSparkMat = new T.PointsMaterial({
    color: '#ffae3c',
    map: puffMap || null,
    size: 0.48,
    blending: T.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const mawSparks = new T.Points(mawSparkGeo, mawSparkMat);
  mawSparks.frustumCulled = false;
  mawGroup.add(mawSparks);

  const mawSparkSeeds = [];
  for (let i = 0; i < MAW_SPARK_COUNT; i++) {
    mawSparkSeeds.push({
      ang: nextRand() * Math.PI * 2,
      rad: 1.4 + nextRand() * 1.9,
      speed: 1.8 + nextRand() * 2.4,
      phase: nextRand()
    });
  }

  const mawBloodPool = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 3.4,
    hatchRadius: 2.34,
    color: '#640509'
  });
  mawGroup.add(mawBloodPool.group);

  const mawWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 20,
    seed: 0x2206,
    walls: ['+x', '-x', '+z', '-z']
  });
  mawGroup.add(mawWallBlood.group);

  const mawBloodPos = new Float32Array(MAW_BLOOD_COUNT * 3);
  const mawBloodGeo = new T.BufferGeometry();
  const mawBloodAttr = new T.BufferAttribute(mawBloodPos, 3);
  mawBloodGeo.setAttribute('position', mawBloodAttr);
  const mawBloodMat = new T.PointsMaterial({
    color: '#b40b12',
    map: dropletSpriteMap || puffMap || null,
    size: 0.42,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const mawBloodPoints = new T.Points(mawBloodGeo, mawBloodMat);
  mawBloodPoints.visible = false;
  mawBloodPoints.frustumCulled = false;
  mawGroup.add(mawBloodPoints);

  const mawBloodSeeds = [];
  for (let i = 0; i < MAW_BLOOD_COUNT; i++) {
    const ang = nextRand() * Math.PI * 2;
    const rad = 0.6 + nextRand() * 2.9;
    mawBloodSeeds.push({
      ang,
      rad,
      speed: 1.2 + nextRand() * 1.4,
      delay: nextRand() * 0.28,
      spin: (nextRand() > 0.5 ? 1 : -1) * (3.2 + nextRand() * 3.8)
    });
  }
  root.add(mawGroup);

  let mawTargetX = 0;
  let mawTargetZ = 0;
  let mawAperture = 0;
  let mawDropDepth = 0;

  function reset() {
    pendulumGroup.visible = false;
    pendulumTargetX = 0;
    pendulumTargetZ = 0;
    pendulumSwingAngle = 0;
    pendulumDrop = 0;
    pendulumRopeExt = 0;
    trackGroup.position.set(0, 0, 0);
    carriageGroup.position.set(0, HALF - 0.65, 0);
    for (const c of guideCols) {
      c.mesh.position.set(c.sx, HALF - 0.515, 0);
      c.mesh.scale.set(1, 0.27, 1);
    }
    armPivot.rotation.z = 0;
    floorScore.position.set(0, FLOOR_HATCH_TOP - 0.002, 0);
    aftermathMat.opacity = 0;
    honedEdgeMat.color.setRGB(2.6, 2.7, 2.9);
    honedEdgeMat.opacity = 0.92;
    pendulumBloodMat.opacity = 0;
    pendulumBloodPoints.visible = false;
    pendulumBloodPool.reset();
    pendulumWallBlood.reset();
    for (let i = 0; i < ROPE_COUNT; i++) {
      ropeExtArr[i] = 0.04;
      ropeSagArr[i] = 0.18;
      ropeVibArr[i] = 0;
      winchRingMats[i].color.set('#7a1e14');
      cuffLockMats[i].color.set('#c8341c');
      const st = PENDULUM_LIMB_STANDING[i];
      ropeTipPositions[i].set(st[0], -HALF + 0.02 + st[1], st[2]);
    }
    writePendulumRopes(0);

    vortexGroup.visible = false;
    vortexTargetX = 0;
    vortexTargetZ = 0;
    vortexIntensity = 0;
    louverGroup.position.set(0, FLOOR_HATCH_TOP - 0.004, 0);
    funnelMesh.position.set(0, -HALF + 5.6, 0);
    funnelMesh.rotation.y = 0;
    funnelMat.opacity = 0;
    windRibbonMat.opacity = 0;
    windWispMat.opacity = 0;
    vortexBloodMat.opacity = 0;
    vortexBloodPoints.visible = false;
    vortexBloodPool.reset();
    vortexWallBlood.reset();
    for (const d of impaleDaggers) d.mesh.visible = false;
    for (const flap of louverFlaps) flap.rotation.z = 0;

    loomGroup.visible = false;
    loomTargetX = 0;
    loomTargetZ = LOOM_STAGE_Z;
    loomTension = 0;
    loomSwingAngle = LOOM_FLUSH_ANGLE;
    loomFoldProgress = 0;
    loomLength = LOOM_FLUSH_LENGTH;
    loomPivot.rotation.x = loomSwingAngle;
    applyLoomAccordion(loomLength, 0, 0);
    loomCarriageZ = -Math.sin(loomSwingAngle) * loomLength;
    wireMat.emissiveIntensity = 0.08;
    loomBloodPool.reset();
    loomWallBlood.reset();
    loomBloodPoints.visible = false;
    loomBloodMat.opacity = 0;

    steamGroup.visible = false;
    steamPressure = 0;
    steamBellDrop = 0;
    steamBell.position.set(0, STEAM_BELL_TOP_Y, 0);
    steamBell.visible = false;
    steamBellPiston.visible = false;
    steamGlassMat.opacity = 0.22;
    steamJetMat.opacity = 0;
    steamJetPoints.visible = false;
    steamCondensateMat.opacity = 0;
    hazeMat.opacity = 0;
    steamPointsMat.opacity = 0;

    kilnGroup.visible = false;
    kilnHeat = 0;
    kilnCoilDrop = 0;
    kilnHelix.position.set(0, KILN_HELIX_TOP_Y, 0);
    kilnHelix.visible = false;
    for (const c of kilnConduits) c.mesh.visible = false;
    coilMat.emissive.set('#ff2404');
    coilMat.emissiveIntensity = 0;
    helixMat.emissive.set('#ff2804');
    helixMat.emissiveIntensity = 0;
    kilnSparkMat.opacity = 0;
    kilnSparks.visible = false;
    irShellMat.opacity = 0;
    kilnCharMat.opacity = 0;

    mawGroup.visible = false;
    mawTargetX = 0;
    mawTargetZ = 0;
    mawAperture = 0;
    mawDropDepth = 0;
    mawGroup.position.set(0, 0, 0);
    mawHead.position.set(0, MAW_HEAD_TOP_Y, 0);
    mawPiston.position.set(0, HALF - 0.25, 0);
    mawPiston.scale.y = 0.5;
    mawSparkMat.opacity = 0;
    mawBloodPool.reset();
    mawWallBlood.reset();
    mawBloodPoints.visible = false;
    mawBloodMat.opacity = 0;
    for (const plate of irisPlates) {
      plate.position.set(1.25, -0.045, 0);
      plate.rotation.z = 0;
    }
  }

  function setTargetPose(type, x, z) {
    if (type === 'pendulum-scythes') {
      pendulumTargetX = 0;
      pendulumTargetZ = 0;
      trackGroup.position.x = 0;
      carriageGroup.position.set(0, HALF - 0.65 - pendulumDrop, 0);
      floorScore.position.set(0, FLOOR_HATCH_TOP - 0.002, 0);
      return;
    }
    if (type === 'shrapnel-vortex') {
      vortexTargetX = 0;
      vortexTargetZ = 0;
      louverGroup.position.set(0, FLOOR_HATCH_TOP - 0.004, 0);
      funnelMesh.position.set(0, -HALF + 5.6, 0);
      return;
    }
    if (type === 'needle-loom') {
      loomTargetX = 0;
      loomTargetZ = LOOM_STAGE_Z;
      return;
    }
    if (type === 'floor-maw') {
      mawTargetX = 0;
      mawTargetZ = 0;
      mawGroup.position.set(0, 0, 0);
    }
  }

  function trigger(type) {
    if (type === 'pendulum-scythes') {
      pendulumGroup.visible = true;
      trackGroup.position.x = pendulumTargetX;
      carriageGroup.position.set(pendulumTargetX, HALF - 0.65, pendulumTargetZ);
      floorScore.position.set(pendulumTargetX, FLOOR_HATCH_TOP - 0.002, pendulumTargetZ);
      for (let i = 0; i < ROPE_COUNT; i++) {
        ropeExtArr[i] = 0.04;
        ropeSagArr[i] = 0.18;
        ropeVibArr[i] = 0;
        const st = PENDULUM_LIMB_STANDING[i];
        ropeTipPositions[i].set(pendulumTargetX + st[0], -HALF + 0.02 + st[1], pendulumTargetZ + st[2]);
      }
      writePendulumRopes(0);
      return true;
    }
    if (type === 'shrapnel-vortex') {
      vortexGroup.visible = true;
      louverGroup.position.set(vortexTargetX, FLOOR_HATCH_TOP - 0.004, vortexTargetZ);
      funnelMesh.position.set(vortexTargetX, -HALF + 5.6, vortexTargetZ);
      return true;
    }
    if (type === 'needle-loom') {
      loomGroup.visible = true;
      loomSwingAngle = LOOM_FLUSH_ANGLE;
      loomFoldProgress = 0;
      loomLength = LOOM_FLUSH_LENGTH;
      loomPivot.rotation.x = loomSwingAngle;
      applyLoomAccordion(loomLength, 0, 0);
      loomCarriageZ = -Math.sin(loomSwingAngle) * loomLength;
      loomBloodPool.reset();
      loomWallBlood.reset();
      loomBloodPoints.visible = false;
      loomBloodMat.opacity = 0;
      return true;
    }
    if (type === 'steam-autoclave') {
      steamGroup.visible = true;
      steamBellDrop = 0;
      steamBell.position.set(0, STEAM_BELL_TOP_Y, 0);
      steamBell.visible = false;
      steamBellPiston.visible = false;
      steamJetMat.opacity = 0;
      steamJetPoints.visible = false;
      steamCondensateMat.opacity = 0;
      return true;
    }
    if (type === 'induction-furnace') {
      kilnGroup.visible = true;
      kilnCoilDrop = 0;
      kilnHelix.position.set(0, KILN_HELIX_TOP_Y, 0);
      kilnHelix.visible = false;
      for (const c of kilnConduits) c.mesh.visible = false;
      kilnSparkMat.opacity = 0;
      kilnSparks.visible = false;
      return true;
    }
    if (type === 'floor-maw') {
      mawGroup.visible = true;
      mawGroup.position.set(0, 0, 0);
      mawDropDepth = 0;
      mawAperture = 0;
      mawHead.position.set(0, MAW_HEAD_TOP_Y, 0);
      mawBloodPool.reset();
      mawWallBlood.reset();
      mawBloodPoints.visible = false;
      mawBloodMat.opacity = 0;
      return true;
    }
    return false;
  }

  function update(type, elapsed, telEnd, impEnd) {
    if (type === 'pendulum-scythes') {
      const ropeStart = TRAP_CUTSCENE_TIMING.PENDULUM_ROPE_START;
      const cutAt = TRAP_CUTSCENE_TIMING.PENDULUM_CUT_AT;
      const suspendEnd = TRAP_CUTSCENE_TIMING.PENDULUM_SUSPEND_END;
      const bisectAt = TRAP_CUTSCENE_TIMING.PENDULUM_BISECT_AT;
      const swingOmega = 3.1;

      const ROPE_SHOOT_OFFSETS = [0.95, 1.40, 0.00, 0.45];
      let angle = 0;
      let drop = 0;
      if (elapsed < ropeStart) {
        const wake = smooth01(elapsed / ropeStart);
        const pulse = 0.65 + 0.35 * Math.sin(elapsed * 20);
        angle = 0.92 * Math.sin(swingOmega * (elapsed - bisectAt)) * wake * 0.45;
        drop = 0;
        aftermathMat.opacity = 0;
        for (let i = 0; i < ROPE_COUNT; i++) {
          ropeExtArr[i] = lerp(0.04, 0.12, wake);
          ropeSagArr[i] = 0.20;
          ropeVibArr[i] = 0.01 * wake;
          winchRingMats[i].color.setRGB(0.6 + 1.4 * wake * pulse, 0.16 + 0.28 * wake * pulse, 0.08);
          cuffLockMats[i].color.setRGB(1.4 * wake, 0.38 * wake, 0.12);
          const st = PENDULUM_LIMB_STANDING[i];
          ropeTipPositions[i].set(pendulumTargetX + st[0], -HALF + 0.02 + st[1], pendulumTargetZ + st[2]);
        }
        trapLight.color.set('#ffbe78');
        trapLight.position.set(pendulumTargetX, -HALF + 3.6, 0.8);
        trapLight.intensity = 4.2 + 1.8 * wake;
      } else if (elapsed < cutAt) {
        const volley = elapsed - ropeStart;
        const windUp = smooth01(elapsed / cutAt);
        angle = 0.92 * Math.sin(swingOmega * (elapsed - bisectAt)) * windUp;
        drop = 0;
        aftermathMat.opacity = 0;
        for (let i = 0; i < ROPE_COUNT; i++) {
          const st = PENDULUM_LIMB_STANDING[i];
          ropeTipPositions[i].set(pendulumTargetX + st[0], -HALF + 0.02 + st[1], pendulumTargetZ + st[2]);
          const shootAt = ROPE_SHOOT_OFFSETS[i];
          if (volley < shootAt) {
            ropeExtArr[i] = 0.12;
            ropeSagArr[i] = 0.20;
            ropeVibArr[i] = 0.01;
            winchRingMats[i].color.setRGB(1.4, 0.36, 0.12);
            cuffLockMats[i].color.setRGB(1.2, 0.32, 0.10);
          } else {
            const fly = smooth01(clamp01((volley - shootAt) / 0.35));
            const postLand = Math.max(0, volley - (shootAt + 0.35));
            const taut = volley >= 1.75 ? clamp01((volley - 1.75) / 0.85) : 0;
            ropeExtArr[i] = lerp(0.12, 1.0, fly);
            ropeSagArr[i] = lerp(lerp(0.28, 0.08, fly), 0.03, taut);
            ropeVibArr[i] = fly < 1 ? 0.045 : (0.022 + 0.025 * Math.exp(-postLand * 3.0) + 0.015 * taut);
            if (fly < 1) {
              winchRingMats[i].color.setRGB(2.6, 1.35, 0.38);
              cuffLockMats[i].color.setRGB(2.8, 1.45, 0.42);
            } else {
              winchRingMats[i].color.setRGB(2.0, 0.30, 0.14);
              cuffLockMats[i].color.setRGB(2.2, 0.28, 0.14);
            }
          }
        }
        trapLight.color.set('#ffbe78');
        trapLight.position.set(pendulumTargetX, lerp(-HALF + 3.2, -HALF + 1.8, clamp01(elapsed / 1.4)), 0.8);
        trapLight.intensity = 5.5 + 3.0 * windUp;
      } else if (elapsed < suspendEnd) {
        const hoistT = smooth01((elapsed - cutAt) / (suspendEnd - cutAt));
        drop = lerp(0, 1.15, hoistT);
        angle = 0.92 * Math.sin(swingOmega * (elapsed - bisectAt));
        aftermathMat.opacity = 0;
        for (let i = 0; i < ROPE_COUNT; i++) {
          const st = PENDULUM_LIMB_STANDING[i];
          const hz = PENDULUM_LIMB_HORIZONTAL[i];
          ropeExtArr[i] = 1.0;
          ropeSagArr[i] = lerp(0.10, 0.0, hoistT);
          ropeVibArr[i] = 0.022;
          ropeTipPositions[i].set(
            pendulumTargetX + lerp(st[0], hz[0], hoistT),
            -HALF + 0.02 + lerp(st[1], hz[1], hoistT),
            pendulumTargetZ + lerp(st[2], hz[2], hoistT)
          );
        }
        trapLight.color.set('#e88a38');
        trapLight.position.set(pendulumTargetX, 2.2, pendulumTargetZ);
        trapLight.intensity = 3.2 + 1.4 * hoistT;
      } else if (elapsed < bisectAt) {
        const descendT = clamp01((elapsed - suspendEnd) / (bisectAt - suspendEnd));
        drop = lerp(1.15, MAX_DROP, descendT);
        angle = 0.92 * Math.sin(swingOmega * (elapsed - bisectAt));
        const passGlint = Math.max(0, 1 - Math.abs(angle) / 0.26);
        aftermathMat.opacity = 0;
        for (let i = 0; i < ROPE_COUNT; i++) {
          const hz = PENDULUM_LIMB_HORIZONTAL[i];
          ropeExtArr[i] = 1.0;
          ropeSagArr[i] = 0.0;
          ropeVibArr[i] = 0.025 + 0.015 * descendT;
          ropeTipPositions[i].set(
            pendulumTargetX + hz[0],
            -HALF + 0.02 + hz[1],
            pendulumTargetZ + hz[2]
          );
        }
        trapLight.color.set(passGlint > 0.25 ? '#f5b87a' : '#c6d8ee');
        trapLight.position.set(pendulumTargetX, lerp(2.0, 0.2, descendT), pendulumTargetZ);
        trapLight.intensity = 3.6 + passGlint * 4.4 * (0.4 + 0.6 * descendT);
      } else {
        const post = elapsed - bisectAt;
        drop = MAX_DROP;
        angle = 0.92 * Math.sin(swingOmega * post) * Math.exp(-post * 0.45);
        aftermathMat.opacity = lerp(0, 0.68, smooth01(post / 0.8));
        if (post < 0.48) {
          const pullT = smooth01(post / 0.24);
          for (let i = 0; i < ROPE_COUNT; i++) {
            const hz = PENDULUM_LIMB_HORIZONTAL[i];
            const pullZ = (i < 2 ? -1 : 1) * PENDULUM_SPLIT_PULL * pullT;
            ropeExtArr[i] = 1.0;
            ropeSagArr[i] = 0.0;
            ropeVibArr[i] = 0.05 * (1 - post / 0.48);
            ropeTipPositions[i].set(
              pendulumTargetX + hz[0],
              -HALF + 0.02 + hz[1],
              pendulumTargetZ + hz[2] + pullZ
            );
          }
          trapLight.color.set('#ff2a1f');
          trapLight.position.set(pendulumTargetX, -1.2, pendulumTargetZ);
          trapLight.intensity = 8.4 - 3.0 * (post / 0.48);
        } else {
          const retT = smooth01((post - 0.48) / 1.4);
          const slackT = clamp01((post - 0.48) / 0.45);
          for (let i = 0; i < ROPE_COUNT; i++) {
            const hz = PENDULUM_LIMB_HORIZONTAL[i];
            const pullZ = (i < 2 ? -1 : 1) * PENDULUM_SPLIT_PULL;
            ropeExtArr[i] = lerp(1.0, 0.05, retT);
            ropeSagArr[i] = lerp(0.0, 0.85, slackT);
            ropeVibArr[i] = 0;
            ropeTipPositions[i].set(
              pendulumTargetX + hz[0],
              -HALF + 0.02 + lerp(hz[1], 0.35, slackT),
              pendulumTargetZ + hz[2] + pullZ
            );
          }
          trapLight.color.set('#8f1a18');
          trapLight.position.set(pendulumTargetX, -1.8, pendulumTargetZ);
          trapLight.intensity = Math.max(0.25, 3.2 * Math.exp(-(post - 0.48) * 0.75));
        }
      }

      pendulumDrop = drop;
      trackGroup.position.x = pendulumTargetX;
      carriageGroup.position.set(pendulumTargetX, HALF - 0.65 - drop, pendulumTargetZ);
      floorScore.position.set(pendulumTargetX, FLOOR_HATCH_TOP - 0.002, pendulumTargetZ);
      const colSpan = 0.27 + drop;
      for (const c of guideCols) {
        c.mesh.position.set(pendulumTargetX + c.sx, HALF - 0.38 - colSpan * 0.5, pendulumTargetZ);
        c.mesh.scale.set(1, colSpan, 1);
      }
      armPivot.rotation.z = angle;
      pendulumSwingAngle = angle;
      writePendulumRopes(elapsed);

      if (elapsed < bisectAt) {
        honedEdgeMat.color.setRGB(2.6, 2.7, 2.9);
        pendulumBloodPoints.visible = false;
        pendulumBloodMat.opacity = 0;
        pendulumBloodPool.reset();
        pendulumWallBlood.reset();
      } else {
        const post = elapsed - bisectAt;
        honedEdgeMat.color.setRGB(2.4, 0.45, 0.35);
        pendulumBloodPoints.visible = true;
        const poolGrow = smooth01(post / 1.4);
        pendulumBloodPool.setProgress(lerp(0, 0.84, poolGrow), lerp(0.25, 1.0, poolGrow), pendulumTargetX, pendulumTargetZ);
        pendulumWallBlood.setOpacity(lerp(0, 0.78, smooth01(post / 0.55)));
        pendulumBloodMat.opacity = post < 1.3 ? 0.90 : lerp(0.90, 0.35, clamp01((post - 1.3) / 1.8));
        const pullT = post < 0.48 ? smooth01(post / 0.24) : 1;
        const dropT = post >= 0.48 ? smooth01((post - 0.48) / 0.55) : 0;
        const halfY = -HALF + 0.02 + lerp(2.65, 0.30, dropT);
        for (let i = 0; i < PENDULUM_BLOOD_COUNT; i++) {
          const s = pendulumBloodSeeds[i];
          if (i < 70) {
            const airT = post;
            const bx = pendulumTargetX + s.vx * airT;
            const bz = pendulumTargetZ + s.vz * airT;
            const floorY = chamberFloorY(bx, bz, 0.03);
            const by = Math.max(floorY, -HALF + 2.65 + s.vy * airT - 9.0 * airT * airT);
            pendulumBloodPos[i * 3] = bx;
            pendulumBloodPos[i * 3 + 1] = by;
            pendulumBloodPos[i * 3 + 2] = bz;
          } else {
            const cycle = ((post * 1.15 + s.phase) % 1.0);
            const sideZ = (i & 1 ? -1 : 1) * PENDULUM_SPLIT_PULL * pullT;
            const dx = pendulumTargetX + s.offsetX;
            const dz = pendulumTargetZ + sideZ;
            const floorY = chamberFloorY(dx, dz, 0.02);
            pendulumBloodPos[i * 3] = dx;
            pendulumBloodPos[i * 3 + 1] = Math.max(floorY, halfY * (1 - cycle * 0.7) + floorY * cycle * 0.7);
            pendulumBloodPos[i * 3 + 2] = dz;
          }
        }
        pendulumBloodAttr.needsUpdate = true;
      }
      return true;
    }

    if (type === 'shrapnel-vortex') {
      const bound = HALF - 0.35;
      const cutAt = TRAP_CUTSCENE_TIMING.VORTEX_CUT_AT;
      const impEndV = TRAP_CUTSCENE_TIMING.VORTEX_IMPACT_END;

      if (elapsed < cutAt) {
        const beatT = smooth01(elapsed / cutAt);
        vortexIntensity = lerp(0.15, 0.85, beatT);
        for (const flap of louverFlaps) flap.rotation.z = 0.85 * beatT;
        funnelMesh.rotation.y = elapsed * (2.4 + 4.0 * beatT);
        funnelMat.opacity = 0.14 + 0.18 * beatT;
        windRibbonMat.opacity = 0.18 + 0.42 * beatT;
        windWispMat.opacity = 0.32 + 0.46 * beatT;
        vortexBloodPool.reset();
        vortexWallBlood.reset();

        trapLight.color.set('#a8efff');
        trapLight.position.set(vortexTargetX, -HALF + 3.6, vortexTargetZ + 0.8);
        trapLight.intensity = 3.6 + 3.8 * beatT;

        for (let i = 0; i < SHARD_COUNT; i++) {
          const p = shardParams[i];
          const isInner = i < 36;
          const ang = p.angle0 + elapsed * p.orbitSpeed * (0.65 + 1.05 * beatT);
          const rad = isInner ? lerp(2.2, p.baseRadius, beatT) : lerp(1.2, p.baseRadius, beatT);
          const sy = isInner
            ? (-HALF + 2.5 + p.heightFrac * 4.0 * (0.4 + 0.6 * beatT))
            : (-HALF + 0.20 + p.heightFrac * 8.5 * (0.35 + 0.65 * beatT));
          dummy.position.set(
            Math.max(-bound, Math.min(bound, vortexTargetX + Math.cos(ang) * rad)),
            sy,
            Math.max(-bound, Math.min(bound, vortexTargetZ + Math.sin(ang) * rad))
          );
          dummy.rotation.set(elapsed * p.spinSpeed * 0.6, ang + elapsed * 1.8, elapsed * p.spinSpeed * 0.4);
          dummy.scale.setScalar(p.scale * (0.55 + 0.45 * beatT));
          dummy.updateMatrix();
          shardsMesh.setMatrixAt(i, dummy.matrix);
        }

        for (let i = 0; i < impaleDaggers.length; i++) {
          const d = impaleDaggers[i];
          const hitAt = VORTEX_IMPALE_TIMES[i];
          if (elapsed < hitAt) {
            d.mesh.visible = false;
          } else {
            d.mesh.visible = true;
            const flyT = smooth01(clamp01((elapsed - hitAt) / 0.24));
            daggerFrom.set(d.fromX, d.fromY, d.fromZ);
            daggerTo.set(d.toX, d.toY, d.toZ);
            d.mesh.position.lerpVectors(daggerFrom, daggerTo, flyT);
            daggerDir.subVectors(daggerTo, daggerFrom).normalize();
            d.mesh.quaternion.setFromUnitVectors(daggerUp, daggerDir);
          }
        }

        const anyImpale = elapsed >= VORTEX_IMPALE_TIMES[0];
        vortexBloodPoints.visible = anyImpale;
        vortexBloodMat.opacity = anyImpale ? 0.85 : 0;
        if (anyImpale) {
          for (let i = 0; i < VORTEX_BLOOD_COUNT; i++) {
            const s = vortexBloodSeeds[i];
            const hitAt = VORTEX_IMPALE_TIMES[s.site];
            if (elapsed < hitAt) {
              vortexBloodPos[i * 3] = 0;
              vortexBloodPos[i * 3 + 1] = -HALF - 4;
              vortexBloodPos[i * 3 + 2] = 0;
            } else {
              const dtHit = Math.min(1.4, elapsed - hitAt);
              const tgt = VORTEX_IMPALE_TARGETS[s.site];
              const bx = tgt[0] + s.vx * dtHit * 0.55;
              const bz = tgt[2] + s.vz * dtHit * 0.55;
              vortexBloodPos[i * 3] = bx;
              vortexBloodPos[i * 3 + 1] = Math.max(chamberFloorY(bx, bz, 0.03), -HALF + 0.02 + tgt[1] + s.vy * dtHit * 0.35 - 4.8 * dtHit * dtHit);
              vortexBloodPos[i * 3 + 2] = bz;
            }
          }
          vortexBloodAttr.needsUpdate = true;
        }
      } else if (elapsed < impEndV) {
        const impT = clamp01((elapsed - cutAt) / Math.max(0.1, impEndV - cutAt));
        vortexIntensity = 0.88 + 0.12 * Math.sin(elapsed * 12);
        for (const flap of louverFlaps) flap.rotation.z = 0.85;
        funnelMesh.rotation.y = elapsed * 6.8;
        funnelMat.opacity = 0.30;
        windRibbonMat.opacity = 0.62;
        windWispMat.opacity = 0.78;
        for (const d of impaleDaggers) d.mesh.visible = false;

        const poolGrow = smooth01(impT / 0.8);
        vortexBloodPool.setProgress(lerp(0, 0.65, poolGrow), lerp(0.25, 0.88, poolGrow), vortexTargetX, vortexTargetZ);
        vortexWallBlood.setOpacity(lerp(0.15, 0.72, impT));

        vortexBloodPoints.visible = true;
        vortexBloodMat.opacity = 0.88;
        for (let i = 0; i < VORTEX_BLOOD_COUNT; i++) {
          const s = vortexBloodSeeds[i];
          const ang = s.ang + elapsed * 4.4;
          const r = s.rad + Math.sin(elapsed * 3.1 + s.phase) * 0.35;
          vortexBloodPos[i * 3] = vortexTargetX + Math.cos(ang) * r;
          vortexBloodPos[i * 3 + 1] = -HALF + 0.35 + ((s.phase + elapsed * 0.55) % 1.0) * 5.2;
          vortexBloodPos[i * 3 + 2] = vortexTargetZ + Math.sin(ang) * r;
        }
        vortexBloodAttr.needsUpdate = true;

        trapLight.color.set(Math.sin(elapsed * 22) > 0 ? '#a8f4ff' : '#ff3a2d');
        trapLight.position.set(vortexTargetX, -1.0, vortexTargetZ);
        trapLight.intensity = 4.6 + 3.2 * Math.sin(elapsed * 18);
        const tighten = Math.sin(impT * Math.PI);
        for (let i = 0; i < SHARD_COUNT; i++) {
          const p = shardParams[i];
          const ang = p.angle0 + elapsed * p.orbitSpeed * 1.65;
          const rad = lerp(p.baseRadius, p.baseRadius * 0.55, tighten);
          const sy = -HALF + 0.35 + p.heightFrac * 11.2;
          dummy.position.set(
            Math.max(-bound, Math.min(bound, vortexTargetX + Math.cos(ang) * rad)),
            sy,
            Math.max(-bound, Math.min(bound, vortexTargetZ + Math.sin(ang) * rad))
          );
          dummy.rotation.set(elapsed * p.spinSpeed, ang + elapsed * 2.5, elapsed * p.spinSpeed * 0.7);
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          shardsMesh.setMatrixAt(i, dummy.matrix);
        }
      } else {
        const aft = elapsed - impEndV;
        const fallT = smooth01(aft / 1.4);
        vortexIntensity = Math.max(0, 0.85 * (1 - fallT));
        for (const flap of louverFlaps) flap.rotation.z = 0.85 * (1 - fallT);
        funnelMesh.rotation.y = elapsed * lerp(6.8, 0.6, fallT);
        funnelMat.opacity = 0.30 * (1 - fallT);
        windRibbonMat.opacity = 0.62 * (1 - fallT);
        windWispMat.opacity = 0.78 * (1 - fallT);
        for (const d of impaleDaggers) d.mesh.visible = false;

        vortexBloodPool.setProgress(lerp(0.65, 0.80, fallT), lerp(0.88, 1.0, fallT), vortexTargetX, vortexTargetZ);
        vortexWallBlood.setOpacity(0.72);
        vortexBloodPoints.visible = fallT < 0.95;
        vortexBloodMat.opacity = 0.88 * (1 - fallT);
        for (let i = 0; i < VORTEX_BLOOD_COUNT; i++) {
          const s = vortexBloodSeeds[i];
          const ang = s.ang + impEndV * 4.4;
          const bx = vortexTargetX + Math.cos(ang) * s.rad;
          const bz = vortexTargetZ + Math.sin(ang) * s.rad;
          vortexBloodPos[i * 3] = bx;
          vortexBloodPos[i * 3 + 1] = lerp(-HALF + 0.35 + (s.phase * 5.2), chamberFloorY(bx, bz, 0.03), fallT);
          vortexBloodPos[i * 3 + 2] = bz;
        }
        vortexBloodAttr.needsUpdate = true;

        trapLight.color.set('#78c8dc');
        trapLight.position.set(vortexTargetX, -HALF + 1.8, vortexTargetZ);
        trapLight.intensity = Math.max(0.20, 2.4 * Math.exp(-aft * 0.9));
        for (let i = 0; i < SHARD_COUNT; i++) {
          const p = shardParams[i];
          const ang = p.angle0 + impEndV * p.orbitSpeed * 1.65 + (1 - fallT) * 2.2;
          const orbX = Math.max(-bound, Math.min(bound, vortexTargetX + Math.cos(ang) * p.baseRadius));
          const orbZ = Math.max(-bound, Math.min(bound, vortexTargetZ + Math.sin(ang) * p.baseRadius));
          const orbY = -HALF + 0.35 + p.heightFrac * 11.2;
          dummy.position.set(
            lerp(orbX, p.restX, fallT),
            lerp(orbY, chamberFloorY(p.restX, p.restZ, 0.03), fallT),
            lerp(orbZ, p.restZ, fallT)
          );
          dummy.rotation.set(
            lerp(impEndV * p.spinSpeed, Math.PI / 2, fallT),
            lerp(ang, p.restRotY, fallT),
            lerp(impEndV * p.spinSpeed * 0.7, 0, fallT)
          );
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          shardsMesh.setMatrixAt(i, dummy.matrix);
        }
      }

      const windVis = windRibbonMat.opacity > 0.01;
      for (const r of windRibbons) {
        r.mesh.visible = windVis;
        r.mesh.position.set(vortexTargetX, r.baseY + Math.sin(elapsed * 2.5 + r.phase) * 0.45, vortexTargetZ);
        r.mesh.rotation.z = elapsed * r.speed + r.phase;
      }
      windWispPoints.visible = windVis;
      if (windVis) {
        const wHeight = elapsed < cutAt ? lerp(4.0, 10.5, smooth01(elapsed / cutAt)) : 10.5;
        for (let i = 0; i < WIND_WISP_COUNT; i++) {
          const w = windWispSeeds[i];
          const ang = w.angle0 + elapsed * w.speed;
          const riseFrac = (w.heightFrac + elapsed * 0.35) % 1.0;
          windWispPos[i * 3] = vortexTargetX + Math.cos(ang) * w.radius;
          windWispPos[i * 3 + 1] = -HALF + 0.25 + riseFrac * wHeight;
          windWispPos[i * 3 + 2] = vortexTargetZ + Math.sin(ang) * w.radius;
        }
        windWispAttr.needsUpdate = true;
      }
      shardsMesh.instanceMatrix.needsUpdate = true;
      return true;
    }

    if (type === 'needle-loom') {
      const loomSwingAt = TRAP_CUTSCENE_TIMING.LOOM_SWING_AT;
      const loomFoldStart = TRAP_CUTSCENE_TIMING.LOOM_FOLD_START;
      const loomCollapseAt = TRAP_CUTSCENE_TIMING.LOOM_COLLAPSE_AT;
      const loomImpEnd = TRAP_CUTSCENE_TIMING.LOOM_IMPACT_END;
      let vibAmp = 0;
      if (elapsed < loomSwingAt) {
        // Wire grid lies flush against the ceiling as player FOV tilts upward to spot it
        const lookT = smooth01(elapsed / loomSwingAt);
        loomSwingAngle = LOOM_FLUSH_ANGLE;
        loomFoldProgress = 0;
        loomLength = LOOM_FLUSH_LENGTH;
        loomTension = 0.45 * lookT;
        vibAmp = 0.012 * lookT;
        wireMat.emissiveIntensity = 0.08 + 0.05 * lookT;
        loomBloodPool.reset();
        loomWallBlood.reset();
        loomBloodPoints.visible = false;
        loomBloodMat.opacity = 0;
        trapLight.color.set('#dce4ec');
        trapLight.position.set(0, HALF - 1.4, 3.2);
        trapLight.intensity = 1.8 + 1.4 * lookT;
      } else if (elapsed < loomFoldStart) {
        // Immediate swing off the ceiling through the standing explorer, stopping dead vertical
        const swingSpan = elapsed - loomSwingAt;
        if (swingSpan < 0.58) {
          const arcT = smooth01(swingSpan / 0.58);
          loomSwingAngle = lerp(LOOM_FLUSH_ANGLE, 0.16, arcT);
          loomLength = Math.min(LOOM_MAX_LENGTH, LOOM_FLUSH_LENGTH / Math.max(0.45, Math.abs(Math.sin(loomSwingAngle))));
          loomTension = lerp(0.45, 1.0, arcT);
          vibAmp = 0.024 * (1 - arcT * 0.4);
          trapLight.intensity = 4.6;
        } else {
          const dampT = smooth01((swingSpan - 0.58) / Math.max(0.1, loomFoldStart - loomSwingAt - 0.58));
          loomSwingAngle = lerp(0.16, LOOM_VERTICAL_ANGLE, dampT);
          loomLength = LOOM_MAX_LENGTH;
          loomTension = lerp(1.0, 0.98, dampT);
          vibAmp = 0.016 * (1 - dampT * 0.3);
          trapLight.intensity = 3.8;
        }
        loomFoldProgress = 0;
        wireMat.emissiveIntensity = 0.13;
        loomBloodPool.reset();
        loomWallBlood.reset();
        loomBloodPoints.visible = false;
        loomBloodMat.opacity = 0;
        trapLight.color.set('#eef2f6');
        trapLight.position.set(0, -HALF + 4.4, -Math.sin(loomSwingAngle) * 6.5);
      } else if (elapsed < loomCollapseAt) {
        // Grid hangs vertical and folds up like an accordion to the ceiling while explorer stands intact (~2s)
        const foldElapsed = elapsed - loomFoldStart;
        const holdSpan = Math.max(0.1, loomCollapseAt - loomFoldStart);
        loomSwingAngle = LOOM_VERTICAL_ANGLE;
        loomFoldProgress = smooth01(foldElapsed / 0.95);
        loomLength = lerp(LOOM_MAX_LENGTH, LOOM_FOLDED_LENGTH, loomFoldProgress);
        loomTension = lerp(0.98, 0.86, clamp01(foldElapsed / holdSpan));
        vibAmp = 0.012 * (1 - clamp01(foldElapsed / holdSpan) * 0.7);
        wireMat.emissiveIntensity = 0.10;
        loomBloodPool.reset();
        loomWallBlood.reset();
        loomBloodPoints.visible = false;
        loomBloodMat.opacity = 0;
        trapLight.color.set('#d4dce4');
        trapLight.position.set(0, -HALF + 3.8, 0);
        trapLight.intensity = 3.2;
      } else if (elapsed < loomImpEnd) {
        // Dramatic fall-apart & arterial blood surge onto hatch top and walls
        const collapseT = clamp01((elapsed - loomCollapseAt) / Math.max(0.1, loomImpEnd - loomCollapseAt));
        loomSwingAngle = LOOM_VERTICAL_ANGLE;
        loomFoldProgress = 1;
        loomLength = LOOM_FOLDED_LENGTH;
        loomTension = lerp(0.86, 0.70, collapseT);
        vibAmp = 0.004 * (1 - collapseT);
        wireMat.emissiveIntensity = 0.08;
        loomBloodPool.setProgress(
          lerp(0, 0.90, smooth01(collapseT / 0.55)),
          lerp(0.20, 1.0, smooth01(collapseT / 0.85)),
          0,
          loomTargetZ
        );
        loomWallBlood.setOpacity(lerp(0, 0.76, smooth01(collapseT / 0.55)));
        loomBloodPoints.visible = true;
        loomBloodMat.opacity = 0.88 * (1 - Math.max(0, collapseT - 0.6) / 0.4);
        for (let i = 0; i < LOOM_BLOOD_COUNT; i++) {
          const b = loomBloodSeeds[i];
          const dropT = clamp01((collapseT - b.delay) * b.speed);
          const px = lerp(b.startX, b.endX, dropT);
          const pz = loomTargetZ + lerp(b.startZ, b.endZ, dropT);
          const floorY = chamberFloorY(px, pz, 0.025);
          const py = Math.max(floorY, lerp(b.startY, floorY, dropT * dropT));
          loomBloodPos[i * 3] = px;
          loomBloodPos[i * 3 + 1] = py;
          loomBloodPos[i * 3 + 2] = pz;
        }
        loomBloodAttr.needsUpdate = true;
        trapLight.color.set('#b86a6a');
        trapLight.position.set(0, -HALF + 2.8, loomTargetZ);
        trapLight.intensity = lerp(3.4, 2.0, collapseT);
      } else {
        const aft = elapsed - loomImpEnd;
        const relaxT = smooth01(aft / 1.2);
        loomSwingAngle = LOOM_VERTICAL_ANGLE;
        loomFoldProgress = 1;
        loomLength = LOOM_FOLDED_LENGTH;
        loomTension = lerp(0.70, 0.18, relaxT);
        wireMat.emissiveIntensity = 0.06;
        loomBloodPool.setProgress(0.90, 1.0, 0, loomTargetZ);
        loomWallBlood.setOpacity(0.76);
        loomBloodPoints.visible = false;
        loomBloodMat.opacity = 0;
        trapLight.color.set('#96686c');
        trapLight.position.set(0, -HALF + 2.4, loomTargetZ);
        trapLight.intensity = Math.max(0.25, 2.0 * Math.exp(-aft * 0.8));
      }

      loomPivot.rotation.x = loomSwingAngle;
      loomCarriageZ = -Math.sin(loomSwingAngle) * loomLength;
      applyLoomAccordion(loomLength, vibAmp, elapsed);
      return true;
    }

    if (type === 'steam-autoclave') {
      const bound = HALF - 0.35;
      let jetOp = 0;
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        steamBellDrop = elapsed < 0.65 ? 0 : smooth01((elapsed - 0.65) / 0.90);
        const jetRamp = elapsed < 1.45 ? 0 : smooth01((elapsed - 1.45) / Math.max(0.1, telEnd - 1.45));
        steamPressure = 0.45 * telT;
        steamGlassMat.opacity = lerp(0.22, 0.42, steamBellDrop);
        jetOp = 0.62 * jetRamp;
        steamPointsMat.opacity = 0.38 * telT;
        hazeMat.opacity = 0.14 * telT;
        steamCondensateMat.opacity = 0;
        trapLight.color.set('#ffcf9e');
        trapLight.position.set(0, -HALF + 3.6, 0);
        trapLight.intensity = 1.6 + 2.4 * telT;
        for (let i = 0; i < STEAM_PARTICLE_COUNT; i++) {
          const p = steamSeeds[i];
          const jet = ((elapsed * p.speed * 1.4 + p.phase) % 1) * (HALF * 0.85) * telT;
          let px = p.lane;
          let pz = p.lane;
          if (p.wall === 0) pz = (HALF - 0.3) - jet;
          else if (p.wall === 1) pz = -(HALF - 0.3) + jet;
          else if (p.wall === 2) px = (HALF - 0.3) - jet;
          else px = -(HALF - 0.3) + jet;
          steamPos[i * 3] = Math.max(-bound, Math.min(bound, px));
          steamPos[i * 3 + 1] = Math.max(-HALF + 0.5, Math.min(HALF - 0.5, -HALF + 3.6 + p.heightOffset * telT));
          steamPos[i * 3 + 2] = Math.max(-bound, Math.min(bound, pz));
        }
      } else if (elapsed < impEnd) {
        const impT = clamp01((elapsed - telEnd) / Math.max(0.1, impEnd - telEnd));
        steamBellDrop = 1.0;
        steamPressure = lerp(0.45, 1.0, smooth01(impT / 0.35));
        steamGlassMat.opacity = lerp(0.42, 0.54, steamPressure);
        jetOp = 0.78 + 0.12 * Math.sin(elapsed * 26);
        steamPointsMat.opacity = 0.86;
        hazeMat.opacity = 0.42 * steamPressure;
        steamCondensateMat.opacity = lerp(0, 0.48, smooth01(impT / 0.7));
        trapLight.color.set('#fff1de');
        trapLight.position.set(0, -HALF + 3.4, 0);
        trapLight.intensity = 4.0 + 2.6 * steamPressure;
        for (let i = 0; i < STEAM_PARTICLE_COUNT; i++) {
          const p = steamSeeds[i];
          const ang = p.phase + elapsed * p.speed * 2.4;
          const rad = Math.min(2.22, p.swirlR * (0.65 + 0.35 * Math.sin(elapsed * 2.5 + p.phase)));
          steamPos[i * 3] = Math.cos(ang) * rad;
          steamPos[i * 3 + 1] = Math.max(FLOOR_HATCH_TOP + 0.3, Math.min(FLOOR_HATCH_TOP + 7.2, FLOOR_HATCH_TOP + 3.6 + p.heightOffset * 0.85));
          steamPos[i * 3 + 2] = Math.sin(ang) * rad;
        }
      } else {
        const aft = elapsed - impEnd;
        const ventT = smooth01(aft / 2.0);
        steamBellDrop = lerp(1.0, 0.0, smooth01(aft / 1.8));
        steamPressure = lerp(1.0, 0.14, ventT);
        steamGlassMat.opacity = lerp(0.54, 0.22, ventT);
        jetOp = 0.65 * (1 - smooth01(aft / 0.85));
        steamPointsMat.opacity = lerp(0.84, 0.22, ventT);
        hazeMat.opacity = 0.42 * (1 - ventT * 0.85);
        steamCondensateMat.opacity = 0.48;
        trapLight.color.set('#b8c6d4');
        trapLight.position.set(0, HALF - 2.2, 0);
        trapLight.intensity = Math.max(0.22, 2.4 * Math.exp(-aft * 0.75));
        for (let i = 0; i < STEAM_PARTICLE_COUNT; i++) {
          const p = steamSeeds[i];
          const rise = ((elapsed * 0.65 * p.speed + p.phase) % 1);
          const cx = (p.reliefCorner & 1 ? 1 : -1) * (HALF - 0.9);
          const cz = (p.reliefCorner & 2 ? 1 : -1) * (HALF - 0.9);
          steamPos[i * 3] = lerp(Math.cos(p.phase) * p.swirlR, cx + Math.sin(elapsed + p.phase) * 0.65, ventT);
          steamPos[i * 3 + 1] = lerp(-1.5 + p.heightOffset, HALF - 2.2 + rise * 1.9, ventT);
          steamPos[i * 3 + 2] = lerp(Math.sin(p.phase) * p.swirlR, cz + Math.cos(elapsed + p.phase) * 0.65, ventT);
        }
      }

      const bellY = STEAM_BELL_TOP_Y - steamBellDrop * STEAM_BELL_TRAVEL;
      steamBell.visible = steamBellDrop > 0.01;
      steamBell.position.set(0, bellY, 0);
      const bellCapTop = bellY + 7.72;
      const bellPistonLen = HALF - bellCapTop;
      steamBellPiston.visible = steamBellDrop > 0.01 && bellPistonLen > 0.05;
      if (steamBellPiston.visible) {
        steamBellPiston.position.set(0, HALF - bellPistonLen * 0.5, 0);
        steamBellPiston.scale.y = bellPistonLen;
      }
      steamJetPoints.visible = steamBell.visible && jetOp > 0.01;
      steamJetMat.opacity = jetOp;
      if (steamJetPoints.visible) {
        for (let i = 0; i < STEAM_JET_COUNT; i++) {
          const s = steamJetSeeds[i];
          const n = STEAM_BELL_NOZZLES[s.nozzleIdx];
          const travel = (elapsed * s.speed + s.phase) % 1.0;
          const r = lerp(2.32, 0.05, travel);
          const cosA = Math.cos(n.ang);
          const sinA = Math.sin(n.ang);
          // Yaw pivot rotation.y = n.ang places nozzle (r, 0) at (r*cosA, -r*sinA)
          const latSpread = s.jitterLat * travel;
          steamJetPos[i * 3] = r * cosA + sinA * latSpread;
          steamJetPos[i * 3 + 1] = bellY + n.yLocal + s.jitterY * travel;
          steamJetPos[i * 3 + 2] = -r * sinA + cosA * latSpread;
        }
        steamJetAttr.needsUpdate = true;
      }
      steamPosAttr.needsUpdate = true;
      return true;
    }

    if (type === 'induction-furnace') {
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        kilnCoilDrop = elapsed < 0.65 ? 0 : smooth01((elapsed - 0.65) / 0.90);
        kilnHeat = 0.48 * telT;
        coilMat.emissive.setRGB(1.0, 0.14 + 0.16 * telT, 0.02);
        coilMat.emissiveIntensity = 2.6 * telT;
        helixMat.emissive.setRGB(1.0, 0.12 + 0.20 * telT, 0.02);
        helixMat.emissiveIntensity = 2.8 * telT;
        kilnSparks.visible = telT > 0.25;
        kilnSparkMat.opacity = 0.42 * telT;
        irShellMat.opacity = 0.10 * telT;
        kilnCharMat.opacity = 0;
        trapLight.color.set('#ff3410');
        trapLight.position.set(0, -HALF + 3.2, 0);
        trapLight.intensity = 1.6 + 2.8 * telT;
      } else if (elapsed < impEnd) {
        const impT = clamp01((elapsed - telEnd) / Math.max(0.1, impEnd - telEnd));
        kilnCoilDrop = 1.0;
        kilnHeat = lerp(0.48, 1.0, smooth01(impT / 0.35));
        const pulse = 0.92 + 0.08 * Math.sin(elapsed * 48);
        coilMat.emissive.setRGB(1.0, lerp(0.30, 0.68, kilnHeat), lerp(0.04, 0.18, kilnHeat));
        coilMat.emissiveIntensity = (4.8 + 1.8 * kilnHeat) * pulse;
        helixMat.emissive.setRGB(1.0, lerp(0.32, 0.78, kilnHeat), lerp(0.04, 0.34, kilnHeat));
        helixMat.emissiveIntensity = (5.4 + 1.8 * kilnHeat) * pulse;
        kilnSparks.visible = true;
        kilnSparkMat.opacity = 0.90;
        irShellMat.opacity = 0.30 * kilnHeat * pulse;
        kilnCharMat.opacity = lerp(0, 0.78, smooth01(impT / 0.8));
        trapLight.color.set('#ff8834');
        trapLight.position.set(0, -HALF + 3.4, 0);
        trapLight.intensity = 5.6 + 2.8 * kilnHeat;
      } else {
        const aft = elapsed - impEnd;
        const coolT = smooth01(aft / 2.2);
        kilnCoilDrop = lerp(1.0, 0.0, smooth01(aft / 2.0));
        kilnHeat = lerp(1.0, 0.22, coolT);
        coilMat.emissive.setRGB(1.0, lerp(0.68, 0.12, coolT), lerp(0.18, 0.02, coolT));
        coilMat.emissiveIntensity = lerp(5.2, 0.95, coolT);
        helixMat.emissive.setRGB(1.0, lerp(0.74, 0.10, coolT), lerp(0.28, 0.02, coolT));
        helixMat.emissiveIntensity = lerp(5.8, 0.65, coolT);
        kilnSparks.visible = coolT < 0.75;
        kilnSparkMat.opacity = 0.85 * (1 - coolT);
        irShellMat.opacity = 0.24 * (1 - coolT);
        kilnCharMat.opacity = 0.78;
        trapLight.color.set('#b82408');
        trapLight.position.set(0, -HALF + 2.2, 0);
        trapLight.intensity = Math.max(0.35, 3.0 * Math.exp(-aft * 0.7));
      }

      const helixY = KILN_HELIX_TOP_Y - kilnCoilDrop * KILN_HELIX_TRAVEL;
      kilnHelix.visible = kilnCoilDrop > 0.01;
      kilnHelix.position.set(0, helixY, 0);
      const conduitLen = HALF - (helixY + 6.25);
      for (const c of kilnConduits) {
        c.mesh.visible = kilnCoilDrop > 0.01 && conduitLen > 0.05;
        if (c.mesh.visible) {
          c.mesh.position.set(c.sx, HALF - conduitLen * 0.5, 0);
          c.mesh.scale.y = conduitLen;
        }
      }
      if (kilnSparks.visible) {
        for (let i = 0; i < KILN_SPARK_COUNT; i++) {
          const s = kilnSparkSeeds[i];
          const phase = ((elapsed * s.speed + s.phase) % 1.0);
          const rad = lerp(2.08, 0.28, phase);
          const ang = s.ang + elapsed * 3.8;
          kilnSparkPos[i * 3] = Math.cos(ang) * rad;
          kilnSparkPos[i * 3 + 1] = helixY + s.yLocal + Math.sin(phase * Math.PI) * 0.35;
          kilnSparkPos[i * 3 + 2] = Math.sin(ang) * rad;
        }
        kilnSparkAttr.needsUpdate = true;
      }
      return true;
    }

    if (type === 'floor-maw') {
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        mawAperture = 0.45 * telT;
        mawDropDepth = 0.18 * smooth01(telT);
        augerOuter.rotation.y = elapsed * 3.0;
        augerInner.rotation.y = -elapsed * 3.8;
        mawSparkMat.opacity = 0.28 * telT;
        mawBloodPool.reset();
        mawWallBlood.reset();
        mawBloodPoints.visible = false;
        mawBloodMat.opacity = 0;
        trapLight.color.set('#ff8828');
        trapLight.position.set(0, MAW_HEAD_TOP_Y - mawDropDepth * MAW_HEAD_DROP_TRAVEL - 0.8, 0);
        trapLight.intensity = 1.8 + 2.4 * telT;
      } else if (elapsed < impEnd) {
        const impElapsed = elapsed - telEnd;
        const plungeT = smooth01(impElapsed / 0.52);
        mawAperture = lerp(0.45, 1.0, smooth01(impElapsed / 0.35));
        mawDropDepth = lerp(0.18, 1.0, plungeT);
        augerOuter.rotation.y = elapsed * 9.5;
        augerInner.rotation.y = -elapsed * 12.0;
        mawSparkMat.opacity = 0.92;
        if (impElapsed >= 0.38) {
          const shredT = clamp01((impElapsed - 0.38) / Math.max(0.1, impEnd - telEnd - 0.38));
          mawBloodPool.setProgress(
            lerp(0, 0.92, smooth01(shredT / 0.55)),
            lerp(0.22, 1.0, smooth01(shredT / 0.85)),
            0,
            0
          );
          mawWallBlood.setOpacity(lerp(0, 0.85, smooth01(shredT / 0.65)));
          mawBloodPoints.visible = true;
          mawBloodMat.opacity = 0.92 * (1 - Math.max(0, shredT - 0.65) / 0.35);
          const sprayOriginY = MAW_HEAD_TOP_Y - mawDropDepth * MAW_HEAD_DROP_TRAVEL;
          for (let i = 0; i < MAW_BLOOD_COUNT; i++) {
            const b = mawBloodSeeds[i];
            const dropT = clamp01((shredT - b.delay) * b.speed);
            const ang = b.ang + shredT * b.spin;
            const r = lerp(0.35, b.rad, dropT);
            const px = Math.cos(ang) * r;
            const pz = Math.sin(ang) * r;
            const floorY = chamberFloorY(px, pz, 0.025);
            const py = Math.max(floorY, lerp(sprayOriginY, floorY, dropT * dropT));
            mawBloodPos[i * 3] = px;
            mawBloodPos[i * 3 + 1] = py;
            mawBloodPos[i * 3 + 2] = pz;
          }
          mawBloodAttr.needsUpdate = true;
        } else {
          mawBloodPool.reset();
          mawWallBlood.reset();
          mawBloodPoints.visible = false;
          mawBloodMat.opacity = 0;
        }
        trapLight.color.set(Math.sin(elapsed * 28) > 0 ? '#ff6420' : '#ff2214');
        trapLight.position.set(0, MAW_HEAD_TOP_Y - mawDropDepth * MAW_HEAD_DROP_TRAVEL - 0.4, 0);
        trapLight.intensity = 4.6 + 3.4 * Math.sin(elapsed * 22);
      } else {
        const aft = elapsed - impEnd;
        const retractT = smooth01(aft / 1.8);
        const sealT = smooth01(Math.max(0, aft - 0.3) / 1.5);
        mawDropDepth = lerp(1.0, 0.0, retractT);
        mawAperture = lerp(1.0, 0.06, sealT);
        augerOuter.rotation.y = impEnd * 9.5 + (1 - retractT) * 2.5;
        augerInner.rotation.y = -impEnd * 12.0 - (1 - retractT) * 3.0;
        mawSparkMat.opacity = 0.92 * (1 - retractT);
        mawBloodPool.setProgress(0.92, 1.0, 0, 0);
        mawWallBlood.setOpacity(0.85);
        mawBloodPoints.visible = false;
        mawBloodMat.opacity = 0;
        trapLight.color.set('#8f2412');
        trapLight.position.set(0, -HALF + 2.2, 0);
        trapLight.intensity = Math.max(0.25, 2.4 * Math.exp(-aft * 0.8));
      }

      const headY = MAW_HEAD_TOP_Y - mawDropDepth * MAW_HEAD_DROP_TRAVEL;
      mawHead.position.set(0, headY, 0);
      const dropDist = Math.max(0.2, HALF - headY);
      mawPiston.position.set(0, HALF - dropDist * 0.5, 0);
      mawPiston.scale.y = dropDist;

      for (const plate of irisPlates) {
        plate.position.x = lerp(1.25, 3.05, mawAperture);
        plate.position.y = lerp(-0.045, 0.18, mawAperture);
        plate.rotation.z = 0.32 * mawAperture;
      }
      for (let i = 0; i < MAW_SPARK_COUNT; i++) {
        const p = mawSparkSeeds[i];
        const phase = ((elapsed * p.speed + p.phase) % 1.0);
        const rad = p.rad + phase * 1.45 * mawAperture;
        const ang = p.ang + elapsed * ((i & 1) ? 4.5 : -4.5);
        mawSparkPos[i * 3] = Math.cos(ang) * rad;
        mawSparkPos[i * 3 + 1] = headY - 0.35 + Math.sin(phase * Math.PI) * 1.6 * mawAperture;
        mawSparkPos[i * 3 + 2] = Math.sin(ang) * rad;
      }
      mawSparkAttr.needsUpdate = true;
      return true;
    }

    return false;
  }

  return {
    reset,
    setTargetPose,
    trigger,
    update,
    pendulumRopeCount: ROPE_COUNT,
    isPendulumVisible: () => pendulumGroup.visible,
    getPendulumSwingAngle: () => pendulumSwingAngle,
    getPendulumRopeExtension: () => pendulumRopeExt,
    getPendulumDrop: () => pendulumDrop,
    getPendulumBloodOpacity: () => pendulumBloodPool.mat.opacity,
    vortexShardCount: SHARD_COUNT,
    isVortexVisible: () => vortexGroup.visible,
    getVortexIntensity: () => vortexIntensity,
    getVortexBloodOpacity: () => vortexBloodPool.mat.opacity,
    loomWireCount: LOOM_WIRE_COUNT,
    isLoomVisible: () => loomGroup.visible,
    getLoomTension: () => loomTension,
    getLoomSwingAngle: () => loomSwingAngle,
    getLoomFoldProgress: () => loomFoldProgress,
    getLoomCarriageZ: () => loomCarriageZ,
    getLoomBloodOpacity: () => loomBloodPool.mat.opacity,
    isSteamVisible: () => steamGroup.visible,
    getSteamPressure: () => steamPressure,
    getSteamBellDrop: () => steamBellDrop,
    kilnCoilCount: KILN_COIL_COUNT,
    isKilnVisible: () => kilnGroup.visible,
    getKilnHeat: () => kilnHeat,
    getKilnCoilDrop: () => kilnCoilDrop,
    mawPlateCount: MAW_PLATE_COUNT,
    isMawVisible: () => mawGroup.visible,
    getMawAperture: () => mawAperture,
    getMawDropDepth: () => mawDropDepth,
    getMawBloodOpacity: () => mawBloodPool.mat.opacity
  };
}
