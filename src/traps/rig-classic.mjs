import {
  FERRO_STAGE_Z, FLOOR_HATCH_TOP, HALF, TRAP_CUTSCENE_TIMING, chamberFloorY, clamp01, computeFerroHoverY,
  createBloodPool, createWallBloodSplatters, lerp, smooth01
} from './shared.mjs';

export function createClassicTraps(T, { root, trapLight, maps }) {
  const { puffMap, flameSpriteMap, smokeSpriteMap, dropletSpriteMap, bloodSplatterMap } = maps ?? {};
  const up = new T.Vector3(0, 1, 0);
  const orbCenterY = 0.35;

  // 1. FERROFLUID SEA-URCHIN ANOMALY (dormant hovering orb -> acoustic burst of 72 radial spikes)
  const wireGroup = new T.Group();
  wireGroup.visible = false;

  const ferroMat = new T.MeshStandardMaterial({
    color: '#080a0e',
    emissive: new T.Color('#0c1e2e'),
    emissiveIntensity: 0.45,
    metalness: 0.96,
    roughness: 0.08
  });
  const orbGeo = new T.IcosahedronGeometry(0.95, 3);
  const orbPosAttr = orbGeo.attributes.position;
  const orbBasePos = new Float32Array(orbPosAttr.array);
  const ferroOrb = new T.Mesh(orbGeo, ferroMat);
  ferroOrb.position.set(0, orbCenterY, 0);
  ferroOrb.castShadow = true;
  wireGroup.add(ferroOrb);

  const ferroDropCount = 18;
  const ferroDropInst = new T.InstancedMesh(new T.SphereGeometry(0.11, 10, 8), ferroMat, ferroDropCount);
  ferroDropInst.frustumCulled = false;
  const ferroDropAngles = new Float32Array(ferroDropCount);
  const ferroDropTilt = new Float32Array(ferroDropCount);
  const ferroDropDist = new Float32Array(ferroDropCount);
  for (let i = 0; i < ferroDropCount; i++) {
    ferroDropAngles[i] = (i / ferroDropCount) * Math.PI * 2;
    ferroDropTilt[i] = ((i * 1.618) % 1) * Math.PI - Math.PI * 0.5;
    ferroDropDist[i] = 1.35 + (i % 4) * 0.18;
  }
  wireGroup.add(ferroDropInst);

  const ferroSpikeCount = 72;
  const ferroSpikeMat = new T.MeshStandardMaterial({
    color: '#0a0d12',
    emissive: new T.Color('#14344c'),
    emissiveIntensity: 0.35,
    metalness: 0.98,
    roughness: 0.08
  });
  const ferroSpikeGeo = new T.ConeGeometry(0.065, 1.0, 6);
  ferroSpikeGeo.translate(0, 0.5, 0);
  const ferroSpikeInst = new T.InstancedMesh(ferroSpikeGeo, ferroSpikeMat, ferroSpikeCount);
  ferroSpikeInst.frustumCulled = false;
  ferroSpikeInst.castShadow = true;
  ferroSpikeInst.visible = false;
  wireGroup.add(ferroSpikeInst);

  const ferroSpikeMeta = [];
  const ferroMat4 = new T.Matrix4();
  const ferroPos = new T.Vector3();
  const ferroQuat = new T.Quaternion();
  const ferroScale = new T.Vector3();
  const ferroDir = new T.Vector3();
  let frSeed = 31415;
  const frRand = () => {
    frSeed = (frSeed * 16807) % 2147483647;
    return (frSeed - 1) / 2147483646;
  };
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < ferroSpikeCount; i++) {
    const y = 1 - (i / (ferroSpikeCount - 1)) * 2;
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    ferroDir.set(Math.cos(theta) * rad, y, Math.sin(theta) * rad).normalize();
    ferroQuat.setFromUnitVectors(up, ferroDir);
    ferroSpikeMeta.push({
      qx: ferroQuat.x,
      qy: ferroQuat.y,
      qz: ferroQuat.z,
      qw: ferroQuat.w,
      len: 6.8 + frRand() * 3.8,
      radScale: 0.72 + frRand() * 0.75,
      stagger: frRand(),
      ext: 0
    });
  }

  const shockRingMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(0.8, 2.2, 2.6),
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide
  });
  const shockRing = new T.Mesh(new T.RingGeometry(0.85, 1.15, 36), shockRingMat);
  shockRing.position.set(0, orbCenterY, 0);
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.visible = false;
  wireGroup.add(shockRing);

  const wireGlintCount = 48;
  const wireGlintPos = new Float32Array(wireGlintCount * 3);
  const wireGlintDir = new Float32Array(wireGlintCount * 3);
  const wireGlintPhase = new Float32Array(wireGlintCount);
  let wgSeed = 3137;
  const wgRand = () => {
    wgSeed = (wgSeed * 16807) % 2147483647;
    return (wgSeed - 1) / 2147483646;
  };
  for (let i = 0; i < wireGlintCount; i++) {
    const theta = wgRand() * Math.PI * 2;
    const phi = Math.acos(2 * wgRand() - 1);
    const dx = Math.sin(phi) * Math.cos(theta);
    const dy = Math.cos(phi);
    const dz = Math.sin(phi) * Math.sin(theta);
    wireGlintDir[i * 3] = dx;
    wireGlintDir[i * 3 + 1] = dy;
    wireGlintDir[i * 3 + 2] = dz;
    wireGlintPhase[i] = wgRand();
    const reach = 1.1 + wgRand() * 4.4;
    wireGlintPos[i * 3] = dx * reach;
    wireGlintPos[i * 3 + 1] = orbCenterY + dy * reach * 0.72;
    wireGlintPos[i * 3 + 2] = dz * reach;
  }
  const wireGlintGeo = new T.BufferGeometry();
  const wireGlintAttr = new T.BufferAttribute(wireGlintPos, 3);
  wireGlintGeo.setAttribute('position', wireGlintAttr);
  const wireGlintPoints = new T.Points(wireGlintGeo, new T.PointsMaterial({
    color: '#e8f9ff',
    size: 0.34,
    map: puffMap,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  }));
  wireGlintPoints.visible = false;
  wireGlintPoints.frustumCulled = false;
  wireGroup.add(wireGlintPoints);

  const ferroBloodPool = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 3.5,
    hatchRadius: 2.34,
    color: '#620508'
  });
  wireGroup.add(ferroBloodPool.group);

  const ferroWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 20,
    seed: 0x1101,
    walls: ['+x', '-x', '+z', '-z']
  });
  wireGroup.add(ferroWallBlood.group);

  const ferroBloodCount = 160;
  const ferroBloodPos = new Float32Array(ferroBloodCount * 3);
  const ferroBloodGeo = new T.BufferGeometry();
  const ferroBloodAttr = new T.BufferAttribute(ferroBloodPos, 3);
  ferroBloodGeo.setAttribute('position', ferroBloodAttr);
  const ferroBloodMat = new T.PointsMaterial({
    color: '#b40b12',
    map: dropletSpriteMap || puffMap || null,
    size: 0.40,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const ferroBloodPoints = new T.Points(ferroBloodGeo, ferroBloodMat);
  ferroBloodPoints.visible = false;
  ferroBloodPoints.frustumCulled = false;
  wireGroup.add(ferroBloodPoints);

  const ferroBloodSeeds = [];
  for (let i = 0; i < ferroBloodCount; i++) {
    const ang = wgRand() * Math.PI * 2;
    const rad = 0.25 + wgRand() * 2.45;
    ferroBloodSeeds.push({
      startX: (wgRand() - 0.5) * 0.75,
      startY: -HALF + 1.1 + wgRand() * 4.2,
      startZ: FERRO_STAGE_Z + (wgRand() - 0.5) * 0.75,
      endX: Math.cos(ang) * rad,
      endZ: FERRO_STAGE_Z + Math.sin(ang) * rad,
      phase: wgRand(),
      speed: 0.95 + wgRand() * 1.15
    });
  }
  root.add(wireGroup);

  function updateFerroOrbAndDroplets(tNow, amp, hoverY, tight, dropScale = 1.0, offsetX = 0, offsetZ = 0) {
    ferroOrb.position.set(offsetX, hoverY, offsetZ);
    const arr = orbPosAttr.array;
    for (let i = 0; i < arr.length; i += 3) {
      const bx = orbBasePos[i];
      const by = orbBasePos[i + 1];
      const bz = orbBasePos[i + 2];
      const ripple = 1.0 + amp * Math.sin(bx * 6.5 + tNow * 7.2) * Math.cos(by * 5.8 - tNow * 6.1) * Math.sin(bz * 6.2 + tNow * 5.4);
      arr[i] = bx * ripple;
      arr[i + 1] = by * ripple;
      arr[i + 2] = bz * ripple;
    }
    orbPosAttr.needsUpdate = true;

    for (let i = 0; i < ferroDropCount; i++) {
      const ang = ferroDropAngles[i] + tNow * (0.9 + (i % 3) * 0.35);
      const dist = ferroDropDist[i] * tight;
      const tilt = ferroDropTilt[i];
      const cx = offsetX + Math.cos(ang) * Math.cos(tilt) * dist;
      const cy = hoverY + Math.sin(tilt + tNow * 0.6) * dist * 0.55;
      const cz = offsetZ + Math.sin(ang) * Math.cos(tilt) * dist;
      ferroPos.set(cx, cy, cz);
      ferroQuat.set(0, 0, 0, 1);
      ferroScale.setScalar(dropScale * (0.75 + 0.35 * Math.sin(tNow * 4 + i)));
      ferroMat4.compose(ferroPos, ferroQuat, ferroScale);
      ferroDropInst.setMatrixAt(i, ferroMat4);
    }
    ferroDropInst.instanceMatrix.needsUpdate = true;
  }

  function writeFerroSpikes(hoverY, offsetX = 0, offsetZ = 0) {
    ferroPos.set(offsetX, hoverY, offsetZ);
    for (let i = 0; i < ferroSpikeCount; i++) {
      const m = ferroSpikeMeta[i];
      ferroQuat.set(m.qx, m.qy, m.qz, m.qw);
      ferroScale.set(m.radScale, Math.max(0.005, m.ext * m.len), m.radScale);
      ferroMat4.compose(ferroPos, ferroQuat, ferroScale);
      ferroSpikeInst.setMatrixAt(i, ferroMat4);
    }
    ferroSpikeInst.instanceMatrix.needsUpdate = true;
  }

  // 2. FLAMETHROWER JETS & 3. ACID SPRAY (shared 8 corner nozzle housings)
  const cornerVectors = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cornerVectors.push(new T.Vector3(sx, sy, sz));
      }
    }
  }
  const negYAxis = new T.Vector3(0, -1, 0);
  const aimScratchDir = new T.Vector3();
  const aimScratchQuat = new T.Quaternion();
  const cornerBasePos = cornerVectors.map(dir => dir.clone().multiplyScalar(HALF - 0.48));
  const cornerAimDirs = cornerVectors.map(dir => dir.clone().negate().normalize());

  const flameGroup = new T.Group();
  flameGroup.visible = false;
  const nozzleMat = new T.MeshStandardMaterial({ color: '#2b2421', metalness: 0.78, roughness: 0.44 });
  const flameBrassMat = new T.MeshStandardMaterial({ color: '#8f6b2e', metalness: 0.84, roughness: 0.32 });
  const flameIgniterMat = new T.MeshStandardMaterial({
    color: '#2c1710',
    emissive: new T.Color('#ff5a14'),
    emissiveIntensity: 0.15,
    metalness: 0.65,
    roughness: 0.38
  });
  const pilotMat = new T.MeshBasicMaterial({ color: new T.Color().setRGB(2.4, 0.85, 0.22) });
  const flameCoreMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(2.6, 1.38, 0.34),
    transparent: true,
    opacity: 0.80,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide
  });
  const mountFlangeGeo = new T.CylinderGeometry(0.46, 0.56, 0.24, 8);
  const collarGeo = new T.CylinderGeometry(0.30, 0.35, 0.46, 10);
  const fuelLineGeo = new T.CylinderGeometry(0.06, 0.06, 0.52, 8);
  const barrelGeo = new T.CylinderGeometry(0.16, 0.20, 1.35, 12);
  const igniterRingGeo = new T.TorusGeometry(0.21, 0.045, 8, 16);
  const pilotGeo = new T.SphereGeometry(0.085, 8, 6);
  const flameCoreGeo = new T.ConeGeometry(0.26, 2.2, 12, 1, true);
  flameCoreGeo.translate(0, -1.1, 0);
  const flameHousings = [];
  const flameBarrels = [];
  const flameIgniters = [];
  const flameCones = [];
  const flamePilots = [];
  const cornerOrigins = [];
  const flameOrigins = [];
  const cornerInwards = [];
  let flameBarrelExt = 0;

  for (let i = 0; i < cornerVectors.length; i++) {
    const pos = cornerBasePos[i];
    const inward = cornerAimDirs[i];
    const q = new T.Quaternion().setFromUnitVectors(negYAxis, inward);

    const turret = new T.Group();
    turret.position.copy(pos);
    turret.quaternion.copy(q);

    const flange = new T.Mesh(mountFlangeGeo, nozzleMat);
    flange.position.set(0, 0.06, 0);
    const manifold = new T.Mesh(collarGeo, nozzleMat);
    manifold.position.set(0, -0.22, 0);
    const lineL = new T.Mesh(fuelLineGeo, flameBrassMat);
    lineL.position.set(-0.28, -0.18, 0);
    const lineR = new T.Mesh(fuelLineGeo, flameBrassMat);
    lineR.position.set(0.28, -0.18, 0);
    const barrel = new T.Mesh(barrelGeo, nozzleMat);
    barrel.position.set(0, -0.35, 0);
    const igniter = new T.Mesh(igniterRingGeo, flameIgniterMat);
    igniter.rotation.x = Math.PI / 2;
    igniter.position.set(0, -0.58, 0);

    turret.add(flange, manifold, lineL, lineR, barrel, igniter);
    flameGroup.add(turret);
    flameHousings.push(turret);
    flameBarrels.push(barrel);
    flameIgniters.push(igniter);

    const pilot = new T.Mesh(pilotGeo, pilotMat);
    pilot.position.copy(pos).addScaledVector(inward, 0.42);
    flameGroup.add(pilot);
    flamePilots.push(pilot);

    const coreOrigin = pos.clone().addScaledVector(inward, 0.28);
    cornerOrigins.push(coreOrigin);
    const tipOrigin = pos.clone().addScaledVector(inward, 0.42);
    flameOrigins.push(tipOrigin);
    cornerInwards.push(inward);

    const core = new T.Mesh(flameCoreGeo, flameCoreMat);
    core.position.copy(tipOrigin);
    core.quaternion.copy(q);
    core.visible = false;
    flameGroup.add(core);
    flameCones.push({ core });
  }

  const flameJetCount = 320;
  const flameJetPos = new Float32Array(flameJetCount * 3);
  const flameJetPhase = new Float32Array(flameJetCount);
  const flameJetSpeed = new Float32Array(flameJetCount);
  const flameJetSpread = new Float32Array(flameJetCount * 2);
  let fs = 5151;
  const fRand = () => {
    fs = (fs * 16807) % 2147483647;
    return (fs - 1) / 2147483646;
  };
  for (let i = 0; i < flameJetCount; i++) {
    flameJetPhase[i] = fRand();
    flameJetSpeed[i] = 0.78 + fRand() * 0.68;
    flameJetSpread[i * 2] = (fRand() - 0.5) * 1.95;
    flameJetSpread[i * 2 + 1] = (fRand() - 0.5) * 1.95;
  }
  const flameJetGeo = new T.BufferGeometry();
  const flameJetAttr = new T.BufferAttribute(flameJetPos, 3);
  flameJetGeo.setAttribute('position', flameJetAttr);
  const flameJetPoints = new T.Points(flameJetGeo, new T.PointsMaterial({
    color: new T.Color().setRGB(2.5, 0.96, 0.22),
    size: 1.48,
    map: flameSpriteMap,
    transparent: true,
    opacity: 0.90,
    depthWrite: false,
    blending: T.AdditiveBlending
  }));
  flameJetPoints.visible = false;
  flameJetPoints.frustumCulled = false;
  flameGroup.add(flameJetPoints);

  // Pressurized sticky napalm gel clumps (256 lumpy fiery blobs that cling dead on impact)
  const napalmSprayCount = 256;
  const napalmSprayGeo = new T.IcosahedronGeometry(0.11, 0);
  const napalmSprayMat = new T.MeshStandardMaterial({
    color: '#2c0b04',
    emissive: new T.Color('#ff6414'),
    emissiveIntensity: 1.9,
    roughness: 0.32,
    metalness: 0.08
  });
  const napalmSprayInst = new T.InstancedMesh(napalmSprayGeo, napalmSprayMat, napalmSprayCount);
  napalmSprayInst.frustumCulled = false;
  napalmSprayInst.visible = false;
  const napalmSprayPhase = new Float32Array(napalmSprayCount);
  const napalmSpraySpeed = new Float32Array(napalmSprayCount);
  const napalmSpraySpreadX = new Float32Array(napalmSprayCount);
  const napalmSpraySpreadY = new Float32Array(napalmSprayCount);
  const napalmSpraySpreadZ = new Float32Array(napalmSprayCount);
  const napalmSpraySize = new Float32Array(napalmSprayCount);
  const napalmVelVec = new T.Vector3();
  for (let i = 0; i < napalmSprayCount; i++) {
    napalmSprayPhase[i] = fRand();
    napalmSpraySpeed[i] = 0.85 + fRand() * 0.42;
    napalmSpraySpreadX[i] = (fRand() - 0.5) * 2.2;
    napalmSpraySpreadY[i] = (fRand() - 0.5) * 1.4;
    napalmSpraySpreadZ[i] = (fRand() - 0.5) * 2.2;
    napalmSpraySize[i] = 0.68 + fRand() * 0.72;
  }
  flameGroup.add(napalmSprayInst);

  const napalmGlobCount = 56;
  const napalmGlobGeo = new T.SphereGeometry(0.24, 8, 6);
  napalmGlobGeo.scale(1.25, 0.48, 1.15);
  const napalmGlobMat = new T.MeshStandardMaterial({
    color: '#2b0d06',
    emissive: new T.Color('#ff5e12'),
    emissiveIntensity: 1.55,
    roughness: 0.24,
    metalness: 0.12
  });
  const napalmGlobInst = new T.InstancedMesh(napalmGlobGeo, napalmGlobMat, napalmGlobCount);
  napalmGlobInst.frustumCulled = false;
  napalmGlobInst.visible = false;
  const napalmGlobMeta = [];
  const napalmMat4 = new T.Matrix4();
  const napalmPosVec = new T.Vector3();
  const napalmQuat = new T.Quaternion();
  const napalmScaleVec = new T.Vector3();
  const wallSigns = [-1, 1];
  for (let i = 0; i < napalmGlobCount; i++) {
    if (i < 36) {
      // Floor hatch & surrounding floor clinging napalm puddles/globs
      const onHatch = i < 20;
      const rad = onHatch ? (0.35 + fRand() * 1.95) : (2.42 + fRand() * 2.55);
      const ang = fRand() * Math.PI * 2;
      const gx = Math.cos(ang) * rad;
      const gz = Math.sin(ang) * rad;
      const gy = chamberFloorY(gx, gz, 0.03);
      napalmQuat.setFromAxisAngle(up, fRand() * Math.PI * 2);
      napalmGlobMeta.push({
        x: gx, y: gy, z: gz,
        qx: napalmQuat.x, qy: napalmQuat.y, qz: napalmQuat.z, qw: napalmQuat.w,
        sx: 0.65 + fRand() * 1.35, sy: 0.55 + fRand() * 0.55, sz: 0.65 + fRand() * 1.35,
        delay: fRand() * 0.85,
        phase: fRand() * Math.PI * 2
      });
    } else {
      // Clinging napalm splatters on lower wall panels
      const axis = i & 1;
      const sgn = wallSigns[(i >> 1) & 1];
      const u = (fRand() - 0.5) * 9.6;
      const wy = -HALF + 0.55 + fRand() * 4.4;
      const gx = axis === 0 ? sgn * (HALF - 0.06) : u;
      const gz = axis === 0 ? u : sgn * (HALF - 0.06);
      if (axis === 0) {
        aimScratchDir.set(sgn, 0, 0);
      } else {
        aimScratchDir.set(0, 0, sgn);
      }
      napalmQuat.setFromUnitVectors(up, aimScratchDir);
      napalmGlobMeta.push({
        x: gx, y: wy, z: gz,
        qx: napalmQuat.x, qy: napalmQuat.y, qz: napalmQuat.z, qw: napalmQuat.w,
        sx: 0.60 + fRand() * 1.05, sy: 0.42 + fRand() * 0.35, sz: 0.85 + fRand() * 1.45,
        delay: 0.25 + fRand() * 0.95,
        phase: fRand() * Math.PI * 2
      });
    }
  }
  flameGroup.add(napalmGlobInst);

  const napalmFloorFireCount = 110;
  const napalmFloorFirePos = new Float32Array(napalmFloorFireCount * 3);
  const napalmFloorFireAttr = new T.BufferAttribute(napalmFloorFirePos, 3);
  const napalmFloorFireGeo = new T.BufferGeometry();
  napalmFloorFireGeo.setAttribute('position', napalmFloorFireAttr);
  const napalmFloorFirePoints = new T.Points(napalmFloorFireGeo, new T.PointsMaterial({
    color: new T.Color().setRGB(2.4, 0.98, 0.24),
    size: 1.05,
    map: flameSpriteMap,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: T.AdditiveBlending
  }));
  napalmFloorFirePoints.visible = false;
  napalmFloorFirePoints.frustumCulled = false;
  flameGroup.add(napalmFloorFirePoints);

  const smokeCount = 130;
  const smokePos = new Float32Array(smokeCount * 3);
  const smokeBase = new Float32Array(smokeCount * 3);
  for (let i = 0; i < smokeCount; i++) {
    smokeBase[i * 3] = (fRand() - 0.5) * 10.5;
    smokeBase[i * 3 + 1] = -HALF + 1.1 + fRand() * 5.8;
    smokeBase[i * 3 + 2] = (fRand() - 0.5) * 10.5;
  }
  const smokeGeo = new T.BufferGeometry();
  const smokeAttr = new T.BufferAttribute(smokePos, 3);
  smokeGeo.setAttribute('position', smokeAttr);
  const smokePoints = new T.Points(smokeGeo, new T.PointsMaterial({
    color: '#110d0b',
    size: 2.65,
    map: smokeSpriteMap,
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  }));
  smokePoints.visible = false;
  smokePoints.frustumCulled = false;
  flameGroup.add(smokePoints);

  const scorchMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(1.8, 0.42, 0.06),
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const scorchFloor = new T.Mesh(new T.RingGeometry(2.36, 4.6, 32), scorchMat);
  scorchFloor.rotation.x = -Math.PI / 2;
  scorchFloor.position.set(0, -HALF + 0.04, 0);
  scorchFloor.visible = false;
  flameGroup.add(scorchFloor);

  const scorchGlowCoreMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(2.4, 0.65, 0.14),
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const scorchGlowCore = new T.Mesh(new T.CircleGeometry(2.32, 28), scorchGlowCoreMat);
  scorchGlowCore.rotation.x = -Math.PI / 2;
  scorchGlowCore.position.set(0, FLOOR_HATCH_TOP + 0.025, 0);
  scorchGlowCore.visible = false;
  flameGroup.add(scorchGlowCore);

  const scorchGlowRingMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(1.8, 0.34, 0.06),
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const scorchGlowRing = new T.Mesh(new T.RingGeometry(2.36, 4.6, 32), scorchGlowRingMat);
  scorchGlowRing.rotation.x = -Math.PI / 2;
  scorchGlowRing.position.set(0, -HALF + 0.045, 0);
  scorchGlowRing.visible = false;
  flameGroup.add(scorchGlowRing);

  const emberCount = 160;
  const emberPositions = new Float32Array(emberCount * 3);
  const emberBase = new Float32Array(emberCount * 3);
  let es = 4242;
  const eRand = () => {
    es = (es * 16807) % 2147483647;
    return (es - 1) / 2147483646;
  };
  for (let i = 0; i < emberCount; i++) {
    emberBase[i * 3] = (eRand() - 0.5) * 11.2;
    emberBase[i * 3 + 1] = -HALF + 0.5 + eRand() * 10.5;
    emberBase[i * 3 + 2] = (eRand() - 0.5) * 11.2;
    emberPositions[i * 3] = emberBase[i * 3];
    emberPositions[i * 3 + 1] = emberBase[i * 3 + 1];
    emberPositions[i * 3 + 2] = emberBase[i * 3 + 2];
  }
  const emberGeo = new T.BufferGeometry();
  const emberAttr = new T.BufferAttribute(emberPositions, 3);
  emberGeo.setAttribute('position', emberAttr);
  const emberPoints = new T.Points(emberGeo, new T.PointsMaterial({
    color: new T.Color().setRGB(2.6, 1.35, 0.36),
    size: 0.36,
    map: puffMap,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: T.AdditiveBlending
  }));
  emberPoints.frustumCulled = false;
  emberPoints.visible = false;
  flameGroup.add(emberPoints);
  root.add(flameGroup);

  function syncFlameBarrelPositions() {
    const barrelY = lerp(-0.35, -1.18, flameBarrelExt);
    const tipDist = 0.42 + flameBarrelExt * 0.84;
    for (let i = 0; i < cornerBasePos.length; i++) {
      flameBarrels[i].position.y = barrelY;
      flameIgniters[i].position.y = barrelY - 0.58;
      flamePilots[i].position.copy(cornerBasePos[i]).addScaledVector(cornerAimDirs[i], tipDist);
      flameOrigins[i].copy(cornerBasePos[i]).addScaledVector(cornerAimDirs[i], tipDist + 0.04);
      flameCones[i].core.position.copy(flameOrigins[i]);
    }
  }

  // 3. ACID SPRAY — articulated corner chemical injector turrets + ballistic liquid-fluid simulation
  const acidGroup = new T.Group();
  acidGroup.visible = false;
  const brassMat = new T.MeshStandardMaterial({ color: '#586245', metalness: 0.72, roughness: 0.42 });
  const steelMat = new T.MeshStandardMaterial({ color: '#6b7570', metalness: 0.86, roughness: 0.28 });
  const glassTankMat = new T.MeshStandardMaterial({
    color: '#9eff78',
    emissive: new T.Color('#1d6e10'),
    emissiveIntensity: 0.25,
    metalness: 0.08,
    roughness: 0.08,
    transparent: true,
    opacity: 0.42
  });
  const acidCoreMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(0.55, 2.1, 0.24)
  });
  const acidTipMat = new T.MeshBasicMaterial({ color: new T.Color().setRGB(0.65, 2.0, 0.35) });
  const acidFlangeGeo = new T.CylinderGeometry(0.42, 0.52, 0.22, 8);
  const acidTankGeo = new T.CylinderGeometry(0.28, 0.28, 0.44, 12);
  const acidCoreGeo = new T.CylinderGeometry(0.19, 0.19, 0.36, 10);
  const acidBarrelGeo = new T.CylinderGeometry(0.11, 0.16, 1.25, 10);
  const acidHousings = [];
  const acidBarrels = [];
  const acidOrigins = [];
  const acidTips = [];
  let acidBarrelExt = 0;

  for (let i = 0; i < cornerVectors.length; i++) {
    const pos = cornerBasePos[i];
    const inward = cornerAimDirs[i];
    const q = new T.Quaternion().setFromUnitVectors(negYAxis, inward);

    const turret = new T.Group();
    turret.position.copy(pos);
    turret.quaternion.copy(q);

    const flange = new T.Mesh(acidFlangeGeo, brassMat);
    flange.position.set(0, 0.05, 0);
    const tank = new T.Mesh(acidTankGeo, glassTankMat);
    tank.position.set(0, -0.22, 0);
    const core = new T.Mesh(acidCoreGeo, acidCoreMat);
    core.position.set(0, -0.22, 0);
    const barrel = new T.Mesh(acidBarrelGeo, steelMat);
    barrel.position.set(0, -0.32, 0);

    turret.add(flange, tank, core, barrel);
    acidGroup.add(turret);
    acidHousings.push(turret);
    acidBarrels.push(barrel);

    const tip = new T.Mesh(pilotGeo, acidTipMat);
    tip.position.copy(pos).addScaledVector(inward, 0.96);
    acidGroup.add(tip);
    acidTips.push(tip);

    const origin = pos.clone().addScaledVector(inward, 1.0);
    acidOrigins.push(origin);
  }

  function syncAcidBarrelPositions() {
    const barrelY = lerp(-0.32, -1.10, acidBarrelExt);
    const tipDist = 0.96 + acidBarrelExt * 0.78;
    for (let i = 0; i < cornerBasePos.length; i++) {
      acidBarrels[i].position.y = barrelY;
      acidTips[i].position.copy(cornerBasePos[i]).addScaledVector(cornerAimDirs[i], tipDist);
      acidOrigins[i].copy(cornerBasePos[i]).addScaledVector(cornerAimDirs[i], tipDist + 0.04);
    }
  }

  // Ballistic velocity-stretched liquid stream slugs (8 nozzles x 48 slugs = 384)
  const acidFluidCount = 384;
  const acidFluidGeo = new T.SphereGeometry(0.11, 8, 6);
  const acidFluidMat = new T.MeshStandardMaterial({
    color: '#349818',
    emissive: new T.Color('#42ff24'),
    emissiveIntensity: 0.55,
    roughness: 0.06,
    metalness: 0.16,
    transparent: true,
    opacity: 0.88
  });
  const acidFluidInst = new T.InstancedMesh(acidFluidGeo, acidFluidMat, acidFluidCount);
  acidFluidInst.frustumCulled = false;
  acidFluidInst.visible = false;
  const acidSlugPhase = new Float32Array(acidFluidCount);
  const acidSlugSpeed = new Float32Array(acidFluidCount);
  const acidSlugSpreadX = new Float32Array(acidFluidCount);
  const acidSlugSpreadY = new Float32Array(acidFluidCount);
  const acidSlugSpreadZ = new Float32Array(acidFluidCount);
  const acidSlugSize = new Float32Array(acidFluidCount);
  const acidSlugSplashAng = new Float32Array(acidFluidCount);
  const acidMat4 = new T.Matrix4();
  const acidPosVec = new T.Vector3();
  const acidVelVec = new T.Vector3();
  const acidQuat = new T.Quaternion();
  const acidScaleVec = new T.Vector3();
  let vs = 7711;
  const vRand = () => {
    vs = (vs * 16807) % 2147483647;
    return (vs - 1) / 2147483646;
  };
  for (let i = 0; i < acidFluidCount; i++) {
    const streamPos = Math.floor(i / 8) / 48;
    acidSlugPhase[i] = (streamPos + vRand() * 0.04) % 1.0;
    acidSlugSpeed[i] = 0.88 + vRand() * 0.28;
    acidSlugSpreadX[i] = (vRand() - 0.5) * 2.1;
    acidSlugSpreadY[i] = (vRand() - 0.5) * 1.1;
    acidSlugSpreadZ[i] = (vRand() - 0.5) * 2.1;
    acidSlugSize[i] = 0.72 + vRand() * 0.58;
    acidSlugSplashAng[i] = vRand() * Math.PI * 2;
  }
  acidGroup.add(acidFluidInst);

  // Fine caustic spray & single-bounce secondary splash droplets
  const acidDropCount = 360;
  const acidDropPos = new Float32Array(acidDropCount * 3);
  const acidDropPhase = new Float32Array(acidDropCount);
  const acidDropSpeed = new Float32Array(acidDropCount);
  const acidDropJitter = new Float32Array(acidDropCount * 3);
  for (let i = 0; i < acidDropCount; i++) {
    acidDropPhase[i] = vRand();
    acidDropSpeed[i] = 0.92 + vRand() * 0.78;
    acidDropJitter[i * 3] = (vRand() - 0.5) * 3.0;
    acidDropJitter[i * 3 + 1] = (vRand() - 0.5) * 1.8;
    acidDropJitter[i * 3 + 2] = (vRand() - 0.5) * 3.0;
  }
  const acidDropGeo = new T.BufferGeometry();
  const acidDropAttr = new T.BufferAttribute(acidDropPos, 3);
  acidDropGeo.setAttribute('position', acidDropAttr);
  const acidDropPoints = new T.Points(acidDropGeo, new T.PointsMaterial({
    color: new T.Color().setRGB(0.85, 2.3, 0.38),
    size: 0.40,
    map: dropletSpriteMap,
    transparent: true,
    opacity: 0.90,
    depthWrite: false,
    blending: T.AdditiveBlending
  }));
  acidDropPoints.visible = false;
  acidDropPoints.frustumCulled = false;
  acidGroup.add(acidDropPoints);

  const puddleMat = new T.MeshStandardMaterial({
    color: '#488824',
    emissive: new T.Color('#42c822'),
    emissiveIntensity: 0.55,
    metalness: 0.16,
    roughness: 0.08,
    transparent: true,
    opacity: 0.86
  });
  const puddleGeo = new T.CircleGeometry(1.0, 20);
  puddleGeo.rotateX(-Math.PI / 2);
  const acidPuddleSpecs = [
    [0, 0, 2.25],
    [-2.8, 2.1, 1.45],
    [2.6, -2.3, 1.60],
    [-2.4, -2.9, 1.30],
    [3.1, 2.5, 1.40]
  ];
  const acidPuddleMeshes = [];
  for (const [px, pz, maxR] of acidPuddleSpecs) {
    const pMesh = new T.Mesh(puddleGeo, puddleMat);
    pMesh.position.set(px, chamberFloorY(px, pz, 0.028), pz);
    pMesh.userData.maxR = maxR;
    pMesh.visible = false;
    acidGroup.add(pMesh);
    acidPuddleMeshes.push(pMesh);
  }

  // 3D boiling acid blisters swelling & popping across the floor-hatch and outer pools
  const acidBlisterCount = 32;
  const acidBlisterGeo = new T.SphereGeometry(0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const acidBlisterMat = new T.MeshStandardMaterial({
    color: '#88ff42',
    emissive: new T.Color('#4eff24'),
    emissiveIntensity: 0.72,
    roughness: 0.05,
    metalness: 0.12,
    transparent: true,
    opacity: 0.78
  });
  const acidBlisterInst = new T.InstancedMesh(acidBlisterGeo, acidBlisterMat, acidBlisterCount);
  acidBlisterInst.frustumCulled = false;
  acidBlisterInst.visible = false;
  const acidBlisterMeta = [];
  let abSeed = 6173;
  const abRand = () => {
    abSeed = (abSeed * 16807) % 2147483647;
    return (abSeed - 1) / 2147483646;
  };
  for (let i = 0; i < acidBlisterCount; i++) {
    const [px, pz, maxR] = acidPuddleSpecs[i % acidPuddleSpecs.length];
    const ang = abRand() * Math.PI * 2;
    const rad = Math.sqrt(abRand()) * (maxR * 0.80);
    const bx = px + Math.cos(ang) * rad;
    const bz = pz + Math.sin(ang) * rad;
    acidBlisterMeta.push({
      x: bx,
      y: chamberFloorY(bx, bz, 0.028),
      z: bz,
      phase: abRand(),
      speed: 0.55 + abRand() * 0.85,
      scale: 0.65 + abRand() * 1.15
    });
  }
  acidGroup.add(acidBlisterInst);

  const acidBubbleCount = 72;
  const acidBubblePos = new Float32Array(acidBubbleCount * 3);
  const acidBubbleBase = new Float32Array(acidBubbleCount * 3);
  const acidBubblePhase = new Float32Array(acidBubbleCount);
  for (let i = 0; i < acidBubbleCount; i++) {
    const [px, pz, maxR] = acidPuddleSpecs[i % acidPuddleSpecs.length];
    const ang = abRand() * Math.PI * 2;
    const rad = Math.sqrt(abRand()) * (maxR * 0.85);
    const bx = px + Math.cos(ang) * rad;
    const bz = pz + Math.sin(ang) * rad;
    const by = chamberFloorY(bx, bz, 0.05);
    acidBubbleBase[i * 3] = bx;
    acidBubbleBase[i * 3 + 1] = by;
    acidBubbleBase[i * 3 + 2] = bz;
    acidBubblePhase[i] = abRand();
    acidBubblePos[i * 3] = bx;
    acidBubblePos[i * 3 + 1] = by;
    acidBubblePos[i * 3 + 2] = bz;
  }
  const acidBubbleGeo = new T.BufferGeometry();
  const acidBubbleAttr = new T.BufferAttribute(acidBubblePos, 3);
  acidBubbleGeo.setAttribute('position', acidBubbleAttr);
  const acidBubblePoints = new T.Points(acidBubbleGeo, new T.PointsMaterial({
    color: '#d4ff66',
    size: 0.22,
    map: puffMap,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  }));
  acidBubblePoints.visible = false;
  acidBubblePoints.frustumCulled = false;
  acidGroup.add(acidBubblePoints);

  const vaporCount = 140;
  const vaporPositions = new Float32Array(vaporCount * 3);
  const vaporBase = new Float32Array(vaporCount * 3);
  for (let i = 0; i < vaporCount; i++) {
    vaporBase[i * 3] = (vRand() - 0.5) * 11.4;
    vaporBase[i * 3 + 1] = -HALF + 0.3 + vRand() * 3.8;
    vaporBase[i * 3 + 2] = (vRand() - 0.5) * 11.4;
    vaporPositions[i * 3] = vaporBase[i * 3];
    vaporPositions[i * 3 + 1] = vaporBase[i * 3 + 1];
    vaporPositions[i * 3 + 2] = vaporBase[i * 3 + 2];
  }
  const vaporGeo = new T.BufferGeometry();
  const vaporAttr = new T.BufferAttribute(vaporPositions, 3);
  vaporGeo.setAttribute('position', vaporAttr);
  const acidVapor = new T.Points(vaporGeo, new T.PointsMaterial({
    color: new T.Color().setRGB(0.65, 1.85, 0.38),
    size: 1.55,
    map: puffMap,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: T.AdditiveBlending
  }));
  acidVapor.visible = false;
  acidGroup.add(acidVapor);
  root.add(acidGroup);

  // 4. RETRACTABLE SPIKE ARRAY (192 omni-directional spikes)
  const spikeGroup = new T.Group();
  spikeGroup.visible = false;
  const portMat = new T.MeshStandardMaterial({ color: '#1b232a', metalness: 0.78, roughness: 0.40 });
  const portRingMat = new T.MeshBasicMaterial({ color: '#2b1818' });
  const spikeMat = new T.MeshStandardMaterial({ color: '#c4d2de', metalness: 0.92, roughness: 0.20 });
  const portGeo = new T.CylinderGeometry(0.18, 0.20, 0.14, 8);
  const portRingGeo = new T.TorusGeometry(0.20, 0.028, 6, 12);
  const spikeGeo = new T.ConeGeometry(0.11, 1.0, 8);
  spikeGeo.translate(0, 0.5, 0);

  const spikeMeta = [];
  const gridCoords = [-5.55, -3.45, -1.35, 1.35, 3.45, 5.55];
  const spikeFaces = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1]
  ];
  let ss = 9137;
  const sRand = () => {
    ss = (ss * 16807) % 2147483647;
    return (ss - 1) / 2147483646;
  };
  const basePosVec = new T.Vector3();
  const faceNormal = new T.Vector3();
  const faceInward = new T.Vector3();
  const faceTangentA = new T.Vector3();
  const faceTangentB = new T.Vector3();
  const tmpQuat = new T.Quaternion();
  const tmpRingQuat = new T.Quaternion();
  const ringFwd = new T.Vector3(0, 0, 1);
  const spikeMat4 = new T.Matrix4();
  const spikePosVec = new T.Vector3();
  const spikeQuat = new T.Quaternion();
  const spikeScaleVec = new T.Vector3();

  for (const [nx, ny, nz] of spikeFaces) {
    faceNormal.set(nx, ny, nz);
    faceInward.copy(faceNormal).negate();
    tmpQuat.setFromUnitVectors(up, faceInward);
    tmpRingQuat.setFromUnitVectors(ringFwd, faceInward);
    faceTangentA.set(ny, nz, nx);
    faceTangentB.set(nz, nx, ny);
    const volleyGroup = Math.abs(nx) > 0.5 ? 0 : Math.abs(nz) > 0.5 ? 1 : 2;

    for (const uBase of gridCoords) {
      for (const vBase of gridCoords) {
        if (Math.abs(uBase) < 2.0 && Math.abs(vBase) < 2.0) continue;
        const u = uBase + (sRand() - 0.5) * 0.52;
        const v = vBase + (sRand() - 0.5) * 0.52;
        const tier = sRand();
        const targetLen = tier < 0.25
          ? 6.4 + sRand() * 2.0
          : tier < 0.70
            ? 4.2 + sRand() * 2.0
            : 2.2 + sRand() * 1.8;
        const radScale = tier < 0.25
          ? 1.35 + sRand() * 0.40
          : tier < 0.70
            ? 0.85 + sRand() * 0.40
            : 0.55 + sRand() * 0.30;

        basePosVec.copy(faceNormal).multiplyScalar(HALF - 0.04)
          .addScaledVector(faceTangentA, u)
          .addScaledVector(faceTangentB, v);

        spikeMeta.push({
          posX: basePosVec.x,
          posY: basePosVec.y,
          posZ: basePosVec.z,
          inX: faceInward.x,
          inY: faceInward.y,
          inZ: faceInward.z,
          qx: tmpQuat.x,
          qy: tmpQuat.y,
          qz: tmpQuat.z,
          qw: tmpQuat.w,
          rqx: tmpRingQuat.x,
          rqy: tmpRingQuat.y,
          rqz: tmpRingQuat.z,
          rqw: tmpRingQuat.w,
          targetLen,
          radScale,
          volleyGroup,
          stagger: sRand(),
          ext: 0
        });
      }
    }
  }

  const spikeCount = spikeMeta.length;
  const portInst = new T.InstancedMesh(portGeo, portMat, spikeCount);
  const ringInst = new T.InstancedMesh(portRingGeo, portRingMat, spikeCount);
  const spikeInst = new T.InstancedMesh(spikeGeo, spikeMat, spikeCount);
  spikeInst.castShadow = true;

  for (let i = 0; i < spikeCount; i++) {
    const m = spikeMeta[i];
    spikePosVec.set(m.posX, m.posY, m.posZ);
    spikeQuat.set(m.qx, m.qy, m.qz, m.qw);
    spikeScaleVec.set(m.radScale, 1, m.radScale);
    spikeMat4.compose(spikePosVec, spikeQuat, spikeScaleVec);
    portInst.setMatrixAt(i, spikeMat4);

    spikePosVec.set(m.posX + m.inX * 0.05, m.posY + m.inY * 0.05, m.posZ + m.inZ * 0.05);
    spikeQuat.set(m.rqx, m.rqy, m.rqz, m.rqw);
    spikeScaleVec.set(m.radScale, m.radScale, 1);
    spikeMat4.compose(spikePosVec, spikeQuat, spikeScaleVec);
    ringInst.setMatrixAt(i, spikeMat4);

    spikePosVec.set(m.posX, m.posY, m.posZ);
    spikeQuat.set(m.qx, m.qy, m.qz, m.qw);
    spikeScaleVec.set(m.radScale, 0.005, m.radScale);
    spikeMat4.compose(spikePosVec, spikeQuat, spikeScaleVec);
    spikeInst.setMatrixAt(i, spikeMat4);
  }
  portInst.instanceMatrix.needsUpdate = true;
  ringInst.instanceMatrix.needsUpdate = true;
  spikeInst.instanceMatrix.needsUpdate = true;
  spikeInst.visible = false;
  spikeGroup.add(portInst, ringInst, spikeInst);
  root.add(spikeGroup);

  function writeSpikeExtensions() {
    for (let i = 0; i < spikeCount; i++) {
      const m = spikeMeta[i];
      spikePosVec.set(m.posX, m.posY, m.posZ);
      spikeQuat.set(m.qx, m.qy, m.qz, m.qw);
      spikeScaleVec.set(m.radScale, Math.max(0.005, m.ext * m.targetLen), m.radScale);
      spikeMat4.compose(spikePosVec, spikeQuat, spikeScaleVec);
      spikeInst.setMatrixAt(i, spikeMat4);
    }
    spikeInst.instanceMatrix.needsUpdate = true;
  }

  let targetX = 0;
  let targetZ = 0;

  function applyCornerAim(tx = 0, ty = 0, tz = 0) {
    const tipDist = 0.42 + flameBarrelExt * 0.84;
    for (let i = 0; i < cornerBasePos.length; i++) {
      const base = cornerBasePos[i];
      aimScratchDir.set(tx - base.x, ty - base.y, tz - base.z);
      if (aimScratchDir.lengthSq() < 1e-6) aimScratchDir.copy(cornerVectors[i]).negate();
      aimScratchDir.normalize();
      cornerAimDirs[i].copy(aimScratchDir);
      aimScratchQuat.setFromUnitVectors(negYAxis, aimScratchDir);

      flameHousings[i].quaternion.copy(aimScratchQuat);
      flamePilots[i].position.copy(base).addScaledVector(aimScratchDir, tipDist);
      flameOrigins[i].copy(base).addScaledVector(aimScratchDir, tipDist + 0.04);
      flameCones[i].core.position.copy(flameOrigins[i]);
      flameCones[i].core.quaternion.copy(aimScratchQuat);

      acidHousings[i].quaternion.copy(aimScratchQuat);
      cornerOrigins[i].copy(base).addScaledVector(aimScratchDir, 0.28);
      const acidTipDist = 0.96 + acidBarrelExt * 0.78;
      acidTips[i].position.copy(base).addScaledVector(aimScratchDir, acidTipDist);
      acidOrigins[i].copy(base).addScaledVector(aimScratchDir, acidTipDist + 0.04);
    }
    scorchFloor.position.set(tx, -HALF + 0.04, tz);
    scorchGlowCore.position.set(tx, chamberFloorY(tx, tz, 0.025), tz);
    scorchGlowRing.position.set(tx, -HALF + 0.045, tz);
  }

  function reset(type) {
    targetX = 0;
    targetZ = 0;
    applyCornerAim(0, 0, 0);
    wireGroup.visible = false;
    flameGroup.visible = false;
    acidGroup.visible = false;
    spikeGroup.visible = false;
    ferroOrb.visible = false;
    ferroOrb.scale.setScalar(0.001);
    ferroDropInst.visible = false;
    ferroSpikeInst.visible = false;
    shockRing.visible = false;
    shockRingMat.opacity = 0;
    wireGlintPoints.visible = false;
    wireGlintPoints.material.opacity = 0;
    ferroBloodPool.reset();
    ferroWallBlood.reset();
    ferroBloodPoints.visible = false;
    ferroBloodMat.opacity = 0;
    for (let i = 0; i < ferroSpikeCount; i++) ferroSpikeMeta[i].ext = 0;
    writeFerroSpikes(orbCenterY);
    updateFerroOrbAndDroplets(0, 0.04, orbCenterY, 1.0, 1.0);
    flameBarrelExt = 0;
    flameIgniterMat.emissiveIntensity = 0.15;
    syncFlameBarrelPositions();
    for (const p of flamePilots) p.scale.setScalar(1);
    for (const { core } of flameCones) core.visible = false;
    flameJetPoints.visible = false;
    napalmSprayInst.visible = false;
    napalmGlobInst.visible = false;
    napalmFloorFirePoints.visible = false;
    smokePoints.visible = false;
    scorchFloor.visible = false;
    scorchMat.opacity = 0;
    scorchGlowCore.visible = false;
    scorchGlowCoreMat.opacity = 0;
    scorchGlowRing.visible = false;
    scorchGlowRingMat.opacity = 0;
    emberPoints.visible = false;
    acidBarrelExt = 0;
    glassTankMat.emissiveIntensity = 0.25;
    puddleMat.opacity = 0.86;
    acidBlisterMat.opacity = 0.78;
    syncAcidBarrelPositions();
    for (const t of acidTips) t.scale.setScalar(1);
    acidFluidInst.visible = false;
    acidBlisterInst.visible = false;
    acidDropPoints.visible = false;
    for (const pMesh of acidPuddleMeshes) {
      pMesh.visible = false;
      pMesh.scale.setScalar(0.05);
    }
    acidBubblePoints.visible = false;
    acidBubblePoints.material.opacity = 0;
    acidVapor.visible = false;
    acidVapor.scale.setScalar(1);
    portRingMat.color.set('#2b1818');
    spikeInst.visible = false;
    for (let i = 0; i < spikeCount; i++) spikeMeta[i].ext = 0;
    writeSpikeExtensions();
  }

  function setTargetPose(activeType, x, z) {
    targetX = x;
    targetZ = z;
    applyCornerAim(x, -HALF + 3.2, z);
    if (activeType === 'ferrofluid-orb') {
      writeFerroSpikes(orbCenterY, 0, 0);
      updateFerroOrbAndDroplets(0, 0.04, orbCenterY, 1.0, 1.0, 0, 0);
    }
  }

  function trigger(activeType, now) {
    if (activeType === 'ferrofluid-orb') {
      wireGroup.visible = true;
      ferroOrb.visible = true;
      ferroOrb.scale.setScalar(0.02);
      ferroDropInst.visible = true;
      ferroSpikeInst.visible = true;
      shockRing.visible = false;
      for (let i = 0; i < ferroSpikeCount; i++) ferroSpikeMeta[i].ext = 0.002;
      const startY = computeFerroHoverY(0);
      writeFerroSpikes(startY);
      updateFerroOrbAndDroplets(now / 1000, 0.03, startY, 5.2, 0.05);
      ferroBloodPool.reset();
      ferroWallBlood.reset();
      ferroBloodPoints.visible = false;
      ferroBloodMat.opacity = 0;
      trapLight.color.set('#b8ecff');
      return true;
    }
    if (activeType === 'flamethrower') {
      flameGroup.visible = true;
      flameBarrelExt = 0;
      flameIgniterMat.emissiveIntensity = 0.2;
      syncFlameBarrelPositions();
      for (const { core } of flameCones) core.visible = false;
      flameJetPoints.visible = false;
      napalmSprayInst.visible = false;
      napalmGlobInst.visible = false;
      napalmFloorFirePoints.visible = false;
      smokePoints.visible = false;
      scorchFloor.visible = false;
      emberPoints.visible = true;
      trapLight.color.set('#ff6818');
      return true;
    }
    if (activeType === 'acid-spray') {
      acidGroup.visible = true;
      acidBarrelExt = 0;
      glassTankMat.emissiveIntensity = 0.25;
      puddleMat.opacity = 0.86;
      acidBlisterMat.opacity = 0.78;
      syncAcidBarrelPositions();
      acidFluidInst.visible = false;
      acidBlisterInst.visible = false;
      acidDropPoints.visible = false;
      for (const pMesh of acidPuddleMeshes) pMesh.visible = false;
      acidVapor.visible = true;
      acidVapor.scale.setScalar(0.45);
      trapLight.color.set('#80ff44');
      return true;
    }
    if (activeType === 'spike-array') {
      spikeGroup.visible = true;
      spikeInst.visible = true;
      for (let i = 0; i < spikeCount; i++) spikeMeta[i].ext = 0.005;
      writeSpikeExtensions();
      trapLight.color.set('#ff4b36');
      return true;
    }
    return false;
  }

  function update(activeType, now, elapsed, telEnd, impEnd) {
    if (activeType === 'ferrofluid-orb') {
      const bloomAt = TRAP_CUTSCENE_TIMING.FERRO_BLOOM_AT;
      const retStart = TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START;
      const retDur = TRAP_CUTSCENE_TIMING.FERRO_RETRACT_DURATION;
      const hoverY = computeFerroHoverY(elapsed);
      if (elapsed < bloomAt) {
        const buildupT = smooth01(elapsed / bloomAt);
        const formT = smooth01(elapsed / 3.15);
        ferroOrb.scale.setScalar(lerp(0.02, 1.08, formT));
        const dropScale = smooth01(elapsed / 0.55);
        const rippleAmp = elapsed < 2.60
          ? lerp(0.03, 0.14, smooth01(elapsed / 2.60))
          : lerp(0.14, 0.24, smooth01((elapsed - 2.60) / (bloomAt - 2.60)));
        updateFerroOrbAndDroplets(now / 1000, rippleAmp, hoverY, lerp(5.2, 0.45, formT), dropScale, 0, 0);
        const bristleT = elapsed < 2.60 ? 0 : smooth01((elapsed - 2.60) / (bloomAt - 2.60));
        const pulse = 0.72 + 0.28 * Math.sin(elapsed * 22);
        const peek = bristleT * 0.14 * pulse;
        for (let i = 0; i < ferroSpikeCount; i++) ferroSpikeMeta[i].ext = 0.002 + peek;
        writeFerroSpikes(hoverY, 0, 0);
        shockRing.visible = false;
        wireGlintPoints.visible = bristleT > 0.1;
        if (wireGlintPoints.visible) {
          wireGlintPoints.material.opacity = 0.35 * bristleT;
          for (let i = 0; i < wireGlintCount; i++) {
            const reach = 0.8 + ((wireGlintPhase[i] + elapsed * 0.9) % 1.0) * 1.4;
            wireGlintPos[i * 3] = wireGlintDir[i * 3] * reach;
            wireGlintPos[i * 3 + 1] = hoverY + wireGlintDir[i * 3 + 1] * reach;
            wireGlintPos[i * 3 + 2] = wireGlintDir[i * 3 + 2] * reach;
          }
          wireGlintAttr.needsUpdate = true;
        }
        trapLight.color.set('#7cd4ff');
        trapLight.position.set(0, hoverY, 0);
        trapLight.intensity = 6 + 34 * buildupT * (0.65 + 0.35 * Math.sin(elapsed * 26));
      } else if (elapsed < retStart) {
        const impElapsed = elapsed - bloomAt;
        ferroOrb.scale.setScalar(1.0 + 0.04 * Math.sin(elapsed * 14));
        updateFerroOrbAndDroplets(now / 1000, 0.14, hoverY, 0.35, 1.0, 0, 0);

        const waveT = clamp01(impElapsed / 1.25);
        shockRing.visible = waveT < 1;
        shockRing.position.set(0, hoverY, 0);
        shockRing.scale.setScalar(0.3 + waveT * 11.5);
        shockRingMat.opacity = (1 - waveT) * 0.85;

        for (let i = 0; i < ferroSpikeCount; i++) {
          const m = ferroSpikeMeta[i];
          const delay = m.stagger * 0.24;
          const snap = smooth01((impElapsed - delay) / 0.36);
          const hum = Math.sin(elapsed * 48 + i) * 0.012;
          m.ext = Math.max(0.005, snap + hum);
        }
        writeFerroSpikes(hoverY, 0, 0);
        wireGlintPoints.visible = true;
        for (let i = 0; i < wireGlintCount; i++) {
          const sweep = ((wireGlintPhase[i] + impElapsed * 1.85) % 1.0);
          const reach = 0.7 + sweep * 5.2;
          wireGlintPos[i * 3] = wireGlintDir[i * 3] * reach;
          wireGlintPos[i * 3 + 1] = hoverY + wireGlintDir[i * 3 + 1] * reach * 0.75;
          wireGlintPos[i * 3 + 2] = wireGlintDir[i * 3 + 2] * reach;
        }
        wireGlintAttr.needsUpdate = true;
        wireGlintPoints.material.opacity = 0.65 + 0.25 * Math.sin(elapsed * 22);
        if (impElapsed >= 0.25) {
          const bleedT = clamp01((impElapsed - 0.25) / Math.max(0.1, retStart - bloomAt - 0.25));
          ferroBloodPool.setProgress(
            lerp(0, 0.94, smooth01(bleedT / 0.65)),
            lerp(0.20, 1.0, smooth01(bleedT / 0.90)),
            0,
            FERRO_STAGE_Z
          );
          ferroWallBlood.setOpacity(lerp(0, 0.84, smooth01(bleedT / 0.60)));
          ferroBloodPoints.visible = true;
          ferroBloodMat.opacity = 0.92;
          for (let i = 0; i < ferroBloodCount; i++) {
            const b = ferroBloodSeeds[i];
            const cyc = (b.phase + impElapsed * b.speed) % 1.0;
            const px = lerp(b.startX, b.endX, cyc);
            const pz = lerp(b.startZ, b.endZ, cyc);
            const floorY = chamberFloorY(px, pz, 0.025);
            const py = Math.max(floorY, lerp(b.startY, floorY, cyc * cyc));
            ferroBloodPos[i * 3] = px;
            ferroBloodPos[i * 3 + 1] = py;
            ferroBloodPos[i * 3 + 2] = pz;
          }
          ferroBloodAttr.needsUpdate = true;
        }
        const strobe = Math.max(0, 1 - impElapsed * 1.05);
        trapLight.color.set('#ccefff');
        trapLight.position.set(0, hoverY, 0);
        trapLight.intensity = 22 + strobe * 140;
      } else {
        const retElapsed = elapsed - retStart;
        const retT = clamp01(retElapsed / (retDur + 0.16));
        ferroOrb.scale.setScalar(lerp(1.0, 0.82, smooth01(retT)));
        shockRing.visible = false;
        updateFerroOrbAndDroplets(now / 1000, lerp(0.11, 0.04, retT), hoverY, lerp(0.35, 1.05, smooth01(retT)), 1.0, 0, 0);
        for (let i = 0; i < ferroSpikeCount; i++) {
          const m = ferroSpikeMeta[i];
          const sRet = clamp01((retElapsed - m.stagger * 0.14) / retDur);
          m.ext = Math.max(0.002, 1 - smooth01(sRet));
        }
        writeFerroSpikes(hoverY, 0, 0);
        wireGlintPoints.visible = true;
        for (let i = 0; i < wireGlintCount; i++) {
          const sweep = ((wireGlintPhase[i] + retElapsed * 0.32) % 1.0);
          const span = lerp(4.8, 2.2, smooth01(retT));
          const reach = 0.65 + (1 - sweep) * span;
          wireGlintPos[i * 3] = wireGlintDir[i * 3] * reach;
          wireGlintPos[i * 3 + 1] = hoverY + wireGlintDir[i * 3 + 1] * reach * 0.75;
          wireGlintPos[i * 3 + 2] = wireGlintDir[i * 3 + 2] * reach;
        }
        wireGlintAttr.needsUpdate = true;
        wireGlintPoints.material.opacity = lerp(0.58, 0.16, retT) * (0.65 + 0.35 * Math.sin(elapsed * 9));
        ferroBloodPool.setProgress(0.94, 1.0, 0, FERRO_STAGE_Z);
        ferroWallBlood.setOpacity(0.84);
        const dripFade = clamp01(retElapsed / 1.4);
        ferroBloodPoints.visible = dripFade < 0.98;
        ferroBloodMat.opacity = 0.72 * (1 - dripFade);
        if (ferroBloodPoints.visible) {
          for (let i = 0; i < ferroBloodCount; i++) {
            const b = ferroBloodSeeds[i];
            const cyc = (b.phase + retElapsed * 0.65 * b.speed) % 1.0;
            const px = lerp(b.startX, b.endX * 0.65, cyc);
            const pz = lerp(b.startZ, b.endZ * 0.65 + FERRO_STAGE_Z * 0.35, cyc);
            const floorY = chamberFloorY(px, pz, 0.025);
            const py = Math.max(floorY, lerp(-HALF + 0.35 + (i % 5) * 0.14, floorY, cyc * cyc));
            ferroBloodPos[i * 3] = px;
            ferroBloodPos[i * 3 + 1] = py;
            ferroBloodPos[i * 3 + 2] = pz;
          }
          ferroBloodAttr.needsUpdate = true;
        }
        trapLight.color.set('#62b8e6');
        trapLight.position.set(0, hoverY, 0);
        trapLight.intensity = lerp(22, 4, retT);
      }
      return true;
    }

    if (activeType === 'flamethrower') {
      const impElapsed = elapsed - telEnd;
      const aftermath = elapsed >= impEnd;
      const preIgniteAt = telEnd - 0.45;
      const firing = elapsed >= preIgniteAt;
      const igniteElapsed = Math.max(0, elapsed - preIgniteAt);
      const sputterT = aftermath ? smooth01((elapsed - impEnd) / 1.8) : 0;
      const burnDownT = aftermath ? smooth01((elapsed - (impEnd + 1.0)) / 3.2) : 0;
      const nozzlesActive = firing && (!aftermath || sputterT < 0.96);
      flameBarrelExt = smooth01(elapsed / 0.85);
      syncFlameBarrelPositions();
      const telNorm = clamp01(elapsed / Math.max(0.2, preIgniteAt));
      flameIgniterMat.emissiveIntensity = nozzlesActive
        ? (aftermath ? lerp(2.1, 0.15, sputterT) : 2.1 + 0.5 * Math.sin(elapsed * 26))
        : (firing ? 0.15 : (0.20 + 1.85 * telNorm));
      for (let i = 0; i < flamePilots.length; i++) {
        const pulse = !firing
          ? 1.0 + 2.1 * smooth01(elapsed / 0.9) * (0.78 + 0.22 * Math.sin(elapsed * 32 + i))
          : (nozzlesActive ? lerp(1.5, 0.65, sputterT) : 0.65);
        flamePilots[i].scale.setScalar(pulse);
      }

      if (!firing) {
        trapLight.intensity = 6 + 26 * telNorm * (0.7 + 0.3 * Math.sin(elapsed * 24));
        emberPoints.material.opacity = 0.14 * telNorm;
      } else {
        const sputterFlicker = aftermath ? (0.8 + 0.2 * Math.sin(elapsed * 28)) : 1.0;
        const throttle = (1 - sputterT) * sputterFlicker;
        for (let i = 0; i < flameCones.length; i++) {
          const { core } = flameCones[i];
          const delay = (i % 2) * 0.05;
          const burst = nozzlesActive ? clamp01((igniteElapsed - delay) / 0.18) * throttle : 0;
          core.visible = burst > 0.02;
          const flicker = 0.86 + 0.24 * Math.sin(elapsed * 30 + i * 1.7);
          core.scale.set(0.88 * flicker, Math.max(0.01, burst * flicker), 0.88 * flicker);
        }

        // Sticky pressurized napalm gel clumps — cling dead where they land (zero floor skating)
        napalmSprayInst.visible = nozzlesActive;
        if (nozzlesActive) {
          const sprayGrav = 11.5;
          napalmSprayMat.emissiveIntensity = aftermath ? lerp(1.9, 0.45, sputterT) : 1.9;
          for (let i = 0; i < napalmSprayCount; i++) {
            const cornerIdx = i & 7;
            const o = flameOrigins[cornerIdx];
            const d = cornerInwards[cornerIdx];
            const t = ((napalmSprayPhase[i] + igniteElapsed * napalmSpraySpeed[i]) % 1.0) * 0.92;
            const v0 = (15.5 * throttle + 1.2) * napalmSpraySpeed[i];
            const vx0 = d.x * v0 + napalmSpraySpreadX[i] * 0.72;
            const vy0 = d.y * v0 + napalmSpraySpreadY[i] * 0.48;
            const vz0 = d.z * v0 + napalmSpraySpreadZ[i] * 0.72;
            const px = o.x + vx0 * t;
            const py = o.y + vy0 * t - 0.5 * sprayGrav * t * t;
            const pz = o.z + vz0 * t;
            const floorY = chamberFloorY(px, pz, 0.045);
            const sz = napalmSpraySize[i] * (0.65 + 0.45 * throttle);
            if (py <= floorY) {
              // Stick dead on impact as a tacky flattened blob
              napalmPosVec.set(px, floorY, pz);
              napalmQuat.set(0, 0, 0, 1);
              napalmScaleVec.set(sz * 1.35, sz * 0.36, sz * 1.35);
            } else {
              napalmVelVec.set(vx0, vy0 - sprayGrav * t, vz0);
              const spd = napalmVelVec.length();
              if (spd > 1e-4) {
                napalmVelVec.multiplyScalar(1 / spd);
                napalmQuat.setFromUnitVectors(up, napalmVelVec);
              } else {
                napalmQuat.set(0, 0, 0, 1);
              }
              const speedNorm = clamp01(spd / 18.0);
              const stretch = lerp(1.2, 2.1, speedNorm);
              napalmPosVec.set(px, py, pz);
              napalmScaleVec.set(sz * 0.85, sz * stretch, sz * 0.85);
            }
            napalmMat4.compose(napalmPosVec, napalmQuat, napalmScaleVec);
            napalmSprayInst.setMatrixAt(i, napalmMat4);
          }
          napalmSprayInst.instanceMatrix.needsUpdate = true;
        }

        // Gas flame plumes trailing gently upward off the sticky gel spray (no watery floor skating)
        flameJetPoints.visible = nozzlesActive;
        if (nozzlesActive) {
          for (let i = 0; i < flameJetCount; i++) {
            const cornerIdx = i & 7;
            const o = flameOrigins[cornerIdx];
            const d = cornerInwards[cornerIdx];
            const t = (flameJetPhase[i] + igniteElapsed * flameJetSpeed[i]) % 1.0;
            const reach = t * (8.4 * throttle + 1.0);
            const dropY = -1.6 * t * t + 0.9 * t * t + Math.sin(elapsed * 9 + i) * 0.14;
            const px = o.x + d.x * reach + flameJetSpread[i * 2] * t * 0.85;
            const pz = o.z + d.z * reach + flameJetSpread[i * 2 + 1] * t * 0.85;
            const floorY = chamberFloorY(px, pz, 0.10);
            flameJetPos[i * 3] = px;
            flameJetPos[i * 3 + 1] = Math.max(floorY + t * 0.45, o.y + d.y * reach + dropY);
            flameJetPos[i * 3 + 2] = pz;
          }
          flameJetAttr.needsUpdate = true;
          flameJetPoints.material.opacity = aftermath ? lerp(0.90, 0, sputterT) : 0.90;
        }

        if (elapsed >= telEnd) {
          napalmGlobInst.visible = true;
          napalmGlobMat.emissiveIntensity = aftermath
            ? lerp(1.85, 0.14, burnDownT) + 0.12 * (1 - burnDownT) * Math.sin(elapsed * 5.2)
            : (1.75 + 0.45 * Math.sin(elapsed * 16));
          for (let i = 0; i < napalmGlobCount; i++) {
            const g = napalmGlobMeta[i];
            const grow = smooth01((impElapsed - g.delay) / 0.55);
            const throb = 1 + 0.06 * (1 - burnDownT) * Math.sin(elapsed * 6.5 + g.phase);
            napalmPosVec.set(g.x, g.y, g.z);
            napalmQuat.set(g.qx, g.qy, g.qz, g.qw);
            napalmScaleVec.set(
              Math.max(0.005, g.sx * grow * throb),
              Math.max(0.005, g.sy * grow),
              Math.max(0.005, g.sz * grow * throb)
            );
            napalmMat4.compose(napalmPosVec, napalmQuat, napalmScaleVec);
            napalmGlobInst.setMatrixAt(i, napalmMat4);
          }
          napalmGlobInst.instanceMatrix.needsUpdate = true;

          const floorFireActive = !aftermath || burnDownT < 0.96;
          napalmFloorFirePoints.visible = floorFireActive;
          if (floorFireActive) {
            const fireHeight = lerp(2.4, 0.55, burnDownT);
            for (let i = 0; i < napalmFloorFireCount; i++) {
              const g = napalmGlobMeta[i % 36];
              const cyc = (flameJetPhase[i] + elapsed * (0.95 + (i % 5) * 0.14)) % 1.0;
              const sway = Math.sin(elapsed * 4.5 + i) * 0.22 * cyc;
              napalmFloorFirePos[i * 3] = g.x + sway;
              napalmFloorFirePos[i * 3 + 1] = g.y + 0.14 + cyc * fireHeight;
              napalmFloorFirePos[i * 3 + 2] = g.z + Math.cos(elapsed * 3.9 + i) * 0.22 * cyc;
            }
            napalmFloorFireAttr.needsUpdate = true;
            napalmFloorFirePoints.material.opacity = aftermath
              ? lerp(0.90, 0.0, burnDownT)
              : 0.90 * smooth01(impElapsed / 0.55);
          }
        }

        smokePoints.visible = true;
        for (let i = 0; i < smokeCount; i++) {
          const rise = ((igniteElapsed * 1.15 + i * 0.17) % 8.2);
          smokePos[i * 3] = smokeBase[i * 3] + Math.sin(elapsed * 1.4 + i) * 0.65;
          smokePos[i * 3 + 1] = Math.min(HALF - 0.4, smokeBase[i * 3 + 1] + rise);
          smokePos[i * 3 + 2] = smokeBase[i * 3 + 2] + Math.cos(elapsed * 1.2 + i) * 0.65;
        }
        smokeAttr.needsUpdate = true;
        smokePoints.material.opacity = aftermath
          ? lerp(0.72, 0.44, burnDownT)
          : 0.50 * clamp01(igniteElapsed / 0.85);

        scorchFloor.visible = true;
        scorchMat.opacity = aftermath
          ? lerp(0.48, 0.18, burnDownT)
          : 0.30 * clamp01(igniteElapsed / 0.9);

        const emberPulse = 0.76 + 0.24 * Math.sin(elapsed * 4.2);
        const emberScale = 1 + 0.04 * (1 - burnDownT) * Math.sin(elapsed * 3.6);
        scorchGlowCore.visible = true;
        scorchGlowCore.scale.setScalar(emberScale);
        scorchGlowCoreMat.opacity = aftermath
          ? lerp(0.58 * emberPulse, 0.10, burnDownT)
          : 0.34 * clamp01(igniteElapsed / 0.9);
        scorchGlowRing.visible = true;
        scorchGlowRing.scale.setScalar(emberScale);
        scorchGlowRingMat.opacity = aftermath
          ? lerp(0.44 * (0.75 + 0.25 * Math.cos(elapsed * 3.1)), 0.08, burnDownT)
          : 0.22 * clamp01(igniteElapsed / 0.9);

        for (let i = 0; i < emberCount; i++) {
          const rise = ((elapsed * 2.4 + (i % 13) * 0.27) % 10.5);
          const sway = Math.sin(elapsed * 3.4 + i) * 0.40;
          emberPositions[i * 3] = emberBase[i * 3] + sway;
          emberPositions[i * 3 + 1] = -HALF + 0.4 + rise;
          emberPositions[i * 3 + 2] = emberBase[i * 3 + 2] + Math.cos(elapsed * 2.9 + i) * 0.40;
        }
        emberAttr.needsUpdate = true;
        emberPoints.material.opacity = aftermath ? lerp(0.88, 0.28, burnDownT) : 0.90;
        trapLight.intensity = aftermath
          ? lerp(165, 16, burnDownT) + 20 * (1 - burnDownT) * Math.sin(elapsed * 22)
          : 165 + 38 * Math.sin(elapsed * 25);
      }
      return true;
    }

    if (activeType === 'acid-spray') {
      const impElapsed = elapsed - telEnd;
      const aftermath = elapsed >= impEnd;
      const preEruptAt = telEnd - 0.40;
      const spraying = elapsed >= preEruptAt;
      const sprayElapsed = Math.max(0, elapsed - preEruptAt);
      const dribbleT = aftermath ? smooth01((elapsed - impEnd) / 2.0) : 0;
      const dissT = aftermath ? smooth01((elapsed - (impEnd + 0.65)) / 3.0) : 0;
      acidBarrelExt = smooth01(elapsed / 0.80);
      syncAcidBarrelPositions();
      const tel = smooth01(elapsed / Math.max(0.2, preEruptAt));
      glassTankMat.emissiveIntensity = spraying
        ? (aftermath ? lerp(1.05, 0.15, dribbleT) : 1.05 + 0.25 * Math.sin(elapsed * 22))
        : (0.25 + 0.85 * tel);
      for (let i = 0; i < acidTips.length; i++) {
        acidTips[i].scale.setScalar(spraying ? lerp(1.45, 0.75, dribbleT) : (1.0 + tel * (1.25 + 0.35 * Math.sin(elapsed * 28 + i))));
      }

      if (!spraying) {
        acidVapor.scale.setScalar(0.45);
        acidVapor.material.opacity = tel * 0.16;
        trapLight.intensity = 10 + 22 * tel;
      } else {
        const throttle = 1 - dribbleT;
        const grav = 18.0;

        // Velocity-stretched parabolic liquid slugs that lose pressure, dribble, and shut off
        const slugsActive = !aftermath || dribbleT < 0.98;
        acidFluidInst.visible = slugsActive;
        acidFluidMat.emissiveIntensity = aftermath ? lerp(0.68, 0.18, dribbleT) : 0.68;
        if (slugsActive) {
          for (let i = 0; i < acidFluidCount; i++) {
            const cornerIdx = i & 7;
            const o = acidOrigins[cornerIdx];
            const d = cornerInwards[cornerIdx];
            const life = 0.85 + (1 - throttle) * 0.20;
            const ft = ((acidSlugPhase[i] + sprayElapsed * acidSlugSpeed[i] * 1.12) % 1.0) * life;
            const v0 = (14.5 * throttle + 0.75) * acidSlugSpeed[i];
            const wave = Math.sin(elapsed * 16 + i * 0.73) * (0.04 + ft * 0.22);
            const vx0 = d.x * v0 + acidSlugSpreadX[i] * 0.55 * (0.2 + 0.8 * throttle);
            const vy0 = d.y * v0 + acidSlugSpreadY[i] * 0.35;
            const vz0 = d.z * v0 + acidSlugSpreadZ[i] * 0.55 * (0.2 + 0.8 * throttle);

            const px = o.x + vx0 * ft + wave;
            const py = o.y + vy0 * ft - 0.5 * grav * ft * ft;
            const pz = o.z + vz0 * ft + Math.cos(elapsed * 14 + i * 0.61) * (0.04 + ft * 0.22);
            const floorY = chamberFloorY(px, pz, 0.05);
            const sz = acidSlugSize[i] * (0.55 + 0.58 * throttle);

            if (py <= floorY) {
              const overT = Math.min(0.45, (floorY - py) * 0.09);
              const ang = acidSlugSplashAng[i];
              const sx = px + Math.cos(ang) * overT * 3.8;
              const szPos = pz + Math.sin(ang) * overT * 3.8;
              acidPosVec.set(sx, chamberFloorY(sx, szPos, 0.04), szPos);
              acidQuat.set(0, 0, 0, 1);
              acidScaleVec.set(sz * 1.45, sz * 0.28, sz * 1.45);
            } else {
              acidVelVec.set(vx0, vy0 - grav * ft, vz0);
              const spd = acidVelVec.length();
              if (spd > 1e-4) {
                acidVelVec.multiplyScalar(1 / spd);
                acidQuat.setFromUnitVectors(up, acidVelVec);
              } else {
                acidQuat.set(0, 0, 0, 1);
              }
              const speedNorm = clamp01(spd / 20.0);
              const stretch = lerp(1.4, 3.8, speedNorm);
              const thin = lerp(0.95, 0.55, speedNorm);
              acidPosVec.set(px, py, pz);
              acidScaleVec.set(sz * thin, sz * stretch, sz * thin);
            }
            acidMat4.compose(acidPosVec, acidQuat, acidScaleVec);
            acidFluidInst.setMatrixAt(i, acidMat4);
          }
          acidFluidInst.instanceMatrix.needsUpdate = true;
        }

        // Fine caustic spray & single-bounce secondary splash droplets
        const dropsActive = !aftermath || dribbleT < 0.96;
        acidDropPoints.visible = dropsActive;
        if (dropsActive) {
          for (let i = 0; i < acidDropCount; i++) {
            const cornerIdx = i & 7;
            const o = acidOrigins[cornerIdx];
            const d = cornerInwards[cornerIdx];
            const t = (acidDropPhase[i] + sprayElapsed * acidDropSpeed[i]) % 1.0;
            const speedMag = (12.5 * throttle + 1.0) * acidDropSpeed[i];
            const vx = d.x * speedMag + acidDropJitter[i * 3] * (0.25 + 0.75 * throttle);
            const vy = d.y * speedMag + acidDropJitter[i * 3 + 1];
            const vz = d.z * speedMag + acidDropJitter[i * 3 + 2] * (0.25 + 0.75 * throttle);
            let px = o.x + vx * t;
            let py = o.y + vy * t - 0.5 * grav * t * t;
            let pz = o.z + vz * t;
            const floorY = chamberFloorY(px, pz, 0.06);
            if (py < floorY) {
              const pen = floorY - py;
              const bounce = Math.min(1.6, pen * 0.42);
              const spread = pen * 0.35;
              px += acidDropJitter[i * 3] * spread;
              pz += acidDropJitter[i * 3 + 2] * spread;
              py = Math.max(floorY, floorY + bounce - 0.25 * pen * pen * 0.08);
            }
            acidDropPos[i * 3] = px;
            acidDropPos[i * 3 + 1] = py;
            acidDropPos[i * 3 + 2] = pz;
          }
          acidDropAttr.needsUpdate = true;
          acidDropPoints.material.opacity = lerp(0.92, 0.0, dribbleT);
        }

        if (elapsed >= telEnd) {
          const poolGrow = smooth01(impElapsed / 1.45);
          puddleMat.opacity = lerp(0.86, 0.14, dissT);
          for (let idx = 0; idx < acidPuddleMeshes.length; idx++) {
            const pMesh = acidPuddleMeshes[idx];
            pMesh.visible = true;
            const ripple = aftermath ? (1 + 0.035 * (1 - dissT) * Math.sin(elapsed * 5.2 + idx * 1.3)) : 1;
            pMesh.scale.setScalar((0.18 + poolGrow * pMesh.userData.maxR) * ripple);
          }

          const blistersActive = dissT < 0.92;
          acidBlisterInst.visible = blistersActive;
          acidBlisterMat.opacity = lerp(0.78, 0.0, dissT);
          if (blistersActive) {
            for (let i = 0; i < acidBlisterCount; i++) {
              const bm = acidBlisterMeta[i];
              const cyc = (bm.phase + impElapsed * bm.speed) % 1.0;
              const swell = cyc < 0.80 ? smooth01(cyc / 0.80) : (1 - (cyc - 0.80) / 0.20);
              const s = Math.max(0.01, bm.scale * swell * poolGrow * (1 - dissT * 0.55));
              acidPosVec.set(bm.x, bm.y, bm.z);
              acidQuat.set(0, 0, 0, 1);
              acidScaleVec.set(s, s * (0.72 + 0.38 * swell), s);
              acidMat4.compose(acidPosVec, acidQuat, acidScaleVec);
              acidBlisterInst.setMatrixAt(i, acidMat4);
            }
            acidBlisterInst.instanceMatrix.needsUpdate = true;
          }

          acidBubblePoints.visible = dissT < 0.96;
          if (acidBubblePoints.visible) {
            for (let i = 0; i < acidBubbleCount; i++) {
              const cycle = (acidBubblePhase[i] + elapsed * 1.15) % 1.0;
              acidBubblePos[i * 3] = acidBubbleBase[i * 3] + Math.sin(elapsed * 4.0 + i) * 0.06;
              acidBubblePos[i * 3 + 1] = acidBubbleBase[i * 3 + 1] + cycle * 0.56;
              acidBubblePos[i * 3 + 2] = acidBubbleBase[i * 3 + 2] + Math.cos(elapsed * 3.6 + i) * 0.06;
            }
            acidBubbleAttr.needsUpdate = true;
            acidBubblePoints.material.opacity = aftermath ? lerp(0.76, 0.06, dissT) : 0.58 * poolGrow;
          }
        }

        for (let i = 0; i < vaporCount; i++) {
          vaporPositions[i * 3] = vaporBase[i * 3] + Math.sin(elapsed * 0.9 + i) * 0.45;
          vaporPositions[i * 3 + 1] = vaporBase[i * 3 + 1] + ((elapsed * 0.45 + i * 0.11) % 1.4);
          vaporPositions[i * 3 + 2] = vaporBase[i * 3 + 2] + Math.cos(elapsed * 0.8 + i) * 0.45;
        }
        vaporAttr.needsUpdate = true;
        acidVapor.material.opacity = aftermath ? lerp(0.46, 0.08, dissT) : 0.46;
        trapLight.intensity = lerp(104, 18, dissT) + 12 * (1 - dissT) * Math.sin(elapsed * 14);
      }
      return true;
    }

    if (activeType === 'spike-array') {
      const retStart = TRAP_CUTSCENE_TIMING.SPIKE_RETRACT_START;
      const retDur = TRAP_CUTSCENE_TIMING.SPIKE_RETRACT_DURATION;
      if (elapsed < telEnd) {
        const tel = smooth01(elapsed / telEnd);
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * 24);
        portRingMat.color.setRGB(0.4 + 1.8 * tel * pulse, 0.14 * (1 - tel), 0.10);
        const peek = smooth01((elapsed - 0.30) / 0.80) * 0.085;
        for (let i = 0; i < spikeCount; i++) spikeMeta[i].ext = 0.006 + peek;
        writeSpikeExtensions();
        trapLight.color.set('#ff3a28');
        trapLight.intensity = 10 + 26 * tel * pulse;
      } else if (elapsed < retStart) {
        const impElapsed = elapsed - telEnd;
        portRingMat.color.set('#e88055');
        trapLight.color.set('#ffd2be');
        for (let i = 0; i < spikeCount; i++) {
          const m = spikeMeta[i];
          const volleyDelay = m.volleyGroup * 0.17 + m.stagger * 0.04;
          const thrust = clamp01((impElapsed - volleyDelay) / 0.14);
          const eased = 1 - Math.pow(1 - thrust, 3);
          const bounce = thrust > 0.7 && impElapsed - volleyDelay < 0.38
            ? Math.sin((impElapsed - volleyDelay - 0.09) * 30) * 0.045 * (1 - clamp01((impElapsed - volleyDelay - 0.09) / 0.29))
            : 0;
          m.ext = 0.006 + Math.max(0, eased + bounce);
        }
        writeSpikeExtensions();
        trapLight.intensity = elapsed >= impEnd ? 28 : 115 * Math.max(0.28, 1 - impElapsed * 0.65);
      } else {
        const retElapsed = elapsed - retStart;
        for (let i = 0; i < spikeCount; i++) {
          const m = spikeMeta[i];
          const retT = clamp01((retElapsed - m.stagger * 0.65) / retDur);
          const shudder = (retT > 0 && retT < 1) ? Math.sin(elapsed * 22 + i) * 0.004 : 0;
          m.ext = Math.max(0.003, (1 - smooth01(retT)) + shudder);
        }
        writeSpikeExtensions();
        const cool = clamp01(retElapsed / (retDur + 0.65));
        portRingMat.color.setRGB(lerp(0.90, 0.20, cool), lerp(0.50, 0.12, cool), lerp(0.33, 0.12, cool));
        trapLight.color.set('#b8cad8');
        trapLight.intensity = lerp(28, 6, cool);
      }
      return true;
    }

    return false;
  }

  function getSpikeMeanExtension() {
    if (spikeCount === 0) return 0;
    let sum = 0;
    for (let i = 0; i < spikeCount; i++) sum += spikeMeta[i].ext;
    return sum / spikeCount;
  }

  function getFerroMeanExtension() {
    if (ferroSpikeCount === 0) return 0;
    let sum = 0;
    for (let i = 0; i < ferroSpikeCount; i++) sum += ferroSpikeMeta[i].ext;
    return sum / ferroSpikeCount;
  }

  return {
    reset,
    setTargetPose,
    trigger,
    update,
    spikeCount,
    isSpikeVisible: () => spikeGroup.visible,
    getSpikeMeanExtension,
    ferroSpikeCount,
    getFerroMeanExtension,
    isFerroVisible: () => wireGroup.visible,
    getFerroOrbScale: () => ferroOrb.scale.x,
    getFerroOrbY: () => ferroOrb.position.y,
    getFerroBloodOpacity: () => ferroBloodPool.mat.opacity,
    napalmGlobCount,
    napalmSprayCount,
    isFlameVisible: () => flameGroup.visible,
    getFlameBarrelExtension: () => flameBarrelExt,
    isFlameSpraying: () => napalmSprayInst.visible,
    acidFluidSlugCount: acidFluidCount,
    isAcidVisible: () => acidGroup.visible,
    getAcidBarrelExtension: () => acidBarrelExt,
    isAcidSpraying: () => acidFluidInst.visible
  };
}
