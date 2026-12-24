import { CYCLE_SHIFTS } from './bridge-cycle.mjs';
import { getSharedLatticeMotion, queryChamberVeinState } from './lattice-motion.mjs';
import {
  ROOM_SIZE_FEET, exitBridgeCoordinate, formatFactorization,
  neighbor, roomCenterFeet, roomCodes, roomHazard
} from './lattice.mjs';
import { FERRO_STAGE_Z, LOOM_STAGE_Z, TRAP_CUTSCENE_TIMING, VORTEX_IMPALE_TIMES, computeFerroHoverY, computeSentinelSpherePos } from './traps.mjs';
import {
  ABORT_MS, BREATH_EXHAUST_NOISE, BREATH_HOLD_MAX_SEC, BREATH_HOLD_NOISE_SCALE,
  CLIMB_SPEED_FEET_PER_SECOND, DOOR_CLOSE_MS, DOOR_OPEN_ANGLE, DUCT_ENTRY_ALONG, ENTER_MS, FLOOR_EYE_Y,
  FLOOR_FALL_RADIUS, HATCH_CLOSE_DURATION_SEC, HATCH_OPEN_DURATION_SEC, HATCH_PASS_LATERAL_LIMIT,
  HATCH_QUIET_CLOSE_DURATION_SEC, HATCH_QUIET_OPEN_DURATION_SEC, INTERIOR_HALF, OPEN_MS, PEEK_MAX_ALONG,
  ROOM_HALF, SOUND_TRAP_TRIGGER_DB, THRESHOLD_EYE_Y, WALK_SPEED_FEET_PER_SECOND, WALL_CLEARANCE_FEET,
  applyDeadzone, canPassHatchAperture, classifyNoiseFloor, computeCeilingClimbPosition,
  computeHatchNoise, computeHeartbeatCadence, computeMovementNoise, doesPlayerNoiseTriggerSoundTrap,
  effectiveSpeedScale, hatchFacePosition, pickNearestWallRungAnchor, resolveEyeTargetY,
  resolvePostureHold, resolvePostureTap, stepBreathHold,
  stepPlayerFloorFall, stepVerticalClimb
} from './first-person/movement.mjs';
import {
  BOOT_PICKUP_RADIUS, WALL_KNOCK_NOISE, classifyWallKnockEcho, computeBootImpactNoise,
  createBootInventory, createWarmProbeInventory, doesBootTriggerTrap, doesTrapDestroyBoot,
  resolveFootstepBarefoot, stepBootPhysics
} from './first-person/boot-probe.mjs';
import {
  SENSOR_LABELS, SHIFT_CYCLE_REAL_SECONDS, SHIFT_LURCH_DURATION_SEC,
  SHIFT_WARNING_WINDOW_SECONDS, TRAP_NAMES, TRAP_TELL_INITIAL_DELAY_SEC,
  TRAP_TELL_INTERVAL_SEC, computeDeathStagePosition, computeEscapeProgress,
  computeFirstPersonTrapBeat, computeInertialLurchOffset, computeLiveShiftState,
  computePreShiftTellIntensity, createTrapAftermathStore, evaluateHatchShearHazard,
  isBridgeExitDocked, isInHatchCrawlspace, resolveOccupiedRoomShift, resolveRespawnRoom
} from './first-person/survival.mjs';

export * from './first-person/movement.mjs';
export * from './first-person/boot-probe.mjs';
export * from './first-person/survival.mjs';

export function createFirstPersonController(T, {
  canvas, eye, chamber, hatches, interior, pipeline, audio,
  doors, doorwayOverlay, doorwayTitle, doorwayCodes, doorwayEnter,
  thresholdWarning, shiftHud = null, shiftClock = null, shiftObjective = null, bootHud = null,
  lensSplatter = null,
  trapOverlay, trapTitle, trapDetail, trapReturn,
  escapeOverlay, escapeDetail, escapeWhiteout = null, reducedMotion, finePointer,
  getRoom, setRoom, isInRoom, isInBridge, isPresenting, isSurvivalMode = () => false,
  isIronmanMode = () => false, isIronmanRandomSpawn = () => false, onIronmanReset = () => {},
  onBootThrown = () => {}, onTrapSurvived = () => {}, onTrapTriggered = () => {}, onEscape = () => {},
  onInteract, onRoomUpdated, draw
}) {
  const safeAnchor = new T.Vector3();
  const movement = new T.Vector3();
  const forward = new T.Vector3();
  const appliedLeanVec = new T.Vector3();
  const worldUp = new T.Vector3(0, 1, 0);
  const scratchPosA = new T.Vector3();
  const scratchPosB = new T.Vector3();
  const scratchTarget = new T.Vector3();
  // Camera.lookAt aims -Z toward the target; Object3D.lookAt aims +Z (180° reversed).
  const scratchProbe = new T.Camera();
  scratchProbe.rotation.order = 'YXZ';
  const trapFx = { threshold: 0.80, bloom: 0.30, streak: 0.10, chromatic: 0.0022, vignette: 0.48 };
  const bootInventory = createBootInventory();
  const warmProbes = createWarmProbeInventory();
  const boot = {
    active: false,
    slot: null,
    warm: false,
    probed: false,
    inAdjacent: false,
    probeMessage: '',
    age: 0,
    x: 0, y: 0, z: 0,
    vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0,
    wx: 0, wy: 0, wz: 0
  };
  const bootDoorCtx = { dirX: 0, dirY: 0, dirZ: 0, doorAOpen: false, doorBOpen: false, isVoid: false };
  const bootStepResult = { bounced: false, impactSpeed: 0, hitDoor: false, enteredAdjacent: false, expired: false, warm: false };
  const floorFallResult = { y: 0, vy: 0, landed: false, voidLost: false };
  const climbPosScratch = { x: 0, z: 0 };
  const keys = new Set();
  const supportsLock = typeof canvas.requestPointerLock === 'function';
  const pointerLocked = () => document.pointerLockElement === canvas;

  let lastSafeRoom = [...getRoom()];
  let crossing = null;
  let openDoor = null;
  let doorClosing = null;
  let deathCam = null;
  let escapeCam = null;
  let floorFall = null;
  let trapArmed = false;
  let walkDistance = 0;
  let posture = 'stand';
  let currentEyeY = FLOOR_EYE_Y;
  let cKeyDown = false;
  let cKeyDownAt = 0;
  let cKeyHandled = false;
  let targetLean = 0;
  let currentLean = 0;
  let pendingMouseX = 0;
  let pendingMouseY = 0;
  let touchMoveF = 0;
  let touchMoveR = 0;
  let currentNoiseLevel = 0.04;
  let noiseImpulse = 0;
  let breathStamina = BREATH_HOLD_MAX_SEC;
  let breathExhausted = false;
  let breathWasHolding = false;
  let heartbeatElapsed = 0;
  let lastBootHudKey = '';
  const moveNoiseScratch = { posture: 'stand', running: false, moving: false, barefoot: false, inDuct: false, climbing: false };
  const breathInputScratch = { holding: false, staminaSec: BREATH_HOLD_MAX_SEC, exhausted: false, dtSec: 0 };
  const breathScratch = { staminaSec: BREATH_HOLD_MAX_SEC, exhausted: false, active: false, gasped: false };
  const noiseFloorScratch = { level: 0, tier: 'quiet', bars: '▁' };
  const heartbeatScratch = { active: false, intervalSec: 0, intensity: 0 };
  const wallKnockScratch = { surface: 'chamber', decaySec: 0.42, resonance: 0.6, notice: '', alertsAdjacentSoundTrap: false };
  let prevPadButton0 = false;
  let prevPadButton1 = false;
  let lockRequest;
  let lockBlocked = false;
  let resumeLockOnFocus = false;
  let windowBlurred = false;
  const shiftStateScratch = {};
  const latticeMotion = getSharedLatticeMotion();
  const veinStateScratch = { nextCoord: [0, 0, 0], shiftDelta: [0, 0, 0] };
  const adjVeinScratch = { nextCoord: [0, 0, 0], shiftDelta: [0, 0, 0] };
  const shiftResolveScratch = { nextRoom: [0, 0, 0], shiftDelta: [0, 0, 0] };
  const spatialPosScratch = { x: 0, y: 0, z: 0 };
  const sweepDirScratch = { x: 0.85, y: 0, z: 0.52 };
  const visibleAdjScratch = { room: null, offsetX: 0, offsetY: 0, offsetZ: 0 };
  let preShiftTellIntensity = 0;
  let brownoutRemaining = 0;
  let lastAudioEnv = 'overview';
  const shiftLurch = {
    remaining: 0,
    duration: SHIFT_LURCH_DURATION_SEC,
    lurchX: 0,
    lurchY: 0,
    lurchZ: 0,
    appliedX: 0,
    appliedY: 0,
    appliedZ: 0
  };
  const shiftLurchOut = { dx: 0, dy: 0, dz: 0, roll: 0, pitch: 0 };
  const fpBeatScratch = {
    pitch: 0, yaw: 0, roll: 0, offsetY: 0, shakeAmp: 0,
    bloom: 0.18, streak: 0.04, chromatic: 0.0012, vignette: 0.44
  };
  const aftermathStore = createTrapAftermathStore();
  let shiftRealElapsed = 0;
  let footstepCounter = 0;
  let lastShiftIndex = -1;
  let shiftJoltRemaining = 0;
  let lastShiftTickTime = -1;
  let lastShiftHudKey = '';
  let shiftHudTimer = 0;
  let trapTellElapsed = 0;
  let nextTrapTellAt = TRAP_TELL_INITIAL_DELAY_SEC;

  function clearShiftHudTimer() {
    if (shiftHudTimer) {
      clearTimeout(shiftHudTimer);
      shiftHudTimer = 0;
    }
  }

  function clearShiftLurch() {
    eye.position.x -= shiftLurch.appliedX;
    eye.position.y -= shiftLurch.appliedY;
    eye.position.z -= shiftLurch.appliedZ;
    shiftLurch.remaining = 0;
    shiftLurch.lurchX = 0;
    shiftLurch.lurchY = 0;
    shiftLurch.lurchZ = 0;
    shiftLurch.appliedX = 0;
    shiftLurch.appliedY = 0;
    shiftLurch.appliedZ = 0;
  }

  function syncAudioEnv(env) {
    if (env === lastAudioEnv) return;
    lastAudioEnv = env;
    audio.setEnvironment(env);
  }

  function scheduleShiftHudTick() {
    clearShiftHudTimer();
    if (!reducedMotion.matches) return;
    if (!shiftHud || !isInRoom() || isInBridge() || isPresenting() || deathCam) return;
    shiftHudTimer = setTimeout(() => {
      shiftHudTimer = 0;
      if (!isInRoom() || isInBridge() || isPresenting() || deathCam) return;
      draw();
    }, 1000);
  }

  function formatSimClock(totalMinutes) {
    const hours = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    return (hours < 10 ? '0' : '') + hours + ':' + (mins < 10 ? '0' : '') + mins;
  }

  function syncShiftHud(state) {
    if (!shiftHud) return;
    const veinState = queryChamberVeinState(latticeMotion, getRoom(), state.shiftIndex, veinStateScratch);
    const hudKey = state.shiftIndex + ':' + state.secondsToNextShift + ':' + (state.docked ? '1' : '0')
      + ':' + (state.warning ? '1' : '0') + ':' + veinState.veinId + ':' + (veinState.willShiftNext ? '1' : '0');
    shiftHud.hidden = false;
    if (hudKey === lastShiftHudKey) return;
    lastShiftHudKey = hudKey;
    shiftHud.dataset.warning = state.warning ? 'true' : 'false';
    shiftHud.dataset.docked = state.docked ? 'true' : 'false';
    shiftHud.dataset.vein = veinState.veinKind;
    shiftHud.dataset.shifting = veinState.willShiftNext ? 'true' : 'false';
    if (shiftClock) {
      const veinLabel = veinState.willShiftNext
        ? ' · VEIN #' + (veinState.veinId + 1) + ' SHIFTING'
        : (veinState.inVein ? ' · VEIN #' + (veinState.veinId + 1) : '');
      shiftClock.textContent = 'SHIFT ' + state.shiftIndex + '/' + CYCLE_SHIFTS
        + ' · ' + formatSimClock(state.simMinutes)
        + ' · NEXT ' + (state.secondsToNextShift < 10 ? '0' : '') + state.secondsToNextShift + 's'
        + veinLabel;
    }
    if (shiftObjective) {
      if (state.docked && state.dockedExit) {
        const c = state.dockedExit.inner;
        shiftObjective.textContent = 'BRIDGE DOCKED (' + state.dockedExit.id + ') AT (' + c[0] + ', ' + c[1] + ', ' + c[2] + ') — REACH & ESCAPE';
      } else {
        shiftObjective.textContent = 'NEXT DOCK ' + state.nextDockExit.id + ' IN ' + state.shiftsUntilDock
          + (state.shiftsUntilDock === 1 ? ' SHIFT' : ' SHIFTS');
      }
    }
  }

  function updateThresholdBanner(hazard) {
    if (isSurvivalMode() || !isInRoom() || !trapArmed || crossing || deathCam || !hazard.trapped) {
      thresholdWarning.hidden = true;
      return;
    }
    thresholdWarning.textContent = 'Threshold safe · ' + TRAP_NAMES[hazard.trapType] + ' armed ahead — walking in triggers trap';
    thresholdWarning.hidden = false;
  }

  function getGuideText() {
    if (!isInRoom()) {
      return 'Drag to orbit. Right-drag or WASD/arrows to pan. Scroll to zoom. R to recenter.';
    }
    if (escapeCam) {
      return 'Escaped into outer containment. Click Return to starting room to continue.';
    }
    if (floorFall?.finished) {
      return 'Fell into the outer shell void. Press R or click Return to safe room to continue.';
    }
    if (deathCam) {
      return 'Trap triggered. Press R or click Return to safe room to continue.';
    }
    if (crossing?.stage === 'inspect') {
      return crossing.isVoid
        ? 'Peeking into the 15.5 ft outer shell void. Drag, arrows, or A/D to look/lean. Press Q to close.'
        : 'Inspect stamped threshold numbers. Drag, arrows, or A/D to peek/lean. Press E to enter or Q to close.';
    }
    if (crossing) {
      return crossing.stage === 'abort'
        ? 'Closing bulkhead hatch and stepping back…'
        : 'Unlatching bulkhead hatch and traversing into adjacent chamber…';
    }
    if (pointerLocked()) {
      return 'Mouse look. WASD walk. Shift run/hold breath. C crouch/crawl. Q/V peek. F boot. G flare. K knock. M mark. E hatch. Esc releases.';
    }
    if (supportsLock && finePointer.matches && !lockBlocked) {
      return 'Click scene to lock mouse, or drag/arrows look. WASD walk, Shift run/breath, C crouch/crawl, Q/V peek, F boot, G flare, K knock, M mark, E hatch.';
    }
    return 'Drag/arrows look. WASD walk. Shift run/breath. C crouch/crawl. Q/V peek. F boot. G flare. K knock. M mark. Aim & E or click a hatch.';
  }

  function updateGuide() {
    onRoomUpdated({ guideOnly: true });
  }

  function placeEye(entryDir = null) {
    clearShiftLurch();
    const room = getRoom();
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
    posture = 'stand';
    currentEyeY = FLOOR_EYE_Y;
    targetLean = 0;
    currentLean = 0;
    appliedLeanVec.set(0, 0, 0);
    trapTellElapsed = 0;
    nextTrapTellAt = TRAP_TELL_INITIAL_DELAY_SEC;
    currentNoiseLevel = 0.04;
    noiseImpulse = 0;
    breathStamina = BREATH_HOLD_MAX_SEC;
    breathExhausted = false;
    breathWasHolding = false;
    heartbeatElapsed = 0;
    lastBootHudKey = '';
    syncAudioEnv('chamber');
    updateThresholdBanner(hazard);
    if (isInRoom()) {
      const shiftState = computeLiveShiftState(shiftRealElapsed, SHIFT_CYCLE_REAL_SECONDS, shiftStateScratch);
      if (lastShiftIndex < 0) lastShiftIndex = shiftState.rawShift;
      syncShiftHud(shiftState);
      scheduleShiftHudTick();
    }
    syncFloorBootMesh();
    syncBootHud();
  }

  function bootBadgeText(status) {
    if (status === 'carried') return 'OK';
    if (status === 'thrown') return 'AIR';
    if (status === 'floor') return 'FLOOR';
    return 'LOST';
  }

  function syncBootHud() {
    if (!bootHud) return;
    if (!isInRoom() || isInBridge() || isPresenting() || deathCam || escapeCam) {
      bootHud.hidden = true;
      lastBootHudKey = '';
      return;
    }
    const snap = bootInventory.snapshot();
    classifyNoiseFloor(Math.max(currentNoiseLevel, noiseImpulse), SOUND_TRAP_TRIGGER_DB, noiseFloorScratch);
    const breathTag = breathWasHolding ? ' · HOLD' : (breathExhausted ? ' · GASP' : '');
    const hudKey = snap.carried + '|' + snap.left + '|' + snap.right + '|' + warmProbes.remaining()
      + '|' + noiseFloorScratch.tier + '|' + noiseFloorScratch.bars + '|'
      + (breathWasHolding ? 'H' : breathExhausted ? 'G' : '');
    if (hudKey === lastBootHudKey && !bootHud.hidden) return;
    lastBootHudKey = hudKey;
    bootHud.hidden = false;
    bootHud.dataset.count = String(snap.carried);
    bootHud.dataset.noise = noiseFloorScratch.tier;
    bootHud.textContent = 'BOOTS ' + snap.carried + '/2 · L:' + bootBadgeText(snap.left) + ' R:' + bootBadgeText(snap.right)
      + ' · FLARES ' + warmProbes.remaining() + '/' + warmProbes.max()
      + ' · DB ' + noiseFloorScratch.bars + breathTag;
  }

  function syncFloorBootMesh() {
    if (boot.active) return;
    const resting = bootInventory.getFloorBootInRoom(getRoom());
    if (resting) {
      chamber.setThrownBootPose?.(resting.x, resting.y, resting.z, resting.rx, resting.ry, resting.rz, true);
    } else {
      chamber.hideThrownBoot?.();
    }
  }

  function settleInFlightBoot(lostInVoid = false) {
    if (!boot.slot) {
      boot.active = false;
      boot.warm = false;
      chamber.setThrownBootWarm?.(false);
      syncFloorBootMesh();
      syncBootHud();
      return;
    }
    const slot = boot.slot;
    boot.slot = null;
    boot.active = false;
    if (lostInVoid) {
      bootInventory.loseBoot(slot);
      thresholdWarning.textContent = 'Boot lost in outer-shell void (' + bootInventory.carriedCount() + '/2 left)';
      thresholdWarning.hidden = false;
    } else if (boot.inAdjacent && openDoor && !openDoor.isVoid) {
      const lx = boot.x - openDoor.offsetX;
      const ly = Math.max(-INTERIOR_HALF + 0.25, boot.y - (openDoor.offsetY || 0));
      const lz = boot.z - openDoor.offsetZ;
      bootInventory.landOnFloor(slot, {
        room: openDoor.nextRoom,
        x: lx,
        y: ly,
        z: lz,
        rx: boot.rx,
        ry: boot.ry,
        rz: boot.rz
      });
    } else {
      bootInventory.landOnFloor(slot, {
        room: getRoom(),
        x: boot.x,
        y: Math.max(-INTERIOR_HALF + 0.25, boot.y),
        z: boot.z,
        rx: boot.rx,
        ry: boot.ry,
        rz: boot.rz
      });
    }
    syncFloorBootMesh();
    syncBootHud();
  }

  function cancelRoomStates() {
    clearShiftHudTimer();
    clearShiftLurch();
    preShiftTellIntensity = 0;
    brownoutRemaining = 0;
    chamber.setPreShiftTell?.(0, 0, false);
    chamber.updateDynamicLighting?.({ reducedMotion: true });
    pipeline.setExposureScale?.(1);
    shiftJoltRemaining = 0;
    lastShiftTickTime = -1;
    lastShiftHudKey = '';
    trapTellElapsed = 0;
    nextTrapTellAt = TRAP_TELL_INITIAL_DELAY_SEC;
    currentNoiseLevel = 0.04;
    noiseImpulse = 0;
    breathStamina = BREATH_HOLD_MAX_SEC;
    breathExhausted = false;
    breathWasHolding = false;
    heartbeatElapsed = 0;
    lastBootHudKey = '';
    if (!isInRoom()) {
      shiftRealElapsed = 0;
      lastShiftIndex = -1;
    }
    if (shiftHud) shiftHud.hidden = true;
    crossing = null;
    openDoor = null;
    doorClosing = null;
    deathCam = null;
    escapeCam = null;
    floorFall = null;
    trapArmed = false;
    posture = 'stand';
    currentEyeY = FLOOR_EYE_Y;
    cKeyDown = false;
    cKeyHandled = false;
    targetLean = 0;
    currentLean = 0;
    appliedLeanVec.set(0, 0, 0);
    pendingMouseX = 0;
    pendingMouseY = 0;
    touchMoveF = 0;
    touchMoveR = 0;
    currentNoiseLevel = 0.04;
    noiseImpulse = 0;
    breathStamina = BREATH_HOLD_MAX_SEC;
    breathExhausted = false;
    breathWasHolding = false;
    heartbeatElapsed = 0;
    lastBootHudKey = '';
    eye.rotation.z = 0;
    thresholdWarning.hidden = true;
    doorwayOverlay.hidden = true;
    trapOverlay.hidden = true;
    escapeOverlay.hidden = true;
    if (lensSplatter) {
      lensSplatter.hidden = true;
      lensSplatter.style.opacity = '0';
      lensSplatter.style.setProperty('--drip', '0px');
    }
    if (escapeWhiteout) {
      escapeWhiteout.hidden = true;
      escapeWhiteout.style.opacity = '0';
    }
    chamber.clearAdjacent();
    chamber.resetAllDoors();
    chamber.hideFallen();
    boot.active = false;
    boot.slot = null;
    boot.warm = false;
    chamber.setThrownBootWarm?.(false);
    boot.probed = false;
    boot.inAdjacent = false;
    boot.probeMessage = '';
    chamber.hideThrownBoot?.();
    walkDistance = 0;
    footstepCounter = 0;
    syncBootHud();
    syncAudioEnv(isInRoom() ? 'chamber' : 'overview');
  }

  function clearThrownBoot() {
    if (boot.active && boot.slot) {
      settleInFlightBoot(boot.y < -20 || boot.y > 20);
    } else {
      boot.active = false;
      boot.slot = null;
      syncFloorBootMesh();
      syncBootHud();
    }
    boot.probed = false;
    boot.inAdjacent = false;
    boot.probeMessage = '';
  }

  function throwBoot() {
    if (!isInRoom() || isPresenting() || crossing || deathCam || escapeCam || floorFall) return false;
    if (boot.active && boot.slot) {
      settleInFlightBoot(boot.y < -20 || boot.y > 20);
    }
    const slot = bootInventory.consumeThrow();
    if (!slot) {
      audio.click?.();
      thresholdWarning.textContent = 'No boots left · retrieve a boot from the floor';
      thresholdWarning.hidden = false;
      syncBootHud();
      draw();
      return false;
    }
    const speed = 19.0;
    const fx = -Math.sin(eye.rotation.y) * Math.cos(eye.rotation.x);
    const fy = Math.sin(eye.rotation.x);
    const fz = -Math.cos(eye.rotation.y) * Math.cos(eye.rotation.x);
    const rx = Math.cos(eye.rotation.y);
    const rz = -Math.sin(eye.rotation.y);

    boot.active = true;
    boot.slot = slot;
    boot.warm = false;
    boot.probed = false;
    boot.inAdjacent = false;
    boot.probeMessage = '';
    boot.age = 0;
    boot.x = eye.position.x + fx * 0.45 + rx * 0.24;
    boot.y = eye.position.y - 0.25 + fy * 0.30;
    boot.z = eye.position.z + fz * 0.45 + rz * 0.24;
    boot.vx = fx * speed;
    boot.vy = fy * speed + 3.2;
    boot.vz = fz * speed;
    boot.rx = 0.2;
    boot.ry = eye.rotation.y;
    boot.rz = 0.1;
    boot.wx = -8.5;
    boot.wy = 3.2;
    boot.wz = 4.5;
    chamber.setThrownBootWarm?.(false);
    chamber.setThrownBootPose?.(boot.x, boot.y, boot.z, boot.rx, boot.ry, boot.rz, true);
    audio.bootThrow?.();
    onBootThrown();
    syncBootHud();
    draw();
    return true;
  }

  function throwWarmProbe() {
    if (!isInRoom() || isPresenting() || crossing || deathCam || escapeCam || floorFall) return false;
    if (boot.active && boot.slot) {
      settleInFlightBoot(boot.y < -20 || boot.y > 20);
    }
    if (!warmProbes.consume()) {
      audio.click?.();
      thresholdWarning.textContent = 'No warm probes left (0/' + warmProbes.max() + ')';
      thresholdWarning.hidden = false;
      syncBootHud();
      draw();
      return false;
    }
    const speed = 19.0;
    const fx = -Math.sin(eye.rotation.y) * Math.cos(eye.rotation.x);
    const fy = Math.sin(eye.rotation.x);
    const fz = -Math.cos(eye.rotation.y) * Math.cos(eye.rotation.x);
    const rx = Math.cos(eye.rotation.y);
    const rz = -Math.sin(eye.rotation.y);

    boot.active = true;
    boot.slot = null;
    boot.warm = true;
    boot.probed = false;
    boot.inAdjacent = false;
    boot.probeMessage = '';
    boot.age = 0;
    boot.x = eye.position.x + fx * 0.45 + rx * 0.24;
    boot.y = eye.position.y - 0.25 + fy * 0.30;
    boot.z = eye.position.z + fz * 0.45 + rz * 0.24;
    boot.vx = fx * speed;
    boot.vy = fy * speed + 3.2;
    boot.vz = fz * speed;
    boot.rx = 0.2;
    boot.ry = eye.rotation.y;
    boot.rz = 0.1;
    boot.wx = -8.5;
    boot.wy = 3.2;
    boot.wz = 4.5;
    chamber.setThrownBootWarm?.(true);
    chamber.setThrownBootPose?.(boot.x, boot.y, boot.z, boot.rx, boot.ry, boot.rz, true);
    audio.bootThrow?.();
    onBootThrown();
    syncBootHud();
    draw();
    return true;
  }

  function knockBulkhead(hatchIndex = -1) {
    if (!isInRoom() || isPresenting() || crossing || deathCam || escapeCam || floorFall) return null;
    let idx = Number.isInteger(hatchIndex) && hatchIndex >= 0 && hatchIndex <= 5 ? hatchIndex : -1;
    if (idx < 0 && openDoor) {
      idx = openDoor.hatchIndex;
    } else if (idx < 0) {
      const fx = -Math.sin(eye.rotation.y) * Math.cos(eye.rotation.x);
      const fy = Math.sin(eye.rotation.x);
      const fz = -Math.cos(eye.rotation.y) * Math.cos(eye.rotation.x);
      let bestDot = -Infinity;
      idx = 0;
      for (let i = 0; i < 6; i++) {
        hatchFacePosition(i, 1, spatialPosScratch);
        const dot = fx * spatialPosScratch.x + fy * spatialPosScratch.y + fz * spatialPosScratch.z;
        if (dot > bestDot) {
          bestDot = dot;
          idx = i;
        }
      }
    }

    const room = getRoom();
    const nextRoom = neighbor(room, idx);
    const isVoid = !nextRoom;
    const targetCoord = nextRoom ?? room.map((v, i) => (i === Math.floor(idx / 2) ? v + (idx % 2 ? 1 : -1) : v));
    const bridgeCoord = isVoid ? exitBridgeCoordinate(room) : null;
    const isBridgeExit = Boolean(isVoid && bridgeCoord && targetCoord.every((v, i) => v === bridgeCoord[i]));
    const shiftState = isBridgeExit
      ? computeLiveShiftState(shiftRealElapsed, SHIFT_CYCLE_REAL_SECONDS, shiftStateScratch)
      : null;
    const isDockedBridge = Boolean(isBridgeExit && isBridgeExitDocked(room, shiftState));
    const adjHazard = nextRoom ? roomHazard(nextRoom) : null;
    const doorOpen = Boolean(openDoor && openDoor.hatchIndex === idx && openDoor.doorAState === 'open' && openDoor.doorBState === 'open');

    classifyWallKnockEcho({
      isVoid,
      isDockedBridge,
      adjacentTrapped: Boolean(adjHazard?.trapped),
      adjacentSensorType: adjHazard?.sensorType ?? null,
      doorOpen
    }, wallKnockScratch);

    hatchFacePosition(idx, INTERIOR_HALF, spatialPosScratch);
    audio.wallKnock?.(wallKnockScratch.surface, spatialPosScratch);
    noiseImpulse = Math.max(noiseImpulse, WALL_KNOCK_NOISE);

    if (trapArmed && eye.position.distanceTo(safeAnchor) > 2.15 && roomHazard(room).sensorType === 'sound') {
      triggerRoomTrap(performance.now());
    } else if (wallKnockScratch.alertsAdjacentSoundTrap && openDoor && openDoor.hatchIndex === idx) {
      onTrapSurvived();
      chamber.triggerAdjacentTrap?.(performance.now());
      if (!isIronmanMode() && openDoor.nextRoom) {
        aftermathStore.record(openDoor.nextRoom, {
          trapType: adjHazard.trapType,
          x: 0,
          z: 0,
          yaw: 0,
          fallen: false
        });
      }
      spatialPosScratch.x = openDoor.offsetX;
      spatialPosScratch.y = openDoor.offsetY || 0;
      spatialPosScratch.z = openDoor.offsetZ;
      audio.trapSequence?.(adjHazard.trapType, spatialPosScratch);
      thresholdWarning.textContent = 'Knock baited ' + TRAP_NAMES[adjHazard.trapType] + ' (Sound) in adjacent chamber!';
      thresholdWarning.hidden = false;
    } else {
      thresholdWarning.textContent = wallKnockScratch.notice;
      thresholdWarning.hidden = false;
    }

    syncBootHud();
    draw();
    return { ...wallKnockScratch, hatchIndex: idx };
  }

  function commitCrossing() {
    const c = crossing;
    const prevRoom = getRoom();
    crossing = null;
    if (!roomHazard(prevRoom).trapped) lastSafeRoom = [...prevRoom];
    else onTrapSurvived();
    setRoom(c.nextRoom);
    eye.position.sub(c.offset);
    eye.rotation.setFromQuaternion(eye.quaternion, 'YXZ');
    eye.rotation.z = 0;
    posture = 'stand';
    currentEyeY = eye.position.y;
    targetLean = 0;
    currentLean = 0;
    appliedLeanVec.set(0, 0, 0);
    chamber.clearAdjacent();
    chamber.resetAllDoors();
    const hazard = roomHazard(c.nextRoom);
    safeAnchor.copy(eye.position);
    trapArmed = hazard.trapped;
    doorClosing = { hatchIndex: c.entryHatch, startTime: performance.now(), duration: DOOR_CLOSE_MS };
    clearThrownBoot();
    syncFloorBootMesh();
    syncBootHud();
    trapTellElapsed = 0;
    nextTrapTellAt = TRAP_TELL_INITIAL_DELAY_SEC;
    currentNoiseLevel = 0.04;
    noiseImpulse = 0;
    breathStamina = BREATH_HOLD_MAX_SEC;
    breathExhausted = false;
    breathWasHolding = false;
    heartbeatElapsed = 0;
    lastBootHudKey = '';
    syncAudioEnv('chamber');
    onRoomUpdated();
    updateThresholdBanner(hazard);
  }

  function formatTrapReturnLabel() {
    if (isIronmanMode()) {
      return isIronmanRandomSpawn()
        ? 'Ironman reset · random safe room'
        : 'Ironman reset · return to (13, 19, 16)';
    }
    return lastSafeRoom && !roomHazard(lastSafeRoom).trapped
      ? 'Return to safe room (' + lastSafeRoom.join(', ') + ')'
      : 'Reset to threshold';
  }

  function triggerHatchShear(now, shearInfo) {
    openDoor = null;
    crossing = null;
    floorFall = null;
    trapArmed = false;
    keys.clear();
    thresholdWarning.hidden = true;
    doorwayOverlay.hidden = true;
    chamber.clearAdjacent();
    chamber.resetAllDoors();
    if (pointerLocked()) document.exitPointerLock();
    onTrapTriggered();

    trapTitle.textContent = 'Hatch shear bisection';
    if (shearInfo?.reason === 'bridge-depart') {
      trapDetail.textContent = 'Bridge departed while straddling the outer-shell hatch at shift 0.';
    } else if (shearInfo?.reason === 'adjacent-shifted') {
      trapDetail.textContent = 'Adjacent vein chamber sheared across the open crawlspace at shift 0.';
    } else if (shearInfo?.reason === 'room-shifted') {
      trapDetail.textContent = 'Occupied vein chamber sheared away across the open crawlspace at shift 0.';
    } else {
      trapDetail.textContent = 'Opposing vein chambers sheared across the open crawlspace at shift 0.';
    }
    trapReturn.textContent = formatTrapReturnLabel();

    const instantOverlay = reducedMotion.matches;
    const staged = computeDeathStagePosition(eye.position.x, eye.position.z);
    if (!isIronmanMode() && hazard.trapped) {
      aftermathStore.record(room, {
        trapType: hazard.trapType,
        x: staged.x,
        z: staged.z,
        yaw: eye.rotation.y,
        fallen: true
      });
    }
    chamber.setTrapTarget?.(staged.x, staged.z, eye.rotation.y);
    trapOverlay.hidden = !instantOverlay;
    chamber.hideFallen();
    chamber.showFallen(staged.x, staged.z, eye.rotation.y);
    chamber.updateFallenPose('fallen', instantOverlay ? 1.4 : 0.2, 'hatch-shear');
    pipeline.triggerGlitch?.(0.95);
    if (typeof audio.hatchShear === 'function') audio.hatchShear();
    else audio.alarm();
    deathCam = {
      startTime: now - (instantOverlay ? 0 : TRAP_CUTSCENE_TIMING.TELEGRAPH_END * 1000),
      trapType: 'hatch-shear',
      originX: eye.position.x,
      originY: eye.position.y,
      originZ: eye.position.z,
      stageX: staged.x,
      stageZ: staged.z,
      originYaw: eye.rotation.y,
      originPitch: eye.rotation.x,
      baseAngle: eye.rotation.y + Math.PI * 0.24,
      reduced: instantOverlay,
      cutGlitchFired: true,
      crushGlitchFired: true,
      overlayShown: instantOverlay
    };
    onRoomUpdated();
  }

  function triggerRoomTrap(now) {
    const room = getRoom();
    const hazard = roomHazard(room);
    openDoor = null;
    trapArmed = false;
    keys.clear();
    thresholdWarning.hidden = true;
    if (pointerLocked()) document.exitPointerLock();
    chamber.hideFallen();
    chamber.triggerTrap(now);
    onTrapTriggered();
    const triggerAxis = hazard.axes.find(a => a.primePower);
    const sensorText = hazard.sensorType ? ' · ' + (SENSOR_LABELS[hazard.sensorType] ?? hazard.sensorType) : '';
    trapTitle.textContent = TRAP_NAMES[hazard.trapType] + ' triggered';
    trapDetail.textContent = 'Room (' + room.join(', ') + ') · Code ' + triggerAxis.code
      + ' (' + formatFactorization(triggerAxis) + ')' + sensorText;
    trapReturn.textContent = formatTrapReturnLabel();
    const instantOverlay = reducedMotion.matches;
    const stagedRaw = computeDeathStagePosition(eye.position.x, eye.position.z);
    const isCenteredGrapple = hazard.trapType === 'pendulum-scythes'
      || hazard.trapType === 'chain-hooks'
      || hazard.trapType === 'shrapnel-vortex'
      || hazard.trapType === 'needle-loom'
      || hazard.trapType === 'floor-maw'
      || hazard.trapType === 'steam-autoclave'
      || hazard.trapType === 'induction-furnace'
      || hazard.trapType === 'flamethrower'
      || hazard.trapType === 'acid-spray'
      || hazard.trapType === 'laser-grid'
      || hazard.trapType === 'sonic-shatter'
      || hazard.trapType === 'wall-press'
      || hazard.trapType === 'flood-chamber'
      || hazard.trapType === 'sentinel-sphere'
      || hazard.trapType === 'abyss-drop';
    const staged = hazard.trapType === 'needle-loom'
      ? { x: 0, z: LOOM_STAGE_Z }
      : hazard.trapType === 'ferrofluid-orb'
        ? { x: 0, z: FERRO_STAGE_Z }
        : hazard.trapType === 'gamma-pulse'
          ? { x: 4.6, z: 4.6 }
          : isCenteredGrapple
            ? { x: 0, z: 0 }
            : stagedRaw;
    const stageYaw = hazard.trapType === 'gamma-pulse'
      ? Math.atan2(-4.6, -4.6)
      : (isCenteredGrapple || hazard.trapType === 'ferrofluid-orb') ? 0 : eye.rotation.y;
    if (!isIronmanMode() && hazard.trapped) {
      aftermathStore.record(room, {
        trapType: hazard.trapType,
        x: staged.x,
        z: staged.z,
        yaw: stageYaw,
        fallen: true
      });
    }
    chamber.setTrapTarget?.(staged.x, staged.z, stageYaw);
    if (lensSplatter) {
      lensSplatter.hidden = true;
      lensSplatter.style.opacity = '0';
      lensSplatter.style.setProperty('--drip', '0px');
    }
    trapOverlay.hidden = !instantOverlay;
    if (instantOverlay) {
      chamber.showFallen(staged.x, staged.z, stageYaw);
      chamber.updateFallenPose('fallen', 1.4, hazard.trapType);
      pipeline.triggerGlitch(0.85);
    } else {
      pipeline.triggerGlitch(0.45);
    }
    if (typeof audio.trapSequence === 'function') {
      if (hazard.trapType === 'flamethrower') {
        spatialPosScratch.x = 4.5;
        spatialPosScratch.y = 4.5;
        spatialPosScratch.z = -4.5;
      } else if (hazard.trapType === 'acid-spray') {
        spatialPosScratch.x = -4.5;
        spatialPosScratch.y = 4.5;
        spatialPosScratch.z = -4.5;
      } else {
        spatialPosScratch.x = staged.x * 0.45;
        spatialPosScratch.y = -1.2;
        spatialPosScratch.z = staged.z * 0.45;
      }
      audio.trapSequence(hazard.trapType, spatialPosScratch);
    } else audio.alarm();
    deathCam = {
      startTime: now,
      trapType: hazard.trapType,
      originX: eye.position.x,
      originY: eye.position.y,
      originZ: eye.position.z,
      stageX: staged.x,
      stageZ: staged.z,
      originYaw: eye.rotation.y,
      originPitch: eye.rotation.x,
      baseAngle: eye.rotation.y + Math.PI * 0.24,
      reduced: instantOverlay,
      cutGlitchFired: instantOverlay,
      crushGlitchFired: instantOverlay,
      overlayShown: instantOverlay
    };
    onRoomUpdated();
  }

  function triggerActiveTrap(now = performance.now()) {
    if (!isInRoom() || crossing || deathCam || escapeCam || floorFall) return false;
    const hazard = roomHazard(getRoom());
    if (!hazard.trapped) return false;
    triggerRoomTrap(now);
    draw();
    return true;
  }

  function returnFromTrap() {
    if (!deathCam && !floorFall?.finished) return;
    const ironman = isIronmanMode();
    const nextRoom = resolveRespawnRoom({
      ironman,
      randomize: isIronmanRandomSpawn(),
      lastSafeRoom,
      currentRoom: getRoom()
    });
    cancelRoomStates();
    if (ironman) {
      aftermathStore.clear();
      lastSafeRoom = [...nextRoom];
      setRoom(nextRoom);
      onIronmanReset(nextRoom);
    } else if (lastSafeRoom) {
      setRoom(nextRoom);
    }
    placeEye();
    syncRoomAftermath(nextRoom);
    eye.rotation.set(0.08, 0, 0);
    onRoomUpdated();
    draw();
  }

  function syncRoomAftermath(room = getRoom()) {
    if (!isInRoom() || crossing || deathCam || escapeCam || floorFall) return false;
    const entry = aftermathStore.get(room);
    if (!entry) {
      chamber.hideFallen();
      return false;
    }
    chamber.setTrapTarget?.(entry.x, entry.z, entry.yaw);
    chamber.showTrapAftermath?.(performance.now());
    if (entry.fallen) {
      chamber.showFallen(entry.x, entry.z, entry.yaw);
      chamber.updateFallenPose('fallen', 3.0, entry.trapType, 0.016);
    } else {
      chamber.hideFallen();
    }
    return true;
  }

  function formatBridgeTransitBanner(shiftState) {
    if (shiftState.docked && shiftState.dockedExit) {
      return 'Bridge docked at ' + shiftState.dockedExit.id + ' (' + shiftState.dockedExit.inner.join(', ') + ') — void ahead';
    }
    return 'Bridge in transit · next dock ' + shiftState.nextDockExit.id + ' in '
      + shiftState.shiftsUntilDock + (shiftState.shiftsUntilDock === 1 ? ' shift' : ' shifts');
  }

  function startEscapeSequence(room, targetCoord, dirX, dirY, dirZ, hatchIndex) {
    clearShiftHudTimer();
    if (shiftHud) shiftHud.hidden = true;
    keys.clear();
    if (pointerLocked()) document.exitPointerLock();
    openDoor = null;
    crossing = null;
    trapArmed = false;
    thresholdWarning.hidden = true;
    doorwayOverlay.hidden = true;
    chamber.setDoorPose(hatchIndex, { wheelAngle: Math.PI * 2.5, openAngle: DOOR_OPEN_ANGLE, visible: true });
    chamber.stageBridgeExit(hatchIndex);
    audio.setEnvironment('void');
    audio.dock();
    audio.bridgeSweep?.(0.72);
    escapeDetail.textContent = 'Exited Cube from inner dock (' + room.join(', ') + ') via Bridge (' + targetCoord.join(', ') + ') into outer containment.';
    onEscape({ room: [...room], targetCoord: [...targetCoord] });

    if (reducedMotion.matches) {
      escapeCam = { reduced: true, overlayShown: true };
      if (escapeWhiteout) {
        escapeWhiteout.hidden = false;
        escapeWhiteout.style.opacity = '0.92';
      }
      escapeOverlay.hidden = false;
    } else {
      escapeCam = {
        startTime: performance.now(),
        originX: eye.position.x,
        originY: eye.position.y,
        originZ: eye.position.z,
        dirX,
        dirY,
        dirZ,
        reduced: false,
        overlayShown: false
      };
      if (escapeWhiteout) {
        escapeWhiteout.hidden = false;
        escapeWhiteout.style.opacity = '0';
      }
      escapeOverlay.hidden = true;
    }
    updateGuide();
    draw();
  }

  function proceedCrossing() {
    if (!crossing || crossing.stage !== 'inspect' || (crossing.isVoid && !crossing.isBridgeExit)) return;
    const room = getRoom();
    if (crossing.isBridgeExit) {
      const shiftState = computeLiveShiftState(shiftRealElapsed, SHIFT_CYCLE_REAL_SECONDS, shiftStateScratch);
      if (!isBridgeExitDocked(room, shiftState)) {
        doorwayOverlay.hidden = true;
        thresholdWarning.textContent = formatBridgeTransitBanner(shiftState);
        thresholdWarning.hidden = false;
        abortCrossing();
        return;
      }
      const c = crossing;
      startEscapeSequence(room, c.targetCoord, c.dir.x, c.dir.y, c.dir.z, c.hatchIndex);
      return;
    }
    audio.hatch(true, hatchFacePosition(crossing.hatchIndex, INTERIOR_HALF, spatialPosScratch));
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
    audio.hatch(false, hatchFacePosition(crossing.hatchIndex, INTERIOR_HALF, spatialPosScratch));
    doorwayOverlay.hidden = true;
    crossing.stage = 'abort';
    crossing.startPos = eye.position.clone();
    crossing.startQuat = eye.quaternion.clone();
    crossing.startTime = performance.now();
    crossing.duration = ABORT_MS;
    updateGuide();
    draw();
  }

  function interactOpenDoor({ quiet = cKeyDown || posture === 'crawl' } = {}) {
    if (!openDoor || crossing || deathCam || escapeCam || floorFall) return false;
    const isQuiet = Boolean(quiet);
    const room = getRoom();
    if (openDoor.isBridgeExit && (openDoor.doorAState === 'open' || openDoor.doorAT >= 0.35)) {
      const shiftState = computeLiveShiftState(shiftRealElapsed, SHIFT_CYCLE_REAL_SECONDS, shiftStateScratch);
      if (isBridgeExitDocked(room, shiftState)) {
        startEscapeSequence(room, openDoor.targetCoord, openDoor.dirX, openDoor.dirY, openDoor.dirZ, openDoor.hatchIndex);
        return true;
      }
      thresholdWarning.textContent = formatBridgeTransitBanner(shiftState);
      thresholdWarning.hidden = false;
    }
    if (!openDoor.isVoid && openDoor.doorBState === 'closed' && (openDoor.doorAState === 'open' || openDoor.doorAState === 'opening')) {
      openDoor.doorBState = 'opening';
      openDoor.quiet = isQuiet;
      noiseImpulse = Math.max(noiseImpulse, computeHatchNoise({ quiet: isQuiet }));
      audio.hatch(true, hatchFacePosition(openDoor.hatchIndex, ROOM_HALF + 0.5, spatialPosScratch), isQuiet);
      draw();
      return true;
    }
    if (openDoor.doorBState === 'opening') {
      return true;
    }
    if (openDoor.doorBState === 'closing' && (openDoor.doorAState === 'open' || openDoor.doorAState === 'opening')) {
      openDoor.doorBState = 'opening';
      openDoor.quiet = isQuiet;
      noiseImpulse = Math.max(noiseImpulse, computeHatchNoise({ quiet: isQuiet }));
      audio.hatch(true, hatchFacePosition(openDoor.hatchIndex, ROOM_HALF + 0.5, spatialPosScratch), isQuiet);
      draw();
      return true;
    }
    if (openDoor.doorAState === 'open' && (openDoor.isVoid || openDoor.doorBState === 'open')) {
      openDoor.doorAState = 'closing';
      openDoor.quiet = isQuiet;
      if (openDoor.doorBState !== 'closed') openDoor.doorBState = 'closing';
      noiseImpulse = Math.max(noiseImpulse, computeHatchNoise({ quiet: isQuiet }));
      audio.hatch(false, hatchFacePosition(openDoor.hatchIndex, INTERIOR_HALF, spatialPosScratch), isQuiet);
      draw();
      return true;
    }
    if (openDoor.doorAState === 'closing') {
      openDoor.doorAState = 'opening';
      openDoor.quiet = isQuiet;
      if (openDoor.doorBState === 'closing') {
        if (openDoor.doorBT > 0.05) {
          openDoor.doorBState = 'opening';
        } else {
          openDoor.doorBState = 'closed';
          openDoor.doorBT = 0;
        }
      }
      noiseImpulse = Math.max(noiseImpulse, computeHatchNoise({ quiet: isQuiet }));
      audio.hatch(true, hatchFacePosition(openDoor.hatchIndex, INTERIOR_HALF, spatialPosScratch), isQuiet);
      draw();
      return true;
    }
    return false;
  }

  function interactWallHatch(index, { quiet = cKeyDown || posture === 'crawl' } = {}) {
    if (crossing || deathCam || escapeCam || floorFall) return;
    const isQuiet = Boolean(quiet);
    doorClosing = null;
    if (reducedMotion.matches || isPresenting()) {
      crossHatch(index);
      return;
    }
    if (openDoor && openDoor.hatchIndex === index) {
      interactOpenDoor({ quiet: isQuiet });
      return;
    }
    if (openDoor) {
      openDoor = null;
      chamber.clearAdjacent();
      chamber.resetAllDoors();
    }

    const room = getRoom();
    const next = neighbor(room, index);
    const isVoid = !next;
    const entryHatch = index ^ 1;
    const targetCoord = next ?? room.map((v, i) => (i === Math.floor(index / 2) ? v + (index % 2 ? 1 : -1) : v));
    const bridgeCoord = exitBridgeCoordinate(room);
    const isBridgeExit = Boolean(isVoid && bridgeCoord && targetCoord.every((v, i) => v === bridgeCoord[i]));
    const shiftState = computeLiveShiftState(shiftRealElapsed, SHIFT_CYCLE_REAL_SECONDS, shiftStateScratch);
    const isDockedBridgeExit = Boolean(isBridgeExit && isBridgeExitDocked(room, shiftState));

    const fromCenter = roomCenterFeet(room);
    const toCenter = roomCenterFeet(targetCoord);
    const offsetX = toCenter[0] - fromCenter[0];
    const offsetY = toCenter[1] - fromCenter[1];
    const offsetZ = toCenter[2] - fromCenter[2];
    const isVertical = Math.abs(offsetY) > 0.5;
    const len = Math.hypot(offsetX, offsetZ) || 1;
    const dirX = isVertical ? 0 : offsetX / len;
    const dirY = isVertical ? Math.sign(offsetY) : 0;
    const dirZ = isVertical ? 0 : offsetZ / len;

    const nextCodes = next
      ? roomCodes(next)
      : (isBridgeExit ? targetCoord.map(v => String(v).padStart(3, '0')) : ['---', '---', '---']);
    const nextHazard = next ? roomHazard(next) : null;
    const nextOpenStates = next ? [0, 1, 2, 3, 4, 5].map(i => neighbor(next, i) !== null) : null;

    if (isVoid || isBridgeExit) syncAudioEnv('void');
    noiseImpulse = Math.max(noiseImpulse, computeHatchNoise({ quiet: isQuiet }));
    audio.hatch(true, hatchFacePosition(index, INTERIOR_HALF, spatialPosScratch), isQuiet);
    chamber.resetAllDoors();
    chamber.setThresholdPlaque(index, nextCodes, !isVoid || isBridgeExit);
    if (isDockedBridgeExit) {
      chamber.stageBridgeExit(index);
      thresholdWarning.textContent = 'Bridge docked (' + shiftState.dockedExit.id + ') · press E or walk through to escape';
      thresholdWarning.hidden = false;
    } else if (isVoid) {
      chamber.stageShellVoid(index);
      if (isBridgeExit) {
        thresholdWarning.textContent = formatBridgeTransitBanner(shiftState);
        thresholdWarning.hidden = false;
      }
    } else {
      scratchPosA.set(offsetX, offsetY, offsetZ);
      chamber.stageAdjacent(next, scratchPosA, nextOpenStates, nextHazard.trapType);
      chamber.setCrawlspaceThermalTell?.(index, nextHazard?.trapType);
      if (aftermathStore.has(next)) {
        chamber.showAdjacentTrapAftermath?.(performance.now());
      }
    }

    openDoor = {
      hatchIndex: index,
      entryHatch,
      isVoid,
      isBridgeExit,
      isDockedBridgeExit,
      isVertical,
      targetCoord,
      nextRoom: next,
      nextCodes,
      dirX,
      dirY,
      dirZ,
      offsetX,
      offsetY,
      offsetZ,
      climbing: false,
      quiet: isQuiet,
      doorAState: 'opening',
      doorAT: 0,
      doorBState: 'closed',
      doorBT: 0
    };
    draw();
  }

  function crossHatch(index, { quiet = cKeyDown || posture === 'crawl' } = {}) {
    if (crossing || deathCam || escapeCam || floorFall) return;
    const isQuiet = Boolean(quiet);
    if (openDoor) {
      openDoor = null;
      chamber.clearAdjacent();
      chamber.resetAllDoors();
      audio.setEnvironment(isInRoom() ? 'chamber' : 'overview');
    }
    const room = getRoom();
    const next = neighbor(room, index);
    const isVoid = !next;
    const entryHatch = index ^ 1;
    const targetCoord = next ?? room.map((v, i) => (i === Math.floor(index / 2) ? v + (index % 2 ? 1 : -1) : v));
    const bridgeCoord = exitBridgeCoordinate(room);
    const isBridgeExit = Boolean(isVoid && bridgeCoord && targetCoord.every((v, i) => v === bridgeCoord[i]));
    const shiftState = computeLiveShiftState(shiftRealElapsed, SHIFT_CYCLE_REAL_SECONDS, shiftStateScratch);
    const isDockedBridgeExit = Boolean(isBridgeExit && isBridgeExitDocked(room, shiftState));
    const offset = new T.Vector3(...roomCenterFeet(targetCoord)).sub(new T.Vector3(...roomCenterFeet(room)));
    const dir = offset.clone().normalize();
    const nextCodes = next ? roomCodes(next) : (isBridgeExit ? targetCoord.map(v => String(v).padStart(3, '0')) : ['---', '---', '---']);
    const nextHazard = next ? roomHazard(next) : null;
    const nextOpenStates = next ? [0, 1, 2, 3, 4, 5].map(i => neighbor(next, i) !== null) : null;

    if (reducedMotion.matches || isPresenting()) {
      if (isBridgeExit && !isPresenting()) {
        if (!isDockedBridgeExit) {
          thresholdWarning.textContent = formatBridgeTransitBanner(shiftState);
          thresholdWarning.hidden = false;
          draw();
          return;
        }
        startEscapeSequence(room, targetCoord, dir.x, dir.y, dir.z, index);
        return;
      }
      if (isVoid) return;
      if (!roomHazard(room).trapped) lastSafeRoom = [...room];
      setRoom(next);
      placeEye(dir);
      if (Math.abs(dir.y) < 0.5) {
        scratchProbe.position.copy(eye.position);
        scratchTarget.copy(eye.position).add(dir);
        scratchProbe.lookAt(scratchTarget);
        eye.rotation.setFromQuaternion(scratchProbe.quaternion, 'YXZ');
        eye.rotation.z = 0;
      } else {
        eye.rotation.set(0.08, 0, 0);
      }
      onRoomUpdated();
      return;
    }

    keys.clear();
    if (pointerLocked()) document.exitPointerLock();
    if (isVoid || isBridgeExit) syncAudioEnv('void');
    noiseImpulse = Math.max(noiseImpulse, computeHatchNoise({ quiet: isQuiet }));
    audio.hatch(true, hatchFacePosition(index, INTERIOR_HALF, spatialPosScratch), isQuiet);
    chamber.resetAllDoors();
    chamber.setThresholdPlaque(index, nextCodes, !isVoid || isBridgeExit);
    if (isDockedBridgeExit) chamber.stageBridgeExit(index);
    else if (isVoid) chamber.stageShellVoid(index);
    else {
      chamber.stageAdjacent(next, offset, nextOpenStates, nextHazard.trapType);
      chamber.setCrawlspaceThermalTell?.(index, nextHazard?.trapType);
      if (aftermathStore.has(next)) {
        chamber.showAdjacentTrapAftermath?.(performance.now());
      }
    }

    const horizontal = Math.abs(dir.y) < 0.5;
    let faceQuat;
    let inspectQuat;
    if (horizontal) {
      scratchProbe.position.set(0, 0, 0);
      scratchProbe.lookAt(dir);
      faceQuat = scratchProbe.quaternion.clone();
      scratchPosA.copy(dir).multiplyScalar(INTERIOR_HALF - 1.35).setY(0.05);
      scratchTarget.copy(dir).multiplyScalar(ROOM_HALF - 0.35).setY(-1.25);
      scratchProbe.position.copy(scratchPosA);
      scratchProbe.lookAt(scratchTarget);
      inspectQuat = scratchProbe.quaternion.clone();
    } else {
      scratchProbe.position.set(0, FLOOR_EYE_Y, 1.8);
      scratchProbe.lookAt(0, dir.y * INTERIOR_HALF, 0);
      faceQuat = scratchProbe.quaternion.clone();
      scratchProbe.position.set(0, dir.y > 0 ? -0.42 : FLOOR_EYE_Y - 0.35, 0.55);
      scratchProbe.lookAt(0, dir.y * (ROOM_HALF - 0.14), -0.45);
      inspectQuat = scratchProbe.quaternion.clone();
    }

    crossing = {
      stage: 'open',
      isVoid,
      isBridgeExit,
      targetCoord,
      nextRoom: next,
      nextCodes,
      hatchIndex: index,
      entryHatch,
      dir,
      offset,
      originPos: eye.position.clone(),
      startPos: eye.position.clone(),
      startQuat: eye.quaternion.clone(),
      faceQuat,
      inspectQuat,
      inspectEuler: new T.Euler().setFromQuaternion(inspectQuat, 'YXZ'),
      peekYaw: 0,
      peekPitch: 0,
      peekLean: 0,
      inspectBaseX: 0,
      inspectBaseZ: 0,
      wheelAngle: 0,
      openAngle: 0,
      startTime: performance.now(),
      duration: OPEN_MS
    };
    onRoomUpdated();
    draw();
  }

  function stepCrossing(time) {
    const c = crossing;
    if (!c || c.stage === 'inspect') return;
    const t = Math.min(1, (time - c.startTime) / c.duration);
    const horizontal = Math.abs(c.dir.y) < 0.5;

    if (c.stage === 'open') {
      if (horizontal) {
        const prePos = scratchPosA.copy(c.dir).multiplyScalar(INTERIOR_HALF - 3.85).setY(-1.15);
        const sillPos = scratchPosB.copy(c.dir).multiplyScalar(INTERIOR_HALF - 1.35).setY(0.05);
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
        const prePos = scratchPosA.set(0, FLOOR_EYE_Y, 1.8);
        const centerPos = scratchPosB.set(0, goingUp ? -0.42 : FLOOR_EYE_Y - 0.35, 0.55);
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
        c.peekLean = 0;
        c.inspectBaseX = eye.position.x;
        c.inspectBaseZ = eye.position.z;
        doorwayTitle.textContent = c.isBridgeExit
          ? 'Bridge docked · outer shell exit'
          : (c.isVoid
            ? 'Outer edge ' + doors[c.hatchIndex].textContent + ' · 15.5 ft shell void'
            : 'Hatch ' + doors[c.hatchIndex].textContent + ' · 1.5 ft crawlspace');
        doorwayCodes.textContent = c.isBridgeExit
          ? '(' + c.targetCoord.join(', ') + ') · ESCAPE PORTAL OPEN'
          : (c.isVoid ? 'NO ADJACENT ROOM' : c.nextCodes.join('  ·  '));
        doorwayEnter.textContent = c.isBridgeExit ? 'Step into Bridge & exit (E)' : 'Open Door B & enter (E)';
        doorwayEnter.hidden = c.isVoid && !c.isBridgeExit;
        doorwayOverlay.hidden = false;
        updateGuide();
      }
      return;
    }

    if (c.stage === 'enter') {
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
        const throughPos = scratchPosA.copy(c.dir).multiplyScalar(ROOM_SIZE_FEET - INTERIOR_HALF + 2.6).setY(-0.22);
        const landPos = scratchPosB.copy(c.dir).multiplyScalar(ROOM_SIZE_FEET - INTERIOR_HALF + 3.4).setY(FLOOR_EYE_Y);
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
        const throughPos = scratchPosA.set(0, c.dir.y * ROOM_SIZE_FEET + (goingUp ? -1.1 : -0.5), 0);
        const landPos = scratchPosB.set(0, c.dir.y * ROOM_SIZE_FEET + FLOOR_EYE_Y, 2.1);
        scratchProbe.position.copy(landPos);
        scratchProbe.lookAt(0, landPos.y + 0.2, -3);
        const levelQuat = scratchProbe.quaternion;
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
        ? scratchPosA.copy(c.dir).multiplyScalar(INTERIOR_HALF - 3.85).setY(-1.15)
        : scratchPosA.set(0, FLOOR_EYE_Y, 1.8);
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
        const settlePos = scratchPosB.copy(c.originPos).setY(FLOOR_EYE_Y);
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
        audio.setEnvironment(isInRoom() ? 'chamber' : 'overview');
        onRoomUpdated();
      }
    }
  }

  function queueMouseDelta(dx, dy) {
    pendingMouseX += dx;
    pendingMouseY += dy;
  }

  function onPostureKeyDown(now = performance.now()) {
    if (!cKeyDown) {
      cKeyDown = true;
      cKeyDownAt = now;
      cKeyHandled = false;
    }
  }

  function onClimbKeyDown() {
    if (!isInRoom() || isPresenting() || crossing || deathCam || escapeCam || floorFall) return false;
    if (!openDoor?.isVertical || openDoor.doorAState !== 'open' || openDoor.climbing) return false;
    if (openDoor.dirY < 0 && Math.hypot(eye.position.x, eye.position.z) > 3.2) return false;
    openDoor.climbAnchor = openDoor.dirY > 0 ? pickNearestWallRungAnchor(eye.position.x, eye.position.z) : null;
    openDoor.climbing = true;
    posture = 'stand';
    audio.footstep?.('crawl', false, true);
    draw();
    return true;
  }

  function dismountClimb() {
    if (!openDoor?.isVertical || !openDoor.climbing) return false;
    if (openDoor.dirY < 0 && openDoor.doorBState !== 'open' && !openDoor.isVoid) {
      eye.position.z = eye.position.z >= 0 ? FLOOR_FALL_RADIUS + 0.65 : -(FLOOR_FALL_RADIUS + 0.65);
    }
    openDoor.climbing = false;
    audio.postureShift?.('stand');
    draw();
    return true;
  }

  function onPostureKeyUp() {
    if (!cKeyDown) return;
    if (!cKeyHandled) {
      const nextPosture = resolvePostureTap(posture);
      if (nextPosture !== posture) {
        posture = nextPosture;
        audio.postureShift?.(posture);
      }
    }
    cKeyDown = false;
    cKeyHandled = false;
  }

  function commitOpenDoorTransition() {
    const od = openDoor;
    const prevRoom = getRoom();
    openDoor = null;
    if (!roomHazard(prevRoom).trapped) lastSafeRoom = [...prevRoom];
    else onTrapSurvived();
    setRoom(od.nextRoom);
    eye.position.x -= od.offsetX;
    eye.position.y -= od.offsetY || 0;
    eye.position.z -= od.offsetZ;
    eye.rotation.z = 0;
    targetLean = 0;
    currentLean = 0;
    appliedLeanVec.set(0, 0, 0);
    chamber.clearAdjacent();
    chamber.resetAllDoors();
    const hazard = roomHazard(od.nextRoom);
    if (od.isVertical) {
      posture = 'stand';
      currentEyeY = eye.position.y;
      safeAnchor.set(0, FLOOR_EYE_Y, 0);
    } else {
      safeAnchor.copy(eye.position);
    }
    trapArmed = hazard.trapped;
    doorClosing = { hatchIndex: od.entryHatch, startTime: performance.now(), duration: DOOR_CLOSE_MS };
    clearThrownBoot();
    syncFloorBootMesh();
    syncBootHud();
    trapTellElapsed = 0;
    nextTrapTellAt = TRAP_TELL_INITIAL_DELAY_SEC;
    currentNoiseLevel = 0.04;
    noiseImpulse = 0;
    breathStamina = BREATH_HOLD_MAX_SEC;
    breathExhausted = false;
    breathWasHolding = false;
    heartbeatElapsed = 0;
    lastBootHudKey = '';
    syncAudioEnv('chamber');
    onRoomUpdated();
    updateThresholdBanner(hazard);
  }

  function stepFrame(time, previousTime) {
    if (cKeyDown && !cKeyHandled && time - cKeyDownAt > 300) {
      const nextPosture = resolvePostureHold(posture);
      if (nextPosture !== posture) {
        posture = nextPosture;
        audio.postureShift?.(posture);
      }
      cKeyHandled = true;
    }

    const activeRoom = isInRoom() && !isPresenting();
    const dtMs = previousTime !== undefined ? Math.min(Math.max(1, time - previousTime), 45) : 16.67;
    const dtSec = dtMs / 1000;

    if (activeRoom && !deathCam && !escapeCam && !floorFall) {
      audio.setListenerPose?.(eye.position.x, eye.position.y, eye.position.z, eye.rotation.y, eye.rotation.x);
      if (brownoutRemaining > 0) brownoutRemaining = Math.max(0, brownoutRemaining - dtSec);
      const shiftDt = lastShiftTickTime >= 0
        ? Math.min(2.0, Math.max(0, (time - lastShiftTickTime) / 1000))
        : dtSec;
      lastShiftTickTime = time;
      shiftRealElapsed += shiftDt;
      const shiftState = computeLiveShiftState(shiftRealElapsed, SHIFT_CYCLE_REAL_SECONDS, shiftStateScratch);
      if (lastShiftIndex < 0) {
        lastShiftIndex = shiftState.rawShift;
      } else if (shiftState.rawShift !== lastShiftIndex) {
        const prevShiftIndex = lastShiftIndex % CYCLE_SHIFTS;
        lastShiftIndex = shiftState.rawShift;
        const inCrawlspace = isInHatchCrawlspace(eye.position, openDoor, crossing);
        const adjRoom = openDoor?.nextRoom ?? crossing?.nextRoom ?? null;
        const isBridgeDoor = Boolean(openDoor?.isBridgeExit || crossing?.isBridgeExit);
        const wasDockedBridge = Boolean(openDoor?.isDockedBridgeExit || crossing?.isBridgeExit);
        const isDockedBridgeNow = isBridgeDoor ? isBridgeExitDocked(getRoom(), shiftState) : false;
        const shear = inCrawlspace
          ? evaluateHatchShearHazard({
            room: getRoom(),
            nextRoom: adjRoom,
            prevShiftIndex,
            isBridgeExit: isBridgeDoor,
            wasDockedBridgeExit: wasDockedBridge,
            isDockedBridgeNow,
            inCrawlspace,
            motion: latticeMotion
          })
          : null;

        if (shear?.sheared) {
          triggerHatchShear(time, shear);
        } else {
          const move = resolveOccupiedRoomShift(getRoom(), prevShiftIndex, latticeMotion, shiftResolveScratch);
          if (move.shifted) {
            if (openDoor) {
              openDoor = null;
              chamber.clearAdjacent();
              chamber.resetAllDoors();
            }
            if (crossing) {
              crossing = null;
              doorwayOverlay.hidden = true;
              chamber.clearAdjacent();
              chamber.resetAllDoors();
            }
            const nextRoom = [move.nextRoom[0], move.nextRoom[1], move.nextRoom[2]];
            setRoom(nextRoom);
            const nextHazard = roomHazard(nextRoom);
            safeAnchor.copy(eye.position);
            trapArmed = nextHazard.trapped;
            if (!nextHazard.trapped) lastSafeRoom = [...nextRoom];
            clearThrownBoot();
            syncFloorBootMesh();
            syncBootHud();
            onRoomUpdated();
            updateThresholdBanner(nextHazard);
            if (!isSurvivalMode() && thresholdWarning && thresholdWarning.hidden) {
              thresholdWarning.textContent = 'Vein #' + (move.veinId + 1) + ' shifted → (' + nextRoom.join(', ') + ')';
              thresholdWarning.hidden = false;
            }
            if (!reducedMotion.matches) {
              clearShiftLurch();
              shiftLurch.remaining = SHIFT_LURCH_DURATION_SEC;
              shiftLurch.duration = SHIFT_LURCH_DURATION_SEC;
              shiftLurch.lurchX = move.lurchX;
              shiftLurch.lurchY = move.lurchY;
              shiftLurch.lurchZ = move.lurchZ;
              shiftJoltRemaining = SHIFT_LURCH_DURATION_SEC;
              brownoutRemaining = 1.2;
              pipeline.triggerGlitch?.(0.58);
            }
            sweepDirScratch.x = move.lurchX || 0.72;
            sweepDirScratch.y = move.lurchY || 0;
            sweepDirScratch.z = move.lurchZ || 0.52;
            audio.shiftRumble?.(shiftState.docked, true, sweepDirScratch);
          } else {
            shiftJoltRemaining = reducedMotion.matches ? 0 : 0.65;
            if (!reducedMotion.matches) brownoutRemaining = 0.75;
            const sign = (lastShiftIndex % 2 === 0) ? 1 : -1;
            sweepDirScratch.x = 0.85 * sign;
            sweepDirScratch.y = 0.12;
            sweepDirScratch.z = -0.52 * sign;
            audio.shiftRumble?.(shiftState.docked, false, sweepDirScratch);
            if (!reducedMotion.matches) pipeline.triggerGlitch?.(shiftState.docked ? 0.55 : 0.35);
            if (openDoor?.isBridgeExit) {
              const dockedNow = isBridgeExitDocked(getRoom(), shiftState);
              if (dockedNow !== openDoor.isDockedBridgeExit) {
                openDoor.isDockedBridgeExit = dockedNow;
                if (dockedNow) chamber.stageBridgeExit(openDoor.hatchIndex);
                else chamber.stageShellVoid(openDoor.hatchIndex);
              }
            }
          }
        }
      }
      syncShiftHud(shiftState);
      scheduleShiftHudTick();
      const curVeinTell = queryChamberVeinState(latticeMotion, getRoom(), shiftState.shiftIndex, veinStateScratch);
      const exactRemaining = Math.max(0, SHIFT_CYCLE_REAL_SECONDS - shiftState.secondsIntoShift);
      preShiftTellIntensity = computePreShiftTellIntensity(exactRemaining, curVeinTell.willShiftNext, SHIFT_WARNING_WINDOW_SECONDS);
      chamber.setPreShiftTell?.(preShiftTellIntensity, shiftRealElapsed, reducedMotion.matches);
      chamber.updateDynamicLighting?.({
        timeSec: shiftRealElapsed,
        brownoutRemaining,
        preShiftIntensity: preShiftTellIntensity,
        emergency: preShiftTellIntensity > 0.55,
        reducedMotion: reducedMotion.matches
      });
      pipeline.setExposureScale?.(
        brownoutRemaining > 0 && !reducedMotion.matches
          ? 0.82 + 0.18 * (1 - Math.min(1, brownoutRemaining / 1.2))
          : 1
      );

      const tellTrapType = crossing
        ? null
        : (trapArmed
          ? roomHazard(getRoom()).trapType
          : (openDoor && !openDoor.isVoid && openDoor.doorAState === 'open'
            ? (roomHazard(openDoor.nextRoom).trapped ? roomHazard(openDoor.nextRoom).trapType : null)
            : null));
      if (tellTrapType) {
        trapTellElapsed += dtSec;
        if (trapTellElapsed >= nextTrapTellAt) {
          if (!trapArmed && openDoor) {
            hatchFacePosition(openDoor.hatchIndex, ROOM_HALF + 2.2, spatialPosScratch);
          } else {
            spatialPosScratch.x = 0;
            spatialPosScratch.y = -0.8;
            spatialPosScratch.z = 0;
          }
          audio.trapTell?.(tellTrapType, spatialPosScratch);
          nextTrapTellAt = trapTellElapsed + TRAP_TELL_INTERVAL_SEC;
        }
      } else {
        trapTellElapsed = 0;
        nextTrapTellAt = TRAP_TELL_INITIAL_DELAY_SEC;
      }
    } else {
      clearShiftHudTimer();
      preShiftTellIntensity = 0;
      brownoutRemaining = 0;
      chamber.setPreShiftTell?.(0, 0, false);
      chamber.updateDynamicLighting?.({
        timeSec: shiftRealElapsed,
        brownoutRemaining: 0,
        preShiftIntensity: 0,
        emergency: false,
        reducedMotion: true
      });
      pipeline.setExposureScale?.(1);
      shiftJoltRemaining = 0;
      lastShiftTickTime = -1;
      lastShiftHudKey = '';
      if (shiftHud) shiftHud.hidden = true;
    }
    const runHeld = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const altHeld = keys.has('AltLeft') || keys.has('AltRight');
    const leanKeyInput = (Number(keys.has('KeyV')) - Number(keys.has('KeyQ'))) * 0.75;
    noiseImpulse *= Math.exp(-dtSec * 4.5);
    if (noiseImpulse < 0.005) noiseImpulse = 0;

    // Optional gamepad polling (zero allocations)
    let padMoveF = 0;
    let padMoveR = 0;
    let padLean = 0;
    let padActive = false;
    if (activeRoom && !deathCam && !escapeCam && !floorFall && typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      let gp = null;
      if (pads) {
        for (let i = 0; i < pads.length; i++) {
          if (pads[i]) {
            gp = pads[i];
            break;
          }
        }
      }
      if (gp) {
        padActive = true;
        padMoveR = applyDeadzone(gp.axes[0] ?? 0);
        padMoveF = -applyDeadzone(gp.axes[1] ?? 0);
        const lookX = applyDeadzone(gp.axes[2] ?? 0);
        const lookY = applyDeadzone(gp.axes[3] ?? 0);
        if (lookX !== 0 || lookY !== 0) {
          rotateEye(-lookX * 2.1 * dtSec, -lookY * 1.6 * dtSec);
        }
        const btn0 = Boolean(gp.buttons[0]?.pressed);
        const btn1 = Boolean(gp.buttons[1]?.pressed);
        if (btn0 && !prevPadButton0) {
          if (crossing?.stage === 'inspect') proceedCrossing();
          else if (!crossing && onInteract) onInteract();
        }
        if (btn1 && !prevPadButton1) {
          if (crossing?.stage === 'inspect') abortCrossing();
          else if (!crossing) {
            const nextPosture = resolvePostureTap(posture);
            if (nextPosture !== posture) {
              posture = nextPosture;
              audio.postureShift?.(posture);
            }
          }
        }
        prevPadButton0 = btn0;
        prevPadButton1 = btn1;
        const lb = Boolean(gp.buttons[4]?.pressed);
        const rb = Boolean(gp.buttons[5]?.pressed);
        if (lb !== rb) padLean = rb ? 0.75 : -0.75;
      } else {
        prevPadButton0 = false;
        prevPadButton1 = false;
      }
    }

    // Flush frame-buffered mouse deltas
    if (pendingMouseX !== 0 || pendingMouseY !== 0) {
      const dx = pendingMouseX;
      const dy = pendingMouseY;
      pendingMouseX = 0;
      pendingMouseY = 0;
      if (activeRoom && !deathCam && !escapeCam && !floorFall && (!crossing || crossing.stage === 'inspect')) {
        if (!crossing && altHeld) {
          targetLean = T.MathUtils.clamp(targetLean - dx * 1.4, -0.75, 0.75);
          rotateEye(0, dy);
        } else {
          rotateEye(dx, dy);
        }
      }
    }

    if (activeRoom) {
      if (crossing) {
        stepCrossing(time);
        if (crossing?.stage === 'inspect') {
          const leanInput = (Number(keys.has('KeyD')) - Number(keys.has('KeyA'))) * 0.65 + leanKeyInput + padLean;
          if (leanInput !== 0) {
            crossing.peekLean = T.MathUtils.clamp(crossing.peekLean + leanInput * dtSec * 1.6, -0.85, 0.85);
          } else {
            crossing.peekLean *= Math.exp(-dtSec * 8);
          }
          const rightX = Math.cos(eye.rotation.y);
          const rightZ = -Math.sin(eye.rotation.y);
          eye.position.x = crossing.inspectBaseX + rightX * crossing.peekLean;
          eye.position.z = crossing.inspectBaseZ + rightZ * crossing.peekLean;
          eye.rotation.z = -crossing.peekLean * 0.12;
        }
      } else if (doorClosing) {
        const s = Math.min(1, (time - doorClosing.startTime) / doorClosing.duration);
        chamber.setDoorPose(doorClosing.hatchIndex, { openAngle: (1 - s) * DOOR_OPEN_ANGLE, wheelAngle: (1 - s) * Math.PI });
        if (s >= 1) doorClosing = null;
      } else if (deathCam) {
        const elapsed = Math.max(0, (time - deathCam.startTime) / 1000);
        const telEnd = TRAP_CUTSCENE_TIMING.TELEGRAPH_END;
        const impEnd = TRAP_CUTSCENE_TIMING.IMPACT_END;
        const bound = INTERIOR_HALF - 0.90;

        if (deathCam.reduced) {
          const radius = 4.6;
          eye.position.set(
            T.MathUtils.clamp(deathCam.stageX + Math.sin(deathCam.baseAngle) * radius, -bound, bound),
            -INTERIOR_HALF + 3.1,
            T.MathUtils.clamp(deathCam.stageZ + Math.cos(deathCam.baseAngle) * radius, -bound, bound)
          );
          scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + 0.60, deathCam.stageZ);
          eye.lookAt(scratchTarget);
          eye.rotation.z = 0;
          trapFx.threshold = 0.80;
          trapFx.bloom = 0.30;
          trapFx.streak = 0.10;
          trapFx.chromatic = 0.0022;
          trapFx.vignette = 0.48;
        } else if (deathCam.trapType === 'wall-press') {
          const squishCutAt = telEnd + 2.25;
          if (elapsed < squishCutAt) {
            const centerX = T.MathUtils.smoothstep(elapsed / 1.6, 0, 1);
            const centerZ = T.MathUtils.smoothstep(elapsed / telEnd, 0, 1);
            const camX = T.MathUtils.lerp(deathCam.originX, 0, centerX);
            const camZ = T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originZ, deathCam.stageZ, centerZ), -bound, bound);
            if (elapsed < telEnd) {
              const s = T.MathUtils.smoothstep(elapsed / telEnd, 0, 1);
              const shake = 0.025 * s;
              eye.position.set(
                camX + Math.sin(elapsed * 39) * shake,
                deathCam.originY + Math.cos(elapsed * 31) * shake * 0.7,
                camZ
              );
              eye.rotation.set(
                T.MathUtils.lerp(deathCam.originPitch, 0.08, s),
                deathCam.originYaw + Math.sin(s * Math.PI * 1.5) * 0.85,
                Math.sin(elapsed * 28) * 0.04 * s
              );
              trapFx.threshold = 0.82;
              trapFx.bloom = T.MathUtils.lerp(0.18, 0.36, s);
              trapFx.streak = T.MathUtils.lerp(0.04, 0.12, s);
              trapFx.chromatic = T.MathUtils.lerp(0.0012, 0.0032, s);
              trapFx.vignette = T.MathUtils.lerp(0.44, 0.56, s);
            } else {
              const impElapsed = elapsed - telEnd;
              const crushT = T.MathUtils.clamp(impElapsed / 1.75, 0, 1);
              if (!deathCam.crushGlitchFired && impElapsed >= 1.72) {
                deathCam.crushGlitchFired = true;
                pipeline.triggerGlitch(0.95);
              }
              if (lensSplatter && impElapsed >= 1.64) {
                lensSplatter.hidden = false;
                const splatT = T.MathUtils.clamp((impElapsed - 1.64) / 0.14, 0, 1);
                lensSplatter.style.opacity = String(splatT * 0.92);
                lensSplatter.style.setProperty('--drip', '0px');
              }
              const shake = 0.03 + 0.095 * crushT;
              eye.position.set(
                camX + Math.sin(elapsed * 52) * shake * 0.35,
                deathCam.originY - crushT * 0.90 + Math.cos(elapsed * 47) * shake * 0.5,
                camZ + Math.sin(elapsed * 38) * shake * 0.3
              );
              eye.rotation.set(
                0.04 - crushT * 0.25 + Math.sin(elapsed * 41) * 0.05,
                deathCam.originYaw + Math.sin(impElapsed * 3.8) * 1.15 * (1 - crushT * 0.55),
                Math.sin(elapsed * 34) * (0.06 + crushT * 0.14)
              );
              trapFx.threshold = 0.74;
              trapFx.bloom = 0.26 + 0.35 * crushT;
              trapFx.streak = 0.08 + 0.16 * crushT;
              trapFx.chromatic = T.MathUtils.lerp(0.0025, 0.0085, crushT);
              trapFx.vignette = T.MathUtils.lerp(0.56, 0.92, crushT);
            }
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.88);
              chamber.showFallen(0, deathCam.stageZ, deathCam.originYaw);
            }
            const aftElapsed = elapsed - squishCutAt;
            const crane = T.MathUtils.smoothstep(aftElapsed / 1.45, 0, 1);
            if (lensSplatter) {
              lensSplatter.hidden = false;
              lensSplatter.style.opacity = '0.78';
              const dripPx = reducedMotion.matches ? 0 : T.MathUtils.clamp(aftElapsed / 4.5, 0, 1) * 48;
              lensSplatter.style.setProperty('--drip', `${dripPx.toFixed(1)}px`);
            }
            chamber.updateFallenPose('fallen', aftElapsed, 'wall-press', dtSec);
            scratchTarget.set(0, -INTERIOR_HALF + T.MathUtils.lerp(0.70, 0.50, crane), deathCam.stageZ);
            chamber.getFallenFocus?.(scratchTarget);
            const camX = Math.sin(aftElapsed * 0.25) * 1.2 * crane;
            const camZ = T.MathUtils.clamp(deathCam.stageZ + (deathCam.stageZ >= 0 ? -4.8 : 4.8), -bound, bound);
            const camY = -INTERIOR_HALF + T.MathUtils.lerp(1.25, 3.25, crane);
            eye.position.set(camX, camY, camZ);
            eye.lookAt(scratchTarget);
            eye.rotation.z = -0.08 * (1 - crane);

            trapFx.threshold = 0.80;
            trapFx.bloom = 0.28;
            trapFx.streak = 0.09;
            trapFx.chromatic = 0.0020;
            trapFx.vignette = 0.48;
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.OVERLAY_AT + 1.1) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'chain-hooks') {
          const volleyStart = TRAP_CUTSCENE_TIMING.HOOK_VOLLEY_START;
          const cutAt = TRAP_CUTSCENE_TIMING.HOOK_CUT_AT;
          const tearAt = TRAP_CUTSCENE_TIMING.HOOK_TEAR_AT;
          const craneAt = tearAt + 1.8;

          if (elapsed < cutAt) {
            // Beat 1 & 2 (First person): sweep cleanly into center before revealing headless body, seated above & forward of shoulders
            const stepT = T.MathUtils.smoothstep(elapsed / 0.40, 0, 1);
            if (!deathCam.grappleShown && stepT >= 0.98) {
              deathCam.grappleShown = true;
              chamber.showFallen(0, 0, 0);
              chamber.setFallenHeadVisible?.(false);
            }
            if (deathCam.grappleShown) {
              chamber.updateFallenPose('grapple', elapsed, 'chain-hooks', dtSec);
            }

            const stepX = T.MathUtils.lerp(deathCam.originX, 0, stepT);
            const stepY = T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.72, stepT);
            const stepZ = T.MathUtils.lerp(deathCam.originZ, 0.56, stepT);

            const pWakeT = T.MathUtils.smoothstep(elapsed / volleyStart, 0, 1);
            const pKneesT = elapsed >= volleyStart ? T.MathUtils.smoothstep((elapsed - volleyStart) / 0.55, 0, 1) : 0;
            const pArmsT = elapsed >= 2.20 ? T.MathUtils.smoothstep((elapsed - 2.20) / 0.65, 0, 1) : 0;
            const pTorsoT = elapsed >= 3.50 ? T.MathUtils.smoothstep((elapsed - 3.50) / 0.65, 0, 1) : 0;
            const pFaceT = elapsed >= 4.45 ? T.MathUtils.smoothstep((elapsed - 4.45) / (cutAt - 4.45), 0, 1) : 0;
            const pitch1 = T.MathUtils.lerp(deathCam.originPitch, -0.24, pWakeT);
            const pitch2 = T.MathUtils.lerp(pitch1, -0.68, pKneesT);
            const pitch3 = T.MathUtils.lerp(pitch2, -0.38, pArmsT);
            const pitch4 = T.MathUtils.lerp(pitch3, -0.18, pTorsoT);
            const basePitch = T.MathUtils.lerp(pitch4, 0.04, pFaceT);

            const yawDelta = Math.atan2(Math.sin(Math.PI - deathCam.originYaw), Math.cos(Math.PI - deathCam.originYaw));
            const baseYaw = deathCam.originYaw + yawDelta * stepT;
            const hookGlanceTargets = [-0.22, 0.22, -0.26, 0.26, -0.28, 0.28, -0.20, 0.20, 0.08, 0.00];
            let glanceYaw = 0;
            let flinchAmp = 0;
            let whipYaw = 0;
            let whipPitch = 0;
            for (let i = 0; i < 10; i++) {
              const shootAt = volleyStart + i * 0.33;
              const landAt = shootAt + 0.26;
              if (elapsed >= shootAt && elapsed < landAt + 0.24) {
                const trackW = Math.sin(Math.min(1, (elapsed - shootAt) / (0.26 + 0.24)) * Math.PI);
                glanceYaw += hookGlanceTargets[i] * trackW;
              }
              if (elapsed >= landAt && elapsed < landAt + 0.24) {
                const decay = 1 - (elapsed - landAt) / 0.24;
                flinchAmp += decay * 0.065;
                const side = (i & 1) ? 1 : -1;
                whipYaw += side * decay * 0.12;
                whipPitch -= decay * 0.085;
              }
            }
            const progressNorm = elapsed / cutAt;
            eye.position.set(
              T.MathUtils.clamp(stepX + Math.sin(elapsed * 55) * flinchAmp * 0.42, -bound, bound),
              stepY - flinchAmp * 0.16 + Math.cos(elapsed * 29) * 0.008 * stepT,
              T.MathUtils.clamp(stepZ + Math.cos(elapsed * 49) * flinchAmp * 0.42, -bound, bound)
            );
            eye.rotation.set(
              basePitch + whipPitch,
              baseYaw + glanceYaw + whipYaw,
              Math.sin(elapsed * 37) * (0.015 + flinchAmp * 1.6)
            );
            trapFx.threshold = 0.80;
            trapFx.bloom = 0.20 + 0.24 * progressNorm + flinchAmp * 0.85;
            trapFx.streak = 0.06 + 0.12 * progressNorm + flinchAmp * 0.45;
            trapFx.chromatic = 0.0014 + 0.0030 * progressNorm + flinchAmp * 0.038;
            trapFx.vignette = 0.46 + 0.14 * progressNorm;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.88);
              chamber.showFallen(deathCam.stageX, deathCam.stageZ, 0);
              chamber.setFallenHeadVisible?.(true);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < craneAt) {
              // Beat 3 (Third person): chains pull taut on floor-fixed explorer, then violently tear apart at once
              chamber.updateFallenPose('impact', thirdElapsed, 'chain-hooks', dtSec);
              const isTear = elapsed >= tearAt;
              if (isTear && !deathCam.crushGlitchFired) {
                deathCam.crushGlitchFired = true;
                pipeline.triggerGlitch(0.95);
              }
              const tearElapsed = isTear ? (elapsed - tearAt) : 0;
              const pullT = T.MathUtils.smoothstep(thirdElapsed / (tearAt - cutAt), 0, 1);
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + 2.8, deathCam.stageZ);
              chamber.getFallenFocus?.(scratchTarget);

              const radius = isTear
                ? T.MathUtils.lerp(4.7, 5.4, T.MathUtils.smoothstep(tearElapsed / 1.4, 0, 1))
                : T.MathUtils.lerp(5.5, 4.7, pullT);
              const angle = deathCam.baseAngle - 0.35 + thirdElapsed * 0.22;
              const shake = isTear ? Math.exp(-tearElapsed * 2.8) * 0.20 : 0.015 * pullT;
              const camY = -INTERIOR_HALF
                + (isTear ? T.MathUtils.lerp(1.45, 2.20, T.MathUtils.smoothstep(tearElapsed / 1.8, 0, 1)) : T.MathUtils.lerp(1.15, 1.45, pullT))
                + Math.sin(elapsed * 46) * shake;
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + Math.cos(elapsed * 39) * shake, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.11 * (1 - pullT * 0.35) + Math.sin(elapsed * 34) * shake * 0.45;

              const burstDecay = isTear ? Math.exp(-tearElapsed * 1.3) : 0.25 * pullT;
              trapFx.threshold = T.MathUtils.lerp(0.78, 0.62, burstDecay);
              trapFx.bloom = 0.26 + 0.40 * burstDecay;
              trapFx.streak = 0.09 + 0.18 * burstDecay;
              trapFx.chromatic = 0.0020 + 0.0042 * burstDecay;
              trapFx.vignette = 0.48 + 0.16 * burstDecay;
            } else {
              // Beat 4: Smooth crane orbit aftermath over the scattered remains
              const aftElapsed = elapsed - craneAt;
              const crane = T.MathUtils.smoothstep(aftElapsed / 1.6, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'chain-hooks', dtSec);
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + 0.55, deathCam.stageZ);
              chamber.getFallenFocus?.(scratchTarget);

              const radius = T.MathUtils.lerp(5.4, 5.8, crane);
              const angle = deathCam.baseAngle - 0.35 + thirdElapsed * 0.22;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(2.20, 3.65, crane);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.06 * (1 - crane);

              trapFx.threshold = 0.80;
              trapFx.bloom = 0.28;
              trapFx.streak = 0.09;
              trapFx.chromatic = 0.0020;
              trapFx.vignette = 0.48;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.HOOK_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'pendulum-scythes') {
          const ropeStart = TRAP_CUTSCENE_TIMING.PENDULUM_ROPE_START;
          const cutAt = TRAP_CUTSCENE_TIMING.PENDULUM_CUT_AT;
          const suspendEnd = TRAP_CUTSCENE_TIMING.PENDULUM_SUSPEND_END;
          const bisectAt = TRAP_CUTSCENE_TIMING.PENDULUM_BISECT_AT;
          const craneAt = bisectAt + 1.6;

          if (elapsed < cutAt) {
            // Beat 1 (First person): sweep cleanly into center before revealing headless body, seated above & forward of shoulders
            const stepT = T.MathUtils.smoothstep(elapsed / 0.40, 0, 1);
            if (!deathCam.grappleShown && stepT >= 0.98) {
              deathCam.grappleShown = true;
              chamber.showFallen(0, 0, 0);
              chamber.setFallenHeadVisible?.(false);
            }
            if (deathCam.grappleShown) {
              chamber.updateFallenPose('grapple', elapsed, 'pendulum-scythes', dtSec);
            }

            const stepX = T.MathUtils.lerp(deathCam.originX, 0, stepT);
            const stepY = T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.72, stepT);
            const stepZ = T.MathUtils.lerp(deathCam.originZ, 0.56, stepT);

            const pitchToWall = T.MathUtils.smoothstep(elapsed / 0.55, 0, 1);
            const ankleTrackT = elapsed >= 0.55 ? T.MathUtils.smoothstep((elapsed - 0.55) / 0.78, 0, 1) : 0;
            const wristTrackT = elapsed >= 1.40 ? T.MathUtils.smoothstep((elapsed - 1.40) / 0.75, 0, 1) : 0;
            const yankUp = elapsed >= 2.45 ? T.MathUtils.smoothstep((elapsed - 2.45) / (cutAt - 2.45), 0, 1) : 0;
            const stage1Pitch = T.MathUtils.lerp(deathCam.originPitch, -0.22, pitchToWall);
            const stage2Pitch = T.MathUtils.lerp(stage1Pitch, -0.68, ankleTrackT);
            const stage3Pitch = T.MathUtils.lerp(stage2Pitch, -0.38, wristTrackT);
            const basePitch = T.MathUtils.lerp(stage3Pitch, 0.58, yankUp);

            const yawDelta = Math.atan2(Math.sin(Math.PI - deathCam.originYaw), Math.cos(Math.PI - deathCam.originYaw));
            const baseYaw = deathCam.originYaw + yawDelta * stepT;
            const ropeShootOffsets = [0.95, 1.40, 0.00, 0.45];
            const limbGlanceTargets = [-0.24, 0.24, -0.18, 0.18];
            let glanceYaw = 0;
            let flinchAmp = 0;
            let whipYaw = 0;
            let whipPitch = 0;
            for (let i = 0; i < 4; i++) {
              const shootAt = ropeStart + ropeShootOffsets[i];
              const landAt = shootAt + 0.35;
              if (elapsed >= shootAt && elapsed < landAt + 0.32) {
                const trackW = Math.sin(Math.min(1, (elapsed - shootAt) / (0.35 + 0.32)) * Math.PI);
                glanceYaw += limbGlanceTargets[i] * trackW;
              }
              if (elapsed >= landAt && elapsed < landAt + 0.28) {
                const decay = 1 - (elapsed - landAt) / 0.28;
                flinchAmp += decay * 0.068;
                const side = (i & 1) ? 1 : -1;
                whipYaw += side * decay * 0.15;
                whipPitch += (i < 2 ? -0.10 : 0.11) * decay;
              }
            }

            const progressNorm = elapsed / cutAt;
            eye.position.set(
              T.MathUtils.clamp(stepX + Math.sin(elapsed * 49) * flinchAmp * 0.40, -bound, bound),
              stepY - flinchAmp * 0.16 - yankUp * 0.14 + Math.cos(elapsed * 24) * 0.008 * stepT,
              T.MathUtils.clamp(stepZ + Math.cos(elapsed * 43) * flinchAmp * 0.40, -bound, bound)
            );
            eye.rotation.set(
              basePitch + whipPitch,
              baseYaw + glanceYaw * (1 - yankUp) + whipYaw,
              Math.sin(elapsed * 32) * (0.015 + flinchAmp * 1.45)
            );
            trapFx.threshold = 0.81;
            trapFx.bloom = 0.20 + 0.22 * progressNorm + flinchAmp * 0.75;
            trapFx.streak = 0.08 + 0.14 * progressNorm + flinchAmp * 0.40;
            trapFx.chromatic = 0.0014 + 0.0026 * progressNorm + flinchAmp * 0.030;
            trapFx.vignette = 0.45 + 0.16 * progressNorm;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.88);
              chamber.showFallen(deathCam.stageX, deathCam.stageZ, 0);
              chamber.setFallenHeadVisible?.(true);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < craneAt) {
              // Beat 2 & 3 (Third person): hoist horizontal, watch crescent blade descend overhead, then bisect in half
              chamber.updateFallenPose('impact', thirdElapsed, 'pendulum-scythes', dtSec);
              const isBisect = elapsed >= bisectAt;
              if (isBisect && !deathCam.crushGlitchFired) {
                deathCam.crushGlitchFired = true;
                pipeline.triggerGlitch(0.95);
              }
              const bisectElapsed = isBisect ? (elapsed - bisectAt) : 0;
              const hoistT = T.MathUtils.smoothstep(elapsed - cutAt, 0, suspendEnd - cutAt);
              const descendT = elapsed >= suspendEnd
                ? T.MathUtils.smoothstep(elapsed - suspendEnd, 0, bisectAt - suspendEnd)
                : 0;
              const dropT = bisectElapsed >= 0.48
                ? T.MathUtils.smoothstep((bisectElapsed - 0.48) / 0.55, 0, 1)
                : 0;
              const focusY = -INTERIOR_HALF + (isBisect ? T.MathUtils.lerp(2.65, 0.45, dropT) : 2.65);
              scratchTarget.set(deathCam.stageX, focusY, deathCam.stageZ);

              const radius = isBisect
                ? T.MathUtils.lerp(4.75, 5.25, T.MathUtils.smoothstep(bisectElapsed / 1.4, 0, 1))
                : T.MathUtils.lerp(5.65, 4.75, Math.max(hoistT * 0.4, descendT));
              const angle = Math.PI * 0.36 + thirdElapsed * 0.12;
              const shake = isBisect ? Math.exp(-bisectElapsed * 2.9) * 0.18 : 0.014 * descendT;
              const camY = -INTERIOR_HALF + (isBisect
                ? T.MathUtils.lerp(2.95, 2.35, dropT)
                : T.MathUtils.lerp(2.55, 2.95, descendT))
                + Math.sin(elapsed * 42) * shake;
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + Math.cos(elapsed * 35) * shake, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.07 * (1 - descendT * 0.4) + Math.sin(elapsed * 30) * shake * 0.4;

              const burstDecay = isBisect ? Math.exp(-bisectElapsed * 1.4) : 0.22 * descendT;
              trapFx.threshold = T.MathUtils.lerp(0.78, 0.64, burstDecay);
              trapFx.bloom = 0.24 + 0.38 * burstDecay;
              trapFx.streak = 0.10 + 0.20 * burstDecay;
              trapFx.chromatic = 0.0018 + 0.0038 * burstDecay;
              trapFx.vignette = 0.46 + 0.18 * burstDecay;
            } else {
              // Beat 4: Crane orbit aftermath over the two intact bisected halves on the floor
              const aftElapsed = elapsed - craneAt;
              const crane = T.MathUtils.smoothstep(aftElapsed / 1.6, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'pendulum-scythes', dtSec);
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + 0.45, deathCam.stageZ);

              const radius = T.MathUtils.lerp(5.25, 5.85, crane);
              const angle = Math.PI * 0.36 + thirdElapsed * 0.16;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(2.35, 3.85, crane);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.04 * (1 - crane);

              trapFx.threshold = 0.80;
              trapFx.bloom = 0.26;
              trapFx.streak = 0.09;
              trapFx.chromatic = 0.0018;
              trapFx.vignette = 0.48;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.PENDULUM_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'shrapnel-vortex') {
          const cutAt = TRAP_CUTSCENE_TIMING.VORTEX_CUT_AT;
          const impEndV = TRAP_CUTSCENE_TIMING.VORTEX_IMPACT_END;
          const craneAt = impEndV + 1.4;

          if (elapsed < cutAt) {
            // Beat 1 (First person): sweep into center before revealing headless body so no model swap shows during wind-up
            const stepT = T.MathUtils.smoothstep(elapsed / 0.40, 0, 1);
            if (!deathCam.grappleShown && stepT >= 0.98) {
              deathCam.grappleShown = true;
              chamber.showFallen(0, 0, 0);
              chamber.setFallenHeadVisible?.(false);
            }
            if (deathCam.grappleShown) {
              chamber.updateFallenPose('grapple', elapsed, 'shrapnel-vortex', dtSec);
            }

            const stepX = T.MathUtils.lerp(deathCam.originX, 0, stepT);
            const stepY = T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.35, stepT);
            const stepZ = T.MathUtils.lerp(deathCam.originZ, 0.34, stepT);
            const pitchToWind = T.MathUtils.smoothstep(elapsed / 0.95, 0, 1);
            const pitchToBody = elapsed >= 0.95 ? T.MathUtils.smoothstep((elapsed - 0.95) / 0.60, 0, 1) : 0;
            const pitchToUpper = elapsed >= 2.15 ? T.MathUtils.smoothstep((elapsed - 2.15) / 1.00, 0, 1) : 0;
            const pitchStage1 = T.MathUtils.lerp(deathCam.originPitch, -0.34, pitchToWind);
            const pitchStage2 = T.MathUtils.lerp(pitchStage1, -0.92, pitchToBody);
            const basePitch = T.MathUtils.lerp(pitchStage2, -0.45, pitchToUpper);
            const yawDelta = Math.atan2(Math.sin(Math.PI - deathCam.originYaw), Math.cos(Math.PI - deathCam.originYaw));
            const baseYaw = deathCam.originYaw + yawDelta * stepT;

            const vortexGlances = [-0.20, 0.20, -0.30, 0.30, -0.14, 0.18, -0.26, 0.26, 0.04, -0.06];
            let glanceYaw = Math.sin(elapsed * 2.8) * 0.18 * stepT;
            let flinchAmp = 0;
            let whipYaw = 0;
            let whipPitch = 0;
            for (let i = 0; i < VORTEX_IMPALE_TIMES.length; i++) {
              const hitAt = VORTEX_IMPALE_TIMES[i];
              if (elapsed >= hitAt - 0.12 && elapsed < hitAt + 0.32) {
                const w = Math.sin(Math.min(1, (elapsed - (hitAt - 0.12)) / 0.44) * Math.PI);
                glanceYaw += vortexGlances[i] * w;
              }
              if (elapsed >= hitAt && elapsed < hitAt + 0.26) {
                const decay = 1 - (elapsed - hitAt) / 0.26;
                flinchAmp += decay * 0.08;
                const side = (i & 1) ? 1 : -1;
                whipYaw += side * decay * 0.16;
                whipPitch -= decay * 0.10;
              }
            }

            const progressNorm = elapsed / cutAt;
            const buffetShake = 0.018 * progressNorm + flinchAmp;
            eye.position.set(
              T.MathUtils.clamp(stepX + Math.sin(elapsed * 47) * buffetShake * 0.5, -bound, bound),
              stepY - flinchAmp * 0.24 + Math.cos(elapsed * 33) * buffetShake * 0.35,
              T.MathUtils.clamp(stepZ + Math.cos(elapsed * 41) * buffetShake * 0.5, -bound, bound)
            );
            eye.rotation.set(
              basePitch + whipPitch,
              baseYaw + glanceYaw + whipYaw,
              Math.sin(elapsed * 26) * (0.035 * progressNorm + flinchAmp * 1.5)
            );
            trapFx.threshold = 0.80;
            trapFx.bloom = 0.22 + 0.28 * progressNorm + flinchAmp * 0.8;
            trapFx.streak = 0.08 + 0.18 * progressNorm + flinchAmp * 0.45;
            trapFx.chromatic = 0.0016 + 0.0034 * progressNorm + flinchAmp * 0.038;
            trapFx.vignette = 0.46 + 0.18 * progressNorm + flinchAmp * 0.65;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.90);
              chamber.showFallen(0, 0, 0);
              chamber.setFallenHeadVisible?.(true);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < craneAt) {
              // Beat 2 (Third person): wide shot framing the airborne spinning body until the tornado drops it onto the floor
              const impNorm = T.MathUtils.smoothstep(thirdElapsed / Math.max(0.1, craneAt - cutAt), 0, 1);
              chamber.updateFallenPose('impact', thirdElapsed, 'shrapnel-vortex', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + T.MathUtils.lerp(2.45, 0.72, impNorm), 0);
              chamber.getFallenFocus?.(scratchTarget);
              scratchTarget.x *= 0.35;
              scratchTarget.z *= 0.35;

              const radius = T.MathUtils.lerp(6.1, 5.2, impNorm);
              const angle = Math.PI * 0.32 + thirdElapsed * 0.24;
              const shake = Math.exp(-thirdElapsed * 2.2) * 0.16;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(1.45, 2.15, impNorm) + Math.sin(elapsed * 44) * shake;
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + Math.cos(elapsed * 37) * shake, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.10 * (1 - impNorm * 0.35) + Math.sin(elapsed * 30) * shake * 0.4;

              const burstDecay = Math.exp(-thirdElapsed * 1.1);
              trapFx.threshold = T.MathUtils.lerp(0.78, 0.64, burstDecay);
              trapFx.bloom = 0.26 + 0.36 * burstDecay;
              trapFx.streak = 0.10 + 0.18 * burstDecay;
              trapFx.chromatic = 0.0020 + 0.0038 * burstDecay;
              trapFx.vignette = 0.48 + 0.16 * burstDecay;
            } else {
              // Beat 3: Crane orbit aftermath over glass scatter and blood pool
              const aftElapsed = elapsed - craneAt;
              const crane = T.MathUtils.smoothstep(aftElapsed / 1.5, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'shrapnel-vortex', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + T.MathUtils.lerp(0.72, 0.48, crane), 0);
              chamber.getFallenFocus?.(scratchTarget);

              const radius = T.MathUtils.lerp(4.6, 5.4, crane);
              const angle = Math.PI * 0.32 + thirdElapsed * 0.24;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(1.55, 3.65, crane);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.06 * (1 - crane);

              trapFx.threshold = 0.80;
              trapFx.bloom = 0.26;
              trapFx.streak = 0.09;
              trapFx.chromatic = 0.0018;
              trapFx.vignette = 0.48;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.VORTEX_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'flood-chamber') {
          const cutAt = TRAP_CUTSCENE_TIMING.FLOOD_CUT_AT;
          const drainStart = TRAP_CUTSCENE_TIMING.FLOOD_DRAIN_START;
          const drainEnd = TRAP_CUTSCENE_TIMING.FLOOD_DRAIN_END;

          if (elapsed < cutAt) {
            // Beat 1 (First person): look up at top corner sluices pouring water for ~2.6s while floor pools, then get engulfed
            const fillNorm = T.MathUtils.clamp((elapsed - 0.75) / 5.35, 0, 1);
            const stepT = T.MathUtils.smoothstep(elapsed / 0.85, 0, 1);
            const liftStart = 3.05;
            const liftT = elapsed >= liftStart ? T.MathUtils.smoothstep((elapsed - liftStart) / 3.05, 0, 1) : 0;
            const buoyY = T.MathUtils.lerp(deathCam.originY, Math.min(INTERIOR_HALF - 0.85, deathCam.originY + 2.65), liftT);
            const bob = Math.sin(elapsed * 2.5) * 0.14 * liftT;
            let gaspShake = 0;
            for (const gAt of [4.55, 5.20, 5.85, 6.45, 7.05]) {
              if (elapsed >= gAt && elapsed < gAt + 0.34) {
                gaspShake += Math.sin(((elapsed - gAt) / 0.34) * Math.PI) * 0.085;
              }
            }
            const submerged = elapsed >= 4.35 ? T.MathUtils.smoothstep((elapsed - 4.35) / 0.90, 0, 1) : 0;
            const blackout = elapsed >= 6.20 ? T.MathUtils.smoothstep((elapsed - 6.20) / (cutAt - 6.20), 0, 1) : 0;

            let targetPitch = 0.78;
            let panicYaw = Math.sin(elapsed * 1.4) * 0.24 * fillNorm;
            if (elapsed < 0.12) {
              targetPitch = deathCam.originPitch;
              panicYaw = 0;
            } else if (elapsed < 1.45) {
              // Snap up toward the nearest pouring top-corner sluice chute (like flamethrower / acid)
              const pT = T.MathUtils.smoothstep((elapsed - 0.12) / 0.78, 0, 1);
              targetPitch = T.MathUtils.lerp(deathCam.originPitch, 0.54, pT);
              panicYaw = 0.62 * pT;
            } else if (elapsed < 2.30) {
              // Pan across to watch the adjacent top corner pouring water in
              const sT = T.MathUtils.smoothstep((elapsed - 1.45) / 0.85, 0, 1);
              targetPitch = T.MathUtils.lerp(0.54, 0.48, sT);
              panicYaw = T.MathUtils.lerp(0.62, -0.55, sT);
            } else if (elapsed < 3.05) {
              // Glance down at the sealed floor hatch as water pools around boots
              const dT = Math.sin(((elapsed - 2.30) / 0.75) * Math.PI);
              targetPitch = T.MathUtils.lerp(0.42, -0.56, dT);
              panicYaw = T.MathUtils.lerp(-0.55, 0.0, T.MathUtils.smoothstep((elapsed - 2.30) / 0.75, 0, 1));
            } else {
              const upT = T.MathUtils.smoothstep((elapsed - 3.05) / 2.20, 0, 1);
              targetPitch = T.MathUtils.lerp(0.28, 0.78, upT);
            }

            eye.position.set(
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originX, 0, stepT) + Math.sin(elapsed * 33) * gaspShake, -bound, bound),
              T.MathUtils.clamp(buoyY + bob + Math.cos(elapsed * 29) * gaspShake * 0.6, -INTERIOR_HALF + 0.5, INTERIOR_HALF - 0.55),
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originZ, 0, stepT), -bound, bound)
            );
            eye.rotation.set(
              targetPitch + Math.sin(elapsed * 19) * gaspShake * 0.7,
              deathCam.originYaw + panicYaw,
              Math.sin(elapsed * 1.9) * 0.08 * fillNorm + gaspShake * 0.3
            );

            trapFx.threshold = 0.76;
            trapFx.bloom = 0.18 + 0.22 * submerged;
            trapFx.streak = 0.04 + 0.14 * submerged;
            trapFx.chromatic = 0.0012 + 0.0044 * submerged + gaspShake * 0.02;
            trapFx.vignette = T.MathUtils.lerp(0.44, 0.68, submerged) + 0.24 * blackout;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.82);
              chamber.showFallen(0, 0, 0);
            }
            const thirdElapsed = elapsed - cutAt;
            const liveWaterDepth = chamber.getFloodDepth?.() ?? null;
            if (elapsed < drainStart) {
              // Beat 2 (Third person): eerie underwater orbit as drowned explorer floats high like a dead fish
              const floatT = T.MathUtils.smoothstep(thirdElapsed / Math.max(0.1, drainStart - cutAt), 0, 1);
              chamber.updateFallenPose('impact', thirdElapsed, 'flood-chamber', dtSec, liveWaterDepth);
              scratchTarget.set(0, -INTERIOR_HALF + 7.2, 0);
              chamber.getFallenFocus?.(scratchTarget);
              scratchTarget.x *= 0.45;
              scratchTarget.z *= 0.45;

              const radius = 5.6;
              const angle = Math.PI * 0.25 + thirdElapsed * 0.32;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(7.2, 7.6, floatT);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = Math.sin(elapsed * 1.1) * 0.04;

              trapFx.threshold = 0.78;
              trapFx.bloom = 0.30;
              trapFx.streak = 0.12;
              trapFx.chromatic = 0.0034;
              trapFx.vignette = 0.56;
            } else {
              // Beat 3: Chamber drains over 3.0s, floating the limp corpse gently down onto the glistening hatch
              const drainT = T.MathUtils.smoothstep((elapsed - drainStart) / Math.max(0.2, drainEnd - drainStart), 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'flood-chamber', dtSec, liveWaterDepth);
              scratchTarget.set(0, -INTERIOR_HALF + T.MathUtils.lerp(7.2, 0.48, drainT), 0);
              chamber.getFallenFocus?.(scratchTarget);

              const radius = T.MathUtils.lerp(5.6, 5.2, drainT);
              const angle = Math.PI * 0.25 + thirdElapsed * 0.32;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(7.6, 3.0, drainT);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;

              trapFx.threshold = 0.80;
              trapFx.bloom = T.MathUtils.lerp(0.30, 0.22, drainT);
              trapFx.streak = T.MathUtils.lerp(0.12, 0.07, drainT);
              trapFx.chromatic = T.MathUtils.lerp(0.0034, 0.0016, drainT);
              trapFx.vignette = T.MathUtils.lerp(0.56, 0.46, drainT);
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.FLOOD_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'sentinel-sphere') {
          const latchAt = TRAP_CUTSCENE_TIMING.SPHERE_LATCH_AT;
          const cutAt = TRAP_CUTSCENE_TIMING.SPHERE_CUT_AT;
          const detachAt = TRAP_CUTSCENE_TIMING.SPHERE_DETACH_AT;

          if (elapsed < cutAt) {
            // Beat 1 (First person): track swooping sphere, watch hover lock-on & lunge, endure 1.1s of forehead drilling
            const stepT = T.MathUtils.smoothstep(elapsed / 0.55, 0, 1);
            const camX = T.MathUtils.lerp(deathCam.originX, 0, stepT);
            const camY = T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.15, stepT);
            const camZ = T.MathUtils.lerp(deathCam.originZ, 0, stepT);

            if (elapsed < latchAt) {
              computeSentinelSpherePos(elapsed, scratchTarget);
              const lungeT = elapsed >= TRAP_CUTSCENE_TIMING.SPHERE_LUNGE_AT
                ? T.MathUtils.smoothstep((elapsed - TRAP_CUTSCENE_TIMING.SPHERE_LUNGE_AT) / Math.max(0.05, latchAt - TRAP_CUTSCENE_TIMING.SPHERE_LUNGE_AT), 0, 1)
                : 0;
              const shake = 0.014 + lungeT * 0.035;
              eye.position.set(
                T.MathUtils.clamp(camX + Math.sin(elapsed * 47) * shake * 0.5, -bound, bound),
                camY + Math.cos(elapsed * 41) * shake * 0.4,
                T.MathUtils.clamp(camZ, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = Math.sin(elapsed * 22) * (0.02 + lungeT * 0.05);

              trapFx.threshold = 0.80;
              trapFx.bloom = 0.20 + 0.22 * lungeT;
              trapFx.streak = 0.08 + 0.16 * lungeT;
              trapFx.chromatic = 0.0014 + 0.0032 * lungeT;
              trapFx.vignette = 0.44 + 0.14 * lungeT;
            } else {
              const drillT = T.MathUtils.clamp((elapsed - latchAt) / Math.max(0.05, cutAt - latchAt), 0, 1);
              const vib = 0.055 + 0.035 * drillT;
              scratchTarget.set(0, -INTERIOR_HALF + 5.15, 0.68);
              eye.position.set(
                Math.sin(elapsed * 78) * vib * 0.55,
                -INTERIOR_HALF + 5.15 + Math.cos(elapsed * 71) * vib * 0.45,
                -0.14 * drillT
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = Math.sin(elapsed * 64) * (0.06 + 0.07 * drillT);

              trapFx.threshold = 0.68;
              trapFx.bloom = 0.34 + 0.28 * drillT;
              trapFx.streak = 0.14 + 0.20 * drillT;
              trapFx.chromatic = 0.0042 + 0.0046 * drillT;
              trapFx.vignette = T.MathUtils.lerp(0.55, 0.88, drillT);
            }
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.92);
              chamber.showFallen(0, 0, 0);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < detachAt) {
              // Beat 2 (Third person): side-profile cut framing explorer's head, latched sphere, and horizontal +Z blood jet
              const impT = T.MathUtils.smoothstep(thirdElapsed / Math.max(0.1, detachAt - cutAt), 0, 1);
              chamber.updateFallenPose('impact', thirdElapsed, 'sentinel-sphere', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + 4.95, 0);
              chamber.getFallenFocus?.(scratchTarget);
              scratchTarget.y = T.MathUtils.lerp(-INTERIOR_HALF + 4.95, scratchTarget.y + 0.65, impT);
              scratchTarget.z += 0.85 * (1 - impT * 0.5);

              const radius = T.MathUtils.lerp(4.8, 4.5, impT);
              const angle = T.MathUtils.lerp(1.48, 1.62, impT);
              const shake = Math.exp(-thirdElapsed * 1.4) * 0.08;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(5.05, 3.6, impT) + Math.sin(elapsed * 52) * shake;
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.08 * (1 - impT);

              trapFx.threshold = 0.74;
              trapFx.bloom = 0.28 + 0.20 * (1 - impT);
              trapFx.streak = 0.10 + 0.12 * (1 - impT);
              trapFx.chromatic = 0.0024 + 0.0024 * (1 - impT);
              trapFx.vignette = 0.50;
            } else {
              // Beat 3: Crane orbit aftermath over fallen explorer & orbiting sphere
              const aftElapsed = elapsed - detachAt;
              const crane = T.MathUtils.smoothstep(aftElapsed / 1.5, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'sentinel-sphere', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + 0.55, 0);
              chamber.getFallenFocus?.(scratchTarget);

              const radius = T.MathUtils.lerp(4.3, 5.2, crane);
              const angle = 0.68 + aftElapsed * 0.26;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(2.2, 3.6, crane);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;

              trapFx.threshold = 0.80;
              trapFx.bloom = 0.24;
              trapFx.streak = 0.08;
              trapFx.chromatic = 0.0018;
              trapFx.vignette = 0.48;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.SPHERE_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'gamma-pulse') {
          const cutAt = TRAP_CUTSCENE_TIMING.GAMMA_CUT_AT;
          const coolStart = TRAP_CUTSCENE_TIMING.GAMMA_COOL_START;
          const cornerX = 4.6;
          const cornerZ = 4.6;
          const cornerYaw = Math.atan2(-cornerX, -cornerZ);

          if (elapsed < cutAt) {
            // Beat 1 (First person): sprint into corner, whip around, watch shielded core drop & open into blinding flash
            const runT = T.MathUtils.smoothstep(elapsed / 1.15, 0, 1);
            const runBob = elapsed < 1.18 ? Math.abs(Math.sin(elapsed * 16)) * 0.16 * (1 - runT * 0.3) : 0;
            const cx = T.MathUtils.lerp(deathCam.originX, cornerX, runT);
            const cz = T.MathUtils.lerp(deathCam.originZ, cornerZ, runT);
            const cy = deathCam.originY + runBob;
            const openT = elapsed >= TRAP_CUTSCENE_TIMING.GAMMA_OPEN_AT
              ? T.MathUtils.smoothstep((elapsed - TRAP_CUTSCENE_TIMING.GAMMA_OPEN_AT) / Math.max(0.05, cutAt - TRAP_CUTSCENE_TIMING.GAMMA_OPEN_AT), 0, 1)
              : 0;
            const flashT = elapsed >= TRAP_CUTSCENE_TIMING.GAMMA_FLASH_AT - 0.12
              ? T.MathUtils.smoothstep((elapsed - (TRAP_CUTSCENE_TIMING.GAMMA_FLASH_AT - 0.12)) / 0.22, 0, 1)
              : 0;

            eye.position.set(
              T.MathUtils.clamp(cx + (Math.sin(elapsed * 44) * 0.03 * openT), -bound, bound),
              cy + Math.cos(elapsed * 37) * 0.02 * openT,
              T.MathUtils.clamp(cz, -bound, bound)
            );
            if (elapsed < 0.90) {
              const lookYaw = Math.atan2(cornerX - deathCam.originX, cornerZ - deathCam.originZ);
              const dYaw = Math.atan2(Math.sin(lookYaw + Math.PI - deathCam.originYaw), Math.cos(lookYaw + Math.PI - deathCam.originYaw));
              eye.rotation.set(T.MathUtils.lerp(deathCam.originPitch, -0.06, runT), deathCam.originYaw + dYaw * T.MathUtils.smoothstep(elapsed / 0.35, 0, 1), Math.sin(elapsed * 16) * 0.03);
            } else {
              const turnT = T.MathUtils.smoothstep((elapsed - 0.90) / 0.75, 0, 1);
              scratchTarget.set(0, -INTERIOR_HALF + T.MathUtils.lerp(6.4, 4.2, turnT), 0);
              eye.lookAt(scratchTarget);
              if (turnT < 1) {
                const targetYaw = eye.rotation.y;
                const lookYaw = Math.atan2(cornerX - deathCam.originX, cornerZ - deathCam.originZ) + Math.PI;
                const dy = Math.atan2(Math.sin(targetYaw - lookYaw), Math.cos(targetYaw - lookYaw));
                eye.rotation.y = lookYaw + dy * turnT;
              }
              eye.rotation.z = Math.sin(elapsed * 31) * 0.03 * openT;
            }

            trapFx.threshold = T.MathUtils.lerp(0.80, 0.42, openT);
            trapFx.bloom = 0.22 + 1.03 * Math.max(openT * 0.75, flashT);
            trapFx.streak = 0.08 + 0.47 * Math.max(openT * 0.7, flashT);
            trapFx.chromatic = 0.0014 + 0.0068 * openT;
            trapFx.vignette = T.MathUtils.lerp(0.46, 0.22, flashT);
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.95);
              chamber.showFallen(cornerX, cornerZ, cornerYaw);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < coolStart) {
              // Beat 2 (Third person): watch corner explorer instantly melt down to a glowing Cherenkov skeleton
              const impT = T.MathUtils.smoothstep(thirdElapsed / Math.max(0.1, coolStart - cutAt), 0, 1);
              chamber.updateFallenPose('impact', thirdElapsed, 'gamma-pulse', dtSec);
              scratchTarget.set(cornerX, -INTERIOR_HALF + 2.8, cornerZ);
              chamber.getFallenFocus?.(scratchTarget);
              scratchTarget.y = T.MathUtils.lerp(-INTERIOR_HALF + 3.2, scratchTarget.y, impT);

              const camX = T.MathUtils.lerp(1.2, 0.8, impT);
              const camZ = T.MathUtils.lerp(1.6, 1.2, impT);
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(2.8, 3.2, impT);
              eye.position.set(camX, camY, camZ);
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.05 * (1 - impT);

              const flashDecay = Math.exp(-thirdElapsed * 2.1);
              trapFx.threshold = T.MathUtils.lerp(0.76, 0.48, flashDecay);
              trapFx.bloom = 0.28 + 0.65 * flashDecay;
              trapFx.streak = 0.12 + 0.34 * flashDecay;
              trapFx.chromatic = 0.0022 + 0.0044 * flashDecay;
              trapFx.vignette = 0.48;
            } else {
              // Beat 3: Cooling glowing skeleton resting in the corner
              const aftElapsed = elapsed - coolStart;
              const crane = T.MathUtils.smoothstep(aftElapsed / 1.6, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'gamma-pulse', dtSec);
              scratchTarget.set(cornerX, -INTERIOR_HALF + 0.55, cornerZ);
              chamber.getFallenFocus?.(scratchTarget);

              const orbAng = Math.PI * 1.25 + aftElapsed * 0.22;
              const radius = T.MathUtils.lerp(4.4, 5.2, crane);
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(3.2, 3.85, crane);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(orbAng) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(orbAng) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;

              trapFx.threshold = 0.80;
              trapFx.bloom = 0.24;
              trapFx.streak = 0.08;
              trapFx.chromatic = 0.0018;
              trapFx.vignette = 0.48;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.GAMMA_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'abyss-drop') {
          const cutAt = TRAP_CUTSCENE_TIMING.ABYSS_CUT_AT;
          const plummetAt = TRAP_CUTSCENE_TIMING.ABYSS_PLUMMET_AT;

          if (elapsed < cutAt) {
            // Beat 1 (First person): look straight down as bolts pop and all 8 slabs + center hatch dismantle beneath your boots
            const stepT = T.MathUtils.smoothstep(elapsed / 0.55, 0, 1);
            const lookDownT = T.MathUtils.smoothstep(elapsed / 0.65, 0, 1);
            const hatchWatchT = T.MathUtils.smoothstep((elapsed - 2.45) / 0.85, 0, 1);
            const rattleAmp = 0.015 + 0.045 * T.MathUtils.smoothstep(elapsed / cutAt, 0, 1);
            eye.position.set(
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originX, 0, stepT) + Math.sin(elapsed * 49) * rattleAmp, -bound, bound),
              T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.15, stepT) + Math.cos(elapsed * 43) * rattleAmp * 0.5,
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originZ, 0, stepT), -bound, bound)
            );
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, T.MathUtils.lerp(-1.18, -1.36, hatchWatchT), lookDownT),
              deathCam.originYaw + Math.sin(elapsed * 2.4) * 0.45 * lookDownT,
              Math.sin(elapsed * 31) * 0.03 * lookDownT
            );

            trapFx.threshold = 0.80;
            trapFx.bloom = 0.20;
            trapFx.streak = 0.06;
            trapFx.chromatic = 0.0014 + 0.0022 * (elapsed / cutAt);
            trapFx.vignette = 0.46 + 0.14 * (elapsed / cutAt);
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.82);
              chamber.showFallen(0, 0, 0);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < plummetAt) {
              // Beat 2 (Third person): Wile E. Coyote mid-air hover & cheerful goodbye wave at the camera
              chamber.setFallenVerticalOffset?.(0);
              chamber.updateFallenPose('impact', thirdElapsed, 'abyss-drop', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + 3.25, 0);
              const radius = 5.4;
              const angle = 0.22;
              eye.position.set(
                Math.sin(angle) * radius,
                -INTERIOR_HALF + 3.6,
                Math.cos(angle) * radius
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;

              trapFx.threshold = 0.80;
              trapFx.bloom = 0.22;
              trapFx.streak = 0.07;
              trapFx.chromatic = 0.0016;
              trapFx.vignette = 0.46;
            } else {
              const resealStart = TRAP_CUTSCENE_TIMING.ABYSS_RESEAL_START;
              const pullStart = resealStart - 0.35;
              const orbitStart = resealStart + 2.85;
              if (elapsed < pullStart) {
                // Beat 3: Plummet Wile E. Coyote style straight down into the pitch-black shaft
                const fallT = elapsed - plummetAt;
                const dropOffset = Math.min(54, 0.5 * 38 * fallT * fallT);
                chamber.setFallenVerticalOffset?.(-dropOffset);
                chamber.updateFallenPose('fallen', thirdElapsed, 'abyss-drop', dtSec);
                const edgeT = T.MathUtils.smoothstep(fallT / 0.85, 0, 1);
                scratchTarget.set(0, -INTERIOR_HALF - Math.min(48, dropOffset), 0);
                eye.position.set(
                  T.MathUtils.lerp(Math.sin(0.22) * 5.4, 1.4, edgeT),
                  -INTERIOR_HALF + T.MathUtils.lerp(3.6, 2.8, edgeT),
                  T.MathUtils.lerp(Math.cos(0.22) * 5.4, 2.6, edgeT)
                );
                eye.lookAt(scratchTarget);
                eye.rotation.z = 0;

                trapFx.threshold = 0.80;
                trapFx.bloom = 0.20;
                trapFx.streak = 0.06;
                trapFx.chromatic = 0.0020;
                trapFx.vignette = T.MathUtils.lerp(0.46, 0.68, edgeT);
              } else if (elapsed < orbitStart) {
                // Beat 4: Pull camera out wide and high to watch the floor reassemble in reverse
                chamber.setFallenVerticalOffset?.(-54);
                const pullT = T.MathUtils.smoothstep((elapsed - pullStart) / 1.15, 0, 1);
                const endX = Math.sin(0.55) * 5.75;
                const endZ = Math.cos(0.55) * 5.75;
                scratchTarget.set(
                  0,
                  T.MathUtils.lerp(-INTERIOR_HALF - 48, -INTERIOR_HALF + 0.4, pullT),
                  0
                );
                eye.position.set(
                  T.MathUtils.lerp(1.4, endX, pullT),
                  -INTERIOR_HALF + T.MathUtils.lerp(2.8, 5.6, pullT),
                  T.MathUtils.lerp(2.6, endZ, pullT)
                );
                eye.lookAt(scratchTarget);
                eye.rotation.z = 0;

                trapFx.threshold = 0.80;
                trapFx.bloom = 0.20;
                trapFx.streak = 0.06;
                trapFx.chromatic = T.MathUtils.lerp(0.0020, 0.0014, pullT);
                trapFx.vignette = T.MathUtils.lerp(0.68, 0.44, pullT);
              } else {
                // Beat 5: Leisurely smug orbit around the spotless empty room
                chamber.setFallenVerticalOffset?.(-54);
                const orbitT = elapsed - orbitStart;
                const gazeT = T.MathUtils.smoothstep(orbitT / 1.4, 0, 1);
                const angle = 0.55 + 0.28 * (orbitT - 0.55 * (1 - Math.exp(-orbitT / 0.55)));
                const radius = 5.75;
                eye.position.set(
                  Math.sin(angle) * radius,
                  -INTERIOR_HALF + 5.6 + Math.sin(orbitT * 0.55) * 0.28 * gazeT,
                  Math.cos(angle) * radius
                );
                scratchTarget.set(
                  0,
                  T.MathUtils.lerp(-INTERIOR_HALF + 0.4, -INTERIOR_HALF + 3.2, gazeT),
                  0
                );
                eye.lookAt(scratchTarget);
                eye.rotation.z = 0;

                trapFx.threshold = 0.80;
                trapFx.bloom = 0.20;
                trapFx.streak = 0.06;
                trapFx.chromatic = 0.0014;
                trapFx.vignette = 0.44;
              }
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.ABYSS_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'sentry-turrets') {
          const fireStart = TRAP_CUTSCENE_TIMING.TURRET_FIRE_START;
          const cutAt = TRAP_CUTSCENE_TIMING.TURRET_CUT_AT;
          const dropAt = TRAP_CUTSCENE_TIMING.TURRET_DROP_AT;
          const stopAt = TRAP_CUTSCENE_TIMING.TURRET_STOP_AT;

          if (elapsed < cutAt) {
            // Beat 1 (First person): pods drop from ceiling & red target lasers lock onto chest before first burst hits
            const stepT = T.MathUtils.smoothstep(elapsed / 0.55, 0, 1);
            const lookT = T.MathUtils.smoothstep(elapsed / 0.72, 0, 1);
            const firingNow = elapsed >= fireStart;
            const recoil = firingNow ? Math.sin(elapsed * 58) * 0.11 : 0;
            eye.position.set(
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originX, 0, stepT) + recoil * 0.5, -bound, bound),
              T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.15, stepT) - Math.abs(recoil) * 0.4,
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originZ, 0, stepT) + Math.abs(recoil) * 0.8, -bound, bound)
            );
            scratchTarget.set(-INTERIOR_HALF + 1.15, INTERIOR_HALF - 0.85, -INTERIOR_HALF + 1.15);
            const podYaw = Math.atan2(-(scratchTarget.x - eye.position.x), -(scratchTarget.z - eye.position.z));
            const podPitch = Math.atan2(scratchTarget.y - eye.position.y, Math.hypot(scratchTarget.x - eye.position.x, scratchTarget.z - eye.position.z));
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, podPitch, lookT) + recoil * 0.45,
              T.MathUtils.lerp(deathCam.originYaw, podYaw, lookT) - recoil * 0.25,
              recoil * 0.35
            );
            trapFx.threshold = firingNow ? 0.58 : 0.80;
            trapFx.bloom = firingNow ? 0.56 : 0.24;
            trapFx.streak = firingNow ? 0.30 : 0.10;
            trapFx.chromatic = firingNow ? 0.0065 : 0.0018;
            trapFx.vignette = firingNow ? 0.62 : 0.48;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.92);
              chamber.showFallen(deathCam.stageX, deathCam.stageZ, deathCam.originYaw);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < stopAt) {
              // Beat 2 (Third person): low-angle RoboCop boardroom framing as twin .50-cal turrets shred the victim
              const barrageT = (elapsed - cutAt) / Math.max(0.5, stopAt - cutAt);
              const dropT = T.MathUtils.smoothstep((elapsed - dropAt) / 0.65, 0, 1);
              const settle = 1 - T.MathUtils.smoothstep((elapsed - (stopAt - 0.45)) / 0.45, 0, 1);
              const shake = (0.095 + 0.045 * Math.abs(Math.sin(elapsed * 58))) * settle;
              chamber.updateFallenPose('impact', thirdElapsed, 'sentry-turrets', dtSec);
              scratchTarget.set(
                deathCam.stageX,
                -INTERIOR_HALF + T.MathUtils.lerp(3.15, 0.72, dropT),
                deathCam.stageZ
              );
              const angle = 0.42 + barrageT * 0.28;
              const radius = T.MathUtils.lerp(5.55, 5.15, barrageT);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + Math.sin(elapsed * 58) * shake, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(2.15, 2.65, dropT) + Math.cos(elapsed * 51) * shake * 0.75,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius + Math.cos(elapsed * 43) * shake * 0.5, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = Math.sin(elapsed * 47) * 0.032 * settle;

              trapFx.threshold = 0.64;
              trapFx.bloom = 0.36 + 0.16 * Math.abs(Math.sin(elapsed * 58)) * settle;
              trapFx.streak = 0.18;
              trapFx.chromatic = 0.0038;
              trapFx.vignette = 0.56;
            } else {
              // Beat 3: slow crane-up orbit over the brass-carpeted, blood-drenched aftermath
              const aftElapsed = elapsed - stopAt;
              const craneT = T.MathUtils.smoothstep(aftElapsed / 1.4, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'sentry-turrets', dtSec);
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + 0.55, deathCam.stageZ);
              chamber.getFallenFocus?.(scratchTarget);
              scratchTarget.set(
                T.MathUtils.lerp(deathCam.stageX, scratchTarget.x, craneT),
                T.MathUtils.lerp(-INTERIOR_HALF + 0.72, scratchTarget.y, craneT),
                T.MathUtils.lerp(deathCam.stageZ, scratchTarget.z, craneT)
              );
              const angle = 0.70 + 0.08 * aftElapsed + 0.18 * (aftElapsed - 0.65 * (1 - Math.exp(-aftElapsed / 0.65)));
              const radius = T.MathUtils.lerp(5.15, 5.70, craneT);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(2.65, 4.35, craneT),
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;

              trapFx.threshold = T.MathUtils.lerp(0.64, 0.78, craneT);
              trapFx.bloom = T.MathUtils.lerp(0.36, 0.22, craneT);
              trapFx.streak = T.MathUtils.lerp(0.18, 0.07, craneT);
              trapFx.chromatic = T.MathUtils.lerp(0.0038, 0.0016, craneT);
              trapFx.vignette = T.MathUtils.lerp(0.56, 0.48, craneT);
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.TURRET_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'hemorrhage-dart') {
          const strikeAt = TRAP_CUTSCENE_TIMING.DART_STRIKE_AT;
          const pullAt = TRAP_CUTSCENE_TIMING.DART_PULL_AT;
          const volleyAt = TRAP_CUTSCENE_TIMING.DART_VOLLEY_AT;
          const cutAt = TRAP_CUTSCENE_TIMING.DART_CUT_AT;
          const burstAt = TRAP_CUTSCENE_TIMING.DART_BURST_AT;
          const orbitStart = burstAt + 0.65;

          if (elapsed < cutAt) {
            // Beat 1 (First person): real headless explorer looks down at chest dart, reaches with real arm & inspects it
            const stepT = T.MathUtils.smoothstep(elapsed / 0.42, 0, 1);
            if (!deathCam.grappleShown && stepT >= 0.98) {
              deathCam.grappleShown = true;
              chamber.showFallen(deathCam.stageX, deathCam.stageZ, Math.PI);
              chamber.setFallenHeadVisible?.(false);
            }
            if (deathCam.grappleShown) {
              chamber.updateFallenPose('grapple', elapsed, 'hemorrhage-dart', dtSec);
            }
            let targetPitch = -0.05;
            let flinch = 0;
            if (elapsed < strikeAt) {
              targetPitch = -0.05;
            } else if (elapsed < pullAt) {
              const downT = T.MathUtils.smoothstep((elapsed - strikeAt) / 0.35, 0, 1);
              targetPitch = T.MathUtils.lerp(-0.05, -1.02, downT);
              flinch = Math.exp(-(elapsed - strikeAt) * 14) * Math.sin(elapsed * 58) * 0.08;
            } else {
              const upT = T.MathUtils.smoothstep((elapsed - pullAt) / 0.48, 0, 1);
              targetPitch = T.MathUtils.lerp(-1.02, -0.34, upT);
              if (elapsed >= volleyAt) {
                flinch = Math.sin(elapsed * 66) * 0.055;
              } else if (elapsed > volleyAt - 0.45) {
                const gutT = (elapsed - (volleyAt - 0.45)) / 0.45;
                flinch = Math.sin(elapsed * 62) * 0.022 * gutT;
              }
            }
            eye.position.set(
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originX, deathCam.stageX, stepT) + flinch * 0.4, -bound, bound),
              T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.68, stepT) + Math.abs(flinch) * 0.25,
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originZ, deathCam.stageZ - 0.42, stepT), -bound, bound)
            );
            const yawNorm = ((deathCam.originYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, targetPitch, stepT) + flinch,
              T.MathUtils.lerp(yawNorm, 0, stepT),
              flinch * 0.6
            );

            trapFx.threshold = 0.80;
            trapFx.bloom = elapsed >= volleyAt ? 0.34 : elapsed >= strikeAt ? 0.24 : 0.20;
            trapFx.streak = elapsed >= volleyAt ? 0.14 : 0.06;
            trapFx.chromatic = elapsed >= volleyAt ? 0.0042 : elapsed > volleyAt - 0.45 ? 0.0028 : 0.0014;
            trapFx.vignette = elapsed >= pullAt ? 0.48 : 0.44;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.88);
              chamber.setFallenHeadVisible?.(true);
              chamber.showFallen(deathCam.stageX, deathCam.stageZ, 0);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < orbitStart) {
              // Beat 2 (Third person): immediate violent swelling & hyperbaric explosion
              const beatT = (elapsed - cutAt) / Math.max(0.2, orbitStart - cutAt);
              const popActive = elapsed >= burstAt;
              const settle = popActive ? 1 - T.MathUtils.smoothstep((elapsed - burstAt) / 0.65, 0, 1) : 0;
              const shake = popActive ? 0.14 * settle : 0.015 * ((elapsed - cutAt) / Math.max(0.2, burstAt - cutAt));
              chamber.updateFallenPose('impact', thirdElapsed, 'hemorrhage-dart', dtSec);
              const focusY = popActive
                ? T.MathUtils.lerp(2.75, 0.72, T.MathUtils.smoothstep((elapsed - burstAt) / 0.65, 0, 1))
                : 2.75;
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + focusY, deathCam.stageZ);
              const angle = 0.25 + beatT * 0.17;
              const radius = T.MathUtils.lerp(4.65, 5.05, beatT);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + Math.sin(elapsed * 64) * shake, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(2.75, 2.95, beatT) + Math.cos(elapsed * 55) * shake * 0.7,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = Math.sin(elapsed * 49) * 0.04 * settle;

              trapFx.threshold = popActive ? T.MathUtils.lerp(0.60, 0.78, 1 - settle) : 0.74;
              trapFx.bloom = popActive ? T.MathUtils.lerp(0.46, 0.24, 1 - settle) : 0.28;
              trapFx.streak = popActive ? T.MathUtils.lerp(0.22, 0.08, 1 - settle) : 0.10;
              trapFx.chromatic = popActive ? T.MathUtils.lerp(0.0062, 0.0018, 1 - settle) : 0.0030;
              trapFx.vignette = popActive ? 0.56 : 0.52;
            } else {
              // Beat 3: smooth crane orbit over crimson walls, floor pool, and giblets
              const aftElapsed = elapsed - orbitStart;
              const craneT = T.MathUtils.smoothstep(aftElapsed / 1.4, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'hemorrhage-dart', dtSec);
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + 0.55, deathCam.stageZ);
              chamber.getFallenFocus?.(scratchTarget);
              scratchTarget.set(
                T.MathUtils.lerp(deathCam.stageX, scratchTarget.x, craneT),
                T.MathUtils.lerp(-INTERIOR_HALF + 0.72, scratchTarget.y, craneT),
                T.MathUtils.lerp(deathCam.stageZ, scratchTarget.z, craneT)
              );
              const angle = 0.42 + 0.09 * aftElapsed + 0.17 * (aftElapsed - 0.65 * (1 - Math.exp(-aftElapsed / 0.65)));
              const radius = T.MathUtils.lerp(5.05, 5.65, craneT);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(2.95, 4.35, craneT),
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;

              trapFx.threshold = T.MathUtils.lerp(0.78, 0.80, craneT);
              trapFx.bloom = T.MathUtils.lerp(0.24, 0.20, craneT);
              trapFx.streak = T.MathUtils.lerp(0.08, 0.06, craneT);
              trapFx.chromatic = T.MathUtils.lerp(0.0018, 0.0014, craneT);
              trapFx.vignette = T.MathUtils.lerp(0.56, 0.48, craneT);
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.DART_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'vacuum-breach') {
          const cutAt = TRAP_CUTSCENE_TIMING.VAC_CUT_AT;
          const extrudeAt = TRAP_CUTSCENE_TIMING.VAC_EXTRUDE_AT;
          const sealAt = TRAP_CUTSCENE_TIMING.VAC_SEAL_AT;

          if (elapsed < cutAt) {
            // Beat 1 (First person): hurricane drag straight toward the -Z suction grate lifting boots off the floor
            const pullT = T.MathUtils.smoothstep(elapsed / cutAt, 0, 1);
            const shake = 0.03 + 0.09 * pullT;
            eye.position.set(
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originX, 0, pullT) + Math.sin(elapsed * 54) * shake, -bound, bound),
              T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 4.15, pullT * pullT) + Math.cos(elapsed * 47) * shake * 0.6,
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originZ, -INTERIOR_HALF + 1.45, pullT * pullT), -bound, bound)
            );
            const yawNorm = ((deathCam.originYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, -0.06, pullT),
              T.MathUtils.lerp(yawNorm, 0, pullT),
              Math.sin(elapsed * 34) * 0.08 * pullT
            );
            trapFx.threshold = 0.78;
            trapFx.bloom = 0.22 + 0.14 * pullT;
            trapFx.streak = 0.12 + 0.20 * pullT;
            trapFx.chromatic = 0.0020 + 0.0040 * pullT;
            trapFx.vignette = 0.48 + 0.22 * pullT;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.90);
              // Face-first against the -Z vacuum grate matching Beat 1's dive
              chamber.showFallen(0, -INTERIOR_HALF + 0.55, Math.PI);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < sealAt) {
              const extActive = elapsed >= extrudeAt;
              const beatFrac = (elapsed - cutAt) / Math.max(0.1, sealAt - cutAt);
              const settle = extActive ? 1 - T.MathUtils.smoothstep((elapsed - (sealAt - 0.4)) / 0.4, 0, 1) : 1;
              const shake = (extActive ? 0.085 : 0.03) * settle;
              chamber.updateFallenPose('impact', thirdElapsed, 'vacuum-breach', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + 3.65, -INTERIOR_HALF + 0.55);
              const angle = T.MathUtils.lerp(0.72, 1.05, beatFrac);
              const radius = 5.15;
              eye.position.set(
                T.MathUtils.clamp(Math.sin(angle) * radius + Math.sin(elapsed * 52) * shake, -bound, bound),
                -INTERIOR_HALF + 3.25 + Math.cos(elapsed * 46) * shake * 0.6,
                T.MathUtils.clamp(-INTERIOR_HALF + 1.15 + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = Math.sin(elapsed * 38) * 0.025 * settle;
              trapFx.threshold = 0.72;
              trapFx.bloom = extActive ? 0.34 : 0.24;
              trapFx.streak = extActive ? 0.20 : 0.10;
              trapFx.chromatic = extActive ? 0.0042 : 0.0022;
              trapFx.vignette = 0.54;
            } else {
              const aftElapsed = elapsed - sealAt;
              const craneT = T.MathUtils.smoothstep(aftElapsed / 1.4, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'vacuum-breach', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + T.MathUtils.lerp(3.65, 2.25, craneT), -INTERIOR_HALF + 0.55);
              const startAngle = 1.05;
              const angle = startAngle + 0.09 * aftElapsed + 0.17 * (aftElapsed - 0.65 * (1 - Math.exp(-aftElapsed / 0.65)));
              const radius = T.MathUtils.lerp(5.15, 5.75, craneT);
              eye.position.set(
                T.MathUtils.clamp(Math.sin(angle) * radius, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(3.25, 4.15, craneT),
                T.MathUtils.clamp(-INTERIOR_HALF + 1.15 + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;
              trapFx.threshold = T.MathUtils.lerp(0.72, 0.80, craneT);
              trapFx.bloom = T.MathUtils.lerp(0.34, 0.20, craneT);
              trapFx.streak = T.MathUtils.lerp(0.20, 0.06, craneT);
              trapFx.chromatic = T.MathUtils.lerp(0.0042, 0.0014, craneT);
              trapFx.vignette = T.MathUtils.lerp(0.54, 0.46, craneT);
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.VAC_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'iron-maiden') {
          const slamAt = TRAP_CUTSCENE_TIMING.MAIDEN_SLAM_AT;
          const cutAt = TRAP_CUTSCENE_TIMING.MAIDEN_CUT_AT;
          const openAt = TRAP_CUTSCENE_TIMING.MAIDEN_OPEN_AT;
          const orbitStart = openAt + 1.15;

          if (elapsed < cutAt) {
            // Beat 1 (First person telegraph): look down at glowing floor seam & steam, then whip left/right as spiked iron walls rise
            const stepT = T.MathUtils.smoothstep(elapsed / 0.42, 0, 1);
            const lookDownT = elapsed < 0.55
              ? T.MathUtils.smoothstep(elapsed / 0.28, 0, 1)
              : 1 - T.MathUtils.smoothstep((elapsed - 0.55) / 0.35, 0, 1);
            const lookPan = elapsed >= 0.55 ? Math.sin((elapsed - 0.55) * 7.8) * 0.92 : 0;
            const shake = elapsed >= 0.35 ? 0.028 * Math.sin(elapsed * 52) : 0;
            eye.position.set(
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originX, deathCam.stageX, stepT) + shake, -bound, bound),
              T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.15, stepT) + Math.abs(shake) * 0.5,
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originZ, deathCam.stageZ, stepT), -bound, bound)
            );
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, T.MathUtils.lerp(-0.08, -0.68, lookDownT), stepT),
              T.MathUtils.lerp(deathCam.originYaw, lookPan, stepT),
              shake * 0.5
            );
            trapFx.threshold = 0.80;
            trapFx.bloom = 0.22 + 0.08 * lookDownT;
            trapFx.streak = 0.06;
            trapFx.chromatic = 0.0018;
            trapFx.vignette = 0.48;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.86);
              chamber.showFallen(deathCam.stageX, deathCam.stageZ, 0);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < orbitStart) {
              // Beat 2 (Third person): watch wide-open spiked clamshell swing shut, SLAM, shudder & leak blood, then open & flop corpse
              const isOpen = elapsed >= openAt;
              const isSealed = elapsed >= slamAt && !isOpen;
              const slamShock = isSealed ? Math.exp(-(elapsed - slamAt) * 4.2) * 0.14 : 0;
              const shudder = isSealed ? Math.sin(elapsed * 48) * (0.042 + slamShock) : 0;
              const beatFrac = (elapsed - cutAt) / Math.max(0.1, orbitStart - cutAt);
              chamber.updateFallenPose('impact', thirdElapsed, 'iron-maiden', dtSec);
              const focusY = isOpen
                ? T.MathUtils.lerp(2.65, 0.85, T.MathUtils.smoothstep((elapsed - openAt) / 0.9, 0, 1))
                : 2.65;
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + focusY, deathCam.stageZ);
              const angle = T.MathUtils.lerp(0.32, 0.62, beatFrac);
              const radius = 5.65;
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + shudder, -bound, bound),
                -INTERIOR_HALF + 2.85 + Math.cos(elapsed * 42) * Math.abs(shudder) * 0.6,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = slamShock * Math.sin(elapsed * 44) * 0.22;
              trapFx.threshold = isSealed ? 0.72 : 0.78;
              trapFx.bloom = isSealed ? 0.28 : 0.22;
              trapFx.streak = isSealed ? 0.12 : 0.06;
              trapFx.chromatic = isSealed ? 0.0028 + slamShock * 0.015 : 0.0018;
              trapFx.vignette = 0.50;
            } else {
              const aftElapsed = elapsed - orbitStart;
              const craneT = T.MathUtils.smoothstep(aftElapsed / 1.4, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'iron-maiden', dtSec);
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + 0.55, deathCam.stageZ);
              chamber.getFallenFocus?.(scratchTarget);
              scratchTarget.set(
                T.MathUtils.lerp(deathCam.stageX, scratchTarget.x, craneT),
                T.MathUtils.lerp(-INTERIOR_HALF + 0.85, scratchTarget.y, craneT),
                T.MathUtils.lerp(deathCam.stageZ, scratchTarget.z, craneT)
              );
              const startAngle = 0.62;
              const angle = startAngle + 0.07 * aftElapsed + 0.19 * (aftElapsed - 0.65 * (1 - Math.exp(-aftElapsed / 0.65)));
              const radius = T.MathUtils.lerp(5.65, 5.80, craneT);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(2.85, 4.25, craneT),
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;
              trapFx.threshold = 0.80;
              trapFx.bloom = 0.20;
              trapFx.streak = 0.05;
              trapFx.chromatic = 0.0014;
              trapFx.vignette = 0.46;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.MAIDEN_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'locust-swarm') {
          const cutAt = TRAP_CUTSCENE_TIMING.SWARM_CUT_AT;
          const retreatEnd = TRAP_CUTSCENE_TIMING.SWARM_RETREAT_END;

          if (elapsed < cutAt) {
            // Beat 1 (First person): vents erupt and metallic micro-swarm spirals up across the lens
            const stepT = T.MathUtils.smoothstep(elapsed / 0.5, 0, 1);
            const panic = elapsed / cutAt;
            const shake = 0.015 + 0.045 * panic;
            eye.position.set(
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originX, deathCam.stageX, stepT) + Math.sin(elapsed * 48) * shake, -bound, bound),
              T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.15, stepT) + Math.cos(elapsed * 41) * shake * 0.6,
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originZ, deathCam.stageZ, stepT), -bound, bound)
            );
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, -0.32 + Math.sin(elapsed * 6.5) * 0.24 * panic, stepT),
              deathCam.originYaw + Math.sin(elapsed * 5.2) * 0.72 * panic,
              Math.sin(elapsed * 31) * 0.05 * panic
            );
            trapFx.threshold = 0.78;
            trapFx.bloom = 0.20;
            trapFx.streak = 0.08;
            trapFx.chromatic = 0.0020 + 0.003 * panic;
            trapFx.vignette = T.MathUtils.lerp(0.48, 0.74, panic);
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.88);
              chamber.showFallen(deathCam.stageX, deathCam.stageZ, 0);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < retreatEnd) {
              const dropT = T.MathUtils.smoothstep((elapsed - (cutAt + 2.0)) / 0.85, 0, 1);
              chamber.updateFallenPose('impact', thirdElapsed, 'locust-swarm', dtSec);
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + T.MathUtils.lerp(2.95, 0.72, dropT), deathCam.stageZ);
              const angle = 0.45 + (elapsed - cutAt) * 0.14;
              const radius = 5.45;
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(2.95, 2.75, dropT),
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;
              trapFx.threshold = 0.78;
              trapFx.bloom = 0.22;
              trapFx.streak = 0.08;
              trapFx.chromatic = 0.0022;
              trapFx.vignette = 0.52;
            } else {
              const aftElapsed = elapsed - retreatEnd;
              const craneT = T.MathUtils.smoothstep(aftElapsed / 1.4, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'locust-swarm', dtSec);
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + 0.55, deathCam.stageZ);
              chamber.getFallenFocus?.(scratchTarget);
              scratchTarget.set(
                T.MathUtils.lerp(deathCam.stageX, scratchTarget.x, craneT),
                T.MathUtils.lerp(-INTERIOR_HALF + 0.72, scratchTarget.y, craneT),
                T.MathUtils.lerp(deathCam.stageZ, scratchTarget.z, craneT)
              );
              const startAngle = 0.45 + (retreatEnd - cutAt) * 0.14;
              const angle = startAngle + 0.14 * aftElapsed + 0.12 * (aftElapsed - 0.65 * (1 - Math.exp(-aftElapsed / 0.65)));
              const radius = T.MathUtils.lerp(5.45, 5.75, craneT);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(2.75, 4.25, craneT),
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;
              trapFx.threshold = 0.80;
              trapFx.bloom = 0.20;
              trapFx.streak = 0.05;
              trapFx.chromatic = 0.0014;
              trapFx.vignette = 0.46;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.SWARM_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'mangle-rollers') {
          const hoistEnd = TRAP_CUTSCENE_TIMING.MANGLE_HOIST_END;
          const cutAt = TRAP_CUTSCENE_TIMING.MANGLE_CUT_AT;
          const grindEnd = TRAP_CUTSCENE_TIMING.MANGLE_GRIND_END;

          if (elapsed < cutAt) {
            // Beat 1 (First person): watch real wrists get chained & hoisted overhead before cutting wide
            const stepT = T.MathUtils.smoothstep(elapsed / 0.42, 0, 1);
            if (!deathCam.grappleShown && stepT >= 0.98) {
              deathCam.grappleShown = true;
              chamber.showFallen(0, 0, Math.PI);
              chamber.setFallenHeadVisible?.(false);
            }
            if (deathCam.grappleShown) {
              chamber.updateFallenPose('grapple', elapsed, 'mangle-rollers', dtSec);
            }
            const hoistT = elapsed < 0.55 ? 0 : T.MathUtils.smoothstep((elapsed - 0.55) / Math.max(0.1, hoistEnd - 0.55), 0, 1);
            const lookUpT = T.MathUtils.smoothstep(elapsed / 0.35, 0, 1);
            const pitchTarget = T.MathUtils.lerp(deathCam.originPitch, 0.62, lookUpT);
            const shake = 0.012 + 0.030 * hoistT;
            eye.position.set(
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originX, 0, stepT) + Math.sin(elapsed * 46) * shake, -bound, bound),
              T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.52, stepT) + 2.45 * hoistT + Math.cos(elapsed * 39) * shake * 0.4,
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originZ, -0.18, stepT), -bound, bound)
            );
            const yawNorm = ((deathCam.originYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
            eye.rotation.set(
              pitchTarget,
              T.MathUtils.lerp(yawNorm, 0, stepT),
              Math.sin(elapsed * 29) * 0.028 * hoistT
            );
            trapFx.threshold = 0.78;
            trapFx.bloom = 0.22 + 0.10 * hoistT;
            trapFx.streak = 0.08 + 0.10 * hoistT;
            trapFx.chromatic = 0.0018 + 0.0020 * hoistT;
            trapFx.vignette = 0.48 + 0.14 * hoistT;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.90);
              chamber.setFallenHeadVisible?.(true);
              chamber.showFallen(0, 0, 0);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < grindEnd) {
              // Beat 2 (Third person): wide tableau framing dangling explorer, dropping floor hatch, rising rollers, then lowering crunch
              const beatFrac = (elapsed - cutAt) / Math.max(0.1, grindEnd - cutAt);
              const grindStart = TRAP_CUTSCENE_TIMING.MANGLE_GRIND_START;
              const grindFrac = elapsed < grindStart ? 0 : T.MathUtils.smoothstep((elapsed - grindStart) / Math.max(0.1, grindEnd - grindStart), 0, 1);
              const grindActive = elapsed >= grindStart;
              const settle = grindActive ? 1 - T.MathUtils.smoothstep((elapsed - (grindEnd - 0.45)) / 0.45, 0, 1) : 0.25;
              const shake = (grindActive ? 0.072 : 0.024) * settle;
              chamber.updateFallenPose('impact', thirdElapsed, 'mangle-rollers', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + T.MathUtils.lerp(2.85, 0.85, grindFrac), 0);
              const angle = T.MathUtils.lerp(0.38, 0.78, beatFrac);
              const radius = T.MathUtils.lerp(6.25, 5.25, grindFrac);
              eye.position.set(
                T.MathUtils.clamp(Math.sin(angle) * radius + Math.sin(elapsed * 52) * shake, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(3.85, 2.55, grindFrac) + Math.cos(elapsed * 45) * shake * 0.6,
                T.MathUtils.clamp(Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = grindActive ? Math.sin(elapsed * 44) * 0.028 * settle : 0;
              trapFx.threshold = grindActive ? 0.70 : 0.76;
              trapFx.bloom = grindActive ? 0.30 : 0.24;
              trapFx.streak = grindActive ? 0.16 : 0.08;
              trapFx.chromatic = grindActive ? 0.0032 : 0.0020;
              trapFx.vignette = 0.52;
            } else {
              const aftElapsed = elapsed - grindEnd;
              const craneT = T.MathUtils.smoothstep(aftElapsed / 1.4, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'mangle-rollers', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + T.MathUtils.lerp(0.85, 0.50, craneT), 0);
              const angle = 0.78 + 0.10 * aftElapsed + 0.16 * (aftElapsed - 0.65 * (1 - Math.exp(-aftElapsed / 0.65)));
              const radius = T.MathUtils.lerp(5.25, 5.75, craneT);
              eye.position.set(
                T.MathUtils.clamp(Math.sin(angle) * radius, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(2.55, 4.35, craneT),
                T.MathUtils.clamp(Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;
              trapFx.threshold = T.MathUtils.lerp(0.70, 0.80, craneT);
              trapFx.bloom = T.MathUtils.lerp(0.30, 0.20, craneT);
              trapFx.streak = T.MathUtils.lerp(0.16, 0.06, craneT);
              trapFx.chromatic = T.MathUtils.lerp(0.0032, 0.0014, craneT);
              trapFx.vignette = T.MathUtils.lerp(0.52, 0.46, craneT);
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.MANGLE_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'kinetic-railgun') {
          const cutAt = TRAP_CUTSCENE_TIMING.RAIL_CUT_AT;
          const fireAt = TRAP_CUTSCENE_TIMING.RAIL_FIRE_AT;
          const orbitStart = TRAP_CUTSCENE_TIMING.RAIL_COLLAPSE_AT + 0.90;

          if (elapsed < cutAt) {
            // Beat 1 (First person): stare straight down the charging blue twin-rail barrel
            const stepT = T.MathUtils.smoothstep(elapsed / 0.5, 0, 1);
            const chargeT = elapsed / cutAt;
            const shake = 0.012 + 0.032 * chargeT;
            eye.position.set(
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originX, 0, stepT) + Math.sin(elapsed * 58) * shake, -bound, bound),
              T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.15, stepT) + Math.cos(elapsed * 47) * shake * 0.5,
              T.MathUtils.clamp(T.MathUtils.lerp(deathCam.originZ, 0, stepT), -bound, bound)
            );
            const yawNorm = ((deathCam.originYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, -0.06, stepT),
              T.MathUtils.lerp(yawNorm, 0, stepT),
              0
            );
            trapFx.threshold = 0.72;
            trapFx.bloom = 0.24 + 0.36 * chargeT;
            trapFx.streak = 0.14 + 0.20 * chargeT;
            trapFx.chromatic = 0.0020 + 0.0038 * chargeT;
            trapFx.vignette = 0.46;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.92);
              chamber.showFallen(0, 0, 0);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < orbitStart) {
              const fired = elapsed >= fireAt;
              const blastShock = fired ? Math.exp(-(elapsed - fireAt) * 4.5) * 0.18 : 0;
              const dropT = T.MathUtils.smoothstep((elapsed - TRAP_CUTSCENE_TIMING.RAIL_COLLAPSE_AT) / 0.75, 0, 1);
              chamber.updateFallenPose('impact', thirdElapsed, 'kinetic-railgun', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + T.MathUtils.lerp(3.75, 0.85, dropT), 0);
              const angle = 0.42 + (elapsed - cutAt) * 0.08;
              const radius = 5.15;
              eye.position.set(
                T.MathUtils.clamp(Math.sin(angle) * radius + Math.sin(elapsed * 58) * blastShock, -bound, bound),
                -INTERIOR_HALF + 3.75 + Math.cos(elapsed * 49) * blastShock * 0.7,
                T.MathUtils.clamp(Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = blastShock * Math.sin(elapsed * 52) * 0.25;
              trapFx.threshold = fired ? 0.56 : 0.74;
              trapFx.bloom = fired ? 0.28 + blastShock * 2.2 : 0.34;
              trapFx.streak = fired ? 0.16 + blastShock * 1.4 : 0.18;
              trapFx.chromatic = fired ? 0.0024 + blastShock * 0.025 : 0.0028;
              trapFx.vignette = 0.48;
            } else {
              const aftElapsed = elapsed - orbitStart;
              const craneT = T.MathUtils.smoothstep(aftElapsed / 1.4, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'kinetic-railgun', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + 0.55, 0);
              chamber.getFallenFocus?.(scratchTarget);
              chamber.setTrapTarget(scratchTarget.x, scratchTarget.z, 0);
              scratchTarget.set(
                T.MathUtils.lerp(0, scratchTarget.x, craneT),
                T.MathUtils.lerp(-INTERIOR_HALF + 0.85, scratchTarget.y, craneT),
                T.MathUtils.lerp(0, scratchTarget.z, craneT)
              );
              const startAngle = 0.42 + (orbitStart - cutAt) * 0.08;
              const angle = startAngle + 0.08 * aftElapsed + 0.18 * (aftElapsed - 0.65 * (1 - Math.exp(-aftElapsed / 0.65)));
              const radius = T.MathUtils.lerp(5.15, 5.75, craneT);
              eye.position.set(
                T.MathUtils.clamp(Math.sin(angle) * radius, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(3.75, 4.35, craneT),
                T.MathUtils.clamp(Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;
              trapFx.threshold = 0.80;
              trapFx.bloom = 0.22;
              trapFx.streak = 0.06;
              trapFx.chromatic = 0.0014;
              trapFx.vignette = 0.46;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.RAIL_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'centrifuge-room') {
          const cutAt = TRAP_CUTSCENE_TIMING.CENT_CUT_AT;
          const brakeEnd = TRAP_CUTSCENE_TIMING.CENT_BRAKE_END;

          if (elapsed < cutAt) {
            // Beat 1 (First person): watch curved steel barrel staves assimilate before high-G spin pins camera outward
            const spinT = T.MathUtils.smoothstep(elapsed / cutAt, 0, 1);
            const flingT = elapsed < 0.55 ? 0 : T.MathUtils.smoothstep((elapsed - 0.55) / (cutAt - 0.55), 0, 1);
            const r = 4.15 * flingT;
            const ang = elapsed * (1.2 + spinT * 5.2);
            eye.position.set(
              T.MathUtils.clamp(Math.cos(ang) * r, -bound, bound),
              T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 4.85, spinT),
              T.MathUtils.clamp(Math.sin(ang) * r, -bound, bound)
            );
            eye.rotation.set(0.05, -ang, 0.24 * flingT);
            trapFx.threshold = 0.74;
            trapFx.bloom = 0.22 + 0.16 * spinT;
            trapFx.streak = 0.12 + 0.24 * spinT;
            trapFx.chromatic = 0.0020 + 0.0040 * spinT;
            trapFx.vignette = 0.48 + 0.22 * spinT;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.88);
              chamber.showFallen(0, 0, 0);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < brakeEnd) {
              // Beat 2 (Third person): inside-barrel tracking angle following the live tumbling ragdoll around the steel drum
              const spinning = elapsed < TRAP_CUTSCENE_TIMING.CENT_PEAK_END;
              chamber.updateFallenPose('impact', thirdElapsed, 'centrifuge-room', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + (spinning ? 2.8 : 0.85), 0);
              chamber.getFallenFocus?.(scratchTarget);
              if (!spinning) {
                chamber.setTrapTarget(scratchTarget.x, scratchTarget.z, 0);
              }
              const camAng = 0.35 + (elapsed - cutAt) * 0.25;
              eye.position.set(
                T.MathUtils.clamp(Math.sin(camAng) * 3.65, -bound, bound),
                -INTERIOR_HALF + 3.6,
                T.MathUtils.clamp(Math.cos(camAng) * 3.65, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = spinning ? 0.12 : 0;
              trapFx.threshold = 0.74;
              trapFx.bloom = spinning ? 0.28 : 0.22;
              trapFx.streak = spinning ? 0.24 : 0.08;
              trapFx.chromatic = spinning ? 0.0038 : 0.0018;
              trapFx.vignette = 0.50;
            } else {
              const aftElapsed = elapsed - brakeEnd;
              const craneT = T.MathUtils.smoothstep(aftElapsed / 1.4, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'centrifuge-room', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + 0.55, 0);
              chamber.getFallenFocus?.(scratchTarget);
              chamber.setTrapTarget(scratchTarget.x, scratchTarget.z, 0);
              const startAngle = 0.35 + (brakeEnd - cutAt) * 0.25;
              const angle = startAngle + 0.25 * aftElapsed;
              const radius = T.MathUtils.lerp(3.65, 4.65, craneT);
              eye.position.set(
                T.MathUtils.clamp(Math.sin(angle) * radius, -bound, bound),
                -INTERIOR_HALF + T.MathUtils.lerp(3.6, 4.4, craneT),
                T.MathUtils.clamp(Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = 0;
              trapFx.threshold = 0.80;
              trapFx.bloom = 0.20;
              trapFx.streak = 0.06;
              trapFx.chromatic = 0.0014;
              trapFx.vignette = 0.46;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.CENT_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'needle-loom') {
          const loomSwingAt = TRAP_CUTSCENE_TIMING.LOOM_SWING_AT;
          const loomCutAt = TRAP_CUTSCENE_TIMING.LOOM_CUT_AT;
          const loomCollapseAt = TRAP_CUTSCENE_TIMING.LOOM_COLLAPSE_AT;
          const loomImpEnd = TRAP_CUTSCENE_TIMING.LOOM_IMPACT_END;
          const craneAt = loomImpEnd + 0.5;
          if (elapsed < loomCutAt) {
            // Beat 1 (First person): turn toward +Z and look straight up to spot flush ceiling wire grid, triggering swing immediately
            const lookT = T.MathUtils.smoothstep(elapsed / 0.78, 0, 1);
            const triggerShockT = elapsed >= loomSwingAt
              ? T.MathUtils.smoothstep((elapsed - loomSwingAt) / Math.max(0.05, loomCutAt - loomSwingAt), 0, 1)
              : 0;
            const stepX = T.MathUtils.lerp(deathCam.originX, 0, lookT);
            const stepY = T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.35, lookT);
            const stepZ = T.MathUtils.lerp(deathCam.originZ, LOOM_STAGE_Z, lookT);
            const yawDelta = Math.atan2(Math.sin(Math.PI - deathCam.originYaw), Math.cos(Math.PI - deathCam.originYaw));
            const shake = (0.006 + 0.036 * triggerShockT) * lookT;
            eye.position.set(
              T.MathUtils.clamp(stepX + Math.sin(elapsed * 44) * shake, -bound, bound),
              stepY + Math.cos(elapsed * 37) * shake * 0.6,
              T.MathUtils.clamp(stepZ + Math.sin(elapsed * 33) * shake * 0.4, -bound, bound)
            );
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, 0.82, lookT),
              deathCam.originYaw + yawDelta * lookT,
              Math.sin(elapsed * 32) * 0.025 * triggerShockT
            );
            trapFx.threshold = 0.82;
            trapFx.bloom = 0.16 + 0.18 * triggerShockT;
            trapFx.streak = 0.05 + 0.10 * triggerShockT;
            trapFx.chromatic = 0.0012 + 0.0024 * triggerShockT;
            trapFx.vignette = 0.44 + 0.18 * triggerShockT;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.88);
              chamber.showFallen(0, LOOM_STAGE_Z, 0);
            }
            const thirdElapsed = elapsed - loomCutAt;
            const collapseOffset = loomCollapseAt - loomCutAt;
            if (elapsed < craneAt) {
              // Beat 2 (Third person): wire swings through explorer, hangs vertical behind them, folds like accordion, then explorer collapses
              const isCollapsed = thirdElapsed >= collapseOffset;
              chamber.updateFallenPose('impact', thirdElapsed, 'needle-loom', dtSec);
              const pushT = T.MathUtils.smoothstep(Math.min(1, thirdElapsed / collapseOffset), 0, 1);
              const collapseCamT = isCollapsed
                ? T.MathUtils.smoothstep((thirdElapsed - collapseOffset) / Math.max(0.1, craneAt - loomCollapseAt), 0, 1)
                : 0;
              scratchTarget.set(0, -INTERIOR_HALF + T.MathUtils.lerp(3.2, 0.72, collapseCamT), LOOM_STAGE_Z);
              chamber.getFallenFocus?.(scratchTarget);
              scratchTarget.z = T.MathUtils.lerp(LOOM_STAGE_Z * 0.55, scratchTarget.z, collapseCamT);

              const angle = Math.PI * 0.42 + thirdElapsed * 0.06;
              const radius = T.MathUtils.lerp(5.75, 4.95, pushT);
              const swingShock = thirdElapsed >= 0.10 && thirdElapsed < 0.45
                ? Math.sin(((thirdElapsed - 0.10) / 0.35) * Math.PI) * 0.045
                : 0;
              const collapseShock = isCollapsed && thirdElapsed < collapseOffset + 0.45
                ? Math.sin(((thirdElapsed - collapseOffset) / 0.45) * Math.PI) * 0.075
                : 0;
              const shock = swingShock + collapseShock;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(3.25, 2.55, collapseCamT) + Math.sin(elapsed * 48) * shock;
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + Math.cos(elapsed * 41) * shock, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.04 * (1 - collapseCamT);

              const burstDecay = thirdElapsed < 0.5
                ? 1 - thirdElapsed * 1.4
                : isCollapsed
                  ? Math.exp(-(thirdElapsed - collapseOffset) * 1.3)
                  : Math.exp(-(thirdElapsed - 0.5) * 1.2) * 0.35;
              trapFx.threshold = T.MathUtils.lerp(0.80, 0.68, Math.max(0, burstDecay));
              trapFx.bloom = 0.22 + 0.24 * Math.max(0, burstDecay);
              trapFx.streak = 0.08 + 0.12 * Math.max(0, burstDecay);
              trapFx.chromatic = 0.0016 + 0.0028 * Math.max(0, burstDecay);
              trapFx.vignette = 0.46 + 0.14 * Math.max(0, burstDecay);
            } else {
              // Beat 3: Slow crane orbit aftermath over diced pieces and bloodied floor hatch
              const aftElapsed = elapsed - craneAt;
              const crane = T.MathUtils.smoothstep(aftElapsed / 1.5, 0, 1);
              chamber.updateFallenPose('fallen', thirdElapsed, 'needle-loom', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + T.MathUtils.lerp(0.72, 0.48, crane), LOOM_STAGE_Z);
              chamber.getFallenFocus?.(scratchTarget);

              const angle = Math.PI * 0.42 + thirdElapsed * 0.06 + aftElapsed * 0.16;
              const radius = T.MathUtils.lerp(4.95, 5.35, crane);
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(2.55, 3.65, crane);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.04 * (1 - crane);

              trapFx.threshold = 0.80;
              trapFx.bloom = 0.24;
              trapFx.streak = 0.08;
              trapFx.chromatic = 0.0018;
              trapFx.vignette = 0.48;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.LOOM_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'ferrofluid-orb') {
          const cutAt = TRAP_CUTSCENE_TIMING.FERRO_CUT_AT;
          const bloomAt = TRAP_CUTSCENE_TIMING.FERRO_BLOOM_AT;
          const retStart = TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START;
          const orbY = computeFerroHoverY(elapsed);
          if (elapsed < cutAt) {
            // Beat 1 (First person): step forward and actively tilt FOV upward to track the overhead coalescing ferrofluid orb
            const moveS = T.MathUtils.smoothstep(elapsed / 0.70, 0, 1);
            const trackS = T.MathUtils.smoothstep(elapsed / 0.65, 0, 1);
            const bristleT = elapsed < 2.60 ? 0 : T.MathUtils.smoothstep((elapsed - 2.60) / (cutAt - 2.60), 0, 1);
            const stepX = T.MathUtils.lerp(deathCam.originX, 0, moveS);
            const stepY = T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.35, moveS);
            const stepZ = T.MathUtils.lerp(deathCam.originZ, FERRO_STAGE_Z, moveS);
            const shake = (0.004 + 0.022 * bristleT) * moveS;
            const camX = T.MathUtils.clamp(stepX + Math.sin(elapsed * 41) * shake, -bound, bound);
            const camY = T.MathUtils.clamp(stepY + Math.cos(elapsed * 33) * shake * 0.7, -INTERIOR_HALF + 0.45, INTERIOR_HALF - 0.45);
            const camZ = T.MathUtils.clamp(stepZ - Math.sin(elapsed * 29) * shake * 0.5, -bound, bound);
            eye.position.set(camX, camY, camZ);

            const dx = -camX;
            const dy = orbY - camY;
            const dz = -camZ;
            const horiz = Math.hypot(dx, dz) || 1e-4;
            const targetPitch = Math.atan2(dy, horiz);
            const targetYaw = Math.atan2(-dx, -dz);
            const yawDelta = Math.atan2(Math.sin(targetYaw - deathCam.originYaw), Math.cos(targetYaw - deathCam.originYaw));
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, targetPitch, trackS) + Math.cos(elapsed * 37) * shake * 0.4,
              deathCam.originYaw + yawDelta * trackS,
              Math.sin(elapsed * 26) * 0.026 * bristleT
            );

            const prog = elapsed / cutAt;
            trapFx.threshold = 0.80;
            trapFx.bloom = 0.18 + 0.28 * prog;
            trapFx.streak = 0.06 + 0.16 * prog;
            trapFx.chromatic = 0.0012 + 0.0028 * prog + 0.0018 * bristleT;
            trapFx.vignette = 0.44 + 0.18 * prog;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.88);
              chamber.showFallen(0, FERRO_STAGE_Z, 0);
            }
            const thirdElapsed = elapsed - cutAt;
            if (elapsed < retStart) {
              // Beat 2 (Third person): explorer pinned upright on extended spikes while pouring arterial blood onto floor hatch
              const bloomed = elapsed >= bloomAt;
              const bloomElapsed = Math.max(0, elapsed - bloomAt);
              chamber.updateFallenPose('impact', bloomElapsed, 'ferrofluid-orb', bloomed ? dtSec : 0);
              const focusT = bloomed ? T.MathUtils.smoothstep(bloomElapsed / 1.0, 0, 1) : 0;
              scratchTarget.set(
                0,
                T.MathUtils.lerp(0.15, -INTERIOR_HALF + 4.15, focusT),
                T.MathUtils.lerp(FERRO_STAGE_Z * 0.45, FERRO_STAGE_Z * 0.62, focusT)
              );

              const angle = Math.PI * 0.36 + thirdElapsed * 0.10;
              const radius = T.MathUtils.lerp(6.15, 5.95, focusT);
              const bloomShock = bloomed ? Math.exp(-bloomElapsed * 3.0) * 0.14 : 0;
              const camY = -INTERIOR_HALF + 3.25 + Math.sin(elapsed * 46) * bloomShock;
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + Math.cos(elapsed * 39) * bloomShock, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.06 * (1 - focusT * 0.4) + Math.sin(elapsed * 32) * bloomShock * 0.35;

              const burstDecay = bloomed ? Math.exp(-bloomElapsed * 1.35) : 0.25;
              trapFx.threshold = T.MathUtils.lerp(0.78, 0.62, burstDecay);
              trapFx.bloom = 0.24 + 0.38 * burstDecay;
              trapFx.streak = 0.08 + 0.20 * burstDecay;
              trapFx.chromatic = 0.0018 + 0.0038 * burstDecay;
              trapFx.vignette = 0.46 + 0.16 * burstDecay;
            } else {
              // Beat 3: Spikes retract and body drops onto the blood pool during slow crane orbit aftermath
              const aftElapsed = elapsed - retStart;
              const crane = T.MathUtils.smoothstep(aftElapsed / 1.45, 0, 1);
              chamber.updateFallenPose('fallen', aftElapsed, 'ferrofluid-orb', dtSec);
              scratchTarget.set(0, -INTERIOR_HALF + 0.72, FERRO_STAGE_Z);
              chamber.getFallenFocus?.(scratchTarget);
              scratchTarget.z = T.MathUtils.lerp(FERRO_STAGE_Z, FERRO_STAGE_Z * 0.65, crane);

              const angle = Math.PI * 0.36 + thirdElapsed * 0.10 + aftElapsed * 0.22;
              const radius = T.MathUtils.lerp(5.95, 5.65, crane);
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(3.25, 3.85, crane);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.05 * (1 - crane);

              trapFx.threshold = 0.80;
              trapFx.bloom = 0.26;
              trapFx.streak = 0.09;
              trapFx.chromatic = 0.0018;
              trapFx.vignette = 0.48;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.FERRO_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'flamethrower') {
          const preIgniteAt = telEnd - 0.45;
          if (elapsed < telEnd) {
            // Beat 1: step to center and tilt FOV straight onto the front-right upper corner napalm turret as the barrel extends & erupts
            const moveS = T.MathUtils.smoothstep(elapsed / 0.55, 0, 1);
            const trackS = T.MathUtils.smoothstep((elapsed - 0.12) / 0.55, 0, 1);
            const firingT = elapsed < preIgniteAt ? 0 : T.MathUtils.smoothstep((elapsed - preIgniteAt) / 0.35, 0, 1);
            const stepX = T.MathUtils.lerp(deathCam.originX, 0, moveS);
            const stepY = T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.35, moveS);
            const stepZ = T.MathUtils.lerp(deathCam.originZ, 0, moveS);
            const shake = (0.004 + 0.036 * firingT) * moveS;
            const camX = T.MathUtils.clamp(stepX + Math.sin(elapsed * 43) * shake, -bound, bound);
            const camY = T.MathUtils.clamp(stepY + Math.cos(elapsed * 35) * shake * 0.7, -INTERIOR_HALF + 0.45, INTERIOR_HALF - 0.45);
            const camZ = T.MathUtils.clamp(stepZ - Math.sin(elapsed * 31) * shake * 0.5, -bound, bound);
            eye.position.set(camX, camY, camZ);

            const dx = (INTERIOR_HALF - 0.48) - camX;
            const dy = (INTERIOR_HALF - 0.48) - camY;
            const dz = -(INTERIOR_HALF - 0.48) - camZ;
            const horiz = Math.hypot(dx, dz) || 1e-4;
            const targetPitch = Math.atan2(dy, horiz);
            const targetYaw = Math.atan2(-dx, -dz);
            const yawDelta = Math.atan2(Math.sin(targetYaw - deathCam.originYaw), Math.cos(targetYaw - deathCam.originYaw));
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, targetPitch, trackS) + Math.cos(elapsed * 39) * shake * 0.45,
              deathCam.originYaw + yawDelta * trackS,
              Math.sin(elapsed * 29) * 0.032 * firingT
            );

            const prog = elapsed / telEnd;
            trapFx.threshold = T.MathUtils.lerp(0.82, 0.66, firingT);
            trapFx.bloom = 0.20 + 0.22 * prog + 0.32 * firingT;
            trapFx.streak = 0.06 + 0.14 * prog + 0.16 * firingT;
            trapFx.chromatic = 0.0014 + 0.0022 * prog + 0.0020 * firingT;
            trapFx.vignette = 0.44 + 0.16 * prog;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.88);
              chamber.showFallen(deathCam.stageX, deathCam.stageZ, deathCam.originYaw);
            }
            if (elapsed < impEnd) {
              // Beat 2: wide low-to-mid framing capturing corner napalm turrets blasting arcs onto the burning explorer over the hatch
              const impElapsed = elapsed - telEnd;
              const impNorm = T.MathUtils.smoothstep(impElapsed / (impEnd - telEnd), 0, 1);
              chamber.updateFallenPose('impact', impElapsed, 'flamethrower', dtSec);
              scratchTarget.set(
                deathCam.stageX,
                -INTERIOR_HALF + T.MathUtils.lerp(2.8, 1.15, impNorm),
                deathCam.stageZ
              );
              chamber.getFallenFocus?.(scratchTarget);

              const radius = T.MathUtils.lerp(6.0, 5.2, impNorm);
              const angle = deathCam.baseAngle - 0.30 + impNorm * 0.22;
              const shake = Math.exp(-impElapsed * 3.0) * 0.14;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(1.85, 2.25, impNorm) + Math.sin(impElapsed * 42) * shake;
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + Math.cos(impElapsed * 37) * shake, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.09 * (1 - impNorm * 0.35) + Math.sin(impElapsed * 30) * shake * 0.35;

              const burstDecay = Math.exp(-impElapsed * 1.25);
              trapFx.threshold = T.MathUtils.lerp(0.76, 0.58, burstDecay);
              trapFx.bloom = 0.28 + 0.40 * burstDecay;
              trapFx.streak = 0.10 + 0.20 * burstDecay;
              trapFx.chromatic = 0.0018 + 0.0036 * burstDecay;
              trapFx.vignette = 0.46 + 0.16 * burstDecay;
            } else {
              // Beat 3: crane orbit aftermath over clinging molten napalm splatters, burning body, and thick black smoke
              const aftElapsed = elapsed - impEnd;
              const crane = T.MathUtils.smoothstep(aftElapsed / 1.45, 0, 1);
              chamber.updateFallenPose('fallen', aftElapsed, 'flamethrower', dtSec);
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + T.MathUtils.lerp(1.15, 0.58, crane), deathCam.stageZ);
              chamber.getFallenFocus?.(scratchTarget);

              const radius = T.MathUtils.lerp(5.2, 5.6, crane);
              const angle = deathCam.baseAngle - 0.08 + aftElapsed * 0.24;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(2.25, 3.65, crane);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.05 * (1 - crane);

              trapFx.threshold = 0.78;
              trapFx.bloom = 0.28;
              trapFx.streak = 0.09;
              trapFx.chromatic = 0.0016;
              trapFx.vignette = 0.50;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'acid-spray') {
          const preEruptAt = telEnd - 0.40;
          if (elapsed < telEnd) {
            // Beat 1: step to center and tilt FOV onto the front-left upper corner chemical injector as barrel extends & erupts
            const moveS = T.MathUtils.smoothstep(elapsed / 0.55, 0, 1);
            const trackS = T.MathUtils.smoothstep((elapsed - 0.12) / 0.55, 0, 1);
            const eruptT = elapsed < preEruptAt ? 0 : T.MathUtils.smoothstep((elapsed - preEruptAt) / 0.35, 0, 1);
            const stepX = T.MathUtils.lerp(deathCam.originX, 0, moveS);
            const stepY = T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.35, moveS);
            const stepZ = T.MathUtils.lerp(deathCam.originZ, 0, moveS);
            const shake = (0.004 + 0.032 * eruptT) * moveS;
            const camX = T.MathUtils.clamp(stepX + Math.sin(elapsed * 43) * shake, -bound, bound);
            const camY = T.MathUtils.clamp(stepY + Math.cos(elapsed * 35) * shake * 0.7, -INTERIOR_HALF + 0.45, INTERIOR_HALF - 0.45);
            const camZ = T.MathUtils.clamp(stepZ - Math.sin(elapsed * 31) * shake * 0.5, -bound, bound);
            eye.position.set(camX, camY, camZ);

            const dx = -(INTERIOR_HALF - 0.48) - camX;
            const dy = (INTERIOR_HALF - 0.48) - camY;
            const dz = -(INTERIOR_HALF - 0.48) - camZ;
            const horiz = Math.hypot(dx, dz) || 1e-4;
            const targetPitch = Math.atan2(dy, horiz);
            const targetYaw = Math.atan2(-dx, -dz);
            const yawDelta = Math.atan2(Math.sin(targetYaw - deathCam.originYaw), Math.cos(targetYaw - deathCam.originYaw));
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, targetPitch, trackS) + Math.cos(elapsed * 39) * shake * 0.45,
              deathCam.originYaw + yawDelta * trackS,
              Math.sin(elapsed * 29) * 0.028 * eruptT
            );

            const prog = elapsed / telEnd;
            trapFx.threshold = T.MathUtils.lerp(0.82, 0.68, eruptT);
            trapFx.bloom = 0.20 + 0.22 * prog + 0.28 * eruptT;
            trapFx.streak = 0.06 + 0.14 * prog + 0.12 * eruptT;
            trapFx.chromatic = 0.0014 + 0.0022 * prog + 0.0024 * eruptT;
            trapFx.vignette = 0.44 + 0.18 * prog;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.88);
              chamber.showFallen(deathCam.stageX, deathCam.stageZ, deathCam.originYaw);
            }
            if (elapsed < impEnd) {
              // Beat 2: wide view showing all 8 curving glossy liquid streams converging on the dissolving explorer over the hatch
              const impElapsed = elapsed - telEnd;
              const impNorm = T.MathUtils.smoothstep(impElapsed / (impEnd - telEnd), 0, 1);
              chamber.updateFallenPose('impact', impElapsed, 'acid-spray', dtSec);
              scratchTarget.set(
                deathCam.stageX,
                -INTERIOR_HALF + T.MathUtils.lerp(2.75, 1.05, impNorm),
                deathCam.stageZ
              );
              chamber.getFallenFocus?.(scratchTarget);

              const radius = T.MathUtils.lerp(6.0, 5.2, impNorm);
              const angle = deathCam.baseAngle - 0.30 + impNorm * 0.22;
              const shake = Math.exp(-impElapsed * 3.2) * 0.12;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(1.85, 2.35, impNorm) + Math.sin(impElapsed * 42) * shake;
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + Math.cos(impElapsed * 37) * shake, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.08 * (1 - impNorm * 0.35) + Math.sin(impElapsed * 30) * shake * 0.35;

              const burstDecay = Math.exp(-impElapsed * 1.25);
              trapFx.threshold = T.MathUtils.lerp(0.76, 0.62, burstDecay);
              trapFx.bloom = 0.26 + 0.34 * burstDecay;
              trapFx.streak = 0.08 + 0.16 * burstDecay;
              trapFx.chromatic = 0.0018 + 0.0034 * burstDecay;
              trapFx.vignette = 0.46 + 0.18 * burstDecay;
            } else {
              // Beat 3: crane orbit over bubbling caustic hatch pool, popping blisters, melted silhouette, and vapor
              const aftElapsed = elapsed - impEnd;
              const crane = T.MathUtils.smoothstep(aftElapsed / 1.45, 0, 1);
              chamber.updateFallenPose('fallen', aftElapsed, 'acid-spray', dtSec);
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + T.MathUtils.lerp(1.05, 0.55, crane), deathCam.stageZ);
              chamber.getFallenFocus?.(scratchTarget);

              const radius = T.MathUtils.lerp(5.2, 5.6, crane);
              const angle = deathCam.baseAngle - 0.08 + aftElapsed * 0.24;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(2.35, 3.65, crane);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.05 * (1 - crane);

              trapFx.threshold = 0.78;
              trapFx.bloom = 0.26;
              trapFx.streak = 0.08;
              trapFx.chromatic = 0.0016;
              trapFx.vignette = 0.50;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (deathCam.trapType === 'laser-grid') {
          const collapseAt = telEnd + TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT;
          const beat2End = collapseAt + 1.65;
          if (elapsed < telEnd) {
            // Beat 1: step to center and tilt slightly upward at the ceiling plasma emitter grid powering on
            const moveS = T.MathUtils.smoothstep(elapsed / 0.55, 0, 1);
            const lookS = T.MathUtils.smoothstep(elapsed / 0.65, 0, 1);
            const stepX = T.MathUtils.lerp(deathCam.originX, 0, moveS);
            const stepY = T.MathUtils.lerp(deathCam.originY, -INTERIOR_HALF + 5.35, moveS);
            const stepZ = T.MathUtils.lerp(deathCam.originZ, 0, moveS);
            const shake = 0.008 * lookS;
            eye.position.set(
              T.MathUtils.clamp(stepX + Math.sin(elapsed * 37) * shake, -bound, bound),
              T.MathUtils.clamp(stepY + Math.cos(elapsed * 29) * shake * 0.7, -INTERIOR_HALF + 0.45, INTERIOR_HALF - 0.45),
              T.MathUtils.clamp(stepZ, -bound, bound)
            );
            eye.rotation.set(
              T.MathUtils.lerp(deathCam.originPitch, 0.48, lookS),
              deathCam.originYaw,
              Math.sin(elapsed * 21) * 0.014 * lookS
            );
            const prog = elapsed / telEnd;
            trapFx.threshold = 0.80;
            trapFx.bloom = 0.20 + 0.28 * prog;
            trapFx.streak = 0.06 + 0.16 * prog;
            trapFx.chromatic = 0.0014 + 0.0024 * prog;
            trapFx.vignette = 0.44 + 0.16 * prog;
          } else {
            if (!deathCam.cutGlitchFired) {
              deathCam.cutGlitchFired = true;
              pipeline.triggerGlitch(0.88);
              chamber.showFallen(deathCam.stageX, deathCam.stageZ, deathCam.originYaw);
            }
            if (elapsed < beat2End) {
              // Beat 2: steady wide 3/4 view framing the standing explorer through Pass 1, Pass 2, eerie pause, and gory slab collapse
              const impElapsed = elapsed - telEnd;
              const sliceActive = impElapsed < TRAP_CUTSCENE_TIMING.LASER_PASS2_END;
              const dropT = impElapsed < TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT
                ? 0
                : T.MathUtils.smoothstep((impElapsed - TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT) / 1.1, 0, 1);
              chamber.updateFallenPose('impact', impElapsed, 'laser-grid', dtSec);
              scratchTarget.set(
                deathCam.stageX,
                -INTERIOR_HALF + T.MathUtils.lerp(2.9, 1.05, dropT),
                deathCam.stageZ
              );
              const angle = Math.PI * 0.28 + impElapsed * 0.06;
              const radius = T.MathUtils.lerp(5.95, 5.45, dropT);
              const shock = impElapsed >= TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT
                ? Math.exp(-(impElapsed - TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT) * 3.2) * 0.12
                : 0;
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(2.95, 2.55, dropT) + Math.sin(elapsed * 42) * shock;
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + Math.cos(elapsed * 37) * shock, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.05 * (1 - dropT * 0.5);

              trapFx.threshold = sliceActive ? 0.62 : 0.78;
              trapFx.bloom = sliceActive ? 0.44 : 0.28;
              trapFx.streak = sliceActive ? 0.22 : 0.10;
              trapFx.chromatic = sliceActive ? 0.0036 : 0.0018;
              trapFx.vignette = 0.48;
            } else {
              // Beat 3: crane orbit over gory slabs, hatch blood pool, and cooling wall laser scars
              const aftElapsed = elapsed - beat2End;
              const crane = T.MathUtils.smoothstep(aftElapsed / 1.45, 0, 1);
              chamber.updateFallenPose('fallen', TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT + 1.65 + aftElapsed, 'laser-grid', dtSec);
              scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + T.MathUtils.lerp(1.05, 0.55, crane), deathCam.stageZ);
              chamber.getFallenFocus?.(scratchTarget);

              const angle = Math.PI * 0.28 + (beat2End - telEnd) * 0.06 + aftElapsed * 0.24;
              const radius = T.MathUtils.lerp(5.45, 5.75, crane);
              const camY = -INTERIOR_HALF + T.MathUtils.lerp(2.55, 3.85, crane);
              eye.position.set(
                T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
                camY,
                T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
              );
              eye.lookAt(scratchTarget);
              eye.rotation.z = -0.03 * (1 - crane);

              trapFx.threshold = 0.80;
              trapFx.bloom = 0.24;
              trapFx.streak = 0.08;
              trapFx.chromatic = 0.0016;
              trapFx.vignette = 0.50;
            }
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.LASER_OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        } else if (elapsed < telEnd) {
          // Beat 1: Trap-specific first-person telegraph choreography before cutting to third-person impact
          const s = T.MathUtils.smoothstep(elapsed / telEnd, 0, 1);
          const isCeilingDrop = deathCam.trapType === 'steam-autoclave'
            || deathCam.trapType === 'induction-furnace'
            || deathCam.trapType === 'floor-maw';
          const moveS = isCeilingDrop ? T.MathUtils.smoothstep(elapsed / 0.50, 0, 1) : s;
          const beat = computeFirstPersonTrapBeat(
            deathCam.trapType,
            elapsed,
            telEnd,
            deathCam.originPitch,
            deathCam.originYaw,
            fpBeatScratch
          );
          const jitterX = Math.sin(elapsed * 41) * beat.shakeAmp;
          const jitterY = Math.cos(elapsed * 33) * beat.shakeAmp * 0.75;
          const stepX = T.MathUtils.lerp(deathCam.originX, deathCam.stageX, moveS);
          const stepZ = T.MathUtils.lerp(deathCam.originZ, deathCam.stageZ, moveS);
          const camY = T.MathUtils.clamp(deathCam.originY + beat.offsetY + jitterY, -INTERIOR_HALF + 0.45, INTERIOR_HALF - 0.45);
          eye.position.set(
            T.MathUtils.clamp(stepX + jitterX, -bound, bound),
            camY,
            T.MathUtils.clamp(stepZ - jitterX * 0.6, -bound, bound)
          );
          eye.rotation.set(
            beat.pitch + jitterY * 0.5,
            beat.yaw,
            beat.roll
          );
          trapFx.threshold = 0.82;
          trapFx.bloom = beat.bloom;
          trapFx.streak = beat.streak;
          trapFx.chromatic = beat.chromatic;
          trapFx.vignette = beat.vignette;
        } else {
          if (!deathCam.cutGlitchFired) {
            deathCam.cutGlitchFired = true;
            pipeline.triggerGlitch(0.88);
            chamber.showFallen(deathCam.stageX, deathCam.stageZ, deathCam.originYaw);
          }

          if (elapsed < impEnd) {
            // Beat 2: Hard-cut dramatic low-angle wide shot tracking live ragdoll impact & collapse
            const impElapsed = elapsed - telEnd;
            const impNorm = T.MathUtils.smoothstep(impElapsed / (impEnd - telEnd), 0, 1);
            chamber.updateFallenPose('impact', impElapsed, deathCam.trapType, dtSec);
            scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + T.MathUtils.lerp(2.45, 0.78, impNorm), deathCam.stageZ);
            chamber.getFallenFocus?.(scratchTarget);

            const radius = T.MathUtils.lerp(5.5, 4.4, impNorm);
            const angle = deathCam.baseAngle - 0.35 + impNorm * 0.25;
            const shake = Math.exp(-impElapsed * 3.4) * 0.14;
            const camY = -INTERIOR_HALF + T.MathUtils.lerp(0.95, 1.35, impNorm) + Math.sin(impElapsed * 44) * shake;
            eye.position.set(
              T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius + Math.cos(impElapsed * 39) * shake, -bound, bound),
              camY,
              T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
            );
            eye.lookAt(scratchTarget);
            eye.rotation.z = -0.14 * (1 - impNorm * 0.35) + Math.sin(impElapsed * 32) * shake * 0.4;

            const burstDecay = Math.exp(-impElapsed * 1.4);
            trapFx.threshold = T.MathUtils.lerp(0.78, 0.62, burstDecay);
            trapFx.bloom = 0.26 + 0.38 * burstDecay;
            trapFx.streak = 0.09 + 0.18 * burstDecay;
            trapFx.chromatic = 0.0020 + 0.0038 * burstDecay;
            trapFx.vignette = 0.48 + 0.16 * burstDecay;
          } else {
            // Beat 3: Smooth crane orbit aftermath + reveal UI card
            const aftElapsed = elapsed - impEnd;
            const crane = T.MathUtils.smoothstep(aftElapsed / 1.45, 0, 1);
            chamber.updateFallenPose('fallen', aftElapsed, deathCam.trapType, dtSec);
            scratchTarget.set(deathCam.stageX, -INTERIOR_HALF + T.MathUtils.lerp(0.78, 0.50, crane), deathCam.stageZ);
            chamber.getFallenFocus?.(scratchTarget);

            const radius = T.MathUtils.lerp(4.4, 5.1, crane);
            const angle = deathCam.baseAngle - 0.10 + aftElapsed * 0.26;
            const camY = -INTERIOR_HALF + T.MathUtils.lerp(1.35, 3.45, crane);
            eye.position.set(
              T.MathUtils.clamp(scratchTarget.x + Math.sin(angle) * radius, -bound, bound),
              camY,
              T.MathUtils.clamp(scratchTarget.z + Math.cos(angle) * radius, -bound, bound)
            );
            eye.lookAt(scratchTarget);
            eye.rotation.z = -0.09 * (1 - crane);

            trapFx.threshold = 0.80;
            trapFx.bloom = 0.28;
            trapFx.streak = 0.09;
            trapFx.chromatic = 0.0020;
            trapFx.vignette = 0.48;
          }

          if (!deathCam.overlayShown && elapsed >= TRAP_CUTSCENE_TIMING.OVERLAY_AT) {
            deathCam.overlayShown = true;
            trapOverlay.hidden = false;
          }
        }
      } else if (escapeCam) {
        if (!escapeCam.reduced) {
          const elapsed = Math.max(0, (time - escapeCam.startTime) / 1000);
          const seq = computeEscapeProgress(elapsed);
          const targetX = escapeCam.dirX * (ROOM_SIZE_FEET + 5.2);
          const targetY = escapeCam.dirY !== 0 ? escapeCam.dirY * (ROOM_SIZE_FEET + 4.0) : THRESHOLD_EYE_Y;
          const targetZ = escapeCam.dirZ * (ROOM_SIZE_FEET + 5.2);
          eye.position.set(
            T.MathUtils.lerp(escapeCam.originX, targetX, seq.moveT),
            T.MathUtils.lerp(escapeCam.originY, targetY, seq.moveT),
            T.MathUtils.lerp(escapeCam.originZ, targetZ, seq.moveT)
          );
          scratchTarget.set(
            escapeCam.dirX * (ROOM_SIZE_FEET + 14),
            escapeCam.dirY !== 0 ? escapeCam.dirY * (ROOM_SIZE_FEET + 14) : THRESHOLD_EYE_Y,
            escapeCam.dirZ * (ROOM_SIZE_FEET + 14)
          );
          eye.lookAt(scratchTarget);
          eye.rotation.z = 0;

          trapFx.threshold = seq.threshold;
          trapFx.bloom = seq.bloom;
          trapFx.streak = 0.04 + 0.28 * seq.whiteout;
          trapFx.chromatic = 0.001 + 0.003 * seq.whiteout;
          trapFx.vignette = Math.max(0, 0.44 * (1 - seq.whiteout));
          if (escapeWhiteout) {
            escapeWhiteout.hidden = false;
            escapeWhiteout.style.opacity = String(seq.whiteout);
          }
          if (seq.showOverlay && !escapeCam.overlayShown) {
            escapeCam.overlayShown = true;
            escapeOverlay.hidden = false;
          }
        }
      } else if (floorFall) {
        if (!floorFall.finished) {
          const centerAlpha = Math.min(1, dtSec * 8);
          eye.position.x = T.MathUtils.clamp(T.MathUtils.lerp(eye.position.x, 0, centerAlpha), -1.05, 1.05);
          eye.position.z = T.MathUtils.clamp(T.MathUtils.lerp(eye.position.z, 0, centerAlpha), -1.05, 1.05);
          stepPlayerFloorFall(currentEyeY, floorFall.vy, dtSec, floorFall.targetY, floorFall.isVoid, floorFallResult);
          currentEyeY = floorFallResult.y;
          floorFall.vy = floorFallResult.vy;
          eye.position.y = currentEyeY;

          if (floorFallResult.landed) {
            floorFall = null;
            commitOpenDoorTransition();
            noiseImpulse = 0.95;
            audio.footstep('stand', true, false, resolveFootstepBarefoot(bootInventory.carriedCount(), footstepCounter++));
            audio.bootImpact?.(0.85, false);
            currentEyeY = FLOOR_EYE_Y - 0.85;
            eye.position.y = currentEyeY;
            if (trapArmed) {
              triggerRoomTrap(time);
            }
          } else if (floorFallResult.voidLost) {
            floorFall.finished = true;
            onTrapTriggered();
            releaseLock({ clearResume: true });
            audio.alarm();
            pipeline.triggerGlitch(0.85);
            trapTitle.textContent = 'Outer shell void fall';
            trapDetail.textContent = 'Fell through bottom outer-shell hatch into the 15.5 ft containment void.';
            trapReturn.textContent = formatTrapReturnLabel();
            trapOverlay.hidden = false;
            updateGuide();
          }
        }
      } else if (openDoor) {
        const openDur = openDoor.quiet ? HATCH_QUIET_OPEN_DURATION_SEC : HATCH_OPEN_DURATION_SEC;
        const closeDur = openDoor.quiet ? HATCH_QUIET_CLOSE_DURATION_SEC : HATCH_CLOSE_DURATION_SEC;
        if (openDoor.doorAState === 'opening') {
          openDoor.doorAT = Math.min(1, openDoor.doorAT + dtSec / openDur);
          const s = T.MathUtils.smoothstep(openDoor.doorAT, 0, 1);
          const wheel = Math.min(1, openDoor.doorAT / 0.45) * Math.PI * 2.5;
          chamber.setDoorPose(openDoor.hatchIndex, { wheelAngle: wheel, openAngle: s * DOOR_OPEN_ANGLE, visible: true });
          if (openDoor.doorAT >= 1) openDoor.doorAState = 'open';
        } else if (openDoor.doorAState === 'closing') {
          openDoor.doorAT = Math.max(0, openDoor.doorAT - dtSec / closeDur);
          const s = T.MathUtils.smoothstep(openDoor.doorAT, 0, 1);
          chamber.setDoorPose(openDoor.hatchIndex, { wheelAngle: s * Math.PI * 2.5, openAngle: s * DOOR_OPEN_ANGLE, visible: true });
          if (openDoor.doorBState !== 'closed') {
            openDoor.doorBT = Math.max(0, openDoor.doorBT - dtSec / closeDur);
            const sb = T.MathUtils.smoothstep(openDoor.doorBT, 0, 1);
            chamber.setAdjacentDoorPose(openDoor.entryHatch, { wheelAngle: sb * Math.PI * 2.5, openAngle: sb * DOOR_OPEN_ANGLE });
          }
          if (openDoor.doorAT <= 0) {
            openDoor = null;
            chamber.clearAdjacent();
            chamber.resetAllDoors();
            audio.setEnvironment('chamber');
            updateThresholdBanner(roomHazard(getRoom()));
          }
        }
        if (openDoor && openDoor.doorBState === 'opening') {
          openDoor.doorBT = Math.min(1, openDoor.doorBT + dtSec / openDur);
          const s = T.MathUtils.smoothstep(openDoor.doorBT, 0, 1);
          const wheel = Math.min(1, openDoor.doorBT / 0.45) * Math.PI * 2.5;
          chamber.setAdjacentDoorPose(openDoor.entryHatch, { wheelAngle: wheel, openAngle: s * DOOR_OPEN_ANGLE });
          if (openDoor.doorBT >= 1) openDoor.doorBState = 'open';
        } else if (openDoor && openDoor.doorBState === 'closing' && openDoor.doorAState !== 'closing') {
          openDoor.doorBT = Math.max(0, openDoor.doorBT - dtSec / closeDur);
          const sb = T.MathUtils.smoothstep(openDoor.doorBT, 0, 1);
          chamber.setAdjacentDoorPose(openDoor.entryHatch, { wheelAngle: sb * Math.PI * 2.5, openAngle: sb * DOOR_OPEN_ANGLE });
          if (openDoor.doorBT <= 0) openDoor.doorBState = 'closed';
        }
      }
    }

    const freeWalk = Boolean(activeRoom && !crossing && !deathCam && !escapeCam && !floorFall);
    const keyForward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
    const keyRight = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    const forwardStep = keyForward !== 0 ? keyForward : (touchMoveF !== 0 ? touchMoveF : padMoveF);
    const rightStep = keyRight !== 0 ? keyRight : (touchMoveR !== 0 ? touchMoveR : padMoveR);
    const moving = Boolean(freeWalk && (forwardStep !== 0 || rightStep !== 0));

    breathInputScratch.holding = Boolean(freeWalk && (posture === 'crouch' || posture === 'crawl') && runHeld);
    breathInputScratch.staminaSec = breathStamina;
    breathInputScratch.exhausted = breathExhausted;
    breathInputScratch.dtSec = dtSec;
    stepBreathHold(breathInputScratch, breathScratch);
    if (breathScratch.gasped) {
      audio.breath?.(true, 0.85);
      noiseImpulse = Math.max(noiseImpulse, BREATH_EXHAUST_NOISE);
    } else if (breathScratch.active && !breathWasHolding) {
      audio.breath?.(false, 0.28);
    } else if (!breathScratch.active && breathWasHolding && !breathScratch.exhausted) {
      audio.breath?.(true, 0.24);
    }
    breathStamina = breathScratch.staminaSec;
    breathExhausted = breathScratch.exhausted;
    breathWasHolding = breathScratch.active;

    const isClimbing = Boolean(freeWalk && openDoor?.isVertical && openDoor.climbing);
    moveNoiseScratch.posture = posture;
    moveNoiseScratch.running = runHeld;
    moveNoiseScratch.moving = moving;
    moveNoiseScratch.barefoot = resolveFootstepBarefoot(bootInventory.carriedCount(), footstepCounter);
    moveNoiseScratch.inDuct = Boolean(openDoor && !openDoor.isVertical && (eye.position.x * openDoor.dirX + eye.position.z * openDoor.dirZ) > DUCT_ENTRY_ALONG);
    moveNoiseScratch.climbing = isClimbing;
    currentNoiseLevel = computeMovementNoise(moveNoiseScratch);
    if (breathWasHolding) {
      currentNoiseLevel *= BREATH_HOLD_NOISE_SCALE;
    }
    let climbSwayRoll = 0;
    if (freeWalk) {
      // Remove previous lateral lean offset before walking & trap check
      eye.position.sub(appliedLeanVec);
      appliedLeanVec.set(0, 0, 0);

      if (isClimbing) {
        const centerAlpha = Math.min(1, dtSec * 8);
        const keyClimb = T.MathUtils.clamp(Number(keys.has('KeyW')) + Number(keys.has('Space')) - Number(keys.has('KeyS')), -1, 1);
        const climbInput = keyClimb !== 0 ? keyClimb : (touchMoveF !== 0 ? touchMoveF : padMoveF);
        let climbTargetX = 0;
        let climbTargetZ = 0;
        if (openDoor.dirY > 0) {
          if (!openDoor.climbAnchor) openDoor.climbAnchor = pickNearestWallRungAnchor(eye.position.x, eye.position.z);
          computeCeilingClimbPosition(currentEyeY, openDoor.climbAnchor.x, openDoor.climbAnchor.z, climbPosScratch);
          climbTargetX = climbPosScratch.x;
          climbTargetZ = climbPosScratch.z;
        }
        const targetSwayX = climbTargetX + (climbInput !== 0 ? Math.sin(walkDistance * 2.8) * 0.05 : 0);
        eye.position.x = T.MathUtils.lerp(eye.position.x, targetSwayX, centerAlpha);
        eye.position.z = T.MathUtils.lerp(eye.position.z, climbTargetZ, centerAlpha);
        if (climbInput !== 0) {
          climbSwayRoll = Math.sin(walkDistance * 2.8) * 0.025;
          const climbRes = stepVerticalClimb(
            currentEyeY,
            openDoor.dirY,
            climbInput,
            dtSec,
            openDoor.doorBState === 'open',
            openDoor.isVoid
          );
          currentEyeY = climbRes.y;
          eye.position.y = currentEyeY;
          walkDistance += Math.abs(climbInput) * CLIMB_SPEED_FEET_PER_SECOND * dtSec;
          if (walkDistance >= 1.0) {
            walkDistance -= 1.0;
            audio.footstep('crawl', false, true);
          }
          if (climbRes.dismounted) {
            if (openDoor.dirY < 0) {
              eye.position.z = eye.position.z >= 0 ? FLOOR_FALL_RADIUS + 0.65 : -(FLOOR_FALL_RADIUS + 0.65);
            }
            openDoor.climbing = false;
            audio.postureShift?.('stand');
          } else if (climbRes.committed) {
            commitOpenDoorTransition();
          }
        }
      } else if (moving) {
        const step = dtSec * WALK_SPEED_FEET_PER_SECOND * effectiveSpeedScale(posture, runHeld);
        forward.set(-Math.sin(eye.rotation.y), 0, -Math.cos(eye.rotation.y));
        movement.set(0, 0, 0);
        movement.addScaledVector(forward, forwardStep);
        movement.addScaledVector(forward.cross(worldUp), rightStep);
        if (movement.lengthSq() > 1e-6) {
          eye.position.addScaledVector(movement.normalize(), step);
          const bounds = INTERIOR_HALF - WALL_CLEARANCE_FEET;
          let handledAperture = false;
          if (openDoor && !openDoor.isVertical) {
            const along = eye.position.x * openDoor.dirX + eye.position.z * openDoor.dirZ;
            const lateral = eye.position.x * openDoor.dirZ - eye.position.z * openDoor.dirX;
            const doorAOpen = openDoor.doorAState === 'open';
            const doorBOpen = openDoor.doorBState === 'open';
            const canPass = canPassHatchAperture(posture, doorAOpen, doorBOpen, lateral);
            const canHoistPeek = Boolean(
              doorAOpen
              && (posture === 'crouch' || posture === 'crawl')
              && Math.abs(lateral) <= HATCH_PASS_LATERAL_LIMIT
            );
            if ((canPass && along > bounds) || (doorBOpen && along > bounds + 0.15)) {
              const clampedAlong = T.MathUtils.clamp(along, -bounds, ROOM_HALF + 2.0);
              const clampedLateral = T.MathUtils.clamp(lateral, -1.05, 1.05);
              eye.position.x = openDoor.dirX * clampedAlong + openDoor.dirZ * clampedLateral;
              eye.position.z = openDoor.dirZ * clampedAlong - openDoor.dirX * clampedLateral;
              handledAperture = true;
            } else if (canHoistPeek && along > bounds) {
              const clampedAlong = T.MathUtils.clamp(along, -bounds, PEEK_MAX_ALONG);
              const clampedLateral = T.MathUtils.clamp(lateral, -1.05, 1.05);
              eye.position.x = openDoor.dirX * clampedAlong + openDoor.dirZ * clampedLateral;
              eye.position.z = openDoor.dirZ * clampedAlong - openDoor.dirX * clampedLateral;
              handledAperture = true;
            }
          }
          if (!handledAperture) {
            eye.position.x = T.MathUtils.clamp(eye.position.x, -bounds, bounds);
            eye.position.z = T.MathUtils.clamp(eye.position.z, -bounds, bounds);
          }
          const stepInDuct = Boolean(openDoor && !openDoor.isVertical && (eye.position.x * openDoor.dirX + eye.position.z * openDoor.dirZ) > DUCT_ENTRY_ALONG);
          const stride = (stepInDuct || posture === 'crawl') ? 0.85 : posture === 'crouch' ? 1.35 : runHeld ? 2.1 : 1.85;
          walkDistance += step;
          if (walkDistance >= stride) {
            walkDistance -= stride;
            audio.footstep(posture, runHeld, stepInDuct, resolveFootstepBarefoot(bootInventory.carriedCount(), footstepCounter++));
          }
        }
        if (trapArmed && eye.position.distanceTo(safeAnchor) > 2.15) {
          const armedHazard = roomHazard(getRoom());
          if (armedHazard.sensorType !== 'sound' || doesPlayerNoiseTriggerSoundTrap(Math.max(currentNoiseLevel, noiseImpulse))) {
            triggerRoomTrap(time);
          }
        }
      } else {
        walkDistance = 0;
        if (trapArmed && breathScratch.gasped && eye.position.distanceTo(safeAnchor) > 2.15) {
          const armedHazard = roomHazard(getRoom());
          if (armedHazard.sensorType === 'sound' && doesPlayerNoiseTriggerSoundTrap(Math.max(currentNoiseLevel, noiseImpulse))) {
            triggerRoomTrap(time);
          }
        }
      }

      if (!isClimbing && openDoor?.isVertical && openDoor.dirY < 0 && openDoor.doorAState === 'open'
          && Math.abs(eye.position.x) <= FLOOR_FALL_RADIUS && Math.abs(eye.position.z) <= FLOOR_FALL_RADIUS) {
        if (openDoor.isDockedBridgeExit) {
          startEscapeSequence(
            getRoom(),
            openDoor.targetCoord,
            openDoor.dirX,
            openDoor.dirY,
            openDoor.dirZ,
            openDoor.hatchIndex
          );
        } else if (!openDoor.isVoid && openDoor.doorBState !== 'open') {
          openDoor.climbing = true;
          currentEyeY = Math.min(currentEyeY, FLOOR_EYE_Y - 1.5);
          eye.position.y = currentEyeY;
          audio.footstep('stand', true, true);
        } else {
          floorFall = {
            vy: -1.5,
            isVoid: openDoor.isVoid,
            targetY: openDoor.isVoid ? -24 : (-ROOM_SIZE_FEET + FLOOR_EYE_Y),
            finished: false
          };
          keys.clear();
          thresholdWarning.hidden = true;
        }
      }

      if (!deathCam && !escapeCam && !floorFall) {
        let inDuct = false;
        let openAlong = 0;
        let openLateral = 0;
        if (openDoor) {
          if (openDoor.isVertical) {
            const radialDist = Math.hypot(eye.position.x, eye.position.z);
            inDuct = Boolean(openDoor.climbing && Math.abs(currentEyeY) > INTERIOR_HALF - 0.5);
            if (openDoor.climbing || openDoor.dirY > 0 || radialDist < 2.6) {
              if (boot.probeMessage) {
                thresholdWarning.textContent = boot.probeMessage;
              } else if (openDoor.isDockedBridgeExit) {
                thresholdWarning.textContent = 'Bridge docked · press E or climb through to escape';
              } else if (openDoor.isBridgeExit) {
                thresholdWarning.textContent = 'Bridge in transit · void ahead (E to close)';
              } else if (openDoor.isVoid) {
                thresholdWarning.textContent = '15.5 ft outer shell void · NO ADJACENT ROOM (E to close)';
              } else if (openDoor.climbing) {
                if (openDoor.doorBState === 'closed') {
                  thresholdWarning.textContent = 'Threshold plaque: ' + openDoor.nextCodes.join(' · ') + ' · E open Door B · W/Space up · S down · Q dismount';
                } else if (openDoor.doorBState === 'opening') {
                  thresholdWarning.textContent = 'Unlatching Door B…';
                } else {
                  thresholdWarning.textContent = 'Climb ' + (openDoor.dirY > 0 ? 'up' : 'down') + ' into (' + openDoor.nextRoom.join(', ') + ') · W/Space up · S down · Q dismount';
                }
              } else if (openDoor.doorBState === 'closed') {
                thresholdWarning.textContent = openDoor.dirY > 0
                  ? 'Ceiling hatch open · Space to climb wall rungs · E for Door B'
                  : 'Floor hatch open · C crouch to inspect · Space lower into shaft · E for Door B';
              } else if (openDoor.doorBState === 'opening') {
                thresholdWarning.textContent = 'Unlatching Door B…';
              } else {
                thresholdWarning.textContent = openDoor.dirY > 0
                  ? 'Door B open · Space to climb wall rungs into (' + openDoor.nextRoom.join(', ') + ')'
                  : 'Door B open · Space to climb down or step in to drop into (' + openDoor.nextRoom.join(', ') + ')';
              }
              thresholdWarning.hidden = false;
            } else {
              updateThresholdBanner(roomHazard(getRoom()));
            }
          } else {
            openAlong = eye.position.x * openDoor.dirX + eye.position.z * openDoor.dirZ;
            openLateral = eye.position.x * openDoor.dirZ - eye.position.z * openDoor.dirX;
            const bounds = INTERIOR_HALF - WALL_CLEARANCE_FEET;
            if (posture === 'stand' && openAlong > bounds && openDoor.doorBState !== 'open') {
              const clampedAlong = Math.max(bounds, openAlong - dtSec * 3.0);
              eye.position.x += openDoor.dirX * (clampedAlong - openAlong);
              eye.position.z += openDoor.dirZ * (clampedAlong - openAlong);
              openAlong = clampedAlong;
            }
            if (openAlong >= ROOM_HALF + 1.85 && openDoor.doorBState === 'open' && !openDoor.isVoid) {
              commitOpenDoorTransition();
            } else if (openDoor.isDockedBridgeExit && openDoor.doorAState === 'open' && openAlong > DUCT_ENTRY_ALONG) {
              startEscapeSequence(
                getRoom(),
                openDoor.targetCoord,
                openDoor.dirX,
                openDoor.dirY,
                openDoor.dirZ,
                openDoor.hatchIndex
              );
            } else {
              inDuct = openAlong > DUCT_ENTRY_ALONG;
              if (openAlong > INTERIOR_HALF - 3.6 && Math.abs(openLateral) < 1.9) {
                const hoisted = resolveEyeTargetY(posture, openDoor.doorAState === 'open', openAlong, openLateral) === THRESHOLD_EYE_Y;
                if (boot.probeMessage) {
                  thresholdWarning.textContent = boot.probeMessage;
                } else if (openDoor.isDockedBridgeExit) {
                  thresholdWarning.textContent = 'Bridge docked · walk through or press E to escape';
                } else if (openDoor.isBridgeExit) {
                  thresholdWarning.textContent = 'Bridge in transit · outer shell void ahead (E to close)';
                } else if (openDoor.isVoid) {
                  thresholdWarning.textContent = '15.5 ft outer shell void · NO ADJACENT ROOM (E to close)';
                } else if (openDoor.doorBState === 'closed') {
                  thresholdWarning.textContent = hoisted
                    ? 'Threshold plaque: ' + openDoor.nextCodes.join(' · ') + ' · press E to open Door B (C climb down)'
                    : 'Door A open · press C to climb up to threshold, or press E to open Door B';
                } else if (openDoor.doorBState === 'opening') {
                  thresholdWarning.textContent = 'Unlatching Door B…';
                } else if (posture === 'stand') {
                  thresholdWarning.textContent = 'Door B open · press C to climb up into the 3.25 ft hatch';
                } else {
                  thresholdWarning.textContent = 'Crawl forward through the 1.5 ft crawlspace into (' + openDoor.nextRoom.join(', ') + ')';
                }
                thresholdWarning.hidden = false;
              } else {
                updateThresholdBanner(roomHazard(getRoom()));
              }
            }
          }
        }

        if (shiftStateScratch.warning) {
          const nearOpenDoor = Boolean(
            openDoor && openDoor.doorAState === 'open'
            && (inDuct || openDoor.climbing || openDoor.isVertical || (openAlong > INTERIOR_HALF - 3.6 && Math.abs(openLateral) < 1.9))
          );
          if (nearOpenDoor || crossing) {
            const curVeinWarn = queryChamberVeinState(latticeMotion, getRoom(), shiftStateScratch.shiftIndex, veinStateScratch);
            const adjRoomWarn = openDoor?.nextRoom ?? crossing?.nextRoom ?? null;
            const adjVeinWarn = adjRoomWarn
              ? queryChamberVeinState(latticeMotion, adjRoomWarn, shiftStateScratch.shiftIndex, adjVeinScratch)
              : null;
            const shearRisk = Boolean(
              openDoor?.isDockedBridgeExit
              || crossing?.isBridgeExit
              || (curVeinWarn.shiftDelta[0] !== (adjVeinWarn?.shiftDelta[0] ?? 0))
              || (curVeinWarn.shiftDelta[1] !== (adjVeinWarn?.shiftDelta[1] ?? 0))
              || (curVeinWarn.shiftDelta[2] !== (adjVeinWarn?.shiftDelta[2] ?? 0))
            );
            if (shearRisk) {
              thresholdWarning.textContent = 'SHIFT IN ' + shiftStateScratch.secondsToNextShift + 's · CLEAR CRAWLSPACE — HATCH SHEAR HAZARD';
              thresholdWarning.hidden = false;
            }
          }
        }

        const nextEnv = (openDoor?.climbing || inDuct)
          ? 'shaft'
          : (openDoor?.isVoid && openDoor.doorAState === 'open' ? 'void' : 'chamber');
        syncAudioEnv(nextEnv);

        const targetY = (openDoor?.isVertical && openDoor.climbing)
          ? currentEyeY
          : resolveEyeTargetY(posture, openDoor?.doorAState === 'open', openAlong, openLateral);
        const blend = Math.min(1, dtSec * 12);
        currentEyeY = Math.abs(targetY - currentEyeY) < 0.004
          ? targetY
          : currentEyeY + (targetY - currentEyeY) * blend;
        eye.position.y = currentEyeY;

        if (!altHeld) {
          targetLean = leanKeyInput !== 0 ? leanKeyInput : padLean;
        }
        currentLean = Math.abs(targetLean - currentLean) < 0.004
          ? targetLean
          : currentLean + (targetLean - currentLean) * blend;
        eye.rotation.z = isClimbing ? climbSwayRoll : -currentLean * 0.14;
        if (Math.abs(currentLean) > 0.001 && !inDuct && targetY !== THRESHOLD_EYE_Y) {
          const rightX = Math.cos(eye.rotation.y);
          const rightZ = -Math.sin(eye.rotation.y);
          appliedLeanVec.set(rightX * currentLean, 0, rightZ * currentLean);
          const leanBound = INTERIOR_HALF - 0.5;
          const nextX = T.MathUtils.clamp(eye.position.x + appliedLeanVec.x, -leanBound, leanBound);
          const nextZ = T.MathUtils.clamp(eye.position.z + appliedLeanVec.z, -leanBound, leanBound);
          appliedLeanVec.x = nextX - eye.position.x;
          appliedLeanVec.z = nextZ - eye.position.z;
          eye.position.x = nextX;
          eye.position.z = nextZ;
        }
      }
    } else {
      walkDistance = 0;
    }

    if (freeWalk && !deathCam && !escapeCam && !floorFall) {
      computeHeartbeatCadence(trapArmed && !crossing, Math.max(currentNoiseLevel, noiseImpulse), breathWasHolding, heartbeatScratch);
      if (heartbeatScratch.active) {
        heartbeatElapsed += dtSec;
        if (heartbeatElapsed >= heartbeatScratch.intervalSec) {
          heartbeatElapsed = heartbeatElapsed >= heartbeatScratch.intervalSec * 2
            ? 0
            : heartbeatElapsed - heartbeatScratch.intervalSec;
          audio.heartbeat?.(heartbeatScratch.intensity);
        }
      } else {
        heartbeatElapsed = 0;
      }
      syncBootHud();
    } else {
      heartbeatElapsed = 0;
    }

    eye.position.x -= shiftLurch.appliedX;
    eye.position.y -= shiftLurch.appliedY;
    eye.position.z -= shiftLurch.appliedZ;
    shiftLurch.appliedX = 0;
    shiftLurch.appliedY = 0;
    shiftLurch.appliedZ = 0;

    if (shiftLurch.remaining > 0 && activeRoom && !deathCam && !escapeCam && !reducedMotion.matches) {
      shiftLurch.remaining = Math.max(0, shiftLurch.remaining - dtSec);
      shiftJoltRemaining = Math.max(0, shiftJoltRemaining - dtSec);
      computeInertialLurchOffset(
        shiftLurch.remaining,
        shiftLurch.duration,
        shiftLurch.lurchX,
        shiftLurch.lurchY,
        shiftLurch.lurchZ,
        shiftLurchOut
      );
      if (!crossing) {
        const lurchBound = INTERIOR_HALF - 0.5;
        const clampedX = T.MathUtils.clamp(eye.position.x + shiftLurchOut.dx, -lurchBound, lurchBound);
        const clampedY = T.MathUtils.clamp(eye.position.y + shiftLurchOut.dy, -INTERIOR_HALF + 0.8, INTERIOR_HALF - 0.6);
        const clampedZ = T.MathUtils.clamp(eye.position.z + shiftLurchOut.dz, -lurchBound, lurchBound);
        shiftLurch.appliedX = clampedX - eye.position.x;
        shiftLurch.appliedY = clampedY - eye.position.y;
        shiftLurch.appliedZ = clampedZ - eye.position.z;
        eye.position.x = clampedX;
        eye.position.y = clampedY;
        eye.position.z = clampedZ;
        eye.rotation.z += shiftLurchOut.roll;
      }
    } else if (shiftJoltRemaining > 0 && activeRoom && !deathCam && !escapeCam) {
      shiftJoltRemaining = Math.max(0, shiftJoltRemaining - dtSec);
      if (!crossing) {
        const joltT = shiftJoltRemaining / 0.65;
        eye.rotation.z += Math.sin(shiftRealElapsed * 44) * 0.022 * joltT * joltT;
      }
    }

    if (activeRoom && boot.active && !crossing && !deathCam && !escapeCam && !floorFall) {
      let ctx = null;
      if (openDoor) {
        bootDoorCtx.dirX = openDoor.dirX;
        bootDoorCtx.dirY = openDoor.dirY;
        bootDoorCtx.dirZ = openDoor.dirZ;
        bootDoorCtx.doorAOpen = openDoor.doorAState === 'open';
        bootDoorCtx.doorBOpen = openDoor.doorBState === 'open';
        bootDoorCtx.isVoid = openDoor.isVoid;
        ctx = bootDoorCtx;
      }
      stepBootPhysics(boot, dtSec, ctx, bootStepResult);
      if (bootStepResult.bounced) {
        const bootNoise = computeBootImpactNoise(bootStepResult.impactSpeed, bootStepResult.hitDoor);
        noiseImpulse = Math.max(noiseImpulse, bootNoise);
        spatialPosScratch.x = boot.x;
        spatialPosScratch.y = boot.y;
        spatialPosScratch.z = boot.z;
        audio.bootImpact?.(Math.min(1, bootStepResult.impactSpeed / 14), bootStepResult.hitDoor, spatialPosScratch);
        if (!boot.inAdjacent && trapArmed && eye.position.distanceTo(safeAnchor) > 2.15
            && roomHazard(getRoom()).sensorType === 'sound' && doesPlayerNoiseTriggerSoundTrap(bootNoise)) {
          triggerRoomTrap(time);
        }
      }
      if (bootStepResult.hitDoor && openDoor && !boot.probed) {
        boot.probeMessage = 'Boot clanged against closed Door B · press E to open Door B';
      }
      if (bootStepResult.enteredAdjacent && openDoor && !openDoor.isVoid) {
        boot.inAdjacent = true;
      }
      if (boot.inAdjacent && openDoor && !openDoor.isVoid && openDoor.doorBState === 'open' && !boot.probed) {
        const adjHazard = roomHazard(openDoor.nextRoom);
        bootStepResult.warm = boot.warm;
        const probeLabel = boot.warm ? 'Warm probe' : 'Boot';
        if (!adjHazard.trapped) {
          boot.probed = true;
          boot.probeMessage = isSurvivalMode()
            ? probeLabel + ' landed — no trap triggered'
            : probeLabel + ' landed safely in (' + openDoor.nextRoom.join(', ') + ') — no trap triggered';
        } else if (doesBootTriggerTrap(adjHazard.sensorType, bootStepResult)) {
          boot.probed = true;
          onTrapSurvived();
          chamber.triggerAdjacentTrap?.(time);
          if (!isIronmanMode() && openDoor.nextRoom) {
            aftermathStore.record(openDoor.nextRoom, {
              trapType: adjHazard.trapType,
              x: 0,
              z: 0,
              yaw: 0,
              fallen: false
            });
          }
          spatialPosScratch.x = openDoor.offsetX;
          spatialPosScratch.y = openDoor.offsetY;
          spatialPosScratch.z = openDoor.offsetZ;
          audio.trapSequence?.(adjHazard.trapType, spatialPosScratch);
          const destroyed = doesTrapDestroyBoot(adjHazard.trapType);
          if (destroyed && boot.slot) {
            bootInventory.loseBoot(boot.slot);
            boot.slot = null;
            boot.active = false;
            chamber.hideThrownBoot?.();
            syncBootHud();
          } else if (destroyed && boot.warm) {
            boot.active = false;
            boot.warm = false;
            chamber.setThrownBootWarm?.(false);
            chamber.hideThrownBoot?.();
          }
          boot.probeMessage = probeLabel + ' triggered ' + TRAP_NAMES[adjHazard.trapType]
            + ' (' + SENSOR_LABELS[adjHazard.sensorType] + ') in (' + openDoor.nextRoom.join(', ') + ')!'
            + (destroyed ? (boot.warm ? ' — probe consumed!' : ' — boot destroyed!') : '');
        } else if (adjHazard.sensorType === 'thermal' && (bootStepResult.bounced || boot.age > 1.2)) {
          boot.probed = true;
          boot.probeMessage = isSurvivalMode()
            ? 'Boot landed — no trap triggered'
            : 'Boot landed silently in (' + openDoor.nextRoom.join(', ') + ') — no trap triggered';
        }
        if (boot.probed) {
          thresholdWarning.textContent = boot.probeMessage;
          thresholdWarning.hidden = false;
        }
      } else if (trapArmed && !boot.probed && Math.hypot(boot.x - safeAnchor.x, boot.z - safeAnchor.z) > 2.5) {
        const curHazard = roomHazard(getRoom());
        bootStepResult.warm = boot.warm;
        const probeLabel = boot.warm ? 'Warm probe' : 'Boot';
        if (doesBootTriggerTrap(curHazard.sensorType, bootStepResult)) {
          boot.probed = true;
          trapArmed = false;
          chamber.triggerTrap(time);
          if (!isIronmanMode()) {
            aftermathStore.record(getRoom(), {
              trapType: curHazard.trapType,
              x: boot.x,
              z: boot.z,
              yaw: 0,
              fallen: false
            });
          }
          spatialPosScratch.x = boot.x;
          spatialPosScratch.y = boot.y;
          spatialPosScratch.z = boot.z;
          audio.trapSequence?.(curHazard.trapType, spatialPosScratch);
          const destroyed = doesTrapDestroyBoot(curHazard.trapType);
          if (destroyed && boot.slot) {
            bootInventory.loseBoot(boot.slot);
            boot.slot = null;
            boot.active = false;
            chamber.hideThrownBoot?.();
            syncBootHud();
          } else if (destroyed && boot.warm) {
            boot.active = false;
            boot.warm = false;
            chamber.setThrownBootWarm?.(false);
            chamber.hideThrownBoot?.();
          }
          thresholdWarning.textContent = probeLabel + ' triggered ' + TRAP_NAMES[curHazard.trapType]
            + ' (' + SENSOR_LABELS[curHazard.sensorType] + ') ahead!'
            + (destroyed ? (boot.warm ? ' — probe consumed!' : ' — boot destroyed!') : '');
          thresholdWarning.hidden = false;
        } else if (curHazard.sensorType === 'thermal' && bootStepResult.bounced) {
          boot.probed = true;
          thresholdWarning.textContent = isSurvivalMode()
            ? 'Boot landed — no trap triggered'
            : 'Boot landed silently — no trap triggered';
          thresholdWarning.hidden = false;
        }
      }
      const settledOnFloor = boot.age > 0.65
        && Math.hypot(boot.vx, boot.vy, boot.vz) < 0.45
        && (boot.y <= -INTERIOR_HALF + 0.55 || (boot.inAdjacent && openDoor?.isVertical));
      if (bootStepResult.expired || settledOnFloor) {
        const lostInVoid = boot.y < -20 || boot.y > 20;
        settleInFlightBoot(lostInVoid);
      } else {
        chamber.setThrownBootPose?.(boot.x, boot.y, boot.z, boot.rx, boot.ry, boot.rz, true);
      }
    }

    if (activeRoom && !crossing && !deathCam && !escapeCam && !floorFall) {
      const pickupSlot = bootInventory.findPickupInRoom(getRoom(), eye.position.x, eye.position.z, BOOT_PICKUP_RADIUS);
      if (pickupSlot) {
        bootInventory.pickupBoot(pickupSlot);
        syncFloorBootMesh();
        syncBootHud();
        audio.click?.();
        if (thresholdWarning && thresholdWarning.hidden) {
          thresholdWarning.textContent = 'Retrieved ' + pickupSlot + ' boot (' + bootInventory.carriedCount() + '/2)';
          thresholdWarning.hidden = false;
        }
      }
    }

    const settleAlong = (openDoor && !openDoor.isVertical) ? (eye.position.x * openDoor.dirX + eye.position.z * openDoor.dirZ) : 0;
    const settleLat = (openDoor && !openDoor.isVertical) ? (eye.position.x * openDoor.dirZ - eye.position.z * openDoor.dirX) : 0;
    const steppingBack = Boolean(openDoor && !openDoor.isVertical && posture === 'stand' && settleAlong > INTERIOR_HALF - WALL_CLEARANCE_FEET && openDoor.doorBState !== 'open');
    const settleTargetY = (openDoor?.isVertical && openDoor.climbing)
      ? currentEyeY
      : resolveEyeTargetY(posture, openDoor?.doorAState === 'open', settleAlong, settleLat);
    const postureSettling = Math.abs(settleTargetY - currentEyeY) >= 0.004;
    const leanSettling = Math.abs(targetLean - currentLean) >= 0.004
      || (crossing?.stage === 'inspect' && Math.abs(crossing.peekLean) >= 0.004);
    const doorAnimating = Boolean(
      openDoor && (
        openDoor.doorAState === 'opening'
        || openDoor.doorAState === 'closing'
        || openDoor.doorBState === 'opening'
        || openDoor.doorBState === 'closing'
      )
    );
    const needsNextFrame = Boolean(
      moving || steppingBack || postureSettling || leanSettling || doorAnimating || boot.active || (cKeyDown && !cKeyHandled) || padActive
      || Boolean(openDoor?.climbing) || (crossing && crossing.stage !== 'inspect') || doorClosing
      || (deathCam && !deathCam.reduced) || (escapeCam && !escapeCam.reduced && !escapeCam.overlayShown)
      || (floorFall && !floorFall.finished) || shiftJoltRemaining > 0 || shiftLurch.remaining > 0
      || (preShiftTellIntensity > 0 && !reducedMotion.matches) || brownoutRemaining > 0
    );
    return { moving: moving || Boolean(openDoor?.climbing) || postureSettling || leanSettling || boot.active || Boolean(deathCam) || Boolean(escapeCam) || Boolean(floorFall), needsNextFrame };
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

  function lockError() {
    if (!lockRequest) return;
    lockBlocked = lockRequest === 'gesture';
    lockRequest = undefined;
    updateGuide();
  }

  function requestLookLock(source) {
    if (isInBridge() || isPresenting() || crossing || deathCam || escapeCam || floorFall || !isInRoom() || !supportsLock || lockBlocked || windowBlurred || !document.hasFocus() || document.pointerLockElement) return false;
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

  function restoreLookLock() {
    if (!resumeLockOnFocus || windowBlurred || lockRequest || pointerLocked()) return;
    resumeLockOnFocus = false;
    requestLookLock('focus');
  }

  function releaseLock({ clearResume = true } = {}) {
    if (clearResume) resumeLockOnFocus = false;
    if (pointerLocked()) document.exitPointerLock();
  }

  function pickHatch(ray) {
    interior.updateMatrixWorld();
    const hit = ray.intersectObjects(hatches, false)[0];
    return hit ? hatches.indexOf(hit.object) : -1;
  }

  return {
    keys,
    pointerLocked,
    placeEye,
    cancelRoomStates,
    returnFromTrap,
    proceedCrossing,
    abortCrossing,
    crossHatch,
    interactWallHatch,
    interactOpenDoor,
    hasOpenDoor: () => Boolean(openDoor),
    getVisibleAdjacentRoom: () => {
      if (openDoor && !openDoor.isVoid && openDoor.doorAState === 'open' && openDoor.nextRoom) {
        visibleAdjScratch.room = openDoor.nextRoom;
        visibleAdjScratch.offsetX = openDoor.offsetX;
        visibleAdjScratch.offsetY = openDoor.offsetY || 0;
        visibleAdjScratch.offsetZ = openDoor.offsetZ;
        return visibleAdjScratch;
      }
      return null;
    },
    getOpenDoorHatchIndex: () => (openDoor ? openDoor.hatchIndex : -1),
    showTransientNotice: (msg) => {
      if (thresholdWarning) {
        thresholdWarning.textContent = msg;
        thresholdWarning.hidden = false;
      }
    },
    throwBoot,
    throwWarmProbe,
    knockBulkhead,
    getWarmProbeCount: () => warmProbes.remaining(),
    triggerActiveTrap,
    syncRoomAftermath,
    clearTrapAftermath: () => {
      aftermathStore.clear();
      chamber.hideFallen();
    },
    stepFrame,
    rotateEye,
    queueMouseDelta,
    setTouchMove: (right = 0, forward = 0) => {
      touchMoveR = Number.isFinite(right) ? T.MathUtils.clamp(right, -1, 1) : 0;
      touchMoveF = Number.isFinite(forward) ? T.MathUtils.clamp(forward, -1, 1) : 0;
      if (touchMoveR !== 0 || touchMoveF !== 0) draw();
    },
    onPostureKeyDown,
    onPostureKeyUp,
    onClimbKeyDown,
    dismountClimb,
    isClimbing: () => Boolean(openDoor?.isVertical && openDoor.climbing),
    getPosture: () => posture,
    getNoiseLevel: () => Math.max(currentNoiseLevel, noiseImpulse),
    getBreathState: () => ({ stamina: breathStamina, max: BREATH_HOLD_MAX_SEC, exhausted: breathExhausted, holding: breathWasHolding }),
    lockError,
    requestLookLock,
    restoreLookLock,
    releaseLock,
    pickHatch,
    getGuideText,
    isBusy: () => Boolean(crossing || deathCam || escapeCam || floorFall),
    isCrossing: () => Boolean(crossing),
    getCrossingStage: () => crossing?.stage ?? null,
    isDeathCam: () => Boolean(deathCam),
    isEscaping: () => Boolean(escapeCam),
    isVoidFallen: () => Boolean(floorFall?.finished),
    resetBoots: () => {
      boot.active = false;
      boot.slot = null;
      boot.warm = false;
      chamber.setThrownBootWarm?.(false);
      bootInventory.reset();
      warmProbes.reset();
      syncFloorBootMesh();
      syncBootHud();
    },
    getBootInventory: () => bootInventory.snapshot(),
    getChamberVeinState: () => {
      const st = computeLiveShiftState(shiftRealElapsed, SHIFT_CYCLE_REAL_SECONDS, shiftStateScratch);
      return queryChamberVeinState(latticeMotion, getRoom(), st.shiftIndex, veinStateScratch);
    },
    refreshThresholdBanner: () => updateThresholdBanner(roomHazard(getRoom())),
    getTrapFx: () => trapFx,
    setLockBlocked: (val) => { lockBlocked = Boolean(val); },
    setResumeLockOnFocus: (val) => { resumeLockOnFocus = Boolean(val); },
    setWindowBlurred: (val) => { windowBlurred = Boolean(val); },
    isWindowBlurred: () => windowBlurred,
    clearLockRequest: () => { lockRequest = undefined; }
  };
}
