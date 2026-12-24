import {
  FLOOR_HATCH_TOP,
  HALF,
  TRAP_CUTSCENE_TIMING,
  chamberFloorY,
  clamp01,
  computeSentinelSpherePos,
  createBloodPool,
  createWallBloodSplatters,
  lerp,
  smooth01
} from './shared.mjs';

export function createCinemaTraps(T, { root, trapLight, maps, floorPanelMat = null, floorHatchMat = null, useRealFloorTiles = false }) {
  const { puffMap, dropletSpriteMap, bloodSplatterMap } = maps ?? {};

  let lcg = 0x73c91a45;
  const nextRand = () => {
    lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0;
    return lcg / 0xffffffff;
  };

  // P23-01: SUBMERSION FLOOD LOCK ('flood-chamber')
  const FLOOD_BUBBLE_COUNT = 120;
  const FLOOD_BREATH_COUNT = 48;
  const FLOOD_JET_COUNT = 240;
  const FLOOD_BREATH_TIMES = [4.55, 5.20, 5.85, 6.45, 7.05];
  const floodGroup = new T.Group();
  floodGroup.visible = false;

  const sluiceMat = new T.MeshStandardMaterial({
    color: '#1b272e',
    metalness: 0.82,
    roughness: 0.36
  });
  const sluiceGeoCorner = new T.BoxGeometry(2.1, 1.35, 1.15);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const chute = new T.Mesh(sluiceGeoCorner, sluiceMat);
      chute.position.set(sx * (HALF - 0.55), HALF - 0.85, sz * (HALF - 0.55));
      chute.rotation.y = Math.atan2(-sx, -sz);
      chute.rotation.x = 0.22;
      floodGroup.add(chute);
    }
  }

  // Subdivided multi-wave refractive water surface with analytic normals
  const waterSurfaceMat = new T.MeshPhysicalMaterial({
    color: '#14748c',
    emissive: '#083846',
    emissiveIntensity: 0.38,
    metalness: 0.08,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.33,
    transparent: true,
    opacity: 0.72,
    side: T.DoubleSide
  });
  const waterSurfaceGeo = new T.PlaneGeometry(HALF * 1.96, HALF * 1.96, 26, 26);
  const waterPosAttr = waterSurfaceGeo.attributes.position;
  const waterNormAttr = waterSurfaceGeo.attributes.normal;
  const waterVertCount = waterPosAttr.count;
  const waterRestX = new Float32Array(waterVertCount);
  const waterRestY = new Float32Array(waterVertCount);
  for (let i = 0; i < waterVertCount; i++) {
    waterRestX[i] = waterPosAttr.array[i * 3];
    waterRestY[i] = waterPosAttr.array[i * 3 + 1];
  }
  const waterSurface = new T.Mesh(waterSurfaceGeo, waterSurfaceMat);
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.set(0, -HALF + 0.04, 0);
  floodGroup.add(waterSurface);

  const waterVolumeMat = new T.MeshBasicMaterial({
    color: '#0c3f4d',
    transparent: true,
    opacity: 0.34,
    side: T.DoubleSide,
    depthWrite: false
  });
  const waterVolume = new T.Mesh(new T.BoxGeometry(HALF * 1.96, 1, HALF * 1.96), waterVolumeMat);
  waterVolume.position.set(0, -HALF + 0.5, 0);
  floodGroup.add(waterVolume);

  // Shared zero-allocation scratch math for water jets & 3D bubbles
  const floodMat4 = new T.Matrix4();
  const floodPos = new T.Vector3();
  const floodQuat = new T.Quaternion();
  const floodScale = new T.Vector3();
  const floodDir = new T.Vector3();
  const floodUp = new T.Vector3(0, 1, 0);

  // 4 parabolic ballistic waterfall jets pouring down and inward from the top 4 corners
  const floodJetMat = new T.MeshPhysicalMaterial({
    color: '#46bad0',
    emissive: '#0e4c5c',
    emissiveIntensity: 0.30,
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.78,
    depthWrite: false
  });
  const floodJetGeo = new T.SphereGeometry(0.11, 6, 5);
  const floodJetInst = new T.InstancedMesh(floodJetGeo, floodJetMat, FLOOD_JET_COUNT);
  floodJetInst.frustumCulled = false;
  floodJetInst.visible = false;
  const floodJetSeeds = [];
  const FLOOD_CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  for (let i = 0; i < FLOOD_JET_COUNT; i++) {
    const [csx, csz] = FLOOD_CORNERS[i % 4];
    const inwardSpd = 2.6 + nextRand() * 3.4;
    const spreadX = (nextRand() - 0.5) * 1.35;
    const spreadZ = (nextRand() - 0.5) * 1.35;
    floodJetSeeds.push({
      x0: csx * (HALF - 0.35) + spreadX * 0.25,
      y0: HALF - 0.95 + (nextRand() - 0.5) * 0.45,
      z0: csz * (HALF - 0.35) + spreadZ * 0.25,
      vx: -csx * inwardSpd + spreadX,
      vy: -(1.6 + nextRand() * 2.8),
      vz: -csz * inwardSpd + spreadZ,
      phase: nextRand(),
      rad: 0.78 + nextRand() * 0.78
    });
  }
  floodGroup.add(floodJetInst);

  // 3D glossy translucent ambient rising bubbles
  const floodBubbleMat = new T.MeshPhysicalMaterial({
    color: '#ccf8ff',
    emissive: '#226b7a',
    emissiveIntensity: 0.35,
    roughness: 0.05,
    metalness: 0.12,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.62,
    depthWrite: false
  });
  const floodBubbleGeo = new T.SphereGeometry(0.10, 8, 6);
  const floodBubbleInst = new T.InstancedMesh(floodBubbleGeo, floodBubbleMat, FLOOD_BUBBLE_COUNT);
  floodBubbleInst.frustumCulled = false;
  floodBubbleInst.visible = false;
  floodGroup.add(floodBubbleInst);

  const bubbleSeeds = [];
  for (let i = 0; i < FLOOD_BUBBLE_COUNT; i++) {
    bubbleSeeds.push({
      x: (nextRand() - 0.5) * (HALF * 1.75),
      z: (nextRand() - 0.5) * (HALF * 1.75),
      speed: 0.55 + nextRand() * 0.95,
      phase: nextRand(),
      wobble: 1.5 + nextRand() * 2.5,
      sc: 0.48 + nextRand() * 1.15
    });
  }

  // Close-up breath bubbles exhaled in 5 panicked gasps during Beat 1 submersion
  const breathBubbleInst = new T.InstancedMesh(floodBubbleGeo, floodBubbleMat, FLOOD_BREATH_COUNT);
  breathBubbleInst.frustumCulled = false;
  breathBubbleInst.visible = false;
  const breathSeeds = [];
  for (let i = 0; i < FLOOD_BREATH_COUNT; i++) {
    const burstIdx = i % FLOOD_BREATH_TIMES.length;
    breathSeeds.push({
      burstIdx,
      delay: nextRand() * 0.24,
      ox: (nextRand() - 0.5) * 0.36,
      oz: (nextRand() - 0.5) * 0.36,
      driftX: (nextRand() - 0.5) * 0.45,
      driftZ: (nextRand() - 0.5) * 0.45,
      rise: 1.65 + nextRand() * 1.65,
      sc: 0.45 + nextRand() * 1.35,
      wobble: 3.0 + nextRand() * 3.5
    });
  }
  floodGroup.add(breathBubbleInst);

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
  drainSheen.position.set(0, FLOOR_HATCH_TOP + 0.01, 0);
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

  // High-pressure 3D arterial exhaust jet + pulsing core stream + +Z wall splatters
  const SPHERE_JET_COUNT = 160;
  const sphereSprayMat = new T.MeshStandardMaterial({
    color: '#b40810',
    emissive: new T.Color('#380206'),
    emissiveIntensity: 0.25,
    roughness: 0.12,
    metalness: 0.06
  });
  const sphereSprayGeo = new T.SphereGeometry(0.065, 6, 5);
  const sphereSprayInst = new T.InstancedMesh(sphereSprayGeo, sphereSprayMat, SPHERE_JET_COUNT);
  sphereSprayInst.frustumCulled = false;
  sphereSprayInst.visible = false;
  sphereGroup.add(sphereSprayInst);

  const sphereJetCoreMat = new T.MeshStandardMaterial({
    color: '#c40a14',
    emissive: new T.Color('#480308'),
    emissiveIntensity: 0.35,
    roughness: 0.10,
    metalness: 0.08,
    transparent: true,
    opacity: 0.92
  });
  const sphereJetCore = new T.Mesh(new T.CylinderGeometry(0.025, 0.06, 1.5, 8), sphereJetCoreMat);
  sphereJetCore.rotation.x = Math.PI / 2;
  sphereJetCore.visible = false;
  sphereGroup.add(sphereJetCore);

  const sphereSpraySeeds = [];
  for (let i = 0; i < SPHERE_JET_COUNT; i++) {
    sphereSpraySeeds.push({
      speed: 9.0 + nextRand() * 4.5,
      spreadX: (nextRand() - 0.5) * 1.15,
      spreadY: (nextRand() - 0.5) * 0.85 + 0.35,
      phase: nextRand(),
      rad: 0.72 + nextRand() * 0.82
    });
  }

  const sphereWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 14,
    seed: 0xc221,
    walls: ['+z']
  });
  sphereGroup.add(sphereWallBlood.group);

  const spherePuddle = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 2.2,
    hatchRadius: 2.0,
    color: '#6e080e'
  });
  sphereGroup.add(spherePuddle.group);

  root.add(sphereGroup);

  let sphereTargetX = 0;
  let sphereTargetZ = 0;
  let sphereTargetYaw = 0;
  const spherePosScratch = new T.Vector3();
  let sphereLatched = false;
  let sphereSprayIntensity = 0;

  // P23-03: CHERENKOV RADIATION PURGE ('gamma-pulse')
  const GAMMA_SPARK_COUNT = 140;
  const gammaGroup = new T.Group();
  gammaGroup.visible = false;

  const gammaAssembly = new T.Group();
  gammaAssembly.position.set(0, HALF + 4.4, 0);
  gammaGroup.add(gammaAssembly);

  const coreMat = new T.MeshStandardMaterial({
    color: '#6ce0ff',
    metalness: 0.25,
    roughness: 0.12,
    emissive: new T.Color('#1888ff'),
    emissiveIntensity: 0
  });
  const gammaCore = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 7.6, 16), coreMat);
  gammaCore.position.set(0, -HALF + 4.2, 0);
  gammaAssembly.add(gammaCore);

  const gammaRings = [];
  const gammaRingGeo = new T.TorusGeometry(0.95, 0.06, 8, 24);
  for (let i = 0; i < 3; i++) {
    const ring = new T.Mesh(gammaRingGeo, seamMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, -HALF + 2.0 + i * 2.2, 0);
    gammaAssembly.add(ring);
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
    sh.position.set(Math.sin(a) * 0.72, -HALF + 4.2, Math.cos(a) * 0.72);
    gammaAssembly.add(sh);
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

  // 3x3 modular breakaway floor tiles (8 perimeter slabs + center floor hatch door with handwheel)
  const tileSize = (HALF * 1.94) / 3;
  const tileGeo = new T.BoxGeometry(tileSize - 0.08, 0.24, tileSize - 0.08);
  const tileEdgeGeo = new T.EdgesGeometry(tileGeo, 20);
  const tileEdgeMat = new T.LineBasicMaterial({
    color: '#d8e0e8',
    transparent: true,
    opacity: 0.58
  });
  const tileSlabMat = new T.MeshStandardMaterial({
    color: '#526273',
    emissive: new T.Color('#142436'),
    emissiveIntensity: 0.38,
    metalness: 0.65,
    roughness: 0.34
  });
  const hatchFrameMat = new T.MeshStandardMaterial({
    color: '#a87c44',
    emissive: new T.Color('#281a0c'),
    emissiveIntensity: 0.32,
    metalness: 0.72,
    roughness: 0.32
  });
  const tileOrder = [
    [0, 0, 0.55], [2, 0, 0.80], [0, 2, 1.05], [2, 2, 1.30],
    [1, 0, 1.55], [2, 1, 1.80], [0, 1, 2.05], [1, 2, 2.25],
    [1, 1, 2.45] // Center floor hatch door breaks away last!
  ];
  const abyssTiles = [];
  const abyssTileStates = [];
  for (const [gx, gz, breakAt] of tileOrder) {
    const isHatch = gx === 1 && gz === 1;
    const tx = (gx - 1) * tileSize;
    const tz = (gz - 1) * tileSize;
    const tileGroup = new T.Group();
    tileGroup.position.set(tx, -HALF + 0.08, tz);
    if (useRealFloorTiles) {
      tileGroup.visible = false;
    } else {
      const slab = new T.Mesh(tileGeo, isHatch ? (floorHatchMat || hatchFrameMat) : (floorPanelMat || tileSlabMat));
      slab.add(new T.LineSegments(tileEdgeGeo, tileEdgeMat));
      tileGroup.add(slab);
      if (isHatch) {
        const rim = new T.Mesh(new T.BoxGeometry(tileSize - 0.36, 0.14, tileSize - 0.36), seamMat);
        rim.position.y = 0.14;
        const wheel = new T.Mesh(new T.TorusGeometry(0.42, 0.055, 8, 20), chromeMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.y = 0.26;
        const spokeA = new T.Mesh(new T.BoxGeometry(0.82, 0.04, 0.05), chromeMat);
        spokeA.position.y = 0.26;
        const spokeB = new T.Mesh(new T.BoxGeometry(0.05, 0.04, 0.82), chromeMat);
        spokeB.position.y = 0.26;
        tileGroup.add(rim, wheel, spokeA, spokeB);
      }
    }
    abyssGroup.add(tileGroup);
    abyssTiles.push({
      mesh: tileGroup,
      gx,
      gz,
      x: tx,
      z: tz,
      breakAt,
      isHatch,
      wx: (nextRand() - 0.5) * 1.9 + (gx === 0 ? -0.4 : gx === 2 ? 0.4 : 0.35),
      wz: (nextRand() - 0.5) * 1.9 + (gz === 0 ? -0.4 : gz === 2 ? 0.4 : -0.25)
    });
    abyssTileStates.push({ gx, gz, dx: 0, dz: 0, dropY: 0, rx: 0, rz: 0, dropped: false });
  }

  // Neutral perimeter rim & upward backlight pouring up through breaking floor seams
  const abyssRimMat = new T.MeshBasicMaterial({
    color: '#cfd8e2',
    transparent: true,
    opacity: 0.78
  });
  const rimBarX = new T.BoxGeometry(HALF * 1.94, 0.10, 0.18);
  const rimBarZ = new T.BoxGeometry(0.18, 0.10, HALF * 1.94);
  for (const sgn of [-1, 1]) {
    const rx = new T.Mesh(rimBarX, abyssRimMat);
    rx.position.set(0, -HALF - 0.12, sgn * (HALF - 0.14));
    const rz = new T.Mesh(rimBarZ, abyssRimMat);
    rz.position.set(sgn * (HALF - 0.14), -HALF - 0.12, 0);
    abyssGroup.add(rx, rz);
  }
  const abyssUnderLight = new T.PointLight('#edf2f8', 0, 22, 2.0);
  abyssUnderLight.position.set(0, -HALF - 4.2, 0);
  abyssGroup.add(abyssUnderLight);

  const shaftMat = new T.MeshBasicMaterial({
    color: '#060c14',
    side: T.BackSide
  });
  const shaftWall = new T.Mesh(new T.BoxGeometry(HALF * 1.92, 56, HALF * 1.92), shaftMat);
  shaftWall.position.set(0, -HALF - 28, 0);
  abyssGroup.add(shaftWall);

  const abyssGlowFloorMat = new T.MeshBasicMaterial({
    color: '#1f2b36',
    transparent: true,
    opacity: 0.86
  });
  const abyssGlowFloor = new T.Mesh(new T.PlaneGeometry(HALF * 1.90, HALF * 1.90), abyssGlowFloorMat);
  abyssGlowFloor.rotation.x = -Math.PI / 2;
  abyssGlowFloor.position.set(0, -HALF - 48, 0);
  abyssGroup.add(abyssGlowFloor);

  const ribMat = new T.MeshBasicMaterial({
    color: '#8899aa',
    transparent: true,
    opacity: 0.82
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
  let abyssGridDropY = 0;

  // P23-05: AUTOMATED .50-CAL TURRETS ('sentry-turrets') — RoboCop ED-209 overkill barrage
  const TURRET_POD_COUNT = 2;
  const CASING_COUNT = 120;
  const TURRET_BLOOD_COUNT = 180;
  const TURRET_GIBLET_COUNT = 36;
  const TURRET_SPARK_COUNT = 40;
  const turretDummy = new T.Object3D();
  const turretAimPos = new T.Vector3();
  const turretDirVec = new T.Vector3();
  const turretUpVec = new T.Vector3(0, 1, 0);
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
  casingsMesh.frustumCulled = false;
  turretGroup.add(casingsMesh);

  const casingSeeds = [];
  for (let i = 0; i < CASING_COUNT; i++) {
    const pod = turretPods[i % TURRET_POD_COUNT];
    const sideSign = i % 2 === 0 ? 1 : -1;
    casingSeeds.push({
      podIdx: i % TURRET_POD_COUNT,
      fireFrac: i / CASING_COUNT,
      rx: Math.max(-HALF + 0.4, Math.min(HALF - 0.4, pod.x + sideSign * (0.4 + nextRand() * 3.2))),
      rz: Math.max(-HALF + 0.4, Math.min(HALF - 0.4, pod.z + (nextRand() - 0.5) * 3.6)),
      rotX: Math.PI / 2 + (nextRand() - 0.5) * 0.25,
      rotY: nextRand() * Math.PI * 2
    });
  }

  // 3D arterial blood exit-wound spray slugs
  const turretBloodGeo = new T.SphereGeometry(0.065, 5, 5);
  const turretBloodMat = new T.MeshStandardMaterial({
    color: '#8a050c',
    emissive: '#350205',
    emissiveIntensity: 0.25,
    roughness: 0.14,
    metalness: 0.06
  });
  const turretBloodInst = new T.InstancedMesh(turretBloodGeo, turretBloodMat, TURRET_BLOOD_COUNT);
  turretBloodInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  turretBloodInst.frustumCulled = false;
  turretBloodInst.visible = false;
  turretGroup.add(turretBloodInst);

  const turretBloodSeeds = [];
  for (let i = 0; i < TURRET_BLOOD_COUNT; i++) {
    const podIdx = i % TURRET_POD_COUNT;
    const pod = turretPods[podIdx];
    const baseAng = Math.atan2(-pod.x, -pod.z);
    const ang = baseAng + (nextRand() - 0.5) * 1.15;
    const speed = 3.8 + nextRand() * 7.8;
    turretBloodSeeds.push({
      podIdx,
      vx: Math.sin(ang) * speed,
      vy: 0.4 + nextRand() * 4.2,
      vz: Math.cos(ang) * speed,
      phase: nextRand(),
      cycle: 0.42 + nextRand() * 0.34,
      sx: 0.65 + nextRand() * 0.85,
      sy: 1.5 + nextRand() * 1.9,
      ox: (nextRand() - 0.5) * 0.55,
      oy: (nextRand() - 0.5) * 1.35,
      oz: (nextRand() - 0.5) * 0.55
    });
  }

  // 3D tumbling flesh/giblet chunks blasted off torso & limbs
  const turretGibletGeo = new T.DodecahedronGeometry(0.11, 0);
  const turretGibletMat = new T.MeshStandardMaterial({
    color: '#5c050a',
    emissive: '#220204',
    emissiveIntensity: 0.18,
    roughness: 0.28,
    metalness: 0.04
  });
  const turretGibletInst = new T.InstancedMesh(turretGibletGeo, turretGibletMat, TURRET_GIBLET_COUNT);
  turretGibletInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  turretGibletInst.frustumCulled = false;
  turretGibletInst.visible = false;
  turretGroup.add(turretGibletInst);

  const turretGibletSeeds = [];
  for (let i = 0; i < TURRET_GIBLET_COUNT; i++) {
    const podIdx = i % TURRET_POD_COUNT;
    const pod = turretPods[podIdx];
    const baseAng = Math.atan2(-pod.x, -pod.z);
    const ang = baseAng + (nextRand() - 0.5) * 2.1;
    const speed = 2.6 + nextRand() * 5.8;
    turretGibletSeeds.push({
      fireFrac: 0.05 + (i / TURRET_GIBLET_COUNT) * 0.86,
      vx: Math.sin(ang) * speed,
      vy: 1.8 + nextRand() * 4.6,
      vz: Math.cos(ang) * speed,
      rx: (nextRand() - 0.5) * 14,
      ry: (nextRand() - 0.5) * 14,
      rz: (nextRand() - 0.5) * 14,
      scale: 0.65 + nextRand() * 0.95,
      ox: (nextRand() - 0.5) * 0.5,
      oz: (nextRand() - 0.5) * 0.5
    });
  }

  // Ricochet impact sparks off floor hatch and steel walls
  const turretSparkGeo = new T.BoxGeometry(0.03, 0.03, 0.22);
  const turretSparkMat = new T.MeshBasicMaterial({
    color: '#ffd87a',
    transparent: true,
    opacity: 0.95,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const turretSparkInst = new T.InstancedMesh(turretSparkGeo, turretSparkMat, TURRET_SPARK_COUNT);
  turretSparkInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  turretSparkInst.frustumCulled = false;
  turretSparkInst.visible = false;
  turretGroup.add(turretSparkInst);

  const turretSparkSeeds = [];
  for (let i = 0; i < TURRET_SPARK_COUNT; i++) {
    const ang = nextRand() * Math.PI * 2;
    const speed = 4.2 + nextRand() * 8.4;
    turretSparkSeeds.push({
      vx: Math.cos(ang) * speed,
      vy: 2.2 + nextRand() * 5.6,
      vz: Math.sin(ang) * speed,
      phase: nextRand(),
      cycle: 0.26 + nextRand() * 0.24,
      ox: (nextRand() - 0.5) * 1.8,
      oz: (nextRand() - 0.5) * 1.8
    });
  }

  const turretWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 22,
    color: '#6e040a',
    wallYMin: -HALF + 0.9,
    wallYMax: -HALF + 6.4
  });
  turretGroup.add(turretWallBlood.group);

  const turretPuddle = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 4.4,
    hatchRadius: 2.25,
    color: '#6a040a'
  });
  turretGroup.add(turretPuddle.group);

  root.add(turretGroup);

  let turretTargetX = 0;
  let turretTargetZ = 0;
  let turretFiring = false;
  let turretRoundsFired = 0;

  // P23-06: HYPERBARIC BLOAT DART ('hemorrhage-dart')
  const DART_SPLAT_COUNT = 160;
  const DART_GIBLET_COUNT = 42;
  const dartDummy = new T.Object3D();
  const dartGroup = new T.Group();
  dartGroup.visible = false;

  const portMat = new T.MeshStandardMaterial({
    color: '#9e7c3e',
    metalness: 0.85,
    roughness: 0.28
  });
  const wallPort = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.14, 10), portMat);
  wallPort.rotation.x = Math.PI / 2;
  wallPort.position.set(0, -HALF + 4.35, -HALF + 0.08);
  dartGroup.add(wallPort);

  // High-visibility pressurized crimson-amber glass ampoule syringe dart
  const dartAmpouleMat = new T.MeshStandardMaterial({
    color: '#ff2838',
    emissive: '#ff1828',
    emissiveIntensity: 1.85,
    roughness: 0.15,
    metalness: 0.10
  });
  const dartFinMat = new T.MeshStandardMaterial({
    color: '#f5b822',
    emissive: '#805200',
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.25
  });
  const dartFinGeo = new T.BoxGeometry(0.18, 0.018, 0.12);
  const buildDartSubMesh = (scale = 1) => {
    const g = new T.Group();
    const b = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.44, 10), dartAmpouleMat);
    b.rotation.x = Math.PI / 2;
    const c = new T.Mesh(new T.CylinderGeometry(0.068, 0.068, 0.08, 10), chromeMat);
    c.rotation.x = Math.PI / 2;
    c.position.z = 0.22;
    const cap = new T.Mesh(new T.CylinderGeometry(0.066, 0.066, 0.09, 10), portMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = -0.24;
    const n = new T.Mesh(new T.ConeGeometry(0.032, 0.30, 8), chromeMat);
    n.rotation.x = Math.PI / 2;
    n.position.z = 0.39;
    for (let f = 0; f < 4; f++) {
      const fin = new T.Mesh(dartFinGeo, dartFinMat);
      fin.position.z = -0.22;
      fin.rotation.z = f * (Math.PI / 4);
      g.add(fin);
    }
    g.add(b, c, cap, n);
    g.scale.setScalar(scale);
    return g;
  };
  const dartMesh = buildDartSubMesh(1.0);
  dartGroup.add(dartMesh);

  // 12 omni-directional wall ports & volley darts firing from every wall around the room
  const DART_VOLLEY_COUNT = 12;
  const volleyPortGeo = new T.CylinderGeometry(0.13, 0.13, 0.12, 8);
  volleyPortGeo.rotateX(Math.PI / 2);
  const volleyConfigs = [
    // North (-Z) wall
    { px: -3.2, py: -HALF + 5.1, pz: -HALF + 0.08, ox: -0.35, oy: 0.9, oz: -0.32 },
    { px: 2.8, py: -HALF + 3.6, pz: -HALF + 0.08, ox: 0.38, oy: 0.2, oz: -0.30 },
    { px: -0.8, py: -HALF + 2.2, pz: -HALF + 0.08, ox: -0.18, oy: -0.9, oz: -0.28 },
    // South (+Z) wall
    { px: -2.6, py: -HALF + 4.8, pz: HALF - 0.08, ox: -0.30, oy: 0.8, oz: 0.32 },
    { px: 3.1, py: -HALF + 3.2, pz: HALF - 0.08, ox: 0.35, oy: 0.0, oz: 0.30 },
    { px: 0.4, py: -HALF + 5.5, pz: HALF - 0.08, ox: 0.05, oy: 1.15, oz: 0.30 },
    // West (-X) wall
    { px: -HALF + 0.08, py: -HALF + 4.9, pz: -2.6, ox: -0.42, oy: 0.75, oz: -0.25 },
    { px: -HALF + 0.08, py: -HALF + 3.4, pz: 2.2, ox: -0.45, oy: 0.15, oz: 0.22 },
    { px: -HALF + 0.08, py: -HALF + 2.4, pz: -0.4, ox: -0.36, oy: -0.75, oz: 0.05 },
    // East (+X) wall
    { px: HALF - 0.08, py: -HALF + 5.2, pz: -1.8, ox: 0.42, oy: 0.95, oz: -0.20 },
    { px: HALF - 0.08, py: -HALF + 3.7, pz: 2.9, ox: 0.45, oy: 0.25, oz: 0.26 },
    { px: HALF - 0.08, py: -HALF + 2.3, pz: 0.5, ox: 0.36, oy: -0.80, oz: 0.08 }
  ];
  const volleyDarts = [];
  for (let i = 0; i < DART_VOLLEY_COUNT; i++) {
    const cfg = volleyConfigs[i];
    const vp = new T.Mesh(volleyPortGeo, portMat);
    vp.position.set(cfg.px, cfg.py, cfg.pz);
    vp.lookAt(0, -HALF + 3.4, 0);
    dartGroup.add(vp);
    const dm = buildDartSubMesh(0.85);
    dm.visible = false;
    dartGroup.add(dm);
    volleyDarts.push({ mesh: dm, cfg, launchOff: (i / DART_VOLLEY_COUNT) * 0.42 });
  }

  const dartSplatPos = new Float32Array(DART_SPLAT_COUNT * 3);
  const dartSplatGeo = new T.BufferGeometry();
  const dartSplatAttr = new T.BufferAttribute(dartSplatPos, 3);
  dartSplatGeo.setAttribute('position', dartSplatAttr);
  const dartSplatMat = new T.PointsMaterial({
    color: '#a80810',
    map: dropletSpriteMap || puffMap || null,
    size: 0.56,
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

  // 3D tumbling crimson flesh chunks blasted outward on hyperbaric burst
  const dartGibletGeo = new T.DodecahedronGeometry(0.11, 0);
  const dartGibletMat = new T.MeshStandardMaterial({
    color: '#6b060c',
    emissive: '#260204',
    emissiveIntensity: 0.20,
    roughness: 0.26,
    metalness: 0.05
  });
  const dartGibletInst = new T.InstancedMesh(dartGibletGeo, dartGibletMat, DART_GIBLET_COUNT);
  dartGibletInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  dartGibletInst.frustumCulled = false;
  dartGibletInst.visible = false;
  dartGroup.add(dartGibletInst);

  const dartGibletSeeds = [];
  for (let i = 0; i < DART_GIBLET_COUNT; i++) {
    const ang = nextRand() * Math.PI * 2;
    const speed = 2.8 + nextRand() * 6.4;
    dartGibletSeeds.push({
      vx: Math.cos(ang) * speed,
      vy: 2.2 + nextRand() * 5.2,
      vz: Math.sin(ang) * speed,
      rx: (nextRand() - 0.5) * 14,
      ry: (nextRand() - 0.5) * 14,
      rz: (nextRand() - 0.5) * 14,
      scale: 0.65 + nextRand() * 1.0
    });
  }

  const dartWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 24,
    color: '#78050b',
    wallYMin: -HALF + 0.8,
    wallYMax: -HALF + 6.5
  });
  dartGroup.add(dartWallBlood.group);

  const dartPuddle = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 4.5,
    hatchRadius: 2.18,
    color: '#72080d'
  });
  dartGroup.add(dartPuddle.group);

  root.add(dartGroup);

  let dartTargetX = 0;
  let dartTargetZ = 0;
  let dartBloat = 0;
  let dartBurst = false;

  function reset() {
    floodGroup.visible = false;
    floodLevel = 0;
    waterSurface.position.y = -HALF + 0.04;
    waterSurface.visible = false;
    waterVolume.scale.y = 0.01;
    waterVolume.position.y = -HALF + 0.005;
    waterVolume.visible = false;
    floodJetInst.visible = false;
    floodBubbleInst.visible = false;
    breathBubbleInst.visible = false;
    floodBubbleMat.opacity = 0;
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
    sphereSprayInst.visible = false;
    sphereJetCore.visible = false;
    sphereWallBlood.reset();
    spherePuddle.reset();

    gammaGroup.visible = false;
    gammaAssembly.position.y = HALF + 4.4;
    gammaDose = 0;
    coreMat.emissiveIntensity = 0;
    gammaShellMat.opacity = 0;
    gammaSparkMat.opacity = 0;
    for (const s of gammaShutters) {
      s.mesh.position.set(Math.sin(s.ang) * 0.72, -HALF + 4.2, Math.cos(s.ang) * 0.72);
    }

    abyssGroup.visible = false;
    abyssDropDepth = 0;
    abyssGridDropY = 0;
    abyssUnderLight.intensity = 0;
    for (let i = 0; i < abyssTiles.length; i++) {
      const tile = abyssTiles[i];
      tile.mesh.position.set(tile.x, -HALF + 0.08, tile.z);
      tile.mesh.rotation.set(0, 0, 0);
      const state = abyssTileStates[i];
      state.dx = 0;
      state.dz = 0;
      state.dropY = 0;
      state.rx = 0;
      state.rz = 0;
      state.dropped = false;
    }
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
    turretBloodInst.visible = false;
    turretGibletInst.visible = false;
    turretSparkInst.visible = false;
    turretWallBlood.reset();
    turretPuddle.reset();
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
    dartMesh.position.set(0, -HALF + 4.35, -HALF + 0.2);
    dartMesh.rotation.set(0, 0, 0);
    for (const vd of volleyDarts) vd.mesh.visible = false;
    dartGibletInst.visible = false;
    dartWallBlood.reset();
    dartSplatMat.opacity = 0;
    dartPuddle.reset();
  }

  function setTargetPose(type, x, z, yaw = 0) {
    if (type === 'sentinel-sphere') {
      sphereTargetX = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(x) ? x : 0));
      sphereTargetZ = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(z) ? z : 0));
      sphereTargetYaw = Number.isFinite(yaw) ? yaw : 0;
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
    }
  }

  function trigger(type) {
    if (type === 'flood-chamber') {
      floodGroup.visible = true;
      waterSurface.visible = false;
      waterVolume.visible = false;
      return true;
    }
    if (type === 'sentinel-sphere') {
      sphereGroup.visible = true;
      sphereSprayInst.visible = false;
      sphereJetCore.visible = false;
      sphereWallBlood.reset();
      spherePuddle.reset();
      return true;
    }
    if (type === 'gamma-pulse') {
      gammaGroup.visible = true;
      gammaAssembly.position.y = HALF + 4.4;
      for (const s of gammaShutters) {
        s.mesh.position.set(Math.sin(s.ang) * 0.72, -HALF + 4.2, Math.cos(s.ang) * 0.72);
      }
      return true;
    }
    if (type === 'abyss-drop') {
      abyssGroup.visible = true;
      return true;
    }
    if (type === 'sentry-turrets') {
      turretGroup.visible = true;
      turretBloodInst.visible = false;
      turretGibletInst.visible = false;
      turretSparkInst.visible = false;
      turretWallBlood.reset();
      turretPuddle.reset();
      return true;
    }
    if (type === 'hemorrhage-dart') {
      dartGroup.visible = true;
      for (const vd of volleyDarts) vd.mesh.visible = false;
      dartGibletInst.visible = false;
      dartWallBlood.reset();
      dartPuddle.reset();
      return true;
    }
    return false;
  }

  function update(type, elapsed, telEnd, impEnd) {
    if (type === 'flood-chamber') {
      const cutAt = TRAP_CUTSCENE_TIMING.FLOOD_CUT_AT;
      const drainStart = TRAP_CUTSCENE_TIMING.FLOOD_DRAIN_START;
      const drainEnd = TRAP_CUTSCENE_TIMING.FLOOD_DRAIN_END;
      let fillPhase = 0;
      let drainPhase = 0;
      let bubbleAlpha = 0;

      if (elapsed < cutAt) {
        if (elapsed < 0.38) {
          fillPhase = 0;
        } else if (elapsed < 0.85) {
          fillPhase = smooth01((elapsed - 0.38) / 0.47);
        } else if (elapsed < 5.60) {
          fillPhase = 1.0;
        } else if (elapsed < 6.25) {
          fillPhase = 1 - smooth01((elapsed - 5.60) / 0.65);
        } else {
          fillPhase = 0;
        }

        if (elapsed < 0.75) {
          floodLevel = 0;
        } else if (elapsed < 3.00) {
          floodLevel = 0.16 * smooth01((elapsed - 0.75) / 2.25);
        } else if (elapsed < 6.10) {
          floodLevel = lerp(0.16, 0.98, smooth01((elapsed - 3.00) / 3.10));
        } else {
          floodLevel = 0.98;
        }

        bubbleAlpha = elapsed < 0.80 ? 0 : smooth01((elapsed - 0.80) / 1.40) * 0.72;
        drainSheenMat.opacity = 0;
        trapLight.color.set(elapsed < 4.35 ? '#1ea8bd' : '#1289a6');
        trapLight.position.set(Math.sin(elapsed * 1.7) * 1.4, -HALF + 2.4 + floodLevel * 4.5, Math.cos(elapsed * 1.4) * 1.4);
        trapLight.intensity = 2.0 + 3.0 * floodLevel + 0.9 * Math.sin(elapsed * 6.5);
      } else if (elapsed < drainStart) {
        floodLevel = 0.98;
        bubbleAlpha = 0.68;
        drainSheenMat.opacity = 0.25;
        trapLight.color.set('#1499b5');
        trapLight.position.set(Math.sin(elapsed * 2.1) * 1.8, 0.8, Math.cos(elapsed * 1.8) * 1.8);
        trapLight.intensity = 3.8 + 1.4 * Math.sin(elapsed * 7.2);
      } else {
        drainPhase = smooth01((elapsed - drainStart) / Math.max(0.2, drainEnd - drainStart));
        floodLevel = lerp(0.98, 0.02, drainPhase);
        bubbleAlpha = 0.68 * (1 - drainPhase);
        drainSheenMat.opacity = lerp(0.25, 0.56, drainPhase);
        trapLight.color.set('#146a7d');
        trapLight.position.set(0, -HALF + 1.8, 0);
        trapLight.intensity = Math.max(0.30, 2.6 * (1 - drainPhase * 0.75));
      }

      const depth = Math.max(0.02, floodLevel * (HALF * 1.92));
      const surfaceY = -HALF + 0.04 + depth;
      const showWater = floodLevel > 0.001;
      waterSurface.visible = showWater;
      waterVolume.visible = showWater;
      waterSurface.position.y = surfaceY;
      waterSurfaceMat.emissiveIntensity = 0.36 + 0.14 * Math.sin(elapsed * 4.8);
      waterVolume.scale.y = depth;
      waterVolume.position.y = -HALF + depth * 0.5;

      // Multi-wave vertex displacement + sluice ripples + drain whirlpool with analytic normals
      const pArr = waterPosAttr.array;
      const nArr = waterNormAttr.array;
      const waveAmp = lerp(0.28, 0.12, floodLevel > 0.9 ? 1 : 0) * (1 - drainPhase * 0.6);
      const vortexStrength = drainPhase > 0.02 && drainPhase < 0.98 ? Math.sin(drainPhase * Math.PI) * 1.15 : 0;
      for (let i = 0; i < waterVertCount; i++) {
        const rx = waterRestX[i];
        const ry = waterRestY[i];
        const r = Math.hypot(rx, ry) + 0.001;
        const w1 = Math.sin(rx * 0.85 + elapsed * 3.8);
        const c1 = Math.cos(rx * 0.85 + elapsed * 3.8);
        const w2 = Math.sin(ry * 1.05 - elapsed * 3.2);
        const c2 = Math.cos(ry * 1.05 - elapsed * 3.2);
        const w3 = Math.sin((rx * 0.62 + ry * 0.78) * 1.45 + elapsed * 5.2);
        const c3 = Math.cos((rx * 0.62 + ry * 0.78) * 1.45 + elapsed * 5.2);
        const rip = Math.sin(r * 2.2 - elapsed * 6.8) * (fillPhase * 0.18 + 0.04);
        const ripD = Math.cos(r * 2.2 - elapsed * 6.8) * 2.2 * (fillPhase * 0.18 + 0.04);
        const vortex = -vortexStrength * Math.exp(-r * 0.65);
        const vortexD = vortexStrength * 0.65 * Math.exp(-r * 0.65);
        const h = (w1 * 0.42 + w2 * 0.36 + w3 * 0.22) * waveAmp + rip + vortex;
        pArr[i * 3 + 2] = h;
        const dhdx = (c1 * 0.85 * 0.42 + c3 * 0.62 * 1.45 * 0.22) * waveAmp + (ripD + vortexD) * (rx / r);
        const dhdy = (c2 * 1.05 * 0.36 + c3 * 0.78 * 1.45 * 0.22) * waveAmp + (ripD + vortexD) * (ry / r);
        const invL = 1 / Math.hypot(dhdx, dhdy, 1);
        nArr[i * 3] = -dhdx * invL;
        nArr[i * 3 + 1] = -dhdy * invL;
        nArr[i * 3 + 2] = invL;
      }
      waterPosAttr.needsUpdate = true;
      waterNormAttr.needsUpdate = true;

      // 4 parabolic ballistic corner waterfalls while filling
      floodJetInst.visible = fillPhase > 0.02;
      if (floodJetInst.visible) {
        const grav = 20.0;
        for (let i = 0; i < FLOOD_JET_COUNT; i++) {
          const j = floodJetSeeds[i];
          const life = (elapsed * 1.45 + j.phase) % 1.0;
          const tJ = life * 1.15;
          const px = j.x0 + j.vx * tJ;
          const py = j.y0 + j.vy * tJ - 0.5 * grav * tJ * tJ;
          const pz = j.z0 + j.vz * tJ;
          if (py < Math.max(-HALF + 0.05, surfaceY - 0.25) || Math.abs(px) > HALF || Math.abs(pz) > HALF) {
            floodPos.set(0, -HALF - 4, 0);
            floodScale.set(0.001, 0.001, 0.001);
          } else {
            const vyCur = j.vy - grav * tJ;
            const spd = Math.hypot(j.vx, vyCur, j.vz) || 1;
            floodDir.set(j.vx / spd, vyCur / spd, j.vz / spd);
            floodQuat.setFromUnitVectors(floodUp, floodDir);
            floodPos.set(px, py, pz);
            floodScale.set(j.rad * fillPhase, j.rad * Math.min(3.0, 1.2 + spd * 0.16) * fillPhase, j.rad * fillPhase);
          }
          floodMat4.compose(floodPos, floodQuat, floodScale);
          floodJetInst.setMatrixAt(i, floodMat4);
        }
        floodJetInst.instanceMatrix.needsUpdate = true;
      }

      // 3D glossy rising ambient bubbles strictly below surfaceY
      floodBubbleMat.opacity = bubbleAlpha;
      floodBubbleInst.visible = bubbleAlpha > 0.02 && depth > 0.25;
      if (floodBubbleInst.visible) {
        for (let i = 0; i < FLOOD_BUBBLE_COUNT; i++) {
          const p = bubbleSeeds[i];
          const frac = ((elapsed * p.speed + p.phase) % 1.0);
          const bx = p.x + Math.sin(elapsed * p.wobble + i) * 0.18;
          const bz = p.z + Math.cos(elapsed * p.wobble + i) * 0.18;
          const by = -HALF + 0.12 + frac * Math.max(0.1, depth - 0.18);
          floodPos.set(bx, by, bz);
          floodQuat.set(0, 0, 0, 1);
          floodScale.setScalar(p.sc * (0.7 + 0.45 * frac));
          floodMat4.compose(floodPos, floodQuat, floodScale);
          floodBubbleInst.setMatrixAt(i, floodMat4);
        }
        floodBubbleInst.instanceMatrix.needsUpdate = true;
      }

      // Close-up breath bubbles rising from explorer's face during submersion & float
      const breathActive = elapsed >= FLOOD_BREATH_TIMES[0] && elapsed < drainStart + 0.6;
      breathBubbleInst.visible = breathActive;
      if (breathActive) {
        const mouthBaseY = elapsed < cutAt
          ? Math.min(surfaceY - 0.18, -HALF + 5.15 + smooth01(elapsed / 4.8) * 2.1)
          : -HALF + 7.25;
        for (let i = 0; i < FLOOD_BREATH_COUNT; i++) {
          const b = breathSeeds[i];
          const t0 = FLOOD_BREATH_TIMES[b.burstIdx] + b.delay;
          const dtB = elapsed - t0;
          if (dtB < 0 || dtB > 2.8) {
            floodPos.set(0, -HALF - 4, 0);
            floodScale.set(0.001, 0.001, 0.001);
          } else {
            const by = mouthBaseY + dtB * b.rise;
            if (by > surfaceY - 0.08) {
              floodPos.set(0, -HALF - 4, 0);
              floodScale.set(0.001, 0.001, 0.001);
            } else {
              const bx = b.ox + Math.sin(dtB * b.wobble + i) * 0.12 + b.driftX * dtB;
              const bz = b.oz + Math.cos(dtB * b.wobble + i) * 0.12 + b.driftZ * dtB;
              floodPos.set(bx, by, bz);
              floodQuat.set(0, 0, 0, 1);
              floodScale.setScalar(b.sc * (1 + dtB * 0.25) * (1 - clamp01(dtB / 2.8) * 0.4));
            }
          }
          floodMat4.compose(floodPos, floodQuat, floodScale);
          breathBubbleInst.setMatrixAt(i, floodMat4);
        }
        breathBubbleInst.instanceMatrix.needsUpdate = true;
      }
      return true;
    }

    if (type === 'sentinel-sphere') {
      const bound = HALF - 0.4;
      const headX = sphereTargetX;
      const headY = -HALF + 5.15;
      const headZ = sphereTargetZ;
      const lungeAt = TRAP_CUTSCENE_TIMING.SPHERE_LUNGE_AT;
      const latchAt = TRAP_CUTSCENE_TIMING.SPHERE_LATCH_AT;
      const cutAt = TRAP_CUTSCENE_TIMING.SPHERE_CUT_AT;
      const detachAt = TRAP_CUTSCENE_TIMING.SPHERE_DETACH_AT;

      if (elapsed < lungeAt) {
        sphereLatched = false;
        sphereSprayIntensity = 0;
        computeSentinelSpherePos(elapsed, spherePosScratch);
        const ox = spherePosScratch.x;
        const oy = spherePosScratch.y;
        const oz = spherePosScratch.z;
        orbGroup.position.set(ox, oy, oz);
        orbGroup.rotation.set(0, Math.atan2(headX - ox, headZ - oz), 0);
        const lockT = elapsed >= 2.95 ? smooth01((elapsed - 2.95) / Math.max(0.05, lungeAt - 2.95)) : 0;
        prongL.position.z = lerp(0.30, 0.50, lockT);
        prongR.position.z = lerp(0.30, 0.50, lockT);
        drillBit.position.z = lerp(0.18, 0.46, lockT);
        drillBit.rotation.y = elapsed * (8 + 26 * lockT);
        sphereSprayInst.visible = false;
        sphereJetCore.visible = false;
        sphereWallBlood.reset();
        spherePuddle.reset();
        trapLight.color.set(lockT > 0.4 ? '#ff8b78' : '#cce6ff');
        trapLight.position.set(ox, oy, oz);
        trapLight.intensity = 2.4 + 1.4 * lockT;
      } else if (elapsed < latchAt) {
        sphereLatched = false;
        sphereSprayIntensity = 0;
        computeSentinelSpherePos(elapsed, spherePosScratch);
        orbGroup.position.copy(spherePosScratch);
        orbGroup.rotation.set(0, Math.PI, 0);
        prongL.position.z = 0.50;
        prongR.position.z = 0.50;
        drillBit.position.z = 0.48;
        drillBit.rotation.y = elapsed * 42;
        sphereSprayInst.visible = false;
        sphereJetCore.visible = false;
        sphereWallBlood.reset();
        spherePuddle.reset();
        trapLight.color.set('#ff6a52');
        trapLight.position.copy(spherePosScratch);
        trapLight.intensity = 3.2;
      } else if (elapsed < detachAt) {
        const drillT = elapsed - latchAt;
        sphereLatched = true;
        sphereSprayIntensity = smooth01(drillT / 0.55);
        const jitter = Math.sin(elapsed * 64) * 0.025;
        const latchZ = headZ + (elapsed < cutAt ? 0.68 : 0.48);
        orbGroup.position.set(headX + jitter, headY + Math.cos(elapsed * 58) * 0.02, latchZ + jitter * 0.6);
        orbGroup.rotation.set(0, Math.PI, 0);
        prongL.position.z = 0.50;
        prongR.position.z = 0.50;
        drillBit.position.z = 0.48;
        drillBit.rotation.y = elapsed * 46;
        spherePuddle.setProgress(0.72 * sphereSprayIntensity, 0.35 + 0.65 * sphereSprayIntensity, sphereTargetX, sphereTargetZ);
        sphereWallBlood.setOpacity(0.84 * sphereSprayIntensity);
        trapLight.color.set('#ff1c24');
        trapLight.position.set(headX, headY + 0.3, latchZ);
        trapLight.intensity = 3.8 + 2.4 * Math.sin(elapsed * 26);

        const nozX = orbGroup.position.x;
        const nozY = orbGroup.position.y;
        const nozZ = orbGroup.position.z + 0.44;
        const corePulse = 0.85 + 0.25 * Math.sin(elapsed * 38);
        sphereJetCore.visible = sphereSprayIntensity > 0.04;
        sphereJetCore.position.set(nozX, nozY, nozZ + 0.75 * corePulse);
        sphereJetCore.scale.set(0.85 + 0.35 * sphereSprayIntensity, corePulse * (0.4 + 0.85 * sphereSprayIntensity), 0.85 + 0.35 * sphereSprayIntensity);

        sphereSprayInst.visible = sphereSprayIntensity > 0.02;
        const grav = 22.0;
        for (let i = 0; i < SPHERE_JET_COUNT; i++) {
          const p = sphereSpraySeeds[i];
          const life = ((elapsed * 1.85 + p.phase) % 1.0);
          const tJ = life * 0.68;
          const rawX = nozX + p.spreadX * tJ;
          const rawY = nozY + p.spreadY * tJ - 0.5 * grav * tJ * tJ;
          const rawZ = nozZ + p.speed * tJ;
          const px = Math.max(-bound, Math.min(bound, rawX));
          const pz = Math.max(-bound, Math.min(bound, rawZ));
          const py = Math.max(chamberFloorY(px, pz, 0.03), Math.min(HALF - 0.3, rawY));
          if (Math.abs(rawZ) >= bound || py <= chamberFloorY(px, pz, 0.035)) {
            floodPos.set(px, py, pz);
            floodQuat.set(0, 0, 0, 1);
            floodScale.set(p.rad * 1.2, p.rad * 0.45, p.rad * 1.2);
          } else {
            const vyCur = p.spreadY - grav * tJ;
            const spd = Math.hypot(p.spreadX, vyCur, p.speed) || 1;
            floodDir.set(p.spreadX / spd, vyCur / spd, p.speed / spd);
            floodQuat.setFromUnitVectors(floodUp, floodDir);
            floodPos.set(px, py, pz);
            floodScale.set(p.rad * sphereSprayIntensity, p.rad * Math.min(3.4, 1.3 + spd * 0.16) * sphereSprayIntensity, p.rad * sphereSprayIntensity);
          }
          floodMat4.compose(floodPos, floodQuat, floodScale);
          sphereSprayInst.setMatrixAt(i, floodMat4);
        }
        sphereSprayInst.instanceMatrix.needsUpdate = true;
      } else {
        const aft = elapsed - detachAt;
        sphereLatched = false;
        sphereSprayIntensity = Math.max(0, 1 - aft / 1.1);
        const orbAng = aft * 1.35;
        const ox = Math.max(-bound, Math.min(bound, headX + Math.cos(orbAng) * 2.2));
        const oz = Math.max(-bound, Math.min(bound, headZ + Math.sin(orbAng) * 2.2));
        const oy = -HALF + 5.2 + Math.sin(aft * 2.4) * 0.25;
        orbGroup.position.set(ox, oy, oz);
        orbGroup.rotation.set(0, -orbAng, 0);
        drillBit.rotation.y = elapsed * 14;
        sphereJetCore.visible = false;
        sphereSprayInst.visible = sphereSprayIntensity > 0.04;
        sphereWallBlood.setOpacity(0.84);
        spherePuddle.setProgress(0.72, 1.0, sphereTargetX, sphereTargetZ);
        trapLight.color.set('#b8d6f0');
        trapLight.position.set(ox, oy, oz);
        trapLight.intensity = Math.max(0.35, 2.2 * Math.exp(-aft * 0.65));
      }
      return true;
    }

    if (type === 'gamma-pulse') {
      const dropStart = TRAP_CUTSCENE_TIMING.GAMMA_DROP_START;
      const openAt = TRAP_CUTSCENE_TIMING.GAMMA_OPEN_AT;
      const flashAt = TRAP_CUTSCENE_TIMING.GAMMA_FLASH_AT;
      const coolStart = TRAP_CUTSCENE_TIMING.GAMMA_COOL_START;
      let shutterRadius = 0.72;
      let assemblyY = HALF + 4.4;
      if (elapsed < dropStart) {
        assemblyY = HALF + 4.4;
        gammaDose = 0;
        shutterRadius = 0.72;
        coreMat.emissiveIntensity = 0;
        gammaShellMat.opacity = 0;
        gammaSparkMat.opacity = 0;
        trapLight.color.set('#2894ff');
        trapLight.position.set(0, HALF - 0.5, 0);
        trapLight.intensity = 0.8;
      } else if (elapsed < openAt) {
        const dropT = smooth01((elapsed - dropStart) / 1.25);
        assemblyY = lerp(HALF + 4.4, 0, dropT);
        gammaDose = 0.18 * dropT;
        shutterRadius = 0.72;
        coreMat.emissiveIntensity = 1.2 * dropT;
        gammaShellMat.opacity = 0.06 * dropT;
        gammaSparkMat.opacity = 0.25 * dropT;
        trapLight.color.set('#2894ff');
        trapLight.position.set(0, -HALF + 4.2 + assemblyY, 0);
        trapLight.intensity = 1.2 + 1.8 * dropT;
      } else if (elapsed < flashAt) {
        const openT = smooth01((elapsed - openAt) / Math.max(0.05, flashAt - openAt));
        assemblyY = 0;
        gammaDose = lerp(0.18, 0.92, openT);
        shutterRadius = lerp(0.72, 2.45, openT);
        coreMat.emissiveIntensity = lerp(1.2, 8.5, openT);
        gammaShellMat.opacity = lerp(0.06, 0.34, openT);
        gammaSparkMat.opacity = lerp(0.25, 0.85, openT);
        trapLight.color.set('#4cc8ff');
        trapLight.position.set(0, 0, 0);
        trapLight.intensity = lerp(3.0, 8.5, openT);
      } else if (elapsed < coolStart) {
        assemblyY = 0;
        gammaDose = 1.0;
        shutterRadius = 2.45;
        const pulse = 0.88 + 0.12 * Math.sin(elapsed * 58);
        coreMat.emissiveIntensity = 9.2 * pulse;
        gammaShellMat.opacity = 0.44 * pulse;
        gammaSparkMat.opacity = 0.95;
        trapLight.color.set('#4cc8ff');
        trapLight.position.set(0, 0, 0);
        trapLight.intensity = 8.0 + 3.6 * pulse;
      } else {
        const aft = elapsed - coolStart;
        const coolT = smooth01(aft / 2.0);
        assemblyY = 0;
        gammaDose = lerp(1.0, 0.18, coolT);
        shutterRadius = lerp(2.45, 0.85, coolT);
        coreMat.emissiveIntensity = lerp(7.2, 1.0, coolT);
        gammaShellMat.opacity = 0.28 * (1 - coolT * 0.85);
        gammaSparkMat.opacity = lerp(0.92, 0.20, coolT);
        trapLight.color.set('#1a66c8');
        trapLight.position.set(0, -HALF + 4.2, 0);
        trapLight.intensity = Math.max(0.35, 2.8 * Math.exp(-aft * 0.75));
      }
      gammaAssembly.position.y = assemblyY;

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
      const cutAt = TRAP_CUTSCENE_TIMING.ABYSS_CUT_AT;
      const plummetAt = TRAP_CUTSCENE_TIMING.ABYSS_PLUMMET_AT;
      const resealStart = TRAP_CUTSCENE_TIMING.ABYSS_RESEAL_START;
      let ribOffset = 0;

      if (elapsed < resealStart) {
        const boltThresholds = [0.15, 0.35, 0.55, 0.75];
        for (let i = 0; i < ABYSS_BOLT_COUNT; i++) {
          const popT = smooth01((elapsed - boltThresholds[i]) / 0.16);
          abyssBolts[i].mesh.position.y = -HALF + 0.18 + popT * 0.75;
        }
        let droppedCount = 0;
        for (let i = 0; i < abyssTiles.length; i++) {
          const tile = abyssTiles[i];
          const state = abyssTileStates[i];
          if (elapsed < tile.breakAt - 0.28) {
            state.dx = 0;
            state.dz = 0;
            state.dropY = 0;
            state.rx = 0;
            state.rz = 0;
            state.dropped = false;
            tile.mesh.position.set(tile.x, -HALF + 0.08, tile.z);
            tile.mesh.rotation.set(0, 0, 0);
          } else if (elapsed < tile.breakAt) {
            const rattle = Math.sin(elapsed * 64 + tile.breakAt * 10) * 0.055;
            state.dx = rattle * 0.4;
            state.dz = 0;
            state.dropY = 0.06;
            state.rx = rattle * 0.8;
            state.rz = -rattle * 0.6;
            state.dropped = false;
            tile.mesh.position.set(tile.x + state.dx, -HALF + 0.08 - state.dropY, tile.z);
            tile.mesh.rotation.set(state.rx, 0, state.rz);
          } else {
            droppedCount++;
            const dtDrop = elapsed - tile.breakAt;
            const dropY = Math.min(48, 0.5 * 34 * dtDrop * dtDrop);
            state.dx = 0;
            state.dz = 0;
            state.dropY = dropY;
            state.rx = tile.wx * dtDrop;
            state.rz = tile.wz * dtDrop;
            state.dropped = true;
            tile.mesh.position.set(tile.x, -HALF + 0.08 - dropY, tile.z);
            tile.mesh.rotation.set(state.rx, 0, state.rz);
          }
        }
        abyssGridDropY = droppedCount > 0 ? Math.min(48, 0.5 * 22 * Math.max(0, elapsed - 0.90) * Math.max(0, elapsed - 0.90)) : 0;
        abyssDropDepth = clamp01(0.06 + (droppedCount / abyssTiles.length) * 0.94);
        abyssUnderLight.intensity = lerp(14, 28, abyssDropDepth);
        if (elapsed >= cutAt) {
          const shaftActive = elapsed >= plummetAt;
          ribOffset = shaftActive ? ((elapsed - plummetAt) * 26) % 5.2 : 0;
          abyssStreakMat.opacity = shaftActive ? 0.82 : 0.24;
          trapLight.color.set('#dce4ee');
          trapLight.position.set(0, -HALF + 1.2, 0);
          trapLight.intensity = shaftActive ? 1.8 : 1.4;
        } else {
          abyssStreakMat.opacity = 0;
          trapLight.color.set('#e4eaf2');
          trapLight.position.set(0, -HALF + 2.2, 0);
          trapLight.intensity = 0.8 + 0.9 * smooth01(elapsed / cutAt);
        }
      } else {
        const aft = elapsed - resealStart;
        const resealDur = 2.65;
        const sealT = smooth01(aft / resealDur);
        const gridU = clamp01((aft - 0.50) / 1.45);
        const gridRem = 1 - gridU;
        abyssDropDepth = lerp(1.0, 0, sealT);
        abyssGridDropY = 42 * gridRem * gridRem;
        abyssUnderLight.intensity = 28 * (1 - sealT);
        const boltT = smooth01((aft - 2.20) / 0.45);
        for (const b of abyssBolts) b.mesh.position.y = lerp(-HALF + 0.93, -HALF + 0.18, boltT);
        for (let i = 0; i < abyssTiles.length; i++) {
          const tile = abyssTiles[i];
          const state = abyssTileStates[i];
          const revIdx = (abyssTiles.length - 1) - i;
          const riseStart = revIdx * 0.22;
          const riseDur = 0.82;
          const u = clamp01((aft - riseStart) / riseDur);
          const rem = 1 - u;
          const dropY = 48 * rem * rem;
          state.dx = 0;
          state.dz = 0;
          state.dropY = dropY;
          state.rx = tile.wx * 1.45 * rem * rem;
          state.rz = tile.wz * 1.45 * rem * rem;
          state.dropped = rem > 0;
          tile.mesh.position.set(tile.x, -HALF + 0.08 - dropY, tile.z);
          tile.mesh.rotation.set(state.rx, 0, state.rz);
        }
        abyssStreakMat.opacity = 0.78 * (1 - smooth01(aft / 1.2));
        trapLight.color.set('#b8c4d0');
        trapLight.position.set(0, -HALF + 1.4, 0);
        trapLight.intensity = Math.max(0.15, 1.2 * Math.exp(-aft * 0.85));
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
      const fireStart = TRAP_CUTSCENE_TIMING.TURRET_FIRE_START;
      const dropAt = TRAP_CUTSCENE_TIMING.TURRET_DROP_AT;
      const stopAt = TRAP_CUTSCENE_TIMING.TURRET_STOP_AT;
      const barrageDur = Math.max(0.5, stopAt - fireStart);
      const standY = -HALF + 3.6;
      const floorY = -HALF + 0.55;
      if (elapsed < fireStart) {
        const telT = smooth01(elapsed / fireStart);
        const drop = smooth01(elapsed / 0.55);
        turretFiring = false;
        turretRoundsFired = 0;
        laserMat.opacity = 0.82;
        turretBloodInst.visible = false;
        turretGibletInst.visible = false;
        turretSparkInst.visible = false;
        const sweep = (1 - telT) * 3.4 * Math.sin(elapsed * 2.8);
        turretAimPos.set(turretTargetX + sweep, standY, turretTargetZ - sweep * 0.5);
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
        trapLight.position.set(turretTargetX, standY + 0.5, turretTargetZ);
        trapLight.intensity = 1.6 + 1.8 * telT;
        for (let i = 0; i < CASING_COUNT; i++) {
          turretDummy.position.set(0, -HALF - 4, 0);
          turretDummy.scale.setScalar(0.001);
          turretDummy.updateMatrix();
          casingsMesh.setMatrixAt(i, turretDummy.matrix);
        }
      } else if (elapsed < stopAt) {
        const t = elapsed - fireStart;
        const frac = clamp01(t / barrageDur);
        const dropT = smooth01((elapsed - dropAt) / 0.65);
        const aimY = lerp(standY, floorY, dropT) + Math.cos(t * 29) * 0.35;
        const aimX = turretTargetX + Math.sin(t * 34) * 0.45;
        const aimZ = turretTargetZ + Math.cos(t * 23) * 0.35;
        turretFiring = true;
        turretRoundsFired = Math.min(CASING_COUNT, Math.max(1, Math.floor(frac * CASING_COUNT)));
        laserMat.opacity = 0.88;
        turretAimPos.set(aimX, aimY, aimZ);
        const osc = Math.sin(t * 58);
        for (let idx = 0; idx < turretPods.length; idx++) {
          const p = turretPods[idx];
          p.mount.position.y = p.y;
          p.swivel.lookAt(turretAimPos);
          const dist = Math.max(2.4, Math.hypot(turretAimPos.x - p.x, turretAimPos.y - p.y, turretAimPos.z - p.z));
          p.laser.visible = true;
          p.laser.scale.set(1, dist, 1);
          p.laser.position.set(0, -0.09, dist * 0.5);
          const hot = idx === 0 ? osc > 0.05 : osc < -0.05;
          p.tracer.visible = hot;
          const beamLen = Math.max(0.5, dist - 2.2);
          p.tracer.scale.set(1, beamLen, 1);
          p.tracer.position.set(0, 0, 2.2 + beamLen * 0.5);
          p.flash.visible = hot;
        }
        trapLight.color.set('#ffaa44');
        trapLight.position.set(turretTargetX, aimY + 1.2, turretTargetZ);
        trapLight.intensity = Math.abs(osc) > 0.1 ? 7.5 : 2.4;

        for (let i = 0; i < CASING_COUNT; i++) {
          const c = casingSeeds[i];
          const fireAt = c.fireFrac * barrageDur;
          if (t < fireAt) {
            turretDummy.position.set(0, -HALF - 4, 0);
            turretDummy.scale.setScalar(0.001);
          } else {
            const age = Math.min(1, (t - fireAt) / 0.55);
            const pod = turretPods[c.podIdx];
            turretDummy.position.set(lerp(pod.x, c.rx, age), lerp(pod.y - 0.1, -HALF + 0.03, age * age), lerp(pod.z, c.rz, age));
            turretDummy.rotation.set(c.rotX + (1 - age) * 6, c.rotY, 0);
            turretDummy.scale.setScalar(1);
          }
          turretDummy.updateMatrix();
          casingsMesh.setMatrixAt(i, turretDummy.matrix);
        }

        // Arterial exit-wound blood spray slugs
        turretBloodInst.visible = true;
        for (let i = 0; i < TURRET_BLOOD_COUNT; i++) {
          const b = turretBloodSeeds[i];
          const age = ((t + b.phase * b.cycle) % b.cycle);
          const bx = Math.max(-HALF + 0.12, Math.min(HALF - 0.12, turretTargetX + b.ox + b.vx * age));
          const bz = Math.max(-HALF + 0.12, Math.min(HALF - 0.12, turretTargetZ + b.oz + b.vz * age));
          const minBy = chamberFloorY(bx, bz) + 0.04;
          const by = Math.max(minBy, aimY + b.oy * (1 - dropT * 0.65) + b.vy * age - 4.9 * age * age);
          const vyNow = b.vy - 9.8 * age;
          turretDirVec.set(b.vx, vyNow, b.vz);
          const spd = turretDirVec.length();
          if (spd > 0.001) turretDirVec.divideScalar(spd);
          else turretDirVec.set(0, -1, 0);
          turretDummy.position.set(bx, by, bz);
          turretDummy.quaternion.setFromUnitVectors(turretUpVec, turretDirVec);
          turretDummy.scale.set(b.sx, b.sy, b.sx);
          turretDummy.updateMatrix();
          turretBloodInst.setMatrixAt(i, turretDummy.matrix);
        }
        turretBloodInst.instanceMatrix.needsUpdate = true;

        // Staggered tumbling flesh/giblet chunks
        turretGibletInst.visible = true;
        for (let i = 0; i < TURRET_GIBLET_COUNT; i++) {
          const g = turretGibletSeeds[i];
          const fireAt = g.fireFrac * barrageDur;
          if (t < fireAt) {
            turretDummy.position.set(0, -HALF - 4, 0);
            turretDummy.scale.setScalar(0.001);
          } else {
            const age = t - fireAt;
            const rawX = turretTargetX + g.ox + g.vx * age;
            const rawZ = turretTargetZ + g.oz + g.vz * age;
            const gx = Math.max(-HALF + 0.18, Math.min(HALF - 0.18, rawX));
            const gz = Math.max(-HALF + 0.18, Math.min(HALF - 0.18, rawZ));
            const minGy = chamberFloorY(gx, gz) + 0.06;
            const gDropT = smooth01((fireAt + fireStart - dropAt) / 0.65);
            const startY = lerp(standY, floorY + 0.25, gDropT);
            const rawY = startY + g.vy * age - 6.8 * age * age;
            const landed = rawY <= minGy;
            const gy = landed ? minGy : rawY;
            const rotT = landed ? Math.min(age, 0.85) : age;
            turretDummy.position.set(gx, gy, gz);
            turretDummy.rotation.set(g.rx * rotT, g.ry * rotT, g.rz * rotT);
            turretDummy.scale.setScalar(g.scale);
          }
          turretDummy.updateMatrix();
          turretGibletInst.setMatrixAt(i, turretDummy.matrix);
        }
        turretGibletInst.instanceMatrix.needsUpdate = true;

        // Ricochet sparks spraying off floor hatch & walls
        turretSparkInst.visible = true;
        for (let i = 0; i < TURRET_SPARK_COUNT; i++) {
          const sp = turretSparkSeeds[i];
          const age = ((t + sp.phase * sp.cycle) % sp.cycle);
          const sx = Math.max(-HALF + 0.15, Math.min(HALF - 0.15, turretTargetX + sp.ox + sp.vx * age));
          const sz = Math.max(-HALF + 0.15, Math.min(HALF - 0.15, turretTargetZ + sp.oz + sp.vz * age));
          const sy = Math.max(chamberFloorY(sx, sz) + 0.05, -HALF + 0.25 + sp.vy * age - 6.2 * age * age);
          turretDummy.position.set(sx, sy, sz);
          turretDummy.rotation.set(age * 9, Math.atan2(sp.vx, sp.vz), 0);
          turretDummy.scale.set(1, 1, Math.max(0.4, 1.3 - age * 2.2));
          turretDummy.updateMatrix();
          turretSparkInst.setMatrixAt(i, turretDummy.matrix);
        }
        turretSparkInst.instanceMatrix.needsUpdate = true;

        turretWallBlood.setOpacity(0.86 * frac);
        const puddleProg = clamp01(t / (barrageDur * 0.85));
        turretPuddle.setProgress(0.82 * puddleProg, 0.25 + 0.75 * puddleProg, turretTargetX, turretTargetZ);
      } else {
        const aft = elapsed - stopAt;
        turretFiring = false;
        turretRoundsFired = CASING_COUNT;
        laserMat.opacity = 0.22;
        turretBloodInst.visible = false;
        turretSparkInst.visible = false;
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
        turretGibletInst.visible = true;
        for (let i = 0; i < TURRET_GIBLET_COUNT; i++) {
          const g = turretGibletSeeds[i];
          const gx = Math.max(-HALF + 0.18, Math.min(HALF - 0.18, turretTargetX + g.ox + g.vx * 0.85));
          const gz = Math.max(-HALF + 0.18, Math.min(HALF - 0.18, turretTargetZ + g.oz + g.vz * 0.85));
          turretDummy.position.set(gx, chamberFloorY(gx, gz) + 0.06, gz);
          turretDummy.rotation.set(g.rx * 0.85, g.ry * 0.85, g.rz * 0.85);
          turretDummy.scale.setScalar(g.scale);
          turretDummy.updateMatrix();
          turretGibletInst.setMatrixAt(i, turretDummy.matrix);
        }
        turretGibletInst.instanceMatrix.needsUpdate = true;
        turretWallBlood.setOpacity(0.86);
        turretPuddle.setProgress(0.82, 1.0, turretTargetX, turretTargetZ);
        trapLight.color.set('#aa2a20');
        trapLight.position.set(0, 2.2, 0);
        trapLight.intensity = Math.max(0.25, 2.0 * Math.exp(-aft * 0.8));
      }
      casingsMesh.instanceMatrix.needsUpdate = true;
      return true;
    }

    if (type === 'hemorrhage-dart') {
      const bound = HALF - 0.3;
      const strikeAt = TRAP_CUTSCENE_TIMING.DART_STRIKE_AT;
      const pullAt = TRAP_CUTSCENE_TIMING.DART_PULL_AT;
      const volleyAt = TRAP_CUTSCENE_TIMING.DART_VOLLEY_AT;
      const cutAt = TRAP_CUTSCENE_TIMING.DART_CUT_AT;
      const burstAt = TRAP_CUTSCENE_TIMING.DART_BURST_AT;
      const chestY = -HALF + 4.15;
      const chestZ = dartTargetZ - 0.60;
      const portZ = -HALF + 0.20;
      const bloatNow = elapsed >= cutAt && elapsed < burstAt
        ? smooth01((elapsed - cutAt) / Math.max(0.1, burstAt - cutAt))
        : (elapsed >= burstAt ? 1.0 : 0);

      // Update 12 omni-directional volley darts from all 4 walls
      if (elapsed < volleyAt || elapsed >= burstAt) {
        for (const vd of volleyDarts) vd.mesh.visible = false;
      } else {
        const swellScale = 1 + bloatNow * 0.55;
        for (const vd of volleyDarts) {
          const dtV = elapsed - (volleyAt + vd.launchOff);
          if (dtV < 0) {
            vd.mesh.visible = false;
            continue;
          }
          vd.mesh.visible = true;
          const flyT = clamp01(dtV / 0.22);
          const tx = dartTargetX + vd.cfg.ox * swellScale;
          const ty = -HALF + 3.2 + vd.cfg.oy;
          const tz = dartTargetZ + vd.cfg.oz * swellScale;
          vd.mesh.position.set(
            lerp(vd.cfg.px, tx, flyT),
            lerp(vd.cfg.py, ty, flyT),
            lerp(vd.cfg.pz, tz, flyT)
          );
          vd.mesh.lookAt(dartTargetX, -HALF + 3.2, dartTargetZ);
        }
      }

      if (elapsed < strikeAt) {
        // Primary dart rockets straight out of front wall port into player's chest
        const flyT = clamp01(elapsed / Math.max(0.1, strikeAt));
        dartBurst = false;
        dartBloat = 0;
        dartMesh.visible = true;
        dartGibletInst.visible = false;
        dartMesh.position.set(lerp(0, dartTargetX, flyT), lerp(-HALF + 4.35, chestY, flyT), lerp(portZ, chestZ, flyT));
        dartMesh.lookAt(dartTargetX, chestY, dartTargetZ + 1);
        dartSplatMat.opacity = 0;
        dartWallBlood.reset();
        dartPuddle.reset();
        trapLight.color.set('#d8222a');
        trapLight.position.set(dartTargetX, chestY + 0.3, dartTargetZ);
        trapLight.intensity = 1.6 + 1.4 * flyT;
      } else if (elapsed < pullAt) {
        // Embedded glowing crimson dart sticks clearly out of the chest as player looks down
        dartBurst = false;
        dartBloat = 0;
        dartMesh.visible = true;
        dartGibletInst.visible = false;
        const throb = Math.sin((elapsed - strikeAt) * 32) * 0.015;
        dartMesh.position.set(dartTargetX, chestY, chestZ + throb);
        dartMesh.rotation.set(0.32, 0, 0);
        dartSplatMat.opacity = 0;
        dartWallBlood.reset();
        dartPuddle.reset();
        trapLight.color.set('#ff303c');
        trapLight.position.set(dartTargetX, chestY + 0.4, chestZ - 0.3);
        trapLight.intensity = 2.4;
      } else if (elapsed < cutAt) {
        // Real explorer hand pulls dart out and rotates it right in front of the lens (synced with updateDartGrapple)
        const pullT = smooth01((elapsed - pullAt) / 0.48);
        const inspectT = Math.max(0, elapsed - (pullAt + 0.48));
        const swayX = Math.sin(inspectT * 1.9) * 0.08;
        const swayY = Math.cos(inspectT * 2.4) * 0.04;
        dartBurst = false;
        dartBloat = 0;
        dartMesh.visible = true;
        dartGibletInst.visible = false;
        dartMesh.position.set(
          lerp(dartTargetX, dartTargetX + 0.04 + swayX, pullT),
          lerp(chestY, -HALF + 5.26 + swayY, pullT),
          lerp(chestZ, dartTargetZ - 1.18, pullT)
        );
        dartMesh.rotation.set(
          lerp(0.32, 0.25 + Math.sin(inspectT * 2.4) * 0.18, pullT),
          lerp(0, Math.PI * 0.45 + Math.sin(inspectT * 1.9) * 0.48, pullT),
          lerp(0, -0.22, pullT)
        );
        dartSplatMat.opacity = 0;
        dartWallBlood.reset();
        dartPuddle.reset();
        trapLight.color.set('#ff3a42');
        trapLight.position.set(dartTargetX + 0.15, -HALF + 5.42, dartTargetZ - 1.32);
        trapLight.intensity = 2.2;
      } else if (elapsed < burstAt) {
        // Cut to third person: primary dart vanishes, all 12 wall darts expand with the bloating body
        dartBurst = false;
        dartBloat = bloatNow;
        dartMesh.visible = false;
        dartGibletInst.visible = false;
        dartSplatMat.opacity = 0;
        dartWallBlood.reset();
        dartPuddle.reset();
        trapLight.color.set('#e81a24');
        trapLight.position.set(dartTargetX, -HALF + 4.0, dartTargetZ);
        trapLight.intensity = 2.6 + 4.2 * dartBloat;
      } else {
        // Hyperbaric burst & crimson aftermath
        dartBurst = true;
        dartBloat = 1.0;
        dartMesh.visible = false;
        const burstElapsed = elapsed - burstAt;
        const burstT = smooth01(burstElapsed / 0.85);
        dartSplatMat.opacity = burstElapsed > 2.2
          ? Math.max(0, 0.55 * (1 - (burstElapsed - 2.2) / 1.4))
          : 0.92 * (1 - burstT * 0.35);
        dartWallBlood.setOpacity(0.88 * burstT);
        dartPuddle.setProgress(0.84, lerp(0.2, 1.0, burstT), dartTargetX, dartTargetZ);
        trapLight.color.set(burstElapsed > 2.2 ? '#7a0c10' : '#ff1c24');
        trapLight.position.set(dartTargetX, -HALF + lerp(3.4, 1.8, clamp01(burstElapsed / 2.2)), dartTargetZ);
        trapLight.intensity = burstElapsed > 2.2
          ? Math.max(0.25, 2.0 * Math.exp(-(burstElapsed - 2.2) * 0.9))
          : 6.2 * Math.exp(-burstElapsed * 1.4) + 1.4;

        if (burstElapsed <= 2.2) {
          for (let i = 0; i < DART_SPLAT_COUNT; i++) {
            const p = dartSplatSeeds[i];
            const dx = Math.max(-bound, Math.min(bound, dartTargetX + p.vx * burstElapsed));
            const dz = Math.max(-bound, Math.min(bound, dartTargetZ + p.vz * burstElapsed));
            dartSplatPos[i * 3] = dx;
            dartSplatPos[i * 3 + 1] = Math.max(chamberFloorY(dx, dz, 0.03), Math.min(HALF - 0.3, -HALF + 3.6 + p.vy * burstElapsed - 9.8 * burstElapsed * burstElapsed));
            dartSplatPos[i * 3 + 2] = dz;
          }
          dartSplatAttr.needsUpdate = true;
        }

        dartGibletInst.visible = true;
        const gAge = Math.min(burstElapsed, 1.05);
        for (let i = 0; i < DART_GIBLET_COUNT; i++) {
          const g = dartGibletSeeds[i];
          const gx = Math.max(-HALF + 0.18, Math.min(HALF - 0.18, dartTargetX + g.vx * gAge));
          const gz = Math.max(-HALF + 0.18, Math.min(HALF - 0.18, dartTargetZ + g.vz * gAge));
          const minGy = chamberFloorY(gx, gz) + 0.06;
          const rawY = -HALF + 3.6 + g.vy * gAge - 8.2 * gAge * gAge;
          const landed = rawY <= minGy;
          const gy = landed ? minGy : rawY;
          const rotT = landed ? Math.min(gAge, 0.85) : gAge;
          dartDummy.position.set(gx, gy, gz);
          dartDummy.rotation.set(g.rx * rotT, g.ry * rotT, g.rz * rotT);
          dartDummy.scale.setScalar(g.scale);
          dartDummy.updateMatrix();
          dartGibletInst.setMatrixAt(i, dartDummy.matrix);
        }
        dartGibletInst.instanceMatrix.needsUpdate = true;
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
    getFloodDepth: () => Math.max(0.02, floodLevel * (HALF * 1.92)),
    isSphereVisible: () => sphereGroup.visible,
    isSphereLatched: () => sphereLatched,
    getSphereSprayIntensity: () => sphereSprayIntensity,
    isGammaVisible: () => gammaGroup.visible,
    getGammaDose: () => gammaDose,
    abyssBoltCount: ABYSS_BOLT_COUNT,
    isAbyssVisible: () => abyssGroup.visible,
    getAbyssDropDepth: () => abyssDropDepth,
    getAbyssTileStates: () => abyssTileStates,
    getAbyssGridDropY: () => abyssGridDropY,
    turretPodCount: TURRET_POD_COUNT,
    isTurretVisible: () => turretGroup.visible,
    isTurretFiring: () => turretFiring,
    getTurretRoundsFired: () => turretRoundsFired,
    isDartVisible: () => dartGroup.visible,
    getDartBloat: () => dartBloat,
    isDartBurst: () => dartBurst
  };
}
