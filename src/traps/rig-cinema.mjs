import { HALF, clamp01, lerp, smooth01 } from './shared.mjs';

export function createCinemaTraps(T, { root, trapLight, maps }) {
  const { puffMap, dropletSpriteMap } = maps ?? {};

  let lcg = 0x73c91a45;
  const nextRand = () => {
    lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0;
    return lcg / 0xffffffff;
  };

  // P23-01: SUBMERSION FLOOD LOCK ('flood-chamber')
  const FLOOD_BUBBLE_COUNT = 120;
  const floodGroup = new T.Group();
  floodGroup.visible = false;

  const sluiceMat = new T.MeshStandardMaterial({
    color: '#1b272e',
    metalness: 0.82,
    roughness: 0.36
  });
  const sluiceGeoX = new T.BoxGeometry(0.16, 1.35, 3.6);
  const sluiceGeoZ = new T.BoxGeometry(3.6, 1.35, 0.16);
  for (const sgn of [-1, 1]) {
    const sx = new T.Mesh(sluiceGeoX, sluiceMat);
    sx.position.set(sgn * (HALF - 0.10), -HALF + 1.1, 0);
    const sz = new T.Mesh(sluiceGeoZ, sluiceMat);
    sz.position.set(0, -HALF + 1.1, sgn * (HALF - 0.10));
    floodGroup.add(sx, sz);
  }

  const waterSurfaceMat = new T.MeshStandardMaterial({
    color: '#1c7c92',
    metalness: 0.25,
    roughness: 0.12,
    transparent: true,
    opacity: 0.76,
    emissive: '#104c5c',
    emissiveIntensity: 0.45,
    side: T.DoubleSide
  });
  const waterSurface = new T.Mesh(new T.PlaneGeometry(HALF * 1.96, HALF * 1.96), waterSurfaceMat);
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.set(0, -HALF + 0.04, 0);
  floodGroup.add(waterSurface);

  const waterVolumeMat = new T.MeshBasicMaterial({
    color: '#0c3f4d',
    transparent: true,
    opacity: 0.36,
    side: T.DoubleSide,
    depthWrite: false
  });
  const waterVolume = new T.Mesh(new T.BoxGeometry(HALF * 1.96, 1, HALF * 1.96), waterVolumeMat);
  waterVolume.position.set(0, -HALF + 0.5, 0);
  floodGroup.add(waterVolume);

  const bubblePos = new Float32Array(FLOOD_BUBBLE_COUNT * 3);
  const bubbleGeo = new T.BufferGeometry();
  const bubblePosAttr = new T.BufferAttribute(bubblePos, 3);
  bubbleGeo.setAttribute('position', bubblePosAttr);
  const bubbleMat = new T.PointsMaterial({
    color: '#c4f6ff',
    map: puffMap || null,
    size: 0.34,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const bubblePoints = new T.Points(bubbleGeo, bubbleMat);
  floodGroup.add(bubblePoints);

  const bubbleSeeds = [];
  for (let i = 0; i < FLOOD_BUBBLE_COUNT; i++) {
    bubbleSeeds.push({
      x: (nextRand() - 0.5) * (HALF * 1.75),
      z: (nextRand() - 0.5) * (HALF * 1.75),
      speed: 0.55 + nextRand() * 0.95,
      phase: nextRand(),
      wobble: 1.5 + nextRand() * 2.5
    });
  }

  const drainSheenMat = new T.MeshStandardMaterial({
    color: '#123e4a',
    metalness: 0.72,
    roughness: 0.08,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const drainSheen = new T.Mesh(new T.PlaneGeometry(HALF * 1.92, HALF * 1.92), drainSheenMat);
  drainSheen.rotation.x = -Math.PI / 2;
  drainSheen.position.set(0, -HALF + 0.02, 0);
  floodGroup.add(drainSheen);

  root.add(floodGroup);

  let floodLevel = 0;

  // P23-02: SILVER SENTINEL DRILL SPHERE ('sentinel-sphere')
  const SPHERE_SPRAY_COUNT = 96;
  const sphereGroup = new T.Group();
  sphereGroup.visible = false;

  const orbGroup = new T.Group();
  const chromeMat = new T.MeshStandardMaterial({
    color: '#e8eef5',
    metalness: 0.98,
    roughness: 0.04,
    emissive: '#1e2c3a',
    emissiveIntensity: 0.25
  });
  const seamMat = new T.MeshStandardMaterial({
    color: '#161a20',
    metalness: 0.75,
    roughness: 0.35
  });
  const orbBody = new T.Mesh(new T.SphereGeometry(0.42, 20, 16), chromeMat);
  const orbSeam = new T.Mesh(new T.TorusGeometry(0.425, 0.018, 6, 24), seamMat);
  orbSeam.rotation.x = Math.PI / 2;
  orbGroup.add(orbBody, orbSeam);

  const prongGeo = new T.ConeGeometry(0.045, 0.36, 6);
  const prongL = new T.Mesh(prongGeo, chromeMat);
  prongL.rotation.x = Math.PI / 2;
  prongL.position.set(-0.14, 0, 0.42);
  const prongR = new T.Mesh(prongGeo, chromeMat);
  prongR.rotation.x = Math.PI / 2;
  prongR.position.set(0.14, 0, 0.42);
  const drillBit = new T.Mesh(new T.ConeGeometry(0.08, 0.42, 6), chromeMat);
  drillBit.rotation.x = Math.PI / 2;
  drillBit.position.set(0, 0, 0.34);
  const exhaustNozzle = new T.Mesh(new T.CylinderGeometry(0.06, 0.09, 0.18, 8), seamMat);
  exhaustNozzle.rotation.x = Math.PI / 2;
  exhaustNozzle.position.set(0, 0, -0.44);
  orbGroup.add(prongL, prongR, drillBit, exhaustNozzle);
  sphereGroup.add(orbGroup);

  const sphereSprayPos = new Float32Array(SPHERE_SPRAY_COUNT * 3);
  const sphereSprayGeo = new T.BufferGeometry();
  const sphereSprayAttr = new T.BufferAttribute(sphereSprayPos, 3);
  sphereSprayGeo.setAttribute('position', sphereSprayAttr);
  const sphereSprayMat = new T.PointsMaterial({
    color: '#a80c12',
    map: dropletSpriteMap || puffMap || null,
    size: 0.36,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const sphereSpray = new T.Points(sphereSprayGeo, sphereSprayMat);
  sphereGroup.add(sphereSpray);

  const sphereSpraySeeds = [];
  for (let i = 0; i < SPHERE_SPRAY_COUNT; i++) {
    sphereSpraySeeds.push({
      speed: 3.2 + nextRand() * 4.4,
      spreadX: (nextRand() - 0.5) * 0.65,
      spreadY: (nextRand() - 0.5) * 0.45 + 0.15,
      phase: nextRand()
    });
  }

  const puddleMat = new T.MeshBasicMaterial({
    color: '#520609',
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const spherePuddle = new T.Mesh(new T.CircleGeometry(2.1, 18), puddleMat);
  spherePuddle.rotation.x = -Math.PI / 2;
  spherePuddle.position.set(0, -HALF + 0.022, 0);
  sphereGroup.add(spherePuddle);

  root.add(sphereGroup);

  let sphereTargetX = 0;
  let sphereTargetZ = 0;
  let sphereTargetYaw = 0;
  let sphereLatched = false;
  let sphereSprayIntensity = 0;

  // P23-03: CHERENKOV RADIATION PURGE ('gamma-pulse')
  const GAMMA_SPARK_COUNT = 140;
  const gammaGroup = new T.Group();
  gammaGroup.visible = false;

  const coreMat = new T.MeshStandardMaterial({
    color: '#6ce0ff',
    metalness: 0.25,
    roughness: 0.12,
    emissive: new T.Color('#1888ff'),
    emissiveIntensity: 0
  });
  const gammaCore = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 7.6, 16), coreMat);
  gammaCore.position.set(0, -HALF + 4.2, 0);
  gammaGroup.add(gammaCore);

  const gammaRings = [];
  const gammaRingGeo = new T.TorusGeometry(0.95, 0.06, 8, 24);
  for (let i = 0; i < 3; i++) {
    const ring = new T.Mesh(gammaRingGeo, seamMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, -HALF + 2.0 + i * 2.2, 0);
    gammaGroup.add(ring);
    gammaRings.push(ring);
  }

  const leadMat = new T.MeshStandardMaterial({
    color: '#1f2228',
    metalness: 0.82,
    roughness: 0.42
  });
  const gammaShutters = [];
  const shutterGeo = new T.BoxGeometry(1.15, 7.8, 0.22);
  for (let i = 0; i < 4; i++) {
    const sh = new T.Mesh(shutterGeo, leadMat);
    const a = (i / 4) * Math.PI * 2;
    sh.rotation.y = a;
    sh.position.set(Math.sin(a) * 0.85, -HALF + 4.2, Math.cos(a) * 0.85);
    gammaGroup.add(sh);
    gammaShutters.push({ mesh: sh, ang: a });
  }

  const gammaShellMat = new T.MeshBasicMaterial({
    color: '#1e8cff',
    transparent: true,
    opacity: 0,
    side: T.BackSide,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const gammaShell = new T.Mesh(new T.BoxGeometry(HALF * 1.92, HALF * 1.92, HALF * 1.92), gammaShellMat);
  gammaGroup.add(gammaShell);

  const gammaSparkPos = new Float32Array(GAMMA_SPARK_COUNT * 3);
  const gammaSparkGeo = new T.BufferGeometry();
  const gammaSparkAttr = new T.BufferAttribute(gammaSparkPos, 3);
  gammaSparkGeo.setAttribute('position', gammaSparkAttr);
  const gammaSparkMat = new T.PointsMaterial({
    color: '#9ee8ff',
    map: puffMap || null,
    size: 0.28,
    blending: T.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const gammaSparks = new T.Points(gammaSparkGeo, gammaSparkMat);
  gammaGroup.add(gammaSparks);

  const gammaSeeds = [];
  for (let i = 0; i < GAMMA_SPARK_COUNT; i++) {
    gammaSeeds.push({
      x: (nextRand() - 0.5) * (HALF * 1.8),
      y: -HALF + 0.4 + nextRand() * (HALF * 1.8),
      z: (nextRand() - 0.5) * (HALF * 1.8),
      speed: 2.2 + nextRand() * 3.8,
      phase: nextRand() * Math.PI * 2
    });
  }

  root.add(gammaGroup);

  let gammaDose = 0;

  // P23-04: BOTTOMLESS SHAFT DROP ('abyss-drop')
  const ABYSS_BOLT_COUNT = 4;
  const ABYSS_STREAK_COUNT = 80;
  const abyssGroup = new T.Group();
  abyssGroup.visible = false;

  const boltGeo = new T.CylinderGeometry(0.18, 0.18, 0.45, 8);
  const abyssBolts = [];
  const boltOffset = HALF - 0.8;
  for (const [bx, bz] of [[-boltOffset, -boltOffset], [boltOffset, -boltOffset], [-boltOffset, boltOffset], [boltOffset, boltOffset]]) {
    const bolt = new T.Mesh(boltGeo, chromeMat);
    bolt.position.set(bx, -HALF + 0.18, bz);
    abyssGroup.add(bolt);
    abyssBolts.push({ mesh: bolt, x: bx, z: bz });
  }

  const abyssSlab = new T.Mesh(new T.BoxGeometry(HALF * 1.86, 0.24, HALF * 1.86), sluiceMat);
  abyssSlab.position.set(0, -HALF + 0.08, 0);
  abyssGroup.add(abyssSlab);

  const shaftMat = new T.MeshBasicMaterial({
    color: '#030406',
    side: T.BackSide
  });
  const shaftWall = new T.Mesh(new T.BoxGeometry(HALF * 1.92, 56, HALF * 1.92), shaftMat);
  shaftWall.position.set(0, -HALF - 28, 0);
  abyssGroup.add(shaftWall);

  const ribMat = new T.MeshBasicMaterial({
    color: '#1b3042',
    transparent: true,
    opacity: 0.72
  });
  const shaftRibs = [];
  const ribGeoX = new T.BoxGeometry(HALF * 1.88, 0.16, 0.22);
  const ribGeoZ = new T.BoxGeometry(0.22, 0.16, HALF * 1.88);
  for (let i = 0; i < 10; i++) {
    const rib = new T.Group();
    for (const sgn of [-1, 1]) {
      const rx = new T.Mesh(ribGeoX, ribMat);
      rx.position.z = sgn * (HALF - 0.16);
      const rz = new T.Mesh(ribGeoZ, ribMat);
      rz.position.x = sgn * (HALF - 0.16);
      rib.add(rx, rz);
    }
    rib.position.y = -HALF - 2.5 - i * 5.2;
    abyssGroup.add(rib);
    shaftRibs.push(rib);
  }

  const abyssStreakPos = new Float32Array(ABYSS_STREAK_COUNT * 3);
  const abyssStreakGeo = new T.BufferGeometry();
  const abyssStreakAttr = new T.BufferAttribute(abyssStreakPos, 3);
  abyssStreakGeo.setAttribute('position', abyssStreakAttr);
  const abyssStreakMat = new T.PointsMaterial({
    color: '#8fb8d8',
    map: puffMap || null,
    size: 0.30,
    blending: T.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const abyssStreaks = new T.Points(abyssStreakGeo, abyssStreakMat);
  abyssGroup.add(abyssStreaks);

  const abyssStreakSeeds = [];
  for (let i = 0; i < ABYSS_STREAK_COUNT; i++) {
    abyssStreakSeeds.push({
      x: (nextRand() - 0.5) * (HALF * 1.65),
      z: (nextRand() - 0.5) * (HALF * 1.65),
      speed: 1.4 + nextRand() * 1.8,
      phase: nextRand()
    });
  }

  root.add(abyssGroup);

  let abyssDropDepth = 0;

  // P23-05: AUTOMATED .50-CAL TURRETS ('sentry-turrets')
  const TURRET_POD_COUNT = 2;
  const CASING_COUNT = 72;
  const turretDummy = new T.Object3D();
  const turretAimPos = new T.Vector3();
  const turretGroup = new T.Group();
  turretGroup.visible = false;

  const laserMat = new T.MeshBasicMaterial({
    color: '#ff2218',
    transparent: true,
    opacity: 0.82,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const tracerMat = new T.MeshBasicMaterial({
    color: '#ffe488',
    transparent: true,
    opacity: 0.92,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const flashMat = new T.MeshBasicMaterial({
    color: '#fff0a8',
    transparent: true,
    opacity: 0.95,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const brassMat = new T.MeshStandardMaterial({
    color: '#d4a842',
    metalness: 0.92,
    roughness: 0.22
  });

  const turretPods = [];
  const podCoords = [
    [-HALF + 1.15, HALF - 0.85, -HALF + 1.15],
    [HALF - 1.15, HALF - 0.85, HALF - 1.15]
  ];
  for (const [px, py, pz] of podCoords) {
    const mount = new T.Group();
    mount.position.set(px, py, pz);
    const housing = new T.Mesh(new T.CylinderGeometry(0.42, 0.52, 0.72, 10), leadMat);
    housing.position.y = 0.45;
    mount.add(housing);

    const swivel = new T.Group();
    const receiver = new T.Mesh(new T.BoxGeometry(0.48, 0.36, 0.78), seamMat);
    const barrel = new T.Mesh(new T.CylinderGeometry(0.06, 0.075, 2.2, 8), chromeMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, 1.1);
    const laser = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 1, 6), laserMat);
    laser.rotation.x = Math.PI / 2;
    const tracer = new T.Mesh(new T.CylinderGeometry(0.032, 0.032, 1, 6), tracerMat);
    tracer.rotation.x = Math.PI / 2;
    tracer.visible = false;
    const flash = new T.Mesh(new T.SphereGeometry(0.28, 8, 8), flashMat);
    flash.position.set(0, 0, 2.25);
    flash.visible = false;

    swivel.add(receiver, barrel, laser, tracer, flash);
    mount.add(swivel);
    turretGroup.add(mount);
    turretPods.push({ mount, swivel, laser, tracer, flash, x: px, y: py, z: pz });
  }

  const casingGeo = new T.CylinderGeometry(0.028, 0.028, 0.14, 6);
  const casingsMesh = new T.InstancedMesh(casingGeo, brassMat, CASING_COUNT);
  casingsMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  turretGroup.add(casingsMesh);

  const casingSeeds = [];
  for (let i = 0; i < CASING_COUNT; i++) {
    const pod = turretPods[i % TURRET_POD_COUNT];
    const sideSign = i % 2 === 0 ? 1 : -1;
    casingSeeds.push({
      podIdx: i % TURRET_POD_COUNT,
      fireAt: (i / CASING_COUNT) * 2.4,
      rx: Math.max(-HALF + 0.4, Math.min(HALF - 0.4, pod.x + sideSign * (0.4 + nextRand() * 2.8))),
      rz: Math.max(-HALF + 0.4, Math.min(HALF - 0.4, pod.z + (nextRand() - 0.5) * 3.2)),
      rotX: Math.PI / 2 + (nextRand() - 0.5) * 0.2,
      rotY: nextRand() * Math.PI * 2
    });
  }
  root.add(turretGroup);

  let turretTargetX = 0;
  let turretTargetZ = 0;
  let turretFiring = false;
  let turretRoundsFired = 0;

  // P23-06: HYPERBARIC BLOAT DART ('hemorrhage-dart')
  const DART_SPLAT_COUNT = 160;
  const dartGroup = new T.Group();
  dartGroup.visible = false;

  const portMat = new T.MeshStandardMaterial({
    color: '#9e7c3e',
    metalness: 0.85,
    roughness: 0.28
  });
  const wallPort = new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 0.14, 10), portMat);
  wallPort.rotation.x = Math.PI / 2;
  wallPort.position.set(0, -HALF + 4.4, -HALF + 0.08);
  dartGroup.add(wallPort);

  const dartMesh = new T.Group();
  const dartBody = new T.Mesh(new T.CylinderGeometry(0.03, 0.045, 0.55, 8), seamMat);
  dartBody.rotation.x = Math.PI / 2;
  const dartNeedle = new T.Mesh(new T.ConeGeometry(0.025, 0.22, 6), chromeMat);
  dartNeedle.rotation.x = Math.PI / 2;
  dartNeedle.position.z = 0.34;
  dartMesh.add(dartBody, dartNeedle);
  dartGroup.add(dartMesh);

  const dartSplatPos = new Float32Array(DART_SPLAT_COUNT * 3);
  const dartSplatGeo = new T.BufferGeometry();
  const dartSplatAttr = new T.BufferAttribute(dartSplatPos, 3);
  dartSplatGeo.setAttribute('position', dartSplatAttr);
  const dartSplatMat = new T.PointsMaterial({
    color: '#a80810',
    map: dropletSpriteMap || puffMap || null,
    size: 0.52,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const dartSplatPoints = new T.Points(dartSplatGeo, dartSplatMat);
  dartGroup.add(dartSplatPoints);

  const dartSplatSeeds = [];
  for (let i = 0; i < DART_SPLAT_COUNT; i++) {
    const phi = Math.acos(1 - 2 * nextRand());
    const theta = nextRand() * Math.PI * 2;
    const speed = 3.2 + nextRand() * 6.5;
    dartSplatSeeds.push({
      vx: Math.sin(phi) * Math.cos(theta) * speed,
      vy: Math.abs(Math.cos(phi)) * speed * 0.85 + 1.4,
      vz: Math.sin(phi) * Math.sin(theta) * speed
    });
  }

  const dartPuddleMat = new T.MeshBasicMaterial({
    color: '#5c0508',
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const dartPuddle = new T.Mesh(new T.CircleGeometry(3.6, 20), dartPuddleMat);
  dartPuddle.rotation.x = -Math.PI / 2;
  dartPuddle.position.set(0, -HALF + 0.024, 0);
  dartGroup.add(dartPuddle);

  root.add(dartGroup);

  let dartTargetX = 0;
  let dartTargetZ = 0;
  let dartBloat = 0;
  let dartBurst = false;

  function reset() {
    floodGroup.visible = false;
    floodLevel = 0;
    waterSurface.position.y = -HALF + 0.04;
    waterVolume.scale.y = 0.01;
    waterVolume.position.y = -HALF + 0.005;
    bubbleMat.opacity = 0;
    drainSheenMat.opacity = 0;

    sphereGroup.visible = false;
    sphereTargetX = 0;
    sphereTargetZ = 0;
    sphereTargetYaw = 0;
    sphereLatched = false;
    sphereSprayIntensity = 0;
    orbGroup.position.set(0, 0, 0);
    orbGroup.rotation.set(0, 0, 0);
    prongL.position.set(-0.14, 0, 0.42);
    prongR.position.set(0.14, 0, 0.42);
    drillBit.position.set(0, 0, 0.34);
    sphereSprayMat.opacity = 0;
    puddleMat.opacity = 0;
    spherePuddle.position.set(0, -HALF + 0.022, 0);

    gammaGroup.visible = false;
    gammaDose = 0;
    coreMat.emissiveIntensity = 0;
    gammaShellMat.opacity = 0;
    gammaSparkMat.opacity = 0;
    for (const s of gammaShutters) {
      s.mesh.position.set(Math.sin(s.ang) * 0.85, -HALF + 4.2, Math.cos(s.ang) * 0.85);
    }

    abyssGroup.visible = false;
    abyssDropDepth = 0;
    abyssSlab.position.set(0, -HALF + 0.08, 0);
    abyssSlab.rotation.set(0, 0, 0);
    abyssStreakMat.opacity = 0;
    for (const b of abyssBolts) {
      b.mesh.position.set(b.x, -HALF + 0.18, b.z);
    }

    turretGroup.visible = false;
    turretTargetX = 0;
    turretTargetZ = 0;
    turretFiring = false;
    turretRoundsFired = 0;
    laserMat.opacity = 0.82;
    for (const p of turretPods) {
      p.mount.position.set(p.x, p.y, p.z);
      p.swivel.rotation.set(0, 0, 0);
      p.laser.visible = false;
      p.tracer.visible = false;
      p.flash.visible = false;
    }

    dartGroup.visible = false;
    dartTargetX = 0;
    dartTargetZ = 0;
    dartBloat = 0;
    dartBurst = false;
    dartMesh.visible = true;
    dartMesh.position.set(0, -HALF + 4.4, -HALF + 0.2);
    dartSplatMat.opacity = 0;
    dartPuddleMat.opacity = 0;
    dartPuddle.position.set(0, -HALF + 0.024, 0);
    dartPuddle.scale.setScalar(1);
  }

  function setTargetPose(type, x, z, yaw = 0) {
    if (type === 'sentinel-sphere') {
      sphereTargetX = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(x) ? x : 0));
      sphereTargetZ = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(z) ? z : 0));
      sphereTargetYaw = Number.isFinite(yaw) ? yaw : 0;
      spherePuddle.position.set(sphereTargetX, -HALF + 0.022, sphereTargetZ);
      return;
    }
    if (type === 'sentry-turrets') {
      turretTargetX = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(x) ? x : 0));
      turretTargetZ = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(z) ? z : 0));
      return;
    }
    if (type === 'hemorrhage-dart') {
      dartTargetX = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(x) ? x : 0));
      dartTargetZ = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(z) ? z : 0));
      dartPuddle.position.set(dartTargetX, -HALF + 0.024, dartTargetZ);
    }
  }

  function trigger(type) {
    if (type === 'flood-chamber') {
      floodGroup.visible = true;
      return true;
    }
    if (type === 'sentinel-sphere') {
      sphereGroup.visible = true;
      spherePuddle.position.set(sphereTargetX, -HALF + 0.022, sphereTargetZ);
      return true;
    }
    if (type === 'gamma-pulse') {
      gammaGroup.visible = true;
      return true;
    }
    if (type === 'abyss-drop') {
      abyssGroup.visible = true;
      return true;
    }
    if (type === 'sentry-turrets') {
      turretGroup.visible = true;
      return true;
    }
    if (type === 'hemorrhage-dart') {
      dartGroup.visible = true;
      dartPuddle.position.set(dartTargetX, -HALF + 0.024, dartTargetZ);
      return true;
    }
    return false;
  }

  function update(type, elapsed, telEnd, impEnd) {
    if (type === 'flood-chamber') {
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        floodLevel = 0.42 * telT;
        bubbleMat.opacity = 0.45 * telT;
        drainSheenMat.opacity = 0;
        trapLight.color.set('#1ea8bd');
        trapLight.position.set(0, -HALF + 2.8, 0);
        trapLight.intensity = 1.6 + 2.2 * telT;
      } else if (elapsed < impEnd) {
        const impT = clamp01((elapsed - telEnd) / Math.max(0.1, impEnd - telEnd));
        floodLevel = lerp(0.42, 0.96, smooth01(impT / 0.45));
        bubbleMat.opacity = 0.74;
        drainSheenMat.opacity = 0.30;
        trapLight.color.set('#1eb8cc');
        trapLight.position.set(Math.sin(elapsed * 2.1) * 1.6, 0.6, Math.cos(elapsed * 1.8) * 1.6);
        trapLight.intensity = 4.2 + 1.8 * Math.sin(elapsed * 7.5);
      } else {
        const aft = elapsed - impEnd;
        const drainT = smooth01(aft / 2.2);
        floodLevel = lerp(0.96, 0.02, drainT);
        bubbleMat.opacity = 0.74 * (1 - drainT);
        drainSheenMat.opacity = 0.52;
        trapLight.color.set('#146a7d');
        trapLight.position.set(0, -HALF + 1.8, 0);
        trapLight.intensity = Math.max(0.30, 2.2 * Math.exp(-aft * 0.75));
      }

      const depth = Math.max(0.02, floodLevel * (HALF * 1.92));
      const surfaceY = -HALF + 0.04 + depth;
      waterSurface.position.y = surfaceY + Math.sin(elapsed * 3.4) * 0.05;
      waterSurfaceMat.emissiveIntensity = 0.42 + 0.16 * Math.sin(elapsed * 4.8);
      waterVolume.scale.y = depth;
      waterVolume.position.y = -HALF + depth * 0.5;

      for (let i = 0; i < FLOOD_BUBBLE_COUNT; i++) {
        const p = bubbleSeeds[i];
        const frac = ((elapsed * p.speed + p.phase) % 1.0);
        bubblePos[i * 3] = p.x + Math.sin(elapsed * p.wobble + i) * 0.18;
        bubblePos[i * 3 + 1] = -HALF + 0.08 + frac * Math.max(0.1, depth - 0.1);
        bubblePos[i * 3 + 2] = p.z + Math.cos(elapsed * p.wobble + i) * 0.18;
      }
      bubblePosAttr.needsUpdate = true;
      return true;
    }

    if (type === 'sentinel-sphere') {
      const bound = HALF - 0.4;
      const headX = sphereTargetX;
      const headY = -HALF + 5.15;
      const headZ = sphereTargetZ;
      const fwdX = Math.sin(sphereTargetYaw);
      const fwdZ = Math.cos(sphereTargetYaw);

      if (elapsed < telEnd) {
        sphereLatched = false;
        sphereSprayIntensity = 0;
        const ox = Math.sin(elapsed * 3.1) * 4.4;
        const oy = -HALF + 4.8 + Math.sin(elapsed * 6.2) * 1.4;
        const oz = Math.cos(elapsed * 1.55) * 4.1;
        orbGroup.position.set(ox, oy, oz);
        orbGroup.rotation.set(0, Math.atan2(headX - ox, headZ - oz), 0);
        prongL.position.z = 0.30;
        prongR.position.z = 0.30;
        drillBit.position.z = 0.18;
        sphereSprayMat.opacity = 0;
        puddleMat.opacity = 0;
        trapLight.color.set('#cce6ff');
        trapLight.position.set(ox, oy, oz);
        trapLight.intensity = 2.4;
      } else if (elapsed < impEnd) {
        const t = elapsed - telEnd;
        const telOx = Math.sin(telEnd * 3.1) * 4.4;
        const telOy = -HALF + 4.8 + Math.sin(telEnd * 6.2) * 1.4;
        const telOz = Math.cos(telEnd * 1.55) * 4.1;
        const latchX = headX - fwdX * 0.42;
        const latchZ = headZ - fwdZ * 0.42;
        if (t < 0.35) {
          const u = smooth01(t / 0.35);
          sphereLatched = false;
          sphereSprayIntensity = 0;
          orbGroup.position.set(lerp(telOx, latchX, u), lerp(telOy, headY, u), lerp(telOz, latchZ, u));
          orbGroup.rotation.set(0, sphereTargetYaw, 0);
          prongL.position.z = lerp(0.30, 0.50, u);
          prongR.position.z = lerp(0.30, 0.50, u);
          drillBit.position.z = lerp(0.18, 0.46, u);
          sphereSprayMat.opacity = 0;
        } else {
          sphereLatched = true;
          sphereSprayIntensity = smooth01((t - 0.35) / 0.45);
          const jitter = Math.sin(elapsed * 64) * 0.025;
          orbGroup.position.set(latchX + jitter, headY + Math.cos(elapsed * 58) * 0.02, latchZ + jitter);
          orbGroup.rotation.set(0, sphereTargetYaw, 0);
          prongL.position.z = 0.50;
          prongR.position.z = 0.50;
          drillBit.position.z = 0.48;
          drillBit.rotation.y = elapsed * 42;
          sphereSprayMat.opacity = 0.88 * sphereSprayIntensity;
          puddleMat.opacity = 0.72 * sphereSprayIntensity;
          trapLight.color.set('#ff1c24');
          trapLight.position.set(headX, headY + 0.3, headZ);
          trapLight.intensity = 3.8 + 2.4 * Math.sin(elapsed * 26);

          const nozX = orbGroup.position.x - fwdX * 0.48;
          const nozZ = orbGroup.position.z - fwdZ * 0.48;
          for (let i = 0; i < SPHERE_SPRAY_COUNT; i++) {
            const p = sphereSpraySeeds[i];
            const frac = ((elapsed * p.speed * 0.45 + p.phase) % 1.0);
            const jetDist = frac * 4.2;
            const px = nozX - fwdX * jetDist + p.spreadX * frac * 1.4;
            const pz = nozZ - fwdZ * jetDist + p.spreadX * frac * 1.4;
            const py = headY + p.spreadY * frac * 1.8 - 4.8 * frac * frac;
            sphereSprayPos[i * 3] = Math.max(-bound, Math.min(bound, px));
            sphereSprayPos[i * 3 + 1] = Math.max(-HALF + 0.05, Math.min(HALF - 0.3, py));
            sphereSprayPos[i * 3 + 2] = Math.max(-bound, Math.min(bound, pz));
          }
          sphereSprayAttr.needsUpdate = true;
        }
      } else {
        const aft = elapsed - impEnd;
        sphereLatched = false;
        sphereSprayIntensity = Math.max(0, 1 - aft / 1.1);
        const orbAng = aft * 1.35;
        const ox = Math.max(-bound, Math.min(bound, headX + Math.cos(orbAng) * 2.2));
        const oz = Math.max(-bound, Math.min(bound, headZ + Math.sin(orbAng) * 2.2));
        const oy = -HALF + 5.2 + Math.sin(aft * 2.4) * 0.25;
        orbGroup.position.set(ox, oy, oz);
        orbGroup.rotation.set(0, -orbAng, 0);
        drillBit.rotation.y = elapsed * 14;
        sphereSprayMat.opacity = 0.88 * sphereSprayIntensity;
        puddleMat.opacity = 0.72;
        trapLight.color.set('#b8d6f0');
        trapLight.position.set(ox, oy, oz);
        trapLight.intensity = Math.max(0.35, 2.2 * Math.exp(-aft * 0.65));
      }
      return true;
    }

    if (type === 'gamma-pulse') {
      let shutterRadius = 0.85;
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        gammaDose = 0.45 * telT;
        shutterRadius = lerp(0.85, 1.85, telT);
        coreMat.emissiveIntensity = 2.8 * telT;
        gammaShellMat.opacity = 0.14 * telT;
        gammaSparkMat.opacity = 0.45 * telT;
        trapLight.color.set('#2894ff');
        trapLight.position.set(0, -HALF + 4.2, 0);
        trapLight.intensity = 1.8 + 2.8 * telT;
      } else if (elapsed < impEnd) {
        const impT = clamp01((elapsed - telEnd) / Math.max(0.1, impEnd - telEnd));
        gammaDose = lerp(0.45, 1.0, smooth01(impT / 0.25));
        shutterRadius = 2.45;
        const pulse = 0.85 + 0.15 * Math.sin(elapsed * 58);
        coreMat.emissiveIntensity = 7.2 * pulse;
        gammaShellMat.opacity = 0.36 * pulse;
        gammaSparkMat.opacity = 0.92;
        trapLight.color.set('#38b6ff');
        trapLight.position.set(0, 0, 0);
        trapLight.intensity = 6.2 + 3.2 * pulse;
      } else {
        const aft = elapsed - impEnd;
        const coolT = smooth01(aft / 2.0);
        gammaDose = lerp(1.0, 0.18, coolT);
        shutterRadius = lerp(2.45, 1.05, coolT);
        coreMat.emissiveIntensity = lerp(6.2, 1.1, coolT);
        gammaShellMat.opacity = 0.26 * (1 - coolT * 0.85);
        gammaSparkMat.opacity = lerp(0.92, 0.22, coolT);
        trapLight.color.set('#1a66c8');
        trapLight.position.set(0, -HALF + 4.2, 0);
        trapLight.intensity = Math.max(0.35, 2.8 * Math.exp(-aft * 0.75));
      }

      for (const s of gammaShutters) {
        s.mesh.position.set(Math.sin(s.ang) * shutterRadius, -HALF + 4.2, Math.cos(s.ang) * shutterRadius);
      }
      for (let i = 0; i < gammaRings.length; i++) {
        gammaRings[i].rotation.z = elapsed * (i % 2 ? 1.4 : -1.4);
      }
      const bound = HALF - 0.35;
      for (let i = 0; i < GAMMA_SPARK_COUNT; i++) {
        const p = gammaSeeds[i];
        gammaSparkPos[i * 3] = Math.max(-bound, Math.min(bound, p.x + Math.sin(elapsed * p.speed + p.phase) * 0.35));
        gammaSparkPos[i * 3 + 1] = Math.max(-HALF + 0.3, Math.min(HALF - 0.3, p.y + Math.cos(elapsed * p.speed * 0.8 + i) * 0.35));
        gammaSparkPos[i * 3 + 2] = Math.max(-bound, Math.min(bound, p.z + Math.cos(elapsed * p.speed + p.phase) * 0.35));
      }
      gammaSparkAttr.needsUpdate = true;
      return true;
    }

    if (type === 'abyss-drop') {
      let ribOffset = 0;
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        abyssDropDepth = 0.06 * telT;
        const thresholds = [0.15, 0.40, 0.65, 0.85];
        for (let i = 0; i < ABYSS_BOLT_COUNT; i++) {
          const popT = smooth01((telT - thresholds[i]) / 0.14);
          abyssBolts[i].mesh.position.y = -HALF + 0.18 + popT * 0.75;
        }
        abyssSlab.position.set(Math.sin(elapsed * 44) * 0.04 * telT, -HALF + 0.08 - abyssDropDepth * 1.2, 0);
        abyssSlab.rotation.x = 0.04 * telT;
        abyssStreakMat.opacity = 0;
        trapLight.color.set('#3874a6');
        trapLight.position.set(0, -HALF + 1.8, 0);
        trapLight.intensity = 1.4 + 1.8 * telT;
      } else if (elapsed < impEnd) {
        const impT = clamp01((elapsed - telEnd) / Math.max(0.1, impEnd - telEnd));
        abyssDropDepth = lerp(0.06, 1.0, smooth01(impT / 0.35));
        for (const b of abyssBolts) b.mesh.position.y = -HALF + 0.93;
        abyssSlab.position.set(0, -HALF + 0.08 - abyssDropDepth * 26, 0);
        abyssSlab.rotation.x = 0.55 * abyssDropDepth;
        ribOffset = ((elapsed - telEnd) * 18) % 5.2;
        abyssStreakMat.opacity = 0.78;
        trapLight.color.set('#2b5c8c');
        trapLight.position.set(0, -HALF + 0.5, 0);
        trapLight.intensity = 3.2;
      } else {
        const aft = elapsed - impEnd;
        const sealT = smooth01(aft / 2.0);
        abyssDropDepth = lerp(1.0, 0, sealT);
        for (const b of abyssBolts) b.mesh.position.y = lerp(-HALF + 0.93, -HALF + 0.18, sealT);
        abyssSlab.position.set(0, -HALF + 0.08 - abyssDropDepth * 26, 0);
        abyssSlab.rotation.x = 0.55 * abyssDropDepth;
        abyssStreakMat.opacity = 0.78 * (1 - sealT);
        trapLight.color.set('#1f3b54');
        trapLight.position.set(0, -HALF + 1.4, 0);
        trapLight.intensity = Math.max(0.25, 2.0 * Math.exp(-aft * 0.85));
      }

      for (let i = 0; i < shaftRibs.length; i++) {
        shaftRibs[i].position.y = -HALF - 2.5 - i * 5.2 + ribOffset;
      }
      for (let i = 0; i < ABYSS_STREAK_COUNT; i++) {
        const p = abyssStreakSeeds[i];
        const frac = ((elapsed * p.speed + p.phase) % 1.0);
        abyssStreakPos[i * 3] = p.x;
        abyssStreakPos[i * 3 + 1] = -HALF - 18 + frac * 30;
        abyssStreakPos[i * 3 + 2] = p.z;
      }
      abyssStreakAttr.needsUpdate = true;
      return true;
    }

    if (type === 'sentry-turrets') {
      const targetY = -HALF + 3.6;
      if (elapsed < telEnd) {
        const telT = smooth01(elapsed / telEnd);
        const drop = smooth01(elapsed / 0.55);
        turretFiring = false;
        turretRoundsFired = 0;
        laserMat.opacity = 0.82;
        const sweep = (1 - telT) * 3.4 * Math.sin(elapsed * 2.8);
        turretAimPos.set(turretTargetX + sweep, targetY, turretTargetZ - sweep * 0.5);
        for (const p of turretPods) {
          p.mount.position.y = lerp(HALF + 0.2, p.y, drop);
          p.swivel.lookAt(turretAimPos);
          const dist = Math.max(1.5, Math.hypot(turretAimPos.x - p.x, turretAimPos.y - p.mount.position.y, turretAimPos.z - p.z));
          p.laser.visible = true;
          p.laser.scale.set(1, dist, 1);
          p.laser.position.set(0, -0.09, dist * 0.5);
          p.tracer.visible = false;
          p.flash.visible = false;
        }
        trapLight.color.set('#ff2218');
        trapLight.position.set(turretTargetX, targetY + 0.5, turretTargetZ);
        trapLight.intensity = 1.6 + 1.8 * telT;
        for (let i = 0; i < CASING_COUNT; i++) {
          turretDummy.position.set(0, -HALF - 4, 0);
          turretDummy.scale.setScalar(0.001);
          turretDummy.updateMatrix();
          casingsMesh.setMatrixAt(i, turretDummy.matrix);
        }
      } else if (elapsed < impEnd) {
        const t = elapsed - telEnd;
        turretFiring = true;
        turretRoundsFired = Math.min(CASING_COUNT, Math.floor(t * 28));
        laserMat.opacity = 0.88;
        turretAimPos.set(turretTargetX, targetY, turretTargetZ);
        const osc = Math.sin(t * 48);
        for (let idx = 0; idx < turretPods.length; idx++) {
          const p = turretPods[idx];
          p.mount.position.y = p.y;
          p.swivel.lookAt(turretAimPos);
          const dist = Math.max(2.6, Math.hypot(turretAimPos.x - p.x, turretAimPos.y - p.y, turretAimPos.z - p.z));
          p.laser.visible = true;
          p.laser.scale.set(1, dist, 1);
          p.laser.position.set(0, -0.09, dist * 0.5);
          const hot = idx === 0 ? osc > 0.1 : osc < -0.1;
          p.tracer.visible = hot;
          const beamLen = Math.max(0.5, dist - 2.2);
          p.tracer.scale.set(1, beamLen, 1);
          p.tracer.position.set(0, 0, 2.2 + beamLen * 0.5);
          p.flash.visible = hot;
        }
        trapLight.color.set('#ffaa44');
        trapLight.position.set(turretTargetX, targetY + 1.2, turretTargetZ);
        trapLight.intensity = Math.abs(osc) > 0.1 ? 6.5 : 2.2;
        for (let i = 0; i < CASING_COUNT; i++) {
          const c = casingSeeds[i];
          if (t < c.fireAt) {
            turretDummy.position.set(0, -HALF - 4, 0);
            turretDummy.scale.setScalar(0.001);
          } else {
            const age = Math.min(1, (t - c.fireAt) / 0.55);
            const pod = turretPods[c.podIdx];
            turretDummy.position.set(lerp(pod.x, c.rx, age), lerp(pod.y - 0.1, -HALF + 0.03, age * age), lerp(pod.z, c.rz, age));
            turretDummy.rotation.set(c.rotX + (1 - age) * 6, c.rotY, 0);
            turretDummy.scale.setScalar(1);
          }
          turretDummy.updateMatrix();
          casingsMesh.setMatrixAt(i, turretDummy.matrix);
        }
      } else {
        const aft = elapsed - impEnd;
        turretFiring = false;
        turretRoundsFired = CASING_COUNT;
        laserMat.opacity = 0.22;
        turretAimPos.set(Math.sin(aft * 0.45) * 3.5, -HALF + 1.2, Math.cos(aft * 0.35) * 3.5);
        for (const p of turretPods) {
          p.mount.position.y = p.y;
          p.swivel.lookAt(turretAimPos);
          const dist = Math.max(2.0, Math.hypot(turretAimPos.x - p.x, turretAimPos.y - p.y, turretAimPos.z - p.z));
          p.laser.visible = true;
          p.laser.scale.set(1, dist, 1);
          p.laser.position.set(0, -0.09, dist * 0.5);
          p.tracer.visible = false;
          p.flash.visible = false;
        }
        for (let i = 0; i < CASING_COUNT; i++) {
          const c = casingSeeds[i];
          turretDummy.position.set(c.rx, -HALF + 0.03, c.rz);
          turretDummy.rotation.set(c.rotX, c.rotY, 0);
          turretDummy.scale.setScalar(1);
          turretDummy.updateMatrix();
          casingsMesh.setMatrixAt(i, turretDummy.matrix);
        }
        trapLight.color.set('#aa2a20');
        trapLight.position.set(0, 2.2, 0);
        trapLight.intensity = Math.max(0.25, 2.0 * Math.exp(-aft * 0.8));
      }
      casingsMesh.instanceMatrix.needsUpdate = true;
      return true;
    }

    if (type === 'hemorrhage-dart') {
      const bound = HALF - 0.3;
      const strikeY = -HALF + 4.3;
      const portZ = -HALF + 0.20;
      if (elapsed < telEnd) {
        dartBurst = false;
        const launchAt = telEnd * 0.35;
        const strikeAt = telEnd * 0.70;
        const flyT = clamp01((elapsed - launchAt) / Math.max(0.1, strikeAt - launchAt));
        dartBloat = smooth01((elapsed - strikeAt) / Math.max(0.1, telEnd - strikeAt)) * 0.25;
        dartMesh.visible = true;
        dartMesh.position.set(lerp(0, dartTargetX, flyT), lerp(-HALF + 4.4, strikeY, flyT), lerp(portZ, dartTargetZ - 0.28, flyT));
        dartMesh.lookAt(dartTargetX, strikeY, dartTargetZ + 1);
        dartSplatMat.opacity = 0;
        dartPuddleMat.opacity = 0;
        trapLight.color.set('#d8222a');
        trapLight.position.set(dartTargetX, strikeY, dartTargetZ);
        trapLight.intensity = 1.6 + 2.0 * (elapsed / telEnd);
      } else if (elapsed < impEnd) {
        const t = elapsed - telEnd;
        if (t < 1.05) {
          dartBurst = false;
          dartBloat = lerp(0.25, 1.0, smooth01(t / 1.05));
          dartMesh.visible = true;
          dartMesh.position.set(
            dartTargetX + Math.sin(elapsed * 42) * 0.03 * dartBloat,
            strikeY + Math.cos(elapsed * 38) * 0.025 * dartBloat,
            dartTargetZ - 0.28
          );
          dartSplatMat.opacity = 0;
          dartPuddleMat.opacity = 0;
          trapLight.color.set('#e81a24');
          trapLight.position.set(dartTargetX, strikeY, dartTargetZ);
          trapLight.intensity = 2.6 + 3.8 * dartBloat;
        } else {
          dartBurst = true;
          dartBloat = 1.0;
          dartMesh.visible = false;
          const burstElapsed = t - 1.05;
          const burstT = smooth01(burstElapsed / 0.85);
          dartSplatMat.opacity = 0.92 * (1 - burstT * 0.35);
          dartPuddleMat.opacity = 0.78;
          dartPuddle.scale.setScalar(lerp(0.2, 1.0, burstT));
          trapLight.color.set('#ff1c24');
          trapLight.position.set(dartTargetX, -HALF + 3.4, dartTargetZ);
          trapLight.intensity = 6.2 * Math.exp(-burstElapsed * 1.4) + 1.4;
          for (let i = 0; i < DART_SPLAT_COUNT; i++) {
            const p = dartSplatSeeds[i];
            dartSplatPos[i * 3] = Math.max(-bound, Math.min(bound, dartTargetX + p.vx * burstElapsed));
            dartSplatPos[i * 3 + 1] = Math.max(-HALF + 0.06, Math.min(HALF - 0.3, -HALF + 3.6 + p.vy * burstElapsed - 9.8 * burstElapsed * burstElapsed));
            dartSplatPos[i * 3 + 2] = Math.max(-bound, Math.min(bound, dartTargetZ + p.vz * burstElapsed));
          }
          dartSplatAttr.needsUpdate = true;
        }
      } else {
        const aft = elapsed - impEnd;
        dartBurst = true;
        dartBloat = 0;
        dartMesh.visible = false;
        dartSplatMat.opacity = Math.max(0, 0.55 * (1 - aft / 1.4));
        dartPuddleMat.opacity = 0.78;
        dartPuddle.scale.setScalar(1);
        trapLight.color.set('#7a0c10');
        trapLight.position.set(dartTargetX, -HALF + 1.8, dartTargetZ);
        trapLight.intensity = Math.max(0.25, 2.0 * Math.exp(-aft * 0.9));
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
    isFloodVisible: () => floodGroup.visible,
    getFloodLevel: () => floodLevel,
    isSphereVisible: () => sphereGroup.visible,
    isSphereLatched: () => sphereLatched,
    getSphereSprayIntensity: () => sphereSprayIntensity,
    isGammaVisible: () => gammaGroup.visible,
    getGammaDose: () => gammaDose,
    abyssBoltCount: ABYSS_BOLT_COUNT,
    isAbyssVisible: () => abyssGroup.visible,
    getAbyssDropDepth: () => abyssDropDepth,
    turretPodCount: TURRET_POD_COUNT,
    isTurretVisible: () => turretGroup.visible,
    isTurretFiring: () => turretFiring,
    getTurretRoundsFired: () => turretRoundsFired,
    isDartVisible: () => dartGroup.visible,
    getDartBloat: () => dartBloat,
    isDartBurst: () => dartBurst
  };
}
