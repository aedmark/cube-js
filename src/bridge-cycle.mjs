import { SHELL_INTERIOR_FEET, getExitMode, roomCenterFeet, worldAxis } from './lattice.mjs';

export const MINUTES_PER_SHIFT = 8;
export const BRIDGE_ROOM = 0;
export const BRIDGE_EXIT_AXIS = 1;
export const BRIDGE_INNER_DOCK = Object.freeze([14, 26, 14]);
export const CYCLE_SHIFTS = 180;
export const EXIT_INTERVAL_SHIFTS = 30;
export const BRIDGE_DOCK_SHIFT = CYCLE_SHIFTS;

export const SHELL_EXITS = Object.freeze([
  Object.freeze({ id: '+Y', axis: 1, sign:  1, slot: Object.freeze([14, 27, 14]), inner: Object.freeze([14, 26, 14]), shift:   0, label: '+Y face' }),
  Object.freeze({ id: '+X', axis: 0, sign:  1, slot: Object.freeze([27, 14, 14]), inner: Object.freeze([26, 14, 14]), shift:  30, label: '+X face' }),
  Object.freeze({ id: '+Z', axis: 2, sign:  1, slot: Object.freeze([14, 14, 27]), inner: Object.freeze([14, 14, 26]), shift:  60, label: '+Z face' }),
  Object.freeze({ id: '-Y', axis: 1, sign: -1, slot: Object.freeze([14,  0, 14]), inner: Object.freeze([14,  1, 14]), shift:  90, label: '-Y face' }),
  Object.freeze({ id: '-X', axis: 0, sign: -1, slot: Object.freeze([ 0, 14, 14]), inner: Object.freeze([ 1, 14, 14]), shift: 120, label: '-X face' }),
  Object.freeze({ id: '-Z', axis: 2, sign: -1, slot: Object.freeze([14, 14,  0]), inner: Object.freeze([14, 14,  1]), shift: 150, label: '-Z face' })
]);

const CIRCUIT_CORNERS = [
  [27, 27, 14],
  [27, 14, 27],
  [14,  0, 27],
  [ 0,  0, 14],
  [ 0, 14,  0],
  [14, 27,  0]
];

function stepSegment(points, from, to) {
  const cur = [...from];
  for (let axis = 0; axis < 3; axis++) {
    const delta = Math.sign(to[axis] - cur[axis]);
    while (cur[axis] !== to[axis]) {
      cur[axis] += delta;
      points.push(Object.freeze([...cur]));
    }
  }
}

function buildCircuit() {
  const slots = [SHELL_EXITS[0].slot];
  const exitSlotIndices = [0];
  const legSteps = [];
  for (let i = 0; i < SHELL_EXITS.length; i++) {
    const startCount = slots.length;
    const fromExit = SHELL_EXITS[i].slot;
    const corner = CIRCUIT_CORNERS[i];
    const toExit = SHELL_EXITS[(i + 1) % SHELL_EXITS.length].slot;
    stepSegment(slots, fromExit, corner);
    stepSegment(slots, corner, toExit);
    if (i === SHELL_EXITS.length - 1) {
      // Drop the duplicate closing copy of SHELL_EXITS[0].slot; last step connects slots[N-1] -> 0.
      slots.pop();
      legSteps.push(slots.length - startCount + 1);
    } else {
      exitSlotIndices.push(slots.length - 1);
      legSteps.push(slots.length - startCount);
    }
  }
  return { slots: Object.freeze(slots), exitSlotIndices, legSteps };
}

const CIRCUIT = buildCircuit();
export const BRIDGE_SLOTS = CIRCUIT.slots;
const EXIT_BY_SLOT = new Map(SHELL_EXITS.map((exit, index) => [CIRCUIT.exitSlotIndices[index], exit]));

export function shellExitCenterFeet(exit = SHELL_EXITS[0]) {
  const center = roomCenterFeet(exit.slot);
  center[worldAxis(exit.axis)] = exit.sign * SHELL_INTERIOR_FEET / 2;
  return center;
}

function buildCycle() {
  const totalSlots = BRIDGE_SLOTS.length;
  const emptyState = slot => BRIDGE_SLOTS.map((_, index) => (index === slot ? BRIDGE_ROOM : null));
  const slotSequence = [0];

  for (let leg = 0; leg < SHELL_EXITS.length; leg++) {
    const startSlot = CIRCUIT.exitSlotIndices[leg];
    const steps = CIRCUIT.legSteps[leg];
    const dwell = EXIT_INTERVAL_SHIFTS - steps;
    for (let d = 0; d < dwell; d++) slotSequence.push(startSlot);
    for (let s = 1; s <= steps; s++) slotSequence.push((startSlot + s) % totalSlots);
  }

  const states = [{ slot: slotSequence[0], occupancy: Object.freeze(emptyState(slotSequence[0])), vacancy: (slotSequence[0] + totalSlots - 1) % totalSlots }];
  for (let shift = 1; shift <= CYCLE_SHIFTS; shift++) {
    const from = slotSequence[shift - 1];
    const to = slotSequence[shift];
    const move = from === to ? null : Object.freeze({ room: BRIDGE_ROOM, from, to });
    states.push(Object.freeze({
      slot: to,
      occupancy: Object.freeze(emptyState(to)),
      vacancy: (to + totalSlots - 1) % totalSlots,
      move
    }));
  }
  return Object.freeze(states);
}

export const BRIDGE_CYCLE = buildCycle();

export function getActiveShellExits(mode = getExitMode()) {
  return mode === 'canon' ? [SHELL_EXITS[0]] : SHELL_EXITS;
}

export function dockedExitAtShift(shift, mode = getExitMode()) {
  const exit = EXIT_BY_SLOT.get(BRIDGE_CYCLE[shift]?.slot) ?? null;
  if (!exit) return null;
  if (mode === 'canon' && exit.id !== '+Y') return null;
  return exit;
}
