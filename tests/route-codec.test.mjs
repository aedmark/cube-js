import assert from 'node:assert/strict';
import test from 'node:test';
import { BRIDGE_INNER_DOCK } from '../src/bridge-cycle.mjs';
import { FILM_ROOM, findSafePath } from '../src/lattice.mjs';
import {
  MAX_ROUTE_STEPS, createChalkMarkStore, createRouteRecorder, decodeRoute, encodeRoute,
  exportRouteJson, formatSplitDelta, importRouteJson, sampleGhostTimeline, sampleRouteAt,
  stepDirection, stepReplayProgress, summarizeRoute
} from '../src/route-codec.mjs';

test('P8-04 encodeRoute and decodeRoute round-trip the safe path to the Bridge dock', () => {
  const safePath = findSafePath(FILM_ROOM, BRIDGE_INNER_DOCK);
  assert.ok(safePath && safePath.length > 2);

  const token = encodeRoute(safePath);
  assert.ok(token && token.startsWith('v1:13,19,16:'));

  const decoded = decodeRoute(token);
  assert.ok(decoded);
  assert.equal(decoded.version, 1);
  assert.deepEqual(decoded.start, FILM_ROOM);
  assert.deepEqual(decoded.rooms, safePath);
  assert.equal(decoded.steps.length, safePath.length - 1);
  assert.equal(decoded.trappedCount, 0);
  assert.equal(decoded.reachesExitDock, true);
});

test('P8-04 codec rejects non-adjacent hops, out-of-bounds steps, and oversized routes', () => {
  assert.equal(stepDirection([13, 19, 16], [14, 19, 16]), 1);
  assert.equal(stepDirection([13, 19, 16], [15, 19, 16]), -1);

  assert.equal(encodeRoute([]), null);
  assert.equal(encodeRoute([[0, 1, 1]]), null);
  assert.equal(encodeRoute([[13, 19, 16], [15, 19, 16]]), null);

  assert.equal(decodeRoute('v2:13,19,16:1'), null);
  assert.equal(decodeRoute('v1:0,19,16:1'), null);
  assert.equal(decodeRoute('v1:1,1,1:0'), null); // -X from X=1 is out of bounds
  assert.equal(decodeRoute('v1:13,19,16:9'), null);
  assert.equal(decodeRoute('v1:13,19,16:' + '1'.repeat(MAX_ROUTE_STEPS + 1)), null);
});

test('P8-04 exportRouteJson and importRouteJson preserve labels, timestamps, and validate strictly', () => {
  const rooms = [
    [13, 19, 16],
    [14, 19, 16],
    [14, 20, 16]
  ];
  const json = exportRouteJson(rooms, { label: 'Escape\u0007 trial', timestamps: [0, 1200, 3400] });
  assert.ok(json);

  const imported = importRouteJson(json);
  assert.ok(imported);
  assert.equal(imported.label, 'Escape trial');
  assert.deepEqual(imported.rooms, rooms);
  assert.deepEqual(imported.timestamps, [0, 1200, 3400]);

  assert.equal(importRouteJson('{bad json'), null);
  assert.equal(importRouteJson(JSON.stringify({ version: 1, start: [1, 1, 1], steps: [0] })), null);
});

test('P8-04 createRouteRecorder deduplicates, resets on teleport, and sampleRouteAt interpolates', () => {
  const rec = createRouteRecorder([13, 19, 16]);
  assert.equal(rec.recordRoom([13, 19, 16], 100), false);
  assert.equal(rec.recordRoom([14, 19, 16], 500), true);
  assert.equal(rec.recordRoom([14, 20, 16], 900), true);
  assert.deepEqual(rec.getSteps(), [1, 3]);

  // Teleport resets contiguous path
  assert.equal(rec.recordRoom([20, 20, 20], 1500), true);
  assert.deepEqual(rec.getRooms(), [[20, 20, 20]]);
  assert.deepEqual(rec.getSteps(), []);

  const path = [[13, 19, 16], [14, 19, 16], [14, 20, 16]];
  const startSample = sampleRouteAt(path, 0);
  assert.deepEqual(startSample, { stepIndex: 0, room: [13, 19, 16], nextRoom: [14, 19, 16], localT: 0 });
  const midSample = sampleRouteAt(path, 0.5);
  assert.equal(midSample.stepIndex, 1);
  assert.deepEqual(midSample.room, [14, 19, 16]);
  const endSample = sampleRouteAt(path, 1);
  assert.equal(endSample.localT, 1);
  assert.deepEqual(endSample.nextRoom, [14, 20, 16]);
});

test('P9-04 stepReplayProgress advances cleanly and summarizeRoute computes route stats', () => {
  assert.deepEqual(stepReplayProgress(0, 0.5, 0), { progress: 0, finished: true });

  const mid = stepReplayProgress(0.2, 0.5, 4, 2);
  assert.equal(mid.finished, false);
  assert.ok(Math.abs(mid.progress - 0.45) < 1e-9);

  const done = stepReplayProgress(0.8, 1.0, 4, 2);
  assert.deepEqual(done, { progress: 1, finished: true });

  const emptySummary = summarizeRoute([]);
  assert.deepEqual(emptySummary, {
    stepCount: 0,
    start: null,
    end: null,
    trappedCount: 0,
    reachesExitDock: false
  });

  const safePath = findSafePath(FILM_ROOM, BRIDGE_INNER_DOCK);
  const fullSummary = summarizeRoute(safePath);
  assert.equal(fullSummary.stepCount, safePath.length - 1);
  assert.deepEqual(fullSummary.start, FILM_ROOM);
  assert.deepEqual(fullSummary.end, BRIDGE_INNER_DOCK);
  assert.equal(fullSummary.trappedCount, 0);
  assert.equal(fullSummary.reachesExitDock, true);
});

test('P13-04 exportRouteJson and importRouteJson persist valid chalk marks and sanitize invalid ones', () => {
  const path = [[13, 19, 16], [14, 19, 16], [14, 20, 16]];
  const store = createChalkMarkStore([
    { room: [13, 19, 16], face: 1, mark: 'SAFE' },
    { room: [14, 19, 16], face: 3, mark: 'TRAP' },
    { room: [99, 1, 1], face: 0, mark: 'VOID' },
    { room: [14, 20, 16], face: 7, mark: 'SAFE' },
    { room: [14, 20, 16], face: 0, mark: 'BOGUS' }
  ]);
  const json = exportRouteJson(path, {
    label: 'Chalked route',
    chalkMarks: [...store.exportEntries(), { room: [0, 19, 16], face: 0, mark: 'VOID' }]
  });
  assert.ok(json);

  const imported = importRouteJson(json);
  assert.ok(imported);
  assert.deepEqual(imported.chalkMarks, [
    { room: [13, 19, 16], face: 1, mark: 'SAFE' },
    { room: [14, 19, 16], face: 3, mark: 'TRAP' }
  ]);

  const noMarksJson = exportRouteJson(path, { label: 'Clean route' });
  const importedClean = importRouteJson(noMarksJson);
  assert.equal('chalkMarks' in importedClean, false);
});

test('P15-02/04 sampleGhostTimeline maps playback time to pose and formatSplitDelta formats +/- s', () => {
  const rooms = [[13, 19, 16], [14, 19, 16], [14, 19, 17]];
  const timestamps = [0, 4000, 10000];

  const walkPose = sampleGhostTimeline(rooms, timestamps, 1500);
  assert.deepEqual(walkPose.room, [13, 19, 16]);
  assert.equal(walkPose.stepIndex, 0);
  assert.equal(walkPose.posture, 'walk');

  const hatchPose = sampleGhostTimeline(rooms, timestamps, 3200);
  assert.equal(hatchPose.stepIndex, 0);
  assert.equal(hatchPose.posture, 'hatch');

  // Step 1 -> 2 shifts +1 along Cube Z, which maps to world +Y vertical climbing.
  const climbPose = sampleGhostTimeline(rooms, timestamps, 7000);
  assert.deepEqual(climbPose.room, [14, 19, 16]);
  assert.equal(climbPose.stepIndex, 1);
  assert.equal(climbPose.posture, 'climb');
  assert.ok(climbPose.y > 0);

  const rec = createRouteRecorder([13, 19, 16]);
  assert.equal(rec.loadRooms(rooms, timestamps), true);
  assert.deepEqual(rec.getTimestamps(), timestamps);

  assert.deepEqual(formatSplitDelta(12400, 15000), { deltaMs: -2600, ahead: true, text: '-2.6s' });
  assert.deepEqual(formatSplitDelta(16800, 15000), { deltaMs: 1800, ahead: false, text: '+1.8s' });
});
