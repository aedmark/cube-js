import assert from 'node:assert/strict';
import test from 'node:test';
import { BRIDGE_DOCK_SHIFT, BRIDGE_SLOTS, CYCLE_SHIFTS, SHELL_EXITS } from '../src/bridge-cycle.mjs';
import {
  CAPACITY, LATTICE_SIZE_FEET, ROOM_SIZE_FEET, SHELL_CLEARANCE_FEET, SHELL_INTERIOR_FEET, SIDE, roomCenterFeet
} from '../src/lattice.mjs';
import { createLatticeMotion, getSharedLatticeMotion, queryChamberVeinState, slotCoordinates, slotIndex } from '../src/lattice-motion.mjs';

test('sparse internal veins move 181 active chambers and restore the cube in 24 hours', () => {
  const {states, schedule, bridgeId, roomCount, movingCount} = createLatticeMotion();
  const initial = states[0];
  const moved = new Set();
  assert.equal(CYCLE_SHIFTS, 180);
  assert.equal(roomCount, CAPACITY - 20 + 1);
  assert.equal(movingCount, 181);
  assert.equal(initial.length, roomCount);
  assert.deepEqual(states[CYCLE_SHIFTS], initial);
  for (let shift = 1; shift <= CYCLE_SHIFTS; shift++) {
    const occupiedBefore = new Set(states[shift - 1]);
    const touched = new Set();
    const updates = new Map();
    for (const {room, from, to} of schedule[shift]) {
      assert.ok(!touched.has(from) && !touched.has(to));
      assert.equal(states[shift - 1][room], from);
      assert.ok(!occupiedBefore.has(to));
      const start = slotCoordinates(from);
      const end = slotCoordinates(to);
      assert.equal(start.reduce((distance, axis, index) => distance + Math.abs(axis - end[index]), 0), 1);
      if (room !== bridgeId) {
        assert.ok(end.every(v => v >= 1 && v <= SIDE));
      }
      touched.add(from);
      touched.add(to);
      moved.add(room);
      updates.set(room, to);
    }
    assert.ok(states[shift].every((slot, room) => slot === (updates.get(room) ?? states[shift - 1][room])));
    if (shift < CYCLE_SHIFTS) assert.notDeepEqual(states[shift], initial);
  }
  assert.equal(moved.size, movingCount);
});

test('the bridge rises from below in the shell gap while the inner cube stays inside [1..26]^3', () => {
  const {states, bridgeId} = createLatticeMotion();
  assert.deepEqual(slotCoordinates(states[90][bridgeId]), [14, 0, 14]);
  assert.notDeepEqual(states[90], states[0]);
  assert.deepEqual(slotCoordinates(states[BRIDGE_DOCK_SHIFT - 1][bridgeId]), [14, 27, 13]);
  assert.deepEqual(slotCoordinates(states[BRIDGE_DOCK_SHIFT][bridgeId]), BRIDGE_SLOTS[0]);
  assert.deepEqual(states[CYCLE_SHIFTS], states[0]);
});

test('all 6 face-center exit rooms align at their inner dock every 4 hours', () => {
  const {states, exitRoomIds} = createLatticeMotion();
  assert.equal(exitRoomIds.length, SHELL_EXITS.length);
  for (const [index, exit] of SHELL_EXITS.entries()) {
    const roomId = exitRoomIds[index];
    assert.deepEqual(slotCoordinates(states[exit.shift][roomId]), exit.inner);
  }
  assert.deepEqual(slotCoordinates(states[CYCLE_SHIFTS][exitRoomIds[0]]), SHELL_EXITS[0].inner);
});

test('inner chambers remain strictly inside the 403 ft cube and the bridge inside the 434 ft shell', () => {
  const {schedule, bridgeId} = createLatticeMotion();
  assert.equal(SHELL_CLEARANCE_FEET, ROOM_SIZE_FEET);
  assert.equal(SHELL_INTERIOR_FEET, 434);
  assert.equal((SHELL_INTERIOR_FEET - LATTICE_SIZE_FEET) / 2, 15.5);
  for (const slides of schedule) {
    for (const {room, from, to} of slides) {
      for (const slot of [from, to]) {
        const coord = slotCoordinates(slot);
        if (room !== bridgeId) {
          assert.ok(coord.every(v => v >= 1 && v <= SIDE));
          assert.ok(roomCenterFeet(coord).every(axis =>
            Math.abs(axis) + ROOM_SIZE_FEET / 2 <= LATTICE_SIZE_FEET / 2
          ));
        } else {
          assert.ok(roomCenterFeet(coord).every(axis =>
            Math.abs(axis) + ROOM_SIZE_FEET / 2 <= SHELL_INTERIOR_FEET / 2
          ));
        }
      }
    }
  }
});

test('P12-01 queryChamberVeinState reports vein membership and upcoming slide coordinates', () => {
  const motion = getSharedLatticeMotion();
  assert.equal(motion, getSharedLatticeMotion());
  assert.equal(motion.veins.length, 20);
  assert.equal(motion.veins.filter(v => v.kind === 'exit').length, 6);
  assert.equal(motion.veins.filter(v => v.kind === 'interior').length, 14);

  let stationaryCoord = null;
  for (let x = 1; x <= SIDE && !stationaryCoord; x++) {
    if (motion.slotToVein[slotIndex([x, 19, 16])] === -1) stationaryCoord = [x, 19, 16];
  }
  assert.ok(stationaryCoord);
  const stationary = queryChamberVeinState(motion, stationaryCoord, 0);
  assert.equal(stationary.inVein, false);
  assert.equal(stationary.veinKind, 'stationary');
  assert.equal(stationary.willShiftNext, false);
  assert.deepEqual(stationary.shiftDelta, [0, 0, 0]);

  const slide = motion.schedule[1].find(s => s.room !== motion.bridgeId);
  assert.ok(slide);
  const fromCoord = slotCoordinates(slide.from);
  const toCoord = slotCoordinates(slide.to);
  const shifting = queryChamberVeinState(motion, fromCoord, 0);
  assert.equal(shifting.inVein, true);
  assert.equal(shifting.willShiftNext, true);
  assert.equal(shifting.nextShift, 1);
  assert.deepEqual(shifting.nextCoord, toCoord);
  assert.equal(shifting.shiftDelta.reduce((sum, d) => sum + Math.abs(d), 0), 1);
});
