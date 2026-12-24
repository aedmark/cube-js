import {
  CYCLE_SHIFTS, EXIT_INTERVAL_SHIFTS, MINUTES_PER_SHIFT, SHELL_EXITS, dockedExitAtShift
} from '../bridge-cycle.mjs';
import { getSharedLatticeMotion, queryChamberVeinState } from '../lattice-motion.mjs';
import { FILM_ROOM, SIDE, exitBridgeCoordinate, getExitMode, roomHazard, seededSpawnRoom } from '../lattice.mjs';
import { DEATH_STAGE_BOUND, DUCT_ENTRY_ALONG, INTERIOR_HALF } from './movement.mjs';

export const TRAP_NAMES = {
  'ferrofluid-orb': 'Ferrofluid spike orb',
  'flamethrower': 'Flamethrower jets',
  'acid-spray': 'Acid spray nozzles',
  'spike-array': 'Retractable spike array',
  'laser-grid': 'Laser plasma grid',
  'cryo-vent': 'Cryo-nitrogen purge',
  'gravity-well': 'Gravity inversion well',
  'tesla-arc': 'Arc-flash Tesla coils',
  'sonic-shatter': 'Acoustic resonance chamber',
  'wall-press': 'Hydraulic wall press',
  'chain-hooks': 'Barbed chain hooks',
  'pendulum-scythes': 'Counterweighted pendulum blades',
  'shrapnel-vortex': 'Centrifugal glass tornado',
  'needle-loom': 'Acoustic tension harp wires',
  'steam-autoclave': 'Superheated steam autoclave',
  'induction-furnace': 'Infrared induction kiln',
  'floor-maw': 'Ceiling iris & counter-auger',
  'flood-chamber': 'Submersion flood lock',
  'sentinel-sphere': 'Silver sentinel drill sphere',
  'gamma-pulse': 'Cherenkov radiation purge',
  'abyss-drop': 'Bottomless shaft drop',
  'sentry-turrets': 'Automated .50-cal turrets',
  'hemorrhage-dart': 'Hyperbaric bloat dart',
  'vacuum-breach': 'Hull-breach vacuum grate',
  'iron-maiden': 'Pneumatic iron maiden',
  'locust-swarm': 'Flesh-eating micro-swarm',
  'mangle-rollers': 'Counter-rotating mangle rollers',
  'kinetic-railgun': 'Electromagnetic railgun',
  'centrifuge-room': 'High-G centrifuge chamber'
};

export const SENSOR_LABELS = Object.freeze({
  motion: 'Motion sensor',
  sound: 'Sound sensor',
  thermal: 'Thermal sensor'
});

export const SHIFT_CYCLE_REAL_SECONDS = 45;
export const SHIFT_WARNING_WINDOW_SECONDS = 8;
export const TRAP_TELL_INITIAL_DELAY_SEC = 1.1;
export const TRAP_TELL_INTERVAL_SEC = 5.5;
export const ESCAPE_SEQUENCE_DURATION_SEC = 3.6;
export const SHIFT_LURCH_DURATION_SEC = 1.35;

export function computeDeathStagePosition(x, z) {
  const clamp = v => (v < -DEATH_STAGE_BOUND ? -DEATH_STAGE_BOUND : v > DEATH_STAGE_BOUND ? DEATH_STAGE_BOUND : v);
  return {
    x: clamp(x * 0.65),
    z: clamp(z * 0.65)
  };
}

export function computeFirstPersonTrapBeat(
  trapType,
  elapsed,
  telEnd = 2.15,
  originPitch = 0,
  originYaw = 0,
  out = {
    pitch: 0, yaw: 0, roll: 0, offsetY: 0, shakeAmp: 0,
    bloom: 0.18, streak: 0.04, chromatic: 0.0012, vignette: 0.44
  }
) {
  const dur = Math.max(0.1, telEnd);
  const u = Math.max(0, Math.min(1, (elapsed || 0) / dur));
  const s = u * u * (3 - 2 * u);
  let pitch = originPitch + 0.34 * s;
  let yaw = originYaw + 0.35 * s;
  let roll = Math.sin(elapsed * 29) * 0.04 * s;
  let offsetY = 0;
  let shakeAmp = 0.022 * s;
  let bloom = 0.18 + 0.20 * s;
  let streak = 0.04 + 0.10 * s;
  let chromatic = 0.0012 + 0.0024 * s;
  let vignette = 0.44 + 0.12 * s;

  if (trapType === 'gravity-well') {
    offsetY = 0.85 * Math.pow(s, 1.4);
    pitch = originPitch + (0.88 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 2.1) * 0.14 * s;
    roll = Math.sin(elapsed * 19) * 0.06 * s;
    shakeAmp = 0.032 * s;
    bloom = 0.20 + 0.28 * s;
    chromatic = 0.0014 + 0.0030 * s;
    vignette = 0.46 + 0.18 * s;
  } else if (trapType === 'laser-grid') {
    offsetY = -0.75 * s;
    pitch = originPitch + (0.16 - originPitch) * s;
    yaw = originYaw + Math.sin(s * Math.PI * 1.35) * 0.65;
    roll = -0.05 * s;
    shakeAmp = 0.014 * s;
    bloom = 0.22 + 0.34 * s;
    streak = 0.06 + 0.18 * s;
    chromatic = 0.0015 + 0.0032 * s;
    vignette = 0.45 + 0.16 * s;
  } else if (trapType === 'cryo-vent') {
    offsetY = -0.22 * s;
    pitch = originPitch + (0.52 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 1.8) * 0.28 * s;
    roll = Math.sin(elapsed * 46) * 0.035 * s;
    shakeAmp = 0.028 * s;
    bloom = 0.20 + 0.26 * s;
    chromatic = 0.0014 + 0.0026 * s;
    vignette = 0.46 + 0.32 * s;
  } else if (trapType === 'tesla-arc') {
    const strobe = Math.sin(elapsed * 34) > 0 ? 1 : 0.2;
    offsetY = -0.15 * s;
    pitch = originPitch + (0.28 - originPitch) * s;
    yaw = originYaw + Math.sin(s * Math.PI * 2.5) * 0.85;
    roll = Math.sin(elapsed * 37) * 0.06 * s;
    shakeAmp = 0.030 * s;
    bloom = 0.20 + 0.36 * s * strobe;
    streak = 0.05 + 0.20 * s * strobe;
    chromatic = 0.0016 + 0.0042 * s * strobe;
    vignette = 0.45 + 0.18 * s;
  } else if (trapType === 'sonic-shatter') {
    const vib = Math.sin(elapsed * 68);
    offsetY = -0.45 * s;
    pitch = originPitch + (0.12 - originPitch) * s + vib * 0.03 * s;
    yaw = originYaw + Math.sin(elapsed * 3.2) * 0.24 * s;
    roll = vib * 0.055 * s;
    shakeAmp = 0.048 * s;
    bloom = 0.20 + 0.32 * s;
    streak = 0.06 + 0.16 * s;
    chromatic = 0.0018 + 0.0056 * s;
    vignette = 0.48 + 0.22 * s;
  } else if (trapType === 'flamethrower') {
    pitch = originPitch + (0.38 - originPitch) * s;
    yaw = originYaw + 0.55 * s;
    roll = Math.sin(elapsed * 26) * 0.04 * s;
    shakeAmp = 0.024 * s;
    bloom = 0.22 + 0.38 * s;
    streak = 0.06 + 0.16 * s;
    vignette = 0.46 + 0.15 * s;
  } else if (trapType === 'acid-spray') {
    offsetY = -0.30 * s;
    pitch = originPitch + (0.48 - originPitch) * s;
    yaw = originYaw - 0.50 * s;
    roll = -Math.sin(elapsed * 24) * 0.045 * s;
    shakeAmp = 0.022 * s;
    bloom = 0.20 + 0.28 * s;
    vignette = 0.46 + 0.26 * s;
  } else if (trapType === 'spike-array') {
    offsetY = -0.18 * s;
    pitch = originPitch + (0.18 - originPitch) * s + Math.sin(s * Math.PI * 2.0) * 0.18;
    yaw = originYaw + Math.sin(s * Math.PI * 3.0) * 0.75;
    roll = Math.sin(elapsed * 32) * 0.05 * s;
    shakeAmp = 0.028 * s;
    bloom = 0.19 + 0.24 * s;
    vignette = 0.46 + 0.18 * s;
  } else if (trapType === 'ferrofluid-orb') {
    offsetY = -0.10 * s;
    pitch = originPitch + (0.78 - originPitch) * s;
    yaw = originYaw + 0.12 * s;
    roll = Math.sin(elapsed * 22) * 0.028 * s;
    shakeAmp = 0.018 * s;
    bloom = 0.20 + 0.28 * s;
    streak = 0.06 + 0.14 * s;
    chromatic = 0.0014 + 0.0034 * s;
    vignette = 0.45 + 0.16 * s;
  } else if (trapType === 'pendulum-scythes') {
    pitch = originPitch + (0.62 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 2.6) * 0.24 * s;
    roll = Math.sin(elapsed * 18) * 0.03 * s;
    shakeAmp = 0.020 * s;
    bloom = 0.20 + 0.24 * s;
    streak = 0.08 + 0.16 * s;
    chromatic = 0.0014 + 0.0028 * s;
    vignette = 0.45 + 0.16 * s;
  } else if (trapType === 'shrapnel-vortex') {
    pitch = originPitch + (-0.28 + 0.56 * s - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 4.5) * 0.42 * s;
    roll = Math.sin(elapsed * 24) * 0.065 * s;
    shakeAmp = 0.034 * s;
    bloom = 0.22 + 0.34 * s;
    streak = 0.08 + 0.20 * s;
    chromatic = 0.0016 + 0.0044 * s;
    vignette = 0.46 + 0.20 * s;
  } else if (trapType === 'needle-loom') {
    pitch = originPitch + (0.14 - originPitch) * s;
    yaw = originYaw + Math.sin(s * Math.PI * 1.8) * 0.52;
    roll = Math.sin(elapsed * 42) * 0.028 * s;
    shakeAmp = 0.016 * s;
    bloom = 0.20 + 0.28 * s;
    streak = 0.08 + 0.22 * s;
    chromatic = 0.0014 + 0.0036 * s;
    vignette = 0.45 + 0.16 * s;
  } else if (trapType === 'steam-autoclave') {
    offsetY = -0.32 * s;
    pitch = originPitch + (0.34 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 2.4) * 0.36 * s;
    roll = Math.sin(elapsed * 28) * 0.045 * s;
    shakeAmp = 0.026 * s;
    bloom = 0.24 + 0.42 * s;
    streak = 0.05 + 0.14 * s;
    chromatic = 0.0014 + 0.0032 * s;
    vignette = 0.46 + 0.30 * s;
  } else if (trapType === 'induction-furnace') {
    offsetY = -0.26 * s;
    pitch = originPitch + (0.24 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 2.2) * 0.42 * s;
    roll = Math.sin(elapsed * 32) * 0.042 * s;
    shakeAmp = 0.024 * s;
    bloom = 0.26 + 0.52 * s;
    streak = 0.10 + 0.24 * s;
    chromatic = 0.0016 + 0.0038 * s;
    vignette = 0.48 + 0.34 * s;
  } else if (trapType === 'floor-maw') {
    offsetY = 0.12 * s;
    pitch = originPitch + (0.88 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 3.6) * 0.22 * s;
    roll = Math.sin(elapsed * 34) * 0.05 * s;
    shakeAmp = 0.036 * s;
    bloom = 0.22 + 0.30 * s;
    streak = 0.06 + 0.16 * s;
    chromatic = 0.0016 + 0.0040 * s;
    vignette = 0.48 + 0.28 * s;
  } else if (trapType === 'flood-chamber') {
    offsetY = 0.28 * s;
    pitch = originPitch + (0.72 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 2.1) * 0.34 * s;
    roll = Math.sin(elapsed * 5.2) * 0.055 * s;
    shakeAmp = 0.018 * s;
    bloom = 0.22 + 0.32 * s;
    streak = 0.06 + 0.14 * s;
    chromatic = 0.0014 + 0.0046 * s;
    vignette = 0.46 + 0.36 * s;
  } else if (trapType === 'sentinel-sphere') {
    pitch = originPitch + (0.12 + Math.sin(elapsed * 3.8) * 0.18 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 4.2) * 0.65 * s;
    roll = Math.sin(elapsed * 26) * 0.045 * s;
    shakeAmp = 0.022 * s;
    bloom = 0.24 + 0.34 * s;
    streak = 0.10 + 0.24 * s;
    chromatic = 0.0014 + 0.0042 * s;
    vignette = 0.45 + 0.22 * s;
  } else if (trapType === 'gamma-pulse') {
    offsetY = -0.34 * s;
    pitch = originPitch + (0.28 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 3.1) * 0.32 * s;
    roll = Math.sin(elapsed * 52) * 0.055 * s;
    shakeAmp = 0.036 * s;
    bloom = 0.28 + 0.62 * s;
    streak = 0.14 + 0.32 * s;
    chromatic = 0.0022 + 0.0075 * s;
    vignette = 0.46 + 0.34 * s;
  } else if (trapType === 'abyss-drop') {
    offsetY = -0.85 * Math.pow(s, 1.8);
    pitch = originPitch + (-1.05 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 3.6) * 0.25 * s;
    roll = Math.sin(elapsed * 22) * 0.08 * s;
    shakeAmp = 0.044 * s;
    bloom = 0.20 + 0.26 * s;
    streak = 0.08 + 0.22 * s;
    chromatic = 0.0018 + 0.0046 * s;
    vignette = 0.48 + 0.40 * s;
  } else if (trapType === 'sentry-turrets') {
    pitch = originPitch + (0.48 - originPitch) * s;
    yaw = originYaw + Math.sin(s * Math.PI * 2.2) * 0.68;
    roll = Math.sin(elapsed * 30) * 0.04 * s;
    shakeAmp = 0.032 * s;
    bloom = 0.24 + 0.42 * s;
    streak = 0.12 + 0.28 * s;
    chromatic = 0.0016 + 0.0044 * s;
    vignette = 0.46 + 0.24 * s;
  } else if (trapType === 'hemorrhage-dart') {
    pitch = originPitch + (-0.22 + Math.sin(elapsed * 8.5) * 0.08 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 6.4) * 0.28 * s;
    roll = Math.sin(elapsed * 19) * 0.065 * s;
    shakeAmp = 0.028 * s;
    bloom = 0.22 + 0.36 * s;
    streak = 0.06 + 0.14 * s;
    chromatic = 0.0018 + 0.0052 * s;
    vignette = 0.48 + 0.38 * s;
  } else if (trapType === 'vacuum-breach') {
    pitch = originPitch + (-0.12 - originPitch) * s;
    yaw = originYaw + (0 - originYaw) * s;
    roll = Math.sin(elapsed * 32) * 0.09 * s;
    shakeAmp = 0.052 * s;
    bloom = 0.20 + 0.22 * s;
    streak = 0.12 + 0.24 * s;
    chromatic = 0.0020 + 0.0048 * s;
    vignette = 0.48 + 0.36 * s;
  } else if (trapType === 'iron-maiden') {
    pitch = originPitch + (-0.08 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 5.2) * 0.85 * s;
    roll = Math.sin(elapsed * 22) * 0.03 * s;
    shakeAmp = 0.024 * s;
    bloom = 0.18 + 0.12 * s;
    streak = 0.04;
    chromatic = 0.0014 + 0.0028 * s;
    vignette = 0.48 + 0.48 * s;
  } else if (trapType === 'locust-swarm') {
    pitch = originPitch + (-0.28 + Math.sin(elapsed * 7.8) * 0.18 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 6.5) * 0.55 * s;
    roll = Math.sin(elapsed * 26) * 0.075 * s;
    shakeAmp = 0.038 * s;
    bloom = 0.18 + 0.14 * s;
    streak = 0.06 + 0.12 * s;
    chromatic = 0.0018 + 0.0038 * s;
    vignette = 0.50 + 0.38 * s;
  } else if (trapType === 'mangle-rollers') {
    pitch = originPitch + (-0.98 - originPitch) * s;
    yaw = originYaw + Math.sin(elapsed * 5.2) * 0.18 * s;
    roll = Math.sin(elapsed * 28) * 0.055 * s;
    shakeAmp = 0.044 * s;
    bloom = 0.20 + 0.24 * s;
    streak = 0.08 + 0.18 * s;
    chromatic = 0.0018 + 0.0042 * s;
    vignette = 0.48 + 0.36 * s;
  } else if (trapType === 'kinetic-railgun') {
    pitch = originPitch + (-0.06 - originPitch) * s;
    yaw = originYaw + (0 - originYaw) * s;
    roll = Math.sin(elapsed * 32) * 0.035 * s;
    shakeAmp = 0.028 * s;
    bloom = 0.24 + 0.55 * s;
    streak = 0.14 + 0.34 * s;
    chromatic = 0.0022 + 0.0068 * s;
    vignette = 0.46 + 0.34 * s;
  } else if (trapType === 'centrifuge-room') {
    pitch = originPitch + (0.04 - originPitch) * s;
    yaw = originYaw + elapsed * 3.8 * s;
    roll = 0.28 * s;
    shakeAmp = 0.048 * s;
    bloom = 0.20 + 0.22 * s;
    streak = 0.14 + 0.28 * s;
    chromatic = 0.0020 + 0.0052 * s;
    vignette = 0.48 + 0.38 * s;
  }

  out.pitch = pitch;
  out.yaw = yaw;
  out.roll = roll;
  out.offsetY = offsetY;
  out.shakeAmp = shakeAmp;
  out.bloom = bloom;
  out.streak = streak;
  out.chromatic = chromatic;
  out.vignette = vignette;
  return out;
}

/** Check whether the live Bridge dock aligns with the explorer's current exit room. */
export function isBridgeExitDocked(room, shiftState) {
  const inner = shiftState?.docked ? shiftState.dockedExit?.inner : null;
  return Boolean(
    inner
    && Array.isArray(room)
    && room.length === 3
    && room[0] === inner[0]
    && room[1] === inner[1]
    && room[2] === inner[2]
  );
}

/** Pure easing curves for the Bridge escape tunnel glide, whiteout veil, and exit card reveal. */
export function computeEscapeProgress(elapsedSec, durationSec = ESCAPE_SEQUENCE_DURATION_SEC) {
  const dur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : ESCAPE_SEQUENCE_DURATION_SEC;
  const elapsed = Number.isFinite(elapsedSec) && elapsedSec > 0 ? elapsedSec : 0;
  const t = Math.max(0, Math.min(1, elapsed / dur));
  const smooth = (v) => {
    const c = v < 0 ? 0 : v > 1 ? 1 : v;
    return c * c * (3 - 2 * c);
  };
  const moveT = smooth(t / 0.88);
  const whiteout = smooth((t - 0.40) / 0.48);
  const bloomT = smooth((t - 0.25) / 0.63);
  return {
    t,
    moveT,
    whiteout,
    bloom: 0.14 + 1.45 * bloomT,
    threshold: 0.88 - 0.68 * bloomT,
    showOverlay: t >= 0.88
  };
}

/** Compute live Cube shift countdown, simulated 24h clock, and Bridge docking objective. */
export function computeLiveShiftState(
  realElapsedSec,
  shiftRealSeconds = SHIFT_CYCLE_REAL_SECONDS,
  out = null,
  exitMode = getExitMode()
) {
  const stepSeconds = Number.isFinite(shiftRealSeconds) && shiftRealSeconds > 0
    ? shiftRealSeconds
    : SHIFT_CYCLE_REAL_SECONDS;
  const elapsed = Number.isFinite(realElapsedSec) && realElapsedSec > 0 ? realElapsedSec : 0;
  const rawShift = Math.floor(elapsed / stepSeconds);
  const shiftIndex = rawShift % CYCLE_SHIFTS;
  const secondsIntoShift = elapsed - rawShift * stepSeconds;
  const rawRemaining = stepSeconds - secondsIntoShift;
  const secondsToNextShift = rawRemaining <= 1e-6 ? stepSeconds : Math.ceil(rawRemaining);
  const simMinutes = shiftIndex * MINUTES_PER_SHIFT;
  const dockedExit = dockedExitAtShift(shiftIndex, exitMode) ?? null;
  const docked = Boolean(dockedExit);
  let nextDockExit = SHELL_EXITS[0];
  let nextDockShift = 0;
  let shiftsUntilDock = docked ? 0 : (CYCLE_SHIFTS - shiftIndex);
  if (exitMode !== 'canon') {
    const nextDockSlot = (Math.floor(shiftIndex / EXIT_INTERVAL_SHIFTS) + 1) % SHELL_EXITS.length;
    nextDockExit = SHELL_EXITS[nextDockSlot];
    nextDockShift = (Math.floor(shiftIndex / EXIT_INTERVAL_SHIFTS) + 1) * EXIT_INTERVAL_SHIFTS;
    shiftsUntilDock = docked ? 0 : (nextDockShift - shiftIndex);
  }

  const state = out ?? {};
  state.rawShift = rawShift;
  state.shiftIndex = shiftIndex;
  state.totalShifts = CYCLE_SHIFTS;
  state.secondsIntoShift = secondsIntoShift;
  state.secondsToNextShift = secondsToNextShift;
  state.simMinutes = simMinutes;
  state.docked = docked;
  state.dockedExit = dockedExit;
  state.nextDockExit = nextDockExit;
  state.nextDockShift = nextDockShift % CYCLE_SHIFTS;
  state.shiftsUntilDock = shiftsUntilDock;
  state.warning = rawRemaining <= SHIFT_WARNING_WINDOW_SECONDS;
  return state;
}

export function computeChamberShiftStatus(
  room,
  realElapsedSec,
  shiftRealSeconds = SHIFT_CYCLE_REAL_SECONDS,
  motion = getSharedLatticeMotion(),
  out = null
) {
  const live = computeLiveShiftState(realElapsedSec, shiftRealSeconds);
  const vein = queryChamberVeinState(motion, room, live.shiftIndex);
  const status = out ?? { nextCoord: [0, 0, 0], shiftDelta: [0, 0, 0] };
  if (!status.nextCoord) status.nextCoord = [0, 0, 0];
  if (!status.shiftDelta) status.shiftDelta = [0, 0, 0];
  status.shiftIndex = live.shiftIndex;
  status.secondsToNextShift = live.secondsToNextShift;
  status.warning = live.warning;
  status.inVein = vein.inVein;
  status.veinId = vein.veinId;
  status.veinKind = vein.veinKind;
  status.willShiftNext = vein.willShiftNext;
  status.nextShift = vein.nextShift;
  status.nextCoord[0] = vein.nextCoord[0];
  status.nextCoord[1] = vein.nextCoord[1];
  status.nextCoord[2] = vein.nextCoord[2];
  status.shiftDelta[0] = vein.shiftDelta[0];
  status.shiftDelta[1] = vein.shiftDelta[1];
  status.shiftDelta[2] = vein.shiftDelta[2];
  return status;
}

export function resolveOccupiedRoomShift(
  room,
  prevShiftIndex,
  motion = getSharedLatticeMotion(),
  out = null
) {
  const vein = queryChamberVeinState(motion, room, prevShiftIndex);
  const res = out ?? { nextRoom: [0, 0, 0], shiftDelta: [0, 0, 0] };
  if (!res.nextRoom) res.nextRoom = [0, 0, 0];
  if (!res.shiftDelta) res.shiftDelta = [0, 0, 0];

  res.shifted = vein.willShiftNext;
  res.veinId = vein.veinId;
  res.veinKind = vein.veinKind;
  res.nextRoom[0] = vein.nextCoord[0];
  res.nextRoom[1] = vein.nextCoord[1];
  res.nextRoom[2] = vein.nextCoord[2];
  res.shiftDelta[0] = vein.shiftDelta[0];
  res.shiftDelta[1] = vein.shiftDelta[1];
  res.shiftDelta[2] = vein.shiftDelta[2];

  if (vein.willShiftNext) {
    // World [X, Y, Z] maps from Cube axes [1, 2, 0]; inertial lurch opposes room acceleration.
    res.lurchX = -vein.shiftDelta[1];
    res.lurchY = -vein.shiftDelta[2];
    res.lurchZ = -vein.shiftDelta[0];
  } else {
    res.lurchX = 0;
    res.lurchY = 0;
    res.lurchZ = 0;
  }
  return res;
}

export function computeInertialLurchOffset(
  remainingSec,
  durationSec,
  lurchX,
  lurchY,
  lurchZ,
  out = null
) {
  const res = out ?? { dx: 0, dy: 0, dz: 0, roll: 0, pitch: 0 };
  if (!(remainingSec > 0) || !(durationSec > 0)) {
    res.dx = 0;
    res.dy = 0;
    res.dz = 0;
    res.roll = 0;
    res.pitch = 0;
    return res;
  }
  const u = Math.max(0, Math.min(1, 1 - remainingSec / durationSec));
  const env = Math.sin(u * Math.PI) * Math.exp(-2.2 * u);
  const rumble = Math.sin(u * Math.PI * 10) * 0.14 * (1 - u);
  res.dx = lurchX * 0.48 * env + (lurchZ !== 0 ? rumble * 0.04 : 0);
  res.dy = lurchY * 0.34 * env + rumble * 0.03;
  res.dz = lurchZ * 0.48 * env;
  res.roll = lurchX * 0.042 * env + rumble * 0.018;
  res.pitch = -lurchY * 0.032 * env + lurchZ * 0.024 * env;
  return res;
}

export function isInHatchCrawlspace(eyePos, openDoor, crossing = null) {
  if (crossing && (crossing.stage === 'inspect' || crossing.stage === 'enter')) {
    return true;
  }
  if (!openDoor || openDoor.doorAState !== 'open' || !eyePos) {
    return false;
  }
  if (openDoor.isVertical) {
    return Boolean(openDoor.climbing && Math.abs(eyePos.y) > INTERIOR_HALF - 1.4);
  }
  const along = eyePos.x * openDoor.dirX + eyePos.z * openDoor.dirZ;
  return along > DUCT_ENTRY_ALONG;
}

export function evaluateHatchShearHazard({
  room,
  nextRoom = null,
  prevShiftIndex = 0,
  isBridgeExit = false,
  wasDockedBridgeExit = false,
  isDockedBridgeNow = false,
  inCrawlspace = false,
  motion = getSharedLatticeMotion()
} = {}) {
  if (!inCrawlspace) {
    return { sheared: false, reason: null, relativeDelta: [0, 0, 0] };
  }
  if (isBridgeExit && wasDockedBridgeExit && !isDockedBridgeNow) {
    return { sheared: true, reason: 'bridge-depart', relativeDelta: [0, 0, 0] };
  }
  const cur = queryChamberVeinState(motion, room, prevShiftIndex);
  const curDx = cur.shiftDelta[0];
  const curDy = cur.shiftDelta[1];
  const curDz = cur.shiftDelta[2];
  const curMoved = cur.willShiftNext;

  let adjDx = 0;
  let adjDy = 0;
  let adjDz = 0;
  let adjMoved = false;
  if (nextRoom) {
    const adj = queryChamberVeinState(motion, nextRoom, prevShiftIndex);
    adjDx = adj.shiftDelta[0];
    adjDy = adj.shiftDelta[1];
    adjDz = adj.shiftDelta[2];
    adjMoved = adj.willShiftNext;
  }

  const rdx = curDx - adjDx;
  const rdy = curDy - adjDy;
  const rdz = curDz - adjDz;
  if (rdx !== 0 || rdy !== 0 || rdz !== 0) {
    const reason = curMoved && !adjMoved
      ? 'room-shifted'
      : (!curMoved && adjMoved ? 'adjacent-shifted' : 'differential-vein');
    return { sheared: true, reason, relativeDelta: [rdx, rdy, rdz] };
  }
  return { sheared: false, reason: null, relativeDelta: [0, 0, 0] };
}

export function computePreShiftTellIntensity(
  secondsRemaining,
  willShiftNext,
  warningWindowSec = SHIFT_WARNING_WINDOW_SECONDS
) {
  if (!willShiftNext || !Number.isFinite(secondsRemaining) || secondsRemaining <= 0 || !(warningWindowSec > 0)) {
    return 0;
  }
  if (secondsRemaining > warningWindowSec) return 0;
  const raw = 1 - secondsRemaining / warningWindowSec;
  return Math.min(1, Math.max(0.15, raw));
}

export function pickRandomSafeRoom(rng = Math.random, excludeRoom = null) {
  const sampleCoord = () => Math.floor(Math.max(0, Math.min(0.999999, rng())) * SIDE) + 1;
  for (let attempt = 0; attempt < 128; attempt += 1) {
    const candidate = [sampleCoord(), sampleCoord(), sampleCoord()];
    if (excludeRoom && candidate[0] === excludeRoom[0] && candidate[1] === excludeRoom[1] && candidate[2] === excludeRoom[2]) {
      continue;
    }
    if (!roomHazard(candidate).trapped && !exitBridgeCoordinate(candidate)) {
      return candidate;
    }
  }
  return [...FILM_ROOM];
}

export function resolveRespawnRoom({
  ironman = false,
  randomize = false,
  lastSafeRoom = null,
  currentRoom = null,
  rng = Math.random
} = {}) {
  if (ironman) {
    return randomize ? pickRandomSafeRoom(rng, currentRoom) : seededSpawnRoom();
  }
  if (Array.isArray(lastSafeRoom) && lastSafeRoom.length === 3 && !roomHazard(lastSafeRoom).trapped) {
    return [...lastSafeRoom];
  }
  if (Array.isArray(currentRoom) && currentRoom.length === 3) {
    return [...currentRoom];
  }
  return [...FILM_ROOM];
}

export function createTrapAftermathStore() {
  const entries = new Map();

  function keyOf(room) {
    if (!Array.isArray(room) || room.length !== 3) return null;
    if (!room.every(Number.isInteger)) return null;
    return `${room[0]},${room[1]},${room[2]}`;
  }

  function record(room, { trapType, x = 0, z = 0, yaw = 0, fallen = true } = {}) {
    const key = keyOf(room);
    if (!key || !trapType) return false;
    const prev = entries.get(key);
    if (prev && prev.fallen && !fallen) {
      entries.set(key, {
        trapType,
        x: prev.x,
        z: prev.z,
        yaw: prev.yaw,
        fallen: true
      });
      return true;
    }
    entries.set(key, {
      trapType,
      x: Number.isFinite(x) ? x : 0,
      z: Number.isFinite(z) ? z : 0,
      yaw: Number.isFinite(yaw) ? yaw : 0,
      fallen: Boolean(fallen)
    });
    return true;
  }

  function get(room) {
    const key = keyOf(room);
    return key ? (entries.get(key) ?? null) : null;
  }

  function has(room) {
    const key = keyOf(room);
    return key ? entries.has(key) : false;
  }

  function clear() {
    entries.clear();
  }

  function size() {
    return entries.size;
  }

  return { record, get, has, clear, size };
}
