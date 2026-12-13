import {
  INTERIOR_SIZE_FEET, ROOM_SIZE_FEET, SIDE, exitBridgeCoordinate, neighbor, roomCenterFeet, roomHazard
} from './lattice.mjs';

export const ROUTE_VERSION = 1;
export const MAX_ROUTE_STEPS = 512;
export const MAX_ROUTE_TOKEN_LEN = 1024;
export const CHALK_MARKS = Object.freeze(['SAFE', 'TRAP', 'VOID', 'CLEAR']);
export const VALID_CHALK_MARKS = new Set(['SAFE', 'TRAP', 'VOID']);
const DIR_CHARS = '012345';

function sanitizeText(raw, maxLen = 48) {
  if (typeof raw !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
}

export function isValidCoord(coord) {
  return Array.isArray(coord)
    && coord.length === 3
    && coord.every(v => Number.isInteger(v) && v >= 1 && v <= SIDE);
}

export function stepDirection(from, to) {
  if (!isValidCoord(from) || !isValidCoord(to)) return -1;
  for (let d = 0; d < 6; d++) {
    const next = neighbor(from, d);
    if (next && next[0] === to[0] && next[1] === to[1] && next[2] === to[2]) return d;
  }
  return -1;
}

export function encodeRoute(rooms) {
  if (!Array.isArray(rooms) || rooms.length === 0 || rooms.length > MAX_ROUTE_STEPS + 1) return null;
  if (!isValidCoord(rooms[0])) return null;
  const steps = [];
  for (let i = 1; i < rooms.length; i++) {
    const dir = stepDirection(rooms[i - 1], rooms[i]);
    if (dir < 0) return null;
    steps.push(DIR_CHARS[dir]);
  }
  return `v${ROUTE_VERSION}:${rooms[0].join(',')}:${steps.join('')}`;
}

export function decodeRoute(raw) {
  if (typeof raw !== 'string') return null;
  const clean = sanitizeText(raw, MAX_ROUTE_TOKEN_LEN + 1);
  if (!clean || clean.length > MAX_ROUTE_TOKEN_LEN) return null;
  const match = /^v1:(\d{1,2}),(\d{1,2}),(\d{1,2}):([0-5]*)$/.exec(clean);
  if (!match) return null;

  const start = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (!isValidCoord(start)) return null;
  const stepStr = match[4];
  if (stepStr.length > MAX_ROUTE_STEPS) return null;

  const rooms = [[...start]];
  const steps = [];
  let cur = start;
  for (let i = 0; i < stepStr.length; i++) {
    const dir = Number(stepStr[i]);
    const next = neighbor(cur, dir);
    if (!next) return null;
    steps.push(dir);
    rooms.push(next);
    cur = next;
  }

  let trappedCount = 0;
  for (const r of rooms) {
    if (roomHazard(r).trapped) trappedCount++;
  }
  const reachesExitDock = Boolean(exitBridgeCoordinate(rooms[rooms.length - 1]));

  return {
    version: ROUTE_VERSION,
    start,
    steps,
    rooms,
    trappedCount,
    reachesExitDock
  };
}

function validTimestamps(timestamps, expectedLen) {
  if (!Array.isArray(timestamps) || timestamps.length !== expectedLen) return null;
  const out = [];
  for (const t of timestamps) {
    if (typeof t !== 'number' || !Number.isFinite(t) || t < 0) return null;
    out.push(Math.round(t));
  }
  return out;
}

export function chalkMarkKey(room, faceIndex) {
  if (!isValidCoord(room) || !Number.isInteger(faceIndex) || faceIndex < 0 || faceIndex > 5) {
    return null;
  }
  return `${room[0]},${room[1]},${room[2]}:${faceIndex}`;
}

export function nextChalkMark(current) {
  if (!current || current === 'CLEAR') return 'SAFE';
  if (current === 'SAFE') return 'TRAP';
  if (current === 'TRAP') return 'VOID';
  return null;
}

export function sanitizeChalkMarks(rawMarks) {
  if (!Array.isArray(rawMarks)) return [];
  const byKey = new Map();
  const limit = MAX_ROUTE_STEPS * 6;
  for (const item of rawMarks) {
    if (!item || typeof item !== 'object') continue;
    const key = chalkMarkKey(item.room, item.face);
    if (!key || !VALID_CHALK_MARKS.has(item.mark)) continue;
    if (!byKey.has(key) && byKey.size >= limit) break;
    byKey.set(key, { room: [...item.room], face: item.face, mark: item.mark });
  }
  return [...byKey.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, entry]) => entry);
}

export function createChalkMarkStore(initialEntries = null) {
  const entries = new Map();

  function loadEntries(list) {
    entries.clear();
    for (const item of sanitizeChalkMarks(list)) {
      const key = chalkMarkKey(item.room, item.face);
      if (key) entries.set(key, { room: [...item.room], face: item.face, mark: item.mark });
    }
  }

  if (initialEntries) loadEntries(initialEntries);

  function get(room, face) {
    const key = chalkMarkKey(room, face);
    return key ? (entries.get(key)?.mark ?? null) : null;
  }

  function set(room, face, mark) {
    const key = chalkMarkKey(room, face);
    if (!key) return null;
    if (!mark || mark === 'CLEAR') {
      entries.delete(key);
      return null;
    }
    if (!VALID_CHALK_MARKS.has(mark)) return get(room, face);
    entries.set(key, { room: [...room], face, mark });
    return mark;
  }

  function cycle(room, face) {
    return set(room, face, nextChalkMark(get(room, face)));
  }

  function getForRoom(room) {
    return [0, 1, 2, 3, 4, 5].map(face => get(room, face));
  }

  function exportEntries() {
    return sanitizeChalkMarks([...entries.values()]);
  }

  function clear() {
    entries.clear();
  }

  return {
    get,
    set,
    cycle,
    getForRoom,
    exportEntries,
    loadEntries,
    clear,
    size: () => entries.size
  };
}

export function exportRouteJson(rooms, { label = '', timestamps = null, chalkMarks = null } = {}) {
  const token = encodeRoute(rooms);
  if (!token) return null;
  const decoded = decodeRoute(token);
  if (!decoded) return null;
  const payload = {
    version: ROUTE_VERSION,
    label: sanitizeText(label, 48),
    start: decoded.start,
    steps: decoded.steps
  };
  const validTs = validTimestamps(timestamps, decoded.rooms.length);
  if (validTs) payload.timestamps = validTs;
  const validMarks = sanitizeChalkMarks(chalkMarks);
  if (validMarks.length > 0) payload.chalkMarks = validMarks;
  return JSON.stringify(payload);
}

export function importRouteJson(rawJson) {
  if (typeof rawJson !== 'string' || rawJson.length > MAX_ROUTE_TOKEN_LEN * 16) return null;
  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || parsed.version !== ROUTE_VERSION) return null;
  if (!isValidCoord(parsed.start) || !Array.isArray(parsed.steps) || parsed.steps.length > MAX_ROUTE_STEPS) {
    return null;
  }
  if (parsed.steps.some(d => !Number.isInteger(d) || d < 0 || d > 5)) return null;

  const token = `v${ROUTE_VERSION}:${parsed.start.join(',')}:${parsed.steps.join('')}`;
  const decoded = decodeRoute(token);
  if (!decoded) return null;

  const timestamps = validTimestamps(parsed.timestamps, decoded.rooms.length);
  const chalkMarks = sanitizeChalkMarks(parsed.chalkMarks);
  return {
    ...decoded,
    label: sanitizeText(parsed.label, 48),
    ...(timestamps ? { timestamps } : {}),
    ...(chalkMarks.length > 0 ? { chalkMarks } : {})
  };
}

export function createRouteRecorder(initialRoom) {
  let rooms = isValidCoord(initialRoom) ? [[...initialRoom]] : [[13, 19, 16]];
  let timestamps = [0];

  function reset(room) {
    rooms = isValidCoord(room) ? [[...room]] : [[13, 19, 16]];
    timestamps = [0];
  }

  function recordRoom(nextRoom, elapsedMs = 0) {
    if (!isValidCoord(nextRoom)) return false;
    const last = rooms[rooms.length - 1];
    if (last[0] === nextRoom[0] && last[1] === nextRoom[1] && last[2] === nextRoom[2]) {
      return false;
    }
    const dir = stepDirection(last, nextRoom);
    if (dir < 0 || rooms.length > MAX_ROUTE_STEPS) {
      reset(nextRoom);
      return true;
    }
    rooms.push([...nextRoom]);
    timestamps.push(Math.max(0, Math.round(Number.isFinite(elapsedMs) ? elapsedMs : 0)));
    return true;
  }

  function loadRooms(nextRooms, nextTimestamps = null) {
    const token = encodeRoute(nextRooms);
    if (!token) return false;
    rooms = nextRooms.map(r => [...r]);
    const validTs = validTimestamps(nextTimestamps, rooms.length);
    timestamps = validTs ?? rooms.map((_, idx) => idx * 4000);
    return true;
  }

  function getSteps() {
    const steps = [];
    for (let i = 1; i < rooms.length; i++) {
      steps.push(stepDirection(rooms[i - 1], rooms[i]));
    }
    return steps;
  }

  return {
    recordRoom,
    loadRooms,
    reset,
    getRooms: () => rooms.map(r => [...r]),
    getTimestamps: () => [...timestamps],
    getSteps,
    encode: () => encodeRoute(rooms),
    exportJson: (opts = {}) => exportRouteJson(rooms, { timestamps, ...opts })
  };
}

export function sampleRouteAt(rooms, progress) {
  if (!Array.isArray(rooms) || rooms.length === 0) return null;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  if (rooms.length === 1) {
    return { stepIndex: 0, room: [...rooms[0]], nextRoom: [...rooms[0]], localT: 0 };
  }
  const scaled = clamped * (rooms.length - 1);
  const stepIndex = Math.min(rooms.length - 2, Math.floor(scaled));
  const localT = scaled - stepIndex;
  return {
    stepIndex,
    room: [...rooms[stepIndex]],
    nextRoom: [...rooms[stepIndex + 1]],
    localT
  };
}

/** Advance normalized route replay progress smoothly at stepsPerSecond. */
export function stepReplayProgress(progress, dtSec, stepCount, stepsPerSecond = 1.25) {
  if (!Number.isFinite(stepCount) || stepCount <= 0) {
    return { progress: 0, finished: true };
  }
  const cur = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
  const dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
  const rate = Number.isFinite(stepsPerSecond) && stepsPerSecond > 0 ? stepsPerSecond : 1.25;
  const next = cur + (dt * rate) / stepCount;
  if (next >= 1) return { progress: 1, finished: true };
  return { progress: next, finished: false };
}

/** Summarize step count, endpoints, trap count, and exit dock arrival for a route. */
export function summarizeRoute(rooms) {
  if (!Array.isArray(rooms) || rooms.length === 0) {
    return { stepCount: 0, start: null, end: null, trappedCount: 0, reachesExitDock: false };
  }
  let trappedCount = 0;
  for (const r of rooms) {
    if (roomHazard(r).trapped) trappedCount++;
  }
  const start = [...rooms[0]];
  const end = [...rooms[rooms.length - 1]];
  return {
    stepCount: Math.max(0, rooms.length - 1),
    start,
    end,
    trappedCount,
    reachesExitDock: Boolean(exitBridgeCoordinate(end))
  };
}


export function formatElapsedDuration(elapsedMs) {
  const safeMs = typeof elapsedMs === 'number' && Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function createRunTelemetry({ startMs = 0, survival = false } = {}) {
  let startedAtMs = typeof startMs === 'number' && Number.isFinite(startMs) ? startMs : 0;
  let isSurvival = Boolean(survival);
  let roomsTraversed = 0;
  let bootProbes = 0;
  let trapsSurvived = 0;
  let deaths = 0;

  function reset({ startMs: nextStartMs = 0, survival: nextSurvival = false } = {}) {
    startedAtMs = typeof nextStartMs === 'number' && Number.isFinite(nextStartMs) ? nextStartMs : 0;
    isSurvival = Boolean(nextSurvival);
    roomsTraversed = 0;
    bootProbes = 0;
    trapsSurvived = 0;
    deaths = 0;
  }

  function recordRoomStep(fromRoom, toRoom) {
    if (!isValidCoord(fromRoom) || !isValidCoord(toRoom)) return false;
    if (fromRoom[0] === toRoom[0] && fromRoom[1] === toRoom[1] && fromRoom[2] === toRoom[2]) {
      return false;
    }
    roomsTraversed += 1;
    return true;
  }

  function recordBootProbe() {
    bootProbes += 1;
  }

  function recordTrapSurvived() {
    trapsSurvived += 1;
  }

  function recordTrapDeath() {
    deaths += 1;
  }

  function snapshot(nowMs = startedAtMs) {
    const safeNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : startedAtMs;
    const elapsedMs = Math.max(0, Math.round(safeNow - startedAtMs));
    return {
      survival: isSurvival,
      elapsedMs,
      elapsedText: formatElapsedDuration(elapsedMs),
      roomsTraversed,
      bootProbes,
      trapsSurvived,
      deaths
    };
  }

  return {
    reset,
    recordRoomStep,
    recordBootProbe,
    recordTrapSurvived,
    recordTrapDeath,
    snapshot
  };
}

export function formatEscapeSummary({ room, targetCoord, telemetry, routeSummary = null, shareUrl = '' }) {
  const safeTelemetry = telemetry ?? {
    survival: false,
    elapsedText: '00:00',
    roomsTraversed: 0,
    bootProbes: 0,
    trapsSurvived: 0
  };
  const routeSteps = Number.isFinite(routeSummary?.stepCount) ? routeSummary.stepCount : 0;
  const kicker = safeTelemetry.survival
    ? 'SURVIVAL CLEARANCE // BRIDGE DOCK VERIFIED'
    : 'OUTER SHELL CLEARANCE // BRIDGE DOCK VERIFIED';
  const detail = `Exited Cube from inner dock (${room.join(', ')}) via Bridge (${targetCoord.join(', ')}) into outer containment.`;
  const stats = [
    { label: 'Mode', value: safeTelemetry.survival ? 'Survival' : 'Standard' },
    { label: 'Time', value: safeTelemetry.elapsedText },
    { label: 'Rooms', value: String(Math.max(safeTelemetry.roomsTraversed, routeSteps)) },
    { label: 'Boot probes', value: String(safeTelemetry.bootProbes) },
    { label: 'Traps survived', value: String(safeTelemetry.trapsSurvived) }
  ];
  return {
    kicker,
    detail,
    stats,
    shareUrl: typeof shareUrl === 'string' ? shareUrl : ''
  };
}

export function sampleGhostTimeline(rooms, timestamps = null, playbackMs = 0, out = null) {
  if (!Array.isArray(rooms) || rooms.length === 0) return null;
  const count = rooms.length;
  let useGivenTs = Array.isArray(timestamps) && timestamps.length === count;
  if (useGivenTs) {
    for (let i = 0; i < count; i += 1) {
      if (typeof timestamps[i] !== 'number' || !Number.isFinite(timestamps[i]) || (i > 0 && timestamps[i] < timestamps[i - 1])) {
        useGivenTs = false;
        break;
      }
    }
  }
  const ts0 = useGivenTs ? timestamps[0] : 0;
  const tsEnd = useGivenTs ? timestamps[count - 1] : (count - 1) * 4000;
  const totalDurationMs = Math.max(0, tsEnd - ts0);
  const clampedMs = Math.max(0, Math.min(totalDurationMs, Number.isFinite(playbackMs) ? playbackMs : 0));
  const targetTs = ts0 + clampedMs;

  let stepIndex = 0;
  let localT = 0;
  if (count > 1 && totalDurationMs > 0) {
    while (stepIndex < count - 2) {
      const nextBoundary = useGivenTs ? timestamps[stepIndex + 1] : (stepIndex + 1) * 4000;
      if (targetTs <= nextBoundary) break;
      stepIndex += 1;
    }
    const segStart = useGivenTs ? timestamps[stepIndex] : stepIndex * 4000;
    const segEnd = useGivenTs ? timestamps[stepIndex + 1] : (stepIndex + 1) * 4000;
    const segDur = segEnd - segStart;
    localT = segDur > 0 ? Math.max(0, Math.min(1, (targetTs - segStart) / segDur)) : 1;
  }

  const fromRoom = rooms[stepIndex];
  const toRoom = rooms[Math.min(count - 1, stepIndex + 1)];
  const fromWorld = roomCenterFeet(fromRoom);
  const toWorld = roomCenterFeet(toRoom);
  const dx = toWorld[0] - fromWorld[0];
  const dy = toWorld[1] - fromWorld[1];
  const dz = toWorld[2] - fromWorld[2];

  let x = 0;
  let y = 0;
  let z = 0;
  let yaw = 0;
  let posture = 'stand';

  if (count === 1) {
    posture = 'stand';
  } else if (Math.abs(dy) > 0.5) {
    const dirY = Math.sign(dy);
    x = 0;
    z = 0;
    y = dirY > 0 ? localT * (INTERIOR_SIZE_FEET * 0.72) : Math.max(0, (1 - localT) * 2.4);
    yaw = 0;
    posture = 'climb';
  } else {
    const hLen = Math.hypot(dx, dz) || 1;
    const nx = dx / hLen;
    const nz = dz / hLen;
    const rawAlong = (localT - 0.15) * (INTERIOR_SIZE_FEET * 0.55);
    const minAlong = -INTERIOR_SIZE_FEET * 0.35;
    const maxAlong = ROOM_SIZE_FEET * 0.48;
    const along = Math.max(minAlong, Math.min(maxAlong, rawAlong));
    x = nx * along;
    y = 0;
    z = nz * along;
    yaw = (dx * dx + dz * dz > 1e-6) ? Math.atan2(-dx, -dz) : 0;
    posture = localT >= 0.68 ? 'hatch' : 'walk';
  }

  const res = out ?? {};
  res.room = [...fromRoom];
  res.nextRoom = [...toRoom];
  res.stepIndex = stepIndex;
  res.localT = localT;
  res.x = x;
  res.y = y;
  res.z = z;
  res.yaw = yaw;
  res.posture = posture;
  res.phase = clampedMs / 1000;
  res.elapsedMs = clampedMs;
  res.totalDurationMs = totalDurationMs;
  res.progress = totalDurationMs > 0 ? clampedMs / totalDurationMs : 0;
  return res;
}

export function formatSplitDelta(playerElapsedMs, ghostElapsedMs) {
  const pMs = Number.isFinite(playerElapsedMs) ? playerElapsedMs : 0;
  const gMs = Number.isFinite(ghostElapsedMs) ? ghostElapsedMs : 0;
  const deltaMs = Math.round(pMs - gMs);
  const ahead = deltaMs <= 0;
  const text = (ahead ? '-' : '+') + (Math.abs(deltaMs) / 1000).toFixed(1) + 's';
  return { deltaMs, ahead, text };
}
