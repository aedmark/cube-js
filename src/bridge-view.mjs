import {
  ROOM_SIZE_FEET, SHELL_CLEARANCE_FEET, SHELL_INTERIOR_FEET, getExitMode, roomCenterFeet, worldAxis
} from './lattice.mjs';
import { createMotionScene } from './motion-scene.mjs';
import { createExitHatch } from './outer-shell.mjs';
import {
  BRIDGE_CYCLE, BRIDGE_DOCK_SHIFT, BRIDGE_EXIT_AXIS, BRIDGE_INNER_DOCK, BRIDGE_ROOM, BRIDGE_SLOTS,
  CYCLE_SHIFTS, EXIT_INTERVAL_SHIFTS, MINUTES_PER_SHIFT, dockedExitAtShift
} from './bridge-cycle.mjs';
import { createAtmosphericDust, createPodMaps } from './cinema.mjs';

const SPEEDS = [
  { label: '1×', shortLabel: '1×', msPerShift: 2000, slideStart: .60 },
  { label: '4×', shortLabel: '4×', msPerShift: 500, slideStart: .30 },
  { label: '16× Timelapse', shortLabel: '16×', msPerShift: 110, slideStart: .08 }
];
const slotLabel = slot => '(' + BRIDGE_SLOTS[slot].join(', ') + ')';

export function createBridgeView(T, root, draw, cinema = null) {
  const find = name => root.querySelector('[data-bridge-' + name + ']');
  const slider = find('timeline');
  const play = find('play');
  const speedButton = find('speed');
  const previous = find('previous');
  const next = find('next');
  const clock = find('clock');
  const bridgePosition = find('position');
  const docking = find('docking');
  const latch = find('latch');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const scene = new T.Scene();
  scene.background = new T.Color('#04080d');
  scene.fog = new T.FogExp2('#04080d', 0.0014);
  if (cinema?.envMap) scene.environment = cinema.envMap;

  const camera = new T.OrthographicCamera(-72, 72, 66, -66, .1, 800);
  const schematicCam = new T.PerspectiveCamera(40, 1, 0.5, 900);
  const center = new T.Vector3(...roomCenterFeet([14, 26.5, 7.5]));
  const points = BRIDGE_SLOTS.map(slot => new T.Vector3(...roomCenterFeet(slot)).sub(center));
  const innerDockPoint = new T.Vector3(...roomCenterFeet(BRIDGE_INNER_DOCK)).sub(center);
  const exit = createExitHatch(T);
  exit.outline.position.sub(center);
  scene.add(exit.outline);

  const keyLight = new T.DirectionalLight('#d8ffff', 2.45);
  keyLight.position.set(85, 110, 120);
  const rimLight = new T.DirectionalLight('#f2b464', 1.25);
  rimLight.position.set(-70, -35, -60);
  scene.add(new T.HemisphereLight('#bfeef4', '#1d2d37', 1.15), keyLight, rimLight);

  const dust = createAtmosphericDust(T, {
    count: 180, span: 280, size: 1.65, color: '#9cf5ec', opacity: 0.30, seed: 808
  });
  scene.add(dust);

  // Outer shell wall section (Cube Y = 27.5 boundary behind the vertical Z = 0..14 shaft)
  const shellWallX = SHELL_INTERIOR_FEET / 2 - center.x;
  const wallGeo = new T.PlaneGeometry(8 * ROOM_SIZE_FEET, 17 * ROOM_SIZE_FEET);
  const wallMat = new T.MeshBasicMaterial({
    color: '#0e1d26',
    transparent: true,
    opacity: .20,
    side: T.DoubleSide,
    depthWrite: false
  });
  const shellWall = new T.Mesh(wallGeo, wallMat);
  shellWall.position.set(shellWallX, .5 * ROOM_SIZE_FEET, 0);
  shellWall.rotation.y = Math.PI / 2;
  const shellWallBorder = new T.LineSegments(
    new T.EdgesGeometry(wallGeo),
    new T.LineBasicMaterial({ color: '#39737f', transparent: true, opacity: .45 })
  );
  shellWallBorder.position.copy(shellWall.position);
  shellWallBorder.rotation.copy(shellWall.rotation);
  scene.add(shellWall, shellWallBorder);

  // Vertical magnetic elevator rail rising from below the cube (Z = 0) to dock (Z = 14) on +Y face
  const shaftPoints = Array.from({length: 15}, (_, z) => new T.Vector3(...roomCenterFeet([14, 27, 14 - z])).sub(center));
  const railLoopGeo = new T.BufferGeometry().setFromPoints(shaftPoints);
  const railLoop = new T.Line(railLoopGeo, new T.LineBasicMaterial({
    color: '#4b8d99',
    transparent: true,
    opacity: .72
  }));
  scene.add(railLoop);

  const slotSize = ROOM_SIZE_FEET * .98;
  const slotBox = new T.BoxGeometry(slotSize, slotSize, slotSize);
  const slotEdges = new T.EdgesGeometry(slotBox);
  slotBox.dispose();
  const vacantLines = new T.LineBasicMaterial({ color: '#456f78', transparent: true, opacity: .28 });
  const dockLines = new T.LineBasicMaterial({ color: new T.Color().setRGB(2.2, 1.55, 0.72), transparent: true, opacity: .88 });
  const openLines = new T.LineBasicMaterial({ color: new T.Color().setRGB(1.3, 3.0, 2.5) });
  const slots = shaftPoints.map((point, index) => {
    const slot = new T.LineSegments(slotEdges, index === 0 ? dockLines : vacantLines);
    slot.position.copy(point);
    scene.add(slot);
    return slot;
  });

  const podMaps = cinema?.podMaps ?? createPodMaps(T);
  const roomSize = ROOM_SIZE_FEET * .90;
  const roomBox = new T.BoxGeometry(roomSize, roomSize, roomSize);
  const roomEdges = new T.EdgesGeometry(roomBox);

  // Stationary inner-cube face cutaway (Y = 26, X = 11..17, Z = 1..16)
  const wallCoords = [];
  for (let x = 11; x <= 17; x++) {
    for (let z = 1; z <= 16; z++) wallCoords.push([x, 26, z]);
  }
  const innerWallMat = new T.MeshStandardMaterial({
    color: '#325a63',
    map: podMaps.map,
    emissive: new T.Color('#27474f'),
    emissiveMap: podMaps.emissiveMap,
    emissiveIntensity: 0.28,
    roughnessMap: podMaps.roughnessMap,
    bumpMap: podMaps.bumpMap,
    bumpScale: 0.12,
    metalness: 0.62,
    roughness: 0.48
  });
  const innerWall = new T.InstancedMesh(roomBox, innerWallMat, wallCoords.length);
  const wallMatrix = new T.Matrix4();
  const wallPos = new T.Vector3();
  for (const [idx, coord] of wallCoords.entries()) {
    wallPos.set(...roomCenterFeet(coord)).sub(center);
    wallMatrix.makeTranslation(wallPos.x, wallPos.y, wallPos.z);
    innerWall.setMatrixAt(idx, wallMatrix);
  }
  innerWall.instanceMatrix.needsUpdate = true;
  scene.add(innerWall);

  const bridgeMaterial = new T.MeshStandardMaterial({
    color: '#d48636',
    map: podMaps.map,
    emissive: new T.Color('#f29e44'),
    emissiveMap: podMaps.emissiveMap,
    emissiveIntensity: 1.55,
    roughnessMap: podMaps.roughnessMap,
    bumpMap: podMaps.bumpMap,
    bumpScale: 0.14,
    metalness: 0.72,
    roughness: 0.34
  });

  const innerDockLines = new T.LineBasicMaterial({ color: '#78e8e0', transparent: true, opacity: .82 });
  const bridgeLines = new T.LineBasicMaterial({ color: new T.Color().setRGB(2.4, 1.85, 0.95) });
  const hatchShape = new T.BufferGeometry().setFromPoints([
    new T.Vector3(-2, -2, 0), new T.Vector3(2, -2, 0),
    new T.Vector3(2, 2, 0), new T.Vector3(-2, 2, 0)
  ]);

  // Highlight stationary inner-cube room (14, 26, 14) facing the shell gap
  const innerDockFrame = new T.LineSegments(roomEdges, innerDockLines);
  innerDockFrame.position.copy(innerDockPoint);
  const innerDockHatch = new T.LineLoop(hatchShape, innerDockLines);
  innerDockHatch.position.setComponent(worldAxis(BRIDGE_EXIT_AXIS), roomSize / 2 + .04);
  innerDockHatch.quaternion.copy(exit.outline.quaternion);
  innerDockFrame.add(innerDockHatch);
  scene.add(innerDockFrame);

  // Lone amber Bridge chamber gliding through the Y = 27 exterior clearance gap
  const bridgeMesh = new T.Mesh(roomBox, bridgeMaterial);
  bridgeMesh.add(new T.LineSegments(roomEdges, bridgeLines));
  for (const faceSign of [-1, 1]) {
    const hatch = new T.LineLoop(hatchShape, bridgeLines);
    hatch.position.setComponent(worldAxis(BRIDGE_EXIT_AXIS), faceSign * (roomSize / 2 + .04));
    hatch.quaternion.copy(exit.outline.quaternion);
    bridgeMesh.add(hatch);
  }
  scene.add(bridgeMesh);

  // Part 7 close-up docking & exit schematic rig (hidden in interactive bridge mode)
  const dockSlotPos = points[0];
  const exitPos = exit.outline.position;
  const schematicGroup = new T.Group();
  schematicGroup.visible = false;

  // Shell-anchored telescoping clamp rig bolted to outer containment wall (X = exitPos.x)
  const rigSteelMat = new T.MeshStandardMaterial({
    color: '#3b4b54',
    metalness: 0.78,
    roughness: 0.36
  });
  const rigRodMat = new T.MeshStandardMaterial({
    color: '#8da3ae',
    metalness: 0.86,
    roughness: 0.24
  });
  const clampPadMat = new T.MeshStandardMaterial({
    color: '#f2b464',
    emissive: new T.Color('#f2b464'),
    emissiveIntensity: 1.0,
    metalness: 0.55,
    roughness: 0.28
  });

  const anchorSpan = roomSize / 2 + 1.55;
  const anchorX = exitPos.x;
  const frameBeam = new T.BoxGeometry(0.65, anchorSpan * 2 + 1.6, 0.85);
  const frameHBeam = new T.BoxGeometry(0.65, 0.85, anchorSpan * 2 + 1.6);
  for (const s of [-1, 1]) {
    const vBar = new T.Mesh(frameBeam, rigSteelMat);
    vBar.position.set(anchorX - 0.15, dockSlotPos.y, dockSlotPos.z + s * anchorSpan);
    const hBar = new T.Mesh(frameHBeam, rigSteelMat);
    hBar.position.set(anchorX - 0.15, dockSlotPos.y + s * anchorSpan, dockSlotPos.z);
    schematicGroup.add(vBar, hBar);
  }

  const housingGeo = new T.BoxGeometry(1.8, 2.0, 2.0);
  const rodGeo = new T.CylinderGeometry(0.32, 0.32, 1, 10);
  rodGeo.rotateZ(Math.PI / 2);
  const carriageGeo = new T.BoxGeometry(1.9, 1.35, 1.35);
  const strutGeo = new T.BoxGeometry(0.55, 0.45, 1.25);
  const jawPadGeo = new T.BoxGeometry(1.4, 0.75, 0.75);

  const dockClamps = [
    [-1, -1], [-1, 1], [1, -1], [1, 1]
  ].map(([sy, sz]) => {
    const anchorY = dockSlotPos.y + sy * anchorSpan;
    const anchorZ = dockSlotPos.z + sz * anchorSpan;

    const housing = new T.Mesh(housingGeo, rigSteelMat);
    housing.position.set(anchorX - 0.65, anchorY, anchorZ);

    const rod = new T.Mesh(rodGeo, rigRodMat);
    const carriage = new T.Mesh(carriageGeo, rigSteelMat);

    const jawGroup = new T.Group();
    const inward = new T.Vector3(0, -sy, -sz).normalize();
    const strut = new T.Mesh(strutGeo, rigRodMat);
    strut.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), inward);
    strut.position.copy(inward).multiplyScalar(-0.45);
    const lockPad = new T.Mesh(jawPadGeo, clampPadMat);
    lockPad.position.copy(inward).multiplyScalar(0.35);
    jawGroup.add(strut, lockPad);

    schematicGroup.add(housing, rod, carriage, jawGroup);
    return { anchorY, anchorZ, inward, rod, carriage, jawGroup };
  });

  function makeCollar(colorHex) {
    const box = new T.BoxGeometry(2.6, 4.9, 4.9);
    const frame = new T.LineSegments(
      new T.EdgesGeometry(box),
      new T.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 })
    );
    const fill = new T.Mesh(box, new T.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.18,
      depthWrite: false
    }));
    frame.add(fill);
    return { frame, fill };
  }
  const innerCollar = makeCollar('#7ef5e3');
  innerCollar.frame.position.set((innerDockPoint.x + dockSlotPos.x) / 2, dockSlotPos.y, dockSlotPos.z);
  const outerCollar = makeCollar('#ffd28a');
  outerCollar.frame.position.set((dockSlotPos.x + roomSize / 2 + exitPos.x) / 2, dockSlotPos.y, dockSlotPos.z);
  schematicGroup.add(innerCollar.frame, outerCollar.frame);

  const beamGeo = new T.ConeGeometry(8.5, 36, 20, 1, true);
  beamGeo.rotateZ(Math.PI / 2);
  beamGeo.translate(18, 0, 0);
  const exitBeamMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(0.85, 2.5, 2.2),
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false
  });
  const exitBeam = new T.Mesh(beamGeo, exitBeamMat);
  exitBeam.position.copy(exitPos);
  schematicGroup.add(exitBeam);

  const exitPathStart = innerDockPoint.clone();
  const exitPathEnd = exitPos.clone().add(new T.Vector3(24, 0, 0));
  const exitPathLine = new T.Line(
    new T.BufferGeometry().setFromPoints([exitPathStart, dockSlotPos.clone(), exitPathEnd]),
    new T.LineBasicMaterial({
      color: new T.Color().setRGB(0.95, 3.0, 2.6),
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false
    })
  );
  exitPathLine.renderOrder = 6;
  schematicGroup.add(exitPathLine);

  const chevRingGeo = new T.RingGeometry(1.5, 2.0, 4);
  chevRingGeo.rotateZ(Math.PI / 4);
  chevRingGeo.rotateY(Math.PI / 2);
  const exitChevrons = Array.from({ length: 4 }, () => {
    const chev = new T.Mesh(chevRingGeo, new T.MeshBasicMaterial({
      color: new T.Color().setRGB(1.1, 3.0, 2.6),
      transparent: true,
      opacity: 0,
      side: T.DoubleSide,
      depthWrite: false
    }));
    schematicGroup.add(chev);
    return chev;
  });

  const beaconMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(1.5, 3.4, 2.9),
    transparent: true,
    opacity: 0
  });
  const exitBeacon = new T.Mesh(new T.SphereGeometry(1.15, 16, 16), beaconMat);
  const beaconHalo = new T.LineLoop(
    hatchShape,
    new T.LineBasicMaterial({ color: new T.Color().setRGB(2.6, 2.0, 0.9), transparent: true, opacity: 0.9 })
  );
  beaconHalo.rotation.y = Math.PI / 2;
  beaconHalo.scale.setScalar(0.75);
  exitBeacon.add(beaconHalo);
  exitBeacon.visible = false;

  // Vertical shaft alignment laser guide rails + portal unsealing pulse ring
  const railZ = roomSize / 2 + 1.35;
  const railBottomY = dockSlotPos.y - ROOM_SIZE_FEET * 4.5;
  const railTopY = dockSlotPos.y + roomSize / 2 + 1.25;
  const guideRailGeo = new T.BufferGeometry().setFromPoints([
    new T.Vector3(dockSlotPos.x, railBottomY, dockSlotPos.z - railZ),
    new T.Vector3(dockSlotPos.x, railTopY, dockSlotPos.z - railZ),
    new T.Vector3(dockSlotPos.x, railBottomY, dockSlotPos.z + railZ),
    new T.Vector3(dockSlotPos.x, railTopY, dockSlotPos.z + railZ)
  ]);
  const guideRailMat = new T.LineBasicMaterial({
    color: '#f2b464',
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  });
  const guideRails = new T.LineSegments(guideRailGeo, guideRailMat);

  const sealRingMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(1.1, 3.2, 2.7),
    transparent: true,
    opacity: 0,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    depthWrite: false
  });
  const sealRing = new T.Mesh(new T.RingGeometry(2.6, 3.3, 32), sealRingMat);
  sealRing.position.copy(exitPos).add(new T.Vector3(0.35, 0, 0));
  sealRing.rotation.y = Math.PI / 2;
  sealRing.visible = false;

  schematicGroup.add(exitBeacon, guideRails, sealRing);
  scene.add(schematicGroup);
  const schematicTarget = new T.Vector3();

  const format = new Intl.NumberFormat('en-US');
  let fullScene;
  let showFull = false;
  let currentAspect = 1;
  let position = 0;
  let schematicPos = 0;
  let schematicStage = -1;
  let playing = false;
  let speedIndex = 0;
  let previousTime;
  let readoutKey;
  let lastDockedExitId = null;
  const latticeCam = { active: false, az: 0.42, el: 0.30, dist: 1020, panX: 0, panY: 0, panZ: 0 };
  const bridgeCam = { active: false, az: 0.62, el: 0.25, dist: 64, panX: 0, panY: 0, panZ: 0 };

  function applySpeedLabel() {
    if (!speedButton) return;
    speedButton.textContent = SPEEDS[speedIndex].shortLabel;
    speedButton.title = 'Playback speed: ' + SPEEDS[speedIndex].label;
    speedButton.setAttribute('aria-label', speedButton.title);
  }

  function resize(aspect) {
    currentAspect = aspect;
    fullScene?.resize(aspect);
    const halfHeight = Math.max(132, 148 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = -camera.left;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.position.set(175, 45, 220);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    schematicCam.aspect = aspect;
    schematicCam.updateProjectionMatrix();
  }

  function setPlaying(active) {
    playing = active;
    previousTime = undefined;
    play.textContent = active ? '⏸\uFE0E' : '▶\uFE0E';
    play.title = active ? 'Pause' : 'Play';
    play.setAttribute('aria-label', play.title);
    draw();
  }

  function seek(target) {
    if (showFull) position = Math.max(0, Math.min(target, CYCLE_SHIFTS));
    else schematicPos = Math.max(0, Math.min(target, 100));
    setPlaying(false);
  }

  function readFrame(at, slideStartOverride) {
    const shift = Math.floor(at);
    const state = BRIDGE_CYCLE[shift];
    const move = BRIDGE_CYCLE[shift + 1]?.move;
    const fraction = at - shift;
    const slideStart = slideStartOverride ?? SPEEDS[speedIndex].slideStart;
    const moving = Boolean(move && !reducedMotion.matches && fraction > slideStart);
    const progress = moving ? T.MathUtils.smoothstep(fraction, slideStart, 1) : 0;
    const minutes = shift * MINUTES_PER_SHIFT;
    const elapsed = Math.floor(minutes / 60) + 'h ' + String(minutes % 60).padStart(2, '0') + 'm';
    const bridgeSlot = state.slot;
    const movingBridge = moving && move?.room === BRIDGE_ROOM;
    const dockedExit = !movingBridge ? dockedExitAtShift(shift) : null;
    return {
      shift, state, move, moving, progress, elapsed, bridgeSlot, movingBridge, dockedExit,
      docked: Boolean(dockedExit),
      aligned: Boolean(dockedExit)
    };
  }

  function getFullScene() {
    if (!fullScene) {
      fullScene = createMotionScene(T, cinema);
      fullScene.resize(currentAspect);
      fullScene.setExitMode?.(getExitMode());
    }
    return fullScene;
  }

  function updateReadouts({shift, state, move, moving, elapsed, bridgeSlot, movingBridge, dockedExit, docked, aligned}) {
    const key = shift + ':' + moving;
    if (readoutKey === key) return;
    readoutKey = key;
    if (playing) {
      if (movingBridge) {
        const { msPerShift, slideStart } = SPEEDS[speedIndex];
        cinema?.audio?.bridgeSweep((msPerShift * (1 - slideStart)) / 1000);
      } else {
        cinema?.audio?.tick();
      }
      if (dockedExit && dockedExit.id !== lastDockedExitId) cinema?.audio?.dock();
    }
    lastDockedExitId = dockedExit?.id ?? null;
    slider.value = shift;
    slider.style.setProperty('--cut-ratio', shift / CYCLE_SHIFTS * 100 + '%');
    slider.setAttribute('aria-valuetext', 'Shift ' + shift + ' of ' + CYCLE_SHIFTS + ', ' + elapsed);
    clock.textContent = shift + ' / ' + CYCLE_SHIFTS + ' · ' + elapsed;
    bridgePosition.textContent = movingBridge ? slotLabel(move.from) + ' → ' + slotLabel(move.to) : slotLabel(bridgeSlot);
    docking.textContent = dockedExit ? 'Docked · ' + dockedExit.id : 'In transit';
    latch.textContent = dockedExit ? 'Open · ' + dockedExit.id : 'Locked';
    docking.dataset.active = String(docked);
    latch.dataset.active = String(aligned);
    if (showFull) {
      const {scheduled} = getFullScene().survey(shift);
      find('shifting').textContent = format.format(scheduled) + ' rooms';
    }
    previous.disabled = shift === 0;
    next.disabled = shift === CYCLE_SHIFTS;
  }

  function updateSchematicReadouts(p, { movingBridge }) {
    const pct = Math.round(p * 100);
    const stageIndex = p < 0.34 ? 0 : p < 0.54 ? 1 : p < 0.74 ? 2 : 3;
    slider.value = pct;
    slider.style.setProperty('--cut-ratio', pct + '%');
    slider.setAttribute('aria-valuetext', 'Docking procedure ' + pct + '% · Stage ' + (stageIndex + 1) + ' of 4');
    previous.disabled = pct <= 0;
    next.disabled = pct >= 100;

    if (playing && movingBridge && schematicStage === 0) {
      const { msPerShift, slideStart } = SPEEDS[speedIndex];
      cinema?.audio?.bridgeSweep((msPerShift * (1 - slideStart)) / 1000);
    }
    if (schematicStage === stageIndex && readoutKey === 'sch:' + stageIndex + ':' + pct) return;
    readoutKey = 'sch:' + stageIndex + ':' + pct;

    if (schematicStage !== stageIndex) {
      const prev = schematicStage;
      schematicStage = stageIndex;
      if (playing && prev !== -1) {
        if (stageIndex === 1) cinema?.audio?.dock();
        else if (stageIndex === 2) cinema?.audio?.hatch(true);
        else if (stageIndex === 3) cinema?.audio?.telemetryBurst();
      }
    }

    if (stageIndex === 0) {
      clock.textContent = 'Stage 1/4 · Approach (' + pct + '%)';
      docking.textContent = 'Approaching +Y';
      latch.textContent = 'Sealed';
      bridgePosition.textContent = '(14, 27, 10 → 14)';
    } else if (stageIndex === 1) {
      clock.textContent = 'Stage 2/4 · Clamps (' + pct + '%)';
      docking.textContent = 'Clamps locked';
      latch.textContent = 'Inner collar sealed';
      bridgePosition.textContent = '(14, 27, 14)';
    } else if (stageIndex === 2) {
      clock.textContent = 'Stage 3/4 · Unseal (' + pct + '%)';
      docking.textContent = 'Outer seal active';
      latch.textContent = 'Open · +Y';
      bridgePosition.textContent = '(14, 27, 14) → Y = 27.5';
    } else {
      clock.textContent = 'Stage 4/4 · Exit (' + pct + '%)';
      docking.textContent = pct >= 98 ? 'Exited' : 'Traversing';
      latch.textContent = 'Open · +Y';
      bridgePosition.textContent = '(14, 26, 14) → Exterior';
    }
    docking.dataset.active = String(stageIndex >= 1);
    latch.dataset.active = String(stageIndex >= 2);
  }

  function renderFrame(renderer, {shift, state, move, moving, progress, aligned, dockedExit}, full, section, time = 0, { orbit = false, resetCamera = false, cycleAt, wireframe = false, focusExit = false, followBridge = false, schematicProgress = null, cinematic = false, userCamera = null } = {}) {
    if (full) {
      return getFullScene().render(renderer, shift, progress, section, time, { orbit, resetCamera, cycleAt, wireframe, focusExit, followBridge, cinematic, userCamera });
    }
    const bridgeSlot = state.slot;
    bridgeMesh.position.copy(points[bridgeSlot]);
    if (moving && move?.room === BRIDGE_ROOM) {
      bridgeMesh.position.copy(points[move.from]).lerp(points[move.to], progress);
    }
    const isSchematic = schematicProgress !== null;
    schematicGroup.visible = isSchematic;
    let activeCamera = camera;
    let portalOpen = dockedExit?.id === '+Y';
    if (isSchematic) {
      const p = T.MathUtils.clamp(schematicProgress, 0, 1);
      const clampT = T.MathUtils.smoothstep(p, 0.34, 0.48);
      const portalT = T.MathUtils.smoothstep(p, 0.54, 0.70);
      const exitT = T.MathUtils.smoothstep(p, 0.74, 0.98);
      portalOpen = portalT > 0.25;

      guideRailMat.color.set(clampT > 0.5 ? '#7ef5e3' : '#f2b464');
      guideRailMat.opacity = clampT > 0.5 ? 0.88 : 0.62;
      if (portalT > 0.02 && portalT < 0.98) {
        sealRing.visible = true;
        sealRing.scale.setScalar(0.8 + 1.8 * portalT);
        sealRingMat.opacity = 0.75 * Math.sin(Math.PI * portalT);
      } else {
        sealRing.visible = false;
      }

      const extT = T.MathUtils.smoothstep(clampT, 0, 0.65);
      const pinchT = T.MathUtils.smoothstep(clampT, 0.60, 1.0);
      const tipX = T.MathUtils.lerp(anchorX - 1.4, dockSlotPos.x - 1.5, extT);
      const rodLen = Math.max(0.5, anchorX - tipX);
      const padLocked = pinchT > 0.65;
      clampPadMat.color.set(padLocked ? '#7ef5e3' : '#f2b464');
      clampPadMat.emissive.set(padLocked ? '#44c8b8' : '#f2b464');

      for (const { anchorY, anchorZ, inward, rod, carriage, jawGroup } of dockClamps) {
        rod.scale.set(rodLen, 1, 1);
        rod.position.set(tipX + rodLen / 2, anchorY, anchorZ);
        carriage.position.set(tipX, anchorY, anchorZ);
        jawGroup.position.set(tipX, anchorY, anchorZ).addScaledVector(inward, 1.15 * pinchT);
      }
      innerCollar.frame.visible = clampT > 0.02;
      innerCollar.frame.scale.set(Math.max(0.05, clampT), 1, 1);
      outerCollar.frame.visible = portalT > 0.02;
      outerCollar.frame.scale.set(Math.max(0.05, portalT), 1, 1);
      exitBeamMat.opacity = portalT * 0.42;

      for (let i = 0; i < exitChevrons.length; i++) {
        const chev = exitChevrons[i];
        if (portalT < 0.1) {
          chev.visible = false;
        } else {
          chev.visible = true;
          const phase = ((time * 0.00075) + i / exitChevrons.length) % 1;
          chev.position.lerpVectors(exitPathStart, exitPathEnd, phase);
          chev.material.opacity = portalT * 0.85 * Math.sin(Math.PI * phase);
        }
      }
      if (exitT > 0.005) {
        exitBeacon.visible = true;
        beaconMat.opacity = 1;
        exitBeacon.position.lerpVectors(exitPathStart, exitPathEnd, exitT);
      } else {
        exitBeacon.visible = false;
      }

      const dockMid = schematicTarget.copy(dockSlotPos).lerp(bridgeMesh.position, 0.25);
      if (userCamera) {
        dockMid.x += userCamera.panX ?? 0;
        dockMid.y += userCamera.panY ?? 0;
        dockMid.z += userCamera.panZ ?? 0;
      }
      const camAz = userCamera ? userCamera.az : T.MathUtils.lerp(0.76, 0.42, T.MathUtils.smoothstep(p, 0, 1));
      const camEl = userCamera ? userCamera.el : T.MathUtils.lerp(0.32, 0.18, T.MathUtils.smoothstep(p, 0.2, 0.9));
      const camDist = userCamera ? userCamera.dist : (p < 0.34
        ? T.MathUtils.lerp(78, 58, T.MathUtils.smoothstep(p, 0, 0.34))
        : T.MathUtils.lerp(58, 66, T.MathUtils.smoothstep(p, 0.54, 1.0)));
      schematicCam.position.set(
        dockMid.x + Math.sin(camAz) * Math.cos(camEl) * camDist,
        dockMid.y + Math.sin(camEl) * camDist,
        dockMid.z + Math.cos(camAz) * Math.cos(camEl) * camDist
      );
      schematicCam.lookAt(dockMid);
      activeCamera = schematicCam;
    }

    slots[0].material = portalOpen ? openLines : dockLines;
    exit.setOpen(portalOpen);
    dust.rotation.y = time * 0.000014;
    if (cinema?.renderScene) {
      cinema.renderScene(scene, activeCamera, time, {
        bloom: (aligned || portalOpen) ? 0.54 : 0.40,
        streak: (aligned || portalOpen) ? 0.22 : 0.14,
        vignette: 0.26
      });
    } else {
      renderer.render(scene, activeCamera);
    }
  }

  function render(time, renderer) {
    if (!showFull) {
      if (playing) {
        const dt = Math.min(time - (previousTime ?? time), 100);
        previousTime = time;
        const msPerPct = speedIndex === 0 ? 110 : (speedIndex === 1 ? 45 : 22);
        schematicPos += dt / msPerPct;
        if (schematicPos >= 100) {
          if (speedIndex === 2) {
            schematicPos %= 100;
            schematicStage = -1;
          } else {
            seek(100);
          }
        }
      }
      const p = schematicPos / 100;
      const approachAt = T.MathUtils.lerp(BRIDGE_DOCK_SHIFT - 4, BRIDGE_DOCK_SHIFT, Math.min(1, p / 0.34));
      const frame = readFrame(approachAt, 0.08);
      updateSchematicReadouts(p, frame);
      renderFrame(renderer, frame, false, undefined, time, {
        schematicProgress: p,
        userCamera: bridgeCam.active ? bridgeCam : null
      });
      return playing;
    }
    if (playing) {
      position += Math.min(time - (previousTime ?? time), 100) / SPEEDS[speedIndex].msPerShift;
      previousTime = time;
      if (position >= CYCLE_SHIFTS) {
        if (speedIndex === 2) position %= CYCLE_SHIFTS;
        else seek(CYCLE_SHIFTS);
      }
    }
    const frame = readFrame(position);
    updateReadouts(frame);
    renderFrame(renderer, frame, true, undefined, time, {
      orbit: playing && !reducedMotion.matches,
      cycleAt: position,
      cinematic: true,
      userCamera: latticeCam.active ? latticeCam : null
    });
    return playing;
  }

  const STAGE_STOPS = [0, 36, 56, 76, 100];
  slider.max = CYCLE_SHIFTS;
  slider.addEventListener('input', () => seek(Number(slider.value)));
  previous.addEventListener('click', () => {
    if (showFull) return seek(Math.floor(position) - 1);
    const prev = [...STAGE_STOPS].reverse().find(stop => stop < schematicPos - 1) ?? 0;
    seek(prev);
  });
  next.addEventListener('click', () => {
    if (showFull) return seek(Math.floor(position) + 1);
    const nxt = STAGE_STOPS.find(stop => stop > schematicPos + 1) ?? 100;
    seek(nxt);
  });
  find('dock-jump').addEventListener('click', () => {
    if (!showFull) return seek(38);
    const cur = Math.floor(position);
    if (getExitMode() === 'canon') {
      return seek(cur >= CYCLE_SHIFTS ? 0 : CYCLE_SHIFTS);
    }
    const nextDock = cur >= CYCLE_SHIFTS
      ? EXIT_INTERVAL_SHIFTS
      : Math.min(CYCLE_SHIFTS, (Math.floor(cur / EXIT_INTERVAL_SHIFTS) + 1) * EXIT_INTERVAL_SHIFTS);
    seek(nextDock);
  });
  find('alignment-jump').addEventListener('click', () => seek(showFull ? CYCLE_SHIFTS : 62));
  speedButton?.addEventListener('click', () => {
    speedIndex = (speedIndex + 1) % SPEEDS.length;
    applySpeedLabel();
    draw();
  });
  play.addEventListener('click', () => {
    if (showFull && position === CYCLE_SHIFTS) position = 0;
    if (!showFull && schematicPos >= 100) {
      schematicPos = 0;
      schematicStage = -1;
    }
    setPlaying(!playing);
  });
  reducedMotion.addEventListener('change', draw);
  applySpeedLabel();
  resize(1);

  function ensureCam(cam) {
    if (cam.active) return;
    if (showFull) {
      cam.az = 0.42;
      cam.el = 0.30;
      cam.dist = 1020;
    } else {
      const p = schematicPos / 100;
      cam.az = T.MathUtils.lerp(0.76, 0.42, T.MathUtils.smoothstep(p, 0, 1));
      cam.el = T.MathUtils.lerp(0.32, 0.18, T.MathUtils.smoothstep(p, 0.2, 0.9));
      cam.dist = p < 0.34
        ? T.MathUtils.lerp(78, 58, T.MathUtils.smoothstep(p, 0, 0.34))
        : T.MathUtils.lerp(58, 66, T.MathUtils.smoothstep(p, 0.54, 1.0));
    }
    cam.active = true;
  }

  return {
    render, resize,
    orbitBy(dAz, dEl) {
      const cam = showFull ? latticeCam : bridgeCam;
      ensureCam(cam);
      cam.az += dAz;
      cam.el = T.MathUtils.clamp(cam.el + dEl, showFull ? -1.35 : -0.85, showFull ? 1.35 : 1.15);
      draw();
    },
    zoomBy(factor) {
      const cam = showFull ? latticeCam : bridgeCam;
      ensureCam(cam);
      cam.dist = T.MathUtils.clamp(cam.dist * factor, showFull ? 460 : 34, showFull ? 1600 : 140);
      draw();
    },
    panBy(dxPx, dyPx, viewportHeight) {
      const cam = showFull ? latticeCam : bridgeCam;
      ensureCam(cam);
      const rightX = Math.cos(cam.az);
      const rightZ = -Math.sin(cam.az);
      const upX = -Math.sin(cam.az) * Math.sin(cam.el);
      const upY = Math.cos(cam.el);
      const upZ = -Math.cos(cam.az) * Math.sin(cam.el);
      const worldPerPx = (0.78 * cam.dist) / Math.max(1, viewportHeight);
      const limit = showFull ? 360 : 55;
      cam.panX = T.MathUtils.clamp(cam.panX + rightX * (-dxPx * worldPerPx) + upX * (dyPx * worldPerPx), -limit, limit);
      cam.panY = T.MathUtils.clamp(cam.panY + upY * (dyPx * worldPerPx), -limit, limit);
      cam.panZ = T.MathUtils.clamp(cam.panZ + rightZ * (-dxPx * worldPerPx) + upZ * (dyPx * worldPerPx), -limit, limit);
      draw();
    },
    resetCamera() {
      const cam = showFull ? latticeCam : bridgeCam;
      cam.active = false;
      cam.panX = 0;
      cam.panY = 0;
      cam.panZ = 0;
      draw();
    },
    present(renderer, at, full, section, time = 0, { orbit = false, slideStart, wireframe = false, focusExit = false, followBridge = false, schematicProgress = null, cinematic = false } = {}) {
      const frame = readFrame(at, slideStart);
      const sectionScheduled = renderFrame(renderer, frame, full, section, time, {
        orbit,
        resetCamera: !orbit && !followBridge,
        cycleAt: at,
        wireframe,
        focusExit,
        followBridge,
        schematicProgress,
        cinematic
      });
      return {
        ...frame,
        sectionScheduled,
        scheduled: full ? getFullScene().survey(frame.shift).scheduled : null
      };
    },
    isPlaying() { return playing; },
    getShift() {
      return {
        shift: Math.floor(position),
        total: CYCLE_SHIFTS,
        showFull,
        schematicPct: Math.round(schematicPos)
      };
    },
    setScope(full) {
      showFull = full;
      speedIndex = full ? 2 : 0;
      applySpeedLabel();
      readoutKey = undefined;
      latticeCam.active = false;
      latticeCam.panX = 0;
      latticeCam.panY = 0;
      latticeCam.panZ = 0;
      bridgeCam.active = false;
      bridgeCam.panX = 0;
      bridgeCam.panY = 0;
      bridgeCam.panZ = 0;
      slider.max = full ? CYCLE_SHIFTS : 100;
      if (!full) {
        schematicPos = 0;
        schematicStage = -1;
      }
      find('scope').textContent = full
        ? '24h Megastructure · drag orbit · right-drag / WASD pan'
        : 'Y = 27 Docking Schematic · drag orbit · right-drag / WASD pan';
      find('dock-jump').textContent = full ? 'Next dock' : 'Stage 2 · Clamps';
      find('alignment-jump').textContent = full ? '24h alignment' : 'Stage 3 · Unseal';
      find('lattice-next').hidden = !full;
    },
    start() {
      if (reducedMotion.matches) return;
      if (showFull ? position < CYCLE_SHIFTS : schematicPos < 100) setPlaying(true);
    },
    pause() { setPlaying(false); },
    seek,
    setExitMode(mode) {
      readoutKey = undefined;
      fullScene?.setExitMode?.(mode);
    }
  };
}
