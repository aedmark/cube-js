import { HALF, clamp01, lerp, smooth01 } from './shared.mjs';

export function createAcousticTraps(T, { root, trapLight, maps }) {
  const { smokeSpriteMap, puffMap } = maps ?? {};
  // P22-01: COUNTERWEIGHTED PENDULUM BLADES ('pendulum-scythes')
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
  const aftermathMat = new T.MeshBasicMaterial({
    color: '#4c0b0b',
    transparent: true,
    opacity: 0,
    depthWrite: false
  });

  // Overhead ceiling guide track running along Z so the carriage aligns with targetZ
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

  // Sliding ceiling carriage holding two opposing Z-pivoted counterweighted arms
  const carriageGroup = new T.Group();
  const housing = new T.Mesh(new T.BoxGeometry(1.42, 0.44, 1.36), ironMat);
  housing.position.set(0, HALF - 0.42, 0);
  carriageGroup.add(housing);

  const axle = new T.Mesh(new T.CylinderGeometry(0.11, 0.11, 1.48, 12), bladeMat);
  axle.rotation.x = Math.PI / 2;
  axle.position.set(0, HALF - 0.42, 0);
  carriageGroup.add(axle);

  function buildPendulumArm(zOffset) {
    const pivot = new T.Group();
    pivot.position.set(0, HALF - 0.42, zOffset);

    const counterweight = new T.Mesh(new T.BoxGeometry(0.56, 0.72, 0.28), ironMat);
    counterweight.position.set(0, 0.58, 0);
    pivot.add(counterweight);

    const collar = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.24, 12), trackMat);
    collar.rotation.x = Math.PI / 2;
    pivot.add(collar);

    const armLen = 10.4;
    const shaft = new T.Mesh(new T.BoxGeometry(0.15, armLen, 0.10), trackMat);
    shaft.position.set(0, -armLen * 0.5, 0);
    pivot.add(shaft);

    // Multi-segment crescent scythe blade sweeping chest/waist height (-HALF + 3.2 ft)
    const bladeGroup = new T.Group();
    bladeGroup.position.set(0, -armLen + 0.18, 0);
    const segGeo = new T.BoxGeometry(1.45, 0.42, 0.045);
    const edgeGeo = new T.BoxGeometry(1.48, 0.07, 0.052);
    for (let i = -1; i <= 1; i++) {
      const seg = new T.Mesh(segGeo, bladeMat);
      seg.position.set(i * 1.15, Math.abs(i) * 0.18, 0);
      seg.rotation.z = i * 0.26;
      bladeGroup.add(seg);

      const edge = new T.Mesh(edgeGeo, honedEdgeMat);
      edge.position.set(i * 1.15, Math.abs(i) * 0.18 - 0.20, 0);
      edge.rotation.z = i * 0.26;
      bladeGroup.add(edge);
    }
    pivot.add(bladeGroup);
    return pivot;
  }

  const arm0 = buildPendulumArm(-0.34);
  const arm1 = buildPendulumArm(0.34);
  carriageGroup.add(arm0, arm1);
  pendulumGroup.add(carriageGroup);

  const floorScore = new T.Mesh(new T.PlaneGeometry(HALF * 1.65, 1.35), aftermathMat);
  floorScore.rotation.x = -Math.PI / 2;
  floorScore.position.set(0, -HALF + 0.025, 0);
  pendulumGroup.add(floorScore);

  root.add(pendulumGroup);

  let pendulumTargetZ = 0;
  let pendulumSwingAngle = 0;

  // P22-02: CENTRIFUGAL GLASS TORNADO ('shrapnel-vortex')
  const SHARD_COUNT = 180;
  const dummy = new T.Object3D();
  const vortexGroup = new T.Group();
  vortexGroup.visible = false;

  const louverGroup = new T.Group();
  louverGroup.position.set(0, -HALF + 0.04, 0);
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

  const shardMat = new T.MeshStandardMaterial({
    color: '#dcf5ff',
    metalness: 0.28,
    roughness: 0.08,
    emissive: '#38647a',
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.90
  });
  const shardGeo = new T.ConeGeometry(0.11, 0.46, 3);
  const shardsMesh = new T.InstancedMesh(shardGeo, shardMat, SHARD_COUNT);
  shardsMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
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
      baseRadius: 1.45 + nextRand() * 3.15,
      heightFrac: nextRand(),
      orbitSpeed: 3.4 + nextRand() * 4.2,
      spinSpeed: (nextRand() - 0.5) * 14.0,
      scale: 0.75 + nextRand() * 0.75,
      restX: Math.max(-HALF + 0.45, Math.min(HALF - 0.45, Math.cos(restAng) * restDist)),
      restZ: Math.max(-HALF + 0.45, Math.min(HALF - 0.45, Math.sin(restAng) * restDist)),
      restRotY: nextRand() * Math.PI * 2
    });
  }
  root.add(vortexGroup);

  let vortexTargetX = 0;
  let vortexTargetZ = 0;
  let vortexIntensity = 0;

  // P22-03: ACOUSTIC TENSION HARP WIRES ('needle-loom')
  const LOOM_WIRE_COUNT = 20;
  const loomGroup = new T.Group();
  loomGroup.visible = false;

  const wireMat = new T.MeshStandardMaterial({
    color: '#eef6ff',
    metalness: 0.96,
    roughness: 0.08,
    emissive: '#9ec8ff',
    emissiveIntensity: 0.35
  });
  const pegRailGeoX = new T.BoxGeometry(0.14, 0.28, HALF * 1.92);
  const pegRailGeoZ = new T.BoxGeometry(HALF * 1.92, 0.28, 0.14);
  for (const sgn of [-1, 1]) {
    const rX = new T.Mesh(pegRailGeoX, trackMat);
    rX.position.set(sgn * (HALF - 0.08), -HALF + 3.4, 0);
    const rZ = new T.Mesh(pegRailGeoZ, trackMat);
    rZ.position.set(0, -HALF + 3.4, sgn * (HALF - 0.08));
    loomGroup.add(rX, rZ);
  }

  const wireGeo = new T.CylinderGeometry(0.012, 0.012, HALF * 1.94, 6);
  const loomWiresX = [];
  const loomWiresZ = [];
  for (let i = 0; i < 10; i++) {
    const wx = new T.Mesh(wireGeo, wireMat);
    wx.rotation.z = Math.PI / 2;
    loomGroup.add(wx);
    loomWiresX.push(wx);

    const wz = new T.Mesh(wireGeo, wireMat);
    wz.rotation.x = Math.PI / 2;
    loomGroup.add(wz);
    loomWiresZ.push(wz);
  }
  root.add(loomGroup);

  let loomTargetX = 0;
  let loomTargetZ = 0;
  let loomTension = 0;

  // P22-04: SUPERHEATED STEAM AUTOCLAVE ('steam-autoclave')
  const STEAM_PARTICLE_COUNT = 220;
  const steamGroup = new T.Group();
  steamGroup.visible = false;

  const brassMat = new T.MeshStandardMaterial({
    color: '#9b7b44',
    metalness: 0.85,
    roughness: 0.30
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
      swirlR: 1.2 + nextRand() * (HALF - 2.4),
      reliefCorner: i % 4
    });
  }
  root.add(steamGroup);

  let steamPressure = 0;

  // P22-05: INFRARED INDUCTION KILN ('induction-furnace')
  const KILN_COIL_COUNT = 12;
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
  const kilnCharFloor = new T.Mesh(new T.PlaneGeometry(HALF * 1.65, HALF * 1.65), kilnCharMat);
  kilnCharFloor.rotation.x = -Math.PI / 2;
  kilnCharFloor.position.set(0, -HALF + 0.022, 0);
  kilnGroup.add(kilnCharFloor);

  root.add(kilnGroup);

  let kilnHeat = 0;

  // P22-06: IRIS PIT & COUNTER-AUGER ('floor-maw')
  const MAW_PLATE_COUNT = 8;
  const MAW_SPARK_COUNT = 64;
  const mawGroup = new T.Group();
  mawGroup.visible = false;
  mawGroup.position.set(0, -HALF, 0);

  const pitMat = new T.MeshBasicMaterial({ color: '#040507' });
  const pitDisc = new T.Mesh(new T.CircleGeometry(3.75, 16), pitMat);
  pitDisc.rotation.x = -Math.PI / 2;
  pitDisc.position.y = 0.015;
  mawGroup.add(pitDisc);

  const mawCollar = new T.Mesh(new T.RingGeometry(3.55, 4.15, 16), trackMat);
  mawCollar.rotation.x = -Math.PI / 2;
  mawCollar.position.y = 0.026;
  mawGroup.add(mawCollar);

  const irisPlates = [];
  const plateGeo = new T.BoxGeometry(2.25, 0.08, 1.45);
  for (let i = 0; i < MAW_PLATE_COUNT; i++) {
    const a = (i / MAW_PLATE_COUNT) * Math.PI * 2;
    const pivot = new T.Group();
    pivot.rotation.y = a;
    const plate = new T.Mesh(plateGeo, ironMat);
    plate.position.set(1.25, 0.045, 0);
    pivot.add(plate);
    mawGroup.add(pivot);
    irisPlates.push(plate);
  }

  function buildAugerRing(radius, toothCount) {
    const ring = new T.Group();
    ring.position.y = 0.08;
    const toothGeo = new T.ConeGeometry(0.18, 0.65, 4);
    for (let i = 0; i < toothCount; i++) {
      const a = (i / toothCount) * Math.PI * 2;
      const tooth = new T.Mesh(toothGeo, bladeMat);
      tooth.position.set(Math.cos(a) * radius, 0.05, Math.sin(a) * radius);
      tooth.rotation.z = -Math.cos(a) * 0.65;
      tooth.rotation.x = Math.sin(a) * 0.65;
      ring.add(tooth);
    }
    return ring;
  }

  const augerOuter = buildAugerRing(3.25, 12);
  const augerInner = buildAugerRing(2.15, 12);
  mawGroup.add(augerOuter, augerInner);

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
  mawGroup.add(mawSparks);

  const mawSparkSeeds = [];
  for (let i = 0; i < MAW_SPARK_COUNT; i++) {
    mawSparkSeeds.push({
      ang: nextRand() * Math.PI * 2,
      rad: 1.6 + nextRand() * 2.0,
      speed: 1.8 + nextRand() * 2.4,
      phase: nextRand()
    });
  }
  root.add(mawGroup);

  let mawTargetX = 0;
  let mawTargetZ = 0;
  let mawAperture = 0;

  function reset() {
    pendulumGroup.visible = false;
    pendulumSwingAngle = 0;
    trackGroup.position.y = 0;
    carriageGroup.position.set(0, 0, 0);
    arm0.rotation.z = 0;
    arm1.rotation.z = 0;
    floorScore.position.z = 0;
    aftermathMat.opacity = 0;
    honedEdgeMat.opacity = 0.92;

    vortexGroup.visible = false;
    vortexTargetX = 0;
    vortexTargetZ = 0;
    vortexIntensity = 0;
    louverGroup.position.set(0, -HALF + 0.04, 0);
    funnelMesh.position.set(0, -HALF + 5.6, 0);
    funnelMesh.rotation.y = 0;
    funnelMat.opacity = 0;
    for (const flap of louverFlaps) flap.rotation.z = 0;

    loomGroup.visible = false;
    loomTargetX = 0;
    loomTargetZ = 0;
    loomTension = 0;
    wireMat.emissiveIntensity = 0.35;

    steamGroup.visible = false;
    steamPressure = 0;
    hazeMat.opacity = 0;
    steamPointsMat.opacity = 0;

    kilnGroup.visible = false;
    kilnHeat = 0;
    coilMat.emissive.set('#ff2404');
    coilMat.emissiveIntensity = 0;
    irShellMat.opacity = 0;
    kilnCharMat.opacity = 0;

    mawGroup.visible = false;
    mawTargetX = 0;
    mawTargetZ = 0;
    mawAperture = 0;
    mawGroup.position.set(0, -HALF, 0);
    mawSparkMat.opacity = 0;
    for (const plate of irisPlates) {
      plate.position.set(1.25, 0.045, 0);
      plate.rotation.z = 0;
    }
  }

  function setTargetPose(type, x, z) {
    if (type === 'pendulum-scythes') {
      pendulumTargetZ = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(z) ? z : 0));
      carriageGroup.position.z = pendulumTargetZ;
      floorScore.position.z = pendulumTargetZ;
      return;
    }
    if (type === 'shrapnel-vortex') {
      vortexTargetX = Math.max(-HALF + 2.6, Math.min(HALF - 2.6, Number.isFinite(x) ? x : 0));
      vortexTargetZ = Math.max(-HALF + 2.6, Math.min(HALF - 2.6, Number.isFinite(z) ? z : 0));
      louverGroup.position.set(vortexTargetX, -HALF + 0.04, vortexTargetZ);
      funnelMesh.position.set(vortexTargetX, -HALF + 5.6, vortexTargetZ);
      return;
    }
    if (type === 'needle-loom') {
      loomTargetX = Math.max(-HALF + 2.4, Math.min(HALF - 2.4, Number.isFinite(x) ? x : 0));
      loomTargetZ = Math.max(-HALF + 2.4, Math.min(HALF - 2.4, Number.isFinite(z) ? z : 0));
      return;
    }
    if (type === 'floor-maw') {
      mawTargetX = Math.max(-HALF + 3.2, Math.min(HALF - 3.2, Number.isFinite(x) ? x : 0));
      mawTargetZ = Math.max(-HALF + 3.2, Math.min(HALF - 3.2, Number.isFinite(z) ? z : 0));
      mawGroup.position.set(mawTargetX, -HALF, mawTargetZ);
    }
  }

  function trigger(type) {
    if (type === 'pendulum-scythes') {
      pendulumGroup.visible = true;
      carriageGroup.position.z = pendulumTargetZ;
      floorScore.position.z = pendulumTargetZ;
      return true;
    }
    if (type === 'shrapnel-vortex') {
      vortexGroup.visible = true;
      louverGroup.position.set(vortexTargetX, -HALF + 0.04, vortexTargetZ);
      funnelMesh.position.set(vortexTargetX, -HALF + 5.6, vortexTargetZ);
      return true;
    }
    if (type === 'needle-loom') {
      loomGroup.visible = true;
      return true;
    }
    if (type === 'steam-autoclave') {
      steamGroup.visible = true;
      return true;
    }
    if (type === 'induction-furnace') {
      kilnGroup.visible = true;
      return true;
    }
    if (type === 'floor-maw') {
      mawGroup.visible = true;
      mawGroup.position.set(mawTargetX, -HALF, mawTargetZ);
      return true;
    }
    return false;
  }

  function update(type, elapsed, telEnd, impEnd) {
    if (type === 'pendulum-scythes') {
      let angle = 0;
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        const drop = smooth01(elapsed / 0.6);
        trackGroup.position.y = -0.24 * drop;
        carriageGroup.position.y = -0.24 * drop;
        angle = 1.18 * telT + Math.sin(elapsed * 26) * 0.015 * telT;
        aftermathMat.opacity = 0;
        trapLight.color.set('#e88a38');
        trapLight.position.set(0, 3.6, pendulumTargetZ);
        trapLight.intensity = 1.6 + 1.8 * telT;
      } else if (elapsed < impEnd) {
        const t = elapsed - telEnd;
        trackGroup.position.y = -0.24;
        carriageGroup.position.y = -0.24;
        angle = 1.18 * Math.cos(t * 4.4) * Math.exp(-t * 0.22);
        const passGlint = Math.max(0, 1 - Math.abs(angle) / 0.24);
        aftermathMat.opacity = lerp(0, 0.68, smooth01(t / 1.1));
        trapLight.color.set(passGlint > 0.2 ? '#ff2a1f' : '#c6d8ee');
        trapLight.position.set(0, 1.8, pendulumTargetZ);
        trapLight.intensity = 3.2 + passGlint * 5.8;
      } else {
        const aft = elapsed - impEnd;
        trackGroup.position.y = -0.24;
        carriageGroup.position.y = -0.24;
        angle = 0.42 * Math.cos(aft * 2.1) * Math.exp(-aft * 0.35);
        aftermathMat.opacity = 0.58;
        trapLight.color.set('#8f1a18');
        trapLight.position.set(0, 1.4, pendulumTargetZ);
        trapLight.intensity = Math.max(0.25, 2.2 * Math.exp(-aft * 0.8));
      }
      arm0.rotation.z = angle;
      arm1.rotation.z = -angle;
      pendulumSwingAngle = angle;
      return true;
    }

    if (type === 'shrapnel-vortex') {
      const bound = HALF - 0.35;
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        vortexIntensity = 0.35 * telT;
        for (const flap of louverFlaps) flap.rotation.z = 0.85 * telT;
        funnelMesh.rotation.y = elapsed * 2.2;
        funnelMat.opacity = 0.10 * telT;
        trapLight.color.set('#80e8ff');
        trapLight.position.set(vortexTargetX, -HALF + 2.5, vortexTargetZ);
        trapLight.intensity = 1.4 + 2.4 * telT;
        for (let i = 0; i < SHARD_COUNT; i++) {
          const p = shardParams[i];
          const ang = p.angle0 + elapsed * p.orbitSpeed * (0.35 + 0.65 * telT);
          const rad = lerp(1.15, p.baseRadius, telT);
          const sy = -HALF + 0.08 + p.heightFrac * 2.8 * telT;
          dummy.position.set(
            Math.max(-bound, Math.min(bound, vortexTargetX + Math.cos(ang) * rad)),
            sy,
            Math.max(-bound, Math.min(bound, vortexTargetZ + Math.sin(ang) * rad))
          );
          dummy.rotation.set(elapsed * p.spinSpeed * 0.3, ang, elapsed * p.spinSpeed * 0.2);
          dummy.scale.setScalar(p.scale * (0.45 + 0.55 * telT));
          dummy.updateMatrix();
          shardsMesh.setMatrixAt(i, dummy.matrix);
        }
      } else if (elapsed < impEnd) {
        const impT = clamp01((elapsed - telEnd) / Math.max(0.1, impEnd - telEnd));
        vortexIntensity = 0.85 + 0.15 * Math.sin(elapsed * 12);
        for (const flap of louverFlaps) flap.rotation.z = 0.85;
        funnelMesh.rotation.y = elapsed * 6.5;
        funnelMat.opacity = 0.26;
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
        const aft = elapsed - impEnd;
        const fallT = smooth01(aft / 1.4);
        vortexIntensity = Math.max(0, 0.85 * (1 - fallT));
        for (const flap of louverFlaps) flap.rotation.z = 0.85 * (1 - fallT);
        funnelMesh.rotation.y = elapsed * lerp(6.5, 0.6, fallT);
        funnelMat.opacity = 0.26 * (1 - fallT);
        trapLight.color.set('#78c8dc');
        trapLight.position.set(vortexTargetX, -HALF + 1.8, vortexTargetZ);
        trapLight.intensity = Math.max(0.20, 2.4 * Math.exp(-aft * 0.9));
        for (let i = 0; i < SHARD_COUNT; i++) {
          const p = shardParams[i];
          const ang = p.angle0 + impEnd * p.orbitSpeed * 1.65 + (1 - fallT) * 2.2;
          const orbX = Math.max(-bound, Math.min(bound, vortexTargetX + Math.cos(ang) * p.baseRadius));
          const orbZ = Math.max(-bound, Math.min(bound, vortexTargetZ + Math.sin(ang) * p.baseRadius));
          const orbY = -HALF + 0.35 + p.heightFrac * 11.2;
          dummy.position.set(
            lerp(orbX, p.restX, fallT),
            lerp(orbY, -HALF + 0.04, fallT),
            lerp(orbZ, p.restZ, fallT)
          );
          dummy.rotation.set(
            lerp(impEnd * p.spinSpeed, Math.PI / 2, fallT),
            lerp(ang, p.restRotY, fallT),
            lerp(impEnd * p.spinSpeed * 0.7, 0, fallT)
          );
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          shardsMesh.setMatrixAt(i, dummy.matrix);
        }
      }
      shardsMesh.instanceMatrix.needsUpdate = true;
      return true;
    }

    if (type === 'needle-loom') {
      const bound = HALF - 0.35;
      let spread = 5.2;
      let vibAmp = 0;
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        loomTension = 0.45 * telT;
        spread = lerp(5.4, 3.8, telT);
        vibAmp = 0.035 * telT;
        wireMat.emissiveIntensity = 0.35 + 0.40 * telT;
        trapLight.color.set('#b8dbff');
        trapLight.position.set(loomTargetX, -HALF + 3.8, loomTargetZ);
        trapLight.intensity = 1.6 + 2.2 * telT;
      } else if (elapsed < impEnd) {
        const impT = clamp01((elapsed - telEnd) / Math.max(0.1, impEnd - telEnd));
        const constrict = smooth01(impT / 0.45);
        loomTension = lerp(0.45, 1.0, constrict);
        spread = lerp(3.8, 0.12, constrict);
        vibAmp = 0.015 * (1 - constrict);
        wireMat.emissiveIntensity = 0.35 + 1.40 * constrict;
        trapLight.color.set(constrict > 0.7 ? '#ff3830' : '#d6ebff');
        trapLight.position.set(loomTargetX, -HALF + 3.3, loomTargetZ);
        trapLight.intensity = 4.2 + 3.4 * constrict;
      } else {
        const aft = elapsed - impEnd;
        const relaxT = smooth01(aft / 1.5);
        loomTension = lerp(1.0, 0.22, relaxT);
        spread = lerp(0.12, 1.35, relaxT);
        wireMat.emissiveIntensity = lerp(1.40, 0.30, relaxT);
        trapLight.color.set('#80a6cc');
        trapLight.position.set(loomTargetX, -HALF + 2.6, loomTargetZ);
        trapLight.intensity = Math.max(0.25, 2.2 * Math.exp(-aft * 0.8));
      }

      for (let i = 0; i < 10; i++) {
        const frac = i / 9 - 0.5;
        const vib = Math.sin(elapsed * 55 + i * 1.3) * vibAmp;
        const wy = -HALF + 1.1 + (i / 9) * 4.4 + vib;
        const wz = Math.max(-bound, Math.min(bound, loomTargetZ + frac * spread * 2));
        const wx = Math.max(-bound, Math.min(bound, loomTargetX + frac * spread * 2));
        loomWiresX[i].position.set(0, wy, wz);
        loomWiresZ[i].position.set(wx, wy + 0.14, 0);
      }
      return true;
    }

    if (type === 'steam-autoclave') {
      const bound = HALF - 0.35;
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        steamPressure = 0.45 * telT;
        steamPointsMat.opacity = 0.42 * telT;
        hazeMat.opacity = 0.14 * telT;
        trapLight.color.set('#ffcf9e');
        trapLight.position.set(0, -HALF + 3.6, 0);
        trapLight.intensity = 1.6 + 2.4 * telT;
        for (let i = 0; i < STEAM_PARTICLE_COUNT; i++) {
          const p = steamSeeds[i];
          const jet = ((elapsed * p.speed * 1.4 + p.phase) % 1) * (HALF * 0.9) * telT;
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
        steamPressure = lerp(0.45, 1.0, smooth01(impT / 0.35));
        steamPointsMat.opacity = 0.84;
        hazeMat.opacity = 0.44 * steamPressure;
        trapLight.color.set('#fff1de');
        trapLight.position.set(0, 0, 0);
        trapLight.intensity = 3.8 + 2.6 * steamPressure;
        for (let i = 0; i < STEAM_PARTICLE_COUNT; i++) {
          const p = steamSeeds[i];
          const ang = p.phase + elapsed * p.speed * 1.8;
          const rad = p.swirlR * (0.55 + 0.45 * Math.sin(elapsed * 2.1 + p.phase));
          steamPos[i * 3] = Math.max(-bound, Math.min(bound, Math.cos(ang) * rad));
          steamPos[i * 3 + 1] = Math.max(-HALF + 0.4, Math.min(HALF - 0.4, p.heightOffset * 1.65 + Math.sin(elapsed * 2.4 + p.phase) * 1.8));
          steamPos[i * 3 + 2] = Math.max(-bound, Math.min(bound, Math.sin(ang) * rad));
        }
      } else {
        const aft = elapsed - impEnd;
        const ventT = smooth01(aft / 2.0);
        steamPressure = lerp(1.0, 0.14, ventT);
        steamPointsMat.opacity = lerp(0.84, 0.24, ventT);
        hazeMat.opacity = 0.44 * (1 - ventT * 0.85);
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
      steamPosAttr.needsUpdate = true;
      return true;
    }

    if (type === 'induction-furnace') {
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        kilnHeat = 0.48 * telT;
        coilMat.emissive.setRGB(1.0, 0.14 + 0.16 * telT, 0.02);
        coilMat.emissiveIntensity = 2.6 * telT;
        irShellMat.opacity = 0.10 * telT;
        kilnCharMat.opacity = 0;
        trapLight.color.set('#ff3410');
        trapLight.position.set(0, 0.4, 0);
        trapLight.intensity = 1.6 + 2.8 * telT;
      } else if (elapsed < impEnd) {
        const impT = clamp01((elapsed - telEnd) / Math.max(0.1, impEnd - telEnd));
        kilnHeat = lerp(0.48, 1.0, smooth01(impT / 0.35));
        const pulse = 0.92 + 0.08 * Math.sin(elapsed * 48);
        coilMat.emissive.setRGB(1.0, lerp(0.30, 0.68, kilnHeat), lerp(0.04, 0.18, kilnHeat));
        coilMat.emissiveIntensity = (4.8 + 1.8 * kilnHeat) * pulse;
        irShellMat.opacity = 0.30 * kilnHeat * pulse;
        kilnCharMat.opacity = lerp(0, 0.72, smooth01(impT / 0.8));
        trapLight.color.set('#ff7224');
        trapLight.position.set(0, 0, 0);
        trapLight.intensity = 5.4 + 2.6 * kilnHeat;
      } else {
        const aft = elapsed - impEnd;
        const coolT = smooth01(aft / 2.2);
        kilnHeat = lerp(1.0, 0.22, coolT);
        coilMat.emissive.setRGB(1.0, lerp(0.68, 0.12, coolT), lerp(0.18, 0.02, coolT));
        coilMat.emissiveIntensity = lerp(5.2, 0.95, coolT);
        irShellMat.opacity = 0.24 * (1 - coolT);
        kilnCharMat.opacity = 0.72;
        trapLight.color.set('#b82408');
        trapLight.position.set(0, 0, 0);
        trapLight.intensity = Math.max(0.35, 3.0 * Math.exp(-aft * 0.7));
      }
      return true;
    }

    if (type === 'floor-maw') {
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        mawAperture = 0.38 * telT;
        augerOuter.rotation.y = elapsed * 2.2;
        augerInner.rotation.y = -elapsed * 2.8;
        mawSparkMat.opacity = 0.22 * telT;
        trapLight.color.set('#ff8828');
        trapLight.position.set(mawTargetX, -HALF + 1.2, mawTargetZ);
        trapLight.intensity = 1.4 + 2.2 * telT;
      } else if (elapsed < impEnd) {
        const impT = clamp01((elapsed - telEnd) / Math.max(0.1, impEnd - telEnd));
        mawAperture = lerp(0.38, 1.0, smooth01(impT / 0.25));
        augerOuter.rotation.y = elapsed * 8.5;
        augerInner.rotation.y = -elapsed * 10.4;
        mawSparkMat.opacity = 0.92;
        trapLight.color.set(Math.sin(elapsed * 28) > 0 ? '#ff6420' : '#ff2214');
        trapLight.position.set(mawTargetX, -HALF + 1.4, mawTargetZ);
        trapLight.intensity = 4.5 + 3.4 * Math.sin(elapsed * 22);
      } else {
        const aft = elapsed - impEnd;
        const sealT = smooth01(aft / 1.8);
        mawAperture = lerp(1.0, 0.06, sealT);
        augerOuter.rotation.y = impEnd * 8.5 + (1 - sealT) * 2.5;
        augerInner.rotation.y = -impEnd * 10.4 - (1 - sealT) * 3.0;
        mawSparkMat.opacity = 0.92 * (1 - sealT);
        trapLight.color.set('#8f3412');
        trapLight.position.set(mawTargetX, -HALF + 0.9, mawTargetZ);
        trapLight.intensity = Math.max(0.20, 2.2 * Math.exp(-aft * 0.9));
      }

      for (const plate of irisPlates) {
        plate.position.x = lerp(1.25, 3.05, mawAperture);
        plate.position.y = lerp(0.045, -0.35, mawAperture);
        plate.rotation.z = -0.38 * mawAperture;
      }
      for (let i = 0; i < MAW_SPARK_COUNT; i++) {
        const p = mawSparkSeeds[i];
        const phase = ((elapsed * p.speed + p.phase) % 1.0);
        const rad = p.rad + phase * 1.45 * mawAperture;
        const ang = p.ang + elapsed * ((i & 1) ? 4.5 : -4.5);
        mawSparkPos[i * 3] = Math.cos(ang) * rad;
        mawSparkPos[i * 3 + 1] = 0.12 + Math.sin(phase * Math.PI) * 2.4 * mawAperture;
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
    isPendulumVisible: () => pendulumGroup.visible,
    getPendulumSwingAngle: () => pendulumSwingAngle,
    vortexShardCount: SHARD_COUNT,
    isVortexVisible: () => vortexGroup.visible,
    getVortexIntensity: () => vortexIntensity,
    loomWireCount: LOOM_WIRE_COUNT,
    isLoomVisible: () => loomGroup.visible,
    getLoomTension: () => loomTension,
    isSteamVisible: () => steamGroup.visible,
    getSteamPressure: () => steamPressure,
    kilnCoilCount: KILN_COIL_COUNT,
    isKilnVisible: () => kilnGroup.visible,
    getKilnHeat: () => kilnHeat,
    mawPlateCount: MAW_PLATE_COUNT,
    isMawVisible: () => mawGroup.visible,
    getMawAperture: () => mawAperture
  };
}
