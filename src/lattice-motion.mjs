import { BRIDGE_CYCLE, BRIDGE_SLOTS, CYCLE_SHIFTS, SHELL_EXITS } from './bridge-cycle.mjs';
import { ROOM_SIZE_FEET, SHELL_INTERIOR_FEET, SIDE } from './lattice.mjs';

const AXIS_LENGTH = SHELL_INTERIOR_FEET / ROOM_SIZE_FEET;
const EMPTY = -1;

export function slotIndex([x, y, z]) {
  return (x * AXIS_LENGTH + y) * AXIS_LENGTH + z;
}

export function slotCoordinates(index) {
  return [
    Math.floor(index / AXIS_LENGTH ** 2),
    Math.floor(index / AXIS_LENGTH) % AXIS_LENGTH,
    index % AXIS_LENGTH
  ];
}

export function createLatticeMotion() {
  const schedule = Array.from({length:CYCLE_SHIFTS + 1}, () => []);
  const add = (shift, from, to) => schedule[shift].push({from:slotIndex(from), to:slotIndex(to)});
  const occupancy = new Int32Array(AXIS_LENGTH ** 3).fill(EMPTY);
  const slotToVein = new Int16Array(AXIS_LENGTH ** 3).fill(EMPTY);
  const veins = [];
  const initial = [];
  const exitVeinRoomIds = [];

  function addLoop(loop, phase, offsetSteps = 0, recordVein = false) {
    const len = loop.length;
    const veinId = veins.length;
    veins.push({ id: veinId, kind: recordVein ? 'exit' : 'interior', phase, length: len });
    const total = len * (len - 1);
    const preSteps = (total - (offsetSteps % total)) % total;
    const local = Array.from({length: len}, (_, i) => (i < len - 1 ? i : EMPTY));
    let vacancy = len - 1;
    for (let s = 0; s < preSteps; s++) {
      const from = (vacancy + 1) % len;
      local[vacancy] = local[from];
      local[from] = EMPTY;
      vacancy = from;
    }

    let designatedRoomId;
    for (let i = 0; i < len; i++) {
      const slot = slotIndex(loop[i]);
      if (occupancy[slot] !== EMPTY) {
        throw new Error('Overlapping loop slot at ' + loop[i].join(','));
      }
      slotToVein[slot] = veinId;
      if (local[i] === EMPTY) {
        // Reserve the internal vacancy so stationary pass stays clear of it.
        occupancy[slot] = -2;
      } else {
        const roomId = initial.length;
        occupancy[slot] = roomId;
        initial.push(slot);
        if (recordVein) exitVeinRoomIds.push(roomId);
        if (local[i] === 0) designatedRoomId = roomId;
      }
    }

    for (let step = 1; step <= total; step++) {
      const from = (vacancy + 1) % len;
      add(step * 2 - phase, loop[from], loop[vacancy]);
      vacancy = from;
    }
    return designatedRoomId;
  }

  const xyLoop = (x0, y0, z) => {
    const coords = [];
    for (let y = y0 + 4; y >= y0; y--) coords.push([x0 + 1, y, z]);
    for (let y = y0; y <= y0 + 4; y++) coords.push([x0, y, z]);
    return coords;
  };
  const xyWideLoop = (x0, y0, z) => {
    const coords = [];
    for (let x = x0; x < x0 + 5; x++) coords.push([x, y0, z]);
    for (let x = x0 + 4; x >= x0; x--) coords.push([x, y0 + 1, z]);
    return coords;
  };
  const yzLoop = (x, y0, z0) => {
    const coords = [];
    for (let z = z0; z < z0 + 5; z++) coords.push([x, y0, z]);
    for (let z = z0 + 4; z >= z0; z--) coords.push([x, y0 + 1, z]);
    return coords;
  };
  const xzLoop = (x0, y, z0) => {
    const coords = [];
    for (let z = z0; z < z0 + 5; z++) coords.push([x0, y, z]);
    for (let z = z0 + 4; z >= z0; z--) coords.push([x0 + 1, y, z]);
    return coords;
  };

  // 6 phase-aligned face-center exit veins (each docking at loop[0] = SHELL_EXITS[k].inner on SHELL_EXITS[k].shift)
  const exitLoops = [
    xyLoop(13, 22, 14), // +Y (14, 26, 14) -> shift 0 / 180
    [
      [26, 14, 14], [25, 14, 14], [24, 14, 14], [23, 14, 14], [22, 14, 14],
      [22, 13, 14], [23, 13, 14], [24, 13, 14], [25, 13, 14], [26, 13, 14]
    ], // +X (26, 14, 14) -> shift 30
    [
      [14, 14, 26], [14, 14, 25], [14, 14, 24], [14, 14, 23], [14, 14, 22],
      [13, 14, 22], [13, 14, 23], [13, 14, 24], [13, 14, 25], [13, 14, 26]
    ], // +Z (14, 14, 26) -> shift 60
    [
      [14, 1, 14], [14, 2, 14], [14, 3, 14], [14, 4, 14], [14, 5, 14],
      [13, 5, 14], [13, 4, 14], [13, 3, 14], [13, 2, 14], [13, 1, 14]
    ], // -Y (14, 1, 14) -> shift 90
    [
      [1, 14, 14], [2, 14, 14], [3, 14, 14], [4, 14, 14], [5, 14, 14],
      [5, 13, 14], [4, 13, 14], [3, 13, 14], [2, 13, 14], [1, 13, 14]
    ], // -X (1, 14, 14) -> shift 120
    [
      [14, 14, 1], [14, 14, 2], [14, 14, 3], [14, 14, 4], [14, 14, 5],
      [13, 14, 5], [13, 14, 4], [13, 14, 3], [13, 14, 2], [13, 14, 1]
    ]  // -Z (14, 14, 1) -> shift 150
  ];
  const exitRoomIds = exitLoops.map((loop, index) => addLoop(loop, 0, SHELL_EXITS[index].shift / 2, true));

  // 14 disjoint interior 2x5 veins across [1..26]^3 (10 at phase 1, 4 at phase 0 = 20 veins total)
  const interiorLoops = [
    xyLoop(4, 6, 14),
    xyLoop(19, 6, 14),
    xyLoop(9, 17, 14),
    xyWideLoop(7, 15, 12),
    xyWideLoop(14, 11, 16),
    xyWideLoop(5, 20, 18),
    xyWideLoop(18, 17, 20),
    yzLoop(2, 4, 2),
    yzLoop(6, 18, 2),
    yzLoop(11, 8, 2),
    yzLoop(16, 21, 2),
    yzLoop(21, 12, 2),
    xzLoop(3, 3, 21),
    xzLoop(19, 22, 21)
  ];
  for (const [index, loop] of interiorLoops.entries()) {
    addLoop(loop, index < 10 ? 1 : 0);
  }

  // Fill remaining stationary slots inside [1..26]^3 (leaving internal loop vacancies EMPTY)
  for (let x = 1; x <= SIDE; x++) {
    for (let y = 1; y <= SIDE; y++) {
      for (let z = 1; z <= SIDE; z++) {
        const slot = slotIndex([x, y, z]);
        if (occupancy[slot] === -2) {
          occupancy[slot] = EMPTY;
        } else if (occupancy[slot] === EMPTY) {
          occupancy[slot] = initial.length;
          initial.push(slot);
        }
      }
    }
  }

  // Lone exterior Bridge orbiting the 162-slot shell clearance circuit
  const bridgeId = initial.length;
  const dock = slotIndex(BRIDGE_SLOTS[0]);
  occupancy[dock] = bridgeId;
  initial.push(dock);
  for (let shift = 1; shift <= CYCLE_SHIFTS; shift++) {
    const move = BRIDGE_CYCLE[shift].move;
    if (move) add(shift, BRIDGE_SLOTS[move.from], BRIDGE_SLOTS[move.to]);
  }

  const initialArray = Uint16Array.from(initial);
  const states = [initialArray];
  const movedSet = new Set();
  for (const [shift, slides] of schedule.entries()) {
    if (shift === 0) continue;
    const next = states[shift - 1].slice();
    for (const slide of slides) {
      const {from, to} = slide;
      if (occupancy[from] === EMPTY || occupancy[to] !== EMPTY) {
        throw new Error('Invalid lattice move at shift ' + shift);
      }
      slide.room = occupancy[from];
      movedSet.add(slide.room);
      occupancy[to] = slide.room;
      occupancy[from] = EMPTY;
      next[slide.room] = to;
    }
    states.push(next);
  }
  return {states, schedule, bridgeId, exitRoomIds, exitVeinRoomIds, veins, slotToVein, roomCount:initialArray.length, movingCount:movedSet.size};
}

let sharedMotion = null;

export function getSharedLatticeMotion() {
  if (!sharedMotion) sharedMotion = createLatticeMotion();
  return sharedMotion;
}

export function queryChamberVeinState(motion, coord, shiftIndex = 0, out = null) {
  const state = out ?? { nextCoord: [0, 0, 0], shiftDelta: [0, 0, 0] };
  if (!state.nextCoord) state.nextCoord = [0, 0, 0];
  if (!state.shiftDelta) state.shiftDelta = [0, 0, 0];

  const valid = Array.isArray(coord)
    && coord.length === 3
    && coord.every(v => Number.isInteger(v) && v >= 1 && v <= SIDE);
  const clampedShift = ((Math.floor(Number.isFinite(shiftIndex) ? shiftIndex : 0) % CYCLE_SHIFTS) + CYCLE_SHIFTS) % CYCLE_SHIFTS;
  const nextShift = clampedShift + 1;

  if (!valid || !motion?.slotToVein || !motion?.schedule) {
    state.inVein = false;
    state.veinId = -1;
    state.veinKind = 'stationary';
    state.willShiftNext = false;
    state.nextShift = nextShift;
    state.nextCoord[0] = 13;
    state.nextCoord[1] = 19;
    state.nextCoord[2] = 16;
    state.shiftDelta[0] = 0;
    state.shiftDelta[1] = 0;
    state.shiftDelta[2] = 0;
    return state;
  }

  const slot = slotIndex(coord);
  const veinId = motion.slotToVein[slot];
  const inVein = veinId >= 0;
  state.inVein = inVein;
  state.veinId = veinId;
  state.veinKind = inVein && motion.veins?.[veinId] ? motion.veins[veinId].kind : 'stationary';
  state.nextShift = nextShift;

  const slides = motion.schedule[nextShift] ?? [];
  let matchedTo = -1;
  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    if (slide.from === slot && slide.room !== motion.bridgeId) {
      matchedTo = slide.to;
      break;
    }
  }

  if (matchedTo >= 0) {
    const nx = Math.floor(matchedTo / (AXIS_LENGTH * AXIS_LENGTH));
    const ny = Math.floor(matchedTo / AXIS_LENGTH) % AXIS_LENGTH;
    const nz = matchedTo % AXIS_LENGTH;
    state.willShiftNext = true;
    state.nextCoord[0] = nx;
    state.nextCoord[1] = ny;
    state.nextCoord[2] = nz;
    state.shiftDelta[0] = nx - coord[0];
    state.shiftDelta[1] = ny - coord[1];
    state.shiftDelta[2] = nz - coord[2];
  } else {
    state.willShiftNext = false;
    state.nextCoord[0] = coord[0];
    state.nextCoord[1] = coord[1];
    state.nextCoord[2] = coord[2];
    state.shiftDelta[0] = 0;
    state.shiftDelta[1] = 0;
    state.shiftDelta[2] = 0;
  }
  return state;
}
