import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from '../vendor/three.module.min.js';
import { evaluateScratchpadCode, formatInspectorHazard } from '../src/console-ui.mjs';
import { classifyThermalTell, computeChamberLightingModulation } from '../src/chamber.mjs';
import { FILM_ROOM, exitBridgeCoordinate, neighbor, roomHazard } from '../src/lattice.mjs';
import { getSharedLatticeMotion, slotCoordinates, slotIndex } from '../src/lattice-motion.mjs';
import {
  createChalkMarkStore, createRunTelemetry, encodeRoute, formatElapsedDuration, formatEscapeSummary,
  nextChalkMark, summarizeRoute
} from '../src/route-codec.mjs';
import { buildShareUrl, parseUrlState } from '../src/url-state.mjs';
import {
  BOOT_PICKUP_RADIUS, BREATH_EXHAUST_CLEAR_RATIO, BREATH_EXHAUST_NOISE, BREATH_HOLD_MAX_SEC,
  BREATH_HOLD_NOISE_SCALE, BREATH_RECOVERY_RATE, CLIMB_SPEED_FEET_PER_SECOND, CRAWL_EYE_Y, CROUCH_EYE_Y,
  DEATH_STAGE_BOUND, DUCT_ENTRY_ALONG, ESCAPE_SEQUENCE_DURATION_SEC, FLOOR_EYE_Y, FLOOR_FALL_RADIUS, GAMEPAD_DEADZONE,
  HATCH_CLOSE_DURATION_SEC, HATCH_OPEN_DURATION_SEC, HATCH_PASS_LATERAL_LIMIT,
  HATCH_QUIET_CLOSE_DURATION_SEC, HATCH_QUIET_OPEN_DURATION_SEC,
  INTERIOR_HALF, LADDER_ZONE_ALONG, ROOM_HALF, RUN_SPEED_MULTIPLIER, SENSOR_LABELS, SHIFT_CYCLE_REAL_SECONDS,
  SHIFT_LURCH_DURATION_SEC, SHIFT_WARNING_WINDOW_SECONDS, SOUND_TRAP_TRIGGER_DB, THRESHOLD_EYE_Y, TRAP_TELL_INITIAL_DELAY_SEC,
  TRAP_TELL_INTERVAL_SEC, WALL_KNOCK_NOISE, WALL_RUNG_CHANNEL_OFFSET, WALL_RUNG_STANDOFF, WARM_PROBE_CHARGES,
  applyDeadzone, canPassHatchAperture, classifyNoiseFloor, classifyWallKnockEcho, computeBootImpactNoise,
  computeCeilingClimbPosition, computeChamberShiftStatus,
  computeDeathStagePosition, computeEscapeProgress, computeFirstPersonTrapBeat, computeHatchNoise,
  computeHeartbeatCadence, computeInertialLurchOffset,
  computeLiveShiftState, computeMovementNoise, computePreShiftTellIntensity, createBootInventory, createTrapAftermathStore,
  createWarmProbeInventory, doesBootTriggerTrap, doesPlayerNoiseTriggerSoundTrap, doesTrapDestroyBoot, effectiveSpeedScale,
  evaluateHatchShearHazard, hatchFacePosition, isBridgeExitDocked, isInHatchCrawlspace, pickNearestWallRungAnchor,
  pickRandomSafeRoom, postureEyeY, postureSpeedScale, resolveEyeTargetY, resolveFootstepBarefoot,
  resolveOccupiedRoomShift, resolvePostureHold, resolvePostureTap, resolveRespawnRoom,
  shouldHatchAlertAdjacentSoundTrap, stepBootPhysics, stepBreathHold,
  stepPlayerFloorFall, stepVerticalClimb, computeThumbstickAxes
} from '../src/first-person.mjs';

test('P8-02 applyDeadzone suppresses stick drift inside deadzone and rescales edges cleanly', () => {
  assert.equal(applyDeadzone(0), 0);
  assert.equal(applyDeadzone(GAMEPAD_DEADZONE), 0);
  assert.equal(applyDeadzone(-GAMEPAD_DEADZONE), 0);
  assert.equal(applyDeadzone(NaN), 0);
  assert.equal(applyDeadzone(1), 1);
  assert.equal(applyDeadzone(-1), -1);
  const mid = applyDeadzone(0.6);
  assert.ok(Math.abs(mid - 0.5) < 1e-6, `expected 0.5, got ${mid}`);
});

test('P8-02 posture heights and speed multipliers decrease from stand to crouch to crawl', () => {
  assert.equal(postureEyeY('stand'), FLOOR_EYE_Y);
  assert.equal(postureEyeY('crouch'), CROUCH_EYE_Y);
  assert.equal(postureEyeY('crawl'), CRAWL_EYE_Y);
  assert.ok(FLOOR_EYE_Y > CROUCH_EYE_Y && CROUCH_EYE_Y > CRAWL_EYE_Y);

  assert.equal(postureSpeedScale('stand'), 1.0);
  assert.ok(postureSpeedScale('crouch') < 1.0 && postureSpeedScale('crouch') > postureSpeedScale('crawl'));
  assert.ok(postureSpeedScale('crawl') > 0);
});

test('P8-02 posture tap and hold transitions handle stand, crouch, and crawl cleanly', () => {
  assert.equal(resolvePostureTap('stand'), 'crouch');
  assert.equal(resolvePostureTap('crouch'), 'stand');
  assert.equal(resolvePostureTap('crawl'), 'stand');

  assert.equal(resolvePostureHold('stand'), 'crawl');
  assert.equal(resolvePostureHold('crouch'), 'crawl');
  assert.equal(resolvePostureHold('crawl'), 'stand');
});

test('first-person lookAt probe uses Camera (-Z forward) rather than Object3D (+Z forward)', () => {
  const probe = new T.Camera();
  probe.position.set(0, 0, 0);
  probe.lookAt(1, 0, 0);
  const forward = new T.Vector3(0, 0, -1).applyQuaternion(probe.quaternion);
  assert.ok(forward.x > 0.99, `expected Camera lookAt to aim -Z toward +X, got ${forward.toArray()}`);

  const src = readFileSync('src/first-person.mjs', 'utf8');
  assert.match(src, /const scratchProbe = new T\.Camera\(\)/);
  assert.doesNotMatch(src, /scratchProbe = new T\.Object3D\(\)/);
});

test('Shift run scales standing speed and hatch aperture requires crouch/crawl + alignment', () => {
  assert.equal(effectiveSpeedScale('stand', true), RUN_SPEED_MULTIPLIER);
  assert.equal(effectiveSpeedScale('stand', false), 1.0);
  assert.equal(effectiveSpeedScale('crouch', true), postureSpeedScale('crouch'));
  assert.equal(effectiveSpeedScale('crawl', true), postureSpeedScale('crawl'));

  assert.equal(canPassHatchAperture('stand', true, true, 0), false);
  assert.equal(canPassHatchAperture('crouch', true, false, 0), false);
  assert.equal(canPassHatchAperture('crouch', false, true, 0), false);
  assert.equal(canPassHatchAperture('crouch', true, true, HATCH_PASS_LATERAL_LIMIT + 0.1), false);
  assert.equal(canPassHatchAperture('crouch', true, true, 0.5), true);
  assert.equal(canPassHatchAperture('crawl', true, true, -0.5), true);
});

test('C hoists into hatch threshold near open Door A (even if Door B is closed) and drops away from hatch', () => {
  assert.equal(resolveEyeTargetY('stand', true, LADDER_ZONE_ALONG + 1.0, 0), FLOOR_EYE_Y);
  assert.equal(resolveEyeTargetY('crouch', true, LADDER_ZONE_ALONG, 0), THRESHOLD_EYE_Y);
  assert.equal(resolveEyeTargetY('crawl', true, LADDER_ZONE_ALONG + 0.8, 0.4), THRESHOLD_EYE_Y);
  assert.equal(resolveEyeTargetY('crouch', false, LADDER_ZONE_ALONG + 1.0, 0), CROUCH_EYE_Y);
  assert.equal(resolveEyeTargetY('crouch', true, LADDER_ZONE_ALONG - 1.0, 0), CROUCH_EYE_Y);
  assert.equal(resolveEyeTargetY('crawl', true, LADDER_ZONE_ALONG - 1.0, 0), CRAWL_EYE_Y);
});

test('computeDeathStagePosition pulls threshold coordinates inward clear of walls', () => {
  const edge = computeDeathStagePosition(6.0, 5.8);
  assert.ok(Math.abs(edge.x) <= DEATH_STAGE_BOUND);
  assert.ok(Math.abs(edge.z) <= DEATH_STAGE_BOUND);

  const mid = computeDeathStagePosition(0, 4.0);
  assert.equal(mid.x, 0);
  assert.ok(mid.z < 3.0 && mid.z > 0, `expected pulled-inward Z < 3.0, got ${mid.z}`);
});

test('P9-01 stepBootPhysics handles floor bounce, closed Door B clang, adjacent room entry, and void drop', () => {
  // 1. Closed Door B clangs back
  const closedBoot = { active: true, age: 0, x: 0, y: 0.1, z: -5.5, vx: 0, vy: 2.0, vz: -18, rx: 0, ry: 0, rz: 0, wx: -6, wy: 2, wz: 3 };
  const closedCtx = { dirX: 0, dirZ: -1, doorAOpen: true, doorBOpen: false, isVoid: false };
  let hitDoor = false;
  for (let i = 0; i < 20; i++) {
    const r = stepBootPhysics(closedBoot, 1 / 60, closedCtx);
    if (r.hitDoor) hitDoor = true;
    assert.equal(r.enteredAdjacent, false);
  }
  assert.equal(hitDoor, true, 'boot should clang off closed Door B');
  assert.ok(closedBoot.vz > 0, 'boot should rebound back toward room after hitting closed Door B');

  // 2. Open Door B lets boot fly into adjacent chamber floor
  const openBoot = { active: true, age: 0, x: 0, y: 0.1, z: -5.5, vx: 0, vy: 2.0, vz: -19, rx: 0, ry: 0, rz: 0, wx: -6, wy: 2, wz: 3 };
  const openCtx = { dirX: 0, dirZ: -1, doorAOpen: true, doorBOpen: true, isVoid: false };
  let entered = false;
  for (let i = 0; i < 60; i++) {
    const r = stepBootPhysics(openBoot, 1 / 60, openCtx);
    if (r.enteredAdjacent) entered = true;
    assert.ok(openBoot.y >= -7.0 + 0.22 - 1e-4, 'boot must stay above adjacent floor');
  }
  assert.equal(entered, true, 'boot should enter adjacent chamber through open Door A + Door B');
  assert.ok(openBoot.z < -8.5, `expected boot deep inside adjacent room, got z=${openBoot.z}`);

  // 3. Outer shell void lets boot plummet out of the hatch and expire
  const voidBoot = { active: true, age: 0, x: 0, y: 0.1, z: -5.5, vx: 0, vy: 1.0, vz: -18, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0 };
  const voidCtx = { dirX: 0, dirZ: -1, doorAOpen: true, doorBOpen: true, isVoid: true };
  let expired = false;
  for (let i = 0; i < 180; i++) {
    const r = stepBootPhysics(voidBoot, 1 / 60, voidCtx);
    if (r.expired) {
      expired = true;
      break;
    }
  }
  assert.equal(expired, true, 'boot thrown into outer shell void should fall and expire');
});

test('P10-01 doesBootTriggerTrap separates motion, sound-impact, and thermal trap sensors', () => {
  for (const key of ['motion', 'sound', 'thermal']) {
    assert.ok(typeof SENSOR_LABELS[key] === 'string' && SENSOR_LABELS[key].length > 0);
  }
  assert.equal(doesBootTriggerTrap('motion', { bounced: false, impactSpeed: 0 }), true);
  assert.equal(doesBootTriggerTrap('sound', { bounced: false, impactSpeed: 0 }), false);
  assert.equal(doesBootTriggerTrap('sound', { bounced: true, impactSpeed: 1.0 }), false);
  assert.equal(doesBootTriggerTrap('sound', { bounced: true, impactSpeed: 6.5 }), true);
  assert.equal(doesBootTriggerTrap('thermal', { bounced: true, impactSpeed: 12.0 }), false);
});

test('P9-02 stepVerticalClimb handles ceiling climb, floor descent, closed Door B stop, void block, and dismount', () => {
  assert.ok(CLIMB_SPEED_FEET_PER_SECOND > 2);

  // 1. Ceiling hatch climb stops at closed Door B threshold without committing
  let y = FLOOR_EYE_Y;
  for (let i = 0; i < 200; i++) {
    const r = stepVerticalClimb(y, 1, 1, 1 / 60, false, false);
    y = r.y;
    assert.equal(r.committed, false);
  }
  assert.ok(y <= INTERIOR_HALF - 0.14 && y > INTERIOR_HALF - 0.3, `expected stop below closed ceiling Door B, got ${y}`);

  // 2. Opening ceiling Door B allows climbing through into adjacent room above
  let ceilCommitted = false;
  for (let i = 0; i < 120; i++) {
    const r = stepVerticalClimb(y, 1, 1, 1 / 60, true, false);
    y = r.y;
    if (r.committed) { ceilCommitted = true; break; }
  }
  assert.equal(ceilCommitted, true, 'climbing past ROOM_HALF + 1.85 with open Door B should commit ceiling transition');

  // 3. Climbing down from ceiling dismounts cleanly back to FLOOR_EYE_Y
  const disUp = stepVerticalClimb(FLOOR_EYE_Y + 0.02, 1, -1, 1 / 60, false, false);
  assert.equal(disUp.dismounted, true);
  assert.equal(disUp.y, FLOOR_EYE_Y);

  // 4. Floor hatch descent stops above void or closed Door B, then commits when Door B opens
  let fy = FLOOR_EYE_Y;
  for (let i = 0; i < 200; i++) {
    const r = stepVerticalClimb(fy, -1, -1, 1 / 60, true, true); // isVoid blocks commit
    fy = r.y;
    assert.equal(r.committed, false);
  }
  assert.ok(fy >= -(INTERIOR_HALF + 0.16), `void floor hatch must clamp at threshold, got ${fy}`);

  let floorCommitted = false;
  for (let i = 0; i < 120; i++) {
    const r = stepVerticalClimb(fy, -1, -1, 1 / 60, true, false);
    fy = r.y;
    if (r.committed) { floorCommitted = true; break; }
  }
  assert.equal(floorCommitted, true, 'descending past -(ROOM_HALF + 1.85) with open Door B should commit floor transition');

  // 5. Climbing back up from floor hatch dismounts cleanly at FLOOR_EYE_Y
  const disDown = stepVerticalClimb(FLOOR_EYE_Y - 0.02, -1, 1, 1 / 60, false, false);
  assert.equal(disDown.dismounted, true);
  assert.equal(disDown.y, FLOOR_EYE_Y);
});

test('P9-03 computeLiveShiftState tracks shift schedule, countdown warnings, docking windows, and cycle wrap', () => {
  assert.equal(SHIFT_CYCLE_REAL_SECONDS, 45);
  const start = computeLiveShiftState(0);
  assert.equal(start.shiftIndex, 0);
  assert.equal(start.totalShifts, 180);
  assert.equal(start.secondsToNextShift, 45);
  assert.equal(start.simMinutes, 0);
  assert.equal(start.docked, true);
  assert.equal(start.dockedExit?.id, '+Y');
  assert.equal(start.shiftsUntilDock, 0);
  assert.equal(start.warning, false);

  const warn = computeLiveShiftState(SHIFT_CYCLE_REAL_SECONDS - SHIFT_WARNING_WINDOW_SECONDS + 1);
  assert.equal(warn.shiftIndex, 0);
  assert.equal(warn.warning, true);

  const transit = computeLiveShiftState(10 * 45);
  assert.equal(transit.shiftIndex, 10);
  assert.equal(transit.secondsToNextShift, 45);
  assert.equal(transit.simMinutes, 80);
  assert.equal(transit.docked, false);
  assert.equal(transit.dockedExit, null);
  assert.equal(transit.shiftsUntilDock, 20);
  assert.equal(transit.nextDockShift, 30);
  assert.equal(transit.warning, false);

  const dock30 = computeLiveShiftState(30 * 45);
  assert.equal(dock30.shiftIndex, 30);
  assert.equal(dock30.docked, true);
  assert.equal(dock30.shiftsUntilDock, 0);
  assert.ok(dock30.dockedExit);

  const wrapped = computeLiveShiftState(180 * 45);
  assert.equal(wrapped.rawShift, 180);
  assert.equal(wrapped.shiftIndex, 0);
  assert.equal(wrapped.docked, true);
  assert.equal(wrapped.dockedExit?.id, '+Y');

  const scratch = {};
  assert.equal(computeLiveShiftState(12, 45, scratch), scratch);
});

test('P9-05 pre-trigger acoustic tell cadence constants are positive and staggered', () => {
  assert.ok(TRAP_TELL_INITIAL_DELAY_SEC > 0);
  assert.ok(TRAP_TELL_INTERVAL_SEC > TRAP_TELL_INITIAL_DELAY_SEC);
});

test('P9-07 isBridgeExitDocked gates exit by live shift and computeEscapeProgress ramps tunnel whiteout', () => {
  const dock0 = computeLiveShiftState(0);
  const dock30 = computeLiveShiftState(30 * SHIFT_CYCLE_REAL_SECONDS);
  const transit = computeLiveShiftState(10 * SHIFT_CYCLE_REAL_SECONDS);

  assert.equal(isBridgeExitDocked(dock0.dockedExit.inner, dock0), true);
  assert.equal(isBridgeExitDocked(dock30.dockedExit.inner, dock0), false);
  assert.equal(isBridgeExitDocked(dock0.dockedExit.inner, transit), false);

  const start = computeEscapeProgress(0);
  assert.equal(start.moveT, 0);
  assert.equal(start.whiteout, 0);
  assert.equal(start.showOverlay, false);

  const mid = computeEscapeProgress(ESCAPE_SEQUENCE_DURATION_SEC * 0.65);
  assert.ok(mid.moveT > 0.5 && mid.moveT < 1);
  assert.ok(mid.whiteout > 0 && mid.whiteout < 1);
  assert.ok(mid.bloom > 0.5);
  assert.equal(mid.showOverlay, false);

  const done = computeEscapeProgress(ESCAPE_SEQUENCE_DURATION_SEC);
  assert.equal(done.moveT, 1);
  assert.equal(done.whiteout, 1);
  assert.equal(done.showOverlay, true);
});

test('stepBootPhysics passes through open Floor hatch into closed Door B, room below, and shell void', () => {
  const closedCtx = { dirX: 0, dirY: -1, dirZ: 0, doorAOpen: true, doorBOpen: false, isVoid: false };
  const closedBoot = { active: true, age: 0, x: 0, y: -5.5, z: 0, vx: 0, vy: -14, vz: 0, rx: 0, ry: 0, rz: 0, wx: -6, wy: 2, wz: 3 };
  let closedHit = false;
  for (let i = 0; i < 40; i++) {
    const r = stepBootPhysics(closedBoot, 0.02, closedCtx);
    if (r.hitDoor) closedHit = true;
    assert.equal(r.enteredAdjacent, false);
  }
  assert.equal(closedHit, true);

  const openCtx = { dirX: 0, dirY: -1, dirZ: 0, doorAOpen: true, doorBOpen: true, isVoid: false };
  const dropBoot = { active: true, age: 0, x: 0.2, y: -5.5, z: -0.1, vx: 0.4, vy: -12, vz: 0, rx: 0, ry: 0, rz: 0, wx: -6, wy: 2, wz: 3 };
  let enteredBelow = false;
  let bouncedBelow = false;
  for (let i = 0; i < 120; i++) {
    const r = stepBootPhysics(dropBoot, 0.02, openCtx);
    if (r.enteredAdjacent) enteredBelow = true;
    if (r.enteredAdjacent && r.bounced) bouncedBelow = true;
  }
  assert.equal(enteredBelow, true);
  assert.equal(bouncedBelow, true);
  assert.ok(dropBoot.y < -ROOM_HALF && dropBoot.y >= -(15.5 + INTERIOR_HALF));

  const voidCtx = { dirX: 0, dirY: -1, dirZ: 0, doorAOpen: true, doorBOpen: false, isVoid: true };
  const voidBoot = { active: true, age: 0, x: 0, y: -5.5, z: 0, vx: 0, vy: -16, vz: 0, rx: 0, ry: 0, rz: 0, wx: -6, wy: 2, wz: 3 };
  let expiredVoid = false;
  for (let i = 0; i < 120; i++) {
    const r = stepBootPhysics(voidBoot, 0.02, voidCtx);
    if (r.expired) {
      expiredVoid = true;
      break;
    }
  }
  assert.equal(expiredVoid, true);
});

test('stepPlayerFloorFall accelerates player down into lower room or outer shell void', () => {
  assert.ok(FLOOR_FALL_RADIUS > 0.5);
  const scratch = { y: 0, vy: 0, landed: false, voidLost: false };
  assert.equal(stepPlayerFloorFall(FLOOR_EYE_Y, -1.5, 0.05, -20, false, scratch), scratch);
  assert.ok(scratch.vy < -1.5);
  assert.ok(scratch.y < FLOOR_EYE_Y);
  assert.equal(scratch.landed, false);

  let y = FLOOR_EYE_Y;
  let vy = -1.5;
  let landed = false;
  const targetRoomY = -15.5 + FLOOR_EYE_Y;
  for (let i = 0; i < 80; i++) {
    const r = stepPlayerFloorFall(y, vy, 0.02, targetRoomY, false);
    y = r.y;
    vy = r.vy;
    if (r.landed) {
      landed = true;
      assert.equal(y, targetRoomY);
      assert.equal(r.voidLost, false);
      break;
    }
  }
  assert.equal(landed, true);

  let vyVoid = -1.5;
  let yVoid = FLOOR_EYE_Y;
  let voidLost = false;
  for (let i = 0; i < 120; i++) {
    const r = stepPlayerFloorFall(yVoid, vyVoid, 0.02, -24, true);
    yVoid = r.y;
    vyVoid = r.vy;
    if (r.voidLost) {
      voidLost = true;
      assert.equal(r.landed, false);
      break;
    }
  }
  assert.equal(voidLost, true);
});

test('pickNearestWallRungAnchor and computeCeilingClimbPosition trace wall rungs to ceiling hatch', () => {
  const anchor = pickNearestWallRungAnchor(-2.0, -5.0);
  assert.ok(Math.abs(anchor.x - (-WALL_RUNG_CHANNEL_OFFSET)) < 1e-6);
  assert.ok(Math.abs(anchor.z - (-WALL_RUNG_STANDOFF)) < 1e-6);

  const onWall = computeCeilingClimbPosition(2.0, anchor.x, anchor.z);
  assert.deepEqual(onWall, anchor);

  const mid = computeCeilingClimbPosition(INTERIOR_HALF - 1.25, anchor.x, anchor.z);
  assert.ok(Math.abs(mid.x) > 0 && Math.abs(mid.x) < Math.abs(anchor.x));
  assert.ok(Math.abs(mid.z) > 0 && Math.abs(mid.z) < Math.abs(anchor.z));

  const atHatch = computeCeilingClimbPosition(INTERIOR_HALF + 0.2, anchor.x, anchor.z);
  assert.deepEqual(atHatch, { x: 0, z: 0 });
});

test('P11-01 formatInspectorHazard hides prime-power and trap spoilers in Survival mode', () => {
  const safeHazard = roomHazard([13, 19, 16]);
  let trappedHazard = null;
  for (let x = 1; x <= 26 && !trappedHazard; x++) {
    const h = roomHazard([x, 19, 16]);
    if (h.trapped) trappedHazard = h;
  }
  assert.ok(trappedHazard);
  const names = { [trappedHazard.trapType]: 'Test Trap' };

  const normalView = formatInspectorHazard(trappedHazard, names, false);
  assert.equal(normalView.trapped, true);
  assert.equal(normalView.showExitClue, true);
  assert.ok(normalView.statusText.includes('Test Trap'));

  const survivalView = formatInspectorHazard(trappedHazard, names, true);
  assert.equal(survivalView.trapped, false);
  assert.equal(survivalView.showExitClue, false);
  assert.equal(survivalView.statusText, 'Survival mode · verify prime powers manually');
  assert.equal(survivalView.factorText(safeHazard.axes[0]), 'Hidden in Survival');
});

test('P11-02 evaluateScratchpadCode factors 3-digit codes without revealing trap status', () => {
  const composite = evaluateScratchpadCode('517');
  assert.deepEqual(composite, {
    valid: true,
    code: '517',
    value: 517,
    digitSum: 13,
    factors: [
      { prime: 11, power: 1 },
      { prime: 47, power: 1 }
    ],
    factorization: '11 × 47',
    distinctPrimes: 2
  });
  assert.equal('trapped' in composite, false);

  const prime = evaluateScratchpadCode('017');
  assert.equal(prime.valid, true);
  assert.equal(prime.code, '017');
  assert.equal(prime.factorization, '17');
  assert.equal(prime.distinctPrimes, 1);
  assert.equal(prime.digitSum, 8);

  const primePower = evaluateScratchpadCode('125');
  assert.equal(primePower.valid, true);
  assert.equal(primePower.factorization, '5³');
  assert.equal(primePower.distinctPrimes, 1);

  const unit = evaluateScratchpadCode('001');
  assert.equal(unit.valid, true);
  assert.equal(unit.factorization, '1 (unit)');
  assert.equal(unit.distinctPrimes, 0);

  for (const bad of ['', '000', '1000', 'abc', '12x']) {
    assert.equal(evaluateScratchpadCode(bad).valid, false);
  }
});

test('P11-03 Survival run telemetry tracks stats and formats shareable ?route= escape summary', () => {
  assert.equal(formatElapsedDuration(0), '00:00');
  assert.equal(formatElapsedDuration(125_000), '02:05');
  assert.equal(formatElapsedDuration(3_661_000), '01:01:01');

  const telemetry = createRunTelemetry({ startMs: 1000, survival: true });
  assert.equal(telemetry.recordRoomStep([13, 19, 16], [13, 19, 16]), false);
  assert.equal(telemetry.recordRoomStep([13, 19, 16], [14, 19, 16]), true);
  assert.equal(telemetry.recordRoomStep([14, 19, 16], [14, 20, 16]), true);
  telemetry.recordBootProbe();
  telemetry.recordBootProbe();
  telemetry.recordTrapSurvived();
  telemetry.recordTrapDeath();

  const snap = telemetry.snapshot(126_000);
  assert.deepEqual(snap, {
    survival: true,
    elapsedMs: 125_000,
    elapsedText: '02:05',
    roomsTraversed: 2,
    bootProbes: 2,
    trapsSurvived: 1,
    deaths: 1
  });

  const routeRooms = [[13, 19, 16], [14, 19, 16], [14, 20, 16], [14, 20, 17]];
  const routeToken = encodeRoute(routeRooms);
  const routeSummary = summarizeRoute(routeRooms);
  const shareUrl = buildShareUrl('https://cube.example/index.html', { room: [14, 20, 17], routeToken });
  const card = formatEscapeSummary({
    room: [14, 20, 17],
    targetCoord: [14, 20, 18],
    telemetry: snap,
    routeSummary,
    shareUrl
  });

  assert.equal(card.kicker, 'SURVIVAL CLEARANCE // BRIDGE DOCK VERIFIED');
  assert.ok(card.detail.includes('(14, 20, 17)'));
  assert.ok(card.detail.includes('(14, 20, 18)'));
  assert.deepEqual(card.stats, [
    { label: 'Mode', value: 'Survival' },
    { label: 'Time', value: '02:05' },
    { label: 'Rooms', value: '3' },
    { label: 'Boot probes', value: '2' },
    { label: 'Traps survived', value: '1' }
  ]);
  const parsed = parseUrlState(new URL(card.shareUrl).search, '');
  assert.deepEqual(parsed.room, [14, 20, 17]);
  assert.deepEqual(parsed.route?.rooms, routeRooms);

  telemetry.reset({ startMs: 5000, survival: false });
  assert.deepEqual(telemetry.snapshot(5000), {
    survival: false,
    elapsedMs: 0,
    elapsedText: '00:00',
    roomsTraversed: 0,
    bootProbes: 0,
    trapsSurvived: 0,
    deaths: 0
  });
});

test('P11-04 Ironman permadeath resets to (13, 19, 16) or a randomized safe room', () => {
  let safeLast = null;
  for (let x = 1; x <= 26 && !safeLast; x += 1) {
    if (x !== 13 && !roomHazard([x, 19, 16]).trapped) safeLast = [x, 19, 16];
  }
  assert.ok(safeLast);

  assert.deepEqual(
    resolveRespawnRoom({ ironman: false, lastSafeRoom: safeLast, currentRoom: [15, 19, 16] }),
    safeLast
  );
  assert.deepEqual(
    resolveRespawnRoom({ ironman: true, randomize: false, lastSafeRoom: safeLast, currentRoom: [15, 19, 16] }),
    FILM_ROOM
  );

  let state = 1337;
  const rng = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  const randomSpawn = resolveRespawnRoom({
    ironman: true,
    randomize: true,
    lastSafeRoom: safeLast,
    currentRoom: [15, 19, 16],
    rng
  });
  assert.equal(randomSpawn.length, 3);
  assert.equal(roomHazard(randomSpawn).trapped, false);
  assert.equal(Boolean(exitBridgeCoordinate(randomSpawn)), false);
  assert.notDeepEqual(randomSpawn, [15, 19, 16]);

  let trappedCoord = null;
  for (let x = 1; x <= 26 && !trappedCoord; x += 1) {
    if (roomHazard([x, 19, 16]).trapped) trappedCoord = [x, 19, 16];
  }
  assert.ok(trappedCoord);
  let idx = 0;
  const trappedRng = () => {
    const val = (trappedCoord[idx % 3] - 0.5) / 26;
    idx += 1;
    return val;
  };
  assert.deepEqual(pickRandomSafeRoom(trappedRng, null), FILM_ROOM);
});

test('P12-01 computeChamberShiftStatus links live shift clock to vein membership and next coordinate', () => {
  const motion = getSharedLatticeMotion();
  const slide = motion.schedule[1].find(s => s.room !== motion.bridgeId);
  assert.ok(slide);
  const fromCoord = slotCoordinates(slide.from);
  const toCoord = slotCoordinates(slide.to);

  const active = computeChamberShiftStatus(fromCoord, 0, SHIFT_CYCLE_REAL_SECONDS, motion);
  assert.equal(active.shiftIndex, 0);
  assert.equal(active.nextShift, 1);
  assert.equal(active.inVein, true);
  assert.equal(active.willShiftNext, true);
  assert.deepEqual(active.nextCoord, toCoord);

  let stationaryCoord = null;
  for (let x = 1; x <= 26 && !stationaryCoord; x++) {
    if (motion.slotToVein[slotIndex([x, 19, 16])] === -1) stationaryCoord = [x, 19, 16];
  }
  assert.ok(stationaryCoord);
  const still = computeChamberShiftStatus(stationaryCoord, 0, SHIFT_CYCLE_REAL_SECONDS, motion);
  assert.equal(still.inVein, false);
  assert.equal(still.willShiftNext, false);
  assert.deepEqual(still.nextCoord, stationaryCoord);
});

test('P12-02 resolveOccupiedRoomShift translates vein room and produces opposite-axis inertial lurch', () => {
  const motion = getSharedLatticeMotion();
  const slide = motion.schedule[1].find(s => s.room !== motion.bridgeId);
  assert.ok(slide);
  const fromCoord = slotCoordinates(slide.from);
  const toCoord = slotCoordinates(slide.to);

  const moved = resolveOccupiedRoomShift(fromCoord, 0, motion);
  assert.equal(moved.shifted, true);
  assert.deepEqual(moved.nextRoom, toCoord);
  const [dx, dy, dz] = moved.shiftDelta;
  assert.equal(moved.lurchX, -dy);
  assert.equal(moved.lurchY, -dz);
  assert.equal(moved.lurchZ, -dx);

  const mid = computeInertialLurchOffset(
    SHIFT_LURCH_DURATION_SEC * 0.72,
    SHIFT_LURCH_DURATION_SEC,
    moved.lurchX,
    moved.lurchY,
    moved.lurchZ
  );
  if (moved.lurchX !== 0) assert.ok(Math.sign(mid.dx) === Math.sign(moved.lurchX));
  if (moved.lurchY !== 0) assert.ok(Math.sign(mid.dy) === Math.sign(moved.lurchY));
  if (moved.lurchZ !== 0) assert.ok(Math.sign(mid.dz) === Math.sign(moved.lurchZ));

  const settled = computeInertialLurchOffset(0, SHIFT_LURCH_DURATION_SEC, moved.lurchX, moved.lurchY, moved.lurchZ);
  assert.deepEqual(settled, { dx: 0, dy: 0, dz: 0, roll: 0, pitch: 0 });

  let stationaryCoord = null;
  for (let x = 1; x <= 26 && !stationaryCoord; x++) {
    if (motion.slotToVein[slotIndex([x, 19, 16])] === -1) stationaryCoord = [x, 19, 16];
  }
  const stay = resolveOccupiedRoomShift(stationaryCoord, 0, motion);
  assert.equal(stay.shifted, false);
  assert.equal(stay.lurchX, 0);
  assert.equal(stay.lurchY, 0);
  assert.equal(stay.lurchZ, 0);
});

test('P12-03 evaluateHatchShearHazard detects vein differential and departing Bridge shear in open crawlspace', () => {
  const openH = { doorAState: 'open', isVertical: false, dirX: 1, dirY: 0, dirZ: 0 };
  assert.equal(isInHatchCrawlspace({ x: 0, y: -1, z: 0 }, openH, null), false);
  assert.equal(isInHatchCrawlspace({ x: DUCT_ENTRY_ALONG + 0.25, y: -0.3, z: 0 }, openH, null), true);
  assert.equal(isInHatchCrawlspace({ x: 0, y: -1, z: 0 }, null, { stage: 'enter' }), true);

  const motion = getSharedLatticeMotion();
  let shiftCoord = null;
  let stillCoord = null;
  for (const slide of motion.schedule[1]) {
    if (slide.room === motion.bridgeId) continue;
    const cand = slotCoordinates(slide.from);
    for (let h = 0; h < 6; h += 1) {
      const adj = neighbor(cand, h);
      if (adj && motion.slotToVein[slotIndex(adj)] === -1) {
        shiftCoord = cand;
        stillCoord = adj;
        break;
      }
    }
    if (shiftCoord) break;
  }
  assert.ok(shiftCoord && stillCoord);

  assert.equal(
    evaluateHatchShearHazard({ room: shiftCoord, nextRoom: stillCoord, prevShiftIndex: 0, inCrawlspace: false, motion }).sheared,
    false
  );

  const roomSheared = evaluateHatchShearHazard({
    room: shiftCoord,
    nextRoom: stillCoord,
    prevShiftIndex: 0,
    inCrawlspace: true,
    motion
  });
  assert.equal(roomSheared.sheared, true);
  assert.equal(roomSheared.reason, 'room-shifted');

  const adjSheared = evaluateHatchShearHazard({
    room: stillCoord,
    nextRoom: shiftCoord,
    prevShiftIndex: 0,
    inCrawlspace: true,
    motion
  });
  assert.equal(adjSheared.sheared, true);
  assert.equal(adjSheared.reason, 'adjacent-shifted');

  const bridgeSheared = evaluateHatchShearHazard({
    room: [14, 26, 14],
    nextRoom: null,
    isBridgeExit: true,
    wasDockedBridgeExit: true,
    isDockedBridgeNow: false,
    inCrawlspace: true,
    motion
  });
  assert.equal(bridgeSheared.sheared, true);
  assert.equal(bridgeSheared.reason, 'bridge-depart');

  const bothStill = evaluateHatchShearHazard({
    room: stillCoord,
    nextRoom: stillCoord,
    prevShiftIndex: 0,
    inCrawlspace: true,
    motion
  });
  assert.equal(bothStill.sheared, false);
});

test('P12-04 computePreShiftTellIntensity ramps across the 8-second pre-shift window', () => {
  assert.equal(computePreShiftTellIntensity(4, false, SHIFT_WARNING_WINDOW_SECONDS), 0);
  assert.equal(computePreShiftTellIntensity(SHIFT_WARNING_WINDOW_SECONDS + 1, true, SHIFT_WARNING_WINDOW_SECONDS), 0);
  assert.equal(computePreShiftTellIntensity(0, true, SHIFT_WARNING_WINDOW_SECONDS), 0);

  const edge = computePreShiftTellIntensity(SHIFT_WARNING_WINDOW_SECONDS, true, SHIFT_WARNING_WINDOW_SECONDS);
  const mid = computePreShiftTellIntensity(SHIFT_WARNING_WINDOW_SECONDS * 0.5, true, SHIFT_WARNING_WINDOW_SECONDS);
  const urgent = computePreShiftTellIntensity(0.4, true, SHIFT_WARNING_WINDOW_SECONDS);
  assert.ok(edge >= 0.15 && edge < mid);
  assert.ok(mid > edge && mid < urgent);
  assert.ok(urgent <= 1 && urgent > 0.9);
});

test('P13-01 createBootInventory manages 2-boot throws, floor placement, pickup, and reset', () => {
  const inv = createBootInventory();
  assert.equal(inv.carriedCount(), 2);
  assert.deepEqual(inv.snapshot(), {
    left: 'carried',
    right: 'carried',
    carried: 2,
    floorCount: 0,
    lostCount: 0
  });

  assert.equal(inv.consumeThrow(), 'right');
  assert.equal(inv.carriedCount(), 1);
  assert.equal(inv.landOnFloor('right', { room: [13, 19, 16], x: 1.5, y: -6.75, z: -2.0 }), true);

  assert.equal(inv.consumeThrow(), 'left');
  assert.equal(inv.carriedCount(), 0);
  assert.equal(inv.consumeThrow(), null);

  assert.equal(inv.loseBoot('left'), true);
  assert.equal(inv.getFloorBootInRoom([13, 19, 16]).slot, 'right');
  assert.equal(inv.getFloorBootInRoom([14, 19, 16]), null);
  assert.equal(inv.findPickupInRoom([13, 19, 16], 5.0, -5.0, BOOT_PICKUP_RADIUS), null);
  assert.equal(inv.findPickupInRoom([13, 19, 16], 1.8, -1.7, BOOT_PICKUP_RADIUS), 'right');
  assert.equal(inv.pickupBoot('right'), true);
  assert.deepEqual(inv.snapshot(), {
    left: 'lost',
    right: 'carried',
    carried: 1,
    floorCount: 0,
    lostCount: 1
  });

  inv.reset();
  assert.equal(inv.carriedCount(), 2);
});

test('P13-02 doesTrapDestroyBoot and resolveFootstepBarefoot handle boot loss and barefoot cadence', () => {
  for (const lethal of ['flamethrower', 'acid-spray', 'laser-grid', 'ferrofluid-orb']) {
    assert.equal(doesTrapDestroyBoot(lethal), true);
  }
  for (const intact of ['spike-array', 'gravity-well', 'wall-press', 'cryo-vent', 'sonic-shatter', 'tesla-arc', 'chain-hooks']) {
    assert.equal(doesTrapDestroyBoot(intact), false);
  }

  assert.equal(resolveFootstepBarefoot(2, 0), false);
  assert.equal(resolveFootstepBarefoot(2, 1), false);
  assert.equal(resolveFootstepBarefoot(1, 0), false);
  assert.equal(resolveFootstepBarefoot(1, 1), true);
  assert.equal(resolveFootstepBarefoot(1, 2), false);
  assert.equal(resolveFootstepBarefoot(0, 0), true);
  assert.equal(resolveFootstepBarefoot(0, 1), true);
});

test('P13-03 createChalkMarkStore cycles bulkhead marks and exports/restores per face', () => {
  assert.equal(nextChalkMark(null), 'SAFE');
  assert.equal(nextChalkMark('SAFE'), 'TRAP');
  assert.equal(nextChalkMark('TRAP'), 'VOID');
  assert.equal(nextChalkMark('VOID'), null);

  const store = createChalkMarkStore();
  assert.equal(store.cycle([13, 19, 16], 1), 'SAFE');
  assert.equal(store.cycle([13, 19, 16], 1), 'TRAP');
  assert.equal(store.set([13, 19, 16], 5, 'VOID'), 'VOID');
  assert.deepEqual(store.getForRoom([13, 19, 16]), [null, 'TRAP', null, null, null, 'VOID']);

  const exported = store.exportEntries();
  assert.equal(exported.length, 2);
  store.clear();
  assert.equal(store.size(), 0);
  store.loadEntries(exported);
  assert.equal(store.get([13, 19, 16], 1), 'TRAP');
  assert.equal(store.get([13, 19, 16], 5), 'VOID');
});

test('P14-02 hatchFacePosition maps Cube faces 0..5 into chamber coordinates', () => {
  const seen = new Set();
  for (let i = 0; i < 6; i += 1) {
    const pos = hatchFacePosition(i, 7);
    const mag = Math.abs(pos.x) + Math.abs(pos.y) + Math.abs(pos.z);
    assert.equal(mag, 7);
    seen.add(`${pos.x},${pos.y},${pos.z}`);
  }
  assert.equal(seen.size, 6);
  // Face 4 (-Z Cube) and 5 (+Z Cube) map to world Y (-/+), matching vertical hatches
  assert.deepEqual(hatchFacePosition(4, 7), { x: 0, y: -7, z: 0 });
  assert.deepEqual(hatchFacePosition(5, 7), { x: 0, y: 7, z: 0 });
});

test('P14-04 computeChamberLightingModulation modulates brownouts, emergency tint, and reducedMotion', () => {
  const steady = computeChamberLightingModulation({ timeSec: 1.5, reducedMotion: true });
  assert.equal(steady.panelIntensity, 1);
  assert.equal(steady.lightScale, 1);
  assert.equal(steady.emergencyBlend, 0);

  const redAlert = computeChamberLightingModulation({
    timeSec: 1.5,
    preShiftIntensity: 0.8,
    emergency: true,
    reducedMotion: true
  });
  assert.equal(redAlert.panelIntensity, 1);
  assert.ok(redAlert.emergencyBlend > 0.5 && redAlert.emergencyBlend <= 0.72);

  const normal = computeChamberLightingModulation({ timeSec: 0.25, brownoutRemaining: 0, reducedMotion: false });
  const brownout = computeChamberLightingModulation({ timeSec: 0.25, brownoutRemaining: 1.1, reducedMotion: false });
  assert.ok(brownout.panelIntensity < normal.panelIntensity);
  assert.ok(brownout.lightScale < normal.lightScale);
});

test('P17-01 computeFirstPersonTrapBeat produces distinct theatrical camera and FX trajectories across traps', () => {
  const out = {};
  const traps = ['gravity-well', 'laser-grid', 'cryo-vent', 'tesla-arc', 'sonic-shatter', 'flamethrower', 'acid-spray', 'spike-array', 'ferrofluid-orb'];
  const pitches = new Set();
  for (const trap of traps) {
    const res = computeFirstPersonTrapBeat(trap, 1.9, 2.15, 0.05, 0.1, out);
    assert.equal(res, out);
    for (const v of Object.values(res)) assert.ok(Number.isFinite(v), `non-finite value in ${trap}`);
    pitches.add(res.pitch.toFixed(3));
  }
  assert.ok(pitches.size >= 6, 'expected distinct pitch choreography across trap types');

  const grav = computeFirstPersonTrapBeat('gravity-well', 1.9, 2.15, 0, 0, {});
  assert.ok(grav.offsetY > 0.3 && grav.pitch > 0.5, `expected gravity-well upward lift and pitch, got ${JSON.stringify(grav)}`);

  const laser = computeFirstPersonTrapBeat('laser-grid', 1.9, 2.15, 0, 0, {});
  assert.ok(laser.offsetY < -0.3, `expected laser-grid defensive crouch, got ${laser.offsetY}`);

  const cryo = computeFirstPersonTrapBeat('cryo-vent', 1.9, 2.15, 0, 0, {});
  assert.ok(cryo.vignette > 0.65, `expected cryo-vent frost vignette, got ${cryo.vignette}`);

  const sonic = computeFirstPersonTrapBeat('sonic-shatter', 1.9, 2.15, 0, 0, {});
  assert.ok(sonic.chromatic > 0.005 && sonic.shakeAmp > 0.035, `expected sonic-shatter shake and chromatic split, got ${JSON.stringify(sonic)}`);
});

test('P19-02 computeLiveShiftState in canon exit mode tracks +Y dock once per 24h cycle', () => {
  const canonMid = computeLiveShiftState(30 * 45, 45, null, 'canon');
  assert.equal(canonMid.docked, false);
  assert.equal(canonMid.dockedExit, null);
  assert.equal(canonMid.nextDockExit.id, '+Y');
  assert.equal(canonMid.shiftsUntilDock, 150);

  const canonStart = computeLiveShiftState(0, 45, null, 'canon');
  assert.equal(canonStart.docked, true);
  assert.equal(canonStart.dockedExit?.id, '+Y');
  assert.equal(canonStart.shiftsUntilDock, 0);
});

test('P19-03 createTrapAftermathStore persists per-room aftermath and preserves fallen silhouettes', () => {
  const store = createTrapAftermathStore();
  assert.equal(store.size(), 0);
  assert.equal(store.get([14, 19, 16]), null);

  assert.equal(store.record([14, 19, 16], { trapType: 'flamethrower', x: 1.5, z: -2.0, yaw: 0.4, fallen: true }), true);
  assert.equal(store.has([14, 19, 16]), true);
  assert.equal(store.has([13, 19, 16]), false);
  assert.deepEqual(store.get([14, 19, 16]), { trapType: 'flamethrower', x: 1.5, z: -2.0, yaw: 0.4, fallen: true });

  // Later boot trigger in the same room must keep the fallen explorer silhouette
  store.record([14, 19, 16], { trapType: 'flamethrower', x: 4.0, z: 3.0, yaw: 0, fallen: false });
  assert.deepEqual(store.get([14, 19, 16]), { trapType: 'flamethrower', x: 1.5, z: -2.0, yaw: 0.4, fallen: true });

  store.record([15, 19, 16], { trapType: 'acid-spray', x: 0, z: 0, yaw: 0, fallen: false });
  assert.equal(store.size(), 2);
  assert.equal(store.get([15, 19, 16]).fallen, false);

  store.clear();
  assert.equal(store.size(), 0);
  assert.equal(store.get([14, 19, 16]), null);
});

test('P20-01 classifyThermalTell, warm probe inventory, and thermal sensor activation', () => {
  assert.equal(classifyThermalTell('flamethrower'), 'heat');
  assert.equal(classifyThermalTell('laser-grid'), 'heat');
  assert.equal(classifyThermalTell('induction-furnace'), 'heat');
  assert.equal(classifyThermalTell('gamma-pulse'), 'heat');
  assert.equal(classifyThermalTell('hemorrhage-dart'), 'heat');
  assert.equal(classifyThermalTell('cryo-vent'), 'frost');
  assert.equal(classifyThermalTell('steam-autoclave'), 'frost');
  assert.equal(classifyThermalTell('ferrofluid-orb'), null);
  assert.equal(classifyThermalTell('chain-hooks'), null);
  assert.equal(classifyThermalTell(null), null);

  assert.equal(doesBootTriggerTrap('thermal', { warm: false }), false);
  assert.equal(doesBootTriggerTrap('thermal', { bounced: true, impactSpeed: 10, warm: false }), false);
  assert.equal(doesBootTriggerTrap('thermal', { warm: true }), true);

  assert.equal(WARM_PROBE_CHARGES, 3);
  const probes = createWarmProbeInventory();
  assert.equal(probes.remaining(), 3);
  assert.equal(probes.consume(), true);
  assert.equal(probes.consume(), true);
  assert.equal(probes.consume(), true);
  assert.equal(probes.remaining(), 0);
  assert.equal(probes.consume(), false);
  assert.deepEqual(probes.snapshot(), { remaining: 0, max: 3 });
  probes.reset();
  assert.equal(probes.remaining(), 3);
});

test('P20-02 computeThumbstickAxes applies radial deadzone, clamping, and normalized axes', () => {
  const dz = computeThumbstickAxes(3, -3, 42, 0.16, {});
  assert.deepEqual(dz, { x: 0, y: 0, knobX: 0, knobY: 0 });

  const fwd = computeThumbstickAxes(0, -42, 42, 0.16, {});
  assert.equal(fwd.x, 0);
  assert.ok(Math.abs(fwd.y - 1) < 1e-6);
  assert.equal(fwd.knobY, -42);

  const over = computeThumbstickAxes(100, 0, 42, 0.16, {});
  assert.ok(Math.abs(over.x - 1) < 1e-6);
  assert.equal(over.y, 0);
  assert.equal(over.knobX, 42);

  const diag = computeThumbstickAxes(-30, 30, 42, 0.16, {});
  assert.ok(diag.x < -0.5 && diag.y < -0.5);
  assert.ok(Math.hypot(diag.knobX, diag.knobY) <= 42.01);
});

test('P21-01 computeMovementNoise and doesPlayerNoiseTriggerSoundTrap gate acoustic triggers cleanly', () => {
  const idle = computeMovementNoise({ moving: false });
  const crawl = computeMovementNoise({ posture: 'crawl', moving: true });
  const crouch = computeMovementNoise({ posture: 'crouch', moving: true });
  const barefootWalk = computeMovementNoise({ posture: 'stand', moving: true, barefoot: true });
  const bootedWalk = computeMovementNoise({ posture: 'stand', moving: true, barefoot: false });
  const sprint = computeMovementNoise({ posture: 'stand', running: true, moving: true });

  assert.ok(idle < crawl && crawl < crouch && crouch < barefootWalk);
  assert.ok(barefootWalk < SOUND_TRAP_TRIGGER_DB);
  assert.ok(SOUND_TRAP_TRIGGER_DB < bootedWalk && bootedWalk < sprint);

  assert.equal(doesPlayerNoiseTriggerSoundTrap(crawl), false);
  assert.equal(doesPlayerNoiseTriggerSoundTrap(crouch), false);
  assert.equal(doesPlayerNoiseTriggerSoundTrap(barefootWalk), false);
  assert.equal(doesPlayerNoiseTriggerSoundTrap(bootedWalk), true);
  assert.equal(doesPlayerNoiseTriggerSoundTrap(sprint), true);

  assert.ok(computeHatchNoise({ quiet: true }) < SOUND_TRAP_TRIGGER_DB);
  assert.ok(computeHatchNoise({ quiet: false }) >= SOUND_TRAP_TRIGGER_DB);
  assert.ok(computeHatchNoise({ slamming: true }) > computeHatchNoise({ quiet: false }));
});

test('P21-02 quiet-latch hatch durations and adjacent sound trap alert logic', () => {
  assert.ok(HATCH_QUIET_OPEN_DURATION_SEC > HATCH_OPEN_DURATION_SEC);
  assert.ok(HATCH_QUIET_CLOSE_DURATION_SEC > HATCH_CLOSE_DURATION_SEC);
  assert.equal(shouldHatchAlertAdjacentSoundTrap({ quiet: true, adjacentSensorType: 'sound', doorBOpen: true }), false);
  assert.equal(shouldHatchAlertAdjacentSoundTrap({ quiet: false, adjacentSensorType: 'sound', doorBOpen: false }), false);
  assert.equal(shouldHatchAlertAdjacentSoundTrap({ quiet: false, adjacentSensorType: 'sound' }), false);
  assert.equal(shouldHatchAlertAdjacentSoundTrap({ quiet: false, adjacentSensorType: 'sound', doorBOpen: true }), true);
  assert.equal(shouldHatchAlertAdjacentSoundTrap({ quiet: false, adjacentSensorType: 'motion', doorBOpen: true }), false);
  assert.equal(shouldHatchAlertAdjacentSoundTrap({ quiet: false, adjacentSensorType: 'thermal', doorBOpen: true }), false);
});

test('P21-03 stepBreathHold, classifyNoiseFloor, and computeHeartbeatCadence model somatic stealth feedback', () => {
  const scratch = {};
  const hold1 = stepBreathHold({ holding: true, staminaSec: 2.0, exhausted: false, dtSec: 1.0 }, scratch);
  assert.equal(hold1.active, true);
  assert.equal(hold1.gasped, false);
  assert.equal(hold1.exhausted, false);
  assert.equal(hold1.staminaSec, 1.0);

  const deplete = stepBreathHold({ holding: true, staminaSec: hold1.staminaSec, exhausted: false, dtSec: 1.2 }, scratch);
  assert.equal(deplete.active, false);
  assert.equal(deplete.gasped, true);
  assert.equal(deplete.exhausted, true);
  assert.equal(deplete.staminaSec, 0);
  assert.ok(BREATH_EXHAUST_NOISE >= SOUND_TRAP_TRIGGER_DB);
  assert.ok(BREATH_HOLD_NOISE_SCALE > 0 && BREATH_HOLD_NOISE_SCALE < 1);

  const partialRec = stepBreathHold({ holding: false, staminaSec: 0.5, exhausted: true, dtSec: 1.0 }, scratch);
  assert.ok(Math.abs(partialRec.staminaSec - (0.5 + BREATH_RECOVERY_RATE)) < 1e-6);
  assert.equal(partialRec.exhausted, true);

  const clearThresh = BREATH_HOLD_MAX_SEC * BREATH_EXHAUST_CLEAR_RATIO;
  const fullRec = stepBreathHold({ holding: false, staminaSec: clearThresh, exhausted: true, dtSec: 0.1 }, scratch);
  assert.equal(fullRec.exhausted, false);

  const quiet = classifyNoiseFloor(0.04);
  assert.equal(quiet.tier, 'quiet');
  assert.equal(quiet.bars, '▁');
  const warn = classifyNoiseFloor(SOUND_TRAP_TRIGGER_DB * 0.7);
  assert.equal(warn.tier, 'warn');
  assert.equal(warn.bars, '▁▂▄');
  const loud = classifyNoiseFloor(SOUND_TRAP_TRIGGER_DB);
  assert.equal(loud.tier, 'loud');
  assert.equal(loud.bars, '▁▂▄█');

  const unarmed = computeHeartbeatCadence(false, 0.5, false);
  assert.equal(unarmed.active, false);
  const calm = computeHeartbeatCadence(true, 0.05, false);
  const anxious = computeHeartbeatCadence(true, 0.44, false);
  const steady = computeHeartbeatCadence(true, 0.44, true);
  assert.equal(calm.active, true);
  assert.ok(anxious.intervalSec < calm.intervalSec);
  assert.ok(anxious.intensity > calm.intensity);
  assert.ok(steady.intervalSec > anxious.intervalSec);
  assert.ok(steady.intensity < anxious.intensity);
});

test('P21-04 classifyWallKnockEcho and computeBootImpactNoise distinguish surface echoes and bait rules', () => {
  const scratch = {};
  const ch = classifyWallKnockEcho({ isVoid: false, adjacentTrapped: true, adjacentSensorType: 'sound', doorOpen: false });
  assert.equal(ch.surface, 'chamber');
  assert.equal(ch.alertsAdjacentSoundTrap, false);
  assert.ok(ch.decaySec < 0.7);

  const openSound = classifyWallKnockEcho({ isVoid: false, adjacentTrapped: true, adjacentSensorType: 'sound', doorOpen: true }, scratch);
  assert.equal(openSound, scratch);
  assert.equal(openSound.alertsAdjacentSoundTrap, true);

  const vd = classifyWallKnockEcho({ isVoid: true, isDockedBridge: false });
  assert.equal(vd.surface, 'void');
  assert.ok(vd.decaySec > 1.0);
  assert.equal(vd.alertsAdjacentSoundTrap, false);

  const br = classifyWallKnockEcho({ isVoid: true, isDockedBridge: true });
  assert.equal(br.surface, 'bridge');
  assert.ok(br.resonance > ch.resonance && ch.resonance > vd.resonance);

  assert.ok(WALL_KNOCK_NOISE >= SOUND_TRAP_TRIGGER_DB);
  assert.equal(computeBootImpactNoise(0, false), 0);
  assert.ok(computeBootImpactNoise(6, false) > SOUND_TRAP_TRIGGER_DB);
  assert.ok(computeBootImpactNoise(2, true) > computeBootImpactNoise(2, false));
  assert.equal(computeBootImpactNoise(50, true), 1);
});
