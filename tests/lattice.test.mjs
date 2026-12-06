import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAPACITY, FILM_ROOM, INTERIOR_SIZE_FEET, LATTICE_SIZE_FEET, ROOM_SIZE_FEET, SIDE, TRAP_TYPES,
  decodeRoomPath, factorizeCode, findSafePath, formatFactorization, neighbor, roomCenterFeet,
  roomCodes, roomHazard, roomSurvey, sampleRoom, visibleRooms, wireframePositions, worldAxis
} from '../src/lattice.mjs';

test('each cut keeps the expected number of unique in-bounds positions', () => {
  for (let axis = 0; axis < 3; axis++) {
    for (const depth of [1, 16, SIDE]) {
      const rooms = [...visibleRooms(axis, depth)];
      assert.equal(rooms.length, SIDE ** 2 * depth);
      assert.equal(new Set(rooms.map(room => room.join(','))).size, rooms.length);
      for (const room of rooms) {
        assert.ok(room.every((value, index) => value >= 1 && value <= (index === axis ? depth : SIDE)));
      }
    }
  }
  assert.equal(CAPACITY, 17_576);
});

test('each hatch crosses one grid edge, stops at a boundary, and is reversible', () => {
  for (const room of visibleRooms(2, SIDE)) {
    for (let hatch = 0; hatch < 6; hatch++) {
      const axis = Math.floor(hatch / 2);
      const delta = hatch % 2 ? 1 : -1;
      const expected = room[axis] + delta;
      const result = neighbor(room, hatch);
      if (expected < 1 || expected > SIDE) {
        assert.equal(result, null);
      } else {
        assert.deepEqual(result, room.map((value, index) => index === axis ? value + delta : value));
        assert.deepEqual(neighbor(result, hatch ^ 1), room);
      }
    }
  }
});

test('every code decodes to its original coordinate and preserves the design reference example', () => {
  assert.deepEqual(roomCodes(FILM_ROOM), ['517', '478', '565']);
  for (const room of visibleRooms(2, SIDE)) {
    const codes = roomCodes(room);
    for (const code of codes) assert.match(code, /^[0-9]{3}$/);
    const decoded = codes.map(code => [...code].reduce((sum, digit) => sum + Number(digit), 0));
    assert.deepEqual(decoded, room);
  }
});

test('the room center spacing and the full lattice match the design scale', () => {
  assert.equal(INTERIOR_SIZE_FEET, 14);
  assert.equal(ROOM_SIZE_FEET, 15.5);
  assert.equal(ROOM_SIZE_FEET - INTERIOR_SIZE_FEET, 1.5);
  assert.equal(LATTICE_SIZE_FEET, 403);
  const first = roomCenterFeet([1, 1, 1]);
  const last = roomCenterFeet([SIDE, SIDE, SIDE]);
  assert.deepEqual(first, [-193.75, -193.75, -193.75]);
  assert.deepEqual(last, [193.75, 193.75, 193.75]);
  assert.deepEqual(roomCenterFeet([2, 2, 2]), [-178.25, -178.25, -178.25]);
  assert.ok(last.every((coordinate, axis) => coordinate - first[axis] + ROOM_SIZE_FEET === LATTICE_SIZE_FEET));
  assert.deepEqual([0, 1, 2].map(worldAxis), [2, 0, 1]);
  assert.deepEqual(roomCenterFeet([14, 15, 16]), [23.25, 38.75, 7.75]);
});


test('the wireframe follows each cut and keeps lattice spacing', () => {
  for (let axis = 0; axis < 3; axis++) {
    const depth = 3;
    const min = -LATTICE_SIZE_FEET / 2;
    const limits = [SIDE, SIDE, SIDE];
    limits[worldAxis(axis)] = depth;
    const lines = wireframePositions(axis, depth);
    assert.equal(lines.length / 6, (SIDE + 1) ** 2 + 2 * (SIDE + 1) * (depth + 1));
    for (let offset = 0; offset < lines.length; offset += 6) {
      let changedCoordinates = 0;
      for (let coordinate = 0; coordinate < 3; coordinate++) {
        const start = lines[offset + coordinate];
        const end = lines[offset + 3 + coordinate];
        assert.equal((start - min) % ROOM_SIZE_FEET, 0);
        assert.equal((end - min) % ROOM_SIZE_FEET, 0);
        assert.ok(start >= min && end <= min + limits[coordinate] * ROOM_SIZE_FEET);
        if (start !== end) changedCoordinates++;
      }
      assert.equal(changedCoordinates, 1);
    }
  }
});

test('sampling spans the lattice and excludes the previous room', () => {
  assert.deepEqual(sampleRoom([1, 1, 1], () => 0), [1, 1, 2]);
  assert.deepEqual(sampleRoom([1, 1, 2], () => 0), [1, 1, 1]);
  assert.deepEqual(sampleRoom([1, 1, 1], () => .9999999), [26, 26, 26]);
  assert.deepEqual(sampleRoom([26, 26, 26], () => .9999999), [26, 26, 25]);
});

test('survey statistics reflect corners, edges, faces and interior rooms', () => {
  assert.deepEqual(roomSurvey([1, 1, 1]), {
    boundaryDepth: 0, openHatches: 3, centerOffsetFeet: Math.hypot(193.75, 193.75, 193.75)
  });
  assert.equal(roomSurvey([1, 1, 13]).openHatches, 4);
  assert.equal(roomSurvey([1, 13, 13]).openHatches, 5);
  assert.deepEqual(roomSurvey([13, 13, 13]), {
    boundaryDepth: 12, openHatches: 6, centerOffsetFeet: Math.hypot(7.75, 7.75, 7.75)
  });
});


test('cyclic digit differences trace the reference room back to its origin', () => {
  assert.deepEqual(decodeRoomPath(roomCodes(FILM_ROOM)), [
    [13, 19, 16],
    [17, 16, 15],
    [11, 15, 16],
    [13, 19, 16]
  ]);
  assert.deepEqual(decodeRoomPath(['666', '100', '099']).at(-1), [18, 1, 18]);
});

test('prime-power trap detection keeps the film room safe and distributes all trap types organically', () => {
  assert.equal(roomHazard(FILM_ROOM).trapped, false);
  assert.equal(formatFactorization(factorizeCode('517')), '11 × 47');
  assert.equal(formatFactorization(factorizeCode('478')), '2 × 239');
  assert.equal(formatFactorization(factorizeCode('565')), '5 × 113');

  assert.equal(factorizeCode('001').primePower, false);
  assert.equal(factorizeCode('006').primePower, false);
  assert.equal(factorizeCode('002').primePower, true);
  assert.equal(factorizeCode('443').primePower, true);
  assert.equal(factorizeCode('125').primePower, true);
  assert.equal(factorizeCode('343').primePower, true);
  assert.equal(factorizeCode('729').primePower, true);

  let trappedCount = 0;
  const seenTypes = new Set();
  for (const room of visibleRooms(2, SIDE)) {
    const hazard = roomHazard(room);
    if (hazard.trapped) {
      trappedCount++;
      seenTypes.add(hazard.trapType);
    } else {
      assert.equal(hazard.trapType, null);
    }
  }
  assert.ok(trappedCount > 1000 && trappedCount < CAPACITY - 1000);
  assert.deepEqual([...seenTypes].sort(), [...TRAP_TYPES].sort());
});

test('findSafePath traces a shortest trap-free 6-connected route from FILM_ROOM to the inner dock', () => {
  const path = findSafePath(FILM_ROOM, [14, 26, 14]);
  assert.ok(Array.isArray(path) && path.length >= 2);
  assert.deepEqual(path[0], FILM_ROOM);
  assert.deepEqual(path.at(-1), [14, 26, 14]);
  for (let i = 0; i < path.length; i++) {
    const step = path[i];
    assert.ok(step.every(v => v >= 1 && v <= SIDE));
    assert.equal(roomHazard(step).trapped, false);
    if (i > 0) {
      const dist = step.reduce((sum, v, axis) => sum + Math.abs(v - path[i - 1][axis]), 0);
      assert.equal(dist, 1);
    }
  }
});
