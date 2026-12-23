import { INTERIOR_SIZE_FEET } from '../lattice.mjs';
import {
  FLOOR_HATCH_TOP,
  HALF,
  TRAP_CUTSCENE_TIMING,
  chamberFloorY,
  clamp01,
  createBloodPool,
  createWallBloodSplatters,
  lerp,
  smooth01
} from './shared.mjs';

export function createExpandedTraps(T, { root, trapLight, maps }) {
  const { puffMap, dropletSpriteMap, bloodSplatterMap } = maps;
  const up = new T.Vector3(0, 1, 0);

  // 5. LASER / PLASMA GRID
  const laserGroup = new T.Group();
  laserGroup.visible = false;
  const emitterMat = new T.MeshStandardMaterial({
    color: '#1b1d22',
    emissive: new T.Color('#ff1c14'),
    emissiveIntensity: 0.25,
    metalness: 0.82,
    roughness: 0.32
  });
  const beamCoreMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(3.2, 0.95, 0.75),
    transparent: true,
    opacity: 0.96,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const beamHaloMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(2.4, 0.14, 0.08),
    transparent: true,
    opacity: 0.58,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const scarMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(2.8, 0.55, 0.12),
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });

  const emitterGeoX = new T.BoxGeometry(0.14, 0.22, INTERIOR_SIZE_FEET - 0.6);
  const emitterGeoZ = new T.BoxGeometry(INTERIOR_SIZE_FEET - 0.6, 0.22, 0.14);
  for (const sx of [-1, 1]) {
    const rail = new T.Mesh(emitterGeoX, emitterMat);
    rail.position.set(sx * (HALF - 0.08), 0, 0);
    laserGroup.add(rail);
  }
  for (const sz of [-1, 1]) {
    const rail = new T.Mesh(emitterGeoZ, emitterMat);
    rail.position.set(0, 0, sz * (HALF - 0.08));
    laserGroup.add(rail);
  }

  const beamLen = INTERIOR_SIZE_FEET - 0.2;
  const beamCoreGeo = new T.CylinderGeometry(0.022, 0.022, beamLen, 8);
  const beamHaloGeo = new T.CylinderGeometry(0.095, 0.095, beamLen, 8);
  const hLaserSheet = new T.Group();
  const vLaserSheet = new T.Group();
  const beamOffsets = [-4.8, -3.2, -1.6, 0, 1.6, 3.2, 4.8];
  const scarStripZGeo = new T.BoxGeometry(0.04, 0.05, beamLen - 0.4);
  const scarStripYGeo = new T.BoxGeometry(0.05, beamLen - 0.4, 0.04);

  for (const off of beamOffsets) {
    const hCore = new T.Mesh(beamCoreGeo, beamCoreMat);
    hCore.rotation.z = Math.PI / 2;
    hCore.position.z = off;
    const hHalo = new T.Mesh(beamHaloGeo, beamHaloMat);
    hHalo.rotation.z = Math.PI / 2;
    hHalo.position.z = off;
    hLaserSheet.add(hCore, hHalo);

    const vCore = new T.Mesh(beamCoreGeo, beamCoreMat);
    vCore.position.x = off;
    const vHalo = new T.Mesh(beamHaloGeo, beamHaloMat);
    vHalo.position.x = off;
    vLaserSheet.add(vCore, vHalo);

    for (const sx of [-1, 1]) {
      const scar = new T.Mesh(scarStripYGeo, scarMat);
      scar.position.set(sx * (HALF - 0.04), 0, off);
      laserGroup.add(scar);
    }
    for (const sz of [-1, 1]) {
      const scar = new T.Mesh(scarStripZGeo, scarMat);
      scar.rotation.y = Math.PI / 2;
      scar.position.set(0, off, sz * (HALF - 0.04));
      laserGroup.add(scar);
    }
  }
  hLaserSheet.visible = false;
  vLaserSheet.visible = false;
  laserGroup.add(hLaserSheet, vLaserSheet);

  const laserBloodPool = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 3.6,
    hatchRadius: 2.34,
    color: '#640509'
  });
  laserGroup.add(laserBloodPool.group);

  const laserWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 16,
    seed: 0x51a7,
    walls: ['+x', '-x', '+z', '-z']
  });
  laserGroup.add(laserWallBlood.group);

  const laserBloodCount = 140;
  const laserBloodPos = new Float32Array(laserBloodCount * 3);
  const laserBloodGeo = new T.BufferGeometry();
  const laserBloodAttr = new T.BufferAttribute(laserBloodPos, 3);
  laserBloodGeo.setAttribute('position', laserBloodAttr);
  const laserBloodMat = new T.PointsMaterial({
    color: '#b80c12',
    map: dropletSpriteMap || puffMap || null,
    size: 0.38,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const laserBloodPoints = new T.Points(laserBloodGeo, laserBloodMat);
  laserBloodPoints.visible = false;
  laserBloodPoints.frustumCulled = false;
  laserGroup.add(laserBloodPoints);

  const laserBloodSeeds = [];
  let lbSeed = 0x51b3;
  const lbRand = () => {
    lbSeed = (lbSeed * 16807) % 2147483647;
    return (lbSeed - 1) / 2147483646;
  };
  for (let i = 0; i < laserBloodCount; i++) {
    const ang = lbRand() * Math.PI * 2;
    const rad = 0.25 + lbRand() * 2.4;
    laserBloodSeeds.push({
      startX: (lbRand() - 0.5) * 0.9,
      startY: -HALF + 1.0 + lbRand() * 3.8,
      startZ: (lbRand() - 0.5) * 0.9,
      endX: Math.cos(ang) * rad,
      endZ: Math.sin(ang) * rad,
      phase: lbRand(),
      speed: 0.85 + lbRand() * 0.65
    });
  }

  root.add(laserGroup);
  let laserScarHeat = 0;

  // 6. CRYO-NITROGEN PURGE
  const cryoGroup = new T.Group();
  cryoGroup.visible = false;
  const louverMat = new T.MeshStandardMaterial({
    color: '#202b36',
    emissive: new T.Color('#145a80'),
    emissiveIntensity: 0.35,
    metalness: 0.78,
    roughness: 0.36
  });
  const louverGeoX = new T.BoxGeometry(0.18, 0.22, INTERIOR_SIZE_FEET - 1.2);
  const louverGeoZ = new T.BoxGeometry(INTERIOR_SIZE_FEET - 1.2, 0.22, 0.18);
  for (const sx of [-1, 1]) {
    const vent = new T.Mesh(louverGeoX, louverMat);
    vent.position.set(sx * (HALF - 0.35), HALF - 0.14, 0);
    cryoGroup.add(vent);
  }
  for (const sz of [-1, 1]) {
    const vent = new T.Mesh(louverGeoZ, louverMat);
    vent.position.set(0, HALF - 0.14, sz * (HALF - 0.35));
    cryoGroup.add(vent);
  }

  const frostFloorMat = new T.MeshBasicMaterial({
    color: '#c8eeff',
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const frostFloor = new T.Mesh(new T.PlaneGeometry(INTERIOR_SIZE_FEET - 0.6, INTERIOR_SIZE_FEET - 0.6), frostFloorMat);
  frostFloor.rotation.x = -Math.PI / 2;
  frostFloor.position.y = -HALF + 0.025;
  frostFloor.visible = false;
  cryoGroup.add(frostFloor);

  const hatchFrost = new T.Mesh(new T.PlaneGeometry(4.65, 4.65), frostFloorMat);
  hatchFrost.rotation.x = -Math.PI / 2;
  hatchFrost.position.y = FLOOR_HATCH_TOP;
  hatchFrost.visible = false;
  cryoGroup.add(hatchFrost);

  const cryoFogCount = 180;
  const cryoFogPos = new Float32Array(cryoFogCount * 3);
  const cryoFogBase = new Float32Array(cryoFogCount * 3);
  const cryoFogSpeed = new Float32Array(cryoFogCount);
  let cs = 7171;
  const cRand = () => {
    cs = (cs * 16807) % 2147483647;
    return (cs - 1) / 2147483646;
  };
  for (let i = 0; i < cryoFogCount; i++) {
    cryoFogBase[i * 3] = (cRand() - 0.5) * (INTERIOR_SIZE_FEET - 1.6);
    cryoFogBase[i * 3 + 1] = HALF - 0.5 - cRand() * 2.5;
    cryoFogBase[i * 3 + 2] = (cRand() - 0.5) * (INTERIOR_SIZE_FEET - 1.6);
    cryoFogSpeed[i] = 0.65 + cRand() * 0.9;
    cryoFogPos[i * 3] = cryoFogBase[i * 3];
    cryoFogPos[i * 3 + 1] = cryoFogBase[i * 3 + 1];
    cryoFogPos[i * 3 + 2] = cryoFogBase[i * 3 + 2];
  }
  const cryoFogGeo = new T.BufferGeometry();
  const cryoFogAttr = new T.BufferAttribute(cryoFogPos, 3);
  cryoFogGeo.setAttribute('position', cryoFogAttr);
  const cryoFogPoints = new T.Points(cryoFogGeo, new T.PointsMaterial({
    color: '#d6f4ff',
    size: 2.0,
    map: puffMap,
    transparent: true,
    opacity: 0,
    depthWrite: false
  }));
  cryoFogPoints.visible = false;
  cryoFogPoints.frustumCulled = false;
  cryoGroup.add(cryoFogPoints);

  const cryoCrystalCount = 96;
  const cryoCrystalGeo = new T.ConeGeometry(0.18, 1.0, 5);
  cryoCrystalGeo.translate(0, 0.5, 0);
  const cryoCrystalMat = new T.MeshStandardMaterial({
    color: '#c8f2ff',
    emissive: new T.Color('#2288bb'),
    emissiveIntensity: 0.45,
    metalness: 0.18,
    roughness: 0.12,
    transparent: true,
    opacity: 0.86
  });
  const cryoCrystalInst = new T.InstancedMesh(cryoCrystalGeo, cryoCrystalMat, cryoCrystalCount);
  cryoCrystalInst.visible = false;
  const cryoCrystalMeta = [];
  const cryoMat4 = new T.Matrix4();
  const cryoPos = new T.Vector3();
  const cryoQuat = new T.Quaternion();
  const cryoScale = new T.Vector3();
  const cryoDir = new T.Vector3();
  for (let i = 0; i < cryoCrystalCount; i++) {
    const onWall = i >= 64;
    let px, py, pz;
    if (!onWall) {
      px = (cRand() - 0.5) * (INTERIOR_SIZE_FEET - 1.2);
      py = -HALF + 0.02;
      pz = (cRand() - 0.5) * (INTERIOR_SIZE_FEET - 1.2);
      cryoDir.set((cRand() - 0.5) * 0.45, 1, (cRand() - 0.5) * 0.45).normalize();
    } else {
      const wall = i % 4;
      const u = (cRand() - 0.5) * (INTERIOR_SIZE_FEET - 1.6);
      const h = -HALF + 0.35 + cRand() * 4.2;
      if (wall === 0) { px = HALF - 0.04; py = h; pz = u; cryoDir.set(-1, (cRand() - 0.3) * 0.4, (cRand() - 0.5) * 0.4).normalize(); }
      else if (wall === 1) { px = -HALF + 0.04; py = h; pz = u; cryoDir.set(1, (cRand() - 0.3) * 0.4, (cRand() - 0.5) * 0.4).normalize(); }
      else if (wall === 2) { px = u; py = h; pz = HALF - 0.04; cryoDir.set((cRand() - 0.5) * 0.4, (cRand() - 0.3) * 0.4, -1).normalize(); }
      else { px = u; py = h; pz = -HALF + 0.04; cryoDir.set((cRand() - 0.5) * 0.4, (cRand() - 0.3) * 0.4, 1).normalize(); }
    }
    cryoQuat.setFromUnitVectors(up, cryoDir);
    cryoCrystalMeta.push({
      px, py, pz,
      qx: cryoQuat.x, qy: cryoQuat.y, qz: cryoQuat.z, qw: cryoQuat.w,
      len: 0.55 + cRand() * 1.45,
      rad: 0.65 + cRand() * 0.85,
      stagger: cRand()
    });
  }
  cryoGroup.add(cryoCrystalInst);
  root.add(cryoGroup);
  let cryoFrostLevel = 0;

  function writeCryoCrystals(growth) {
    for (let i = 0; i < cryoCrystalCount; i++) {
      const m = cryoCrystalMeta[i];
      const g = smooth01(clamp01((growth - m.stagger * 0.35) / 0.65));
      cryoPos.set(m.px, m.py, m.pz);
      cryoQuat.set(m.qx, m.qy, m.qz, m.qw);
      cryoScale.set(m.rad * (0.35 + 0.65 * g), Math.max(0.005, g * m.len), m.rad * (0.35 + 0.65 * g));
      cryoMat4.compose(cryoPos, cryoQuat, cryoScale);
      cryoCrystalInst.setMatrixAt(i, cryoMat4);
    }
    cryoCrystalInst.instanceMatrix.needsUpdate = true;
  }

  // 7. GRAVITY INVERSION WELL
  const gravGroup = new T.Group();
  gravGroup.visible = false;
  const gravRingMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(1.2, 0.7, 2.8),
    transparent: true,
    opacity: 0,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending
  });
  for (const ry of [-HALF + 0.04, HALF - 0.04]) {
    for (const [rIn, rOut] of [[2.1, 2.3], [4.3, 4.55]]) {
      const ring = new T.Mesh(new T.RingGeometry(rIn, rOut, 40), gravRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = ry;
      gravGroup.add(ring);
    }
  }
  const gravWaves = [];
  const gravWaveGeo = new T.RingGeometry(4.95, 5.25, 40);
  for (let i = 0; i < 3; i++) {
    const wave = new T.Mesh(gravWaveGeo, gravRingMat);
    wave.rotation.x = -Math.PI / 2;
    wave.visible = false;
    gravGroup.add(wave);
    gravWaves.push(wave);
  }

  const gravDustCount = 160;
  const gravDustPos = new Float32Array(gravDustCount * 3);
  const gravDustBase = new Float32Array(gravDustCount * 2);
  let gs = 4141;
  const gRand = () => {
    gs = (gs * 16807) % 2147483647;
    return (gs - 1) / 2147483646;
  };
  for (let i = 0; i < gravDustCount; i++) {
    gravDustBase[i * 2] = (gRand() - 0.5) * (INTERIOR_SIZE_FEET - 1.2);
    gravDustBase[i * 2 + 1] = (gRand() - 0.5) * (INTERIOR_SIZE_FEET - 1.2);
    gravDustPos[i * 3] = gravDustBase[i * 2];
    gravDustPos[i * 3 + 1] = -HALF + 0.1 + gRand() * 0.4;
    gravDustPos[i * 3 + 2] = gravDustBase[i * 2 + 1];
  }
  const gravDustGeo = new T.BufferGeometry();
  const gravDustAttr = new T.BufferAttribute(gravDustPos, 3);
  gravDustGeo.setAttribute('position', gravDustAttr);
  const gravDustPoints = new T.Points(gravDustGeo, new T.PointsMaterial({
    color: '#b8ccff',
    size: 0.42,
    map: puffMap,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: T.AdditiveBlending
  }));
  gravDustPoints.frustumCulled = false;
  gravGroup.add(gravDustPoints);

  const gravDebrisCount = 24;
  const gravDebrisMat = new T.MeshStandardMaterial({ color: '#1b232a', metalness: 0.78, roughness: 0.40 });
  const gravDebrisInst = new T.InstancedMesh(new T.BoxGeometry(0.16, 0.06, 0.12), gravDebrisMat, gravDebrisCount);
  const gravDebrisMeta = [];
  const gravMat4 = new T.Matrix4();
  const gravPos = new T.Vector3();
  const gravQuat = new T.Quaternion();
  const gravEuler = new T.Euler();
  const gravScale = new T.Vector3(1, 1, 1);
  for (let i = 0; i < gravDebrisCount; i++) {
    gravDebrisMeta.push({
      x: (gRand() - 0.5) * (INTERIOR_SIZE_FEET - 2.2),
      z: (gRand() - 0.5) * (INTERIOR_SIZE_FEET - 2.2),
      yaw: gRand() * Math.PI * 2,
      spin: (gRand() - 0.5) * 4.5,
      lag: gRand() * 0.15
    });
  }
  gravGroup.add(gravDebrisInst);
  root.add(gravGroup);
  let gravDirection = 0;

  function writeGravDebris(yCenter, spinPhase, jitterAmp) {
    for (let i = 0; i < gravDebrisCount; i++) {
      const m = gravDebrisMeta[i];
      const y = Math.min(HALF - 0.08, Math.max(-HALF + 0.05, yCenter + Math.sin(spinPhase * 2.2 + i) * jitterAmp));
      gravPos.set(m.x, y, m.z);
      gravEuler.set(spinPhase * m.spin, m.yaw + spinPhase, spinPhase * m.spin * 0.6);
      gravQuat.setFromEuler(gravEuler);
      gravMat4.compose(gravPos, gravQuat, gravScale);
      gravDebrisInst.setMatrixAt(i, gravMat4);
    }
    gravDebrisInst.instanceMatrix.needsUpdate = true;
  }

  // 8. ARC-FLASH TESLA COILS
  const teslaGroup = new T.Group();
  teslaGroup.visible = false;
  const teslaBrassMat = new T.MeshStandardMaterial({ color: '#8f723e', metalness: 0.88, roughness: 0.28 });
  const teslaCeramicMat = new T.MeshStandardMaterial({ color: '#d0d7df', metalness: 0.15, roughness: 0.36 });
  const coronaMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(1.4, 1.1, 3.2),
    transparent: true,
    opacity: 0.65,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const boltMat = new T.LineBasicMaterial({
    color: new T.Color().setRGB(1.8, 2.2, 3.6),
    transparent: true,
    opacity: 0.96,
    blending: T.AdditiveBlending
  });
  const electrodeLen = 3.2;
  const shaftGeo = new T.CylinderGeometry(0.11, 0.15, electrodeLen, 10);
  shaftGeo.translate(0, electrodeLen * 0.5, 0);
  const insRingGeo = new T.TorusGeometry(0.19, 0.045, 6, 12);
  const coronaGeo = new T.SphereGeometry(0.32, 10, 8);

  const teslaCoils = [];
  const coilTipScratch = new T.Vector3();
  const coilDirScratch = new T.Vector3();
  const coilCenter = new T.Vector3(0, -1.2, 0);
  const coilAnchors = [
    [HALF - 0.15, 1.6, HALF - 0.15],
    [-HALF + 0.15, 1.6, HALF - 0.15],
    [-HALF + 0.15, 1.6, -HALF + 0.15],
    [HALF - 0.15, 1.6, -HALF + 0.15]
  ];
  for (const [cx, cy, cz] of coilAnchors) {
    const pivot = new T.Group();
    pivot.position.set(cx, cy, cz);
    coilDirScratch.set(coilCenter.x - cx, coilCenter.y - cy, coilCenter.z - cz).normalize();
    pivot.quaternion.setFromUnitVectors(up, coilDirScratch);

    const boom = new T.Group();
    const shaft = new T.Mesh(shaftGeo, teslaBrassMat);
    boom.add(shaft);
    for (const rOff of [0.9, 1.6, 2.3]) {
      const ring = new T.Mesh(insRingGeo, teslaCeramicMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = rOff;
      boom.add(ring);
    }
    const tipCorona = new T.Mesh(coronaGeo, coronaMat);
    tipCorona.position.y = electrodeLen;
    boom.add(tipCorona);
    pivot.add(boom);
    teslaGroup.add(pivot);

    coilTipScratch.set(cx, cy, cz).addScaledVector(coilDirScratch, electrodeLen);
    teslaCoils.push({
      boom,
      tipCorona,
      tipX: coilTipScratch.x,
      tipY: coilTipScratch.y,
      tipZ: coilTipScratch.z
    });
  }

  const boltSegs = 13;
  const teslaBolts = [];
  for (let i = 0; i < 8; i++) {
    const posArr = new Float32Array((boltSegs + 1) * 3);
    const geo = new T.BufferGeometry();
    const attr = new T.BufferAttribute(posArr, 3);
    geo.setAttribute('position', attr);
    const line = new T.Line(geo, boltMat);
    line.visible = false;
    line.frustumCulled = false;
    teslaGroup.add(line);
    teslaBolts.push({ line, posArr, attr });
  }
  root.add(teslaGroup);
  let teslaArcActive = false;

  function writeTeslaBolt(bolt, ax, ay, az, bx, by, bz, jitter, seed) {
    const { posArr, attr } = bolt;
    for (let s = 0; s <= boltSegs; s++) {
      const t = s / boltSegs;
      const env = Math.sin(t * Math.PI);
      const h1 = Math.sin((seed * 12.9898 + s * 78.233)) * 43758.5453;
      const h2 = Math.sin((seed * 39.346 + s * 11.135)) * 24634.6345;
      const h3 = Math.sin((seed * 73.156 + s * 52.719)) * 17320.5081;
      const rx = ((h1 - Math.floor(h1)) * 2 - 1) * jitter * env;
      const ry = ((h2 - Math.floor(h2)) * 2 - 1) * jitter * env;
      const rz = ((h3 - Math.floor(h3)) * 2 - 1) * jitter * env;
      posArr[s * 3] = lerp(ax, bx, t) + rx;
      posArr[s * 3 + 1] = lerp(ay, by, t) + ry;
      posArr[s * 3 + 2] = lerp(az, bz, t) + rz;
    }
    attr.needsUpdate = true;
  }

  // 9. ACOUSTIC RESONANCE CHAMBER
  const sonicGroup = new T.Group();
  sonicGroup.visible = false;
  const sonicPanelMat = new T.MeshBasicMaterial({
    color: '#ffd98a',
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false
  });
  const sonicWaveMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(1.8, 1.5, 0.9),
    wireframe: true,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const sonicPanelGeo = new T.PlaneGeometry(INTERIOR_SIZE_FEET - 2.6, INTERIOR_SIZE_FEET - 2.6);
  const sonicPanels = [];
  const sonicFaces = [
    [1, 0, 0, 0, -Math.PI / 2],
    [-1, 0, 0, 0, Math.PI / 2],
    [0, 1, 0, Math.PI / 2, 0],
    [0, -1, 0, -Math.PI / 2, 0],
    [0, 0, 1, 0, Math.PI],
    [0, 0, -1, 0, 0]
  ];
  for (const [nx, ny, nz, rx, ry] of sonicFaces) {
    const mesh = new T.Mesh(sonicPanelGeo, sonicPanelMat);
    mesh.rotation.set(rx, ry, 0);
    mesh.position.set(nx * (HALF - 0.06), ny * (HALF - 0.06), nz * (HALF - 0.06));
    sonicGroup.add(mesh);
    sonicPanels.push({ mesh, nx, ny, nz });
  }

  const sonicShells = [];
  const sonicShellGeo = new T.IcosahedronGeometry(1.0, 2);
  for (let i = 0; i < 4; i++) {
    const shell = new T.Mesh(sonicShellGeo, sonicWaveMat);
    shell.visible = false;
    sonicGroup.add(shell);
    sonicShells.push(shell);
  }

  const sonicShardCount = 140;
  const sonicShardShape = new T.Shape();
  sonicShardShape.moveTo(0.02, 0.25);
  sonicShardShape.lineTo(0.19, 0.03);
  sonicShardShape.lineTo(0.11, -0.20);
  sonicShardShape.lineTo(-0.14, -0.16);
  sonicShardShape.lineTo(-0.18, 0.09);
  sonicShardShape.closePath();
  const sonicShardGeo = new T.ExtrudeGeometry(sonicShardShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1
  });
  sonicShardGeo.center();
  const sonicShardMat = new T.MeshPhysicalMaterial({
    color: '#a2d8e6',
    emissive: new T.Color('#102832'),
    emissiveIntensity: 0.14,
    metalness: 0.12,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    reflectivity: 1.0,
    ior: 1.52,
    transparent: true,
    opacity: 0.46,
    side: T.DoubleSide,
    depthWrite: false
  });
  const sonicShardInst = new T.InstancedMesh(sonicShardGeo, sonicShardMat, sonicShardCount);
  sonicShardInst.frustumCulled = false;
  sonicShardInst.visible = false;
  const sonicShardMeta = [];
  const sonicMat4 = new T.Matrix4();
  const sonicPos = new T.Vector3();
  const sonicQuat = new T.Quaternion();
  const sonicEuler = new T.Euler();
  const sonicScale = new T.Vector3();
  let ss2 = 6263;
  const shRand = () => {
    ss2 = (ss2 * 16807) % 2147483647;
    return (ss2 - 1) / 2147483646;
  };
  for (let i = 0; i < sonicShardCount; i++) {
    const face = sonicFaces[i % 6];
    const [nx, ny, nz] = face;
    const u = (shRand() - 0.5) * (INTERIOR_SIZE_FEET - 2.6);
    const v = (shRand() - 0.5) * (INTERIOR_SIZE_FEET - 2.6);
    let x0 = nx * (HALF - 0.15);
    let y0 = ny * (HALF - 0.15);
    let z0 = nz * (HALF - 0.15);
    if (nx !== 0) { y0 = u; z0 = v; }
    else if (ny !== 0) { x0 = u; z0 = v; }
    else { x0 = u; y0 = v; }
    const speed = 3.2 + shRand() * 6.5;
    sonicShardMeta.push({
      x0, y0, z0,
      vx: -nx * speed + (shRand() - 0.5) * 3.0,
      vy: -ny * speed + 1.5 + shRand() * 3.5,
      vz: -nz * speed + (shRand() - 0.5) * 3.0,
      rx: shRand() * Math.PI * 2,
      ry: shRand() * Math.PI * 2,
      rz: shRand() * Math.PI * 2,
      wx: (shRand() - 0.5) * 9.0,
      wy: (shRand() - 0.5) * 9.0,
      wz: (shRand() - 0.5) * 9.0,
      sc: 0.6 + shRand() * 0.9
    });
  }
  sonicGroup.add(sonicShardInst);

  // Cranial rupture giblets, skull shards, arterial mist & floor-hatch gore pool
  const sonicGibletCount = 44;
  const sonicGibletGeo = new T.IcosahedronGeometry(0.11, 0);
  const sonicGibletMat = new T.MeshStandardMaterial({
    color: '#8f0d14',
    emissive: new T.Color('#280204'),
    emissiveIntensity: 0.25,
    roughness: 0.20,
    metalness: 0.08
  });
  const sonicGibletInst = new T.InstancedMesh(sonicGibletGeo, sonicGibletMat, sonicGibletCount);
  sonicGibletInst.frustumCulled = false;
  sonicGibletInst.visible = false;
  const sonicGibletMeta = [];
  for (let i = 0; i < sonicGibletCount; i++) {
    const az = shRand() * Math.PI * 2;
    const elev = -0.15 + shRand() * 1.15;
    const spd = 4.2 + shRand() * 7.8;
    sonicGibletMeta.push({
      vx: Math.cos(az) * Math.cos(elev) * spd,
      vy: Math.sin(elev) * spd + 3.2,
      vz: Math.sin(az) * Math.cos(elev) * spd,
      rx: shRand() * Math.PI * 2,
      ry: shRand() * Math.PI * 2,
      rz: shRand() * Math.PI * 2,
      wx: (shRand() - 0.5) * 14,
      wy: (shRand() - 0.5) * 14,
      wz: (shRand() - 0.5) * 14,
      sx: 0.72 + shRand() * 0.95,
      sy: 0.52 + shRand() * 0.65,
      sz: 0.68 + shRand() * 0.95
    });
  }
  sonicGroup.add(sonicGibletInst);

  const sonicBoneCount = 24;
  const sonicBoneGeo = new T.BoxGeometry(0.15, 0.032, 0.11);
  const sonicBoneMat = new T.MeshStandardMaterial({
    color: '#ded4c0',
    roughness: 0.52,
    metalness: 0.05
  });
  const sonicBoneInst = new T.InstancedMesh(sonicBoneGeo, sonicBoneMat, sonicBoneCount);
  sonicBoneInst.frustumCulled = false;
  sonicBoneInst.visible = false;
  const sonicBoneMeta = [];
  for (let i = 0; i < sonicBoneCount; i++) {
    const az = shRand() * Math.PI * 2;
    const elev = 0.05 + shRand() * 1.05;
    const spd = 5.0 + shRand() * 8.2;
    sonicBoneMeta.push({
      vx: Math.cos(az) * Math.cos(elev) * spd,
      vy: Math.sin(elev) * spd + 3.6,
      vz: Math.sin(az) * Math.cos(elev) * spd,
      rx: shRand() * Math.PI * 2,
      ry: shRand() * Math.PI * 2,
      rz: shRand() * Math.PI * 2,
      wx: (shRand() - 0.5) * 16,
      wy: (shRand() - 0.5) * 16,
      wz: (shRand() - 0.5) * 16,
      sc: 0.65 + shRand() * 0.85
    });
  }
  sonicGroup.add(sonicBoneInst);

  const sonicBloodCount = 220;
  const sonicBloodPos = new Float32Array(sonicBloodCount * 3);
  const sonicBloodVel = new Float32Array(sonicBloodCount * 3);
  for (let i = 0; i < sonicBloodCount; i++) {
    const az = shRand() * Math.PI * 2;
    const elev = -0.35 + shRand() * 1.45;
    const spd = 3.0 + shRand() * 9.5;
    sonicBloodVel[i * 3] = Math.cos(az) * Math.cos(elev) * spd;
    sonicBloodVel[i * 3 + 1] = Math.sin(elev) * spd + 2.4;
    sonicBloodVel[i * 3 + 2] = Math.sin(az) * Math.cos(elev) * spd;
  }
  const sonicBloodGeo = new T.BufferGeometry();
  const sonicBloodAttr = new T.BufferAttribute(sonicBloodPos, 3);
  sonicBloodGeo.setAttribute('position', sonicBloodAttr);
  const sonicBloodMat = new T.PointsMaterial({
    color: '#b80a10',
    map: dropletSpriteMap || puffMap || null,
    size: 0.42,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const sonicBloodPoints = new T.Points(sonicBloodGeo, sonicBloodMat);
  sonicBloodPoints.visible = false;
  sonicBloodPoints.frustumCulled = false;
  sonicGroup.add(sonicBloodPoints);

  const sonicBloodPool = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 3.9,
    hatchRadius: 2.34,
    color: '#6a0509'
  });
  sonicGroup.add(sonicBloodPool.group);

  const sonicWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 24,
    seed: 0x9091,
    walls: ['+x', '-x', '+z', '-z']
  });
  sonicGroup.add(sonicWallBlood.group);

  root.add(sonicGroup);
  let sonicShattered = false;

  function writeSonicGore(tSinceShatter) {
    const t = Math.max(0, tSinceShatter);
    const limit = HALF - 0.14;
    const grav = 24.0;
    const headY = -HALF + 5.15;

    for (let i = 0; i < sonicGibletCount; i++) {
      const m = sonicGibletMeta[i];
      const rawY = headY + m.vy * t - 0.5 * grav * t * t;
      const fx = Math.max(-limit, Math.min(limit, m.vx * t));
      const fz = Math.max(-limit, Math.min(limit, m.vz * t));
      const floorY = chamberFloorY(fx, fz, 0.05);
      const settled = rawY <= floorY;
      const tFlight = settled
        ? Math.min(t, (m.vy + Math.sqrt(Math.max(0, m.vy * m.vy + 2 * grav * (headY - floorY)))) / grav)
        : t;
      const px = Math.max(-limit, Math.min(limit, m.vx * tFlight));
      const pz = Math.max(-limit, Math.min(limit, m.vz * tFlight));
      const py = settled ? chamberFloorY(px, pz, 0.045) : rawY;
      sonicPos.set(px, py, pz);
      if (settled) {
        sonicEuler.set(m.rx + m.wx * tFlight, m.ry + m.wy * tFlight, m.rz);
        sonicScale.set(m.sx * 1.25, m.sy * 0.45, m.sz * 1.25);
      } else {
        sonicEuler.set(m.rx + m.wx * t, m.ry + m.wy * t, m.rz + m.wz * t);
        sonicScale.set(m.sx, m.sy, m.sz);
      }
      sonicQuat.setFromEuler(sonicEuler);
      sonicMat4.compose(sonicPos, sonicQuat, sonicScale);
      sonicGibletInst.setMatrixAt(i, sonicMat4);
    }
    sonicGibletInst.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < sonicBoneCount; i++) {
      const m = sonicBoneMeta[i];
      const rawY = headY + m.vy * t - 0.5 * grav * t * t;
      const fx = Math.max(-limit, Math.min(limit, m.vx * t));
      const fz = Math.max(-limit, Math.min(limit, m.vz * t));
      const floorY = chamberFloorY(fx, fz, 0.03);
      const settled = rawY <= floorY;
      const tFlight = settled
        ? Math.min(t, (m.vy + Math.sqrt(Math.max(0, m.vy * m.vy + 2 * grav * (headY - floorY)))) / grav)
        : t;
      const px = Math.max(-limit, Math.min(limit, m.vx * tFlight));
      const pz = Math.max(-limit, Math.min(limit, m.vz * tFlight));
      const py = settled ? chamberFloorY(px, pz, 0.025) : rawY;
      sonicPos.set(px, py, pz);
      if (settled) {
        sonicEuler.set(0, m.ry + m.wy * tFlight, 0);
      } else {
        sonicEuler.set(m.rx + m.wx * t, m.ry + m.wy * t, m.rz + m.wz * t);
      }
      sonicQuat.setFromEuler(sonicEuler);
      sonicScale.setScalar(m.sc);
      sonicMat4.compose(sonicPos, sonicQuat, sonicScale);
      sonicBoneInst.setMatrixAt(i, sonicMat4);
    }
    sonicBoneInst.instanceMatrix.needsUpdate = true;

    const mistFade = clamp01(t / 1.8);
    sonicBloodPoints.visible = mistFade < 0.98;
    sonicBloodMat.opacity = 0.94 * (1 - mistFade);
    if (sonicBloodPoints.visible) {
      for (let i = 0; i < sonicBloodCount; i++) {
        const vx = sonicBloodVel[i * 3];
        const vy = sonicBloodVel[i * 3 + 1];
        const vz = sonicBloodVel[i * 3 + 2];
        const px = Math.max(-limit, Math.min(limit, vx * t));
        const pz = Math.max(-limit, Math.min(limit, vz * t));
        const floorY = chamberFloorY(px, pz, 0.025);
        const py = Math.max(floorY, headY + vy * t - 0.5 * grav * t * t);
        sonicBloodPos[i * 3] = px;
        sonicBloodPos[i * 3 + 1] = py;
        sonicBloodPos[i * 3 + 2] = pz;
      }
      sonicBloodAttr.needsUpdate = true;
    }

    const poolT = smooth01(t / 1.35);
    sonicBloodPool.setProgress(poolT * 0.96, lerp(0.24, 1.0, poolT), 0, 0);
    sonicWallBlood.setOpacity(lerp(0, 0.88, smooth01(t / 0.72)));
  }

  function writeSonicShards(tSinceShatter) {
    const t = Math.max(0, tSinceShatter);
    const limit = HALF - 0.15;
    for (let i = 0; i < sonicShardCount; i++) {
      const m = sonicShardMeta[i];
      const rawY = m.y0 + m.vy * t - 16.1 * t * t;
      const settled = rawY <= -HALF + 0.04;
      const tFlight = settled ? Math.min(t, (m.vy + Math.sqrt(Math.max(0, m.vy * m.vy + 64.4 * (m.y0 + HALF - 0.04)))) / 32.2) : t;
      const px = Math.max(-limit, Math.min(limit, m.x0 + m.vx * tFlight));
      const py = Math.max(-HALF + 0.04, rawY);
      const pz = Math.max(-limit, Math.min(limit, m.z0 + m.vz * tFlight));
      sonicPos.set(px, py, pz);
      if (settled) {
        sonicEuler.set(Math.PI * 0.48, m.ry + m.wy * tFlight, m.rz);
      } else {
        sonicEuler.set(m.rx + m.wx * t, m.ry + m.wy * t, m.rz + m.wz * t);
      }
      sonicQuat.setFromEuler(sonicEuler);
      sonicScale.setScalar(m.sc);
      sonicMat4.compose(sonicPos, sonicQuat, sonicScale);
      sonicShardInst.setMatrixAt(i, sonicMat4);
    }
    sonicShardInst.instanceMatrix.needsUpdate = true;
  }

  // 10. HYDRAULIC WALL PRESS
  const pressGroup = new T.Group();
  pressGroup.visible = false;
  const pressRestX = HALF - 0.08;

  const pressSparkCount = 96;
  const pressSparkPos = new Float32Array(pressSparkCount * 3);
  const pressSparkGeo = new T.BufferGeometry();
  const pressSparkAttr = new T.BufferAttribute(pressSparkPos, 3);
  pressSparkGeo.setAttribute('position', pressSparkAttr);
  const pressSparkPoints = new T.Points(pressSparkGeo, new T.PointsMaterial({
    color: '#ffba52',
    size: 0.36,
    map: puffMap,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: T.AdditiveBlending
  }));
  pressSparkPoints.visible = false;
  pressSparkPoints.frustumCulled = false;
  pressGroup.add(pressSparkPoints);
  root.add(pressGroup);
  let pressClosure = 0;

  // Hydraulic strawberry-jam crush pulp, high-pressure ±Z seam spray, moving wall smears & drips
  const pressMat4 = new T.Matrix4();
  const pressPos = new T.Vector3();
  const pressQuat = new T.Quaternion();
  const pressEuler = new T.Euler();
  const pressScale = new T.Vector3();
  let psSeed = 4919;
  const prRand = () => {
    psSeed = (psSeed * 16807) % 2147483647;
    return (psSeed - 1) / 2147483646;
  };

  const pressPulpCount = 56;
  const pressPulpGeo = new T.IcosahedronGeometry(0.14, 1);
  const pressPulpMat = new T.MeshStandardMaterial({
    color: '#9b0c18',
    emissive: new T.Color('#2e0206'),
    emissiveIntensity: 0.22,
    roughness: 0.14,
    metalness: 0.06
  });
  const pressPulpInst = new T.InstancedMesh(pressPulpGeo, pressPulpMat, pressPulpCount);
  pressPulpInst.frustumCulled = false;
  pressPulpInst.visible = false;
  const pressPulpMeta = [];
  for (let i = 0; i < pressPulpCount; i++) {
    const dirZ = (i & 1) ? 1 : -1;
    const speedZ = 4.6 + prRand() * 8.4;
    pressPulpMeta.push({
      y0: -HALF + 1.0 + prRand() * 4.2,
      vx: (prRand() - 0.5) * 2.2,
      vy: 1.4 + prRand() * 6.2,
      vz: dirZ * speedZ,
      rx: prRand() * Math.PI * 2,
      ry: prRand() * Math.PI * 2,
      rz: prRand() * Math.PI * 2,
      wx: (prRand() - 0.5) * 14,
      wy: (prRand() - 0.5) * 14,
      wz: (prRand() - 0.5) * 14,
      sx: 0.72 + prRand() * 0.95,
      sy: 0.52 + prRand() * 0.65,
      sz: 0.72 + prRand() * 0.95
    });
  }
  pressGroup.add(pressPulpInst);

  const pressSprayCount = 260;
  const pressSprayPos = new Float32Array(pressSprayCount * 3);
  const pressSprayMeta = [];
  for (let i = 0; i < pressSprayCount; i++) {
    const dirZ = (i & 1) ? 1 : -1;
    const spd = 4.2 + prRand() * 11.5;
    pressSprayMeta.push({
      y0: -HALF + 0.9 + prRand() * 4.4,
      vx: (prRand() - 0.5) * 2.6,
      vy: -0.8 + prRand() * 6.8,
      vz: dirZ * spd
    });
  }
  const pressSprayGeo = new T.BufferGeometry();
  const pressSprayAttr = new T.BufferAttribute(pressSprayPos, 3);
  pressSprayGeo.setAttribute('position', pressSprayAttr);
  const pressSprayMat = new T.PointsMaterial({
    color: '#b80a16',
    map: dropletSpriteMap || puffMap || null,
    size: 0.48,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const pressSprayPoints = new T.Points(pressSprayGeo, pressSprayMat);
  pressSprayPoints.visible = false;
  pressSprayPoints.frustumCulled = false;
  pressGroup.add(pressSprayPoints);

  const pressSmearGeo = new T.PlaneGeometry(4.6, 5.4);
  const pressSmearMat = new T.MeshStandardMaterial({
    color: '#820812',
    map: bloodSplatterMap || null,
    transparent: true,
    opacity: 0,
    roughness: 0.14,
    metalness: 0.05,
    depthWrite: false,
    side: T.DoubleSide
  });
  const pressLeftSmear = new T.Mesh(pressSmearGeo, pressSmearMat);
  pressLeftSmear.rotation.y = Math.PI / 2;
  pressLeftSmear.position.set(-pressRestX + 0.05, -HALF + 3.0, 0);
  pressLeftSmear.visible = false;
  const pressRightSmear = new T.Mesh(pressSmearGeo, pressSmearMat);
  pressRightSmear.rotation.y = -Math.PI / 2;
  pressRightSmear.position.set(pressRestX - 0.05, -HALF + 3.0, 0);
  pressRightSmear.visible = false;
  pressGroup.add(pressLeftSmear, pressRightSmear);

  const pressDripCount = 24;
  const pressDripGeo = new T.SphereGeometry(0.11, 8, 6);
  pressDripGeo.scale(0.65, 2.4, 0.35);
  const pressDripInst = new T.InstancedMesh(pressDripGeo, pressPulpMat, pressDripCount);
  pressDripInst.frustumCulled = false;
  pressDripInst.visible = false;
  const pressDripMeta = [];
  for (let i = 0; i < pressDripCount; i++) {
    pressDripMeta.push({
      side: (i & 1) ? 1 : -1,
      z: (prRand() - 0.5) * 3.6,
      y0: -HALF + 2.2 + prRand() * 2.9,
      speed: 0.55 + prRand() * 1.15,
      sc: 0.68 + prRand() * 0.92
    });
  }
  pressGroup.add(pressDripInst);

  const pressJamPool = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 4.1,
    hatchRadius: 2.34,
    color: '#7a0712'
  });
  pressGroup.add(pressJamPool.group);

  const pressWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 20,
    seed: 0xa110,
    walls: ['+z', '-z']
  });
  pressGroup.add(pressWallBlood.group);

  function resetPressGore() {
    pressPulpInst.visible = false;
    pressSprayPoints.visible = false;
    pressSprayMat.opacity = 0;
    pressLeftSmear.visible = false;
    pressRightSmear.visible = false;
    pressSmearMat.opacity = 0;
    pressDripInst.visible = false;
    pressJamPool.reset();
    pressWallBlood.reset();
  }

  function writePressGore(tSinceCrush, wallX, retT) {
    const t = Math.max(0, tSinceCrush);
    const limit = HALF - 0.14;
    const grav = 24.0;

    pressPulpInst.visible = true;
    for (let i = 0; i < pressPulpCount; i++) {
      const m = pressPulpMeta[i];
      const rawY = m.y0 + m.vy * t - 0.5 * grav * t * t;
      const fx = Math.max(-limit, Math.min(limit, m.vx * t));
      const fz = Math.max(-limit, Math.min(limit, m.vz * t));
      const floorY = chamberFloorY(fx, fz, 0.03);
      const settled = rawY <= floorY;
      const tFlight = settled
        ? Math.min(t, (m.vy + Math.sqrt(Math.max(0, m.vy * m.vy + 2 * grav * (m.y0 - floorY)))) / grav)
        : t;
      const px = Math.max(-limit, Math.min(limit, m.vx * tFlight));
      const pz = Math.max(-limit, Math.min(limit, m.vz * tFlight));
      const py = settled ? chamberFloorY(px, pz, 0.03) : rawY;
      pressPos.set(px, py, pz);
      if (settled) {
        pressEuler.set(0, m.ry, 0);
        pressScale.set(m.sx * 1.45, m.sy * 0.28, m.sz * 1.45);
      } else {
        pressEuler.set(m.rx + m.wx * t, m.ry + m.wy * t, m.rz + m.wz * t);
        pressScale.set(m.sx, m.sy, m.sz);
      }
      pressQuat.setFromEuler(pressEuler);
      pressMat4.compose(pressPos, pressQuat, pressScale);
      pressPulpInst.setMatrixAt(i, pressMat4);
    }
    pressPulpInst.instanceMatrix.needsUpdate = true;

    const sprayFade = clamp01(1 - (t - 0.45) / 1.45);
    pressSprayPoints.visible = sprayFade > 0.02;
    if (pressSprayPoints.visible) {
      for (let i = 0; i < pressSprayCount; i++) {
        const s = pressSprayMeta[i];
        const rawY = s.y0 + s.vy * t - 0.5 * grav * t * t;
        const sx = Math.max(-limit, Math.min(limit, s.vx * t));
        const sz = Math.max(-limit, Math.min(limit, s.vz * t));
        const sy = Math.max(chamberFloorY(sx, sz, 0.02), rawY);
        pressSprayPos[i * 3] = sx;
        pressSprayPos[i * 3 + 1] = sy;
        pressSprayPos[i * 3 + 2] = sz;
      }
      pressSprayAttr.needsUpdate = true;
      pressSprayMat.opacity = 0.92 * sprayFade;
    }

    const smearOp = lerp(0.88, 0.72, retT);
    pressLeftSmear.visible = true;
    pressRightSmear.visible = true;
    pressLeftSmear.position.set(-wallX + 0.05, -HALF + 3.0, 0);
    pressRightSmear.position.set(wallX - 0.05, -HALF + 3.0, 0);
    pressSmearMat.opacity = smearOp;

    pressDripInst.visible = true;
    for (let i = 0; i < pressDripCount; i++) {
      const d = pressDripMeta[i];
      const slide = Math.min(d.y0 - (-HALF + 0.35), t * d.speed * 0.42);
      pressPos.set(d.side * (wallX - 0.06), d.y0 - slide, d.z);
      pressEuler.set(0, Math.PI / 2, 0);
      pressQuat.setFromEuler(pressEuler);
      pressScale.set(d.sc, d.sc * (1 + Math.min(0.85, t * 0.22)), d.sc);
      pressMat4.compose(pressPos, pressQuat, pressScale);
      pressDripInst.setMatrixAt(i, pressMat4);
    }
    pressDripInst.instanceMatrix.needsUpdate = true;

    const poolT = smooth01(t / 1.15);
    pressJamPool.setProgress(poolT * 0.96, lerp(0.28, 1.0, poolT), 0, 0);
    pressWallBlood.setOpacity(lerp(0, 0.88, smooth01(t / 0.55)));
  }

  function updatePressSparks(tNow, wallX, amp) {
    pressSparkPoints.visible = true;
    for (let i = 0; i < pressSparkCount; i++) {
      const side = (i & 1) ? 1 : -1;
      const phase = ((tNow * 3.8 + i * 0.17) % 1.0);
      const zTrack = ((i * 0.79 % (INTERIOR_SIZE_FEET - 2.0)) - (HALF - 1.0));
      pressSparkPos[i * 3] = side * (wallX - phase * 0.65 * amp);
      pressSparkPos[i * 3 + 1] = -HALF + 0.08 + phase * 1.72 * amp;
      pressSparkPos[i * 3 + 2] = zTrack + Math.sin(tNow * 14 + i) * 0.25;
    }
    pressSparkAttr.needsUpdate = true;
    pressSparkPoints.material.opacity = clamp01(amp) * 0.92;
  }

  // 11. BARBED CHAIN HOOKS
  const hookGroup = new T.Group();
  hookGroup.visible = false;
  const hookIronMat = new T.MeshStandardMaterial({
    color: '#565c66',
    emissive: new T.Color('#1c1412'),
    emissiveIntensity: 0.35,
    metalness: 0.88,
    roughness: 0.30
  });
  const hookSteelMat = new T.MeshStandardMaterial({
    color: '#c6d0dc',
    emissive: new T.Color('#2a1614'),
    emissiveIntensity: 0.35,
    metalness: 0.92,
    roughness: 0.18
  });

  const hookSpecs = [
    { ax: -HALF + 0.08, ay: -3.2, az: 4.2, nx: 1, ny: 0, nz: 0, lx: -0.32, ly: 1.50, lz: 0.30 },
    { ax: HALF - 0.08, ay: -3.2, az: 4.2, nx: -1, ny: 0, nz: 0, lx: 0.32, ly: 1.50, lz: 0.30 },
    { ax: -HALF + 0.08, ay: -1.4, az: 3.4, nx: 1, ny: 0, nz: 0, lx: -0.62, ly: 4.10, lz: 0.95 },
    { ax: HALF - 0.08, ay: -1.4, az: 3.4, nx: -1, ny: 0, nz: 0, lx: 0.62, ly: 4.10, lz: 0.95 },
    { ax: -HALF + 0.08, ay: -0.2, az: 1.4, nx: 1, ny: 0, nz: 0, lx: -0.74, ly: 3.65, lz: 0.45 },
    { ax: HALF - 0.08, ay: -0.2, az: 1.4, nx: -1, ny: 0, nz: 0, lx: 0.74, ly: 3.65, lz: 0.45 },
    { ax: -3.8, ay: 1.6, az: HALF - 0.08, nx: 0, ny: 0, nz: -1, lx: -0.64, ly: 4.35, lz: 0.05 },
    { ax: 3.8, ay: 1.6, az: HALF - 0.08, nx: 0, ny: 0, nz: -1, lx: 0.64, ly: 4.35, lz: 0.05 },
    { ax: 1.8, ay: 3.2, az: HALF - 0.08, nx: 0, ny: 0, nz: -1, lx: 0.00, ly: 4.25, lz: 0.30 },
    { ax: -1.8, ay: 3.6, az: HALF - 0.08, nx: 0, ny: 0, nz: -1, lx: 0.00, ly: 5.05, lz: 0.24 }
  ];
  const hookCount = hookSpecs.length;
  const hookLinkCountPerChain = 28;
  const hookTotalLinks = hookCount * hookLinkCountPerChain;
  const hookCollarGeo = new T.CylinderGeometry(0.42, 0.48, 0.14, 16);
  const hookDrumGeo = new T.CylinderGeometry(0.24, 0.24, 0.18, 12);
  const hookRingGeo = new T.TorusGeometry(0.36, 0.032, 8, 20);
  const hookShankGeo = new T.CylinderGeometry(0.032, 0.042, 0.42, 8);
  const hookCurveGeo = new T.TorusGeometry(0.14, 0.032, 8, 14, Math.PI * 1.25);
  const hookTipGeo = new T.ConeGeometry(0.045, 0.22, 8);
  const hookBarbGeo = new T.ConeGeometry(0.028, 0.12, 6);
  const hookTipLockGeo = new T.TorusGeometry(0.18, 0.022, 6, 16);
  const hookNormalScratch = new T.Vector3();
  const hookZAxis = new T.Vector3(0, 0, 1);

  const hookTips = [];
  const hookPortMats = [];
  const hookTipRingMats = [];
  for (let i = 0; i < hookCount; i++) {
    const spec = hookSpecs[i];
    const port = new T.Group();
    port.position.set(spec.ax, spec.ay, spec.az);
    hookNormalScratch.set(spec.nx, spec.ny, spec.nz);
    port.quaternion.setFromUnitVectors(up, hookNormalScratch);

    const collar = new T.Mesh(hookCollarGeo, hookIronMat);
    collar.position.y = 0.02;
    port.add(collar);

    const drum = new T.Mesh(hookDrumGeo, hookSteelMat);
    drum.position.y = 0.05;
    port.add(drum);

    const portMat = new T.MeshBasicMaterial({ color: '#8a1e18' });
    hookPortMats.push(portMat);
    const ring = new T.Mesh(hookRingGeo, portMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.09;
    port.add(ring);
    hookGroup.add(port);

    const tipGroup = new T.Group();
    tipGroup.scale.setScalar(1.25);
    const shank = new T.Mesh(hookShankGeo, hookIronMat);
    shank.rotation.x = Math.PI / 2;
    shank.position.set(0, 0, -0.14);
    tipGroup.add(shank);

    const jHook = new T.Mesh(hookCurveGeo, hookSteelMat);
    jHook.rotation.y = Math.PI / 2;
    jHook.position.set(0, -0.08, 0.06);
    tipGroup.add(jHook);

    const point = new T.Mesh(hookTipGeo, hookSteelMat);
    point.rotation.x = Math.PI * 0.42;
    point.position.set(0, -0.21, 0.14);
    tipGroup.add(point);

    const tipRingMat = new T.MeshBasicMaterial({ color: '#c8341c' });
    hookTipRingMats.push(tipRingMat);
    const tipLockRing = new T.Mesh(hookTipLockGeo, tipRingMat);
    tipLockRing.position.set(0, -0.04, 0.02);
    tipGroup.add(tipLockRing);

    for (const side of [-1, 1]) {
      const barb = new T.Mesh(hookBarbGeo, hookSteelMat);
      barb.rotation.set(-Math.PI * 0.72, 0, side * 0.35);
      barb.position.set(side * 0.05, -0.12, 0.08);
      tipGroup.add(barb);
    }

    hookGroup.add(tipGroup);
    hookTips.push(tipGroup);
  }

  const hookLinkGeo = new T.TorusGeometry(0.115, 0.036, 6, 12);
  const hookLinkInst = new T.InstancedMesh(hookLinkGeo, hookIronMat, hookTotalLinks);
  hookGroup.add(hookLinkInst);

  const hookSparkCount = 64;
  const hookSparkPos = new Float32Array(hookSparkCount * 3);
  const hookSparkGeo = new T.BufferGeometry();
  const hookSparkAttr = new T.BufferAttribute(hookSparkPos, 3);
  hookSparkGeo.setAttribute('position', hookSparkAttr);
  const hookSparkPoints = new T.Points(hookSparkGeo, new T.PointsMaterial({
    color: '#ff9a42',
    size: 0.32,
    map: puffMap,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: T.AdditiveBlending
  }));
  hookSparkPoints.visible = false;
  hookSparkPoints.frustumCulled = false;
  hookGroup.add(hookSparkPoints);

  const HOOK_BLOOD_COUNT = 150;
  const hookBloodPos = new Float32Array(HOOK_BLOOD_COUNT * 3);
  const hookBloodGeo = new T.BufferGeometry();
  const hookBloodAttr = new T.BufferAttribute(hookBloodPos, 3);
  hookBloodGeo.setAttribute('position', hookBloodAttr);
  const hookBloodMat = new T.PointsMaterial({
    color: '#b40c14',
    map: dropletSpriteMap || puffMap || null,
    size: 0.44,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const hookBloodPoints = new T.Points(hookBloodGeo, hookBloodMat);
  hookBloodPoints.visible = false;
  hookBloodPoints.frustumCulled = false;
  hookGroup.add(hookBloodPoints);

  const hookBloodPool = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 3.4,
    hatchRadius: 2.20,
    color: '#780910'
  });
  hookGroup.add(hookBloodPool.group);

  const hookWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 16,
    seed: 0x110b,
    walls: ['+x', '-x', '+z', '-z']
  });
  hookGroup.add(hookWallBlood.group);

  const hookBloodSeeds = [];
  let hbSeed = 0x39c18a47;
  const hbRand = () => {
    hbSeed = (Math.imul(hbSeed, 1664525) + 1013904223) >>> 0;
    return hbSeed / 0xffffffff;
  };
  for (let i = 0; i < HOOK_BLOOD_COUNT; i++) {
    const ang = hbRand() * Math.PI * 2;
    const spd = 2.0 + hbRand() * 5.2;
    hookBloodSeeds.push({
      hook: i % hookCount,
      vx: Math.cos(ang) * spd,
      vy: 1.4 + hbRand() * 4.8,
      vz: Math.sin(ang) * spd,
      phase: hbRand()
    });
  }

  root.add(hookGroup);

  const hookExtArr = new Float64Array(hookCount);
  const hookSagArr = new Float64Array(hookCount);
  const hookVibArr = new Float64Array(hookCount);
  const hookAnchorVec = new T.Vector3();
  const hookTargetVec = new T.Vector3();
  const hookTipVec = new T.Vector3();
  const hookLinkPos = new T.Vector3();
  const hookPrevPos = new T.Vector3();
  const hookDir = new T.Vector3();
  const hookQuat = new T.Quaternion();
  const hookRollQuat = new T.Quaternion();
  const hookScale = new T.Vector3(0.85, 1.45, 1.0);
  const hookMat4 = new T.Matrix4();
  let hookMeanExtension = 0;
  let hookTension = 0;
  let hookTargetX = 0;
  let hookTargetZ = 0;
  let hookTargetYaw = 0;

  function writeHookChains(elapsed) {
    let extSum = 0;
    const cosY = Math.cos(hookTargetYaw);
    const sinY = Math.sin(hookTargetYaw);
    for (let i = 0; i < hookCount; i++) {
      const spec = hookSpecs[i];
      const ext = clamp01(hookExtArr[i]);
      extSum += ext;
      hookAnchorVec.set(spec.ax, spec.ay, spec.az);
      hookTargetVec.set(
        hookTargetX + spec.lx * cosY + spec.lz * sinY,
        -HALF + 0.02 + spec.ly,
        hookTargetZ - spec.lx * sinY + spec.lz * cosY
      );
      hookTipVec.lerpVectors(hookAnchorVec, hookTargetVec, ext);
      const sag = hookSagArr[i];
      const vib = hookVibArr[i];
      hookTipVec.y = Math.max(-HALF + 0.14, hookTipVec.y - sag * 0.28);

      hookPrevPos.copy(hookAnchorVec);
      for (let j = 0; j < hookLinkCountPerChain; j++) {
        const frac = (j + 0.5) / hookLinkCountPerChain;
        hookLinkPos.lerpVectors(hookAnchorVec, hookTipVec, frac);
        const catenary = 4 * frac * (1 - frac);
        hookLinkPos.y -= sag * catenary;
        if (vib > 0) {
          const wave = Math.sin(elapsed * 52 + i * 1.7 + j * 0.65) * vib * catenary;
          hookLinkPos.x += wave;
          hookLinkPos.z += Math.cos(elapsed * 47 + i * 2.1 + j * 0.5) * vib * catenary;
        }
        hookLinkPos.y = Math.max(-HALF + 0.08, hookLinkPos.y);

        hookDir.subVectors(hookLinkPos, hookPrevPos);
        if (hookDir.lengthSq() < 1e-8) {
          hookDir.subVectors(hookTargetVec, hookAnchorVec);
        }
        hookDir.normalize();
        hookQuat.setFromUnitVectors(up, hookDir);
        hookRollQuat.setFromAxisAngle(up, (j & 1) ? Math.PI * 0.5 : 0);
        hookQuat.multiply(hookRollQuat);
        hookMat4.compose(hookLinkPos, hookQuat, hookScale);
        hookLinkInst.setMatrixAt(i * hookLinkCountPerChain + j, hookMat4);
        hookPrevPos.copy(hookLinkPos);
      }

      const tip = hookTips[i];
      tip.position.copy(hookTipVec);
      hookDir.subVectors(hookTipVec, hookPrevPos);
      if (hookDir.lengthSq() < 1e-8) hookDir.subVectors(hookTargetVec, hookAnchorVec);
      hookDir.normalize();
      tip.quaternion.setFromUnitVectors(hookZAxis, hookDir);
      tip.rotateZ(i * 0.8 + elapsed * (vib > 0 ? 1.8 : 0.25));
    }
    hookLinkInst.instanceMatrix.needsUpdate = true;
    hookMeanExtension = extSum / hookCount;
  }

  function updateHookSparks(elapsed, amp) {
    hookSparkPoints.visible = amp > 0.02;
    if (!hookSparkPoints.visible) return;
    for (let i = 0; i < hookSparkCount; i++) {
      const spec = hookSpecs[i % hookCount];
      const phase = (elapsed * 4.4 + i * 0.19) % 1.0;
      const spread = phase * 0.95;
      hookSparkPos[i * 3] = spec.ax + spec.nx * (0.12 + spread * 0.7) + Math.sin(elapsed * 19 + i * 2.3) * 0.35 * phase;
      hookSparkPos[i * 3 + 1] = spec.ay - phase * 1.15 + Math.cos(elapsed * 23 + i) * 0.22 * phase;
      hookSparkPos[i * 3 + 2] = spec.az + spec.nz * (0.12 + spread * 0.7) + Math.cos(elapsed * 17 + i * 1.7) * 0.35 * phase;
    }
    hookSparkAttr.needsUpdate = true;
    hookSparkPoints.material.opacity = clamp01(amp) * 0.92;
  }

  function reset() {
    laserGroup.visible = false;
    hLaserSheet.visible = false;
    vLaserSheet.visible = false;
    laserScarHeat = 0;
    scarMat.opacity = 0;
    emitterMat.emissiveIntensity = 0.25;
    laserBloodPool.reset();
    laserWallBlood.reset();
    laserBloodPoints.visible = false;
    laserBloodMat.opacity = 0;
    cryoGroup.visible = false;
    cryoFogPoints.visible = false;
    frostFloor.visible = false;
    hatchFrost.visible = false;
    cryoCrystalInst.visible = false;
    frostFloorMat.opacity = 0;
    cryoFrostLevel = 0;
    writeCryoCrystals(0);
    gravGroup.visible = false;
    gravRingMat.opacity = 0;
    gravDirection = 0;
    for (const w of gravWaves) w.visible = false;
    writeGravDebris(-HALF + 0.05, 0, 0);
    teslaGroup.visible = false;
    teslaArcActive = false;
    for (const c of teslaCoils) c.boom.scale.set(1, 0.15, 1);
    for (const b of teslaBolts) b.line.visible = false;
    sonicGroup.visible = false;
    sonicShattered = false;
    sonicShardInst.visible = false;
    sonicGibletInst.visible = false;
    sonicBoneInst.visible = false;
    sonicBloodPoints.visible = false;
    sonicBloodMat.opacity = 0;
    sonicBloodPool.reset();
    sonicWallBlood.reset();
    sonicPanelMat.opacity = 0;
    sonicWaveMat.opacity = 0;
    for (const s of sonicShells) s.visible = false;
    for (const p of sonicPanels) {
      p.mesh.position.set(p.nx * (HALF - 0.06), p.ny * (HALF - 0.06), p.nz * (HALF - 0.06));
    }
    pressGroup.visible = false;
    pressSparkPoints.visible = false;
    pressClosure = 0;
    resetPressGore();
    hookGroup.visible = false;
    hookSparkPoints.visible = false;
    hookBloodPoints.visible = false;
    hookBloodMat.opacity = 0;
    hookBloodPool.reset();
    hookWallBlood.reset();
    hookMeanExtension = 0;
    hookTension = 0;
    hookTargetX = 0;
    hookTargetZ = 0;
    hookTargetYaw = 0;
    for (let i = 0; i < hookCount; i++) {
      hookPortMats[i].color.set('#5a1412');
      hookTipRingMats[i].color.set('#c8341c');
      hookExtArr[i] = 0.02;
      hookSagArr[i] = 0;
      hookVibArr[i] = 0;
    }
    writeHookChains(0);
  }

  function setTargetPose(activeType, x, z, yaw) {
    if (activeType === 'chain-hooks') {
      hookTargetX = 0;
      hookTargetZ = 0;
      hookTargetYaw = 0;
      writeHookChains(0);
      return;
    }
    hookTargetX = x;
    hookTargetZ = z;
    hookTargetYaw = yaw;
  }

  function trigger(activeType) {
    if (activeType === 'laser-grid') {
      laserGroup.visible = true;
      hLaserSheet.visible = true;
      vLaserSheet.visible = false;
      hLaserSheet.position.set(0, HALF - 0.5, 0);
      vLaserSheet.position.set(0, 0, -HALF + 0.5);
      laserBloodPool.reset();
      laserWallBlood.reset();
      laserBloodPoints.visible = false;
      laserBloodMat.opacity = 0;
      trapLight.color.set('#ff3224');
      return true;
    }
    if (activeType === 'cryo-vent') {
      cryoGroup.visible = true;
      cryoFogPoints.visible = true;
      frostFloor.visible = true;
      hatchFrost.visible = true;
      cryoCrystalInst.visible = true;
      cryoFrostLevel = 0;
      writeCryoCrystals(0);
      trapLight.color.set('#64d8ff');
      return true;
    }
    if (activeType === 'gravity-well') {
      gravGroup.visible = true;
      gravDirection = 0;
      for (const w of gravWaves) w.visible = true;
      writeGravDebris(-HALF + 0.05, 0, 0);
      trapLight.color.set('#6d7dff');
      return true;
    }
    if (activeType === 'tesla-arc') {
      teslaGroup.visible = true;
      teslaArcActive = false;
      for (const c of teslaCoils) c.boom.scale.set(1, 0.15, 1);
      for (const b of teslaBolts) b.line.visible = false;
      trapLight.color.set('#7a8cff');
      return true;
    }
    if (activeType === 'sonic-shatter') {
      sonicGroup.visible = true;
      sonicShattered = false;
      sonicShardInst.visible = false;
      sonicGibletInst.visible = false;
      sonicBoneInst.visible = false;
      sonicBloodPoints.visible = false;
      sonicBloodMat.opacity = 0;
      sonicBloodPool.reset();
      sonicWallBlood.reset();
      for (const s of sonicShells) s.visible = true;
      trapLight.color.set('#ffe4a8');
      return true;
    }
    if (activeType === 'wall-press') {
      pressGroup.visible = true;
      pressSparkPoints.visible = false;
      pressClosure = 0;
      resetPressGore();
      trapLight.color.set('#ff6a28');
      return true;
    }
    if (activeType === 'chain-hooks') {
      hookGroup.visible = true;
      hookSparkPoints.visible = false;
      hookTension = 0;
      for (let i = 0; i < hookCount; i++) {
        hookPortMats[i].color.set('#a82218');
        hookTipRingMats[i].color.set('#d85028');
        hookExtArr[i] = 0.03;
        hookSagArr[i] = 0.45;
        hookVibArr[i] = 0;
      }
      writeHookChains(0);
      trapLight.color.set('#d83226');
      return true;
    }
    return false;
  }

  function update(activeType, elapsed, telEnd, impEnd) {
    if (activeType === 'laser-grid') {
      const impElapsed = elapsed - telEnd;
      const p1End = TRAP_CUTSCENE_TIMING.LASER_PASS1_END;
      const p2Start = TRAP_CUTSCENE_TIMING.LASER_PASS2_START;
      const p2End = TRAP_CUTSCENE_TIMING.LASER_PASS2_END;
      const collapseAt = TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT;
      if (elapsed < telEnd) {
        const tel = smooth01(elapsed / telEnd);
        emitterMat.emissiveIntensity = 0.6 + tel * 2.2;
        hLaserSheet.visible = true;
        hLaserSheet.position.set(0, HALF - 0.5, 0);
        vLaserSheet.visible = false;
        beamCoreMat.opacity = 0.55 * tel;
        beamHaloMat.opacity = 0.34 * tel;
        laserScarHeat = 0;
        scarMat.opacity = 0;
        trapLight.color.set('#ff3224');
        trapLight.intensity = 8 + 26 * tel;
      } else if (impElapsed < p1End) {
        // Pass 1: smooth ceiling-to-floor horizontal plasma sheet
        const p1 = clamp01(impElapsed / p1End);
        const yEase = lerp(p1, smooth01(p1), 0.35);
        hLaserSheet.visible = true;
        vLaserSheet.visible = false;
        hLaserSheet.position.set(0, lerp(HALF - 0.5, -HALF + 0.35, yEase), 0);
        beamCoreMat.opacity = 0.96;
        beamHaloMat.opacity = 0.58;
        laserScarHeat = p1 * 0.55;
        scarMat.opacity = laserScarHeat * 0.85;
        emitterMat.emissiveIntensity = 2.6;
        trapLight.color.set('#ff4e36');
        trapLight.intensity = 120 + 28 * Math.sin(elapsed * 42);
      } else if (impElapsed < p2Start) {
        // Brief relay pause between horizontal and vertical slicing passes
        hLaserSheet.visible = false;
        vLaserSheet.visible = false;
        laserScarHeat = 0.55;
        scarMat.opacity = laserScarHeat * 0.85;
        emitterMat.emissiveIntensity = 2.0;
        trapLight.color.set('#ff3824');
        trapLight.intensity = 42;
      } else if (impElapsed < p2End) {
        // Pass 2: smooth front-to-back vertical plasma sheet
        const p2 = clamp01((impElapsed - p2Start) / (p2End - p2Start));
        const zEase = lerp(p2, smooth01(p2), 0.35);
        hLaserSheet.visible = false;
        vLaserSheet.visible = true;
        vLaserSheet.position.set(0, 0, lerp(-HALF + 0.5, HALF - 0.5, zEase));
        beamCoreMat.opacity = 0.96;
        beamHaloMat.opacity = 0.58;
        laserScarHeat = lerp(0.55, 1.0, p2);
        scarMat.opacity = laserScarHeat * 0.85;
        emitterMat.emissiveIntensity = 2.6;
        trapLight.color.set('#ff5038');
        trapLight.intensity = 120 + 28 * Math.sin(elapsed * 44);
      } else {
        // Both sheets shut off; eerie pause followed by gory slab collapse and cooling wall scars
        hLaserSheet.visible = false;
        vLaserSheet.visible = false;
        const cool = clamp01((impElapsed - (p2End + 0.10)) / 3.4);
        laserScarHeat = 1 - smooth01(cool);
        scarMat.opacity = laserScarHeat * 0.82;
        emitterMat.emissiveIntensity = lerp(1.6, 0.25, cool);
        trapLight.color.set('#ff4422');
        trapLight.intensity = lerp(38, 6, cool);

        if (impElapsed >= collapseAt) {
          const goreElapsed = impElapsed - collapseAt;
          const poolT = smooth01(goreElapsed / 1.45);
          laserBloodPool.setProgress(poolT * 0.95, lerp(0.22, 1.0, poolT), 0, 0);
          laserWallBlood.setOpacity(lerp(0, 0.78, smooth01(goreElapsed / 0.85)));
          const sprayFade = clamp01(goreElapsed / 1.8);
          laserBloodPoints.visible = sprayFade < 0.98;
          laserBloodMat.opacity = 0.90 * (1 - sprayFade);
          if (laserBloodPoints.visible) {
            for (let i = 0; i < laserBloodCount; i++) {
              const b = laserBloodSeeds[i];
              const cyc = clamp01(b.phase * 0.35 + goreElapsed * b.speed * 0.9);
              const px = lerp(b.startX, b.endX, cyc);
              const pz = lerp(b.startZ, b.endZ, cyc);
              const floorY = chamberFloorY(px, pz, 0.025);
              const py = Math.max(floorY, lerp(b.startY, floorY, cyc * cyc));
              laserBloodPos[i * 3] = px;
              laserBloodPos[i * 3 + 1] = py;
              laserBloodPos[i * 3 + 2] = pz;
            }
            laserBloodAttr.needsUpdate = true;
          }
        }
      }
      return true;
    }

    if (activeType === 'cryo-vent') {
      const impElapsed = elapsed - telEnd;
      if (elapsed < telEnd) {
        const tel = smooth01(elapsed / telEnd);
        louverMat.emissiveIntensity = 0.4 + tel * 1.4;
        cryoFrostLevel = tel * 0.22;
        frostFloorMat.opacity = tel * 0.20;
        writeCryoCrystals(cryoFrostLevel);
        for (let i = 0; i < cryoFogCount; i++) {
          const drop = (elapsed * 3.8 * cryoFogSpeed[i] + i * 0.13) % (INTERIOR_SIZE_FEET - 0.8);
          cryoFogPos[i * 3] = cryoFogBase[i * 3] + Math.sin(elapsed * 1.8 + i) * 0.45;
          cryoFogPos[i * 3 + 1] = Math.max(-HALF + 0.25, HALF - 0.4 - drop);
          cryoFogPos[i * 3 + 2] = cryoFogBase[i * 3 + 2] + Math.cos(elapsed * 1.6 + i) * 0.45;
        }
        cryoFogAttr.needsUpdate = true;
        cryoFogPoints.material.opacity = 0.12 + tel * 0.36;
        trapLight.color.set('#64d8ff');
        trapLight.intensity = 10 + 28 * tel;
      } else if (elapsed < impEnd) {
        const impT = smooth01(impElapsed / 1.8);
        cryoFrostLevel = lerp(0.22, 1.0, impT);
        frostFloorMat.opacity = lerp(0.20, 0.72, impT);
        writeCryoCrystals(cryoFrostLevel);
        for (let i = 0; i < cryoFogCount; i++) {
          const drift = elapsed * cryoFogSpeed[i];
          cryoFogPos[i * 3] = cryoFogBase[i * 3] + Math.sin(drift + i) * 0.9;
          cryoFogPos[i * 3 + 1] = -HALF + 0.2 + ((i * 0.37) % 2.3);
          cryoFogPos[i * 3 + 2] = cryoFogBase[i * 3 + 2] + Math.cos(drift * 0.9 + i) * 0.9;
        }
        cryoFogAttr.needsUpdate = true;
        cryoFogPoints.material.opacity = 0.55;
        trapLight.color.set('#c8f4ff');
        trapLight.intensity = lerp(135, 42, impT);
      } else {
        cryoFrostLevel = 1.0;
        frostFloorMat.opacity = 0.72;
        for (let i = 0; i < cryoFogCount; i++) {
          const drift = elapsed * 0.45 * cryoFogSpeed[i];
          cryoFogPos[i * 3] = cryoFogBase[i * 3] + Math.sin(drift + i) * 0.65;
          cryoFogPos[i * 3 + 1] = -HALF + 0.18 + ((i * 0.29) % 1.4);
          cryoFogPos[i * 3 + 2] = cryoFogBase[i * 3 + 2] + Math.cos(drift * 0.8 + i) * 0.65;
        }
        cryoFogAttr.needsUpdate = true;
        cryoFogPoints.material.opacity = 0.42;
        trapLight.color.set('#78d8ff');
        trapLight.intensity = 26 + 4 * Math.sin(elapsed * 2.5);
      }
      return true;
    }

    if (activeType === 'gravity-well') {
      const impElapsed = elapsed - telEnd;
      if (elapsed < telEnd) {
        const tel = smooth01(elapsed / telEnd);
        gravDirection = 0;
        gravRingMat.opacity = 0.15 + tel * 0.45;
        for (let i = 0; i < gravWaves.length; i++) {
          const w = gravWaves[i];
          w.visible = true;
          const phase = (elapsed * 0.9 + i / gravWaves.length) % 1.0;
          w.position.y = -HALF + 0.2 + phase * 3.5;
          w.scale.setScalar(1.0 - phase * 0.25);
        }
        const liftY = lerp(-HALF + 0.08, -HALF + 2.35, tel);
        writeGravDebris(liftY, elapsed * 1.4, 0.25 * tel);
        for (let i = 0; i < gravDustCount; i++) {
          gravDustPos[i * 3] = gravDustBase[i * 2] + Math.sin(elapsed * 2.1 + i) * 0.18;
          gravDustPos[i * 3 + 1] = Math.min(HALF - 0.15, lerp(-HALF + 0.1, -HALF + 3.2, tel) + (i % 7) * 0.22);
          gravDustPos[i * 3 + 2] = gravDustBase[i * 2 + 1] + Math.cos(elapsed * 1.9 + i) * 0.18;
        }
        gravDustAttr.needsUpdate = true;
        trapLight.color.set('#6d7dff');
        trapLight.intensity = 10 + 26 * tel;
      } else if (impElapsed < 1.05) {
        gravDirection = 1;
        const upT = smooth01(impElapsed / 0.42);
        gravRingMat.opacity = 0.90;
        for (let i = 0; i < gravWaves.length; i++) {
          const w = gravWaves[i];
          w.visible = true;
          const phase = (impElapsed * 2.4 + i / gravWaves.length) % 1.0;
          w.position.y = lerp(-HALF + 0.2, HALF - 0.2, phase);
          w.scale.setScalar(0.85 + 0.15 * Math.sin(phase * Math.PI));
        }
        const ceilY = lerp(-HALF + 2.2, HALF - 0.12, upT);
        writeGravDebris(ceilY, elapsed * 3.2, 0.12);
        for (let i = 0; i < gravDustCount; i++) {
          gravDustPos[i * 3] = gravDustBase[i * 2];
          gravDustPos[i * 3 + 1] = Math.min(HALF - 0.1, lerp(-HALF + 2.0, HALF - 0.25, upT) - (i % 5) * 0.12);
          gravDustPos[i * 3 + 2] = gravDustBase[i * 2 + 1];
        }
        gravDustAttr.needsUpdate = true;
        trapLight.color.set('#9ea8ff');
        trapLight.intensity = 110 + 30 * Math.sin(elapsed * 32);
      } else {
        gravDirection = -1;
        const dropElapsed = impElapsed - 1.05;
        const dropT = smooth01(dropElapsed / 0.65);
        const cool = clamp01((dropElapsed - 0.8) / 3.2);
        gravRingMat.opacity = lerp(0.55, 0.10, cool);
        for (const w of gravWaves) w.visible = false;
        const floorY = lerp(HALF - 0.12, -HALF + 0.06, dropT);
        writeGravDebris(floorY, lerp(3.0, 0, dropT), (1 - dropT) * 0.15);
        for (let i = 0; i < gravDustCount; i++) {
          gravDustPos[i * 3] = gravDustBase[i * 2];
          gravDustPos[i * 3 + 1] = Math.max(-HALF + 0.08, lerp(HALF - 0.2, -HALF + 0.25, dropT) + (i % 4) * 0.18 * (1 - dropT));
          gravDustPos[i * 3 + 2] = gravDustBase[i * 2 + 1];
        }
        gravDustAttr.needsUpdate = true;
        trapLight.color.set('#7a84d8');
        trapLight.intensity = lerp(42, 6, cool);
      }
      return true;
    }

    if (activeType === 'tesla-arc') {
      const frameSeed = Math.floor(elapsed * 30);
      if (elapsed < telEnd) {
        const tel = smooth01(elapsed / telEnd);
        teslaArcActive = false;
        const ext = lerp(0.15, 1.0, tel);
        for (let i = 0; i < teslaCoils.length; i++) {
          teslaCoils[i].boom.scale.set(1, ext, 1);
          teslaCoils[i].tipCorona.scale.setScalar(0.45 + tel * 0.9 + 0.15 * Math.sin(elapsed * 32 + i));
        }
        coronaMat.opacity = 0.25 + tel * 0.65;
        for (let i = 0; i < 4; i++) {
          teslaBolts[i].line.visible = false;
          const pBolt = teslaBolts[4 + i];
          pBolt.line.visible = tel > 0.45 && ((frameSeed + i) % 3 !== 0);
          if (pBolt.line.visible) {
            const cA = teslaCoils[i];
            const cB = teslaCoils[(i + 1) % 4];
            writeTeslaBolt(pBolt, cA.tipX * ext, lerp(1.6, cA.tipY, ext), cA.tipZ * ext, cB.tipX * ext, lerp(1.6, cB.tipY, ext), cB.tipZ * ext, 0.45, frameSeed * 7 + i);
          }
        }
        trapLight.color.set('#7a8cff');
        trapLight.intensity = 10 + 30 * tel * (0.6 + 0.4 * Math.sin(elapsed * 36));
      } else if (elapsed < impEnd) {
        teslaArcActive = true;
        for (let i = 0; i < teslaCoils.length; i++) {
          teslaCoils[i].boom.scale.set(1, 1, 1);
          teslaCoils[i].tipCorona.scale.setScalar(1.3 + 0.35 * Math.sin(elapsed * 48 + i));
        }
        coronaMat.opacity = 0.92;
        for (let i = 0; i < 4; i++) {
          const cA = teslaCoils[i];
          const cB = teslaCoils[(i + 1) % 4];
          const centerBolt = teslaBolts[i];
          centerBolt.line.visible = true;
          writeTeslaBolt(centerBolt, cA.tipX, cA.tipY, cA.tipZ, hookTargetX, -HALF + 3.4, hookTargetZ, 0.65, frameSeed * 13 + i);

          const perimBolt = teslaBolts[4 + i];
          perimBolt.line.visible = true;
          writeTeslaBolt(perimBolt, cA.tipX, cA.tipY, cA.tipZ, cB.tipX, cB.tipY, cB.tipZ, 0.65, frameSeed * 19 + i + 4);
        }
        trapLight.color.set('#d8e8ff');
        trapLight.intensity = 50 + 135 * (Math.sin(elapsed * 65) > -0.2 ? 1 : 0.15);
      } else {
        teslaArcActive = false;
        for (const b of teslaBolts) b.line.visible = false;
        const cool = clamp01((elapsed - impEnd) / 3.0);
        coronaMat.opacity = lerp(0.55, 0.12, cool);
        for (const c of teslaCoils) {
          c.boom.scale.set(1, 1, 1);
          c.tipCorona.scale.setScalar(lerp(1.0, 0.4, cool));
        }
        trapLight.color.set('#5e74c8');
        trapLight.intensity = lerp(30, 5, cool);
      }
      return true;
    }

    if (activeType === 'sonic-shatter') {
      const impElapsed = elapsed - telEnd;
      const explodeAt = TRAP_CUTSCENE_TIMING.SONIC_EXPLODE_AT;
      if (elapsed < telEnd) {
        const tel = smooth01(elapsed / telEnd);
        sonicShattered = false;
        sonicShardInst.visible = false;
        sonicGibletInst.visible = false;
        sonicBoneInst.visible = false;
        sonicBloodPoints.visible = false;
        const vib = Math.sin(elapsed * (18 + 28 * tel)) * (0.04 + 0.14 * tel);
        for (const p of sonicPanels) {
          const d = HALF - 0.06 - vib;
          p.mesh.position.set(p.nx * d, p.ny * d, p.nz * d);
        }
        sonicPanelMat.opacity = 0.08 + tel * 0.32;
        for (let i = 0; i < sonicShells.length; i++) {
          const s = sonicShells[i];
          s.visible = true;
          s.scale.setScalar(1.2 + i * 1.45 + 0.35 * Math.sin(elapsed * 24 - i));
        }
        sonicWaveMat.opacity = 0.12 + tel * 0.42;
        trapLight.color.set('#ffe4a8');
        trapLight.intensity = 12 + 34 * tel * (0.5 + 0.5 * Math.sin(elapsed * (18 + 30 * tel)));
      } else if (impElapsed < explodeAt) {
        sonicShattered = false;
        sonicShardInst.visible = false;
        sonicGibletInst.visible = false;
        sonicBoneInst.visible = false;
        sonicBloodPoints.visible = false;
        const vib = Math.sin(elapsed * 56) * 0.22;
        for (const p of sonicPanels) {
          const d = HALF - 0.06 - vib;
          p.mesh.position.set(p.nx * d, p.ny * d, p.nz * d);
        }
        sonicPanelMat.opacity = 0.58;
        sonicWaveMat.opacity = 0.72;
        for (let i = 0; i < sonicShells.length; i++) {
          const s = sonicShells[i];
          s.visible = true;
          s.scale.setScalar(1.5 + i * 1.5 + 0.55 * Math.sin(elapsed * 44 - i));
        }
        trapLight.color.set('#fff3d4');
        trapLight.intensity = 130 + 35 * Math.sin(elapsed * 58);
      } else {
        sonicShattered = true;
        const sTime = impElapsed - explodeAt;
        const fade = clamp01(sTime / 1.4);
        for (const p of sonicPanels) {
          p.mesh.position.set(p.nx * (HALF - 0.06), p.ny * (HALF - 0.06), p.nz * (HALF - 0.06));
        }
        sonicPanelMat.opacity = lerp(0.35, 0.03, fade);
        sonicWaveMat.opacity = (1 - fade) * 0.65;
        for (let i = 0; i < sonicShells.length; i++) {
          const s = sonicShells[i];
          s.visible = fade < 1;
          s.scale.setScalar(2.0 + i * 1.5 + sTime * 11.0);
        }
        sonicShardInst.visible = true;
        writeSonicShards(sTime);
        sonicGibletInst.visible = true;
        sonicBoneInst.visible = true;
        writeSonicGore(sTime);
        trapLight.color.set(sTime < 0.28 ? '#ff5c4a' : '#c4d4e8');
        trapLight.intensity = lerp(110, 6, clamp01(sTime / 2.6));
      }
      return true;
    }

    if (activeType === 'wall-press') {
      const retStart = TRAP_CUTSCENE_TIMING.PRESS_RETRACT_START;
      const crushAt = telEnd + 1.62;
      if (elapsed < telEnd) {
        const tel = smooth01(elapsed / telEnd);
        pressClosure = clamp01(tel * 0.08 + Math.sin(elapsed * 34) * 0.008 * tel);
        pressSparkPoints.visible = false;
        resetPressGore();
        trapLight.color.set('#ff6a28');
        trapLight.intensity = 10 + 24 * tel * (0.5 + 0.5 * Math.sin(elapsed * 22));
      } else if (elapsed < retStart) {
        const impElapsed = elapsed - telEnd;
        const slamT = smooth01(impElapsed / 1.75);
        pressClosure = lerp(0.08, 1.0, slamT);
        const wallX = lerp(pressRestX, 0.52, pressClosure);
        if (slamT < 0.96) updatePressSparks(elapsed, wallX, 1.0);
        else pressSparkPoints.visible = false;
        if (elapsed >= crushAt) {
          writePressGore(elapsed - crushAt, wallX, 0);
          trapLight.color.set('#ff3842');
          trapLight.intensity = 42 + 125 * Math.max(0, 1 - (elapsed - crushAt) * 1.9);
        } else {
          resetPressGore();
          trapLight.color.set('#ff6a28');
          trapLight.intensity = 48 + 30 * slamT;
        }
      } else {
        const retT = smooth01((elapsed - retStart) / 3.6);
        pressClosure = lerp(1.0, 0.0, retT);
        const wallX = lerp(pressRestX, 0.52, pressClosure);
        if (retT < 0.92) updatePressSparks(elapsed, wallX, 0.45 * (1 - retT));
        else pressSparkPoints.visible = false;
        writePressGore(elapsed - crushAt, wallX, retT);
        trapLight.color.set(retT < 0.2 ? '#ff3842' : '#ff7a3c');
        trapLight.intensity = lerp(34, 6, retT);
      }
      return true;
    }

    if (activeType === 'chain-hooks') {
      const volleyStart = TRAP_CUTSCENE_TIMING.HOOK_VOLLEY_START;
      const cutAt = TRAP_CUTSCENE_TIMING.HOOK_CUT_AT;
      const tearAt = TRAP_CUTSCENE_TIMING.HOOK_TEAR_AT;
      const retStart = TRAP_CUTSCENE_TIMING.HOOK_RETRACT_START;
      const retDur = TRAP_CUTSCENE_TIMING.HOOK_RETRACT_DURATION;
      if (elapsed < volleyStart) {
        const wake = smooth01(elapsed / volleyStart);
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * 18);
        hookTension = 0;
        for (let i = 0; i < hookCount; i++) {
          hookPortMats[i].color.setRGB(0.45 + 1.4 * wake * pulse, 0.08 + 0.18 * wake * pulse, 0.06);
          hookTipRingMats[i].color.setRGB(1.4 * wake, 0.40 * wake, 0.12);
          hookExtArr[i] = lerp(0.03, 0.14, wake) + Math.sin(elapsed * 8 + i) * 0.01 * wake;
          hookSagArr[i] = lerp(0.45, 0.85, wake);
          hookVibArr[i] = 0.015 * wake;
        }
        writeHookChains(elapsed);
        hookSparkPoints.visible = false;
        hookBloodPoints.visible = false;
        hookBloodMat.opacity = 0;
        hookBloodPool.reset();
        hookWallBlood.reset();
        trapLight.color.set('#ff925c');
        trapLight.position.set(0, -HALF + 3.6, 1.4);
        trapLight.intensity = 14 + 28 * wake * pulse;
      } else if (elapsed < cutAt) {
        const volleyElapsed = elapsed - volleyStart;
        let landedCount = 0;
        for (let i = 0; i < hookCount; i++) {
          const launchStart = i * 0.33;
          if (volleyElapsed < launchStart) {
            hookPortMats[i].color.setRGB(1.4, 0.34, 0.12);
            hookTipRingMats[i].color.setRGB(1.2, 0.30, 0.10);
            hookExtArr[i] = 0.14;
            hookSagArr[i] = 0.85;
            hookVibArr[i] = 0.01;
          } else {
            const localT = clamp01((volleyElapsed - launchStart) / 0.26);
            if (localT >= 1) landedCount++;
            const s = smooth01(localT);
            hookExtArr[i] = lerp(0.14, 1.0, s);
            hookSagArr[i] = lerp(0.85, 0.08, s);
            hookVibArr[i] = localT < 1 ? 0.03 * s : 0.035;
            if (localT < 1) {
              hookPortMats[i].color.setRGB(2.6, 1.35, 0.38);
              hookTipRingMats[i].color.setRGB(2.6, 1.35, 0.38);
            } else {
              hookPortMats[i].color.setRGB(2.0, 0.28, 0.14);
              hookTipRingMats[i].color.setRGB(2.2, 0.26, 0.14);
            }
          }
        }
        hookTension = (landedCount / hookCount) * 0.65;
        writeHookChains(elapsed);
        updateHookSparks(elapsed, 0.35 + 0.35 * (landedCount / hookCount));

        const anyHookLanded = volleyElapsed >= 0.26;
        hookBloodPoints.visible = anyHookLanded;
        hookBloodMat.opacity = anyHookLanded ? 0.84 : 0;
        hookBloodPool.reset();
        hookWallBlood.reset();
        if (anyHookLanded) {
          for (let i = 0; i < HOOK_BLOOD_COUNT; i++) {
            const s = hookBloodSeeds[i];
            const landAt = volleyStart + s.hook * 0.33 + 0.26;
            if (elapsed < landAt) {
              hookBloodPos[i * 3] = 0;
              hookBloodPos[i * 3 + 1] = -HALF - 4;
              hookBloodPos[i * 3 + 2] = 0;
            } else {
              const dtH = Math.min(1.2, elapsed - landAt);
              const spec = hookSpecs[s.hook];
              const hx = hookTargetX + spec.lx + s.vx * dtH * 0.40;
              const hz = hookTargetZ + spec.lz + s.vz * dtH * 0.40;
              hookBloodPos[i * 3] = hx;
              hookBloodPos[i * 3 + 1] = Math.max(chamberFloorY(hx, hz, 0.03), -HALF + 0.02 + spec.ly + s.vy * dtH * 0.25 - 5.2 * dtH * dtH);
              hookBloodPos[i * 3 + 2] = hz;
            }
          }
          hookBloodAttr.needsUpdate = true;
        }

        trapLight.color.set('#ff784c');
        trapLight.position.set(0, -HALF + 3.4, 1.4);
        trapLight.intensity = 38 + 24 * (landedCount / hookCount) + 12 * Math.sin(elapsed * 26);
      } else if (elapsed < tearAt) {
        const ratchetT = smooth01((elapsed - cutAt) / (tearAt - cutAt));
        hookTension = lerp(0.65, 1.0, ratchetT);
        for (let i = 0; i < hookCount; i++) {
          hookPortMats[i].color.setRGB(2.2, 0.45, 0.14);
          hookTipRingMats[i].color.setRGB(2.4, 0.35, 0.14);
          hookExtArr[i] = lerp(1.0, 0.94, ratchetT) - Math.sin(elapsed * 30 + i * 1.3) * 0.010;
          hookSagArr[i] = lerp(0.08, 0.0, ratchetT);
          hookVibArr[i] = 0.045 + 0.045 * ratchetT;
        }
        writeHookChains(elapsed);
        updateHookSparks(elapsed, 0.90 + 0.10 * Math.sin(elapsed * 26));

        hookBloodPoints.visible = true;
        hookBloodMat.opacity = 0.85;
        hookBloodPool.setProgress(lerp(0, 0.28, ratchetT), lerp(0.2, 0.45, ratchetT), hookTargetX, hookTargetZ);
        hookWallBlood.setOpacity(lerp(0, 0.16, ratchetT));
        for (let i = 0; i < HOOK_BLOOD_COUNT; i++) {
          const s = hookBloodSeeds[i];
          const spec = hookSpecs[s.hook];
          const drip = ((elapsed * 1.3 + s.phase) % 1.0);
          const srcY = -HALF + 0.02 + spec.ly;
          const dx = hookTargetX + spec.lx + s.vx * drip * 0.18;
          const dz = hookTargetZ + spec.lz + s.vz * drip * 0.18;
          hookBloodPos[i * 3] = dx;
          hookBloodPos[i * 3 + 1] = lerp(srcY, chamberFloorY(dx, dz, 0.03), drip);
          hookBloodPos[i * 3 + 2] = dz;
        }
        hookBloodAttr.needsUpdate = true;

        trapLight.color.set('#ff6a3c');
        trapLight.position.set(0, -HALF + 3.4, 0.4);
        trapLight.intensity = 90 + 42 * ratchetT;
      } else if (elapsed < retStart) {
        const tearElapsed = elapsed - tearAt;
        const tearCool = clamp01(tearElapsed / 1.4);
        const yankT = smooth01(tearElapsed / 0.26);
        hookTension = lerp(1.0, 0.25, clamp01(tearElapsed / 1.0));
        for (let i = 0; i < hookCount; i++) {
          hookPortMats[i].color.setRGB(lerp(2.2, 0.95, tearCool), lerp(0.45, 0.18, tearCool), 0.08);
          hookTipRingMats[i].color.setRGB(lerp(2.4, 0.85, tearCool), lerp(0.35, 0.14, tearCool), 0.08);
          hookExtArr[i] = lerp(0.94, 0.44, yankT);
          hookSagArr[i] = lerp(0.0, 0.65, yankT);
          hookVibArr[i] = tearElapsed < 0.48 ? 0.08 * (1 - tearElapsed / 0.48) : 0.012;
        }
        writeHookChains(elapsed);
        updateHookSparks(elapsed, tearElapsed < 0.55 ? (1 - tearElapsed / 0.55) : 0);

        const poolT = smooth01(tearElapsed / 1.2);
        hookBloodPool.setProgress(lerp(0.28, 0.78, poolT), lerp(0.45, 0.92, poolT), hookTargetX, hookTargetZ);
        hookWallBlood.setOpacity(lerp(0.16, 0.76, smooth01(tearElapsed / 0.45)));
        hookBloodPoints.visible = true;
        hookBloodMat.opacity = tearElapsed < 1.2 ? 0.92 : lerp(0.92, 0.35, clamp01((tearElapsed - 1.2) / 0.6));
        for (let i = 0; i < HOOK_BLOOD_COUNT; i++) {
          const s = hookBloodSeeds[i];
          const airT = tearElapsed;
          const bx = hookTargetX + s.vx * airT * 1.15;
          const bz = hookTargetZ + s.vz * airT * 1.15;
          hookBloodPos[i * 3] = bx;
          hookBloodPos[i * 3 + 1] = Math.max(chamberFloorY(bx, bz, 0.03), -HALF + 3.4 + s.vy * airT - 9.5 * airT * airT);
          hookBloodPos[i * 3 + 2] = bz;
        }
        hookBloodAttr.needsUpdate = true;

        trapLight.color.set('#ff3428');
        trapLight.position.set(0, -HALF + 2.4, 0.4);
        trapLight.intensity = tearElapsed < 0.40 ? 145 : lerp(68, 26, clamp01((tearElapsed - 0.40) / 1.1));
      } else {
        const retElapsed = elapsed - retStart;
        const retT = smooth01(retElapsed / retDur);
        hookTension = lerp(0.25, 0.0, clamp01(retT * 2.5));
        for (let i = 0; i < hookCount; i++) {
          hookPortMats[i].color.setRGB(lerp(0.95, 0.22, retT), lerp(0.18, 0.06, retT), lerp(0.08, 0.06, retT));
          hookTipRingMats[i].color.setRGB(lerp(0.85, 0.22, retT), lerp(0.14, 0.06, retT), lerp(0.08, 0.06, retT));
          const stagger = clamp01((retElapsed - i * 0.05) / retDur);
          const shudder = (stagger > 0 && stagger < 1) ? Math.sin(elapsed * 20 + i) * 0.008 : 0;
          hookExtArr[i] = Math.max(0.02, lerp(0.44, 0.02, smooth01(stagger)) + shudder);
          hookSagArr[i] = lerp(0.65, 0.20, stagger);
          hookVibArr[i] = 0;
        }
        writeHookChains(elapsed);
        hookSparkPoints.visible = false;
        hookBloodPoints.visible = false;
        const aftT = clamp01(retElapsed / 1.0);
        hookBloodPool.setProgress(lerp(0.78, 0.82, aftT), lerp(0.92, 1.0, aftT), hookTargetX, hookTargetZ);
        hookWallBlood.setOpacity(0.76);
        trapLight.color.set('#a82820');
        trapLight.position.set(0, -HALF + 1.8, 0.4);
        trapLight.intensity = lerp(26, 5, retT);
      }
      return true;
    }

    return false;
  }

  return {
    reset,
    setTargetPose,
    trigger,
    update,
    isLaserVisible: () => laserGroup.visible,
    isLaserSheetActive: () => hLaserSheet.visible || vLaserSheet.visible,
    getLaserScarHeat: () => laserScarHeat,
    getLaserBloodOpacity: () => laserBloodPool.mat.opacity,
    isCryoVisible: () => cryoGroup.visible,
    getCryoFrostLevel: () => cryoFrostLevel,
    isGravVisible: () => gravGroup.visible,
    getGravDirection: () => gravDirection,
    isTeslaVisible: () => teslaGroup.visible,
    isTeslaArcActive: () => teslaArcActive,
    isSonicVisible: () => sonicGroup.visible,
    isSonicShattered: () => sonicShattered,
    sonicGibletCount,
    getSonicBloodOpacity: () => sonicBloodPool.mat.opacity,
    isPressVisible: () => pressGroup.visible,
    getPressClosure: () => pressClosure,
    pressPulpCount,
    getPressJamOpacity: () => pressJamPool.mat.opacity,
    hookCount,
    isHooksVisible: () => hookGroup.visible,
    getHookExtension: () => hookMeanExtension,
    getHookTension: () => hookTension,
    getHookBloodOpacity: () => hookBloodPool.mat.opacity
  };
}
