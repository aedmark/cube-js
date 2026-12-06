export const SIDE = 26;
export const ROOM_SIZE_FEET = 15.5;
export const INTERIOR_SIZE_FEET = 14;
export const LATTICE_SIZE_FEET = SIDE * ROOM_SIZE_FEET;
export const SHELL_CLEARANCE_FEET = ROOM_SIZE_FEET;
export const SHELL_INTERIOR_FEET = LATTICE_SIZE_FEET + 2 * SHELL_CLEARANCE_FEET;
export const CAPACITY = SIDE ** 3;
export const FILM_ROOM = Object.freeze([13, 19, 16]);
export const TRAP_TYPES = Object.freeze(['razor-wire', 'flamethrower', 'acid-spray', 'spike-array']);
const FILM_CODES = ['517', '478', '565'];
// The Cube's +Y points toward the exit wall. Three.js uses world +Y for up.
const CUBE_AXES_BY_WORLD_AXIS = [1, 2, 0];

const PARTITIONS = Array.from({ length: SIDE + 1 }, () => []);
for (let a = 0; a <= 9; a++) {
  for (let b = 0; b <= 9; b++) {
    for (let c = 0; c <= 9; c++) {
      const sum = a + b + c;
      if (sum >= 1 && sum <= SIDE) {
        PARTITIONS[sum].push(`${a}${b}${c}`);
      }
    }
  }
}

function hashCoordinate(x, y, z, salt) {
  let h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791) ^ (salt * 2654435761);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function worldAxis(cubeAxis) {
  return CUBE_AXES_BY_WORLD_AXIS.indexOf(cubeAxis);
}

export function isFilmRoom(room) {
  return room.every((value, axis) => value === FILM_ROOM[axis]);
}

export function roomCodes(room) {
  if (isFilmRoom(room)) return [...FILM_CODES];
  const [x, y, z] = room;
  return room.map((value, axis) => {
    const candidates = PARTITIONS[value];
    return candidates[hashCoordinate(x, y, z, axis + 1) % candidates.length];
  });
}

export function factorizeCode(code) {
  const n = Number(code);
  if (!Number.isInteger(n) || n < 2) {
    return { n, primePower: false, factors: [] };
  }
  const factors = [];
  let rem = n;
  for (let p = 2; p * p <= rem; p++) {
    if (rem % p === 0) {
      let power = 0;
      while (rem % p === 0) {
        rem /= p;
        power++;
      }
      factors.push({ prime: p, power });
    }
  }
  if (rem > 1) factors.push({ prime: rem, power: 1 });
  return {
    n,
    primePower: factors.length === 1,
    factors
  };
}

export function formatFactorization({ n, factors }) {
  if (n < 2) return String(n);
  return factors
    .map(({ prime, power }) => (power > 1 ? `${prime}^${power}` : String(prime)))
    .join(' × ');
}

export function roomHazard(room) {
  const codes = roomCodes(room);
  const axes = codes.map(code => ({ code, ...factorizeCode(code) }));
  const trapped = axes.some(entry => entry.primePower);
  const [x, y, z] = room;
  const trapType = trapped ? TRAP_TYPES[hashCoordinate(x, y, z, 97) % TRAP_TYPES.length] : null;
  return { trapped, trapType, axes };
}

export function neighbor(room, hatch) {
  const axis = Math.floor(hatch / 2);
  const next = [...room];
  next[axis] += hatch % 2 ? 1 : -1;
  return next[axis] >= 1 && next[axis] <= SIDE ? next : null;
}

function cutLimits(axis, depth) {
  const limits = [SIDE, SIDE, SIDE];
  limits[axis] = depth;
  return limits;
}

export function* visibleRooms(axis, depth) {
  const limits = cutLimits(axis, depth);
  for (let x = 1; x <= limits[0]; x++) {
    for (let y = 1; y <= limits[1]; y++) {
      for (let z = 1; z <= limits[2]; z++) {
        yield [x, y, z];
      }
    }
  }
}

export function roomCenterFeet(coordinate) {
  const midpoint = (SIDE + 1) / 2;
  return CUBE_AXES_BY_WORLD_AXIS.map(axis => (coordinate[axis] - midpoint) * ROOM_SIZE_FEET);
}

export function wireframePositions(axis, depth) {
  const limits = cutLimits(worldAxis(axis), depth);
  const positions = [];
  const min = -LATTICE_SIZE_FEET / 2;
  for (const direction of [0, 1, 2]) {
    const u = (direction + 1) % 3;
    const v = (direction + 2) % 3;
    for (let column = 0; column <= limits[u]; column++) {
      for (let row = 0; row <= limits[v]; row++) {
        const start = [min, min, min];
        start[u] += column * ROOM_SIZE_FEET;
        start[v] += row * ROOM_SIZE_FEET;
        const end = [...start];
        end[direction] += limits[direction] * ROOM_SIZE_FEET;
        positions.push(...start, ...end);
      }
    }
  }
  return positions;
}

export function sampleRoom(previous, random = Math.random) {
  const previousIndex = ((previous[0] - 1) * SIDE + previous[1] - 1) * SIDE + previous[2] - 1;
  let index = Math.floor(random() * (CAPACITY - 1));
  if (index >= previousIndex) index++;
  return [
    Math.floor(index / SIDE ** 2) + 1,
    Math.floor(index / SIDE) % SIDE + 1,
    index % SIDE + 1
  ];
}

export function roomSurvey(room) {
  return {
    boundaryDepth: Math.min(...room.map(coordinate => Math.min(coordinate - 1, SIDE - coordinate))),
    openHatches: [0, 1, 2, 3, 4, 5].filter(hatch => neighbor(room, hatch)).length,
    centerOffsetFeet: Math.hypot(...roomCenterFeet(room))
  };
}

export function decodeRoomPath(codes) {
  const digits = codes.map(code => Array.from(code, Number));
  const start = digits.map(([a, b, c]) => a + b + c);
  const path = [start];
  for (let step = 0; step < 3; step++) {
    const current = path[step];
    path.push(digits.map((axis, index) => current[index] + axis[step] - axis[(step + 1) % 3]));
  }
  return path;
}

export function findSafePath(start, goal) {
  if (roomHazard(start).trapped || roomHazard(goal).trapped) return null;
  const encode = ([x, y, z]) => ((x - 1) * SIDE + (y - 1)) * SIDE + (z - 1);
  const startId = encode(start);
  const goalId = encode(goal);
  const visited = new Uint8Array(CAPACITY);
  const parent = new Int32Array(CAPACITY).fill(-1);
  const coords = new Array(CAPACITY);
  const queue = [startId];
  visited[startId] = 1;
  coords[startId] = [...start];

  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    if (id === goalId) {
      const path = [];
      for (let cursor = id; cursor !== -1; cursor = parent[cursor]) path.push(coords[cursor]);
      return path.reverse();
    }
    const cur = coords[id];
    for (let dir = 0; dir < 6; dir++) {
      const next = neighbor(cur, dir);
      if (!next) continue;
      const nextId = encode(next);
      if (visited[nextId] || roomHazard(next).trapped) continue;
      visited[nextId] = 1;
      parent[nextId] = id;
      coords[nextId] = next;
      queue.push(nextId);
    }
  }
  return null;
}
