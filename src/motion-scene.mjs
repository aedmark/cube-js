import {
  LATTICE_SIZE_FEET, ROOM_SIZE_FEET, SHELL_INTERIOR_FEET, SIDE, roomCenterFeet, wireframePositions, worldAxis
} from './lattice.mjs';
import { createAllExitHatches, createOuterShell } from './outer-shell.mjs';
import { BRIDGE_SLOTS, CYCLE_SHIFTS, dockedExitAtShift } from './bridge-cycle.mjs';
import { createLatticeMotion, slotCoordinates } from './lattice-motion.mjs';
import {
  attachInstanceGlow, createAtmosphericDust, createCinematicHullMaps, createInstancedGlowMaterial, createPodMaps
} from './cinema.mjs';

const RESTING_GLOW = 0.22;
const MOVING_GLOW = 1.95;
const BRIDGE_GLOW = 1.65;

export function createMotionScene(T, cinema = null) {
  const {states, schedule, bridgeId, exitRoomIds, exitVeinRoomIds, roomCount, movingCount} = createLatticeMotion();
  const exitRoomSet = new Set(exitRoomIds);
  const scene = new T.Scene();
  scene.background = new T.Color('#04080d');
  scene.fog = new T.FogExp2('#04080d', 0.00048);
  if (cinema?.envMap) scene.environment = cinema.envMap;

  const camera = new T.OrthographicCamera(-350, 350, 350, -350, .1, 2600);
  camera.position.set(675, 440, 900);
  camera.lookAt(0, 0, 0);
  const sectionCamera = camera.clone();
  const cinemaCam = new T.PerspectiveCamera(46, 1, 2, 3600);
  let cinemaInitialized = false;
  let cinemaAz = 0.38;
  let cinemaEl = 0.30;
  let lastCinemaCycleAt = -1;
  const followCam = new T.PerspectiveCamera(48, 1, 1, 3200);
  const followPos = new T.Vector3();
  const followLook = new T.Vector3();
  const followDesiredPos = new T.Vector3();
  const followDesiredLook = new T.Vector3();
  const bridgeWorld = new T.Vector3();
  const radialOut = new T.Vector3();
  const followUp = new T.Vector3(0, 1, 0);
  const followSide = new T.Vector3(1, 0, 0);
  const followLift = new T.Vector3(0, 1, 0);
  const followCamUp = new T.Vector3(0, 1, 0);
  const followViewDir = new T.Vector3();
  let followInitialized = false;
  let lastFollowCycleAt = -1;

  const hemi = new T.HemisphereLight('#bfeef4', '#1a2a33', 1.1);
  const lamp = new T.DirectionalLight('#dcffff', 2.35);
  lamp.position.set(420, 620, 380);
  const rim = new T.DirectionalLight('#f2b464', 1.15);
  rim.position.set(-520, -180, -420);
  const rimFill = new T.DirectionalLight('#6cb8ff', 0);
  rimFill.position.set(-480, 340, 460);
  const bridgeLight = new T.PointLight('#ffaa48', 0, 260, 1.4);
  scene.add(hemi, lamp, rim, rimFill, bridgeLight);

  const edge = new T.BoxGeometry(LATTICE_SIZE_FEET, LATTICE_SIZE_FEET, LATTICE_SIZE_FEET);
  const envelope = new T.LineSegments(new T.EdgesGeometry(edge), new T.LineDashedMaterial({
    color: '#6bb8b8', transparent: true, opacity: .55, depthWrite: false, dashSize: 5, gapSize: 5
  }));
  edge.dispose();
  envelope.computeLineDistances();
  const exits = createAllExitHatches(T);
  const wholeView = new T.Group();
  const dust = createAtmosphericDust(T, {
    count: 240, span: 540, size: 1.45, color: '#9cf5ec', opacity: 0.20, seed: 2049
  });
  wholeView.add(envelope, createOuterShell(T), exits.group, dust);
  scene.add(wholeView);

  const podMaps = cinema?.podMaps ?? createPodMaps(T);
  const hullMaps = createCinematicHullMaps(T);
  const podMaterial = createInstancedGlowMaterial(T, {
    map: podMaps.map,
    emissiveMap: podMaps.emissiveMap,
    roughnessMap: podMaps.roughnessMap,
    bumpMap: podMaps.bumpMap,
    bumpScale: 0.14,
    metalness: 0.62,
    roughness: 0.44
  });
  const hullMaterial = createInstancedGlowMaterial(T, {
    map: hullMaps.map,
    emissiveMap: hullMaps.emissiveMap,
    roughnessMap: hullMaps.roughnessMap,
    bumpMap: hullMaps.bumpMap,
    bumpScale: 0.62,
    metalness: 0.80,
    roughness: 0.34,
    envMapIntensity: 1.55
  });

  const size = ROOM_SIZE_FEET * .93;
  const wholeGeo = new T.BoxGeometry(size, size, size);
  const wholeGlow = attachInstanceGlow(T, wholeGeo, roomCount, RESTING_GLOW);
  const rooms = new T.InstancedMesh(wholeGeo, podMaterial, roomCount);
  rooms.instanceMatrix.setUsage(T.DynamicDrawUsage);
  rooms.frustumCulled = false;
  const latticeWireGeo = new T.BufferGeometry();
  latticeWireGeo.setAttribute('position', new T.Float32BufferAttribute(wireframePositions(2, SIDE), 3));
  const latticeWire = new T.LineSegments(latticeWireGeo, new T.LineBasicMaterial({
    color: '#5ec8c8', transparent: true, opacity: .035, depthWrite: false
  }));
  latticeWire.visible = false;
  const activeSet = new Set([bridgeId]);
  for (const slides of schedule) {
    for (const {room} of slides) activeSet.add(room);
  }
  const activeRoomIds = [...activeSet];
  const activeIndexByRoom = new Map(activeRoomIds.map((room, index) => [room, index]));
  const activeGeo = new T.BoxGeometry(size, size, size);
  const activeGlow = attachInstanceGlow(T, activeGeo, activeRoomIds.length, RESTING_GLOW);
  const activeRooms = new T.InstancedMesh(activeGeo, podMaterial, activeRoomIds.length);
  activeRooms.instanceMatrix.setUsage(T.DynamicDrawUsage);
  activeRooms.frustumCulled = false;
  activeRooms.visible = false;
  wholeView.add(rooms, latticeWire, activeRooms);

  const sectionCount = (SIDE + 2) ** 2;
  const sectionGeo = new T.BoxGeometry(size, size, size);
  const sectionGlow = attachInstanceGlow(T, sectionGeo, sectionCount, RESTING_GLOW);
  const sectionView = new T.Group();
  const sectionRooms = new T.InstancedMesh(sectionGeo, podMaterial, sectionCount);
  sectionRooms.name = 'Section chambers';
  sectionRooms.instanceMatrix.setUsage(T.DynamicDrawUsage);
  sectionRooms.frustumCulled = false;

  const sectionGrid = new T.GridHelper(SHELL_INTERIOR_FEET, SIDE + 2, '#2d5864', '#1a353e');
  const vacancyEdges = new T.EdgesGeometry(wholeGeo).getAttribute('position');
  const vacancies = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({
    color: new T.Color().setRGB(2.4, 1.55, 0.65),
    transparent: true,
    opacity: .95,
    depthTest: false,
    depthWrite: false
  }));
  vacancies.name = 'Vacant destinations';
  vacancies.frustumCulled = false;
  vacancies.renderOrder = 2;
  sectionView.add(sectionGrid, sectionRooms, vacancies);
  scene.add(sectionView);

  const palette = ['#3d6e78', '#447982', '#4c848c', '#548b92'].map(color => new T.Color(color));
  const movingColor = new T.Color('#8ff5de');
  const bridgeColor = new T.Color('#e29a48');
  const matrix = new T.Matrix4();
  const slotPositions = new Map();
  const position = new T.Vector3();
  let renderedShift;
  let renderedFraction;
  let viewportAspect = 1;
  let renderedSection;
  let sectionShift;
  let sectionSlides = [];
  let coloredRooms = [];
  let activeColoredRooms = [];
  let renderedMode;
  const distinct = new Set();
  const chambersMoved = schedule.map(slides => {
    for (const {room} of slides) distinct.add(room);
    return distinct.size;
  });

  const restingColor = room => room === bridgeId
    ? bridgeColor
    : palette[(room * 17 + Math.floor(room / SIDE)) % palette.length];
  const restingGlow = room => room === bridgeId ? BRIDGE_GLOW : RESTING_GLOW;

  for (let room = 0; room < roomCount; room++) {
    rooms.setColorAt(room, restingColor(room));
    wholeGlow.setX(room, restingGlow(room));
  }
  rooms.instanceColor.needsUpdate = true;
  wholeGlow.needsUpdate = true;

  for (const [index, room] of activeRoomIds.entries()) {
    const isExit = exitRoomSet.has(room);
    activeRooms.setColorAt(index, isExit ? movingColor : restingColor(room));
    activeGlow.setX(index, isExit ? 2.2 : restingGlow(room));
  }
  activeRooms.instanceColor.needsUpdate = true;
  activeGlow.needsUpdate = true;

  function point(slot) {
    let result = slotPositions.get(slot);
    if (!result) {
      result = new T.Vector3(...roomCenterFeet(slotCoordinates(slot)));
      slotPositions.set(slot, result);
    }
    return result;
  }

  function place(room, center) {
    rooms.setMatrixAt(room, matrix.makeTranslation(center.x, center.y, center.z));
  }

  function placeActive(room, center) {
    const index = activeIndexByRoom.get(room);
    if (index !== undefined) activeRooms.setMatrixAt(index, matrix.makeTranslation(center.x, center.y, center.z));
  }

  const focusRoomIds = [...exitVeinRoomIds, bridgeId];
  const focusIndexByRoom = new Map(focusRoomIds.map((room, index) => [room, index]));
  const focusGeo = new T.BoxGeometry(size, size, size);
  const focusGlow = attachInstanceGlow(T, focusGeo, focusRoomIds.length, RESTING_GLOW);
  const focusRooms = new T.InstancedMesh(focusGeo, podMaterial, focusRoomIds.length);
  focusRooms.instanceMatrix.setUsage(T.DynamicDrawUsage);
  focusRooms.frustumCulled = false;
  focusRooms.visible = false;
  const companionColor = new T.Color('#294a54');
  for (const [index, room] of focusRoomIds.entries()) {
    const isExit = exitRoomSet.has(room);
    const isBridge = room === bridgeId;
    focusRooms.setColorAt(index, isExit ? movingColor : (isBridge ? bridgeColor : companionColor));
    focusGlow.setX(index, isExit ? 2.2 : (isBridge ? BRIDGE_GLOW : 0.18));
  }
  focusRooms.instanceColor.needsUpdate = true;
  focusGlow.needsUpdate = true;

  const exitLoopGroup = new T.Group();
  const exitLoopMaterial = new T.LineBasicMaterial({
    color: new T.Color().setRGB(0.6, 2.4, 2.1),
    transparent: true,
    opacity: .68,
    depthTest: false,
    depthWrite: false
  });
  for (const roomId of exitRoomIds) {
    const loopPoints = [];
    let prevSlot;
    for (const state of states) {
      const slot = state[roomId];
      if (slot !== prevSlot) {
        loopPoints.push(point(slot));
        prevSlot = slot;
      }
    }
    const loopLine = new T.Line(new T.BufferGeometry().setFromPoints(loopPoints), exitLoopMaterial);
    loopLine.renderOrder = 4;
    exitLoopGroup.add(loopLine);
  }
  exitLoopGroup.visible = false;

  const passageLen = ROOM_SIZE_FEET * 1.5 + 48;
  const exitPassage = new T.Group();
  const passageShaft = new T.Line(
    new T.BufferGeometry().setFromPoints([
      new T.Vector3(0, 0, 0),
      new T.Vector3(0, 0, passageLen)
    ]),
    new T.LineBasicMaterial({
      color: new T.Color().setRGB(0.75, 2.8, 2.5),
      transparent: true,
      opacity: .7,
      depthTest: false,
      depthWrite: false
    })
  );
  passageShaft.renderOrder = 6;
  exitPassage.add(passageShaft);
  const chevronGeo = new T.BufferGeometry().setFromPoints([
    new T.Vector3(-6, 0, -6), new T.Vector3(0, 0, 4),
    new T.Vector3(6, 0, -6), new T.Vector3(0, 0, 4),
    new T.Vector3(0, -6, -6), new T.Vector3(0, 0, 4),
    new T.Vector3(0, 6, -6), new T.Vector3(0, 0, 4)
  ]);
  const exitChevrons = Array.from({length: 3}, () => {
    const chevron = new T.LineSegments(
      chevronGeo,
      new T.LineBasicMaterial({
        color: new T.Color().setRGB(1.0, 3.4, 3.0),
        transparent: true,
        opacity: .95,
        depthTest: false,
        depthWrite: false
      })
    );
    chevron.renderOrder = 7;
    exitPassage.add(chevron);
    return chevron;
  });
  exitPassage.visible = false;
  const passageNormal = new T.Vector3();
  const localForward = new T.Vector3(0, 0, 1);
  const upAxis = new T.Vector3(0, 1, 0);
  const bridgeCircuitLine = new T.LineLoop(
    new T.BufferGeometry().setFromPoints(BRIDGE_SLOTS.map(coord => new T.Vector3(...roomCenterFeet(coord)))),
    new T.LineBasicMaterial({
      color: '#e29a48',
      transparent: true,
      opacity: .26,
      depthWrite: false
    })
  );
  bridgeCircuitLine.visible = false;
  wholeView.add(focusRooms, exitLoopGroup, exitPassage, bridgeCircuitLine);

  function placeFocus(room, center) {
    const index = focusIndexByRoom.get(room);
    if (index !== undefined) focusRooms.setMatrixAt(index, matrix.makeTranslation(center.x, center.y, center.z));
  }

  const sectionCenter = new T.Vector3();
  const sectionViewOffset = new T.Vector3();

  function frameSection({axis, layer}) {
    const coordinate = Array(3).fill((SIDE + 1) / 2);
    coordinate[axis] = layer;
    sectionCenter.set(...roomCenterFeet(coordinate));
    const horizontal = axis === 2;
    if (horizontal) sectionViewOffset.set(350, 760, 500);
    else sectionViewOffset.set(770, 255, 330);
    sectionCamera.position.copy(sectionCenter).add(sectionViewOffset);
    sectionCamera.lookAt(sectionCenter);
    const normal = worldAxis(axis);
    sectionGrid.position.copy(sectionCenter).setComponent(normal, sectionCenter.getComponent(normal) - size / 2);
    sectionGrid.rotation.z = horizontal ? 0 : Math.PI / 2;
  }

  function markVacancies() {
    const vertices = [];
    for (const {to} of sectionSlides) {
      const center = point(to);
      for (let vertex = 0; vertex < vacancyEdges.count; vertex++) {
        vertices.push(center.x + vacancyEdges.getX(vertex), center.y + vacancyEdges.getY(vertex),
          center.z + vacancyEdges.getZ(vertex));
      }
    }
    vacancies.geometry.dispose();
    vacancies.geometry = new T.BufferGeometry();
    vacancies.geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  }

  function renderFrame(renderer, targetScene, targetCamera, time, fxOptions) {
    if (cinema?.renderScene) cinema.renderScene(targetScene, targetCamera, time, fxOptions);
    else renderer.render(targetScene, targetCamera);
  }

  function renderSection(renderer, shift, fraction, {plane, right, bottom}, time) {
    if (renderedSection !== plane || sectionShift !== shift) {
      if (renderedSection !== plane) frameSection(plane);
      renderedSection = plane;
      sectionShift = shift;
      sectionRooms.count = 0;
      sectionSlides = [];
      const contains = slot => slotCoordinates(slot)[plane.axis] === plane.layer;
      const moves = new Map((schedule[shift + 1] ?? []).filter(({from, to}) => contains(from) && contains(to))
        .map(move => [move.room, move]));
      for (const [room, slot] of states[shift].entries()) {
        if (!contains(slot)) continue;
        const index = sectionRooms.count++;
        const center = point(slot);
        const move = moves.get(room);
        sectionRooms.setMatrixAt(index, matrix.makeTranslation(center.x, center.y, center.z));
        sectionRooms.setColorAt(index, move ? movingColor : restingColor(room));
        sectionGlow.setX(index, move ? MOVING_GLOW : restingGlow(room));
        if (move) sectionSlides.push({index, from: slot, to: move.to});
      }
      sectionRooms.instanceColor.needsUpdate = true;
      sectionGlow.needsUpdate = true;
      markVacancies();
    }
    for (const {index, from, to} of sectionSlides) {
      position.copy(point(from)).lerp(point(to), fraction);
      sectionRooms.setMatrixAt(index, matrix.makeTranslation(position.x, position.y, position.z));
    }
    sectionRooms.instanceMatrix.needsUpdate = true;
    const width = viewportAspect;
    const span = Math.max(.1, Math.min(width * (1 - right), 1 - bottom));
    const halfHeight = SHELL_INTERIOR_FEET * .72 / span;
    const insetX = right * width * halfHeight;
    const insetY = bottom * halfHeight;
    sectionCamera.left = -halfHeight * width + insetX;
    sectionCamera.right = halfHeight * width + insetX;
    sectionCamera.top = halfHeight - insetY;
    sectionCamera.bottom = -halfHeight - insetY;
    sectionCamera.updateProjectionMatrix();
    renderFrame(renderer, scene, sectionCamera, time, { bloom: 0.44, streak: 0.16, vignette: 0.25 });
    return sectionSlides.length;
  }

  function render(renderer, shift, fraction, section, time = 0, { orbit = false, resetCamera = false, cycleAt, wireframe = false, focusExit = false, followBridge = false, cinematic = false, userCamera = null } = {}) {
    wholeView.visible = !section;
    sectionView.visible = Boolean(section);
    if (section) {
      followInitialized = false;
      cinemaInitialized = false;
      bridgeLight.intensity = 0;
      rimFill.intensity = 0;
      lamp.intensity = 2.35;
      rim.intensity = 1.15;
      hemi.intensity = 1.1;
      return renderSection(renderer, shift, fraction, section, time);
    }
    const mode = cinematic ? 'cinematic' : (wireframe ? (focusExit ? 'focus' : 'wireframe') : 'solid');
    if (cinematic) {
      followInitialized = false;
      lamp.intensity = 3.2;
      rim.intensity = 2.2;
      rimFill.intensity = 1.85;
      hemi.intensity = 1.35;
      bridgeLight.intensity = 520;
    } else {
      cinemaInitialized = false;
      lamp.intensity = 2.35;
      rim.intensity = 1.15;
      rimFill.intensity = 0;
      hemi.intensity = 1.1;
      bridgeLight.intensity = 0;
      if (!followBridge) {
        followInitialized = false;
        if (mode === 'focus') {
          const progress = (cycleAt ?? (shift + fraction)) / CYCLE_SHIFTS;
          const az = orbit ? 0.14 - 2 * Math.PI * progress : 0.14;
          const el = orbit ? 0.24 + 0.10 * Math.sin(2 * Math.PI * progress) : 0.20;
          const radius = 1210;
          camera.position.set(
            Math.sin(az) * Math.cos(el) * radius,
            Math.sin(el) * radius,
            Math.cos(az) * Math.cos(el) * radius
          );
          camera.lookAt(0, 0, 0);
        } else if (resetCamera) {
          camera.position.set(675, 440, 900);
          camera.lookAt(0, 0, 0);
        } else if (orbit) {
          const progress = (cycleAt ?? (shift + fraction)) / CYCLE_SHIFTS;
          const az = 0.65 - 2 * Math.PI * progress;
          const el = 0.38 + 0.10 * Math.sin(2 * Math.PI * progress);
          const radius = 1210;
          camera.position.set(
            Math.sin(az) * Math.cos(el) * radius,
            Math.sin(el) * radius,
            Math.cos(az) * Math.cos(el) * radius
          );
          camera.lookAt(0, 0, 0);
        }
      }
    }
    const targetRoomsMat = cinematic ? hullMaterial : podMaterial;
    if (rooms.material !== targetRoomsMat) rooms.material = targetRoomsMat;
    rooms.visible = mode === 'solid' || mode === 'cinematic';
    latticeWire.visible = mode === 'wireframe' || mode === 'focus';
    activeRooms.visible = mode === 'wireframe';
    focusRooms.visible = mode === 'focus';
    exitLoopGroup.visible = mode === 'wireframe' || mode === 'focus';
    bridgeCircuitLine.visible = mode !== 'solid';
    bridgeCircuitLine.material.opacity = cinematic ? 0.14 : 0.26;
    envelope.material.opacity = cinematic ? 0.28 : 0.55;
    if (mode !== renderedMode) {
      renderedShift = undefined;
      renderedMode = mode;
    }
    const nextMoves = schedule[shift + 1] ?? [];
    if (mode === 'focus') {
      if (shift !== renderedShift) {
        for (const room of focusRoomIds) placeFocus(room, point(states[shift][room]));
        focusRooms.instanceMatrix.needsUpdate = true;
      }
      if (shift !== renderedShift || fraction !== renderedFraction) {
        for (const {room, from, to} of nextMoves) {
          if (focusIndexByRoom.has(room)) {
            placeFocus(room, position.copy(point(from)).lerp(point(to), fraction));
          }
        }
        focusRooms.instanceMatrix.needsUpdate = true;
      }
    } else if (mode === 'wireframe') {
      if (shift !== renderedShift) {
        for (const room of activeRoomIds) placeActive(room, point(states[shift][room]));
        for (const room of activeColoredRooms) {
          const index = activeIndexByRoom.get(room);
          activeRooms.setColorAt(index, restingColor(room));
          activeGlow.setX(index, restingGlow(room));
        }
        activeColoredRooms = nextMoves.map(({room}) => room).filter(room => room !== bridgeId && !exitRoomSet.has(room));
        for (const room of activeColoredRooms) {
          const index = activeIndexByRoom.get(room);
          activeRooms.setColorAt(index, movingColor);
          activeGlow.setX(index, MOVING_GLOW);
        }
        activeRooms.instanceColor.needsUpdate = true;
        activeGlow.needsUpdate = true;
        activeRooms.instanceMatrix.needsUpdate = true;
      }
      if (shift !== renderedShift || fraction !== renderedFraction) {
        for (const {room, from, to} of nextMoves) {
          placeActive(room, position.copy(point(from)).lerp(point(to), fraction));
        }
        activeRooms.instanceMatrix.needsUpdate = true;
      }
    } else {
      if (shift !== renderedShift) {
        states[shift].forEach((slot, room) => place(room, point(slot)));
        for (const room of coloredRooms) {
          rooms.setColorAt(room, restingColor(room));
          wholeGlow.setX(room, restingGlow(room));
        }
        coloredRooms = nextMoves.map(({room}) => room).filter(room => room !== bridgeId);
        for (const room of coloredRooms) {
          rooms.setColorAt(room, movingColor);
          wholeGlow.setX(room, MOVING_GLOW);
        }
        rooms.instanceColor.needsUpdate = true;
        wholeGlow.needsUpdate = true;
        rooms.instanceMatrix.needsUpdate = true;
      }
      if (shift !== renderedShift || fraction !== renderedFraction) {
        for (const {room, from, to} of nextMoves) {
          place(room, position.copy(point(from)).lerp(point(to), fraction));
        }
        rooms.instanceMatrix.needsUpdate = true;
      }
    }
    renderedShift = shift;
    renderedFraction = fraction;
    const dockedExit = fraction === 0 ? dockedExitAtShift(shift) : null;
    const open = Boolean(dockedExit);
    exits.setActiveExit(dockedExit?.id ?? null);
    const showPassage = mode !== 'solid' && Boolean(dockedExit) && shift > 0;
    exitPassage.visible = showPassage;
    if (showPassage) {
      passageNormal.set(0, 0, 0).setComponent(worldAxis(dockedExit.axis), dockedExit.sign);
      exitPassage.position.set(...roomCenterFeet(dockedExit.inner));
      if (passageNormal.z < -0.5) {
        exitPassage.quaternion.setFromAxisAngle(upAxis, Math.PI);
      } else {
        exitPassage.quaternion.setFromUnitVectors(localForward, passageNormal);
      }
      for (let i = 0; i < exitChevrons.length; i++) {
        const phase = ((time * 0.00055) + i / exitChevrons.length) % 1;
        const chevron = exitChevrons[i];
        chevron.position.set(0, 0, passageLen * phase);
        chevron.material.opacity = Math.sin(Math.PI * phase);
      }
    }
    if (followBridge || cinematic) {
      const bridgeMove = nextMoves.find(({room}) => room === bridgeId);
      if (bridgeMove) {
        bridgeWorld.copy(point(bridgeMove.from)).lerp(point(bridgeMove.to), fraction);
      } else {
        bridgeWorld.copy(point(states[shift][bridgeId]));
      }
    }
    if (cinematic) {
      radialOut.copy(bridgeWorld);
      if (radialOut.lengthSq() > 1e-4) radialOut.normalize();
      bridgeLight.position.copy(bridgeWorld).addScaledVector(radialOut, 12);

      const cycleAtValue = cycleAt ?? (shift + fraction);
      const progress = cycleAtValue / CYCLE_SHIFTS;
      let radius;
      if (userCamera) {
        cinemaAz = userCamera.az;
        cinemaEl = userCamera.el;
        radius = userCamera.dist;
        cinemaInitialized = true;
      } else {
        if (cycleAtValue < lastCinemaCycleAt - 1) cinemaInitialized = false;
        lastCinemaCycleAt = cycleAtValue;

        const horiz = Math.hypot(bridgeWorld.x, bridgeWorld.z);
        const targetAz = horiz > 24 ? Math.atan2(bridgeWorld.x, bridgeWorld.z) + 0.38 : cinemaAz;
        const targetEl = T.MathUtils.clamp(0.26 + (bridgeWorld.y / 250) * 0.34, -0.20, 0.58);
        if (!cinemaInitialized || !orbit) {
          cinemaAz = targetAz;
          cinemaEl = targetEl;
          cinemaInitialized = true;
        } else {
          const azDelta = Math.atan2(Math.sin(targetAz - cinemaAz), Math.cos(targetAz - cinemaAz));
          cinemaAz += azDelta * 0.032;
          cinemaEl = T.MathUtils.lerp(cinemaEl, targetEl, 0.035);
        }
        radius = T.MathUtils.lerp(1060, 960, Math.sin(Math.PI * progress));
      }
      const panX = userCamera?.panX ?? 0;
      const panY = userCamera?.panY ?? 0;
      const panZ = userCamera?.panZ ?? 0;
      cinemaCam.position.set(
        panX + Math.sin(cinemaAz) * Math.cos(cinemaEl) * radius,
        panY + Math.sin(cinemaEl) * radius,
        panZ + Math.cos(cinemaAz) * Math.cos(cinemaEl) * radius
      );
      cinemaCam.lookAt(panX, panY, panZ);
    }
    if (followBridge) {
      const cycleAtValue = cycleAt ?? (shift + fraction);
      const cycleProgress = cycleAtValue / CYCLE_SHIFTS;
      if (resetCamera || cycleAtValue < lastFollowCycleAt - 1) followInitialized = false;
      lastFollowCycleAt = cycleAtValue;

      radialOut.copy(bridgeWorld);
      if (radialOut.lengthSq() < 1e-4) radialOut.set(0, 0, 1);
      else radialOut.normalize();

      if (!followInitialized) {
        if (Math.abs(radialOut.y) > 0.9) followSide.set(1, 0, 0);
        else followSide.crossVectors(followUp, radialOut).normalize();
        followSide.addScaledVector(radialOut, -followSide.dot(radialOut)).normalize();
        followLift.crossVectors(radialOut, followSide).normalize();
        followCamUp.copy(followUp);
      } else {
        // Continuous parallel transport avoids pole flips when crossing +Y and -Y faces
        followSide.addScaledVector(radialOut, -followSide.dot(radialOut)).normalize();
        followLift.crossVectors(radialOut, followSide).normalize();
      }

      let dist = 230;
      let side = 42 * Math.cos(cycleProgress * Math.PI * 2);
      let lift = 52 + 16 * Math.sin(cycleProgress * Math.PI * 3);
      if (cycleProgress < 0.14) {
        const t = T.MathUtils.smoothstep(cycleProgress, 0, 0.14);
        dist = T.MathUtils.lerp(560, 230, t);
        side = T.MathUtils.lerp(180, side, t);
        lift = T.MathUtils.lerp(140, lift, t);
      } else if (cycleProgress > 0.86) {
        const t = T.MathUtils.smoothstep(cycleProgress, 0.86, 1.0);
        dist = T.MathUtils.lerp(230, 265, t);
        side = T.MathUtils.lerp(side, 78, t);
        lift = T.MathUtils.lerp(lift, 54, t);
      }
      followDesiredPos.copy(bridgeWorld)
        .addScaledVector(radialOut, dist)
        .addScaledVector(followSide, side)
        .addScaledVector(followLift, lift);
      followDesiredLook.copy(bridgeWorld).multiplyScalar(0.76);
      if (!followInitialized) {
        followPos.copy(followDesiredPos);
        followLook.copy(followDesiredLook);
        followInitialized = true;
      } else {
        followPos.lerp(followDesiredPos, 0.055);
        followLook.lerp(followDesiredLook, 0.075);
      }
      followViewDir.subVectors(followLook, followPos).normalize();
      if (Math.abs(followViewDir.y) < 0.82) followCamUp.lerp(followUp, 0.04);
      followCamUp.addScaledVector(followViewDir, -followCamUp.dot(followViewDir)).normalize();
      followCam.up.copy(followCamUp);
      followCam.position.copy(followPos);
      followCam.lookAt(followLook);
    }
    dust.rotation.y = time * 0.000012;
    const renderCam = cinematic ? cinemaCam : (followBridge ? followCam : camera);
    renderFrame(renderer, scene, renderCam, time, cinematic ? {
      bloom: open ? 0.54 : 0.44,
      streak: open ? 0.28 : 0.20,
      chromatic: 0.0014,
      vignette: 0.34,
      grain: 0.018,
      phosphorMix: 0
    } : {
      bloom: open ? 0.56 : 0.42,
      streak: open ? 0.24 : 0.14,
      vignette: 0.28
    });
  }

  return {
    render,
    resize(aspect) {
      viewportAspect = aspect;
      const halfHeight = SHELL_INTERIOR_FEET * .88 / Math.min(aspect, 1);
      camera.left = -halfHeight * aspect;
      camera.right = -camera.left;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      cinemaCam.aspect = aspect;
      cinemaCam.updateProjectionMatrix();
      followCam.aspect = aspect;
      followCam.updateProjectionMatrix();
    },
    survey(shift) {
      return {scheduled: (schedule[shift + 1] ?? []).length, moved: chambersMoved[shift], roomCount, movingCount};
    },
    setExitMode(mode) {
      exits.setExitMode?.(mode);
    }
  };
}
