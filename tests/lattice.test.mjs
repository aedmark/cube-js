import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAPACITY, FILM_ROOM, INTERIOR_SIZE_FEET, LATTICE_SIZE_FEET, ROOM_SIZE_FEET, SIDE, TRAP_SENSORS, TRAP_TYPES,
  dailyCubeSeed, decodeRoomPath, exitBridgeCoordinate, factorizeCode, findSafePath, findTrapRoom, formatFactorization,
  getCubeSeed, getExitMode, neighbor, normalizeCubeSeed, roomCenterFeet, roomCodes, roomHazard, roomSurvey, sampleRoom,
  seededSpawnRoom, setCubeSeed, setExitMode, visibleRooms, wireframePositions, worldAxis
} from '../src/lattice.mjs';
import { SHELL_EXITS } from '../src/bridge-cycle.mjs';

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
  for (const type of TRAP_TYPES) {
    assert.ok(['motion', 'sound', 'thermal'].includes(TRAP_SENSORS[type]), `expected valid sensor for ${type}`);
  }
  for (const room of visibleRooms(2, SIDE)) {
    const hazard = roomHazard(room);
    if (hazard.trapped) {
      trappedCount++;
      seenTypes.add(hazard.trapType);
      assert.equal(hazard.sensorType, TRAP_SENSORS[hazard.trapType]);
    } else {
      assert.equal(hazard.trapType, null);
      assert.equal(hazard.sensorType, null);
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

test('all 6 inner exit docks are composite, reachable, and decode directly into the shell gap', () => {
  for (const exit of SHELL_EXITS) {
    assert.equal(roomHazard(exit.inner).trapped, false);
    assert.deepEqual(exitBridgeCoordinate(exit.inner), exit.slot);
    const decoded = decodeRoomPath(roomCodes(exit.inner));
    assert.deepEqual(decoded[0], exit.inner);
    assert.deepEqual(decoded[1], exit.slot);
    const path = findSafePath(FILM_ROOM, exit.inner);
    assert.ok(Array.isArray(path) && path.length >= 2);
  }
});

test('P17-02 findTrapRoom locates the nearest interior chamber for each trap type', () => {
  assert.equal(findTrapRoom('not-a-trap'), null);
  for (const type of TRAP_TYPES) {
    const found = findTrapRoom(type, FILM_ROOM);
    assert.ok(Array.isArray(found) && found.length === 3, `expected room for ${type}`);
    assert.ok(found.every(v => v > 1 && v < SIDE), `expected interior room for ${type}, got ${found}`);
    const hazard = roomHazard(found);
    assert.equal(hazard.trapped, true);
    assert.equal(hazard.trapType, type);
  }
  const nearCorner = findTrapRoom('chain-hooks', [2, 2, 2]);
  const nearCenter = findTrapRoom('chain-hooks', FILM_ROOM);
  assert.ok(nearCorner && nearCenter);
  const distCorner = Math.abs(nearCorner[0] - 2) + Math.abs(nearCorner[1] - 2) + Math.abs(nearCorner[2] - 2);
  const distOther = Math.abs(nearCenter[0] - 2) + Math.abs(nearCenter[1] - 2) + Math.abs(nearCenter[2] - 2);
  assert.ok(distCorner <= distOther, `expected findTrapRoom to prefer closer match (${distCorner} <= ${distOther})`);
});

test('3D blue-noise trap layout avoids clustering, isolates adjacent traps, and limits local repetition', () => {
  let trappedCount = 0;
  let adjFace = 0;
  let adjEdge = 0;
  let maxAdj = 0;
  let sameDist2 = 0;
  let totDist2 = 0;
  let sameDist3 = 0;
  let totDist3 = 0;
  const counts = Object.fromEntries(TRAP_TYPES.map(t => [t, 0]));
  const hazards = new Map();

  for (const room of visibleRooms(2, SIDE)) {
    const h = roomHazard(room);
    hazards.set(room.join(','), h);
    if (h.trapped) {
      trappedCount++;
      counts[h.trapType]++;
    }
  }

  assert.ok(trappedCount >= 3200 && trappedCount <= 4800, `expected balanced trap count in [3200..4800], got ${trappedCount}`);
  const expectedShare = 1 / TRAP_TYPES.length;
  for (const type of TRAP_TYPES) {
    const ratio = counts[type] / trappedCount;
    assert.ok(Math.abs(ratio - expectedShare) <= 0.05, `expected ${type} share near ${(expectedShare * 100).toFixed(1)}%, got ${(ratio * 100).toFixed(1)}%`);
  }

  for (const [x, y, z] of visibleRooms(2, SIDE)) {
    const h = hazards.get(`${x},${y},${z}`);
    let adj = 0;
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const nh = hazards.get(`${x + dx},${y + dy},${z + dz}`);
      if (nh?.trapped) adj++;
    }
    if (adj > maxAdj) maxAdj = adj;
    if (!h.trapped) continue;

    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dz = -2; dz <= 2; dz++) {
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 === 0) continue;
          const nh = hazards.get(`${x + dx},${y + dy},${z + dz}`);
          if (!nh?.trapped) continue;
          if (d2 === 1) adjFace++;
          if (d2 === 2) adjEdge++;
          const md = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
          if (md === 2) {
            totDist2++;
            if (nh.trapType === h.trapType) sameDist2++;
          } else if (md === 3) {
            totDist3++;
            if (nh.trapType === h.trapType) sameDist3++;
          }
        }
      }
    }
  }

  assert.equal(adjFace, 0, `expected 0 face-adjacent trapped room pairs, got ${adjFace}`);
  assert.ok(maxAdj <= 3, `expected at most 3 trapped face neighbors per room, got ${maxAdj}`);
  assert.equal(sameDist2, 0, `expected 0 same-type traps at Manhattan distance 2, got ${sameDist2}`);
  assert.ok(totDist3 > 0 && sameDist3 / totDist3 < 0.15, `expected < 15% same-type traps at distance 3, got ${sameDist3}/${totDist3}`);
});

test('P19-01 seeded lattice permutes non-reference rooms while keeping FILM_ROOM and EXIT_DOCK_CODES intact', () => {
  assert.equal(normalizeCubeSeed('cube42'), 'CUBE42');
  assert.equal(normalizeCubeSeed('canon'), null);
  assert.equal(normalizeCubeSeed('default'), null);
  assert.equal(normalizeCubeSeed('   '), null);
  assert.equal(dailyCubeSeed(new Date('2026-12-12T23:59:59Z')), '2026-12-12');

  const canonSampleCodes = roomCodes([10, 12, 14]);
  try {
    assert.equal(getCubeSeed(), null);
    assert.equal(setCubeSeed('2026-12-12'), '2026-12-12');
    assert.equal(getCubeSeed(), '2026-12-12');

    // Reference room & exit docks stay invariant across seeds
    assert.deepEqual(roomCodes(FILM_ROOM), ['517', '478', '565']);
    assert.equal(roomHazard(FILM_ROOM).trapped, false);
    for (const exit of SHELL_EXITS) {
      assert.equal(roomHazard(exit.inner).trapped, false);
      assert.deepEqual(exitBridgeCoordinate(exit.inner), exit.slot);
    }

    // Seeded spawn is deterministic, interior, safe, and distinct from FILM_ROOM
    const spawn = seededSpawnRoom();
    assert.deepEqual(spawn, seededSpawnRoom('2026-12-12'));
    assert.notDeepEqual(spawn, FILM_ROOM);
    assert.ok(spawn.every(v => v >= 3 && v <= SIDE - 2));
    assert.equal(roomHazard(spawn).trapped, false);

    // Non-reference rooms permute codes/traps while preserving blue-noise non-adjacency
    let diffCodes = 0;
    let trappedCount = 0;
    let adjFace = 0;
    const hazards = new Map();
    for (const coord of visibleRooms(2, SIDE)) {
      const h = roomHazard(coord);
      hazards.set(coord.join(','), h);
      if (h.trapped) trappedCount++;
    }
    for (let x = 3; x <= 20; x += 3) {
      if (roomCodes([x, 12, 14]).join(',') !== canonSampleCodes.join(',')) diffCodes++;
    }
    for (const [x, y, z] of visibleRooms(2, SIDE)) {
      if (!hazards.get(`${x},${y},${z}`).trapped) continue;
      for (const [dx, dy, dz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
        if (hazards.get(`${x + dx},${y + dy},${z + dz}`)?.trapped) adjFace++;
      }
    }
    assert.ok(diffCodes > 0, 'expected seeded room codes to differ from canonical codes');
    assert.ok(trappedCount >= 3200 && trappedCount <= 4800, `expected balanced seeded traps, got ${trappedCount}`);
    assert.equal(adjFace, 0, `expected 0 face-adjacent trapped rooms in seeded lattice, got ${adjFace}`);
  } finally {
    setCubeSeed(null);
  }
  assert.equal(getCubeSeed(), null);
  assert.deepEqual(roomCodes([10, 12, 14]), canonSampleCodes);
});

test('P19-02 canon 1-exit mode restricts exit dock to +Y (14, 26, 14) and patrol restores all 6', () => {
  try {
    assert.equal(getExitMode(), 'patrol');
    assert.equal(setExitMode('canon'), 'canon');
    assert.equal(getExitMode(), 'canon');

    assert.deepEqual(exitBridgeCoordinate(SHELL_EXITS[0].inner), SHELL_EXITS[0].slot);
    assert.deepEqual(roomCodes(SHELL_EXITS[0].inner), ['554', '989', '554']);

    for (const exit of SHELL_EXITS.slice(1)) {
      assert.equal(exitBridgeCoordinate(exit.inner), null, `expected non-+Y ${exit.id} to be non-exit in canon mode`);
      const hazard = roomHazard(exit.inner);
      assert.equal(hazard.trapped, false, `expected ${exit.id} dock room to remain safe in canon mode`);
      const codes = roomCodes(exit.inner);
      const path = decodeRoomPath(codes);
      assert.deepEqual(path[0], exit.inner, `expected ${exit.id} codes to decode to its own coordinates in canon mode`);
    }
  } finally {
    setExitMode('patrol');
  }
  assert.equal(getExitMode(), 'patrol');
  for (const exit of SHELL_EXITS) {
    assert.deepEqual(exitBridgeCoordinate(exit.inner), exit.slot);
  }
});
