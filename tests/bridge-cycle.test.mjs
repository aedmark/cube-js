import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BRIDGE_CYCLE, BRIDGE_DOCK_SHIFT, BRIDGE_INNER_DOCK, BRIDGE_ROOM, BRIDGE_SLOTS,
  CYCLE_SHIFTS, EXIT_INTERVAL_SHIFTS, MINUTES_PER_SHIFT, SHELL_EXITS,
  dockedExitAtShift, getActiveShellExits, shellExitCenterFeet
} from '../src/bridge-cycle.mjs';
import { ROOM_SIZE_FEET, SHELL_INTERIOR_FEET, SIDE, roomCenterFeet, worldAxis } from '../src/lattice.mjs';

test('bridge slots form a 162-slot 6-face Hamiltonian circuit strictly inside the 15.5 ft shell gap', () => {
  assert.equal(CYCLE_SHIFTS, 180);
  assert.equal(MINUTES_PER_SHIFT, 8);
  assert.equal(EXIT_INTERVAL_SHIFTS, 30);
  assert.equal(CYCLE_SHIFTS * MINUTES_PER_SHIFT, 24 * 60);
  assert.equal(SHELL_EXITS.length, 6);
  assert.equal(BRIDGE_SLOTS.length, 162);
  assert.deepEqual(BRIDGE_SLOTS[0], [14, 27, 14]);
  const seen = new Set();
  for (const [index, slot] of BRIDGE_SLOTS.entries()) {
    assert.ok(slot.every(v => v >= 0 && v <= SIDE + 1));
    assert.ok(!slot.every(v => v >= 1 && v <= SIDE), 'bridge slot must stay outside [1..26]^3');
    seen.add(slot.join(','));
    const next = BRIDGE_SLOTS[(index + 1) % BRIDGE_SLOTS.length];
    const distance = slot.reduce((sum, v, axis) => sum + Math.abs(v - next[axis]), 0);
    assert.equal(distance, 1);
  }
  assert.equal(seen.size, BRIDGE_SLOTS.length);
  for (let shift = 1; shift <= CYCLE_SHIFTS; shift++) {
    const before = BRIDGE_CYCLE[shift - 1];
    const after = BRIDGE_CYCLE[shift];
    if (after.move) {
      const {room, from, to} = after.move;
      assert.equal(room, BRIDGE_ROOM);
      assert.equal(before.slot, from);
      assert.equal(after.slot, to);
      const distance = BRIDGE_SLOTS[from].reduce((len, v, axis) => len + Math.abs(v - BRIDGE_SLOTS[to][axis]), 0);
      assert.equal(distance, 1);
    } else {
      assert.equal(after.slot, before.slot);
    }
    assert.equal(after.occupancy.filter(value => value !== null).length, 1);
  }
  assert.deepEqual(BRIDGE_CYCLE[CYCLE_SHIFTS].occupancy, BRIDGE_CYCLE[0].occupancy);
});

test('bridge docks at each of the 6 face exits every 4 hours and rises from below on shift 180', () => {
  assert.equal(BRIDGE_DOCK_SHIFT, CYCLE_SHIFTS);
  assert.deepEqual(BRIDGE_INNER_DOCK, [14, 26, 14]);
  for (const exit of SHELL_EXITS) {
    assert.equal(dockedExitAtShift(exit.shift)?.id, exit.id);
    assert.deepEqual(BRIDGE_SLOTS[BRIDGE_CYCLE[exit.shift].slot], exit.slot);
  }
  assert.equal(dockedExitAtShift(CYCLE_SHIFTS)?.id, '+Y');
  const finalDock = BRIDGE_CYCLE[CYCLE_SHIFTS];
  assert.equal(finalDock.slot, 0);
  assert.deepEqual(BRIDGE_SLOTS[finalDock.move.from], [14, 27, 13]);
  assert.deepEqual(BRIDGE_SLOTS[finalDock.move.to], [14, 27, 14]);
});

test('each of the 6 shell exits lies one half room outward from its docked bridge slot', () => {
  for (const exit of SHELL_EXITS) {
    const center = roomCenterFeet(exit.slot);
    const portal = shellExitCenterFeet(exit);
    const normal = worldAxis(exit.axis);
    assert.equal(portal[normal], exit.sign * SHELL_INTERIOR_FEET / 2);
    const expectedOffset = [0, 0, 0];
    expectedOffset[normal] = exit.sign * ROOM_SIZE_FEET / 2;
    assert.deepEqual(portal.map((value, axis) => value - center[axis]), expectedOffset);
  }
});

test('P19-02 canon exit mode limits docking to +Y face only', () => {
  assert.equal(getActiveShellExits('patrol').length, 6);
  assert.equal(getActiveShellExits('canon').length, 1);
  assert.equal(getActiveShellExits('canon')[0].id, '+Y');
  assert.equal(dockedExitAtShift(0, 'canon')?.id, '+Y');
  assert.equal(dockedExitAtShift(CYCLE_SHIFTS, 'canon')?.id, '+Y');
  for (const shift of [30, 60, 90, 120, 150]) {
    assert.equal(dockedExitAtShift(shift, 'canon'), null);
    assert.ok(dockedExitAtShift(shift, 'patrol'));
  }
});
