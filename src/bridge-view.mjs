import {
  ROOM_SIZE_FEET, SHELL_CLEARANCE_FEET, SHELL_INTERIOR_FEET, roomCenterFeet, worldAxis
} from './lattice.mjs';
import { createMotionScene } from './motion-scene.mjs';
import { createExitHatch } from './outer-shell.mjs';
import {
  BRIDGE_CYCLE, BRIDGE_DOCK_SHIFT, BRIDGE_EXIT_AXIS, BRIDGE_INNER_DOCK, BRIDGE_ROOM, BRIDGE_SLOTS,
  CYCLE_SHIFTS, MINUTES_PER_SHIFT, dockedExitAtShift
} from './bridge-cycle.mjs';
import { createAtmosphericDust, createPodMaps } from './cinema.mjs';

const SPEEDS = [
  { label: '1×', msPerShift: 2000, slideStart: .60 },
  { label: '4×', msPerShift: 500, slideStart: .30 },
  { label: '16× Timelapse', msPerShift: 110, slideStart: .08 }
];
const slotLabel = slot => '(' + BRIDGE_SLOTS[slot].join(', ') + ')';
const innerDockLabel = '(' + BRIDGE_INNER_DOCK.join(', ') + ')';

export function createBridgeView(T, root, draw, cinema = null) {
  const find = name => root.querySelector('[data-bridge-' + name + ']');
  const slider = find('timeline');
  const play = find('play');
  const speedButton = find('speed');
  const previous = find('previous');
  const next = find('next');
  const clock = find('clock');
  const bridgePosition = find('position');
  const vacancyPosition = find('vacancy');
  const docking = find('docking');
  const latch = find('latch');
  const slide = find('slide');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const scene = new T.Scene();
  scene.background = new T.Color('#04080d');
  scene.fog = new T.FogExp2('#04080d', 0.0014);
  if (cinema?.envMap) scene.environment = cinema.envMap;

  const camera = new T.OrthographicCamera(-72, 72, 66, -66, .1, 800);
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

  const format = new Intl.NumberFormat('en-US');
  const shellLabel = find('shell-span');
  shellLabel.textContent = SHELL_INTERIOR_FEET + ' ft shell · ' + SHELL_CLEARANCE_FEET + ' ft clearance';
  shellLabel.hidden = false;
  let fullScene;
  let showFull = false;
  let currentAspect = 1;
  let position = 0;
  let playing = false;
  let speedIndex = 0;
  let previousTime;
  let readoutKey;

  function applySpeedLabel() {
    if (speedButton) speedButton.textContent = 'Speed · ' + SPEEDS[speedIndex].label;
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
  }

  function setPlaying(active) {
    playing = active;
    previousTime = undefined;
    play.textContent = active ? 'Pause' : 'Play';
    draw();
  }

  function seek(shift) {
    position = Math.max(0, Math.min(shift, CYCLE_SHIFTS));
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
    }
    return fullScene;
  }

  function updateReadouts({shift, state, move, moving, elapsed, bridgeSlot, movingBridge, dockedExit, docked, aligned}) {
    const key = shift + ':' + moving;
    if (readoutKey === key) return;
    readoutKey = key;
    slider.value = shift;
    slider.style.setProperty('--cut-ratio', shift / CYCLE_SHIFTS * 100 + '%');
    slider.setAttribute('aria-valuetext', 'Shift ' + shift + ' of ' + CYCLE_SHIFTS + ', ' + elapsed);
    clock.textContent = shift + ' / ' + CYCLE_SHIFTS + ' shifts · ' + elapsed;
    bridgePosition.textContent = movingBridge ? slotLabel(move.from) + ' → ' + slotLabel(move.to) : slotLabel(bridgeSlot);
    vacancyPosition.textContent = movingBridge && (move.from === 0 || move.to === 0)
      ? 'Shearing past ' + innerDockLabel
      : (dockedExit ? dockedExit.label + ' · ' + SHELL_CLEARANCE_FEET + ' ft gap' : SHELL_CLEARANCE_FEET + ' ft shell void · orbiting');
    docking.textContent = dockedExit ? 'Docked · ' + dockedExit.id : 'In transit';
    latch.textContent = dockedExit ? 'Open · ' + dockedExit.id : 'Locked';
    docking.dataset.active = String(docked);
    latch.dataset.active = String(aligned);
    slide.textContent = move
      ? slotLabel(move.from) + ' → ' + slotLabel(move.to)
      : (dockedExit ? 'Docked at ' + dockedExit.label + ' (' + slotLabel(bridgeSlot) + ')' : 'Bridge rotating between shell exits');
    if (showFull) {
      const {scheduled, moved, movingCount} = getFullScene().survey(shift);
      find('shifting').textContent = format.format(scheduled) + ' chambers';
      find('moved').textContent = format.format(moved) + ' / ' + format.format(movingCount) + ' active';
    }
    previous.disabled = shift === 0;
    next.disabled = shift === CYCLE_SHIFTS;
  }

  function renderFrame(renderer, {shift, state, move, moving, progress, aligned, dockedExit}, full, section, time = 0, { orbit = false, resetCamera = false, cycleAt, wireframe = false, focusExit = false } = {}) {
    if (full) {
      return getFullScene().render(renderer, shift, progress, section, time, { orbit, resetCamera, cycleAt, wireframe, focusExit });
    }
    const frontOpen = dockedExit?.id === '+Y';
    slots[0].material = frontOpen ? openLines : dockLines;
    exit.setOpen(frontOpen);
    const bridgeSlot = state.slot;
    bridgeMesh.position.copy(points[bridgeSlot]);
    if (moving && move?.room === BRIDGE_ROOM) {
      bridgeMesh.position.copy(points[move.from]).lerp(points[move.to], progress);
    }
    dust.rotation.y = time * 0.000014;
    if (cinema?.renderScene) {
      cinema.renderScene(scene, camera, time, {
        bloom: aligned ? 0.54 : 0.40,
        streak: aligned ? 0.22 : 0.14,
        vignette: 0.26
      });
    } else {
      renderer.render(scene, camera);
    }
  }

  function render(time, renderer) {
    if (playing) {
      position += Math.min(time - (previousTime ?? time), 100) / SPEEDS[speedIndex].msPerShift;
      previousTime = time;
      if (position >= CYCLE_SHIFTS) {
        if (showFull && speedIndex === 2) position %= CYCLE_SHIFTS;
        else seek(CYCLE_SHIFTS);
      }
    }
    const frame = readFrame(position);
    updateReadouts(frame);
    renderFrame(renderer, frame, showFull, undefined, time, { orbit: playing && !reducedMotion.matches, cycleAt: position });
    return playing;
  }

  slider.max = CYCLE_SHIFTS;
  slider.addEventListener('input', () => seek(Number(slider.value)));
  previous.addEventListener('click', () => seek(Math.floor(position) - 1));
  next.addEventListener('click', () => seek(Math.floor(position) + 1));
  find('dock-jump').addEventListener('click', () => seek(BRIDGE_DOCK_SHIFT));
  find('alignment-jump').addEventListener('click', () => seek(CYCLE_SHIFTS));
  speedButton?.addEventListener('click', () => {
    speedIndex = (speedIndex + 1) % SPEEDS.length;
    applySpeedLabel();
    draw();
  });
  play.addEventListener('click', () => {
    if (position === CYCLE_SHIFTS) position = 0;
    setPlaying(!playing);
  });
  reducedMotion.addEventListener('change', draw);
  applySpeedLabel();
  resize(1);

  return {
    render, resize,
    present(renderer, at, full, section, time = 0, { orbit = false, slideStart, wireframe = false, focusExit = false } = {}) {
      const frame = readFrame(at, slideStart);
      const sectionScheduled = renderFrame(renderer, frame, full, section, time, { orbit, resetCamera: !orbit, cycleAt: at, wireframe, focusExit });
      return {
        ...frame,
        sectionScheduled,
        scheduled: full ? getFullScene().survey(frame.shift).scheduled : null
      };
    },
    isPlaying() { return playing; },
    setScope(full) {
      showFull = full;
      speedIndex = full ? 2 : 0;
      applySpeedLabel();
      readoutKey = undefined;
      find('scope').textContent = full ? 'Whole lattice · 24h sparse veins' : 'Vertical bridge shaft · X = 14, Y = 27';
      find('note').textContent = full ? '24-hour sparse internal loops + vertical exterior Bridge · 16 simulated minutes per shift'
        : 'Vertical Bridge rising from below cube (Z = 0..14) · 16 simulated minutes per shift';
      find('scheduled').hidden = !full;
      shellLabel.hidden = false;
      find('lattice-next').hidden = !full;
      find('lattice-progress').hidden = !full;
      find('track-step').hidden = full;
    },
    start() {
      if (!reducedMotion.matches && position < CYCLE_SHIFTS) setPlaying(true);
    },
    pause() { setPlaying(false); }
  };
}
