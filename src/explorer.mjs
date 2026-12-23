import {
  CAPACITY, INTERIOR_SIZE_FEET, LATTICE_SIZE_FEET, SIDE, TRAP_SENSORS, TRAP_TYPES,
  dailyCubeSeed, findTrapRoom, getCubeSeed, getExitMode, roomCenterFeet, seededSpawnRoom, setCubeSeed, setExitMode
} from './lattice.mjs';
import { createChamber } from './chamber.mjs';
import { createBridgeView } from './bridge-view.mjs';
import {
  createChamberEnvironmentMap, createCinematicPipeline, createEnvironmentMap, createPodMaps
} from './cinema.mjs';
import { createTerminalAudio } from './audio.mjs';
import {
  createDebugHud, renderRoomInspector, setupBezelControls, setupFullscreen, setupScratchpad
} from './console-ui.mjs';
import { createOverviewScene } from './overview-scene.mjs';
import { TRAP_NAMES, computeThumbstickAxes, createFirstPersonController } from './first-person.mjs';
import { INSPECTION_END, SOLVE_END, createPresentationDirector } from './presentation.mjs';
import { buildShareUrl, parseUrlState } from './url-state.mjs';
import {
  createChalkMarkStore, createRouteRecorder, createRunTelemetry, formatEscapeSummary, formatSplitDelta,
  importRouteJson, sampleGhostTimeline, sampleRouteAt, stepReplayProgress, summarizeRoute
} from './route-codec.mjs';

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
const copyLinkButton = find('copy-link');
const routeToggle = find('route-toggle');
const routePanel = find('route-panel');
const routeClose = find('route-close');
const routeSummary = find('route-summary');
const routePrev = find('route-prev');
const routePlay = find('route-play');
const routeNext = find('route-next');
const routeSpeed = find('route-speed');
const routeGhostMode = find('route-ghost-mode');
const routeSplit = find('route-split');
const routeScrubber = find('route-scrubber');
const routeStep = find('route-step');
const routeExport = find('route-export');
const routeImport = find('route-import');
const routeFile = find('route-file');
const routeClear = find('route-clear');
const routeStatus = find('route-status');
const survivalToggle = find('survival-toggle');
const ironmanToggle = find('ironman-toggle');
const exitModeToggle = find('exit-mode-toggle');
const seedInput = find('seed-input');
const seedApply = find('seed-apply');
const seedDaily = find('seed-daily');
const seedReset = find('seed-reset');
const seedStatus = find('seed-status');
const sandboxSelect = find('sandbox-trap');
const sandboxEnter = find('sandbox-enter');
const sandboxTrigger = find('sandbox-trigger');
const sandboxNote = find('sandbox-note');
const bridgeButton = find('bridge-toggle');
const motionButton = find('motion-toggle');
const inspectorToggle = find('inspector-toggle');
const inspectorModal = find('inspector-modal');
const inspectorClose = find('inspector-close');
const settingsToggle = find('settings-toggle');
const settingsModal = find('settings-modal');
const settingsClose = find('settings-close');
const touchToggle = find('touch-toggle');
const touchControls = find('touch-controls');
const touchStick = find('touch-stick');
const touchKnob = find('touch-knob');
const touchInteract = find('touch-interact');
const touchCrouch = find('touch-crouch');
const touchBoot = find('touch-boot');
const touchFlare = find('touch-flare');
const enterButton = find('inspect-enter');
const quickEnterButton = find('quick-enter');
const hazardStatus = find('hazard-status');
const thresholdWarning = find('threshold-warning');
const shiftHud = find('shift-hud');
const shiftClock = find('shift-clock');
const shiftObjective = find('shift-objective');
const bootHud = find('boot-hud');
const doorwayOverlay = find('doorway-overlay');
const doorwayTitle = find('doorway-title');
const doorwayCodes = find('doorway-codes');
const doorwayEnter = find('doorway-enter');
const doorwayAbort = find('doorway-abort');
const lensSplatter = find('lens-splatter');
const trapOverlay = find('trap-overlay');
const trapTitle = find('trap-title');
const trapDetail = find('trap-detail');
const trapReturn = find('trap-return');
const escapeOverlay = find('escape-overlay');
const escapeKicker = find('escape-kicker');
const escapeDetail = find('escape-detail');
const escapeStats = find('escape-stats');
const escapeWhiteout = find('escape-whiteout');
const escapeShare = find('escape-share');
const escapeReturn = find('escape-return');
const doors = [...root.querySelectorAll('[data-door]')];
const codeFields = [...root.querySelectorAll('[data-code]')];
const sumFields = [...root.querySelectorAll('[data-sum]')];
const factorFields = [...root.querySelectorAll('[data-factors]')];
const coordinateFields = [...root.querySelectorAll('[data-coordinate]')];
const format = new Intl.NumberFormat('en-US');

find('room-size').textContent = [INTERIOR_SIZE_FEET, INTERIOR_SIZE_FEET, INTERIOR_SIZE_FEET].join(' × ') + ' ft';
const latticeSizeEl = document.querySelector('[data-lattice-size]');
if (latticeSizeEl) latticeSizeEl.textContent = LATTICE_SIZE_FEET;

try {
  const three = await import('../vendor/three.module.min.js');
  start(three);
  setupFullscreen(root, find);
} catch (error) {
  find('error').textContent = 'The 3D explorer needs WebGL 2. The room-code example is still available.';
  find('error').hidden = false;
  for (const control of [...modes, ...axisControls, depthControl, fullButton, enterButton, quickEnterButton, seedInput, seedApply, seedDaily, seedReset, sandboxSelect, sandboxEnter, sandboxTrigger]) {
    if (control) control.disabled = true;
  }
  console.error('Cube explorer initialization failed', error);
}

function start(T) {
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const pipeline = createCinematicPipeline(T, renderer);
  const envMap = createEnvironmentMap(T, renderer);
  const chamberEnvMap = createChamberEnvironmentMap(T, renderer);
  const podMaps = createPodMaps(T);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const audio = createTerminalAudio();
  pipeline.setReducedMotion(reducedMotion.matches);
  reducedMotion.addEventListener('change', () => pipeline.setReducedMotion(reducedMotion.matches));

  const renderScene = (targetScene, targetCamera, time, fxOptions = {}) => {
    pipeline.render(targetScene, targetCamera, time, {
      ...fxOptions,
      grain: reducedMotion.matches ? 0 : (fxOptions.grain ?? 0.020)
    });
  };
  const cinema = { envMap, podMaps, renderScene, audio };

  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Interactive 26 by 26 by 26 room lattice');
  stage.prepend(canvas);

  const chamber = createChamber(T, chamberEnvMap);
  const { scene: interior, hatches } = chamber;
  const eye = new T.PerspectiveCamera(70, 1, .08, 42);
  eye.rotation.order = 'YXZ';
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  const finePointer = matchMedia('(any-pointer: fine)');
  const coarsePointer = matchMedia('(pointer: coarse)');
  let touchControlsPref = 'auto';
  let activeTouchStickId = null;
  const touchAxesScratch = { x: 0, y: 0, knobX: 0, knobY: 0 };
  const viewer = root.querySelector('.viewer');

  const initialUrl = parseUrlState(location.search, location.hash);
  if (initialUrl.seed) {
    setCubeSeed(initialUrl.seed);
  }
  let room = initialUrl.room
    ? [...initialUrl.room]
    : (initialUrl.route?.rooms?.length
      ? [...initialUrl.route.rooms[initialUrl.route.rooms.length - 1]]
      : seededSpawnRoom());
  const routeRecorder = createRouteRecorder(room);
  const chalkStore = createChalkMarkStore();
  const REPLAY_SPEEDS = [1, 2, 4];
  let replayPlaying = false;
  let replayProgress = 0;
  let replaySpeedIndex = 0;
  let replayLastTime = -1;
  let replayLastStep = -1;
  let ghostMode = 'follow';
  const ghostSampleScratch = {};
  let suppressRouteRecord = false;
  let inRoom = false;
  let survivalMode = false;
  let ironmanMode = 'off';
  const runTelemetry = createRunTelemetry({ startMs: performance.now(), survival: survivalMode });
  let lastEscapeShareUrl = '';
  let escapeShareTimer = 0;
  let wireframe = false;
  let hazardScan = false;
  let inBridge = '';
  let drag;
  let lockAcquiredAt = 0;
  let ignoreNextLockedMouseMove = false;
  let frame = 0;
  let previousTime;
  let lastCut = Number(depthControl.value);

  const bridge = createBridgeView(T, root, draw, cinema);

  const overview = createOverviewScene(T, {
    envMap,
    podMaps,
    stage,
    find,
    currentAxis,
    depthControl,
    fullButton,
    isWireframe: () => wireframe,
    isHazardScan: () => hazardScan,
    isSolvePhase: () => presentation.getPhase() === 'solve',
    onUpdateModeStatus: updateModeStatus,
    onSelectRoom: selectedRoom
  });

  const firstPerson = createFirstPersonController(T, {
    canvas,
    eye,
    chamber,
    hatches,
    interior,
    pipeline,
    audio,
    doors,
    doorwayOverlay,
    doorwayTitle,
    doorwayCodes,
    doorwayEnter,
    thresholdWarning,
    shiftHud,
    shiftClock,
    shiftObjective,
    bootHud,
    lensSplatter,
    trapOverlay,
    trapTitle,
    trapDetail,
    trapReturn,
    escapeOverlay,
    escapeDetail,
    escapeWhiteout,
    reducedMotion,
    finePointer,
    getRoom: () => room,
    setRoom: (nextRoom) => {
      const prevRoom = room;
      room = [...nextRoom];
      if (!suppressRouteRecord) {
        runTelemetry.recordRoomStep(prevRoom, room);
        routeRecorder.recordRoom(room, runTelemetry.snapshot(performance.now()).elapsedMs);
        overview.setCustomRoute(routeRecorder.getRooms());
        syncRouteUi();
      }
    },
    isInRoom: () => inRoom,
    isInBridge: () => Boolean(inBridge),
    isPresenting: () => presentation.isActive(),
    isSurvivalMode: () => survivalMode,
    isIronmanMode: () => ironmanMode !== 'off',
    isIronmanRandomSpawn: () => ironmanMode === 'random',
    onIronmanReset: (spawnRoom) => {
      firstPerson.resetBoots?.();
      chalkStore.clear();
      syncRoomChalkMarks();
      routeRecorder.reset(spawnRoom);
      overview.setCustomRoute(routeRecorder.getRooms());
      runTelemetry.reset({ startMs: performance.now(), survival: survivalMode });
      syncRouteUi();
    },
    onBootThrown: () => runTelemetry.recordBootProbe(),
    onTrapSurvived: () => runTelemetry.recordTrapSurvived(),
    onTrapTriggered: () => runTelemetry.recordTrapDeath(),
    onEscape: ({ room: exitRoom, targetCoord }) => {
      const telemetry = runTelemetry.snapshot(performance.now());
      const routeSummary = summarizeRoute(routeRecorder.getRooms());
      const routeToken = routeRecorder.getSteps().length > 0 ? routeRecorder.encode() : undefined;
      const shareUrl = buildShareUrl(location.href, { room: exitRoom, routeToken, seed: getCubeSeed() });
      const summary = formatEscapeSummary({ room: exitRoom, targetCoord, telemetry, routeSummary, shareUrl });
      if (escapeKicker) escapeKicker.textContent = summary.kicker;
      if (escapeDetail) escapeDetail.textContent = summary.detail;
      if (escapeStats) {
        escapeStats.replaceChildren();
        for (const stat of summary.stats) {
          const item = document.createElement('div');
          const dt = document.createElement('dt');
          const dd = document.createElement('dd');
          dt.textContent = stat.label;
          dd.textContent = stat.value;
          item.append(dt, dd);
          escapeStats.append(item);
        }
      }
      lastEscapeShareUrl = summary.shareUrl;
      if (escapeShare) {
        clearTimeout(escapeShareTimer);
        escapeShare.textContent = 'Copy ?route= link';
        escapeShare.disabled = !lastEscapeShareUrl;
      }
    },
    onInteract: () => activateAt(pointer.set(0, 0)),
    onRoomUpdated: ({ guideOnly = false } = {}) => {
      if (!guideOnly) selectedRoom();
      updateGuide();
      syncTouchControlsUi();
    },
    draw
  });

  const presentation = createPresentationDirector(T, {
    canvas,
    renderer,
    viewer,
    stage,
    root,
    find,
    format,
    pipeline,
    audio,
    bridge,
    chamber,
    overview,
    eye,
    reducedMotion,
    axisControls,
    depthControl,
    currentAxis,
    enterButton,
    playButton,
    getRoom: () => room,
    setRoom: (nextRoom) => {
      room = [...nextRoom];
      if (!suppressRouteRecord) {
        routeRecorder.recordRoom(room);
        overview.setCustomRoute(routeRecorder.getRooms());
        syncRouteUi();
      }
    },
    isInRoom: () => inRoom,
    setMode,
    getInBridge: () => inBridge,
    setBridgeMode,
    setInspectorOpen,
    selectedRoom,
    clearDrag: () => { drag = undefined; },
    draw
  });

  function syncRoomChalkMarks() {
    for (let i = 0; i < 6; i += 1) {
      chamber.setHatchChalkMark?.(i, chalkStore.get(room, i));
    }
  }

  function selectedRoom() {
    overview.highlightSelectedRoom(room);
    syncRoomChalkMarks();
    renderRoomInspector({
      room,
      find,
      codeFields,
      sumFields,
      factorFields,
      coordinateFields,
      hazardStatus,
      doors,
      enterButton,
      inspectorToggle,
      inRoom,
      isBusy: firstPerson.isBusy(),
      chamber,
      trapNames: TRAP_NAMES,
      survivalMode
    });
    if (inRoom && !firstPerson.isBusy()) {
      firstPerson.syncRoomAftermath?.(room);
    }
    draw();
  }

  function updateModeStatus(cellCount = overview.getCellCount()) {
    const status = find('visible');
    status.hidden = inRoom;
    wireButton.hidden = inRoom;
    hazardButton.hidden = inRoom;
    if (quickEnterButton) quickEnterButton.hidden = inRoom || survivalMode;
    status.textContent = format.format(cellCount) + ' / ' + format.format(CAPACITY) + ' rooms';
  }

  function updateGuide() {
    find('guide').textContent = firstPerson.getGuideText();
  }

  const debugHud = createDebugHud({
    find,
    pipeline,
    getTelemetry: () => {
      const b = bridge.getShift();
      const mode = presentation.isActive()
        ? `Tour · ${presentation.getPhase() ?? 'active'}`
        : (inBridge === 'lattice' ? 'Lattice motion' : (inBridge === 'bridge' ? 'Bridge cycle' : (inRoom ? 'First person' : 'Overview')));
      const shiftText = b.showFull ? `${b.shift} / ${b.total}` : `${b.schematicPct}% dock`;
      return { mode, room, shiftText };
    }
  });

  function draw() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function paint(time) {
    frame = 0;
    if (inBridge) {
      const running = bridge.render(time, renderer);
      debugHud.recordFrame(time);
      if (running) draw();
      return;
    }
    const renderedMotion = presentation.isActive() && presentation.playFrame(time);
    const { moving, needsNextFrame } = firstPerson.stepFrame(time, previousTime);
    if (replayPlaying && moving && ghostMode === 'follow') {
      replayPlaying = false;
      replayLastTime = -1;
      syncRouteUi();
    }
    if (replayPlaying && !inBridge && !presentation.isActive()) {
      const dtSec = replayLastTime >= 0 ? Math.min(0.1, Math.max(0, (time - replayLastTime) / 1000)) : 0.01667;
      replayLastTime = time;
      const rooms = routeRecorder.getRooms();
      const stepCount = Math.max(0, rooms.length - 1);
      const res = stepReplayProgress(replayProgress, dtSec, stepCount, REPLAY_SPEEDS[replaySpeedIndex] * 1.25);
      if (res.finished) {
        replayPlaying = false;
        replayLastTime = -1;
      }
      applyReplayAt(res.progress, { moveCamera: ghostMode === 'follow' });
    } else {
      replayLastTime = -1;
      if (inRoom && ghostMode === 'race' && routeRecorder.getRooms().length >= 2) {
        const rooms = routeRecorder.getRooms();
        const timestamps = routeRecorder.getTimestamps();
        const totalMs = timestamps.length > 1 ? Math.max(1, timestamps[timestamps.length - 1] - timestamps[0]) : 1;
        const gSample = sampleGhostTimeline(rooms, timestamps, replayProgress * totalMs, ghostSampleScratch);
        syncInRoomGhost(gSample);
        syncGhostSplitUi(gSample, rooms.length);
      }
    }
    if (!renderedMotion) {
      if (inRoom) {
        chamber.update(time, { animateDust: !reducedMotion.matches });
        const trapFx = (firstPerson.isDeathCam() || firstPerson.isEscaping()) ? firstPerson.getTrapFx() : null;
        renderScene(interior, eye, time, {
          threshold: trapFx ? trapFx.threshold : 0.88,
          bloom: trapFx ? trapFx.bloom : 0.14,
          streak: trapFx ? trapFx.streak : 0.03,
          chromatic: trapFx ? trapFx.chromatic : 0.0011,
          vignette: trapFx ? trapFx.vignette : 0.44,
          grain: reducedMotion.matches ? 0 : 0.024,
          phosphorMix: 0
        });
      } else {
        if (!reducedMotion.matches) overview.overviewDust.rotation.y = time * 0.00001;
        renderScene(overview.scene, overview.camera, time, {
          bloom: 0.38, streak: 0.12, chromatic: 0.0009, vignette: 0.24
        });
      }
    }
    const animateRoom = Boolean(inRoom && !inBridge && !reducedMotion.matches && !document.hidden);
    previousTime = (needsNextFrame || animateRoom || replayPlaying) ? time : undefined;
    debugHud.recordFrame(time);
    if (presentation.isActive() || needsNextFrame || pipeline.isGlitching() || animateRoom || replayPlaying) draw();
  }

  function setSettingsOpen(open) {
    if (!settingsModal || !settingsToggle) return;
    const wasOpen = !settingsModal.hidden;
    if (open && !inspectorModal.hidden) setInspectorOpen(false);
    settingsModal.hidden = !open;
    settingsToggle.setAttribute('aria-expanded', String(open));
    if (open && !wasOpen) {
      firstPerson.releaseLock({ clearResume: true });
      audio.click();
    } else if (!open && wasOpen) {
      audio.click();
    }
  }

  function setInspectorOpen(open) {
    const wasOpen = !inspectorModal.hidden;
    if (open && settingsModal && !settingsModal.hidden) setSettingsOpen(false);
    inspectorModal.hidden = !open;
    inspectorToggle.setAttribute('aria-expanded', String(open));
    if (open) {
      firstPerson.releaseLock({ clearResume: true });
      audio.telemetryBurst();
    } else if (wasOpen) {
      audio.click();
    }
  }

  function setBridgeMode(scope, autoplay = true) {
    if (survivalMode && scope) return;
    inBridge = scope;
    const active = Boolean(scope);
    if (active) {
      replayPlaying = false;
      replayLastTime = -1;
      syncRouteUi();
      firstPerson.cancelRoomStates();
      if (shiftHud) shiftHud.hidden = true;
      setInspectorOpen(false);
      setSettingsOpen(false);
    }
    root.classList.toggle('is-bridge', active);
    const surveyCaptionEl = document.querySelector('[data-survey-caption]');
    if (surveyCaptionEl) surveyCaptionEl.textContent = active ? 'Simulated shift cycle' : 'Starting configuration';
    bridgeButton.setAttribute('aria-pressed', String(scope === 'bridge'));
    motionButton.setAttribute('aria-pressed', String(scope === 'lattice'));
    for (const button of modes) {
      button.setAttribute('aria-pressed', String(!active && button.dataset.mode === (inRoom ? 'first-person' : 'overview')));
    }
    find('bridge-legend').hidden = !active;
    find('bridge-controls').hidden = !active;
    canvas.setAttribute('aria-label', active
      ? (scope === 'lattice' ? 'Cinematic 24-hour megastructure simulation with interactive camera' : 'Interactive 4-stage Bridge docking and exit schematic')
      : inRoom ? 'First-person room with six hatches' : 'Interactive 26 by 26 by 26 room lattice');
    if (active) {
      drag = undefined;
      firstPerson.keys.clear();
      firstPerson.releaseLock({ clearResume: true });
      audio.setEnvironment('overview');
      bridge.setScope(scope === 'lattice');
      if (autoplay) bridge.start();
    } else {
      bridge.pause();
      audio.setEnvironment(inRoom ? 'chamber' : 'overview');
    }
    syncTouchControlsUi();
    draw();
  }

  function setMode(active, pointerType) {
    if (survivalMode && !active) return;
    inRoom = active;
    firstPerson.keys.clear();
    firstPerson.cancelRoomStates();
    if (!active) chamber.hideGhost?.();
    audio.setEnvironment(active ? 'chamber' : 'overview');
    for (const button of modes) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === (active ? 'first-person' : 'overview')));
    }
    find('cut').hidden = active;
    find('survey-overlay').hidden = active;
    find('hatches').hidden = !active;
    find('crosshair').hidden = !active;
    if (!active && shiftHud) shiftHud.hidden = true;
    updateModeStatus();
    canvas.setAttribute('aria-label', active ? 'First-person room with six hatches' : 'Interactive 26 by 26 by 26 room lattice');
    if (active) {
      firstPerson.placeEye();
      eye.rotation.set(.10, 0, 0);
      firstPerson.setLockBlocked(false);
      selectedRoom();
      if (pointerType === 'mouse' || (pointerType === 'keyboard' && finePointer.matches)) {
        firstPerson.requestLookLock('gesture');
      }
    } else {
      firstPerson.releaseLock({ clearResume: true });
      const axis = currentAxis();
      depthControl.value = Math.max(Number(depthControl.value), room[axis]);
      overview.fillLattice();
      syncRouteUi();
    }
    updateGuide();
    syncTouchControlsUi();
    draw();
  }

  function activateAt(point) {
    if (firstPerson.isBusy()) return;
    const camera = inRoom ? eye : overview.camera;
    camera.updateMatrixWorld();
    ray.setFromCamera(point, camera);
    if (inRoom) {
      const hitIndex = firstPerson.pickHatch(ray);
      if (hitIndex >= 0) firstPerson.interactWallHatch(hitIndex);
      else if (firstPerson.hasOpenDoor()) firstPerson.interactOpenDoor();
    } else {
      const picked = overview.pickRoom(ray);
      if (picked) {
        room = picked;
        selectedRoom();
        setInspectorOpen(true);
      }
    }
  }

  const activePointers = new Map();
  let pinchDistance = 0;
  let pinchCenter = null;

  function pairDistance() {
    const pts = [...activePointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  function pairCenter() {
    const pts = [...activePointers.values()];
    if (pts.length < 2) return null;
    return { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
  }

  function clearPointer(pointerId) {
    activePointers.delete(pointerId);
    if (activePointers.size < 2) {
      pinchDistance = 0;
      pinchCenter = null;
    }
  }

  canvas.addEventListener('contextmenu', event => {
    if (!presentation.isActive() && !inRoom) event.preventDefault();
  });
  canvas.addEventListener('dblclick', () => {
    if (presentation.isActive() || inRoom || firstPerson.isBusy()) return;
    if (inBridge) {
      bridge.resetCamera();
    } else {
      overview.recenter();
      draw();
    }
  });
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') {
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activePointers.size === 2) {
        drag = undefined;
        pinchDistance = pairDistance();
        pinchCenter = pairCenter();
        return;
      }
    }
    const allowedButton = inRoom ? event.button === 0 : (event.button === 0 || event.button === 1 || event.button === 2);
    if (presentation.isActive() || firstPerson.isBusy() || firstPerson.pointerLocked() || drag || !allowedButton) return;
    if (event.button === 1) event.preventDefault();
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      distance: 0,
      pan: !inRoom && (event.button === 1 || event.button === 2 || event.shiftKey)
    };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (activePointers.has(event.pointerId)) {
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activePointers.size === 2 && !presentation.isActive() && !inRoom && !firstPerson.isBusy()) {
        const nextDist = pairDistance();
        const nextCenter = pairCenter();
        let updated = false;
        if (pinchDistance > 0 && nextDist > 0) {
          const ratio = nextDist / pinchDistance;
          if (inBridge) bridge.zoomBy(1 / ratio);
          else {
            overview.zoomBy(1 / ratio);
            updated = true;
          }
        }
        if (pinchCenter && nextCenter) {
          const pdx = nextCenter.x - pinchCenter.x;
          const pdy = nextCenter.y - pinchCenter.y;
          if (Math.abs(pdx) > 0.25 || Math.abs(pdy) > 0.25) {
            if (inBridge) bridge.panBy(pdx, pdy, stage.clientHeight);
            else {
              overview.panOrbit(pdx, pdy);
              updated = true;
            }
          }
        }
        if (updated) draw();
        pinchDistance = nextDist;
        pinchCenter = nextCenter;
        return;
      }
    }
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    Object.assign(drag, { x: event.clientX, y: event.clientY, distance: drag.distance + Math.hypot(dx, dy) });
    if (drag.distance < 4) return;
    if (drag.pan) {
      if (inBridge) {
        bridge.panBy(dx, dy, stage.clientHeight);
      } else {
        overview.panOrbit(dx, dy);
        draw();
      }
      return;
    }
    if (inBridge) {
      bridge.orbitBy(-dx * .008, dy * .008);
      return;
    }
    if (inRoom) {
      if ((!firstPerson.isCrossing() || firstPerson.getCrossingStage() === 'inspect') && !firstPerson.isDeathCam()) {
        firstPerson.rotateEye(-dx * .006, -dy * .006);
      }
    } else {
      overview.orbitBy(-dx * .009, dy * .009);
    }
    draw();
  });
  canvas.addEventListener('mousemove', event => {
    if (inBridge || presentation.isActive() || firstPerson.isBusy() || !inRoom || !firstPerson.pointerLocked()) return;
    if (ignoreNextLockedMouseMove) {
      ignoreNextLockedMouseMove = false;
      return;
    }
    if (performance.now() - lockAcquiredAt < 160 || Math.abs(event.movementX) > 180 || Math.abs(event.movementY) > 180) return;
    firstPerson.queueMouseDelta(-event.movementX * .0025, -event.movementY * .0025);
    draw();
  });
  canvas.addEventListener('pointerup', event => {
    clearPointer(event.pointerId);
    if (firstPerson.isBusy()) return;
    if (presentation.isActive() || inBridge) {
      if (drag?.id === event.pointerId) {
        const clicked = (inBridge ? !drag.pan && event.button === 0 : true) && drag.distance < 4;
        drag = undefined;
        if (clicked && viewer.classList.contains('is-fullscreen')) {
          viewer.dispatchEvent(new CustomEvent('cube-fullscreen-tap'));
        }
      }
      return;
    }
    if (firstPerson.pointerLocked()) {
      if (event.button === 0 && inRoom) activateAt(pointer.set(0, 0));
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const clicked = !drag.pan && event.button === 0 && drag.distance < 4;
    drag = undefined;
    if (clicked && viewer.classList.contains('is-fullscreen') && viewer.classList.contains('is-hud-hidden')) {
      viewer.dispatchEvent(new CustomEvent('cube-fullscreen-tap'));
      return;
    }
    if (clicked && !(event.pointerType === 'mouse' && firstPerson.requestLookLock('gesture'))) {
      const rect = canvas.getBoundingClientRect();
      pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
      activateAt(pointer);
    }
  });
  canvas.addEventListener('pointercancel', event => {
    clearPointer(event.pointerId);
    if (drag?.id === event.pointerId) drag = undefined;
  });
  canvas.addEventListener('click', () => {
    if (presentation.isActive() && viewer.classList.contains('is-fullscreen')) {
      viewer.dispatchEvent(new CustomEvent('cube-fullscreen-tap'));
    }
  });
  canvas.addEventListener('lostpointercapture', event => {
    clearPointer(event.pointerId);
    drag = undefined;
  });
  canvas.addEventListener('wheel', event => {
    if (presentation.isActive() || inRoom || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (inBridge) {
      bridge.zoomBy(Math.exp(event.deltaY * .001));
      return;
    }
    overview.zoomBy(Math.exp(event.deltaY * .001));
    draw();
  }, { passive: false });

  const walkKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
  const lookKeys = { ArrowLeft: [.1, 0], ArrowRight: [-.1, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] };
  const panKeyDeltas = {
    ArrowLeft: [36, 0], KeyA: [36, 0],
    ArrowRight: [-36, 0], KeyD: [-36, 0],
    ArrowUp: [0, 36], KeyW: [0, 36],
    ArrowDown: [0, -36], KeyS: [0, -36]
  };
  document.addEventListener('keydown', event => {
    if (!event.target.matches('input, select, textarea, [contenteditable]') &&
        !event.metaKey && !event.ctrlKey && !event.altKey &&
        event.code === 'Backquote' && !event.repeat) {
      event.preventDefault();
      if (debugHud.toggle()) draw();
      return;
    }
    if (presentation.isActive()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        presentation.stop();
        playButton.focus({ preventScroll: true });
      }
      return;
    }
    if (event.key === 'Escape' && settingsModal && !settingsModal.hidden) {
      event.preventDefault();
      setSettingsOpen(false);
      settingsToggle?.focus({ preventScroll: true });
      return;
    }
    if (event.key === 'Escape' && !inspectorModal.hidden) {
      event.preventDefault();
      setInspectorOpen(false);
      inspectorToggle.focus({ preventScroll: true });
      return;
    }
    if (event.key === 'Escape' && scratchpad.isOpen()) {
      event.preventDefault();
      scratchpad.setOpen(false);
      find('scratchpad-toggle')?.focus({ preventScroll: true });
      return;
    }
    if (event.key === 'Escape' && firstPerson.pointerLocked()) {
      event.preventDefault();
      firstPerson.releaseLock({ clearResume: true });
      return;
    }
    if (event.target.matches('input, select, textarea, [contenteditable]') ||
        (event.target !== document.body && !root.contains(event.target)) ||
        event.metaKey || event.ctrlKey) return;
    if (!event.altKey && event.code === 'KeyN' && !event.repeat && !inBridge) {
      event.preventDefault();
      scratchpad.toggle();
      draw();
      return;
    }
    if (event.code === 'AltLeft' || event.code === 'AltRight') {
      if (inRoom && !inBridge) {
        firstPerson.keys.add(event.code);
        event.preventDefault();
        draw();
      }
      return;
    }
    if (event.altKey) return;
    if (inBridge || !inRoom) {
      if (event.code === 'KeyR' && !event.repeat) {
        event.preventDefault();
        if (inBridge) {
          bridge.resetCamera();
        } else {
          overview.recenter();
          draw();
        }
        return;
      }
      const delta = panKeyDeltas[event.code];
      if (delta) {
        event.preventDefault();
        if (inBridge) bridge.panBy(delta[0], delta[1], stage.clientHeight);
        else {
          overview.panOrbit(delta[0], delta[1]);
          draw();
        }
      }
      return;
    }
    if (firstPerson.isDeathCam() || firstPerson.isVoidFallen()) {
      if ((event.code === 'KeyR' || event.code === 'Enter') && !event.repeat) {
        event.preventDefault();
        firstPerson.returnFromTrap();
      }
      return;
    }
    if (firstPerson.isCrossing()) {
      const stageName = firstPerson.getCrossingStage();
      if (stageName === 'inspect') {
        if (lookKeys[event.code]) {
          const [yaw, pitch] = lookKeys[event.code];
          firstPerson.rotateEye(yaw, pitch);
        } else if (event.code === 'KeyA' || event.code === 'KeyD') {
          firstPerson.keys.add(event.code);
        } else if ((event.code === 'KeyE' || event.code === 'Enter') && !event.repeat) {
          firstPerson.proceedCrossing();
        } else if ((event.code === 'KeyQ' || event.code === 'Escape' || event.code === 'Backspace') && !event.repeat) {
          firstPerson.abortCrossing();
        } else {
          return;
        }
        event.preventDefault();
        draw();
      } else if (stageName === 'open' && (event.code === 'Escape' || event.code === 'KeyQ') && !event.repeat) {
        firstPerson.abortCrossing();
        event.preventDefault();
      } else if (stageName === 'enter' && walkKeys.includes(event.code)) {
        firstPerson.keys.add(event.code);
      }
      return;
    }
    if (event.code === 'KeyQ' && !event.repeat && firstPerson.isClimbing?.()) {
      firstPerson.dismountClimb?.();
      event.preventDefault();
      draw();
      return;
    }
    if (walkKeys.includes(event.code) || event.code === 'ShiftLeft' || event.code === 'ShiftRight'
        || event.code === 'KeyQ' || event.code === 'KeyV') {
      firstPerson.keys.add(event.code);
    } else if (event.code === 'Space') {
      firstPerson.keys.add('Space');
      if (!event.repeat) firstPerson.onClimbKeyDown?.();
    } else if (event.code === 'KeyC') {
      if (!event.repeat) firstPerson.onPostureKeyDown(performance.now());
    } else if (lookKeys[event.code]) {
      const [yaw, pitch] = lookKeys[event.code];
      firstPerson.rotateEye(yaw, pitch);
    } else if (event.code === 'KeyE' && !event.repeat) {
      activateAt(pointer.set(0, 0));
    } else if (event.code === 'KeyF' && !event.repeat) {
      firstPerson.throwBoot();
    } else if (event.code === 'KeyG' && !event.repeat) {
      firstPerson.throwWarmProbe?.();
    } else if (event.code === 'KeyK' && !event.repeat && !firstPerson.isBusy()) {
      eye.updateMatrixWorld();
      ray.setFromCamera(pointer.set(0, 0), eye);
      let hatchIndex = firstPerson.pickHatch(ray);
      if (hatchIndex < 0) hatchIndex = firstPerson.getOpenDoorHatchIndex?.() ?? -1;
      firstPerson.knockBulkhead?.(hatchIndex);
    } else if (event.code === 'KeyM' && !event.repeat && !firstPerson.isBusy()) {
      eye.updateMatrixWorld();
      ray.setFromCamera(pointer.set(0, 0), eye);
      let hatchIndex = firstPerson.pickHatch(ray);
      if (hatchIndex < 0) hatchIndex = firstPerson.getOpenDoorHatchIndex?.() ?? -1;
      if (hatchIndex >= 0) {
        const nextMark = chalkStore.cycle(room, hatchIndex);
        chamber.setHatchChalkMark?.(hatchIndex, nextMark);
        audio.click();
        firstPerson.showTransientNotice?.('Hatch chalk: ' + (nextMark ?? 'CLEAR'));
      }
    } else {
      return;
    }
    event.preventDefault();
    draw();
  });
  document.addEventListener('keyup', event => {
    firstPerson.keys.delete(event.code);
    if (event.code === 'KeyC') {
      firstPerson.onPostureKeyUp(performance.now());
      draw();
    }
  });
  window.addEventListener('gamepadconnected', () => {
    if (inRoom) draw();
  });

  document.addEventListener('pointerlockchange', () => {
    firstPerson.clearLockRequest();
    drag = undefined;
    firstPerson.keys.clear();
    if (firstPerson.pointerLocked()) {
      lockAcquiredAt = performance.now();
      ignoreNextLockedMouseMove = true;
    } else {
      ignoreNextLockedMouseMove = false;
    }
    if (firstPerson.pointerLocked() && (inBridge || !inRoom || firstPerson.isDeathCam() || firstPerson.isEscaping() || firstPerson.isVoidFallen() || firstPerson.isWindowBlurred() || !document.hasFocus())) {
      document.exitPointerLock();
    }
    firstPerson.restoreLookLock();
    updateGuide();
  });
  document.addEventListener('pointerlockerror', firstPerson.lockError);
  finePointer.addEventListener('change', updateGuide);
  window.addEventListener('blur', () => {
    firstPerson.setWindowBlurred(true);
    firstPerson.keys.clear();
    if (firstPerson.pointerLocked()) {
      firstPerson.setResumeLockOnFocus(inRoom);
      document.exitPointerLock();
    }
  });
  window.addEventListener('focus', () => {
    firstPerson.setWindowBlurred(false);
    firstPerson.restoreLookLock();
  });

  function setSurvivalMode(active) {
    survivalMode = Boolean(active);
    if (survivalToggle) {
      survivalToggle.setAttribute('aria-pressed', String(survivalMode));
      survivalToggle.textContent = survivalMode ? 'Survival: On' : 'Survival';
    }
    viewer.classList.toggle('is-survival', survivalMode);
    if (modes[0]) modes[0].disabled = survivalMode;
    bridgeButton.disabled = survivalMode;
    motionButton.disabled = survivalMode;
    hazardButton.disabled = survivalMode;
    playButton.disabled = survivalMode;
    if (survivalMode) {
      if (presentation.isActive()) presentation.stop();
      if (inBridge) setBridgeMode('');
      if (hazardScan) {
        hazardScan = false;
        hazardButton.setAttribute('aria-pressed', 'false');
        overview.fillLattice();
      }
      if (!inRoom) setMode(true);
      setSettingsOpen(false);
      firstPerson.resetBoots?.();
      firstPerson.clearTrapAftermath?.();
      routeRecorder.reset(room);
      overview.setCustomRoute(routeRecorder.getRooms());
      syncRouteUi();
    }
    runTelemetry.reset({ startMs: performance.now(), survival: survivalMode });
    syncTrapSandboxUi();
    selectedRoom();
    firstPerson.refreshThresholdBanner?.();
    audio.click();
    draw();
  }

  function cycleIronmanMode() {
    ironmanMode = ironmanMode === 'off' ? 'film' : (ironmanMode === 'film' ? 'random' : 'off');
    if (ironmanToggle) {
      const enabled = ironmanMode !== 'off';
      ironmanToggle.setAttribute('aria-pressed', String(enabled));
      ironmanToggle.textContent = ironmanMode === 'film'
        ? 'Ironman: (13,19,16)'
        : (ironmanMode === 'random' ? 'Ironman: Random' : 'Ironman');
    }
    syncTrapSandboxUi();
    audio.click();
  }

  function syncTrapSandboxUi() {
    const blocked = Boolean(survivalMode || ironmanMode !== 'off');
    if (sandboxSelect) sandboxSelect.disabled = blocked;
    if (sandboxEnter) sandboxEnter.disabled = blocked;
    if (sandboxTrigger) sandboxTrigger.disabled = blocked;
    if (sandboxNote) sandboxNote.hidden = !blocked;
  }

  function resetTouchStick() {
    activeTouchStickId = null;
    firstPerson.setTouchMove?.(0, 0);
    if (touchKnob) touchKnob.style.transform = '';
  }

  function syncTouchControlsUi() {
    if (touchToggle) {
      const label = touchControlsPref === 'on' ? 'On' : (touchControlsPref === 'off' ? 'Off' : 'Auto');
      touchToggle.textContent = `Touch HUD: ${label}`;
      touchToggle.setAttribute('aria-pressed', String(touchControlsPref === 'on'));
    }
    if (!touchControls) return;
    const allowedPref = touchControlsPref === 'on' || (touchControlsPref === 'auto' && coarsePointer.matches);
    const show = Boolean(
      allowedPref
      && inRoom
      && !inBridge
      && !presentation.isActive()
      && !firstPerson.isDeathCam()
      && !firstPerson.isEscaping()
      && !firstPerson.isVoidFallen()
    );
    touchControls.hidden = !show;
    if (!show) resetTouchStick();
  }

  function updateTouchStickFromEvent(event) {
    if (!touchStick) return;
    const rect = touchStick.getBoundingClientRect();
    const maxRadius = Math.max(20, rect.width * 0.42);
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    computeThumbstickAxes(dx, dy, maxRadius, 0.16, touchAxesScratch);
    if (touchKnob) {
      touchKnob.style.transform = `translate(${touchAxesScratch.knobX.toFixed(1)}px, ${touchAxesScratch.knobY.toFixed(1)}px)`;
    }
    firstPerson.setTouchMove?.(touchAxesScratch.x, touchAxesScratch.y);
  }

  function syncExitModeUi() {
    if (!exitModeToggle) return;
    const canon = getExitMode() === 'canon';
    exitModeToggle.setAttribute('aria-pressed', String(canon));
    exitModeToggle.textContent = canon ? 'Exits: Canon 1-Exit' : 'Exits: 6-Exit Patrol';
  }

  function toggleExitMode() {
    const next = getExitMode() === 'canon' ? 'patrol' : 'canon';
    setExitMode(next);
    overview.setExitMode?.(next);
    bridge.setExitMode?.(next);
    selectedRoom();
    firstPerson.refreshThresholdBanner?.();
    syncExitModeUi();
    audio.click();
    draw();
  }

  function syncSeedUi() {
    const activeSeed = getCubeSeed();
    if (seedInput) seedInput.value = activeSeed ?? '';
    if (seedReset) seedReset.disabled = !activeSeed;
    if (seedStatus) {
      if (activeSeed) {
        const spawn = seededSpawnRoom(activeSeed);
        seedStatus.textContent = `Active seed: ${activeSeed} · Spawn (${spawn.join(', ')})`;
        seedStatus.hidden = false;
      } else {
        seedStatus.textContent = '';
        seedStatus.hidden = true;
      }
    }
  }

  function applyCubeSeed(rawSeed) {
    const activeSeed = setCubeSeed(rawSeed);
    room = seededSpawnRoom();
    routeRecorder.reset(room);
    chalkStore.clear();
    syncRoomChalkMarks();
    firstPerson.cancelRoomStates();
    firstPerson.resetBoots?.();
    firstPerson.clearTrapAftermath?.();
    runTelemetry.reset({ startMs: performance.now(), survival: survivalMode });
    overview.rebuildSolvePath?.();
    overview.setCustomRoute(routeRecorder.getRooms());
    overview.fillLattice();
    selectedRoom();
    syncRouteUi();
    syncSeedUi();
    try {
      const nextUrl = new URL(location.href);
      if (activeSeed) nextUrl.searchParams.set('seed', activeSeed);
      else nextUrl.searchParams.delete('seed');
      history.replaceState(null, '', nextUrl.toString());
    } catch {}
    if (inRoom) {
      firstPerson.placeEye();
      eye.rotation.set(0.10, 0, 0);
      firstPerson.refreshThresholdBanner?.();
    }
    audio.click();
    draw();
  }

  function launchTrapSandbox(triggerNow = false) {
    if (survivalMode || ironmanMode !== 'off' || !sandboxSelect) return;
    const target = findTrapRoom(sandboxSelect.value, room);
    if (!target) return;
    if (presentation.isActive()) presentation.stop();
    if (inBridge) setBridgeMode('');
    setSettingsOpen(false);
    setInspectorOpen(false);
    room = [...target];
    setMode(true, triggerNow ? undefined : 'keyboard');
    if (triggerNow) {
      firstPerson.triggerActiveTrap?.(performance.now());
    }
    stage.scrollIntoView({ block: 'nearest' });
    draw();
  }

  for (const button of modes) {
    button.addEventListener('click', event => {
      const active = button.dataset.mode === 'first-person';
      if (inBridge) setBridgeMode('');
      if (active !== inRoom) setMode(active, event.pointerType || 'keyboard');
    });
  }
  bridgeButton.addEventListener('click', () => setBridgeMode(inBridge === 'bridge' ? '' : 'bridge'));
  motionButton.addEventListener('click', () => setBridgeMode(inBridge === 'lattice' ? '' : 'lattice'));
  settingsToggle?.addEventListener('click', () => setSettingsOpen(Boolean(settingsModal?.hidden)));
  settingsClose?.addEventListener('click', () => {
    setSettingsOpen(false);
    settingsToggle?.focus({ preventScroll: true });
  });
  settingsModal?.addEventListener('click', event => {
    if (event.target === settingsModal) setSettingsOpen(false);
  });
  find('fullscreen')?.addEventListener('click', () => setSettingsOpen(false));
  inspectorToggle.addEventListener('click', () => setInspectorOpen(inspectorModal.hidden));
  inspectorClose.addEventListener('click', () => {
    setInspectorOpen(false);
    inspectorToggle.focus({ preventScroll: true });
  });
  inspectorModal.addEventListener('click', event => {
    if (event.target === inspectorModal) setInspectorOpen(false);
  });
  enterButton.addEventListener('click', event => {
    setInspectorOpen(false);
    setMode(!inRoom, event.pointerType || 'keyboard');
    modes[Number(inRoom)].focus({ preventScroll: true });
    stage.scrollIntoView({ block: 'nearest' });
  });
  quickEnterButton?.addEventListener('click', event => {
    if (survivalMode || inRoom) return;
    setInspectorOpen(false);
    setSettingsOpen(false);
    setMode(true, event.pointerType || 'keyboard');
    modes[1].focus({ preventScroll: true });
    stage.scrollIntoView({ block: 'nearest' });
  });
  for (const input of axisControls) {
    input.addEventListener('change', () => {
      audio.click();
      if (Number(depthControl.value) < SIDE) {
        const targetDepth = room[currentAxis()];
        depthControl.value = targetDepth;
        if (targetDepth !== SIDE) lastCut = targetDepth;
      }
      overview.fillLattice();
      syncRouteUi();
    });
  }
  depthControl.addEventListener('input', () => {
    if (Number(depthControl.value) !== SIDE) lastCut = Number(depthControl.value);
    overview.fillLattice();
    syncRouteUi();
  });
  fullButton.addEventListener('click', () => {
    audio.click();
    depthControl.value = Number(depthControl.value) === SIDE ? lastCut : SIDE;
    overview.fillLattice();
    syncRouteUi();
  });
  for (const [index, button] of doors.entries()) {
    button.addEventListener('click', event => {
      if (event.detail > 0) button.blur();
      firstPerson.crossHatch(index);
    });
  }
  wireButton.addEventListener('click', () => {
    wireframe = !wireframe;
    wireButton.setAttribute('aria-pressed', String(wireframe));
    audio.click();
    overview.refreshWireframe();
    draw();
  });
  hazardButton.addEventListener('click', () => {
    if (survivalMode) return;
    hazardScan = !hazardScan;
    hazardButton.setAttribute('aria-pressed', String(hazardScan));
    audio.click();
    overview.fillLattice();
    syncRouteUi();
  });
  trapReturn.addEventListener('click', firstPerson.returnFromTrap);
  escapeShare?.addEventListener('click', () => {
    if (!lastEscapeShareUrl) return;
    try { history.replaceState(null, '', lastEscapeShareUrl); } catch {}
    navigator.clipboard?.writeText(lastEscapeShareUrl).catch(() => {});
    audio.click();
    escapeShare.textContent = 'Copied ?route= link';
    clearTimeout(escapeShareTimer);
    escapeShareTimer = setTimeout(() => {
      escapeShare.textContent = 'Copy ?route= link';
    }, 1800);
  });
  escapeReturn.addEventListener('click', () => {
    firstPerson.cancelRoomStates();
    room = seededSpawnRoom();
    firstPerson.resetBoots?.();
    firstPerson.clearTrapAftermath?.();
    chalkStore.clear();
    syncRoomChalkMarks();
    runTelemetry.reset({ startMs: performance.now(), survival: survivalMode });
    routeRecorder.reset(room);
    overview.setCustomRoute(routeRecorder.getRooms());
    syncRouteUi();
    firstPerson.placeEye();
    eye.rotation.set(0.08, 0, 0);
    selectedRoom();
    updateGuide();
    syncTouchControlsUi();
    draw();
  });
  doorwayEnter.addEventListener('click', firstPerson.proceedCrossing);
  doorwayAbort.addEventListener('click', firstPerson.abortCrossing);
  playButton.addEventListener('click', () => {
    if (survivalMode) return;
    setSettingsOpen(false);
    if (presentation.isActive()) presentation.stop();
    else {
      replayPlaying = false;
      replayLastTime = -1;
      syncRouteUi();
      presentation.start();
    }
  });

  function syncRouteUi() {
    if (!routeToggle || !routePanel) return;
    const rooms = routeRecorder.getRooms();
    const summary = summarizeRoute(rooms);
    const hasSteps = summary.stepCount > 0;
    routeToggle.textContent = hasSteps ? 'Route (' + summary.stepCount + ')' : 'Route';
    if (routeSummary) {
      routeSummary.textContent = !hasSteps
        ? 'No steps recorded · move between rooms in First person or import JSON'
        : summary.stepCount + (summary.stepCount === 1 ? ' step' : ' steps')
          + ' · (' + summary.start.join(', ') + ') → (' + summary.end.join(', ') + ') · '
          + summary.trappedCount + (summary.trappedCount === 1 ? ' trap' : ' traps')
          + (summary.reachesExitDock ? ' · Exit dock' : '');
    }
    if (routePlay) {
      routePlay.disabled = !hasSteps;
      routePlay.textContent = replayPlaying ? '⏸' : '▶';
      routePlay.setAttribute('aria-label', replayPlaying ? 'Pause route replay' : 'Replay route');
    }
    if (routePrev) routePrev.disabled = !hasSteps;
    if (routeNext) routeNext.disabled = !hasSteps;
    if (routeScrubber) {
      routeScrubber.disabled = !hasSteps;
      routeScrubber.value = String(Math.round(replayProgress * 1000));
    }
    if (routeExport) routeExport.disabled = !hasSteps;
    if (routeClear) routeClear.disabled = !hasSteps;
    if (routeSpeed) {
      const rate = REPLAY_SPEEDS[replaySpeedIndex];
      routeSpeed.textContent = rate + '×';
      routeSpeed.setAttribute('aria-label', 'Replay speed: ' + rate + '×');
    }
    if (routeStep) {
      const sampled = sampleRouteAt(rooms, replayProgress);
      const stepIdx = !hasSteps || !sampled
        ? 0
        : (sampled.localT >= 0.999 ? sampled.stepIndex + 1 : sampled.stepIndex);
      const displayCoord = !sampled
        ? room
        : (sampled.localT >= 0.999 ? sampled.nextRoom : sampled.room);
      routeStep.textContent = stepIdx + ' / ' + summary.stepCount + ' · (' + displayCoord.join(', ') + ')';
    }
  }

  function syncInRoomGhost(ghostSample) {
    if (!inRoom || !ghostSample || routeRecorder.getRooms().length < 2) {
      chamber.hideGhost?.();
      return;
    }
    const baseFloorY = -INTERIOR_SIZE_FEET / 2 + 0.02;
    const gRoom = ghostSample.room;
    if (gRoom[0] === room[0] && gRoom[1] === room[1] && gRoom[2] === room[2]) {
      chamber.setGhostPose?.({
        x: ghostSample.x,
        y: baseFloorY + ghostSample.y,
        z: ghostSample.z,
        yaw: ghostSample.yaw,
        posture: ghostSample.posture,
        phase: ghostSample.phase,
        visible: true
      });
      return;
    }
    const adj = firstPerson.getVisibleAdjacentRoom?.();
    if (adj && gRoom[0] === adj.room[0] && gRoom[1] === adj.room[1] && gRoom[2] === adj.room[2]) {
      chamber.setGhostPose?.({
        x: adj.offsetX + ghostSample.x,
        y: baseFloorY + adj.offsetY + ghostSample.y,
        z: adj.offsetZ + ghostSample.z,
        yaw: ghostSample.yaw,
        posture: ghostSample.posture,
        phase: ghostSample.phase,
        visible: true
      });
      return;
    }
    chamber.hideGhost?.();
  }

  function syncGhostSplitUi(ghostSample, roomCount) {
    if (!routeSplit) return;
    if (ghostMode !== 'race' || !ghostSample || roomCount < 2) {
      routeSplit.hidden = true;
      return;
    }
    const playerMs = runTelemetry.snapshot(performance.now()).elapsedMs;
    const split = formatSplitDelta(playerMs, ghostSample.elapsedMs);
    routeSplit.hidden = false;
    routeSplit.dataset.ahead = String(split.ahead);
    routeSplit.textContent = 'Split ' + split.text;
  }

  function applyReplayAt(progress, { moveCamera = ghostMode === 'follow' } = {}) {
    replayProgress = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
    const rooms = routeRecorder.getRooms();
    if (rooms.length < 2) {
      overview.setCustomRouteGhost(null);
      chamber.hideGhost?.();
      if (routeSplit) routeSplit.hidden = true;
      syncRouteUi();
      return;
    }
    const sample = sampleRouteAt(rooms, replayProgress);
    const timestamps = routeRecorder.getTimestamps();
    const totalMs = timestamps.length > 1 ? Math.max(1, timestamps[timestamps.length - 1] - timestamps[0]) : 1;
    const ghostSample = sampleGhostTimeline(rooms, timestamps, replayProgress * totalMs, ghostSampleScratch);
    overview.setCustomRouteGhost(sample.room, sample.nextRoom, sample.localT);
    syncInRoomGhost(ghostSample);
    syncGhostSplitUi(ghostSample, rooms.length);
    const targetRoom = sample.localT >= 0.999 ? sample.nextRoom : sample.room;
    const stepIdx = sample.localT >= 0.999 ? sample.stepIndex + 1 : sample.stepIndex;
    if (moveCamera && stepIdx !== replayLastStep) {
      replayLastStep = stepIdx;
      suppressRouteRecord = true;
      room = [...targetRoom];
      if (inRoom) {
        firstPerson.cancelRoomStates();
        firstPerson.placeEye();
        const fromWorld = roomCenterFeet(sample.room);
        const toWorld = roomCenterFeet(sample.nextRoom);
        const dx = toWorld[0] - fromWorld[0];
        const dy = toWorld[1] - fromWorld[1];
        const dz = toWorld[2] - fromWorld[2];
        if (dx * dx + dz * dz > 1e-6) {
          eye.rotation.set(0.06, Math.atan2(-dx, -dz), 0);
        } else if (Math.abs(dy) > 1e-6) {
          eye.rotation.set(dy > 0 ? 0.52 : -0.52, eye.rotation.y, 0);
        }
      }
      selectedRoom();
      updateGuide();
      suppressRouteRecord = false;
    }
    syncRouteUi();
    draw();
  }

  routeToggle?.addEventListener('click', () => {
    const nextOpen = routePanel.hidden;
    setSettingsOpen(false);
    routePanel.hidden = !nextOpen;
    routeToggle.setAttribute('aria-expanded', String(nextOpen));
    audio.click();
    if (routeStatus) routeStatus.textContent = '';
    syncRouteUi();
  });

  routeClose?.addEventListener('click', () => {
    routePanel.hidden = true;
    routeToggle.setAttribute('aria-expanded', 'false');
    audio.click();
  });

  routePlay?.addEventListener('click', () => {
    const rooms = routeRecorder.getRooms();
    if (rooms.length < 2) return;
    if (replayProgress >= 1) {
      replayProgress = 0;
      replayLastStep = -1;
    }
    replayPlaying = !replayPlaying;
    replayLastTime = -1;
    audio.click();
    if (routeStatus) routeStatus.textContent = replayPlaying ? 'Replaying…' : 'Paused';
    applyReplayAt(replayProgress);
  });

  routePrev?.addEventListener('click', () => {
    const rooms = routeRecorder.getRooms();
    const stepCount = rooms.length - 1;
    if (stepCount <= 0) return;
    replayPlaying = false;
    replayLastTime = -1;
    replayLastStep = -1;
    const sampled = sampleRouteAt(rooms, replayProgress);
    const curStep = sampled.localT >= 0.999 ? sampled.stepIndex + 1 : sampled.stepIndex;
    const prevStep = Math.max(0, curStep - 1);
    audio.click();
    if (routeStatus) routeStatus.textContent = '';
    applyReplayAt(prevStep / stepCount);
  });

  routeNext?.addEventListener('click', () => {
    const rooms = routeRecorder.getRooms();
    const stepCount = rooms.length - 1;
    if (stepCount <= 0) return;
    replayPlaying = false;
    replayLastTime = -1;
    replayLastStep = -1;
    const sampled = sampleRouteAt(rooms, replayProgress);
    const curStep = sampled.localT >= 0.999 ? sampled.stepIndex + 1 : sampled.stepIndex;
    const nextStep = Math.min(stepCount, curStep + 1);
    audio.click();
    if (routeStatus) routeStatus.textContent = '';
    applyReplayAt(nextStep / stepCount);
  });

  routeSpeed?.addEventListener('click', () => {
    replaySpeedIndex = (replaySpeedIndex + 1) % REPLAY_SPEEDS.length;
    audio.click();
    syncRouteUi();
  });

  routeGhostMode?.addEventListener('click', () => {
    ghostMode = ghostMode === 'follow' ? 'race' : 'follow';
    routeGhostMode.textContent = ghostMode === 'race' ? 'Ghost: Race' : 'Ghost: Follow';
    audio.click();
    applyReplayAt(replayProgress, { moveCamera: false });
  });

  routeScrubber?.addEventListener('input', () => {
    replayPlaying = false;
    replayLastTime = -1;
    if (routeStatus) routeStatus.textContent = '';
    applyReplayAt(Number(routeScrubber.value) / 1000);
  });

  routeExport?.addEventListener('click', () => {
    const json = routeRecorder.exportJson({
      label: 'Cube route',
      chalkMarks: chalkStore.exportEntries()
    });
    if (!json) return;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cube-route.json';
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    audio.click();
    if (routeStatus) routeStatus.textContent = 'Exported cube-route.json';
  });

  routeImport?.addEventListener('click', () => {
    audio.click();
    routeFile?.click();
  });

  routeFile?.addEventListener('change', async () => {
    const file = routeFile.files?.[0];
    routeFile.value = '';
    if (!file) return;
    const text = await file.text();
    const imported = importRouteJson(text);
    if (!imported) {
      if (routeStatus) routeStatus.textContent = 'Invalid route JSON file';
      return;
    }
    replayPlaying = false;
    replayLastTime = -1;
    replayLastStep = -1;
    chalkStore.loadEntries(imported.chalkMarks ?? []);
    syncRoomChalkMarks();
    routeRecorder.loadRooms(imported.rooms, imported.timestamps ?? null);
    overview.setCustomRoute(imported.rooms);
    if (routeStatus) {
      routeStatus.textContent = 'Imported ' + imported.steps.length + '-step route'
        + (imported.label ? ' (' + imported.label + ')' : '');
    }
    applyReplayAt(0);
  });

  routeClear?.addEventListener('click', () => {
    replayPlaying = false;
    replayLastTime = -1;
    replayLastStep = -1;
    replayProgress = 0;
    routeRecorder.reset(room);
    overview.setCustomRoute(routeRecorder.getRooms());
    overview.setCustomRouteGhost(null);
    chamber.hideGhost?.();
    if (routeSplit) routeSplit.hidden = true;
    audio.click();
    if (routeStatus) routeStatus.textContent = 'Route cleared';
    syncRouteUi();
    draw();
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
    overview.updateOrbit();
    draw();
  }).observe(stage);

  setupBezelControls({ pipeline, audio, draw });

  let copyLinkTimer = 0;
  copyLinkButton?.addEventListener('click', () => {
    const phase = presentation.getPhase();
    const view = presentation.isActive()
      ? (phase === 'solve' ? 'solve' : (phase === 'survey' || phase === 'approach' || phase === 'interior' || !phase ? 'presentation' : 'movement'))
      : (inBridge === 'lattice' ? 'motion' : (inBridge === 'bridge' ? 'bridge' : (inRoom ? 'fp' : 'overview')));
    const shift = view === 'motion' ? bridge.getShift().shift : undefined;
    const routeToken = routeRecorder.getSteps().length > 0 ? routeRecorder.encode() : undefined;
    const shareUrl = buildShareUrl(location.href, {
      room,
      cut: { axis: currentAxis(), depth: Number(depthControl.value) },
      view,
      shift,
      routeToken,
      seed: getCubeSeed()
    });
    try { history.replaceState(null, '', shareUrl); } catch {}
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    audio.click();
    copyLinkButton.textContent = 'Link copied';
    clearTimeout(copyLinkTimer);
    copyLinkTimer = setTimeout(() => {
      copyLinkButton.textContent = 'Copy link';
    }, 1600);
  });

  if (initialUrl.route) {
    routeRecorder.loadRooms(initialUrl.route.rooms);
    overview.setCustomRoute(initialUrl.route.rooms);
  }
  if (initialUrl.cut) {
    axisControls[initialUrl.cut.axis].checked = true;
    depthControl.value = String(initialUrl.cut.depth);
    if (initialUrl.cut.depth < SIDE) lastCut = initialUrl.cut.depth;
  }

  survivalToggle?.addEventListener('click', () => setSurvivalMode(!survivalMode));
  ironmanToggle?.addEventListener('click', cycleIronmanMode);
  exitModeToggle?.addEventListener('click', toggleExitMode);
  syncExitModeUi();
  touchToggle?.addEventListener('click', () => {
    touchControlsPref = touchControlsPref === 'auto' ? 'on' : (touchControlsPref === 'on' ? 'off' : 'auto');
    syncTouchControlsUi();
    audio.click();
  });
  coarsePointer.addEventListener('change', syncTouchControlsUi);
  touchStick?.addEventListener('pointerdown', (event) => {
    event.stopPropagation();
    event.preventDefault();
    activeTouchStickId = event.pointerId;
    touchStick.setPointerCapture?.(event.pointerId);
    updateTouchStickFromEvent(event);
  });
  touchStick?.addEventListener('pointermove', (event) => {
    if (event.pointerId !== activeTouchStickId) return;
    event.stopPropagation();
    event.preventDefault();
    updateTouchStickFromEvent(event);
  });
  touchStick?.addEventListener('pointerup', (event) => {
    if (event.pointerId !== activeTouchStickId) return;
    event.stopPropagation();
    touchStick.releasePointerCapture?.(event.pointerId);
    resetTouchStick();
  });
  touchStick?.addEventListener('pointercancel', (event) => {
    if (event.pointerId !== activeTouchStickId) return;
    event.stopPropagation();
    resetTouchStick();
  });
  root.querySelector('.touch-actions')?.addEventListener('pointerdown', (event) => event.stopPropagation());
  touchInteract?.addEventListener('click', () => { activateAt(pointer.set(0, 0)); draw(); });
  touchCrouch?.addEventListener('pointerdown', (event) => {
    event.stopPropagation();
    firstPerson.onPostureKeyDown?.(performance.now());
  });
  touchCrouch?.addEventListener('pointerup', () => firstPerson.onPostureKeyUp?.(performance.now()));
  touchCrouch?.addEventListener('pointercancel', () => firstPerson.onPostureKeyUp?.(performance.now()));
  touchBoot?.addEventListener('click', () => firstPerson.throwBoot?.());
  touchFlare?.addEventListener('click', () => firstPerson.throwWarmProbe?.());
  syncTouchControlsUi();
  seedApply?.addEventListener('click', () => applyCubeSeed(seedInput?.value ?? ''));
  seedDaily?.addEventListener('click', () => applyCubeSeed(dailyCubeSeed()));
  seedReset?.addEventListener('click', () => applyCubeSeed(null));
  seedInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      applyCubeSeed(seedInput.value);
    }
  });
  syncSeedUi();
  if (sandboxSelect) {
    for (const trapType of TRAP_TYPES) {
      const opt = document.createElement('option');
      opt.value = trapType;
      opt.textContent = `${TRAP_NAMES[trapType]} (${TRAP_SENSORS[trapType]})`;
      sandboxSelect.append(opt);
    }
  }
  sandboxEnter?.addEventListener('click', () => launchTrapSandbox(false));
  sandboxTrigger?.addEventListener('click', () => launchTrapSandbox(true));
  syncTrapSandboxUi();
  const scratchpad = setupScratchpad({
    find,
    audio,
    onOpen: () => {
      setSettingsOpen(false);
      firstPerson.releaseLock({ clearResume: true });
    }
  });

  overview.fillLattice();
  syncRouteUi();
  find('survey-overlay').hidden = false;
  wireButton.disabled = false;
  hazardButton.disabled = false;
  playButton.disabled = false;
  bridgeButton.disabled = false;
  motionButton.disabled = false;

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && inRoom && !inBridge && !reducedMotion.matches) draw();
  });

  if (initialUrl.view === 'fp') setMode(true);
  else if (initialUrl.view === 'bridge') setBridgeMode('bridge');
  else if (initialUrl.view === 'motion') {
    setBridgeMode('lattice', initialUrl.shift === null);
    if (initialUrl.shift !== null) bridge.seek(initialUrl.shift);
  } else if (initialUrl.view === 'presentation') presentation.start();
  else if (initialUrl.view === 'solve') presentation.start(INSPECTION_END);
  else if (initialUrl.view === 'movement') presentation.start(SOLVE_END);
}
