import { SIDE, normalizeCubeSeed } from './lattice.mjs';
import { CYCLE_SHIFTS } from './bridge-cycle.mjs';
import { decodeRoute } from './route-codec.mjs';

export const VALID_VIEWS = new Set(['overview', 'fp', 'bridge', 'motion', 'presentation', 'solve', 'movement']);
const AXIS_LETTERS = ['x', 'y', 'z'];
const HASH_VIEW_MAP = {
  '#bridge': 'bridge',
  '#motion': 'motion',
  '#presentation': 'presentation',
  '#solve': 'solve',
  '#movement': 'movement'
};

function sanitizeToken(raw, maxLen = 32) {
  if (typeof raw !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
}

export function parseRoomParam(raw) {
  const clean = sanitizeToken(raw, 16);
  const match = /^(\d{1,2}),(\d{1,2}),(\d{1,2})$/.exec(clean);
  if (!match) return null;
  const coords = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (coords.some(v => !Number.isInteger(v) || v < 1 || v > SIDE)) return null;
  return coords;
}

export function parseCutParam(raw) {
  const clean = sanitizeToken(raw, 8).toLowerCase();
  const match = /^([xyz]):(\d{1,2})$/.exec(clean);
  if (!match) return null;
  const axis = AXIS_LETTERS.indexOf(match[1]);
  const depth = Number(match[2]);
  if (axis < 0 || !Number.isInteger(depth) || depth < 1 || depth > SIDE) return null;
  return { axis, depth };
}

export function parseShiftParam(raw) {
  const clean = sanitizeToken(raw, 6);
  if (!/^\d{1,3}$/.test(clean)) return null;
  const shift = Number(clean);
  if (!Number.isInteger(shift) || shift < 0 || shift > CYCLE_SHIFTS) return null;
  return shift;
}

export function parseViewParam(raw) {
  const clean = sanitizeToken(raw, 20).toLowerCase();
  return VALID_VIEWS.has(clean) ? clean : null;
}

export function parseSeedParam(raw) {
  return normalizeCubeSeed(raw);
}

export function parseUrlState(search = '', hash = '') {
  const params = new URLSearchParams(search);
  const room = parseRoomParam(params.get('room'));
  const cut = parseCutParam(params.get('cut'));
  const shift = parseShiftParam(params.get('shift'));
  const route = decodeRoute(params.get('route'));
  const seed = parseSeedParam(params.get('seed'));
  let view = parseViewParam(params.get('view'));
  if (!view) {
    const cleanHash = sanitizeToken(hash, 24).toLowerCase();
    view = HASH_VIEW_MAP[cleanHash] ?? null;
  }
  return { room, cut, shift, view, route, seed };
}

export function buildShareUrl(baseHref, { room, cut, shift, view, routeToken, seed } = {}) {
  const url = new URL(baseHref);
  url.search = '';
  url.hash = '';

  const validRoom = Array.isArray(room) && room.length === 3
    && room.every(v => Number.isInteger(v) && v >= 1 && v <= SIDE);
  if (validRoom) {
    url.searchParams.set('room', room.join(','));
  }

  if (cut && Number.isInteger(cut.axis) && cut.axis >= 0 && cut.axis <= 2
      && Number.isInteger(cut.depth) && cut.depth >= 1 && cut.depth <= SIDE) {
    url.searchParams.set('cut', `${AXIS_LETTERS[cut.axis]}:${cut.depth}`);
  }

  const validView = parseViewParam(view);
  if (validView && validView !== 'overview') {
    url.searchParams.set('view', validView);
  }

  if (validView === 'motion' && Number.isInteger(shift) && shift >= 0 && shift <= CYCLE_SHIFTS) {
    url.searchParams.set('shift', String(shift));
  }

  if (typeof routeToken === 'string') {
    const parsedRoute = decodeRoute(routeToken);
    if (parsedRoute && parsedRoute.steps.length > 0) {
      url.searchParams.set('route', routeToken);
    }
  }

  const validSeed = parseSeedParam(seed);
  if (validSeed) {
    url.searchParams.set('seed', validSeed);
  }

  return url.toString();
}
