import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACOUSTIC_PRESETS, AMBIENT_BED_GAINS, AMBIENT_PROFILES, SPATIAL_POOL_SIZE,
  buildImpulseResponseSamples, computeListenerOrientation, createTerminalAudio
} from '../src/audio.mjs';

function rmsSlice(samples, start, end) {
  let sum = 0;
  for (let i = start; i < end; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / Math.max(1, end - start));
}

test('P8-01 acoustic presets define distinct chamber and void reverb profiles', () => {
  assert.ok(ACOUSTIC_PRESETS.overview);
  assert.ok(ACOUSTIC_PRESETS.chamber);
  assert.ok(ACOUSTIC_PRESETS.void);
  assert.equal(ACOUSTIC_PRESETS.overview.wet, 0);
  assert.ok(ACOUSTIC_PRESETS.void.decay > ACOUSTIC_PRESETS.chamber.decay);
  assert.ok(ACOUSTIC_PRESETS.void.wet > ACOUSTIC_PRESETS.chamber.wet);
  assert.ok(ACOUSTIC_PRESETS.void.predelay > ACOUSTIC_PRESETS.chamber.predelay);
});

test('P8-01 buildImpulseResponseSamples generates silent predelay and decaying stereo tail', () => {
  const sampleRate = 48000;
  const decay = 0.5;
  const predelay = 0.02;
  const preSamples = Math.floor(predelay * sampleRate);
  const tailSamples = Math.ceil(decay * sampleRate);

  const ir = buildImpulseResponseSamples(sampleRate, decay, predelay, { metallic: 0.45 });
  assert.equal(ir.length, preSamples + tailSamples);
  assert.equal(ir.left.length, ir.length);
  assert.equal(ir.right.length, ir.length);

  for (let i = 0; i < preSamples; i++) {
    assert.equal(ir.left[i], 0, 'left predelay must be silent');
    assert.equal(ir.right[i], 0, 'right predelay must be silent');
  }

  const earlyRms = rmsSlice(ir.left, preSamples, preSamples + 2400);
  const lateRms = rmsSlice(ir.left, ir.length - 2400, ir.length);
  assert.ok(earlyRms > 0.05, `expected energetic early tail, got ${earlyRms}`);
  assert.ok(lateRms < earlyRms * 0.05, `expected exponential decay in late tail (${lateRms} vs ${earlyRms})`);

  let diffCount = 0;
  for (let i = preSamples; i < preSamples + 256; i++) {
    if (ir.left[i] !== ir.right[i]) diffCount++;
  }
  assert.ok(diffCount > 200, 'stereo impulse channels should be decorrelated');
});

test('P8-01 createTerminalAudio degrades safely without Web Audio in Node', () => {
  const audio = createTerminalAudio();
  assert.equal(audio.getEnvironment(), 'overview');
  assert.equal(audio.setEnvironment('chamber'), 'chamber');
  assert.equal(audio.getEnvironment(), 'chamber');
  assert.equal(audio.setEnvironment('void'), 'void');
  assert.equal(audio.getEnvironment(), 'void');
  assert.equal(audio.setEnvironment('unknown'), 'overview');
  assert.equal(audio.isEnabled(), false);

  audio.footstep();
  audio.footstep('stand', false, false);
  audio.footstep('stand', true, false);
  audio.footstep('crouch', false, false);
  audio.footstep('crawl', false, false);
  audio.footstep('crawl', false, true);
  audio.footstep('stand', false, false, true);
  audio.footstep('stand', true, false, true);
  audio.postureShift('crouch');
  audio.postureShift('crawl');
  audio.bootThrow();
  audio.bootImpact(0.7, false);
  audio.bootImpact(0.9, true);
  audio.hatch(true);
  audio.hatch(false);
  audio.hatch(true, null, true);
  audio.hatch(false, null, true);
  audio.dock();
  audio.alarm();
  audio.trapSequence('ferrofluid-orb');
  audio.trapSequence('flamethrower');
  audio.trapSequence('acid-spray');
  audio.trapSequence('spike-array');
  audio.trapSequence('chain-hooks');
  audio.trapSequence('pendulum-scythes');
  audio.trapSequence('shrapnel-vortex');
  audio.trapSequence('needle-loom');
  audio.trapSequence('steam-autoclave');
  audio.trapSequence('induction-furnace');
  audio.trapSequence('floor-maw');
  audio.trapSequence('flood-chamber');
  audio.trapSequence('sentinel-sphere');
  audio.trapSequence('gamma-pulse');
  audio.trapSequence('abyss-drop');
  audio.trapSequence('sentry-turrets');
  audio.trapSequence('hemorrhage-dart');
  audio.trapSequence('vacuum-breach');
  audio.trapSequence('iron-maiden');
  audio.trapSequence('locust-swarm');
  audio.trapSequence('mangle-rollers');
  audio.trapSequence('kinetic-railgun');
  audio.trapSequence('centrifuge-room');
  for (const type of [
    'ferrofluid-orb', 'flamethrower', 'acid-spray', 'spike-array',
    'laser-grid', 'cryo-vent', 'gravity-well', 'tesla-arc', 'sonic-shatter', 'wall-press',
    'chain-hooks', 'pendulum-scythes', 'shrapnel-vortex', 'needle-loom', 'steam-autoclave',
    'induction-furnace', 'floor-maw', 'flood-chamber', 'sentinel-sphere', 'gamma-pulse',
    'abyss-drop', 'sentry-turrets', 'hemorrhage-dart',
    'vacuum-breach', 'iron-maiden', 'locust-swarm',
    'mangle-rollers', 'kinetic-railgun', 'centrifuge-room'
  ]) {
    audio.trapTell(type);
  }
  audio.hatch(true, { x: 0, y: 0, z: -7 });
  audio.hatch(false, { x: 7, y: 0, z: 0 });
  audio.bootImpact(0.7, false, { x: 1, y: -6.7, z: -2 });
  audio.trapSequence('ferrofluid-orb', { x: 0, y: -1, z: -4 });
  audio.trapTell('ferrofluid-orb', { x: 0, y: 0, z: -7 });
  audio.shiftRumble(false, false, { x: 1, y: 0, z: 0 });
  audio.shiftRumble(false, true, { x: 0, y: 1, z: 0 });
  audio.shiftRumble(false);
  audio.shiftRumble(true);
  audio.shiftRumble(false, true);
  audio.shiftRumble(true, true);
  audio.hatchShear();
  audio.heartbeat(0.5);
  audio.breath(false, 0.3);
  audio.breath(true, 0.85);
  audio.wallKnock('chamber');
  audio.wallKnock('void', { x: 0, y: 0, z: -7 });
  audio.wallKnock('bridge');
  audio.click();
});

test('P14-01/03 computeListenerOrientation, setListenerPose, and shaft acoustic profile work cleanly', () => {
  assert.equal(SPATIAL_POOL_SIZE, 8);
  assert.ok(ACOUSTIC_PRESETS.shaft && AMBIENT_PROFILES.shaft);
  assert.ok(ACOUSTIC_PRESETS.shaft.metallic > ACOUSTIC_PRESETS.chamber.metallic);
  assert.ok(AMBIENT_PROFILES.shaft.crt < AMBIENT_PROFILES.chamber.crt);

  const forward = computeListenerOrientation(0, 0);
  assert.ok(Math.abs(forward.fx) < 1e-6 && Math.abs(forward.fy) < 1e-6);
  assert.ok(Math.abs(forward.fz + 1) < 1e-6);
  assert.ok(Math.abs(forward.uy - 1) < 1e-6);

  const left = computeListenerOrientation(Math.PI / 2, 0);
  assert.ok(Math.abs(left.fx + 1) < 1e-6 && Math.abs(left.fz) < 1e-6);

  const audio = createTerminalAudio();
  assert.equal(audio.setEnvironment('shaft'), 'shaft');
  audio.setListenerPose(1.5, -1.75, 2.25, Math.PI / 4, 0.2);
  assert.deepEqual(audio.getListenerPose(), { x: 1.5, y: -1.75, z: 2.25, yaw: Math.PI / 4, pitch: 0.2 });
});

test('P8-01 ambient profiles balance CRT console, chamber room tone, and void wind', () => {
  assert.ok(AMBIENT_PROFILES.overview && AMBIENT_PROFILES.chamber && AMBIENT_PROFILES.void);
  assert.equal(AMBIENT_PROFILES.overview.crt, 1.0);
  assert.equal(AMBIENT_PROFILES.overview.room, 0.0);
  assert.ok(AMBIENT_PROFILES.chamber.room > AMBIENT_PROFILES.overview.room);
  assert.ok(AMBIENT_PROFILES.chamber.crt < AMBIENT_PROFILES.overview.crt);
  assert.ok(AMBIENT_PROFILES.void.voidWind > AMBIENT_PROFILES.chamber.voidWind);
  assert.ok(AMBIENT_BED_GAINS.crtHum <= 0.012);
  assert.ok(AMBIENT_BED_GAINS.crtHiss <= 0.006);
  assert.ok(AMBIENT_BED_GAINS.hvacSub <= 0.02);
  assert.ok(AMBIENT_BED_GAINS.ductAir <= 0.012);
  assert.ok(AMBIENT_BED_GAINS.voidLow <= 0.025);
  assert.ok(AMBIENT_BED_GAINS.voidDrone <= 0.015);
  assert.ok(AMBIENT_BED_GAINS.roomModeBus <= 0.30);
});
