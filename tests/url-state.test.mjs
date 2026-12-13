import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildShareUrl, parseCutParam, parseRoomParam, parseSeedParam, parseShiftParam, parseUrlState, parseViewParam
} from '../src/url-state.mjs';

test('P8-03 room, cut, shift, and view parsers validate ranges and reject malformed inputs', () => {
  assert.deepEqual(parseRoomParam('13,19,16'), [13, 19, 16]);
  assert.deepEqual(parseRoomParam('1,26,14'), [1, 26, 14]);
  assert.equal(parseRoomParam('0,14,14'), null);
  assert.equal(parseRoomParam('14,27,14'), null);
  assert.equal(parseRoomParam('13,19'), null);
  assert.equal(parseRoomParam('13,19,16<script>'), null);

  assert.deepEqual(parseCutParam('Z:16'), { axis: 2, depth: 16 });
  assert.deepEqual(parseCutParam('y:1'), { axis: 1, depth: 1 });
  assert.equal(parseCutParam('w:16'), null);
  assert.equal(parseCutParam('z:27'), null);
  assert.equal(parseCutParam('z:0'), null);

  assert.equal(parseShiftParam('0'), 0);
  assert.equal(parseShiftParam('180'), 180);
  assert.equal(parseShiftParam('181'), null);
  assert.equal(parseShiftParam('-1'), null);

  assert.equal(parseViewParam('FP'), 'fp');
  assert.equal(parseViewParam('solve'), 'solve');
  assert.equal(parseViewParam('javascript:alert(1)'), null);

  assert.equal(parseSeedParam('2026-12-12'), '2026-12-12');
  assert.equal(parseSeedParam('cube_99'), 'CUBE_99');
  assert.equal(parseSeedParam('canon'), null);
  assert.equal(parseSeedParam('default'), null);
});

test('P8-03 parseUrlState sanitizes query params and preserves legacy hash routes', () => {
  const state = parseUrlState('?room=14,26,14&cut=y:26&view=motion&shift=90');
  assert.deepEqual(state, {
    room: [14, 26, 14],
    cut: { axis: 1, depth: 26 },
    shift: 90,
    view: 'motion',
    route: null,
    seed: null
  });

  const seeded = parseUrlState('?seed=2026-12-12&view=fp');
  assert.equal(seeded.seed, '2026-12-12');
  assert.equal(seeded.view, 'fp');

  assert.equal(parseUrlState('', '#solve').view, 'solve');
  assert.equal(parseUrlState('', '#movement').view, 'movement');
  assert.equal(parseUrlState('', '#bridge').view, 'bridge');
  assert.equal(parseUrlState('?view=fp', '#solve').view, 'fp');

  const dirty = parseUrlState('?room=\u000014,26,14\u0007&cut=z:16');
  assert.deepEqual(dirty.room, [14, 26, 14]);
  assert.deepEqual(dirty.cut, { axis: 2, depth: 16 });
});

test('P8-03 buildShareUrl round-trips through parseUrlState and strips hashes', () => {
  const url = buildShareUrl('https://example.test/index.html?old=1#solve', {
    room: [14, 26, 14],
    cut: { axis: 2, depth: 26 },
    view: 'motion',
    shift: 120,
    routeToken: 'v1:13,19,16:13',
    seed: '2026-12-12'
  });
  const parsedUrl = new URL(url);
  assert.equal(parsedUrl.hash, '');
  const roundTripped = parseUrlState(parsedUrl.search, parsedUrl.hash);
  assert.deepEqual(roundTripped.room, [14, 26, 14]);
  assert.deepEqual(roundTripped.cut, { axis: 2, depth: 26 });
  assert.equal(roundTripped.shift, 120);
  assert.equal(roundTripped.view, 'motion');
  assert.equal(roundTripped.seed, '2026-12-12');
  assert.deepEqual(roundTripped.route?.rooms, [[13, 19, 16], [14, 19, 16], [14, 20, 16]]);

  const overviewUrl = new URL(buildShareUrl('https://example.test/', {
    room: [13, 19, 16],
    cut: { axis: 2, depth: 16 },
    view: 'overview',
    shift: 45
  }));
  assert.equal(overviewUrl.searchParams.get('view'), null);
  assert.equal(overviewUrl.searchParams.get('shift'), null);
});
