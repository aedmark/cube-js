import {
  HALF,
  TRAP_CUTSCENE_TIMING,
  chamberFloorY,
  clamp01,
  createBloodPool,
  createWallBloodSplatters,
  lerp,
  smooth01
} from './shared.mjs';

export function createHorrorTraps(T, { root, trapLight, maps }) {
  const { puffMap, dropletSpriteMap, bloodSplatterMap } = maps ?? {};

  let lcg = 0x51a7c3d9;
  const nextRand = () => {
    lcg = (Math.imul(lcg, 1664525) + 1013904223) >>> 0;
    return lcg / 0xffffffff;
  };

  const ironMat = new T.MeshStandardMaterial({
    color: '#20242a',
    metalness: 0.86,
    roughness: 0.42
  });
  const rustIronMat = new T.MeshStandardMaterial({
    color: '#342620',
    metalness: 0.72,
    roughness: 0.56
  });
  const spikeSteelMat = new T.MeshStandardMaterial({
    color: '#9ca8b4',
    metalness: 0.94,
    roughness: 0.22
  });
  const voidMat = new T.MeshBasicMaterial({
    color: '#030508'
  });

  // P24-01: HULL-BREACH VACUUM GRATE ('vacuum-breach') — Alien: Resurrection / Total Recall homage
  const VAC_STREAK_COUNT = 180;
  const VAC_GORE_COUNT = 140;
  const VAC_PETAL_COUNT = 6;
  const vacDummy = new T.Object3D();
  const vacDirVec = new T.Vector3();
  const vacUpVec = new T.Vector3(0, 1, 0);
  const vacCenterY = -HALF + 4.0;
  const vacWallZ = -HALF + 0.08;

  const vacGroup = new T.Group();
  vacGroup.visible = false;

  const vacCollar = new T.Mesh(new T.TorusGeometry(0.92, 0.14, 10, 24), ironMat);
  vacCollar.position.set(0, vacCenterY, vacWallZ + 0.08);
  vacGroup.add(vacCollar);

  const vacBacking = new T.Mesh(new T.CircleGeometry(0.88, 24), voidMat);
  vacBacking.position.set(0, vacCenterY, vacWallZ + 0.02);
  vacGroup.add(vacBacking);

  // Steel mesh cross-grate across the 12-inch breach iris
  const barGeo = new T.BoxGeometry(1.76, 0.055, 0.05);
  for (const off of [-0.52, -0.26, 0, 0.26, 0.52]) {
    const hb = new T.Mesh(barGeo, spikeSteelMat);
    hb.position.set(0, vacCenterY + off, vacWallZ + 0.11);
    const vb = new T.Mesh(barGeo, spikeSteelMat);
    vb.position.set(off, vacCenterY, vacWallZ + 0.11);
    vb.rotation.z = Math.PI / 2;
    vacGroup.add(hb, vb);
  }

  // 6 pivoting iris shutter petals sealing the grate before & after extrusion
  const vacPetals = [];
  const petalGeo = new T.BoxGeometry(0.86, 0.42, 0.06);
  for (let i = 0; i < VAC_PETAL_COUNT; i++) {
    const ang = (i / VAC_PETAL_COUNT) * Math.PI * 2;
    const pivot = new T.Group();
    pivot.position.set(Math.cos(ang) * 0.92, vacCenterY + Math.sin(ang) * 0.92, vacWallZ + 0.16);
    pivot.rotation.z = ang;
    const leaf = new T.Mesh(petalGeo, rustIronMat);
    leaf.position.set(-0.42, 0, 0);
    pivot.add(leaf);
    vacGroup.add(pivot);
    vacPetals.push({ pivot, baseAng: ang });
  }

  // High-speed intake wind streaks funneling from the chamber into the grate
  const vacStreakPos = new Float32Array(VAC_STREAK_COUNT * 3);
  const vacStreakGeo = new T.BufferGeometry();
  const vacStreakAttr = new T.BufferAttribute(vacStreakPos, 3);
  vacStreakGeo.setAttribute('position', vacStreakAttr);
  const vacStreakMat = new T.PointsMaterial({
    color: '#d8e8f5',
    map: puffMap || null,
    size: 0.24,
    blending: T.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const vacStreaks = new T.Points(vacStreakGeo, vacStreakMat);
  vacGroup.add(vacStreaks);

  const vacStreakSeeds = [];
  for (let i = 0; i < VAC_STREAK_COUNT; i++) {
    vacStreakSeeds.push({
      ox: (nextRand() - 0.5) * (HALF * 1.7),
      oy: -HALF + 0.5 + nextRand() * (HALF * 1.8),
      oz: -HALF + 1.8 + nextRand() * (HALF * 1.65),
      phase: nextRand(),
      speed: 1.5 + nextRand() * 2.2
    });
  }

  // 3D crimson extrusion slugs blasted through the grate
  const VAC_BONE_COUNT = 36;
  const vacGoreGeo = new T.SphereGeometry(0.065, 5, 5);
  const vacGoreMat = new T.MeshStandardMaterial({
    color: '#88050b',
    emissive: '#320205',
    emissiveIntensity: 0.24,
    roughness: 0.14,
    metalness: 0.05
  });
  const vacGoreInst = new T.InstancedMesh(vacGoreGeo, vacGoreMat, VAC_GORE_COUNT);
  vacGoreInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  vacGoreInst.frustumCulled = false;
  vacGoreInst.visible = false;
  vacGroup.add(vacGoreInst);

  // 3D bone-white splinters blasted through during Stage 2
  const vacBoneGeo = new T.BoxGeometry(0.05, 0.28, 0.05);
  const vacBoneMat = new T.MeshStandardMaterial({
    color: '#e6dfd0',
    emissive: '#2e1616',
    emissiveIntensity: 0.16,
    roughness: 0.45,
    metalness: 0.06
  });
  const vacBoneInst = new T.InstancedMesh(vacBoneGeo, vacBoneMat, VAC_BONE_COUNT);
  vacBoneInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  vacBoneInst.frustumCulled = false;
  vacBoneInst.visible = false;
  vacGroup.add(vacBoneInst);

  const vacBoneSeeds = [];
  for (let i = 0; i < VAC_BONE_COUNT; i++) {
    vacBoneSeeds.push({
      ox: (nextRand() - 0.5) * 0.95,
      oy: (nextRand() - 0.5) * 0.95,
      fireFrac: i / VAC_BONE_COUNT,
      rx: (nextRand() - 0.5) * 14,
      ry: (nextRand() - 0.5) * 14,
      scale: 0.75 + nextRand() * 0.9
    });
  }

  const vacGoreSeeds = [];
  for (let i = 0; i < VAC_GORE_COUNT; i++) {
    vacGoreSeeds.push({
      ox: (nextRand() - 0.5) * 1.15,
      oy: (nextRand() - 0.5) * 1.15,
      speed: 2.8 + nextRand() * 5.2,
      phase: nextRand(),
      cycle: 0.28 + nextRand() * 0.24,
      sx: 0.55 + nextRand() * 0.85,
      sy: 1.8 + nextRand() * 2.2
    });
  }

  const vacCollarBloodMat = new T.MeshBasicMaterial({
    color: '#6e040a',
    map: bloodSplatterMap || puffMap || null,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const vacCollarBlood = new T.Mesh(new T.PlaneGeometry(3.8, 3.8), vacCollarBloodMat);
  vacCollarBlood.position.set(0, vacCenterY, vacWallZ + 0.03);
  vacGroup.add(vacCollarBlood);

  const vacPuddle = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 3.6,
    hatchRadius: 2.15,
    color: '#6a040a'
  });
  vacGroup.add(vacPuddle.group);

  root.add(vacGroup);

  let vacAperture = 0;
  let vacExtruding = false;

  // P24-02: PNEUMATIC IRON MAIDEN ('iron-maiden') — Sleepy Hollow / Gothic Horror homage
  const MAIDEN_DRIP_COUNT = 48;
  const MAIDEN_SPIKES_PER_HALF = 24;
  const maidenDummy = new T.Object3D();
  const maidenGroup = new T.Group();
  maidenGroup.visible = false;

  const maidenStage = new T.Group();
  maidenGroup.add(maidenStage);

  const MAIDEN_R = 1.52;
  const MAIDEN_H = 6.2;
  const maidenShellMat = new T.MeshStandardMaterial({
    color: '#25262a',
    metalness: 0.78,
    roughness: 0.48,
    side: T.DoubleSide
  });
  const maidenSpikeGeo = new T.ConeGeometry(0.055, 0.85, 6);
  const maidenUp = new T.Vector3(0, 1, 0);
  const maidenInward = new T.Vector3();
  const addSpikesAlongArc = (parent, centerX, thetaStart, thetaLen, count) => {
    const rows = 6;
    const cols = Math.max(1, Math.round(count / rows));
    for (let r = 0; r < rows; r++) {
      const sy = 0.85 + r * 0.84;
      for (let c = 0; c < cols; c++) {
        const frac = (c + 0.5) / cols;
        const ang = thetaStart + 0.14 + frac * (thetaLen - 0.28);
        const rx = Math.sin(ang) * (MAIDEN_R - 0.42);
        const rz = Math.cos(ang) * (MAIDEN_R - 0.42);
        const sp = new T.Mesh(maidenSpikeGeo, spikeSteelMat);
        sp.position.set(centerX + rx, sy, rz);
        maidenInward.set(-Math.sin(ang), 0, -Math.cos(ang));
        sp.quaternion.setFromUnitVectors(maidenUp, maidenInward);
        parent.add(sp);
      }
    }
  };

  // Stationary curved back half (-Z, θ in [π/2, 3π/2]) + vertical hinge barrels at (±R, 0)
  const maidenBack = new T.Group();
  const backShell = new T.Mesh(
    new T.CylinderGeometry(MAIDEN_R, MAIDEN_R, MAIDEN_H, 16, 1, false, Math.PI * 0.5, Math.PI),
    maidenShellMat
  );
  backShell.position.set(0, MAIDEN_H / 2, 0);
  maidenBack.add(backShell);
  const backBandGeo = new T.CylinderGeometry(MAIDEN_R + 0.05, MAIDEN_R + 0.05, 0.14, 16, 1, true, Math.PI * 0.5, Math.PI);
  for (const ty of [0.35, 2.2, 4.1, 5.95]) {
    const band = new T.Mesh(backBandGeo, rustIronMat);
    band.position.set(0, ty, 0);
    maidenBack.add(band);
  }
  const hingeGeo = new T.CylinderGeometry(0.10, 0.10, MAIDEN_H, 8);
  for (const s of [-1, 1]) {
    const barrel = new T.Mesh(hingeGeo, rustIronMat);
    barrel.position.set(s * MAIDEN_R, MAIDEN_H / 2, 0);
    maidenBack.add(barrel);
  }
  addSpikesAlongArc(maidenBack, 0, Math.PI * 0.5, Math.PI, 24);
  maidenStage.add(maidenBack);

  // Twin front-hinged doors pivoting cleanly outward from (±R, 0, 0) away from the explorer
  const buildMaidenDoor = (side) => {
    const pivot = new T.Group();
    pivot.position.set(side * MAIDEN_R, 0, 0);
    const thetaStart = side < 0 ? Math.PI * 1.5 : 0;
    const thetaLen = Math.PI * 0.5;
    const shell = new T.Mesh(
      new T.CylinderGeometry(MAIDEN_R, MAIDEN_R, MAIDEN_H, 12, 1, false, thetaStart, thetaLen),
      maidenShellMat
    );
    shell.position.set(-side * MAIDEN_R, MAIDEN_H / 2, 0);
    pivot.add(shell);

    const doorBandGeo = new T.CylinderGeometry(MAIDEN_R + 0.05, MAIDEN_R + 0.05, 0.14, 12, 1, true, thetaStart, thetaLen);
    for (const ty of [0.35, 2.2, 4.1, 5.95]) {
      const band = new T.Mesh(doorBandGeo, rustIronMat);
      band.position.set(-side * MAIDEN_R, ty, 0);
      pivot.add(band);
    }
    addSpikesAlongArc(pivot, -side * MAIDEN_R, thetaStart, thetaLen, 12);
    return pivot;
  };
  const maidenLeft = buildMaidenDoor(-1);
  const maidenRight = buildMaidenDoor(1);
  maidenStage.add(maidenLeft, maidenRight);

  const maidenDripGeo = new T.SphereGeometry(0.055, 5, 5);
  const maidenDripInst = new T.InstancedMesh(maidenDripGeo, vacGoreMat, MAIDEN_DRIP_COUNT);
  maidenDripInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  maidenDripInst.frustumCulled = false;
  maidenDripInst.visible = false;
  maidenGroup.add(maidenDripInst);

  const maidenDripSeeds = [];
  for (let i = 0; i < MAIDEN_DRIP_COUNT; i++) {
    const ang = nextRand() * Math.PI * 2;
    const rad = 1.25 + nextRand() * 0.45;
    maidenDripSeeds.push({
      x: Math.cos(ang) * rad,
      z: Math.sin(ang) * rad,
      phase: nextRand(),
      cycle: 0.38 + nextRand() * 0.35
    });
  }

  const maidenPuddle = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 4.2,
    hatchRadius: 2.22,
    color: '#6e050b'
  });
  maidenGroup.add(maidenPuddle.group);

  // Glowing floor-seam warning ring & rising steam puffs telegraphing the rising iron coffin
  const maidenRingMat = new T.MeshBasicMaterial({
    color: '#ff4824',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: T.DoubleSide
  });
  const maidenRing = new T.Mesh(new T.RingGeometry(1.48, 1.72, 24), maidenRingMat);
  maidenRing.rotation.x = -Math.PI / 2;
  maidenRing.position.set(0, -HALF + 0.06, 0);
  maidenGroup.add(maidenRing);

  const MAIDEN_STEAM_COUNT = 80;
  const maidenSteamPos = new Float32Array(MAIDEN_STEAM_COUNT * 3);
  const maidenSteamGeo = new T.BufferGeometry();
  const maidenSteamAttr = new T.BufferAttribute(maidenSteamPos, 3);
  maidenSteamGeo.setAttribute('position', maidenSteamAttr);
  const maidenSteamMat = new T.PointsMaterial({
    color: '#d8c2b0',
    map: puffMap || null,
    size: 0.45,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const maidenSteamPoints = new T.Points(maidenSteamGeo, maidenSteamMat);
  maidenGroup.add(maidenSteamPoints);

  const maidenSteamSeeds = [];
  for (let i = 0; i < MAIDEN_STEAM_COUNT; i++) {
    const ang = nextRand() * Math.PI * 2;
    maidenSteamSeeds.push({
      ang,
      rad: 1.48 + nextRand() * 0.30,
      phase: nextRand(),
      speed: 1.1 + nextRand() * 1.4
    });
  }

  root.add(maidenGroup);

  let maidenTargetX = 0;
  let maidenTargetZ = 0;
  let maidenClosure = 0;

  // P24-03: FLESH-EATING MICRO-SWARM ('locust-swarm') — The Mummy homage
  const SWARM_BUG_COUNT = 320;
  const SWARM_MIST_COUNT = 120;
  const swarmDummy = new T.Object3D();
  const swarmGroup = new T.Group();
  swarmGroup.visible = false;

  const ventCoords = [
    [-HALF + 0.25, -HALF + 0.55, -HALF + 0.25],
    [HALF - 0.25, -HALF + 0.55, -HALF + 0.25],
    [-HALF + 0.25, -HALF + 0.55, HALF - 0.25],
    [HALF - 0.25, -HALF + 0.55, HALF - 0.25]
  ];
  const swarmBugGeo = new T.OctahedronGeometry(0.068, 0);
  const swarmBugMat = new T.MeshStandardMaterial({
    color: '#101216',
    emissive: '#22140c',
    emissiveIntensity: 0.22,
    metalness: 0.90,
    roughness: 0.24
  });
  const swarmInst = new T.InstancedMesh(swarmBugGeo, swarmBugMat, SWARM_BUG_COUNT);
  swarmInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  swarmInst.frustumCulled = false;
  swarmGroup.add(swarmInst);

  const swarmSeeds = [];
  for (let i = 0; i < SWARM_BUG_COUNT; i++) {
    const v = ventCoords[i % ventCoords.length];
    swarmSeeds.push({
      vx: v[0],
      vy: v[1],
      vz: v[2],
      ang: nextRand() * Math.PI * 2,
      speed: 4.5 + nextRand() * 6.5,
      rad: 0.35 + nextRand() * 1.15,
      heightFrac: nextRand(),
      bobFreq: 3.5 + nextRand() * 5.0,
      scale: 0.75 + nextRand() * 0.75,
      delay: nextRand() * 0.45
    });
  }

  const swarmMistPos = new Float32Array(SWARM_MIST_COUNT * 3);
  const swarmMistGeo = new T.BufferGeometry();
  const swarmMistAttr = new T.BufferAttribute(swarmMistPos, 3);
  swarmMistGeo.setAttribute('position', swarmMistAttr);
  const swarmMistMat = new T.PointsMaterial({
    color: '#8e0810',
    map: dropletSpriteMap || puffMap || null,
    size: 0.42,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const swarmMistPoints = new T.Points(swarmMistGeo, swarmMistMat);
  swarmGroup.add(swarmMistPoints);

  const swarmMistSeeds = [];
  for (let i = 0; i < SWARM_MIST_COUNT; i++) {
    swarmMistSeeds.push({
      ang: nextRand() * Math.PI * 2,
      rad: 0.3 + nextRand() * 1.4,
      y: -HALF + 0.8 + nextRand() * 4.4,
      phase: nextRand()
    });
  }

  const swarmPuddle = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 3.8,
    hatchRadius: 2.18,
    color: '#6e050b'
  });
  swarmGroup.add(swarmPuddle.group);

  root.add(swarmGroup);

  let swarmTargetX = 0;
  let swarmTargetZ = 0;
  let swarmDensity = 0;

  // P24-04: THE MANGLE ROLLERS ('mangle-rollers') — The Mangler / Final Destination homage
  const MANGLE_SPARK_COUNT = 48;
  const MANGLE_BLOOD_COUNT = 140;
  const MANGLE_GIBLET_COUNT = 32;
  const mangleDummy = new T.Object3D();
  const mangleDirVec = new T.Vector3();
  const mangleUpVec = new T.Vector3(0, 1, 0);
  const mangleGroup = new T.Group();
  mangleGroup.visible = false;

  const manglePitBox = new T.Mesh(
    new T.BoxGeometry(3.32, 4.0, 3.32),
    new T.MeshBasicMaterial({ color: '#07090d', side: T.BackSide })
  );
  manglePitBox.position.set(0, -HALF - 2.0, 0);
  mangleGroup.add(manglePitBox);

  const manglePitRimGeo = new T.BoxGeometry(3.34, 0.14, 0.14);
  const manglePitRimGeoZ = new T.BoxGeometry(0.14, 0.14, 3.34);
  for (const s of [-1, 1]) {
    const rx = new T.Mesh(manglePitRimGeo, rustIronMat);
    rx.position.set(0, -HALF + 0.04, s * 1.62);
    const rz = new T.Mesh(manglePitRimGeoZ, rustIronMat);
    rz.position.set(s * 1.62, -HALF + 0.04, 0);
    mangleGroup.add(rx, rz);
  }

  // Twin recessed spiked grinders rise up from beneath into the 3.25x3.25 center floor hatch pit
  const mangleRollersPivot = new T.Group();
  mangleRollersPivot.position.set(0, -HALF - 3.6, 0);
  const buildRoller = (xPos) => {
    const pivot = new T.Group();
    pivot.position.set(xPos, 0, 0);
    const drum = new T.Mesh(new T.CylinderGeometry(0.68, 0.68, 3.12, 14), ironMat);
    drum.rotation.x = Math.PI / 2;
    pivot.add(drum);
    const toothGeo = new T.ConeGeometry(0.08, 0.30, 5);
    for (let row = 0; row < 6; row++) {
      const rz = -1.25 + row * 0.50;
      for (let t = 0; t < 6; t++) {
        const ang = (t / 6) * Math.PI * 2 + row * 0.32;
        const tooth = new T.Mesh(toothGeo, spikeSteelMat);
        tooth.position.set(Math.cos(ang) * 0.78, Math.sin(ang) * 0.78, rz);
        tooth.rotation.z = ang - Math.PI / 2;
        pivot.add(tooth);
      }
    }
    return pivot;
  };
  const rollerL = buildRoller(-0.84);
  const rollerR = buildRoller(0.84);
  mangleRollersPivot.add(rollerL, rollerR);
  mangleGroup.add(mangleRollersPivot);

  // Twin ceiling winch pulleys & hoist chains that lift and slowly lower the explorer
  const mangleChains = [];
  const pulleyGeo = new T.CylinderGeometry(0.28, 0.28, 0.16, 12);
  pulleyGeo.rotateZ(Math.PI / 2);
  const chainGeo = new T.CylinderGeometry(0.048, 0.048, 1.0, 6);
  const shackleGeo = new T.TorusGeometry(0.14, 0.04, 6, 10);
  for (const s of [-1, 1]) {
    const pulley = new T.Mesh(pulleyGeo, rustIronMat);
    pulley.position.set(s * 0.78, HALF - 0.18, 0);
    mangleGroup.add(pulley);
    const chain = new T.Mesh(chainGeo, spikeSteelMat);
    chain.position.set(s * 0.78, HALF - 1.5, 0);
    const shackle = new T.Mesh(shackleGeo, rustIronMat);
    shackle.position.set(s * 0.78, HALF - 2.0, 0);
    mangleGroup.add(chain, shackle);
    mangleChains.push({ chain, shackle, x: s * 0.78 });
  }

  const mangleSparkGeo = new T.BoxGeometry(0.03, 0.03, 0.22);
  const mangleSparkMat = new T.MeshBasicMaterial({
    color: '#ffd87a',
    transparent: true,
    opacity: 0.95,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const mangleSparkInst = new T.InstancedMesh(mangleSparkGeo, mangleSparkMat, MANGLE_SPARK_COUNT);
  mangleSparkInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mangleSparkInst.frustumCulled = false;
  mangleSparkInst.visible = false;
  mangleGroup.add(mangleSparkInst);

  const mangleSparkSeeds = [];
  for (let i = 0; i < MANGLE_SPARK_COUNT; i++) {
    const ang = nextRand() * Math.PI * 2;
    const spd = 2.4 + nextRand() * 5.2;
    mangleSparkSeeds.push({
      vx: Math.cos(ang) * spd,
      vy: 2.2 + nextRand() * 4.8,
      vz: Math.sin(ang) * spd * 0.6,
      phase: nextRand(),
      cycle: 0.28 + nextRand() * 0.25,
      oz: (nextRand() - 0.5) * 3.6
    });
  }

  const mangleBloodInst = new T.InstancedMesh(vacGoreGeo, vacGoreMat, MANGLE_BLOOD_COUNT);
  mangleBloodInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mangleBloodInst.frustumCulled = false;
  mangleBloodInst.visible = false;
  mangleGroup.add(mangleBloodInst);

  const mangleBloodSeeds = [];
  for (let i = 0; i < MANGLE_BLOOD_COUNT; i++) {
    const ang = nextRand() * Math.PI * 2;
    const spd = 1.6 + nextRand() * 4.2;
    mangleBloodSeeds.push({
      vx: Math.cos(ang) * spd,
      vy: 2.8 + nextRand() * 5.4,
      vz: Math.sin(ang) * spd * 0.7,
      phase: nextRand(),
      cycle: 0.45 + nextRand() * 0.35,
      oz: (nextRand() - 0.5) * 2.8,
      sx: 0.65 + nextRand() * 0.85,
      sy: 1.4 + nextRand() * 1.8
    });
  }

  const mangleGibletGeo = new T.DodecahedronGeometry(0.11, 0);
  const mangleGibletInst = new T.InstancedMesh(mangleGibletGeo, vacGoreMat, MANGLE_GIBLET_COUNT);
  mangleGibletInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mangleGibletInst.frustumCulled = false;
  mangleGibletInst.visible = false;
  mangleGroup.add(mangleGibletInst);

  const mangleGibletSeeds = [];
  for (let i = 0; i < MANGLE_GIBLET_COUNT; i++) {
    const ang = nextRand() * Math.PI * 2;
    const spd = 1.8 + nextRand() * 4.4;
    mangleGibletSeeds.push({
      vx: Math.cos(ang) * spd,
      vy: 2.2 + nextRand() * 4.2,
      vz: Math.sin(ang) * spd,
      fireFrac: i / MANGLE_GIBLET_COUNT,
      rx: (nextRand() - 0.5) * 12,
      ry: (nextRand() - 0.5) * 12,
      scale: 0.65 + nextRand() * 0.9
    });
  }

  const manglePuddle = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 4.5,
    hatchRadius: 2.25,
    color: '#6e050b'
  });
  mangleGroup.add(manglePuddle.group);

  root.add(mangleGroup);

  let mangleSpeed = 0;
  let mangleHatchDrop = 0;

  // P24-05: ELECTROMAGNETIC RAILGUN ('kinetic-railgun') — Eraser / The Expanse homage
  const RAIL_CHARGE_COUNT = 90;
  const RAIL_EXIT_COUNT = 120;
  const railDummy = new T.Object3D();
  const railDirVec = new T.Vector3();
  const railGroup = new T.Group();
  railGroup.visible = false;

  const railY = -HALF + 3.85;
  const railGlowMat = new T.MeshStandardMaterial({
    color: '#52c8ff',
    emissive: '#22aaff',
    emissiveIntensity: 0,
    metalness: 0.85,
    roughness: 0.20
  });
  const railCannon = new T.Group();
  railCannon.position.set(0, railY, -HALF + 1.8);
  const breech = new T.Mesh(new T.BoxGeometry(1.15, 0.95, 1.4), ironMat);
  breech.position.z = -1.2;
  railCannon.add(breech);
  const railBarGeo = new T.BoxGeometry(0.16, 0.24, 3.6);
  const railL = new T.Mesh(railBarGeo, railGlowMat);
  railL.position.set(-0.34, 0, 0.8);
  const railR = new T.Mesh(railBarGeo, railGlowMat);
  railR.position.set(0.34, 0, 0.8);
  railCannon.add(railL, railR);
  const coilGeo = new T.TorusGeometry(0.56, 0.06, 6, 14);
  for (let c = 0; c < 5; c++) {
    const coil = new T.Mesh(coilGeo, railGlowMat);
    coil.position.z = -0.3 + c * 0.65;
    railCannon.add(coil);
  }
  railGroup.add(railCannon);

  const railLaserMat = new T.MeshBasicMaterial({
    color: '#ff2222',
    transparent: true,
    opacity: 0.78,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const railLaser = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, HALF * 1.9, 6), railLaserMat);
  railLaser.rotation.x = Math.PI / 2;
  railLaser.position.set(0, railY, 0.6);
  railGroup.add(railLaser);

  const railBeamMat = new T.MeshBasicMaterial({
    color: '#9ee8ff',
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const railBeam = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, HALF * 1.95, 10), railBeamMat);
  railBeam.rotation.x = Math.PI / 2;
  railBeam.position.set(0, railY, 0.8);
  railGroup.add(railBeam);

  const railRings = [];
  const railRingGeo = new T.TorusGeometry(0.52, 0.045, 6, 20);
  const railRingMat = new T.MeshBasicMaterial({
    color: '#c8f2ff',
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  for (let i = 0; i < 4; i++) {
    const r = new T.Mesh(railRingGeo, railRingMat);
    r.position.set(0, railY, -HALF + 5.2 + i * 2.2);
    railGroup.add(r);
    railRings.push(r);
  }

  const railCraterMat = new T.MeshStandardMaterial({
    color: '#ff5518',
    emissive: '#ff4810',
    emissiveIntensity: 0,
    roughness: 0.45,
    metalness: 0.25
  });
  const railCrater = new T.Mesh(new T.CircleGeometry(0.68, 16), railCraterMat);
  railCrater.rotation.y = Math.PI;
  railCrater.position.set(0, railY, HALF - 0.06);
  railCrater.visible = false;
  railGroup.add(railCrater);

  const railChargePos = new Float32Array(RAIL_CHARGE_COUNT * 3);
  const railChargeGeo = new T.BufferGeometry();
  const railChargeAttr = new T.BufferAttribute(railChargePos, 3);
  railChargeGeo.setAttribute('position', railChargeAttr);
  const railChargeMat = new T.PointsMaterial({
    color: '#66d8ff',
    map: puffMap || null,
    size: 0.28,
    blending: T.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const railChargePoints = new T.Points(railChargeGeo, railChargeMat);
  railGroup.add(railChargePoints);

  const railChargeSeeds = [];
  for (let i = 0; i < RAIL_CHARGE_COUNT; i++) {
    railChargeSeeds.push({
      ang: nextRand() * Math.PI * 2,
      rad: 0.9 + nextRand() * 1.4,
      zOff: (nextRand() - 0.5) * 3.2,
      phase: nextRand()
    });
  }

  const railExitInst = new T.InstancedMesh(vacGoreGeo, vacGoreMat, RAIL_EXIT_COUNT);
  railExitInst.instanceMatrix.setUsage(T.DynamicDrawUsage);
  railExitInst.frustumCulled = false;
  railExitInst.visible = false;
  railGroup.add(railExitInst);

  const railExitSeeds = [];
  for (let i = 0; i < RAIL_EXIT_COUNT; i++) {
    railExitSeeds.push({
      vx: (nextRand() - 0.5) * 4.5,
      vy: (nextRand() - 0.35) * 4.2,
      vz: 4.5 + nextRand() * 9.5,
      phase: nextRand(),
      cycle: 0.35 + nextRand() * 0.28,
      sx: 0.55 + nextRand() * 0.85,
      sy: 1.5 + nextRand() * 2.1
    });
  }

  const railWallBlood = createWallBloodSplatters(T, {
    bloodMap: bloodSplatterMap,
    count: 18,
    color: '#6e040a',
    wallYMin: -HALF + 1.2,
    wallYMax: -HALF + 6.2
  });
  railGroup.add(railWallBlood.group);

  const railPuddle = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 3.6,
    hatchRadius: 2.18,
    color: '#6e050b'
  });
  railGroup.add(railPuddle.group);

  root.add(railGroup);

  let railFired = false;
  let railTargetX = 0;
  let railTargetZ = 1.2;

  // P24-06: HIGH-G CENTRIFUGE ROOM ('centrifuge-room') — Event Horizon / Cube Zero homage
  const CENT_STREAK_COUNT = 200;
  const CENT_DRUM_RADIUS = 5.85;
  const centGroup = new T.Group();
  centGroup.visible = false;

  // Assimilating cylindrical steel barrel (8 interlocking staves slide from ceiling/floor to form smooth smear wall)
  const centDrumGroup = new T.Group();
  const centDrumMat = new T.MeshStandardMaterial({
    color: '#46505c',
    metalness: 0.72,
    roughness: 0.34,
    emissive: '#0a121c',
    emissiveIntensity: 0.35,
    side: T.DoubleSide
  });
  const centDrumStaves = [];
  for (let i = 0; i < 8; i++) {
    const thetaStart = (i / 8) * Math.PI * 2;
    const thetaLength = (Math.PI * 2) / 8 + 0.018;
    const staveGeo = new T.CylinderGeometry(CENT_DRUM_RADIUS, CENT_DRUM_RADIUS, HALF * 1.94, 8, 1, true, thetaStart, thetaLength);
    const staveMesh = new T.Mesh(staveGeo, centDrumMat);
    const dir = i % 2 === 0 ? 1 : -1;
    staveMesh.position.y = dir * HALF * 1.9;
    staveMesh.visible = false;
    centDrumGroup.add(staveMesh);
    centDrumStaves.push({ mesh: staveMesh, dir, delay: (i % 4) * 0.08 });
  }
  centGroup.add(centDrumGroup);

  const centRotor = new T.Group();
  const centHub = new T.Mesh(new T.CylinderGeometry(1.15, 1.35, 0.55, 12), ironMat);
  centHub.position.set(0, HALF - 0.30, 0);
  centRotor.add(centHub);
  const centRingGeo = new T.TorusGeometry(CENT_DRUM_RADIUS - 0.08, 0.11, 8, 36);
  for (const ry of [-HALF + 0.75, 0, HALF - 0.75]) {
    const ring = new T.Mesh(centRingGeo, ironMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    centRotor.add(ring);
  }
  const centRibGeo = new T.BoxGeometry(0.10, HALF * 1.92, 0.10);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rib = new T.Mesh(centRibGeo, ironMat);
    rib.position.set(Math.sin(ang) * (CENT_DRUM_RADIUS - 0.06), 0, Math.cos(ang) * (CENT_DRUM_RADIUS - 0.06));
    rib.rotation.y = ang;
    centRotor.add(rib);
  }
  const centBarGeo = new T.BoxGeometry(0.18, HALF * 1.9, 0.08);
  const centBarMat = new T.MeshBasicMaterial({
    color: '#a8d0f0',
    transparent: true,
    opacity: 0.38,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const bar = new T.Mesh(centBarGeo, centBarMat);
    bar.position.set(Math.sin(ang) * (CENT_DRUM_RADIUS - 0.12), 0, Math.cos(ang) * (CENT_DRUM_RADIUS - 0.12));
    bar.rotation.y = ang;
    centRotor.add(bar);
  }
  centGroup.add(centRotor);

  const centStreakPos = new Float32Array(CENT_STREAK_COUNT * 3);
  const centStreakGeo = new T.BufferGeometry();
  const centStreakAttr = new T.BufferAttribute(centStreakPos, 3);
  centStreakGeo.setAttribute('position', centStreakAttr);
  const centStreakMat = new T.PointsMaterial({
    color: '#e6f0ff',
    map: puffMap || null,
    size: 0.28,
    blending: T.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const centStreaks = new T.Points(centStreakGeo, centStreakMat);
  centGroup.add(centStreaks);

  const centStreakSeeds = [];
  for (let i = 0; i < CENT_STREAK_COUNT; i++) {
    centStreakSeeds.push({
      ang: nextRand() * Math.PI * 2,
      rad: 2.8 + nextRand() * 2.75,
      y: -HALF + 0.6 + nextRand() * (HALF * 1.75),
      speed: 2.2 + nextRand() * 3.6
    });
  }

  let centSmearMap = bloodSplatterMap || puffMap || null;
  if (typeof bloodSplatterMap?.clone === 'function') {
    centSmearMap = bloodSplatterMap.clone();
    centSmearMap.wrapS = T.RepeatWrapping;
    centSmearMap.wrapT = T.ClampToEdgeWrapping;
    centSmearMap.repeat?.set?.(6, 1);
    centSmearMap.needsUpdate = true;
  }
  const centSmearMat = new T.MeshBasicMaterial({
    color: '#6a040a',
    map: centSmearMap,
    transparent: true,
    opacity: 0,
    side: T.BackSide,
    depthWrite: false
  });
  const centSmearRing = new T.Mesh(
    new T.CylinderGeometry(CENT_DRUM_RADIUS - 0.04, CENT_DRUM_RADIUS - 0.04, 3.4, 36, 1, true),
    centSmearMat
  );
  centSmearRing.position.set(0, -HALF + 3.05, 0);
  centGroup.add(centSmearRing);

  const centSmearCoreMat = new T.MeshBasicMaterial({
    color: '#4e0206',
    map: centSmearMap,
    transparent: true,
    opacity: 0,
    side: T.BackSide,
    depthWrite: false
  });
  const centSmearCore = new T.Mesh(
    new T.CylinderGeometry(CENT_DRUM_RADIUS - 0.055, CENT_DRUM_RADIUS - 0.055, 1.55, 36, 1, true),
    centSmearCoreMat
  );
  centSmearCore.position.set(0, -HALF + 3.15, 0);
  centGroup.add(centSmearCore);

  const centPuddle = createBloodPool(T, {
    bloodMap: bloodSplatterMap,
    outerRadius: 2.35,
    hatchRadius: 1.95,
    color: '#6e050b'
  });
  centGroup.add(centPuddle.group);

  root.add(centGroup);

  let centSpinRate = 0;
  let centTargetX = 0;
  let centTargetZ = 0;

  function reset() {
    vacGroup.visible = false;
    vacAperture = 0;
    vacExtruding = false;
    vacStreakMat.opacity = 0;
    vacGoreInst.visible = false;
    vacBoneInst.visible = false;
    vacCollarBloodMat.opacity = 0;
    vacPuddle.reset();
    for (const p of vacPetals) p.pivot.rotation.z = p.baseAng;

    maidenGroup.visible = false;
    maidenTargetX = 0;
    maidenTargetZ = 0;
    maidenClosure = 0;
    maidenStage.position.set(0, -HALF - 6.4, 0);
    maidenLeft.rotation.y = -1.75;
    maidenRight.rotation.y = 1.75;
    maidenDripInst.visible = false;
    maidenRingMat.opacity = 0;
    maidenSteamMat.opacity = 0;
    maidenPuddle.reset();

    swarmGroup.visible = false;
    swarmTargetX = 0;
    swarmTargetZ = 0;
    swarmDensity = 0;
    swarmMistMat.opacity = 0;
    swarmPuddle.reset();
    for (let i = 0; i < SWARM_BUG_COUNT; i++) {
      swarmDummy.position.set(0, -HALF - 4, 0);
      swarmDummy.scale.setScalar(0.001);
      swarmDummy.updateMatrix();
      swarmInst.setMatrixAt(i, swarmDummy.matrix);
    }
    swarmInst.instanceMatrix.needsUpdate = true;

    mangleGroup.visible = false;
    mangleSpeed = 0;
    mangleHatchDrop = 0;
    mangleRollersPivot.position.y = -HALF - 3.6;
    rollerL.rotation.z = 0;
    rollerR.rotation.z = 0;
    mangleSparkInst.visible = false;
    mangleBloodInst.visible = false;
    mangleGibletInst.visible = false;
    manglePuddle.reset();

    railGroup.visible = false;
    railFired = false;
    railGlowMat.emissiveIntensity = 0;
    railLaser.visible = false;
    railBeamMat.opacity = 0;
    railRingMat.opacity = 0;
    railChargeMat.opacity = 0;
    railCrater.visible = false;
    railCraterMat.emissiveIntensity = 0;
    railExitInst.visible = false;
    railTargetX = 0;
    railTargetZ = 1.2;
    railWallBlood.reset();
    railPuddle.reset();

    centGroup.visible = false;
    centSpinRate = 0;
    centTargetX = 0;
    centTargetZ = 0;
    centRotor.rotation.y = 0;
    centDrumGroup.rotation.y = 0;
    for (const stave of centDrumStaves) {
      stave.mesh.position.y = stave.dir * HALF * 1.9;
      stave.mesh.visible = false;
    }
    centStreakMat.opacity = 0;
    centBarMat.opacity = 0;
    centSmearMat.opacity = 0;
    centSmearCoreMat.opacity = 0;
    centPuddle.reset();
  }

  function setTargetPose(type, x, z) {
    if (type === 'iron-maiden') {
      maidenTargetX = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(x) ? x : 0));
      maidenTargetZ = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(z) ? z : 0));
      return;
    }
    if (type === 'locust-swarm') {
      swarmTargetX = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(x) ? x : 0));
      swarmTargetZ = Math.max(-HALF + 2.2, Math.min(HALF - 2.2, Number.isFinite(z) ? z : 0));
      return;
    }
    if (type === 'kinetic-railgun') {
      railTargetX = Math.max(-HALF + 1.8, Math.min(HALF - 1.8, Number.isFinite(x) ? x : 0));
      railTargetZ = Math.max(-HALF + 1.8, Math.min(HALF - 1.8, Number.isFinite(z) ? z : 1.2));
      return;
    }
    if (type === 'centrifuge-room') {
      const tx = Number.isFinite(x) ? x : 0;
      const tz = Number.isFinite(z) ? z : 0;
      const tr = Math.hypot(tx, tz);
      const maxR = CENT_DRUM_RADIUS - 1.5;
      if (tr > maxR && tr > 1e-4) {
        centTargetX = (tx / tr) * maxR;
        centTargetZ = (tz / tr) * maxR;
      } else {
        centTargetX = tx;
        centTargetZ = tz;
      }
    }
  }

  function trigger(type) {
    if (type === 'vacuum-breach') {
      vacGroup.visible = true;
      vacGoreInst.visible = false;
      vacBoneInst.visible = false;
      vacPuddle.reset();
      return true;
    }
    if (type === 'iron-maiden') {
      maidenGroup.visible = true;
      maidenStage.position.set(maidenTargetX, -HALF - 6.4, maidenTargetZ);
      maidenRing.position.set(maidenTargetX, -HALF + 0.06, maidenTargetZ);
      maidenRingMat.opacity = 0;
      maidenSteamMat.opacity = 0;
      maidenDripInst.visible = false;
      maidenPuddle.reset();
      return true;
    }
    if (type === 'locust-swarm') {
      swarmGroup.visible = true;
      swarmPuddle.reset();
      return true;
    }
    if (type === 'mangle-rollers') {
      mangleGroup.visible = true;
      mangleSparkInst.visible = false;
      mangleBloodInst.visible = false;
      mangleGibletInst.visible = false;
      manglePuddle.reset();
      return true;
    }
    if (type === 'kinetic-railgun') {
      railGroup.visible = true;
      railLaser.visible = true;
      railCrater.visible = false;
      railExitInst.visible = false;
      railTargetX = 0;
      railTargetZ = 1.2;
      railWallBlood.reset();
      railPuddle.reset();
      return true;
    }
    if (type === 'centrifuge-room') {
      centGroup.visible = true;
      centTargetX = 0;
      centTargetZ = 0;
      centDrumGroup.rotation.y = 0;
      for (const stave of centDrumStaves) {
        stave.mesh.position.y = stave.dir * HALF * 1.9;
        stave.mesh.visible = true;
      }
      centSmearMat.opacity = 0;
      centSmearCoreMat.opacity = 0;
      centPuddle.reset();
      return true;
    }
    return false;
  }

  function update(type, elapsed) {
    if (type === 'vacuum-breach') {
      const extrudeAt = TRAP_CUTSCENE_TIMING.VAC_EXTRUDE_AT;
      const bonesAt = TRAP_CUTSCENE_TIMING.VAC_BONES_AT;
      const sealAt = TRAP_CUTSCENE_TIMING.VAC_SEAL_AT;
      if (elapsed < extrudeAt) {
        vacAperture = smooth01(elapsed / 0.65);
        vacExtruding = false;
        vacGoreInst.visible = false;
        vacBoneInst.visible = false;
        vacStreakMat.opacity = 0.72 * vacAperture;
        vacCollarBloodMat.opacity = 0;
        vacPuddle.reset();
        trapLight.color.set('#b8d6f0');
        trapLight.position.set(0, vacCenterY, vacWallZ + 1.8);
        trapLight.intensity = 1.6 + 1.6 * vacAperture;
      } else if (elapsed < sealAt) {
        const t = elapsed - extrudeAt;
        const frac = clamp01(t / Math.max(0.1, sealAt - extrudeAt));
        const inBones = elapsed >= bonesAt;
        vacAperture = 1.0;
        vacExtruding = true;
        vacStreakMat.opacity = 0.85;
        vacCollarBloodMat.opacity = 0.88 * frac;
        vacPuddle.setProgress(0.76 * frac, 0.25 + 0.75 * frac, 0, -HALF + 1.85);
        vacGoreInst.visible = true;
        const goreScaleMul = inBones ? 0.55 : 1.0;
        for (let i = 0; i < VAC_GORE_COUNT; i++) {
          const g = vacGoreSeeds[i];
          const age = ((t + g.phase * g.cycle) % g.cycle);
          const prog = age / g.cycle;
          const gx = g.ox * (1 - prog * 0.45);
          const gy = vacCenterY + g.oy * (1 - prog * 0.45);
          const gz = vacWallZ + 1.25 - prog * 1.35;
          vacDirVec.set(0, 0, -1);
          vacDummy.position.set(gx, gy, gz);
          vacDummy.quaternion.setFromUnitVectors(vacUpVec, vacDirVec);
          vacDummy.scale.set(g.sx * goreScaleMul, g.sy * goreScaleMul, g.sx * goreScaleMul);
          vacDummy.updateMatrix();
          vacGoreInst.setMatrixAt(i, vacDummy.matrix);
        }
        vacGoreInst.instanceMatrix.needsUpdate = true;

        if (inBones) {
          const bt = elapsed - bonesAt;
          const bDur = Math.max(0.1, sealAt - bonesAt);
          vacBoneInst.visible = true;
          for (let i = 0; i < VAC_BONE_COUNT; i++) {
            const bs = vacBoneSeeds[i];
            const bAge = bt - bs.fireFrac * bDur * 0.88;
            if (bAge < 0 || bAge > 0.34) {
              vacDummy.position.set(0, -HALF - 4, 0);
              vacDummy.scale.setScalar(0.001);
            } else {
              const prog = bAge / 0.34;
              vacDummy.position.set(
                bs.ox * (1 - prog * 0.65),
                vacCenterY + bs.oy * (1 - prog * 0.65),
                vacWallZ + 1.15 - prog * 1.30
              );
              vacDummy.rotation.set(bs.rx * bAge + Math.PI / 2, bs.ry * bAge, 0);
              vacDummy.scale.set(bs.scale, bs.scale * (1 + prog * 0.9), bs.scale);
            }
            vacDummy.updateMatrix();
            vacBoneInst.setMatrixAt(i, vacDummy.matrix);
          }
          vacBoneInst.instanceMatrix.needsUpdate = true;
        } else {
          vacBoneInst.visible = false;
        }

        trapLight.color.set(inBones ? '#e04246' : '#cc282e');
        trapLight.position.set(0, vacCenterY, vacWallZ + 2.0);
        trapLight.intensity = inBones ? 3.5 : 3.2;
      } else {
        const aft = elapsed - sealAt;
        vacAperture = Math.max(0, 1 - smooth01(aft / 0.42));
        vacExtruding = false;
        vacGoreInst.visible = false;
        vacBoneInst.visible = false;
        vacStreakMat.opacity = 0.65 * vacAperture;
        vacCollarBloodMat.opacity = 0.88;
        vacPuddle.setProgress(0.76, 1.0, 0, -HALF + 1.85);
        trapLight.color.set('#7a1c20');
        trapLight.position.set(0, vacCenterY, vacWallZ + 1.8);
        trapLight.intensity = Math.max(0.25, 1.8 * Math.exp(-aft * 0.7));
      }

      for (const p of vacPetals) {
        p.pivot.rotation.z = p.baseAng + vacAperture * 1.05;
      }
      if (vacStreakMat.opacity > 0.01) {
        for (let i = 0; i < VAC_STREAK_COUNT; i++) {
          const s = vacStreakSeeds[i];
          const u = ((elapsed * s.speed + s.phase) % 1.0);
          vacStreakPos[i * 3] = lerp(s.ox, 0, u * u);
          vacStreakPos[i * 3 + 1] = lerp(s.oy, vacCenterY, u * u);
          vacStreakPos[i * 3 + 2] = lerp(s.oz, vacWallZ + 0.12, u);
        }
        vacStreakAttr.needsUpdate = true;
      }
      return true;
    }

    if (type === 'iron-maiden') {
      const riseEnd = TRAP_CUTSCENE_TIMING.MAIDEN_RISE_END;
      const slamAt = TRAP_CUTSCENE_TIMING.MAIDEN_SLAM_AT;
      const openAt = TRAP_CUTSCENE_TIMING.MAIDEN_OPEN_AT;
      const openEnd = openAt + 1.1;

      maidenRing.position.set(maidenTargetX, -HALF + 0.06, maidenTargetZ);
      if (elapsed < riseEnd) {
        const pulse = 0.55 + 0.45 * Math.sin(elapsed * 26);
        maidenRingMat.opacity = Math.min(0.95, (0.55 + elapsed * 0.4) * pulse);
        maidenSteamMat.opacity = 0.55 * smooth01(elapsed / 0.35);
        for (let i = 0; i < MAIDEN_STEAM_COUNT; i++) {
          const s = maidenSteamSeeds[i];
          const u = ((elapsed * s.speed + s.phase) % 1.0);
          maidenSteamPos[i * 3] = maidenTargetX + Math.cos(s.ang) * (s.rad + u * 0.25);
          maidenSteamPos[i * 3 + 1] = -HALF + 0.1 + u * 3.4;
          maidenSteamPos[i * 3 + 2] = maidenTargetZ + Math.sin(s.ang) * (s.rad + u * 0.25);
        }
        maidenSteamAttr.needsUpdate = true;

        const riseT = elapsed < 0.35 ? 0 : smooth01((elapsed - 0.35) / Math.max(0.1, riseEnd - 0.35));
        maidenStage.position.set(maidenTargetX, lerp(-HALF - 6.4, -HALF, riseT), maidenTargetZ);
        maidenClosure = 0;
        maidenLeft.rotation.y = -1.75;
        maidenRight.rotation.y = 1.75;
        maidenDripInst.visible = false;
        maidenPuddle.reset();
        trapLight.color.set('#ff4e22');
        trapLight.position.set(maidenTargetX, -HALF + 1.2 + riseT * 2.0, maidenTargetZ + 1.8);
        trapLight.intensity = 1.4 + 1.8 * pulse;
      } else if (elapsed < slamAt) {
        maidenRingMat.opacity = 0.45 * (1 - smooth01((elapsed - riseEnd) / 0.6));
        maidenSteamMat.opacity = 0.35 * (1 - smooth01((elapsed - riseEnd) / 0.5));
        const u = smooth01((elapsed - riseEnd) / Math.max(0.1, slamAt - riseEnd));
        const slamCurve = u * u * u;
        maidenStage.position.set(maidenTargetX, -HALF, maidenTargetZ);
        maidenClosure = slamCurve;
        maidenLeft.rotation.y = lerp(-1.75, 0, slamCurve);
        maidenRight.rotation.y = lerp(1.75, 0, slamCurve);
        maidenDripInst.visible = false;
        maidenPuddle.reset();
        trapLight.color.set('#d43422');
        trapLight.position.set(maidenTargetX, -HALF + 3.4, maidenTargetZ + 2.4);
        trapLight.intensity = 2.0 + 1.4 * slamCurve;
      } else if (elapsed < openAt) {
        maidenRingMat.opacity = 0;
        maidenSteamMat.opacity = 0;
        const t = elapsed - slamAt;
        const frac = clamp01(t / Math.max(0.1, openAt - slamAt));
        const shudder = Math.sin(t * 48) * 0.055 * Math.exp(-t * 0.45);
        maidenStage.position.set(maidenTargetX + shudder, -HALF, maidenTargetZ + Math.cos(t * 42) * shudder * 0.6);
        maidenClosure = 1.0;
        maidenLeft.rotation.y = 0;
        maidenRight.rotation.y = 0;
        maidenDripInst.visible = true;
        for (let i = 0; i < MAIDEN_DRIP_COUNT; i++) {
          const d = maidenDripSeeds[i];
          const age = ((t + d.phase * d.cycle) % d.cycle);
          const u = age / d.cycle;
          maidenDummy.position.set(
            maidenTargetX + d.x,
            -HALF + 0.35 - u * 0.32,
            maidenTargetZ + d.z
          );
          maidenDummy.scale.set(0.85, 1.3 + u * 0.7, 0.85);
          maidenDummy.updateMatrix();
          maidenDripInst.setMatrixAt(i, maidenDummy.matrix);
        }
        maidenDripInst.instanceMatrix.needsUpdate = true;
        maidenPuddle.setProgress(0.82 * frac, 0.20 + 0.80 * frac, maidenTargetX, maidenTargetZ);
        trapLight.color.set('#b81818');
        trapLight.position.set(maidenTargetX, -HALF + 1.4, maidenTargetZ + 2.2);
        trapLight.intensity = 2.6;
      } else {
        maidenRingMat.opacity = 0;
        maidenSteamMat.opacity = 0;
        const openT = smooth01((elapsed - openAt) / Math.max(0.1, openEnd - openAt));
        maidenStage.position.set(maidenTargetX, -HALF, maidenTargetZ);
        maidenClosure = 1 - openT;
        maidenLeft.rotation.y = lerp(0, -1.75, openT);
        maidenRight.rotation.y = lerp(0, 1.75, openT);
        maidenDripInst.visible = false;
        maidenPuddle.setProgress(0.82, 1.0, maidenTargetX, maidenTargetZ);
        trapLight.color.set('#7a1014');
        trapLight.position.set(maidenTargetX, -HALF + 2.0, maidenTargetZ + 2.0);
        trapLight.intensity = Math.max(0.35, 2.2 * Math.exp(-(elapsed - openAt) * 0.45));
      }
      return true;
    }

    if (type === 'locust-swarm') {
      const stripEnd = TRAP_CUTSCENE_TIMING.SWARM_STRIP_END;
      const retreatEnd = TRAP_CUTSCENE_TIMING.SWARM_RETREAT_END;
      let mistAlpha = 0;

      if (elapsed < stripEnd) {
        const ramp = smooth01(elapsed / 0.85);
        swarmDensity = ramp;
        mistAlpha = elapsed > 1.2 ? smooth01((elapsed - 1.2) / 1.0) * 0.72 : 0;
        const puddleFrac = clamp01((elapsed - 1.4) / Math.max(0.1, stripEnd - 1.4));
        swarmPuddle.setProgress(0.70 * puddleFrac, 0.25 + 0.75 * puddleFrac, swarmTargetX, swarmTargetZ);
        trapLight.color.set('#c46828');
        trapLight.position.set(swarmTargetX, -HALF + 3.4, swarmTargetZ);
        trapLight.intensity = 1.6 + 1.4 * Math.abs(Math.sin(elapsed * 22)) * ramp;
      } else if (elapsed < retreatEnd) {
        const rT = smooth01((elapsed - stripEnd) / Math.max(0.1, retreatEnd - stripEnd));
        swarmDensity = 1 - rT;
        mistAlpha = 0.72 * (1 - rT);
        swarmPuddle.setProgress(0.70, 1.0, swarmTargetX, swarmTargetZ);
        trapLight.color.set('#78341c');
        trapLight.position.set(swarmTargetX, -HALF + 2.2, swarmTargetZ);
        trapLight.intensity = Math.max(0.3, 1.8 * (1 - rT));
      } else {
        swarmDensity = 0;
        mistAlpha = 0;
        swarmPuddle.setProgress(0.70, 1.0, swarmTargetX, swarmTargetZ);
        trapLight.color.set('#442018');
        trapLight.position.set(swarmTargetX, -HALF + 1.8, swarmTargetZ);
        trapLight.intensity = 0.25;
      }

      for (let i = 0; i < SWARM_BUG_COUNT; i++) {
        const s = swarmSeeds[i];
        if (elapsed < s.delay) {
          swarmDummy.position.set(s.vx, s.vy, s.vz);
          swarmDummy.scale.setScalar(0.001);
        } else {
          const ang = s.ang + elapsed * s.speed;
          const rNow = s.rad * (0.85 + 0.35 * Math.sin(elapsed * 3.1 + i));
          const sx = swarmTargetX + Math.cos(ang) * rNow;
          const sy = -HALF + 0.65 + s.heightFrac * 4.9 + Math.sin(elapsed * s.bobFreq + i) * 0.45;
          const sz = swarmTargetZ + Math.sin(ang) * rNow;
          if (elapsed < stripEnd) {
            const enterT = smooth01((elapsed - s.delay) / 0.72);
            swarmDummy.position.set(lerp(s.vx, sx, enterT), lerp(s.vy, sy, enterT), lerp(s.vz, sz, enterT));
            swarmDummy.scale.setScalar(s.scale);
          } else {
            const exitT = smooth01((elapsed - stripEnd) / Math.max(0.1, retreatEnd - stripEnd));
            swarmDummy.position.set(lerp(sx, s.vx, exitT), lerp(sy, s.vy, exitT), lerp(sz, s.vz, exitT));
            swarmDummy.scale.setScalar(exitT >= 0.99 ? 0.001 : s.scale * (1 - exitT * 0.4));
          }
          swarmDummy.rotation.set(elapsed * 12 + i, ang, 0);
        }
        swarmDummy.updateMatrix();
        swarmInst.setMatrixAt(i, swarmDummy.matrix);
      }
      swarmInst.instanceMatrix.needsUpdate = true;

      swarmMistMat.opacity = mistAlpha;
      if (mistAlpha > 0.01) {
        for (let i = 0; i < SWARM_MIST_COUNT; i++) {
          const m = swarmMistSeeds[i];
          const a = m.ang + elapsed * 3.8;
          swarmMistPos[i * 3] = swarmTargetX + Math.cos(a) * m.rad;
          swarmMistPos[i * 3 + 1] = m.y + Math.sin(elapsed * 4.2 + m.phase * 6) * 0.4;
          swarmMistPos[i * 3 + 2] = swarmTargetZ + Math.sin(a) * m.rad;
        }
        swarmMistAttr.needsUpdate = true;
      }
      return true;
    }

    if (type === 'mangle-rollers') {
      const hoistEnd = TRAP_CUTSCENE_TIMING.MANGLE_HOIST_END;
      const hatchDropAt = TRAP_CUTSCENE_TIMING.MANGLE_HATCH_DROP_AT;
      const cutAt = TRAP_CUTSCENE_TIMING.MANGLE_CUT_AT;
      const spinAt = TRAP_CUTSCENE_TIMING.MANGLE_SPIN_AT;
      const grindStart = TRAP_CUTSCENE_TIMING.MANGLE_GRIND_START;
      const grindEnd = TRAP_CUTSCENE_TIMING.MANGLE_GRIND_END;

      // Center floor hatch drops away cleanly starting at hatchDropAt
      mangleHatchDrop = elapsed < hatchDropAt ? 0 : smooth01((elapsed - hatchDropAt) / 0.85);

      // Recessed grinders rise up beneath the open center bay after the hatch drops away, finishing before spin-up
      const riseStart = hatchDropAt + 0.35;
      const riseEnd = Math.max(riseStart + 0.25, spinAt - 0.10);
      const riseT = elapsed < riseStart ? 0 : smooth01((elapsed - riseStart) / (riseEnd - riseStart));
      mangleRollersPivot.position.y = lerp(-HALF - 3.6, -HALF - 0.22, riseT);

      // Sync twin ceiling winch chains with explorer wrist height during whip-down, hoist & lowering
      const isBeat1 = elapsed < cutAt;
      const baseWristY = isBeat1 ? 5.97 : 5.80;
      let wristY = HALF - 1.2;
      if (elapsed < 0.55) {
        wristY = lerp(HALF - 0.2, -HALF + baseWristY, smooth01(elapsed / 0.55));
      } else if (elapsed < hoistEnd) {
        wristY = lerp(-HALF + baseWristY, -HALF + baseWristY + 2.45, smooth01((elapsed - 0.55) / Math.max(0.1, hoistEnd - 0.55)));
      } else if (elapsed < grindStart) {
        wristY = -HALF + baseWristY + 2.45;
      } else if (elapsed < grindEnd) {
        const lowerT = smooth01((elapsed - grindStart) / Math.max(0.1, grindEnd - grindStart));
        wristY = -HALF + baseWristY + lerp(2.45, -4.2, lowerT);
      } else {
        wristY = -HALF + 0.2;
      }
      wristY = Math.min(HALF - 0.25, Math.max(-HALF + 0.15, wristY));
      const chainLen = Math.max(0.25, HALF - 0.18 - wristY);
      const claspT = elapsed < 0.50 ? 0 : smooth01((elapsed - 0.50) / 0.12);
      const shackleScale = isBeat1 ? lerp(1.25, 1.0, claspT) : 1.0;
      for (const mc of mangleChains) {
        const sgn = mc.x < 0 ? -1 : 1;
        const cx = isBeat1 ? sgn * 0.46 : mc.x;
        const cz = isBeat1 ? -0.72 : 0;
        mc.chain.scale.y = chainLen;
        mc.chain.position.set(cx, wristY + chainLen * 0.5, cz);
        mc.shackle.position.set(cx, wristY, cz);
        mc.shackle.scale.setScalar(shackleScale);
      }

      if (elapsed < spinAt) {
        mangleSpeed = 0;
        mangleSparkInst.visible = false;
        mangleBloodInst.visible = false;
        mangleGibletInst.visible = false;
        manglePuddle.reset();
        trapLight.color.set('#d88044');
        trapLight.position.set(0, -HALF + 2.4, 0);
        trapLight.intensity = 1.4 + 0.8 * riseT;
      } else if (elapsed < grindStart) {
        mangleSpeed = smooth01((elapsed - spinAt) / Math.max(0.1, grindStart - spinAt));
        mangleSparkInst.visible = true;
        mangleBloodInst.visible = false;
        mangleGibletInst.visible = false;
        manglePuddle.reset();
        trapLight.color.set('#ff8833');
        trapLight.position.set(0, -HALF + 1.8, 0);
        trapLight.intensity = 1.6 + 1.4 * mangleSpeed;
      } else if (elapsed < grindEnd) {
        const t = elapsed - grindStart;
        const frac = clamp01(t / Math.max(0.1, grindEnd - grindStart));
        // Subtle realistic motor bog-down dips as knees (0.38) and ribcage (0.68) hit the blades
        const dipA = Math.exp(-((frac - 0.38) ** 2) / 0.008) * 0.26;
        const dipB = Math.exp(-((frac - 0.68) ** 2) / 0.009) * 0.32;
        mangleSpeed = Math.max(0.55, 1.0 - dipA - dipB);
        mangleSparkInst.visible = true;
        mangleBloodInst.visible = true;
        mangleGibletInst.visible = true;
        for (let i = 0; i < MANGLE_BLOOD_COUNT; i++) {
          const b = mangleBloodSeeds[i];
          const age = ((t + b.phase * b.cycle) % b.cycle);
          const bx = b.vx * age;
          const by = Math.max(-HALF + 0.08, -HALF + 0.65 + b.vy * age - 6.8 * age * age);
          const bz = b.oz + b.vz * age;
          mangleDirVec.set(b.vx, b.vy - 13.6 * age, b.vz);
          const spd = mangleDirVec.length();
          if (spd > 0.001) mangleDirVec.divideScalar(spd);
          else mangleDirVec.set(0, 1, 0);
          mangleDummy.position.set(bx, by, bz);
          mangleDummy.quaternion.setFromUnitVectors(mangleUpVec, mangleDirVec);
          mangleDummy.scale.set(b.sx, b.sy, b.sx);
          mangleDummy.updateMatrix();
          mangleBloodInst.setMatrixAt(i, mangleDummy.matrix);
        }
        mangleBloodInst.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < MANGLE_GIBLET_COUNT; i++) {
          const g = mangleGibletSeeds[i];
          const age = t - g.fireFrac * (grindEnd - grindStart) * 0.85;
          if (age < 0) {
            mangleDummy.position.set(0, -HALF - 4, 0);
            mangleDummy.scale.setScalar(0.001);
          } else {
            const gx = Math.max(-HALF + 0.2, Math.min(HALF - 0.2, g.vx * age));
            const gz = Math.max(-HALF + 0.2, Math.min(HALF - 0.2, g.vz * age));
            const minY = chamberFloorY(gx, gz) + 0.06;
            const gy = Math.max(minY, -HALF + 0.65 + g.vy * age - 7.2 * age * age);
            const rotT = gy <= minY ? Math.min(age, 0.8) : age;
            mangleDummy.position.set(gx, gy, gz);
            mangleDummy.rotation.set(g.rx * rotT, g.ry * rotT, 0);
            mangleDummy.scale.setScalar(g.scale);
          }
          mangleDummy.updateMatrix();
          mangleGibletInst.setMatrixAt(i, mangleDummy.matrix);
        }
        mangleGibletInst.instanceMatrix.needsUpdate = true;
        manglePuddle.setProgress(0.84 * frac, 0.25 + 0.75 * frac, 0, 0);
        trapLight.color.set('#cc2828');
        trapLight.position.set(0, -HALF + 2.2, 0);
        trapLight.intensity = 3.2;
      } else {
        const aft = elapsed - grindEnd;
        mangleSpeed = Math.max(0, 1 - smooth01(aft / 1.4));
        mangleSparkInst.visible = mangleSpeed > 0.08;
        mangleBloodInst.visible = false;
        mangleGibletInst.visible = true;
        for (let i = 0; i < MANGLE_GIBLET_COUNT; i++) {
          const g = mangleGibletSeeds[i];
          const gx = Math.max(-HALF + 0.2, Math.min(HALF - 0.2, g.vx * 0.85));
          const gz = Math.max(-HALF + 0.2, Math.min(HALF - 0.2, g.vz * 0.85));
          mangleDummy.position.set(gx, chamberFloorY(gx, gz) + 0.06, gz);
          mangleDummy.rotation.set(g.rx * 0.8, g.ry * 0.8, 0);
          mangleDummy.scale.setScalar(g.scale);
          mangleDummy.updateMatrix();
          mangleGibletInst.setMatrixAt(i, mangleDummy.matrix);
        }
        mangleGibletInst.instanceMatrix.needsUpdate = true;
        manglePuddle.setProgress(0.84, 1.0, 0, 0);
        trapLight.color.set('#7a1414');
        trapLight.position.set(0, -HALF + 1.8, 0);
        trapLight.intensity = Math.max(0.25, 1.8 * Math.exp(-aft * 0.7));
      }

      rollerL.rotation.z -= mangleSpeed * 0.42;
      rollerR.rotation.z += mangleSpeed * 0.42;
      if (mangleSparkInst.visible) {
        for (let i = 0; i < MANGLE_SPARK_COUNT; i++) {
          const sp = mangleSparkSeeds[i];
          const age = ((elapsed + sp.phase * sp.cycle) % sp.cycle);
          const sx = sp.vx * age;
          const sy = Math.max(-HALF + 0.08, -HALF + 0.55 + sp.vy * age - 6.8 * age * age);
          const sz = sp.oz + sp.vz * age;
          mangleDummy.position.set(sx, sy, sz);
          mangleDummy.rotation.set(age * 9, Math.atan2(sp.vx, sp.vz), 0);
          mangleDummy.scale.set(1, 1, Math.max(0.4, 1.2 - age * 2));
          mangleDummy.updateMatrix();
          mangleSparkInst.setMatrixAt(i, mangleDummy.matrix);
        }
        mangleSparkInst.instanceMatrix.needsUpdate = true;
      }
      return true;
    }

    if (type === 'kinetic-railgun') {
      const fireAt = TRAP_CUTSCENE_TIMING.RAIL_FIRE_AT;
      if (elapsed < fireAt) {
        const chargeT = smooth01(elapsed / fireAt);
        railFired = false;
        railGlowMat.emissiveIntensity = 0.4 + 3.2 * chargeT;
        railLaser.visible = true;
        railLaserMat.opacity = 0.55 + 0.40 * Math.sin(elapsed * 32);
        railBeamMat.opacity = 0;
        railRingMat.opacity = 0;
        railChargeMat.opacity = 0.75 * chargeT;
        railCrater.visible = false;
        railExitInst.visible = false;
        railWallBlood.reset();
        railPuddle.reset();
        for (let i = 0; i < RAIL_CHARGE_COUNT; i++) {
          const cs = railChargeSeeds[i];
          const u = ((elapsed * 2.4 + cs.phase) % 1.0);
          const rNow = cs.rad * (1 - u);
          railChargePos[i * 3] = Math.cos(cs.ang + elapsed * 4) * rNow;
          railChargePos[i * 3 + 1] = railY + Math.sin(cs.ang + elapsed * 4) * rNow;
          railChargePos[i * 3 + 2] = -HALF + 2.4 + cs.zOff * (1 - u * 0.5);
        }
        railChargeAttr.needsUpdate = true;
        trapLight.color.set('#38c2ff');
        trapLight.position.set(0, railY, -HALF + 3.2);
        trapLight.intensity = 1.6 + 3.8 * chargeT;
      } else {
        const ft = elapsed - fireAt;
        railFired = true;
        railLaser.visible = false;
        railChargeMat.opacity = 0;
        railGlowMat.emissiveIntensity = Math.max(0.25, 3.6 * Math.exp(-ft * 0.85));
        const flash = Math.exp(-ft * 5.2);
        railBeamMat.opacity = flash;
        railRingMat.opacity = Math.exp(-ft * 2.2) * 0.9;
        for (let i = 0; i < railRings.length; i++) {
          const s = 0.5 + ft * (2.6 + i * 0.55);
          railRings[i].scale.set(s, s, 1);
        }
        railCrater.visible = true;
        railCraterMat.emissiveIntensity = Math.max(0.25, 4.2 * Math.exp(-ft * 0.45));
        const sprayFade = ft < 1.2 ? 1 - ft / 1.2 : 0;
        railExitInst.visible = sprayFade > 0.02;
        if (railExitInst.visible) {
          for (let i = 0; i < RAIL_EXIT_COUNT; i++) {
            const e = railExitSeeds[i];
            const age = Math.min(0.65, ft + e.phase * 0.08);
            const ex = Math.max(-HALF + 0.15, Math.min(HALF - 0.15, e.vx * age));
            const ey = Math.max(-HALF + 0.1, railY + e.vy * age - 4.9 * age * age);
            const ez = Math.min(HALF - 0.12, e.vz * age);
            railDirVec.set(e.vx, e.vy - 9.8 * age, e.vz);
            const spd = railDirVec.length();
            if (spd > 0.001) railDirVec.divideScalar(spd);
            else railDirVec.set(0, 0, 1);
            railDummy.position.set(ex, ey, ez);
            railDummy.quaternion.setFromUnitVectors(mangleUpVec, railDirVec);
            railDummy.scale.set(e.sx * sprayFade, e.sy * sprayFade, e.sx * sprayFade);
            railDummy.updateMatrix();
            railExitInst.setMatrixAt(i, railDummy.matrix);
          }
          railExitInst.instanceMatrix.needsUpdate = true;
        }
        const splatT = smooth01(ft / 0.85);
        railWallBlood.setOpacity(0.84 * splatT);
        railPuddle.setProgress(0.76 * splatT, 0.25 + 0.75 * splatT, railTargetX, railTargetZ);
        trapLight.color.set(ft < 0.25 ? '#cceeff' : '#ff6622');
        trapLight.position.set(0, railY, ft < 0.25 ? 0 : HALF - 1.4);
        trapLight.intensity = ft < 0.25 ? 7.5 : Math.max(0.35, 3.2 * Math.exp(-ft * 0.55));
      }
      return true;
    }

    if (type === 'centrifuge-room') {
      const peakEnd = TRAP_CUTSCENE_TIMING.CENT_PEAK_END;
      const brakeEnd = TRAP_CUTSCENE_TIMING.CENT_BRAKE_END;
      for (const stave of centDrumStaves) {
        const t = smooth01((elapsed - stave.delay) / 0.85);
        stave.mesh.position.y = stave.dir * HALF * 1.9 * (1 - t);
        stave.mesh.visible = true;
      }
      if (elapsed < peakEnd) {
        centSpinRate = smooth01(elapsed / 1.4);
        centBarMat.opacity = 0.45 * centSpinRate;
        centStreakMat.opacity = 0.82 * centSpinRate;
        const smear = elapsed > 1.8 ? smooth01((elapsed - 1.8) / 2.2) : 0;
        centSmearMat.opacity = 0.82 * smear;
        centSmearCoreMat.opacity = 0.90 * smear;
        centPuddle.reset();
        trapLight.color.set('#dce8ff');
        trapLight.position.set(0, 1.5, 0);
        trapLight.intensity = 1.6 + 1.8 * centSpinRate;
      } else if (elapsed < brakeEnd) {
        const bT = smooth01((elapsed - peakEnd) / Math.max(0.1, brakeEnd - peakEnd));
        centSpinRate = 1 - bT;
        centBarMat.opacity = 0.45 * centSpinRate;
        centStreakMat.opacity = 0.82 * centSpinRate;
        centSmearMat.opacity = 0.82;
        centSmearCoreMat.opacity = 0.90;
        centPuddle.setProgress(0.65 * bT, 0.25 + 0.75 * bT, centTargetX, centTargetZ);
        trapLight.color.set('#ff5533');
        trapLight.position.set(0, 1.2, 0);
        trapLight.intensity = 2.4 * centSpinRate + 0.8;
      } else {
        centSpinRate = 0;
        centBarMat.opacity = 0;
        centStreakMat.opacity = 0;
        centSmearMat.opacity = 0.82;
        centSmearCoreMat.opacity = 0.90;
        centPuddle.setProgress(0.75, 1.0, centTargetX, centTargetZ);
        trapLight.color.set('#66181c');
        trapLight.position.set(0, 1.2, 0);
        trapLight.intensity = 0.3;
      }
      centRotor.rotation.y += centSpinRate * 0.42;
      if (elapsed > 0.95) {
        centDrumGroup.rotation.y = centRotor.rotation.y;
      }
      if (centStreakMat.opacity > 0.01) {
        for (let i = 0; i < CENT_STREAK_COUNT; i++) {
          const s = centStreakSeeds[i];
          const a = s.ang + elapsed * s.speed * (0.4 + centSpinRate * 1.8);
          centStreakPos[i * 3] = Math.cos(a) * s.rad;
          centStreakPos[i * 3 + 1] = s.y;
          centStreakPos[i * 3 + 2] = Math.sin(a) * s.rad;
        }
        centStreakAttr.needsUpdate = true;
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
    isVacVisible: () => vacGroup.visible,
    getVacAperture: () => vacAperture,
    isVacExtruding: () => vacExtruding,
    isMaidenVisible: () => maidenGroup.visible,
    getMaidenClosure: () => maidenClosure,
    swarmBugCount: SWARM_BUG_COUNT,
    isSwarmVisible: () => swarmGroup.visible,
    getSwarmDensity: () => swarmDensity,
    isMangleVisible: () => mangleGroup.visible,
    getMangleSpeed: () => mangleSpeed,
    getMangleHatchDrop: () => mangleHatchDrop,
    isRailVisible: () => railGroup.visible,
    isRailFired: () => railFired,
    isCentVisible: () => centGroup.visible,
    getCentSpinRate: () => centSpinRate
  };
}
