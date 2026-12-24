export const SIDE = 26;
export const ROOM_SIZE_FEET = 15.5;
export const INTERIOR_SIZE_FEET = 14;
export const LATTICE_SIZE_FEET = SIDE * ROOM_SIZE_FEET;
export const SHELL_CLEARANCE_FEET = ROOM_SIZE_FEET;
export const SHELL_INTERIOR_FEET = LATTICE_SIZE_FEET + 2 * SHELL_CLEARANCE_FEET;
export const CAPACITY = SIDE ** 3;
export const FILM_ROOM = Object.freeze([13, 19, 16]);
export const EXIT_MODES = Object.freeze(['patrol', 'canon']);
export const TRAP_TYPES = Object.freeze([
  'ferrofluid-orb', 'flamethrower', 'acid-spray', 'spike-array', 'laser-grid',
  'cryo-vent', 'gravity-well', 'tesla-arc', 'sonic-shatter', 'wall-press',
  'chain-hooks', 'pendulum-scythes', 'shrapnel-vortex', 'needle-loom', 'steam-autoclave',
  'induction-furnace', 'floor-maw', 'flood-chamber', 'sentinel-sphere', 'gamma-pulse',
  'abyss-drop', 'sentry-turrets', 'hemorrhage-dart',
  'vacuum-breach', 'iron-maiden', 'locust-swarm',
  'mangle-rollers', 'kinetic-railgun', 'centrifuge-room'
]);
export const TRAP_SENSORS = Object.freeze({
  'ferrofluid-orb': 'sound',
  'flamethrower': 'thermal',
  'acid-spray': 'motion',
  'spike-array': 'motion',
  'laser-grid': 'thermal',
  'cryo-vent': 'thermal',
  'gravity-well': 'motion',
  'tesla-arc': 'motion',
  'sonic-shatter': 'sound',
  'wall-press': 'motion',
  'chain-hooks': 'motion',
  'pendulum-scythes': 'sound',
  'shrapnel-vortex': 'sound',
  'needle-loom': 'sound',
  'steam-autoclave': 'thermal',
  'induction-furnace': 'thermal',
  'floor-maw': 'motion',
  'flood-chamber': 'motion',
  'sentinel-sphere': 'sound',
  'gamma-pulse': 'thermal',
  'abyss-drop': 'motion',
  'sentry-turrets': 'motion',
  'hemorrhage-dart': 'thermal',
  'vacuum-breach': 'motion',
  'iron-maiden': 'motion',
  'locust-swarm': 'sound',
  'mangle-rollers': 'motion',
  'kinetic-railgun': 'thermal',
  'centrifuge-room': 'sound'
});
const FILM_CODES = ['517', '478', '565'];
const EXIT_DOCK_CODES = Object.freeze({
  '14,26,14': Object.freeze(['554', '989', '554']),
  '26,14,14': Object.freeze(['989', '554', '554']),
  '14,14,26': Object.freeze(['554', '554', '989']),
  '14,1,14':  Object.freeze(['554', '010', '554']),
  '1,14,14':  Object.freeze(['010', '554', '554']),
  '14,14,1':  Object.freeze(['554', '554', '010'])
});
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

const COMPOSITE_PARTITIONS = PARTITIONS.map(codes =>
  codes.filter(code => !factorizeCode(code).primePower)
);
const PRIME_POWER_PARTITIONS = PARTITIONS.map(codes =>
  codes.filter(code => factorizeCode(code).primePower)
);

export function normalizeCubeSeed(raw) {
  if (typeof raw !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  if (lower === 'default' || lower === 'canon') return null;
  return cleaned.toUpperCase();
}

export function dailyCubeSeed(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return dailyCubeSeed(new Date());
  return d.toISOString().slice(0, 10);
}

function seedToUint32(seed) {
  if (!seed) return 0;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const out = h >>> 0;
  return out === 0 ? 1 : out;
}

let activeSeed = null;
let activeSeedHash = 0;
let activeExitMode = 'patrol';

export function normalizeExitMode(raw) {
  if (typeof raw !== 'string') return 'patrol';
  const clean = raw.trim().toLowerCase();
  if (clean === 'canon' || clean === '1-exit' || clean === 'single') return 'canon';
  return 'patrol';
}

export function getExitMode() {
  return activeExitMode;
}

export function setExitMode(raw) {
  activeExitMode = normalizeExitMode(raw);
  return activeExitMode;
}

export function isActiveExitDock(room) {
  if (!Array.isArray(room) || room.length !== 3) return false;
  const key = `${room[0]},${room[1]},${room[2]}`;
  if (activeExitMode === 'canon') return key === '14,26,14';
  return Boolean(EXIT_DOCK_CODES[key]);
}

function hashCoordinate(x, y, z, salt, seedHash = activeSeedHash) {
  let h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791) ^ (salt * 2654435761) ^ Math.imul(seedHash, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function coordIndex(x, y, z) {
  return ((x - 1) * SIDE + (y - 1)) * SIDE + (z - 1);
}

// Precompute deterministic 3D blue-noise trap layout + 2-round anti-repetition coloring
function buildTrapLayout(seedHash = 0) {
  const isTrapped = new Uint8Array(CAPACITY);
  const adjTraps = new Uint8Array(CAPACITY);
  const faceDirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const candidates = [];
  for (let x = 1; x <= SIDE; x++) {
    for (let y = 1; y <= SIDE; y++) {
      for (let z = 1; z <= SIDE; z++) {
        if (
          PRIME_POWER_PARTITIONS[x].length === 0 &&
          PRIME_POWER_PARTITIONS[y].length === 0 &&
          PRIME_POWER_PARTITIONS[z].length === 0
        ) continue;
        if (x === FILM_ROOM[0] && y === FILM_ROOM[1] && z === FILM_ROOM[2]) continue;
        if (EXIT_DOCK_CODES[`${x},${y},${z}`]) continue;
        candidates.push({ id: coordIndex(x, y, z), x, y, z, prio: hashCoordinate(x, y, z, 131, seedHash) });
      }
    }
  }
  candidates.sort((a, b) => a.prio - b.prio);

  const trappedList = [];
  for (const c of candidates) {
    const { x, y, z, id } = c;
    let blocked = false;
    for (let d = 0; d < 6; d++) {
      const [dx, dy, dz] = faceDirs[d];
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (nx < 1 || nx > SIDE || ny < 1 || ny > SIDE || nz < 1 || nz > SIDE) continue;
      const nid = coordIndex(nx, ny, nz);
      if (isTrapped[nid] || adjTraps[nid] >= 3) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      isTrapped[id] = 1;
      for (let d = 0; d < 6; d++) {
        const [dx, dy, dz] = faceDirs[d];
        const nx = x + dx;
        const ny = y + dy;
        const nz = z + dz;
        if (nx >= 1 && nx <= SIDE && ny >= 1 && ny <= SIDE && nz >= 1 && nz <= SIDE) {
          adjTraps[coordIndex(nx, ny, nz)]++;
        }
      }
      trappedList.push(c);
    }
  }

  const layout = new Uint8Array(CAPACITY); // 0 = safe, 1..TRAP_TYPES.length = TRAP_TYPES index + 1
  const pen = new Float64Array(TRAP_TYPES.length);
  for (let round = 0; round < 2; round++) {
    for (const c of trappedList) {
      const { x, y, z, id } = c;
      pen.fill(0);
      for (let dx = -3; dx <= 3; dx++) {
        const nx = x + dx;
        if (nx < 1 || nx > SIDE) continue;
        for (let dy = -3; dy <= 3; dy++) {
          const ny = y + dy;
          if (ny < 1 || ny > SIDE) continue;
          for (let dz = -3; dz <= 3; dz++) {
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 === 0 || d2 > 11) continue;
            const nz = z + dz;
            if (nz < 1 || nz > SIDE) continue;
            const t = layout[coordIndex(nx, ny, nz)];
            if (t !== 0) {
              const md = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
              pen[t - 1] += md === 2 ? 1000 : md === 3 ? 40 : md === 4 ? 4 : 1;
            }
          }
        }
      }
      const base = hashCoordinate(x, y, z, 97, seedHash) % TRAP_TYPES.length;
      let best = base;
      let bestScore = pen[base];
      for (let k = 1; k < TRAP_TYPES.length; k++) {
        const cand = (base + k) % TRAP_TYPES.length;
        if (pen[cand] < bestScore - 1e-9) {
          bestScore = pen[cand];
          best = cand;
        }
      }
      layout[id] = best + 1;
    }
  }
  return layout;
}

const DEFAULT_TRAP_LAYOUT = buildTrapLayout(0);
let activeTrapLayout = DEFAULT_TRAP_LAYOUT;

export function getCubeSeed() {
  return activeSeed;
}

export function setCubeSeed(raw) {
  const normalized = normalizeCubeSeed(raw);
  if (normalized === activeSeed) return activeSeed;
  activeSeed = normalized;
  activeSeedHash = seedToUint32(normalized);
  activeTrapLayout = normalized ? buildTrapLayout(activeSeedHash) : DEFAULT_TRAP_LAYOUT;
  return activeSeed;
}

export function seededSpawnRoom(seed = activeSeed) {
  const norm = normalizeCubeSeed(seed);
  if (!norm) return [...FILM_ROOM];
  const sHash = seedToUint32(norm);
  const layout = norm === activeSeed ? activeTrapLayout : buildTrapLayout(sHash);
  const span = SIDE - 4;
  for (let attempt = 0; attempt < 256; attempt += 1) {
    const x = 3 + (hashCoordinate(attempt + 1, 7, 19, 313, sHash) % span);
    const y = 3 + (hashCoordinate(attempt + 1, 13, 29, 419, sHash) % span);
    const z = 3 + (hashCoordinate(attempt + 1, 17, 37, 521, sHash) % span);
    if (x === FILM_ROOM[0] && y === FILM_ROOM[1] && z === FILM_ROOM[2]) continue;
    if (EXIT_DOCK_CODES[`${x},${y},${z}`]) continue;
    if (layout[coordIndex(x, y, z)] === 0) return [x, y, z];
  }
  return [...FILM_ROOM];
}

export function worldAxis(cubeAxis) {
  return CUBE_AXES_BY_WORLD_AXIS.indexOf(cubeAxis);
}

export function isFilmRoom(room) {
  return room.every((value, axis) => value === FILM_ROOM[axis]);
}

export function roomCodes(room) {
  if (isFilmRoom(room)) return [...FILM_CODES];
  const key = room.join(',');
  if (isActiveExitDock(room)) return [...EXIT_DOCK_CODES[key]];
  const [x, y, z] = room;
  const trapped = activeTrapLayout[coordIndex(x, y, z)] !== 0;
  if (!trapped) {
    return room.map((value, axis) => {
      const candidates = COMPOSITE_PARTITIONS[value];
      return candidates[hashCoordinate(x, y, z, axis + 1) % candidates.length];
    });
  }
  const primeAxes = [];
  for (let axis = 0; axis < 3; axis++) {
    if (PRIME_POWER_PARTITIONS[room[axis]].length > 0) primeAxes.push(axis);
  }
  const primeAxis = primeAxes[hashCoordinate(x, y, z, 53) % primeAxes.length];
  return room.map((value, axis) => {
    const candidates = axis === primeAxis ? PRIME_POWER_PARTITIONS[value] : COMPOSITE_PARTITIONS[value];
    return candidates[hashCoordinate(x, y, z, axis + 1) % candidates.length];
  });
}

export function exitBridgeCoordinate(room) {
  if (!isActiveExitDock(room)) return null;
  return decodeRoomPath(roomCodes(room)).find(slot => slot.some(v => v < 1 || v > SIDE)) ?? null;
}

export function roomHazard(room) {
  const codes = roomCodes(room);
  const axes = codes.map(code => ({ code, ...factorizeCode(code) }));
  const trapped = axes.some(entry => entry.primePower);
  const [x, y, z] = room;
  const layoutType = activeTrapLayout[coordIndex(x, y, z)];
  const trapType = trapped
    ? TRAP_TYPES[layoutType > 0 ? layoutType - 1 : hashCoordinate(x, y, z, 97) % TRAP_TYPES.length]
    : null;
  const sensorType = trapped ? (TRAP_SENSORS[trapType] ?? 'motion') : null;
  return { trapped, trapType, sensorType, axes };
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

export function findTrapRoom(trapType, near = FILM_ROOM) {
  if (!TRAP_TYPES.includes(trapType)) return null;
  const nx = near?.[0] ?? FILM_ROOM[0];
  const ny = near?.[1] ?? FILM_ROOM[1];
  const nz = near?.[2] ?? FILM_ROOM[2];
  let bestInterior = null;
  let bestInteriorDist = Infinity;
  let bestAny = null;
  let bestAnyDist = Infinity;

  for (let x = 1; x <= SIDE; x++) {
    for (let y = 1; y <= SIDE; y++) {
      for (let z = 1; z <= SIDE; z++) {
        const coord = [x, y, z];
        const hazard = roomHazard(coord);
        if (!hazard.trapped || hazard.trapType !== trapType) continue;
        const dist = Math.abs(x - nx) + Math.abs(y - ny) + Math.abs(z - nz);
        const isInterior = x > 1 && x < SIDE && y > 1 && y < SIDE && z > 1 && z < SIDE;
        if (isInterior && dist < bestInteriorDist) {
          bestInteriorDist = dist;
          bestInterior = coord;
        }
        if (dist < bestAnyDist) {
          bestAnyDist = dist;
          bestAny = coord;
        }
      }
    }
  }
  return bestInterior ?? bestAny;
}
