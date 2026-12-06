import {
  CAPACITY, FILM_ROOM, INTERIOR_SIZE_FEET, LATTICE_SIZE_FEET, ROOM_SIZE_FEET, SHELL_INTERIOR_FEET, SIDE,
  decodeRoomPath, findSafePath, formatFactorization, isFilmRoom, neighbor, roomCenterFeet, roomCodes,
  roomHazard, roomSurvey, sampleRoom, visibleRooms, wireframePositions, worldAxis
} from './lattice.mjs';
import { createChamber } from './chamber.mjs';
import { createBridgeView } from './bridge-view.mjs';
import { BRIDGE_DOCK_SHIFT, BRIDGE_INNER_DOCK, BRIDGE_SLOTS, CYCLE_SHIFTS } from './bridge-cycle.mjs';
import { createOuterShell } from './outer-shell.mjs';
import {
  attachInstanceGlow, createAtmosphericDust, createChamberEnvironmentMap, createCinematicPipeline,
  createEnvironmentMap, createInstancedGlowMaterial, createPodMaps
} from './cinema.mjs';

const EYE_HEIGHT_FEET = 5.25;
const WALL_CLEARANCE_FEET = 1;
const WALK_SPEED_FEET_PER_SECOND = 3;
const ROOM_HALF = ROOM_SIZE_FEET / 2;
const INTERIOR_HALF = INTERIOR_SIZE_FEET / 2;
const FLOOR_EYE_Y = EYE_HEIGHT_FEET - INTERIOR_HALF;
const OPEN_MS = 2300;
const ENTER_MS = 3000;
const ABORT_MS = 1350;
const DOOR_CLOSE_MS = 850;
const DOOR_OPEN_ANGLE = 1.72;
const TRAP_NAMES = {
  'razor-wire': 'Razor-wire grid',
  'flamethrower': 'Flamethrower jets',
  'acid-spray': 'Acid spray nozzles',
  'spike-array': 'Retractable spike array'
};
const SURVEY_MS = 5200;
const DECODE_MS = 8800;
const APPROACH_MS = 3900;
const INSPECT_MS = 7500;
const SOLVE_MS = 13500;
const SOLVE_TRAVEL_MS = 11200;
const FADE_MS = 320;
const MOTION_CHAPTERS = [
  {title:'Full movement cycle · 0 → 180 (24h)', duration:16000, from:0, to:CYCLE_SHIFTS, travel:14800, full:true, showCount:true, orbit:true, wireframe:true, slideStart:0.08},
  {title:'Bridge docking · Y = 27 gap', duration:5800, from:BRIDGE_DOCK_SHIFT - 6, to:BRIDGE_DOCK_SHIFT, travel:3800, full:false, slideStart:0.08},
  {title:'Exit alignment', duration:16000, from:0, to:CYCLE_SHIFTS, travel:11000, full:true, wireframe:true, focusExit:true, slideStart:0.08}
];
const INSPECTION_END = SURVEY_MS + DECODE_MS + APPROACH_MS + INSPECT_MS;
const SOLVE_END = INSPECTION_END + SOLVE_MS;
const TOUR_END = SOLVE_END + MOTION_CHAPTERS.reduce((duration, chapter) => duration + chapter.duration, 0);

const root = document.querySelector('#cube-room-explorer');
const find = name => root.querySelector('[data-' + name + ']');
const stage = find('stage');
const modes = [...root.querySelectorAll('[data-mode]')];
const axisControls = [...root.querySelectorAll('[name="axis"]')];
const currentAxis = () => Number(axisControls.find(input => input.checked).value);
const depthControl = find('depth');
const fullButton = find('full');
const wireButton = find('wireframe');
const hazardButton = find('hazard-scan');
const playButton = find('presentation');
const bridgeButton = find('bridge-toggle');
const motionButton = find('motion-toggle');
const enterButton = find('inspect-enter');
const hazardStatus = find('hazard-status');
const thresholdWarning = find('threshold-warning');
const doorwayOverlay = find('doorway-overlay');
const doorwayTitle = find('doorway-title');
const doorwayCodes = find('doorway-codes');
const doorwayEnter = find('doorway-enter');
const doorwayAbort = find('doorway-abort');
const trapOverlay = find('trap-overlay');
const trapTitle = find('trap-title');
const trapDetail = find('trap-detail');
const trapReturn = find('trap-return');
const doors = [...root.querySelectorAll('[data-door]')];
const codeFields = [...root.querySelectorAll('[data-code]')];
const sumFields = [...root.querySelectorAll('[data-sum]')];
const factorFields = [...root.querySelectorAll('[data-factors]')];
const coordinateFields = [...root.querySelectorAll('[data-coordinate]')];
const format = new Intl.NumberFormat('en-US');
const dimensions = [INTERIOR_SIZE_FEET, INTERIOR_SIZE_FEET, INTERIOR_SIZE_FEET].join(' × ') + ' ft';
find('room-size').textContent = dimensions;
document.querySelector('[data-lattice-size]').textContent = LATTICE_SIZE_FEET;

try {
  const three = await import('../vendor/three.module.min.js');
  start(three);
  setupFullscreen();
} catch (error) {
  find('error').textContent = 'The 3D explorer needs WebGL 2. The room-code example is still available.';
  find('error').hidden = false;
  for (const control of [...modes, ...axisControls, depthControl, fullButton, enterButton]) control.disabled = true;
  console.error('Cube explorer initialization failed', error);
}

function start(T) {
  const renderer = new T.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const pipeline = createCinematicPipeline(T, renderer);
  const envMap = createEnvironmentMap(T, renderer);
  const chamberEnvMap = createChamberEnvironmentMap(T, renderer);
  const podMaps = createPodMaps(T);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const renderScene = (targetScene, targetCamera, time, fxOptions = {}) => {
    pipeline.render(targetScene, targetCamera, time, {
      ...fxOptions,
      grain: reducedMotion.matches ? 0 : (fxOptions.grain ?? 0.015)
    });
  };
  const cinema = {envMap, podMaps, renderScene};

  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Interactive 26 by 26 by 26 room lattice');
  stage.prepend(canvas);
  const overview = new T.Scene();
  overview.background = new T.Color('#04080d');
  overview.fog = new T.FogExp2('#04080d', 0.00038);
  overview.environment = envMap;

  const chamber = createChamber(T, chamberEnvMap);
  const { scene: interior, hatches } = chamber;
  const orbit = new T.OrthographicCamera(-280, 280, 280, -280, 1, 4200);
  const eye = new T.PerspectiveCamera(70, 1, .08, 42);
  eye.rotation.order = 'YXZ';
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  const matrix = new T.Matrix4();
  const origin = new T.Vector3();
  const worldUp = new T.Vector3(0, 1, 0);

  const cellGeometry = new T.BoxGeometry(ROOM_SIZE_FEET, ROOM_SIZE_FEET, ROOM_SIZE_FEET);
  const cellGlow = attachInstanceGlow(T, cellGeometry, CAPACITY, 0.22);
  const cellMaterial = createInstancedGlowMaterial(T, {
    map: podMaps.map,
    emissiveMap: podMaps.emissiveMap,
    roughnessMap: podMaps.roughnessMap,
    bumpMap: podMaps.bumpMap,
    bumpScale: 0.14,
    metalness: 0.62,
    roughness: 0.44
  });
  const cells = new T.InstancedMesh(cellGeometry, cellMaterial, CAPACITY);
  cells.instanceMatrix.setUsage(T.DynamicDrawUsage);

  const wire = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({
    color:'#7ef5e2', transparent:true, opacity:.16, depthWrite:false
  }));
  wire.visible = false;
  const boundsGeometry = new T.BoxGeometry(LATTICE_SIZE_FEET, LATTICE_SIZE_FEET, LATTICE_SIZE_FEET);
  const bounds = new T.LineSegments(new T.EdgesGeometry(boundsGeometry), new T.LineDashedMaterial({
    color:'#6bb8b8', transparent:true, opacity:.55, depthWrite:false, dashSize:5, gapSize:4
  }));
  boundsGeometry.dispose();
  bounds.computeLineDistances();

  // Holographic tactical selection cage around the inspected room
  const outline = createSelectionReticle(T, cellGeometry);
  const exampleCodes = roomCodes(FILM_ROOM);
  const exampleSlots = decodeRoomPath(exampleCodes);
  const slotMarkers = new T.Group();
  const slotEdges = new T.EdgesGeometry(cellGeometry);
  const slotFill = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(1.8, 1.35, 0.6),
    transparent: true,
    opacity: .16,
    depthTest: false,
    depthWrite: false
  });
  const markers = exampleSlots.slice(0, -1).map(slot => {
    const edges = new T.LineSegments(slotEdges, new T.LineBasicMaterial({
      color: new T.Color().setRGB(2.4, 1.75, 0.72),
      transparent: true,
      depthTest: false,
      depthWrite: false
    }));
    const fill = new T.Mesh(cellGeometry, slotFill);
    edges.renderOrder = 5;
    fill.renderOrder = 4;
    edges.position.set(...roomCenterFeet(slot));
    fill.position.copy(edges.position);
    slotMarkers.add(edges, fill);
    return {edges, fill};
  });
  slotMarkers.visible = false;

  const innerSolvePath = findSafePath(FILM_ROOM, BRIDGE_INNER_DOCK) ?? [FILM_ROOM];
  const solvePath = [...innerSolvePath, BRIDGE_SLOTS[0]];
  const solveSteps = solvePath.map((coord, index) => {
    if (index === solvePath.length - 1) {
      return {
        coord: [...BRIDGE_SLOTS[0]],
        isBridge: true,
        codes: null,
        factors: null,
        adjTraps: []
      };
    }
    const hazard = roomHazard(coord);
    const adjTraps = [0, 1, 2, 3, 4, 5].map(d => neighbor(coord, d)).filter(n => n && roomHazard(n).trapped);
    return {
      coord,
      isBridge: false,
      codes: roomCodes(coord),
      factors: hazard.axes.map(axis => formatFactorization(axis)).join(' · '),
      adjTraps
    };
  });
  const solveCentroid = new T.Vector3();
  const solvePoints = solvePath.map(coord => {
    const pt = new T.Vector3(...roomCenterFeet(coord));
    solveCentroid.add(pt);
    return pt;
  });
  solveCentroid.divideScalar(solvePoints.length);

  const solveMarkers = new T.Group();
  const solveLineGeo = new T.BufferGeometry().setFromPoints(solvePoints);
  const solveLine = new T.Line(solveLineGeo, new T.LineBasicMaterial({
    color: new T.Color().setRGB(0.65, 2.8, 2.3),
    transparent: true,
    opacity: .95,
    depthTest: false,
    depthWrite: false
  }));
  solveLine.renderOrder = 6;
  const solveActiveCage = new T.LineSegments(slotEdges, new T.LineBasicMaterial({
    color: new T.Color().setRGB(0.85, 3.0, 2.6),
    transparent: true,
    depthTest: false,
    depthWrite: false
  }));
  solveActiveCage.scale.setScalar(1.04);
  solveActiveCage.renderOrder = 6;
  const solveActiveFill = new T.Mesh(cellGeometry, new T.MeshBasicMaterial({
    color: '#7bf5e3',
    transparent: true,
    opacity: .24,
    depthTest: false,
    depthWrite: false
  }));
  solveActiveFill.renderOrder = 5;
  const solveBridgeCage = new T.LineSegments(slotEdges, new T.LineBasicMaterial({
    color: new T.Color().setRGB(2.8, 1.85, 0.72),
    transparent: true,
    depthTest: false,
    depthWrite: false
  }));
  solveBridgeCage.scale.setScalar(1.06);
  solveBridgeCage.renderOrder = 6;
  solveBridgeCage.position.set(...roomCenterFeet(BRIDGE_SLOTS[0]));
  const solveBridgeFill = new T.Mesh(cellGeometry, new T.MeshBasicMaterial({
    color: '#e8a848',
    transparent: true,
    opacity: .28,
    depthTest: false,
    depthWrite: false
  }));
  solveBridgeFill.renderOrder = 5;
  solveBridgeFill.position.copy(solveBridgeCage.position);
  solveMarkers.add(solveLine, solveActiveCage, solveActiveFill, solveBridgeCage, solveBridgeFill);

  const solveTrapEdgeMat = new T.LineBasicMaterial({
    color: new T.Color().setRGB(2.6, 0.58, 0.48),
    transparent: true,
    opacity: .92,
    depthTest: false,
    depthWrite: false
  });
  const solveTrapFillMat = new T.MeshBasicMaterial({
    color: '#e85245',
    transparent: true,
    opacity: .18,
    depthTest: false,
    depthWrite: false
  });
  const solveTrapBoxes = Array.from({length: 6}, () => {
    const edges = new T.LineSegments(slotEdges, solveTrapEdgeMat);
    const fill = new T.Mesh(cellGeometry, solveTrapFillMat);
    edges.renderOrder = 6;
    fill.renderOrder = 5;
    edges.visible = false;
    fill.visible = false;
    solveMarkers.add(edges, fill);
    return {edges, fill};
  });
  solveMarkers.visible = false;

  const ambient = new T.HemisphereLight('#c4f0f8', '#1b2a33', 1.1);
  const sun = new T.DirectionalLight('#dcfaff', 2.45);
  sun.position.set(420, 640, 340);
  const rim = new T.DirectionalLight('#f2b468', 1.25);
  rim.position.set(-480, -160, -440);
  const overviewDust = createAtmosphericDust(T, {
    count: 240, span: 540, size: 1.45, color: '#9cf5ec', opacity: 0.20, seed: 403
  });
  overview.add(cells, wire, bounds, outline, slotMarkers, solveMarkers, createOuterShell(T), overviewDust, ambient, sun, rim);

  find('shell-span').textContent = SHELL_INTERIOR_FEET + ' ft shell';
  const positions = [];
  let room = [...FILM_ROOM];
  let lastSafeRoom = [...FILM_ROOM];
  let selectedCellIndex = -1;
  let inRoom = false;
  let wireframe = false;
  let hazardScan = false;
  let presentation;
  let inBridge = '';
  let crossing = null;
  let doorClosing = null;
  let deathCam = null;
  let trapArmed = false;
  const safeAnchor = new T.Vector3();
  const bridge = createBridgeView(T, root, draw, cinema);
  const viewer = root.querySelector('.viewer');
  const readout = find('presentation-readout');
  const readoutPhase = find('presentation-phase');
  const readoutProgress = find('presentation-progress');
  const readoutChapter = find('presentation-chapter');
  const readoutRoom = find('presentation-room');
  const readoutMechanics = find('presentation-mechanics');
  const readoutDecoder = find('presentation-decoder');
  const readoutSolve = find('presentation-solve');
  const readoutSection = find('presentation-section');
  find('decoder-code').textContent = exampleCodes.join(' / ');
  const decoderSlots = find('decoder-slots');
  const decoderDelta = find('decoder-delta');
  const slotLabels = ['Start', 'Slot 2', 'Slot 3', 'Return'];
  for (const [step, slot] of exampleSlots.entries()) {
    const row = document.createElement('div');
    const label = document.createElement('dt');
    const value = document.createElement('dd');
    label.textContent = slotLabels[step];
    value.textContent = '(' + slot.join(', ') + ')';
    row.append(label, value);
    decoderSlots.append(row);
  }
  let azimuth = .57;
  let elevation = .43;
  let zoom = 1;
  let drag;
  let lockRequest;
  let lockBlocked = false;
  let resumeLockOnFocus = false;
  let windowBlurred = false;
  let frame = 0;
  let previousTime;
  let lastCut = Number(depthControl.value);
  const cellPalette = ['#3b6a73', '#427780', '#4a7f87', '#53868d', '#588a92'].map(value => new T.Color(value));
  const safeScanColor = new T.Color('#274852');
  const trappedScanColor = new T.Color('#d94b43');
  const cellGlows = pos => {
    if (hazardScan) return roomHazard(pos).trapped ? 1.15 : 0.12;
    const [x, y, z] = pos;
    return 0.16 + ((x * 13 + y * 7 + z * 19) % 5) * 0.032;
  };
  const cellTint = pos => {
    if (hazardScan) return roomHazard(pos).trapped ? trappedScanColor : safeScanColor;
    const [x, y, z] = pos;
    return cellPalette[(x * 29 + y * 17 + z * 43) % cellPalette.length];
  };
  const scaleFeet = ROOM_SIZE_FEET * 5;
  const scale = find('scale-marker');
  find('scale-label').textContent = scaleFeet + ' ft';
  const cutMarker = find('cut-marker');
  const orientationAxes = [...root.querySelectorAll('[data-orientation-axis]')];
  const cameraAxis = new T.Vector3();
  const keys = new Set();
  const finePointer = matchMedia('(any-pointer: fine)');
  const supportsLock = typeof canvas.requestPointerLock === 'function';
  const pointerLocked = () => document.pointerLockElement === canvas;
  const movement = new T.Vector3();
  const forward = new T.Vector3();

  function readoutInsets() {
    return [0, 0];
  }

  function updateOrbit() {
    const height = Math.max(1, stage.clientHeight);
    const width = Math.max(1, stage.clientWidth);
    const aspect = width / height;
    const [insetX, insetY] = presentation?.phase === 'decoder' || presentation?.phase === 'solve' ? readoutInsets(width) : [0, 0];
    // Fit the shorter unobstructed dimension with equal pixel scale on both axes.
    const span = Math.max(1, Math.min(width - insetX, height - insetY));
    const halfHeight = SHELL_INTERIOR_FEET * .88 * zoom * height / span;
    const horizontalOffset = insetX * halfHeight / height;
    const verticalOffset = insetY * halfHeight / height;
    orbit.left = -halfHeight * aspect + horizontalOffset;
    orbit.right = halfHeight * aspect + horizontalOffset;
    orbit.top = halfHeight - verticalOffset;
    scale.style.setProperty('--scale-width', scaleFeet * height / (2 * halfHeight) + 'px');
    orbit.bottom = -halfHeight - verticalOffset;
    orbit.updateProjectionMatrix();
    const distance = ROOM_SIZE_FEET * 70;
    const horizontal = distance * Math.cos(elevation);
    orbit.position.set(horizontal * Math.sin(azimuth), distance * Math.sin(elevation), horizontal * Math.cos(azimuth)).add(origin);
    orbit.lookAt(origin);
    orbit.updateMatrixWorld();
    for (const [axis, indicator] of orientationAxes.entries()) {
      cameraAxis.set(0, 0, 0).setComponent(worldAxis(axis), 1).transformDirection(orbit.matrixWorldInverse);
      const x = 24 * cameraAxis.x;
      const y = -24 * cameraAxis.y;
      indicator.style.setProperty('--axis-x', x + 'px');
      indicator.style.setProperty('--axis-y', y + 'px');
      indicator.style.setProperty('--axis-length', Math.hypot(x, y) + 'px');
      indicator.style.setProperty('--axis-angle', Math.atan2(y, x) + 'rad');
    }
  }

  function selectedRoom() {
    if (selectedCellIndex >= 0 && selectedCellIndex < positions.length) {
      cellGlow.setX(selectedCellIndex, cellGlows(positions[selectedCellIndex]));
    }
    outline.visible = room[currentAxis()] <= Number(depthControl.value);
    outline.position.set(...roomCenterFeet(room));
    if (outline.visible) {
      selectedCellIndex = positions.findIndex(pos => pos[0] === room[0] && pos[1] === room[1] && pos[2] === room[2]);
      if (selectedCellIndex >= 0) cellGlow.setX(selectedCellIndex, 1.75);
    } else {
      selectedCellIndex = -1;
    }
    cellGlow.needsUpdate = true;
    const hazard = roomHazard(room);
    chamber.setColor(room);
    if (!crossing && !deathCam) chamber.setTrap(hazard.trapType);
    find('source').textContent = isFilmRoom(room) ? 'Design reference example' : 'Generated hatch code';
    find('fullscreen-room').textContent = 'Room (' + room.join(', ') + ')';
    for (const [axis, entry] of hazard.axes.entries()) {
      codeFields[axis].textContent = entry.code;
      sumFields[axis].textContent = [...entry.code].join(' + ');
      factorFields[axis].textContent = entry.primePower
        ? formatFactorization(entry) + ' (prime power)'
        : formatFactorization(entry);
      factorFields[axis].dataset.primePower = String(entry.primePower);
      coordinateFields[axis].textContent = room[axis];
    }
    hazardStatus.dataset.trapped = String(hazard.trapped);
    hazardStatus.textContent = hazard.trapped
      ? 'Trapped · ' + TRAP_NAMES[hazard.trapType]
      : 'Safe · no prime power';
    if (!inRoom) {
      enterButton.textContent = hazard.trapped ? 'Enter threshold (trapped)' : 'Enter selected room';
      enterButton.dataset.trapped = String(hazard.trapped);
    } else {
      enterButton.textContent = 'Return to overview';
      enterButton.dataset.trapped = 'false';
    }
    for (const [index, button] of doors.entries()) {
      const open = neighbor(room, index) !== null;
      button.disabled = Boolean(crossing || deathCam);
      button.dataset.edge = String(!open);
      button.title = open ? '' : 'Outer edge — opens to 15.5 ft shell void';
      chamber.setHatch(index, open);
      button.setAttribute('aria-label', button.textContent + (open ? ' hatch' : ' outer edge void'));
    }
    draw();
  }

  function refreshWireframe(asLines = wireframe) {
    cells.visible = !asLines;
    wire.visible = asLines;
    if (!asLines) return;
    wire.material.opacity = presentation?.phase === 'decoder' || presentation?.phase === 'solve' ? .035 : .12;
    wire.geometry.dispose();
    wire.geometry = new T.BufferGeometry();
    const lines = wireframePositions(currentAxis(), Number(depthControl.value));
    wire.geometry.setAttribute('position', new T.Float32BufferAttribute(lines, 3));
  }

  function fillLattice() {
    const depth = Number(depthControl.value);
    bounds.visible = depth < SIDE;
    cutMarker.hidden = !bounds.visible;
    cutMarker.textContent = 'Cut ' + 'XYZ'[currentAxis()] + ' ≤ ' + depth;
    depthControl.style.setProperty('--cut-ratio', (depth - 1) / (SIDE - 1) * 100 + '%');
    positions.length = 0;
    selectedCellIndex = -1;
    for (const coordinate of visibleRooms(currentAxis(), depth)) {
      const index = positions.length;
      positions.push(coordinate);
      cells.setMatrixAt(index, matrix.makeTranslation(...roomCenterFeet(coordinate)));
      cells.setColorAt(index, cellTint(coordinate));
      cellGlow.setX(index, cellGlows(coordinate));
    }
    cells.count = positions.length;
    cells.instanceMatrix.needsUpdate = true;
    cells.instanceColor.needsUpdate = true;
    cellGlow.needsUpdate = true;
    cells.computeBoundingSphere();
    refreshWireframe();
    find('amount').textContent = depth + ' / ' + SIDE;
    fullButton.textContent = depth === SIDE ? 'Restore cutaway' : 'Show full cube';
    updateModeStatus();
    selectedRoom();
  }

  function updateThresholdBanner(hazard) {
    if (!inRoom || !trapArmed || crossing || deathCam || !hazard.trapped) {
      thresholdWarning.hidden = true;
      return;
    }
    thresholdWarning.textContent = 'Threshold safe · ' + TRAP_NAMES[hazard.trapType] + ' armed ahead — walking in triggers trap';
    thresholdWarning.hidden = false;
  }

  function placeEye(entryDir = null) {
    const hazard = roomHazard(room);
    if (entryDir) {
      if (Math.abs(entryDir.y) >= 0.5) {
        eye.position.set(0, FLOOR_EYE_Y, 2.1);
      } else {
        eye.position.copy(entryDir).multiplyScalar(-(INTERIOR_HALF - 3.4));
        eye.position.y = FLOOR_EYE_Y;
      }
    } else if (hazard.trapped) {
      eye.position.set(0, FLOOR_EYE_Y, INTERIOR_HALF - 1.75);
    } else {
      eye.position.set(0, FLOOR_EYE_Y, 2.1);
      lastSafeRoom = [...room];
    }
    safeAnchor.copy(eye.position);
    trapArmed = hazard.trapped;
    updateThresholdBanner(hazard);
  }

  function cancelRoomStates() {
    crossing = null;
    doorClosing = null;
    deathCam = null;
    trapArmed = false;
    thresholdWarning.hidden = true;
    doorwayOverlay.hidden = true;
    trapOverlay.hidden = true;
    chamber.clearAdjacent();
    chamber.resetAllDoors();
    chamber.hideFallen();
  }

  function commitCrossing() {
    const c = crossing;
    crossing = null;
    if (!roomHazard(room).trapped) lastSafeRoom = [...room];
    room = c.nextRoom;
    eye.position.sub(c.offset);
    eye.rotation.setFromQuaternion(eye.quaternion, 'YXZ');
    eye.rotation.z = 0;
    chamber.clearAdjacent();
    chamber.resetAllDoors();
    const hazard = roomHazard(room);
    safeAnchor.copy(eye.position);
    trapArmed = hazard.trapped;
    doorClosing = { hatchIndex: c.entryHatch, startTime: performance.now(), duration: DOOR_CLOSE_MS };
    selectedRoom();
    updateThresholdBanner(hazard);
    updateGuide();
  }

  function triggerRoomTrap(now) {
    const hazard = roomHazard(room);
    trapArmed = false;
    keys.clear();
    thresholdWarning.hidden = true;
    if (pointerLocked()) document.exitPointerLock();
    chamber.showFallen(eye.position.x, eye.position.z, eye.rotation.y);
    chamber.triggerTrap(now);
    const triggerAxis = hazard.axes.find(a => a.primePower);
    trapTitle.textContent = TRAP_NAMES[hazard.trapType] + ' triggered';
    trapDetail.textContent = 'Room (' + room.join(', ') + ') · Code ' + triggerAxis.code
      + ' (' + formatFactorization(triggerAxis) + ')';
    trapReturn.textContent = lastSafeRoom && !roomHazard(lastSafeRoom).trapped
      ? 'Return to safe room (' + lastSafeRoom.join(', ') + ')'
      : 'Reset to threshold';
    trapOverlay.hidden = false;
    deathCam = {
      startTime: now,
      center: new T.Vector3(eye.position.x, -INTERIOR_HALF + 0.58, eye.position.z),
      baseAngle: eye.rotation.y + Math.PI * 0.28
    };
    selectedRoom();
    updateGuide();
  }

  function returnFromTrap() {
    if (!deathCam) return;
    cancelRoomStates();
    if (lastSafeRoom) room = [...lastSafeRoom];
    placeEye();
    eye.rotation.set(0.08, 0, 0);
    selectedRoom();
    updateGuide();
    draw();
  }

  function proceedCrossing() {
    if (!crossing || crossing.stage !== 'inspect' || crossing.isVoid) return;
    doorwayOverlay.hidden = true;
    crossing.stage = 'enter';
    crossing.startPos = eye.position.clone();
    crossing.startQuat = eye.quaternion.clone();
    crossing.startTime = performance.now();
    crossing.duration = ENTER_MS;
    updateGuide();
    draw();
  }

  function abortCrossing() {
    if (!crossing || (crossing.stage !== 'inspect' && crossing.stage !== 'open')) return;
    doorwayOverlay.hidden = true;
    crossing.stage = 'abort';
    crossing.startPos = eye.position.clone();
    crossing.startQuat = eye.quaternion.clone();
    crossing.startTime = performance.now();
    crossing.duration = ABORT_MS;
    updateGuide();
    draw();
  }

  function crossHatch(index) {
    if (crossing || deathCam) return;
    const next = neighbor(room, index);
    const isVoid = !next;
    const entryHatch = index ^ 1;
    const targetCoord = next ?? room.map((v, i) => (i === Math.floor(index / 2) ? v + (index % 2 ? 1 : -1) : v));
    const offset = new T.Vector3(...roomCenterFeet(targetCoord)).sub(new T.Vector3(...roomCenterFeet(room)));
    const dir = offset.clone().normalize();
    const nextCodes = next ? roomCodes(next) : ['---', '---', '---'];
    const nextHazard = next ? roomHazard(next) : null;
    const nextOpenStates = next ? [0, 1, 2, 3, 4, 5].map(i => neighbor(next, i) !== null) : null;

    if (reducedMotion.matches || presentation) {
      if (isVoid) return;
      if (!roomHazard(room).trapped) lastSafeRoom = [...room];
      room = next;
      placeEye(dir);
      if (Math.abs(dir.y) < 0.5) {
        const lookProbe = eye.clone();
        lookProbe.position.copy(eye.position);
        lookProbe.lookAt(eye.position.clone().add(dir));
        eye.rotation.setFromQuaternion(lookProbe.quaternion, 'YXZ');
        eye.rotation.z = 0;
      } else {
        eye.rotation.set(0.08, 0, 0);
      }
      selectedRoom();
      updateGuide();
      return;
    }

    keys.clear();
    if (pointerLocked()) document.exitPointerLock();
    chamber.resetAllDoors();
    chamber.setThresholdPlaque(index, nextCodes, !isVoid);
    if (isVoid) chamber.stageShellVoid(index);
    else chamber.stageAdjacent(next, offset, nextOpenStates, nextHazard.trapType);

    const horizontal = Math.abs(dir.y) < 0.5;
    const lookProbe = eye.clone();
    const inspectProbe = eye.clone();
    if (horizontal) {
      lookProbe.position.set(0, 0, 0);
      lookProbe.lookAt(dir);
      const sill = dir.clone().multiplyScalar(INTERIOR_HALF - 1.35).setY(0.05);
      const plaqueTarget = dir.clone().multiplyScalar(ROOM_HALF - 0.35).setY(-1.25);
      inspectProbe.position.copy(sill);
      inspectProbe.lookAt(plaqueTarget);
    } else {
      lookProbe.position.set(0, FLOOR_EYE_Y, 1.8);
      lookProbe.lookAt(0, dir.y * INTERIOR_HALF, 0);
      inspectProbe.position.set(0, dir.y > 0 ? -0.42 : FLOOR_EYE_Y - 0.35, 0.55);
      inspectProbe.lookAt(0, dir.y * (ROOM_HALF - 0.14), -0.45);
    }

    crossing = {
      stage: 'open',
      isVoid,
      nextRoom: next,
      nextCodes,
      hatchIndex: index,
      entryHatch,
      dir,
      offset,
      originPos: eye.position.clone(),
      startPos: eye.position.clone(),
      startQuat: eye.quaternion.clone(),
      faceQuat: lookProbe.quaternion.clone(),
      inspectQuat: inspectProbe.quaternion.clone(),
      inspectEuler: new T.Euler().setFromQuaternion(inspectProbe.quaternion, 'YXZ'),
      peekYaw: 0,
      peekPitch: 0,
      wheelAngle: 0,
      openAngle: 0,
      startTime: performance.now(),
      duration: OPEN_MS
    };
    selectedRoom();
    updateGuide();
    draw();
  }

  function stepCrossing(time) {
    const c = crossing;
    if (c.stage === 'inspect') return;
    const t = Math.min(1, (time - c.startTime) / c.duration);
    const horizontal = Math.abs(c.dir.y) < 0.5;

    if (c.stage === 'open') {
      if (horizontal) {
        const prePos = c.dir.clone().multiplyScalar(INTERIOR_HALF - 3.85).setY(-1.15);
        const sillPos = c.dir.clone().multiplyScalar(INTERIOR_HALF - 1.35).setY(0.05);
        if (t < 0.34) {
          const s = T.MathUtils.smoothstep(t, 0, 0.34);
          eye.position.lerpVectors(c.startPos, prePos, s);
          eye.quaternion.slerpQuaternions(c.startQuat, c.faceQuat, s);
          c.wheelAngle = s * Math.PI * 2.5;
          c.openAngle = 0;
        } else if (t < 0.68) {
          const s = T.MathUtils.smoothstep(t, 0.34, 0.68);
          eye.position.copy(prePos);
          eye.quaternion.copy(c.faceQuat);
          c.wheelAngle = Math.PI * 2.5;
          c.openAngle = s * DOOR_OPEN_ANGLE;
        } else {
          const s = T.MathUtils.smoothstep(t, 0.68, 1.0);
          c.wheelAngle = Math.PI * 2.5;
          c.openAngle = DOOR_OPEN_ANGLE;
          eye.position.lerpVectors(prePos, sillPos, s);
          eye.quaternion.slerpQuaternions(c.faceQuat, c.inspectQuat, s);
        }
      } else {
        const goingUp = c.dir.y > 0;
        const prePos = new T.Vector3(0, FLOOR_EYE_Y, 1.8);
        const centerPos = new T.Vector3(0, goingUp ? -0.42 : FLOOR_EYE_Y - 0.35, 0.55);
        if (t < 0.34) {
          const s = T.MathUtils.smoothstep(t, 0, 0.34);
          eye.position.lerpVectors(c.startPos, prePos, s);
          eye.quaternion.slerpQuaternions(c.startQuat, c.faceQuat, s);
          c.wheelAngle = s * Math.PI * 2.5;
          c.openAngle = 0;
        } else if (t < 0.68) {
          const s = T.MathUtils.smoothstep(t, 0.34, 0.68);
          eye.position.copy(prePos);
          eye.quaternion.copy(c.faceQuat);
          c.wheelAngle = Math.PI * 2.5;
          c.openAngle = s * DOOR_OPEN_ANGLE;
        } else {
          const s = T.MathUtils.smoothstep(t, 0.68, 1.0);
          c.wheelAngle = Math.PI * 2.5;
          c.openAngle = DOOR_OPEN_ANGLE;
          eye.position.lerpVectors(prePos, centerPos, s);
          eye.quaternion.slerpQuaternions(c.faceQuat, c.inspectQuat, s);
        }
      }
      chamber.setDoorPose(c.hatchIndex, { wheelAngle: c.wheelAngle, openAngle: c.openAngle, visible: true });
      if (t >= 1) {
        c.stage = 'inspect';
        doorwayTitle.textContent = c.isVoid
          ? 'Outer edge ' + doors[c.hatchIndex].textContent + ' · 15.5 ft shell void'
          : 'Hatch ' + doors[c.hatchIndex].textContent + ' · 1.5 ft crawlspace';
        doorwayCodes.textContent = c.isVoid ? 'NO ADJACENT ROOM' : c.nextCodes.join('  ·  ');
        doorwayEnter.hidden = c.isVoid;
        doorwayOverlay.hidden = false;
        updateGuide();
      }
      return;
    }

    if (c.stage === 'enter') {
      // Phase 1 (0..0.42): Spin Door B's crawlspace wheel and swing Door B inward into Room B
      if (t < 0.42) {
        const s = T.MathUtils.smoothstep(t, 0, 0.42);
        const doorBWheel = Math.min(1, s / 0.48) * Math.PI * 2.5;
        const doorBOpen = T.MathUtils.smoothstep(s, 0.38, 1.0) * DOOR_OPEN_ANGLE;
        chamber.setAdjacentDoorPose(c.entryHatch, { wheelAngle: doorBWheel, openAngle: doorBOpen });
        eye.quaternion.slerpQuaternions(c.startQuat, c.faceQuat, s);
        return;
      }
      chamber.setAdjacentDoorPose(c.entryHatch, { wheelAngle: Math.PI * 2.5, openAngle: DOOR_OPEN_ANGLE });

      const moveT = (t - 0.42) / 0.58;
      if (horizontal) {
        const throughPos = c.dir.clone().multiplyScalar(ROOM_SIZE_FEET - INTERIOR_HALF + 2.6).setY(-0.22);
        const landPos = c.dir.clone().multiplyScalar(ROOM_SIZE_FEET - INTERIOR_HALF + 3.4).setY(FLOOR_EYE_Y);
        if (moveT < 0.72) {
          const s = T.MathUtils.smoothstep(moveT, 0, 0.72);
          eye.position.lerpVectors(c.startPos, throughPos, s);
          eye.position.y += 0.14 * Math.sin(s * Math.PI * 2);
          eye.quaternion.copy(c.faceQuat);
        } else {
          const s = T.MathUtils.smoothstep(moveT, 0.72, 1.0);
          eye.position.lerpVectors(throughPos, landPos, s);
          eye.quaternion.copy(c.faceQuat);
        }
      } else {
        const goingUp = c.dir.y > 0;
        const throughPos = new T.Vector3(0, c.dir.y * ROOM_SIZE_FEET + (goingUp ? -1.1 : -0.5), 0);
        const landPos = new T.Vector3(0, c.dir.y * ROOM_SIZE_FEET + FLOOR_EYE_Y, 2.1);
        const levelProbe = eye.clone();
        levelProbe.position.copy(landPos);
        levelProbe.lookAt(0, landPos.y + 0.2, -3);
        const levelQuat = levelProbe.quaternion;
        if (moveT < 0.72) {
          const s = T.MathUtils.smoothstep(moveT, 0, 0.72);
          eye.position.lerpVectors(c.startPos, throughPos, s);
          eye.quaternion.slerpQuaternions(c.faceQuat, levelQuat, Math.max(0, (s - 0.35) / 0.65));
        } else {
          const s = T.MathUtils.smoothstep(moveT, 0.72, 1.0);
          eye.position.lerpVectors(throughPos, landPos, s);
          eye.quaternion.copy(levelQuat);
        }
      }
      if (t >= 1) commitCrossing();
      return;
    }

    if (c.stage === 'abort') {
      const prePos = horizontal
        ? c.dir.clone().multiplyScalar(INTERIOR_HALF - 3.85).setY(-1.15)
        : new T.Vector3(0, FLOOR_EYE_Y, 1.8);
      if (t < 0.36) {
        const s = T.MathUtils.smoothstep(t, 0, 0.36);
        eye.position.lerpVectors(c.startPos, prePos, s);
        eye.quaternion.slerpQuaternions(c.startQuat, c.faceQuat, s);
        chamber.setDoorPose(c.hatchIndex, { wheelAngle: Math.PI * 2.5, openAngle: DOOR_OPEN_ANGLE, visible: true });
      } else if (t < 0.74) {
        const s = T.MathUtils.smoothstep(t, 0.36, 0.74);
        eye.position.copy(prePos);
        eye.quaternion.copy(c.faceQuat);
        chamber.setDoorPose(c.hatchIndex, { wheelAngle: Math.PI * 2.5, openAngle: (1 - s) * DOOR_OPEN_ANGLE, visible: true });
      } else {
        const s = T.MathUtils.smoothstep(t, 0.74, 1.0);
        const settlePos = c.originPos.clone().setY(FLOOR_EYE_Y);
        eye.position.lerpVectors(prePos, settlePos, s);
        eye.quaternion.copy(c.faceQuat);
        chamber.setDoorPose(c.hatchIndex, { wheelAngle: (1 - s) * Math.PI * 2.5, openAngle: 0, visible: true });
      }
      if (t >= 1) {
        crossing = null;
        chamber.clearAdjacent();
        chamber.resetAllDoors();
        eye.rotation.setFromQuaternion(eye.quaternion, 'YXZ');
        eye.rotation.z = 0;
        selectedRoom();
        updateGuide();
      }
    }
  }

  function draw() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function paint(time) {
    frame = 0;
    if (inBridge) {
      if (bridge.render(time, renderer)) draw();
      return;
    }
    const renderedMotion = presentation && playFrame(time);
    if (inRoom && !presentation) {
      if (crossing) {
        stepCrossing(time);
      } else if (doorClosing) {
        const s = Math.min(1, (time - doorClosing.startTime) / doorClosing.duration);
        chamber.setDoorPose(doorClosing.hatchIndex, { openAngle: (1 - s) * DOOR_OPEN_ANGLE, wheelAngle: (1 - s) * Math.PI });
        if (s >= 1) doorClosing = null;
      } else if (deathCam) {
        const elapsed = (time - deathCam.startTime) / 1000;
        const radius = T.MathUtils.lerp(1.4, 4.5, Math.min(1, elapsed / 1.35));
        const angle = deathCam.baseAngle + (reducedMotion.matches ? 0 : elapsed * 0.36);
        const bound = INTERIOR_HALF - 0.95;
        eye.position.set(
          T.MathUtils.clamp(deathCam.center.x + Math.sin(angle) * radius, -bound, bound),
          -INTERIOR_HALF + 3.1,
          T.MathUtils.clamp(deathCam.center.z + Math.cos(angle) * radius, -bound, bound)
        );
        eye.lookAt(deathCam.center);
      }
    }

    const moving = !presentation && !crossing && !deathCam && inRoom && keys.size;
    if (moving) {
      const step = Math.min(time - (previousTime ?? time), 45) * WALK_SPEED_FEET_PER_SECOND / 1000;
      forward.set(-Math.sin(eye.rotation.y), 0, -Math.cos(eye.rotation.y));
      movement.set(0, 0, 0);
      const forwardStep = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
      const rightStep = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
      movement.addScaledVector(forward, forwardStep);
      movement.addScaledVector(forward.cross(worldUp), rightStep);
      eye.position.addScaledVector(movement.normalize(), step);
      const bounds = INTERIOR_HALF - WALL_CLEARANCE_FEET;
      eye.position.x = T.MathUtils.clamp(eye.position.x, -bounds, bounds);
      eye.position.z = T.MathUtils.clamp(eye.position.z, -bounds, bounds);
      if (trapArmed && eye.position.distanceTo(safeAnchor) > 2.15) {
        triggerRoomTrap(time);
      }
    }
    if (!renderedMotion) {
      if (inRoom) {
        chamber.update(time, { animateDust: !reducedMotion.matches });
        renderScene(interior, eye, time, {
          threshold: deathCam ? 0.80 : 0.88,
          bloom: deathCam ? 0.30 : 0.14,
          streak: deathCam ? 0.10 : 0.03,
          chromatic: deathCam ? 0.0022 : 0.0011,
          vignette: deathCam ? 0.48 : 0.44,
          grain: reducedMotion.matches ? 0 : 0.024
        });
      } else {
        if (!reducedMotion.matches) overviewDust.rotation.y = time * 0.00001;
        renderScene(overview, orbit, time, { bloom: 0.38, streak: 0.12, chromatic: 0.0009, vignette: 0.24 });
      }
    }
    previousTime = moving ? time : undefined;
    if (presentation || moving || (crossing && crossing.stage !== 'inspect') || doorClosing || (deathCam && !reducedMotion.matches)) draw();
  }

  function updateModeStatus() {
    const status = find('visible');
    status.hidden = inRoom;
    wireButton.hidden = inRoom;
    hazardButton.hidden = inRoom;
    status.textContent = format.format(cells.count) + ' / ' + format.format(CAPACITY) + ' rooms';
  }

  function updateGuide() {
    const guide = find('guide');
    if (!inRoom) {
      guide.textContent = 'Drag to orbit. Scroll to zoom. Select a room to inspect its prime-power factorization.';
    } else if (deathCam) {
      guide.textContent = 'Trap triggered. Press R or click Return to safe room to continue.';
    } else if (crossing?.stage === 'inspect') {
      guide.textContent = crossing.isVoid
        ? 'Peeking into the 15.5 ft outer shell void. Drag or use arrow keys to look around. Press Q to close.'
        : 'Inspect stamped threshold numbers. Drag or use arrow keys to peek inside. Press E to enter or Q to close.';
    } else if (crossing) {
      guide.textContent = crossing.stage === 'abort'
        ? 'Closing bulkhead hatch and stepping back…'
        : 'Unlatching bulkhead hatch and traversing into adjacent chamber…';
    } else if (pointerLocked()) {
      guide.textContent = 'Mouse to look. WASD to walk. Click or press E to use a hatch. Esc releases the mouse.';
    } else if (supportsLock && finePointer.matches && !lockBlocked) {
      guide.textContent = 'Click the scene to capture the mouse. Drag or use arrow keys to look. WASD to walk. E uses the aimed hatch.';
    } else {
      guide.textContent = 'Drag or use arrow keys to look. WASD to walk. Click a hatch, or aim at one and press E.';
    }
  }

  function lockError() {
    if (!lockRequest) return;
    lockBlocked = lockRequest === 'gesture';
    lockRequest = undefined;
    updateGuide();
  }

  function requestLookLock(source) {
    if (inBridge || presentation || crossing || deathCam || !inRoom || !supportsLock || lockBlocked || windowBlurred || !document.hasFocus() || document.pointerLockElement) return false;
    if (!lockRequest) {
      lockRequest = source;
      try {
        canvas.requestPointerLock()?.catch(lockError);
      } catch {
        lockError();
      }
    }
    return true;
  }

  function rotateEye(yaw, pitch) {
    if (crossing?.stage === 'inspect') {
      crossing.peekYaw = T.MathUtils.clamp(crossing.peekYaw + yaw, -0.52, 0.52);
      crossing.peekPitch = T.MathUtils.clamp(crossing.peekPitch + pitch, -0.45, 0.45);
      eye.rotation.set(
        T.MathUtils.clamp(crossing.inspectEuler.x + crossing.peekPitch, -1.52, 1.52),
        crossing.inspectEuler.y + crossing.peekYaw,
        0
      );
      return;
    }
    eye.rotation.y += yaw;
    eye.rotation.x = T.MathUtils.clamp(eye.rotation.x + pitch, -1.57, 1.57);
  }

  function setBridgeMode(scope, autoplay = true) {
    inBridge = scope;
    const active = Boolean(scope);
    if (active) cancelRoomStates();
    root.classList.toggle('is-bridge', active);
    document.querySelector('[data-survey-caption]').textContent = active ? 'Simulated shift cycle' : 'Starting configuration';
    bridgeButton.setAttribute('aria-pressed', String(scope === 'bridge'));
    motionButton.setAttribute('aria-pressed', String(scope === 'lattice'));
    for (const button of modes) button.setAttribute('aria-pressed',
      String(!active && button.dataset.mode === (inRoom ? 'first-person' : 'overview')));
    root.querySelector('.inspector').hidden = active;
    find('bridge-legend').hidden = !active;
    find('bridge-controls').hidden = !active;
    canvas.setAttribute('aria-label', active ? (scope === 'lattice' ? 'Animated lattice, including the bridge' : 'Animated bridge circuit with 14 rail slots')
      : inRoom ? 'First-person room with six hatches' : 'Interactive 26 by 26 by 26 room lattice');
    if (active) {
      drag = undefined;
      keys.clear();
      resumeLockOnFocus = false;
      if (pointerLocked()) document.exitPointerLock();
      bridge.setScope(scope === 'lattice');
      if (autoplay) bridge.start();
    } else {
      bridge.pause();
    }
    draw();
  }

  function setMode(active, pointerType) {
    inRoom = active;
    keys.clear();
    cancelRoomStates();
    for (const button of modes) button.setAttribute('aria-pressed',
      String(button.dataset.mode === (active ? 'first-person' : 'overview')));
    find('cut').hidden = active;
    find('survey-overlay').hidden = active;
    find('hatches').hidden = !active;
    find('crosshair').hidden = !active;
    updateModeStatus();
    canvas.setAttribute('aria-label', active ? 'First-person room with six hatches' : 'Interactive 26 by 26 by 26 room lattice');
    if (active) {
      placeEye();
      eye.rotation.set(.10, 0, 0);
      lockBlocked = false;
      selectedRoom();
      if (pointerType === 'mouse' || (pointerType === 'keyboard' && finePointer.matches)) requestLookLock('gesture');
    } else {
      resumeLockOnFocus = false;
      if (pointerLocked()) document.exitPointerLock();
      const axis = currentAxis();
      depthControl.value = Math.max(Number(depthControl.value), room[axis]);
      fillLattice();
    }
    updateGuide();
    draw();
  }

  function startSurvey() {
    presentation.elapsed = 0;
    presentation.phase = 'survey';
    readoutPhase.textContent = 'Exterior survey';
    readoutRoom.hidden = true;
    readoutMechanics.hidden = true;
    readoutDecoder.hidden = true;
    readoutSolve.hidden = true;
    slotMarkers.visible = false;
    solveMarkers.visible = false;
    axisControls[2].checked = true;
    depthControl.value = SIDE;
    origin.set(0, 0, 0);
    azimuth = .57;
    elevation = .43;
    zoom = 1;
    updateOrbit();
    if (inRoom) setMode(false);
    else fillLattice();
  }

  function showDecodedSlots(time, still) {
    if (presentation.phase !== 'decoder') {
      presentation.phase = 'decoder';
      presentation.decoderStep = -1;
      readoutPhase.textContent = 'Hatch code · decoded positions';
      readoutDecoder.hidden = false;
      room = [...FILM_ROOM];
      depthControl.value = Math.max(...exampleSlots.map(slot => slot[2]));
      fillLattice();
      refreshWireframe(true);
      outline.visible = false;
      slotMarkers.visible = true;
      origin.set(0, 0, 0);
      for (const {edges} of markers) origin.add(edges.position);
      origin.divideScalar(markers.length);
      azimuth = .57;
      elevation = .43;
      zoom = .21;
      updateOrbit();
    }
    const step = still ? exampleSlots.length - 1 : Math.floor(time * exampleSlots.length / DECODE_MS);
    if (step !== presentation.decoderStep) {
      presentation.decoderStep = step;
      for (const [index, {edges, fill}] of markers.entries()) {
        const active = index === step % markers.length;
        edges.material.opacity = active ? 1 : .48;
        fill.visible = active;
      }
      const delta = step === 0 ? null : exampleSlots[step].map((value, axis) => value - exampleSlots[step - 1][axis]);
      decoderDelta.textContent = delta
        ? delta.map((value, axis) => 'Δ' + 'XYZ'[axis] + ' ' + (value > 0 ? '+' + value : String(value).replace('-', '−'))).join(' · ')
        : 'Digit sums give the start';
      for (const [rowIndex, row] of [...decoderSlots.children].entries()) {
        if (rowIndex === step) row.setAttribute('aria-current', 'step');
        else row.removeAttribute('aria-current');
      }
    }
  }

  function startApproach() {
    presentation.phase = 'approach';
    readoutDecoder.hidden = true;
    slotMarkers.visible = false;
    let candidate = sampleRoom(presentation.lastSample);
    for (let attempt = 0; attempt < 24 && roomHazard(candidate).trapped; attempt++) {
      candidate = sampleRoom(candidate);
    }
    room = candidate;
    presentation.lastSample = room;
    const {boundaryDepth, openHatches, centerOffsetFeet} = roomSurvey(room);
    find('presentation-coordinate').textContent = 'Room (' + room.join(', ') + ')';
    find('presentation-code').textContent = roomCodes(room).join(' / ');
    find('presentation-depth').textContent = boundaryDepth === 0 ? 'At face' : boundaryDepth + (boundaryDepth === 1 ? ' room' : ' rooms');
    find('presentation-hatches').textContent = openHatches + ' / 6';
    find('presentation-offset').textContent = format.format(Math.round(centerOffsetFeet)) + ' ft';
    readoutPhase.textContent = 'Approach to starting slot';
    readoutRoom.hidden = false;
    depthControl.value = room[2];
    fillLattice();
  }

  function showSolveRun(time, still) {
    if (presentation.phase !== 'solve') {
      presentation.phase = 'solve';
      presentation.solveStep = -1;
      readoutPhase.textContent = 'Solving the Cube · safe route';
      readoutRoom.hidden = true;
      readoutMechanics.hidden = true;
      readoutDecoder.hidden = true;
      readoutSolve.hidden = false;
      slotMarkers.visible = false;
      solveMarkers.visible = true;
      if (inRoom) setMode(false);
      axisControls[2].checked = true;
      depthControl.value = Math.max(...solvePath.map(p => p[2]));
      fillLattice();
      refreshWireframe(true);
      outline.visible = false;
      origin.copy(solveCentroid);
      elevation = .44;
      zoom = .26;
    }
    const orbitProgress = still ? 1 : time / SOLVE_MS;
    azimuth = .52 + (still ? 0 : .42 * orbitProgress);
    updateOrbit();
    const travelProgress = still ? 1 : Math.min(1, time / SOLVE_TRAVEL_MS);
    const step = still ? solveSteps.length - 1 : Math.min(solveSteps.length - 1, Math.floor(travelProgress * solveSteps.length));
    if (step !== presentation.solveStep) {
      presentation.solveStep = step;
      const info = solveSteps[step];
      room = info.isBridge ? [...BRIDGE_INNER_DOCK] : [...info.coord];
      solveLineGeo.setDrawRange(0, Math.max(1, step + 1));
      solveActiveCage.position.copy(solvePoints[step]);
      solveActiveFill.position.copy(solvePoints[step]);
      for (let i = 0; i < solveTrapBoxes.length; i++) {
        const box = solveTrapBoxes[i];
        const trapCoord = info.adjTraps[i];
        box.edges.visible = Boolean(trapCoord);
        box.fill.visible = Boolean(trapCoord);
        if (trapCoord) {
          box.edges.position.set(...roomCenterFeet(trapCoord));
          box.fill.position.copy(box.edges.position);
        }
      }
      find('solve-step').textContent = 'Step ' + (step + 1) + ' / ' + solveSteps.length + ' · (' + info.coord.join(', ') + ')' + (info.isBridge ? ' · Bridge' : '');
      find('solve-codes').textContent = info.isBridge ? 'Exit bridge · Y = 27 shell gap' : info.codes.join(' / ');
      find('solve-check').textContent = info.isBridge ? 'Safe · outer shell exit' : 'Composite · ' + info.factors;
      find('solve-traps').textContent = info.isBridge
        ? 'Bridge reached · exit ahead'
        : (info.adjTraps.length
          ? info.adjTraps.length + ' adjacent prime-power ' + (info.adjTraps.length === 1 ? 'hazard' : 'hazards')
          : 'None on adjacent hatches');
    }
  }

  function showMotionChapter(chapter, time, still) {
    const state = presentation;
    if (state.phase !== chapter.title) {
      state.phase = chapter.title;
      state.mechanicsKey = undefined;
      readoutPhase.textContent = chapter.title;
      readoutRoom.hidden = true;
      readoutDecoder.hidden = true;
      readoutSolve.hidden = true;
      slotMarkers.visible = false;
      solveMarkers.visible = false;
      readoutMechanics.hidden = false;
      find('presentation-shift-row').hidden = !chapter.showCount;
      readoutSection.hidden = !chapter.section;
      for (const row of readoutMechanics.querySelectorAll('[data-presentation-exit-row]')) {
        row.hidden = Boolean(chapter.section);
      }
    }
    const fraction = still ? 1 : Math.min(time / chapter.travel, 1);
    const at = T.MathUtils.lerp(chapter.from, chapter.to, fraction);
    let section;
    if (chapter.section) {
      const [insetX, insetY] = readoutInsets(stage.clientWidth);
      section = {plane:chapter.section, right:insetX / stage.clientWidth, bottom:insetY / stage.clientHeight};
    }
    const {shift, elapsed, moving, scheduled, sectionScheduled, dockedExit} = bridge.present(
      renderer, at, chapter.full, section, performance.now(),
      { orbit: Boolean(chapter.orbit && !still), slideStart: chapter.slideStart, wireframe: Boolean(chapter.wireframe), focusExit: Boolean(chapter.focusExit) }
    );
    const key = shift + ':' + moving;
    if (state.mechanicsKey !== key) {
      state.mechanicsKey = key;
      const clock = 'Simulated shift ' + shift + ' / ' + CYCLE_SHIFTS;
      find('presentation-clock').textContent = chapter.section ? clock : clock + ' · ' + elapsed;
      if (chapter.showCount) find('presentation-shifting').textContent = format.format(scheduled);
      if (chapter.section) find('presentation-section-count').textContent = format.format(sectionScheduled);
      find('presentation-docking').textContent = dockedExit ? 'Docked · ' + dockedExit.id : 'In transit';
      find('presentation-latch').textContent = dockedExit ? 'Open · ' + dockedExit.id : 'Locked';
    }
    canvas.style.opacity = still ? '1' : String(Math.min(1, time / FADE_MS, (chapter.duration - time) / FADE_MS));
  }

  function playFrame(time) {
    const state = presentation;
    state.elapsed += Math.min(time - (state.previousTime ?? time), 100);
    state.previousTime = time;
    if (state.elapsed >= TOUR_END) startSurvey();

    const still = reducedMotion.matches;
    const elapsed = state.elapsed;
    const decodeEnd = SURVEY_MS + DECODE_MS;
    const exteriorEnd = decodeEnd + APPROACH_MS;
    if (readoutProgress) readoutProgress.style.setProperty('--tour-progress', (elapsed / TOUR_END * 100).toFixed(2) + '%');
    let opacity = 1;
    if (elapsed < SURVEY_MS) {
      if (readoutChapter) readoutChapter.textContent = '01 / 08';
      const orbitProgress = still ? 0 : elapsed / SURVEY_MS;
      azimuth = .57 + 2 * Math.PI * orbitProgress;
      elevation = .43 + (still ? 0 : .08 * Math.sin(2 * Math.PI * orbitProgress));
      updateOrbit();
      if (!still) opacity = Math.min(1, elapsed / FADE_MS, (SURVEY_MS - elapsed) / FADE_MS);
    } else if (elapsed < decodeEnd) {
      if (readoutChapter) readoutChapter.textContent = '02 / 08';
      const decoderTime = elapsed - SURVEY_MS;
      showDecodedSlots(decoderTime, still);
      if (!still) opacity = Math.min(1, decoderTime / FADE_MS, (decodeEnd - elapsed) / FADE_MS);
    } else if (elapsed < exteriorEnd) {
      if (readoutChapter) readoutChapter.textContent = '03 / 08';
      if (state.phase !== 'approach') startApproach();
      const progress = still ? 1 : T.MathUtils.smoothstep(elapsed, decodeEnd, exteriorEnd);
      origin.set(...roomCenterFeet(room)).multiplyScalar(progress);
      azimuth = .57 - .24 * progress;
      elevation = .43 - .21 * progress;
      zoom = Math.exp(Math.log(.055) * progress);
      updateOrbit();
      if (!still) opacity = Math.min(1, (elapsed - decodeEnd) / FADE_MS, (exteriorEnd - elapsed) / FADE_MS);
    } else if (elapsed < INSPECTION_END) {
      if (readoutChapter) readoutChapter.textContent = '04 / 08';
      if (state.phase !== 'interior') {
        state.phase = 'interior';
        readoutPhase.textContent = 'Room inspection';
        setMode(true);
      }
      if (!still) {
        const progress = (elapsed - exteriorEnd) / INSPECT_MS;
        const smooth = T.MathUtils.smoothstep(progress, 0, 1);
        eye.rotation.y = .24 * Math.sin(Math.PI * smooth);
        eye.rotation.x = .10 + .06 * Math.sin(2 * Math.PI * smooth);
        eye.position.z = 2.3 - 1.6 * smooth;
        opacity = Math.min(1, (elapsed - exteriorEnd) / FADE_MS, (INSPECTION_END - elapsed) / FADE_MS);
      }
    } else if (elapsed < SOLVE_END) {
      if (readoutChapter) readoutChapter.textContent = '05 / 08';
      const solveTime = elapsed - INSPECTION_END;
      showSolveRun(solveTime, still);
      if (!still) opacity = Math.min(1, solveTime / FADE_MS, (SOLVE_END - elapsed) / FADE_MS);
    } else {
      let remaining = elapsed - SOLVE_END;
      for (const [index, chapter] of MOTION_CHAPTERS.entries()) {
        if (remaining < chapter.duration) {
          if (readoutChapter) readoutChapter.textContent = String(index + 6).padStart(2, '0') + ' / 08';
          showMotionChapter(chapter, remaining, still);
          return true;
        }
        remaining -= chapter.duration;
      }
    }
    canvas.style.opacity = String(opacity);
    return false;
  }

  function startPresentation(startAt = 0) {
    presentation = {
      elapsed:startAt,
      lastSample:room,
      prior: {
        room, axis:currentAxis(), depth:depthControl.value, azimuth, elevation, zoom, inRoom,
        eyePosition:eye.position.clone(), eyeRotation:eye.rotation.clone(),
        motionScope:inBridge, motionPlaying:bridge.isPlaying()
      }
    };
    if (inBridge) setBridgeMode('');
    drag = undefined;
    viewer.classList.add('is-presenting');
    readout.hidden = false;
    enterButton.disabled = true;
    playButton.textContent = 'Stop presentation';
    if (startAt === 0) startSurvey();
    draw();
  }

  function stopPresentation() {
    const prior = presentation.prior;
    presentation = undefined;
    viewer.classList.remove('is-presenting');
    readout.hidden = true;
    enterButton.disabled = false;
    playButton.textContent = 'Play presentation';
    canvas.style.removeProperty('opacity');
    slotMarkers.visible = false;
    solveMarkers.visible = false;
    readoutSolve.hidden = true;
    room = prior.room;
    axisControls[prior.axis].checked = true;
    depthControl.value = prior.depth;
    origin.set(0, 0, 0);
    ({azimuth, elevation, zoom} = prior);
    updateOrbit();
    setMode(prior.inRoom);
    eye.position.copy(prior.eyePosition);
    eye.rotation.copy(prior.eyeRotation);
    depthControl.value = prior.depth;
    fillLattice();
    if (prior.motionScope) setBridgeMode(prior.motionScope, prior.motionPlaying);
  }

  function activateAt(point) {
    if (crossing || deathCam) return;
    const camera = inRoom ? eye : orbit;
    camera.updateMatrixWorld();
    ray.setFromCamera(point, camera);
    if (inRoom) {
      interior.updateMatrixWorld();
      const hit = ray.intersectObjects(hatches, false)[0];
      if (hit) crossHatch(hatches.indexOf(hit.object));
    } else {
      overview.updateMatrixWorld();
      const hit = ray.intersectObject(cells, false)[0];
      if (hit) {
        room = [...positions[hit.instanceId]];
        selectedRoom();
      }
    }
  }

  canvas.addEventListener('pointerdown', event => {
    if (inBridge || presentation || crossing || deathCam || pointerLocked() || drag || event.button !== 0) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, distance:0};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    Object.assign(drag, {x:event.clientX, y:event.clientY, distance:drag.distance + Math.hypot(dx, dy)});
    if (drag.distance < 4) return;
    if (inRoom) {
      if ((!crossing || crossing.stage === 'inspect') && !deathCam) rotateEye(-dx * .006, -dy * .006);
    } else {
      azimuth -= dx * .009;
      elevation = T.MathUtils.clamp(elevation + dy * .009, -1.48, 1.48);
      updateOrbit();
    }
    draw();
  });
  canvas.addEventListener('mousemove', event => {
    if (inBridge || presentation || crossing || deathCam || !inRoom || !pointerLocked()) return;
    rotateEye(-event.movementX * .0025, -event.movementY * .0025);
    draw();
  });

  canvas.addEventListener('pointerup', event => {
    if (inBridge || presentation || crossing || deathCam) return;
    if (pointerLocked()) {
      if (event.button === 0 && inRoom) activateAt(pointer.set(0, 0));
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const clicked = drag.distance < 4;
    drag = undefined;
    if (clicked && !(event.pointerType === 'mouse' && requestLookLock('gesture'))) {
      const rect = canvas.getBoundingClientRect();
      pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
      activateAt(pointer);
    }
  });
  canvas.addEventListener('lostpointercapture', () => { drag = undefined; });
  canvas.addEventListener('wheel', event => {
    if (inBridge || presentation || inRoom || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    zoom = T.MathUtils.clamp(zoom * Math.exp(event.deltaY * .001), .35, 2);
    updateOrbit();
    draw();
  }, {passive:false});

  const walkKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
  const lookKeys = {ArrowLeft:[.1, 0], ArrowRight:[-.1, 0], ArrowUp:[0, .1], ArrowDown:[0, -.1]};
  document.addEventListener('keydown', event => {
    if (inBridge) return;
    if (presentation) {
      if (event.key === 'Escape') {
        event.preventDefault();
        stopPresentation();
        playButton.focus({preventScroll:true});
      }
      return;
    }
    if (event.key === 'Escape' && pointerLocked()) {
      resumeLockOnFocus = false;
      event.preventDefault();
      document.exitPointerLock();
      return;
    }
    if (!inRoom || event.target.matches('input, select, textarea, [contenteditable]') ||
        (event.target !== document.body && !root.contains(event.target)) ||
        event.metaKey || event.ctrlKey || event.altKey) return;
    if (deathCam) {
      if ((event.code === 'KeyR' || event.code === 'Enter') && !event.repeat) {
        event.preventDefault();
        returnFromTrap();
      }
      return;
    }
    if (crossing) {
      if (crossing.stage === 'inspect') {
        if (lookKeys[event.code]) {
          const [yaw, pitch] = lookKeys[event.code];
          rotateEye(yaw, pitch);
        } else if ((event.code === 'KeyE' || event.code === 'Enter') && !event.repeat) {
          proceedCrossing();
        } else if ((event.code === 'KeyQ' || event.code === 'Escape' || event.code === 'Backspace') && !event.repeat) {
          abortCrossing();
        } else {
          return;
        }
        event.preventDefault();
        draw();
      } else if (crossing.stage === 'open' && (event.code === 'Escape' || event.code === 'KeyQ') && !event.repeat) {
        abortCrossing();
        event.preventDefault();
      } else if (crossing.stage === 'enter' && walkKeys.includes(event.code)) {
        keys.add(event.code);
      }
      return;
    }
    if (walkKeys.includes(event.code)) {
      keys.add(event.code);
    } else if (lookKeys[event.code]) {
      const [yaw, pitch] = lookKeys[event.code];
      rotateEye(yaw, pitch);
    } else if (event.code === 'KeyE' && !event.repeat) {
      activateAt(pointer.set(0, 0));
    } else {
      return;
    }
    event.preventDefault();
    draw();
  });
  document.addEventListener('keyup', event => keys.delete(event.code));
  function restoreLookLock() {
    if (!resumeLockOnFocus || windowBlurred || lockRequest || pointerLocked()) return;
    resumeLockOnFocus = false;
    requestLookLock('focus');
  }

  document.addEventListener('pointerlockchange', () => {
    lockRequest = undefined;
    drag = undefined;
    keys.clear();
    if (pointerLocked() && (inBridge || !inRoom || windowBlurred || !document.hasFocus())) document.exitPointerLock();
    restoreLookLock();
    updateGuide();
  });
  document.addEventListener('pointerlockerror', lockError);
  finePointer.addEventListener('change', updateGuide);
  window.addEventListener('blur', () => {
    windowBlurred = true;
    keys.clear();
    if (pointerLocked()) {
      resumeLockOnFocus = inRoom;
      document.exitPointerLock();
    }
  });
  window.addEventListener('focus', () => {
    windowBlurred = false;
    restoreLookLock();
  });
  for (const button of modes) {
    button.addEventListener('click', event => {
      const active = button.dataset.mode === 'first-person';
      if (inBridge) setBridgeMode('');
      if (active !== inRoom) setMode(active, event.pointerType || 'keyboard');
    });
  }
  bridgeButton.addEventListener('click', () => setBridgeMode(inBridge === 'bridge' ? '' : 'bridge'));
  motionButton.addEventListener('click', () => setBridgeMode(inBridge === 'lattice' ? '' : 'lattice'));
  enterButton.addEventListener('click', event => {
    setMode(!inRoom, event.pointerType || 'keyboard');
    modes[Number(inRoom)].focus({preventScroll:true});
    stage.scrollIntoView({block:'nearest'});
  });
  for (const input of axisControls) input.addEventListener('change', fillLattice);
  depthControl.addEventListener('input', () => {
    if (Number(depthControl.value) !== SIDE) lastCut = Number(depthControl.value);
    fillLattice();
  });
  fullButton.addEventListener('click', () => {
    depthControl.value = Number(depthControl.value) === SIDE ? lastCut : SIDE;
    fillLattice();
  });
  for (const [index, button] of doors.entries()) {
    button.addEventListener('click', event => {
      if (event.detail > 0) button.blur();
      crossHatch(index);
    });
  }

  wireButton.addEventListener('click', () => {
    wireframe = !wireframe;
    wireButton.setAttribute('aria-pressed', String(wireframe));
    refreshWireframe();
    draw();
  });
  hazardButton.addEventListener('click', () => {
    hazardScan = !hazardScan;
    hazardButton.setAttribute('aria-pressed', String(hazardScan));
    fillLattice();
  });
  trapReturn.addEventListener('click', returnFromTrap);
  doorwayEnter.addEventListener('click', proceedCrossing);
  doorwayAbort.addEventListener('click', abortCrossing);
  playButton.addEventListener('click', () => {
    if (presentation) stopPresentation();
    else startPresentation();
  });

  new ResizeObserver(() => {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    pipeline.setSize(width, height);
    bridge.resize(width / height);
    eye.aspect = width / height;
    eye.updateProjectionMatrix();
    updateOrbit();
    draw();
  }).observe(stage);
  fillLattice();
  find('survey-overlay').hidden = false;
  wireButton.disabled = false;
  hazardButton.disabled = false;
  playButton.disabled = false;
  bridgeButton.disabled = false;
  motionButton.disabled = false;
  if (location.hash === '#bridge') setBridgeMode('bridge');
  if (location.hash === '#motion') setBridgeMode('lattice');
  if (location.hash === '#presentation') startPresentation();
  if (location.hash === '#solve') startPresentation(INSPECTION_END);
  if (location.hash === '#movement') startPresentation(SOLVE_END);
}

function setupFullscreen() {
  const viewer = root.querySelector('.viewer');
  const button = find('fullscreen');
  const coordinates = find('fullscreen-room');
  const isNativeFullscreen = () => document.fullscreenElement === viewer;
  const isExpanded = () => viewer.classList.contains('is-expanded');
  let changing = false;

  function syncControls() {
    const active = isNativeFullscreen() || isExpanded();
    viewer.classList.toggle('is-fullscreen', active);
    button.textContent = active ? 'Exit full screen' : 'Full screen';
    coordinates.hidden = !active;
  }

  async function toggle() {
    if (changing) return;
    changing = true;
    try {
      if (isNativeFullscreen()) {
        await document.exitFullscreen().catch(() => {});
      } else if (isExpanded()) {
        viewer.classList.remove('is-expanded');
      } else {
        const enteredNative = document.fullscreenEnabled && typeof viewer.requestFullscreen === 'function'
          && await viewer.requestFullscreen().then(() => true, () => false);
        if (!enteredNative) viewer.classList.add('is-expanded');
      }
    } finally {
      changing = false;
      syncControls();
    }
  }

  button.addEventListener('click', toggle);
  document.addEventListener('fullscreenchange', syncControls);
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.key !== 'Escape' || (!isExpanded() && !isNativeFullscreen())) return;
    if (isExpanded()) event.preventDefault();
    toggle();
    button.focus({preventScroll:true});
  });
  button.disabled = false;
}

function createSelectionReticle(T, cellGeometry) {
  const group = new T.Group();
  group.name = 'Selected room reticle';

  const cage = new T.LineSegments(
    new T.EdgesGeometry(cellGeometry),
    new T.LineBasicMaterial({
      color: new T.Color().setRGB(0.65, 2.7, 2.2),
      transparent: true,
      opacity: .95,
      depthWrite: false
    })
  );
  cage.scale.setScalar(1.028);
  cage.renderOrder = 5;

  const fill = new T.Mesh(
    cellGeometry,
    new T.MeshBasicMaterial({
      color: '#7bf5e3',
      transparent: true,
      opacity: .14,
      depthWrite: false
    })
  );
  fill.scale.setScalar(1.015);
  fill.renderOrder = 4;

  const cornerGeo = new T.BoxGeometry(2.1, 2.1, 2.1);
  const cornerMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(0.75, 2.8, 2.3),
    transparent: true,
    opacity: .72,
    depthWrite: false
  });
  const offset = ROOM_HALF * 1.01;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new T.Mesh(cornerGeo, cornerMat);
        corner.position.set(sx * offset, sy * offset, sz * offset);
        group.add(corner);
      }
    }
  }

  group.add(cage, fill);
  return group;
}
