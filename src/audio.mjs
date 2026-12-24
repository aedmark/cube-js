import { TRAP_CUTSCENE_TIMING, VORTEX_IMPALE_TIMES } from './traps.mjs';

export const ACOUSTIC_PRESETS = {
  overview: { decay: 0.18, predelay: 0.002, wet: 0.0, metallic: 0 },
  chamber: { decay: 0.44, predelay: 0.006, wet: 0.34, metallic: 0.45 },
  shaft: { decay: 0.58, predelay: 0.004, wet: 0.34, metallic: 0.62 },
  void: { decay: 2.35, predelay: 0.032, wet: 0.64, metallic: 0.12 }
};

export const AMBIENT_PROFILES = {
  overview: { crt: 1.0, room: 0.0, voidWind: 0.0 },
  chamber: { crt: 0.32, room: 1.0, voidWind: 0.0 },
  shaft: { crt: 0.05, room: 0.85, voidWind: 0.22 },
  void: { crt: 0.18, room: 0.45, voidWind: 1.0 }
};

export const SPATIAL_POOL_SIZE = 8;

export function computeListenerOrientation(yaw = 0, pitch = 0, out = null) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const res = out ?? {};
  res.fx = -sy * cp;
  res.fy = sp;
  res.fz = -cy * cp;
  res.ux = sy * sp;
  res.uy = cp;
  res.uz = cy * sp;
  return res;
}

export const AMBIENT_BED_GAINS = Object.freeze({
  crtHum: 0.008,
  crtHiss: 0.0035,
  hvacSub: 0.016,
  ductAir: 0.007,
  roomModeBus: 0.22,
  voidLow: 0.018,
  voidMid: 0.007,
  voidDrone: 0.010
});

export function buildImpulseResponseSamples(sampleRate, decay, predelay, { metallic = 0, seed = 1337 } = {}) {
  const rate = Math.max(8000, Math.floor(sampleRate || 48000));
  const preSamples = Math.max(0, Math.floor(predelay * rate));
  const tailSamples = Math.max(1, Math.ceil(decay * rate));
  const length = preSamples + tailSamples;
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  let state = (seed >>> 0) || 1;
  const nextSigned = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state / 4294967296) * 2 - 1;
  };

  const step = Math.pow(0.001, 1 / tailSamples);
  const earlyWindow = Math.min(tailSamples, Math.floor(rate * 0.065));
  const tapStride = Math.max(17, Math.floor(rate * 0.0045));

  for (let channel = 0; channel < 2; channel++) {
    const data = channel === 0 ? left : right;
    let envelope = 1.0;
    for (let i = 0; i < tailSamples; i++) {
      let sample = nextSigned() * envelope;
      if (metallic > 0 && i < earlyWindow && (i % tapStride === channel * 7)) {
        sample += (i % 2 === 0 ? 1 : -1) * metallic * envelope * 0.65;
      }
      data[preSamples + i] = Math.max(-1, Math.min(1, sample));
      envelope *= step;
    }
  }

  return { left, right, length };
}

export function createTerminalAudio() {
  const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  let ctx = null;
  let master = null;
  let reverbBus = null;
  let spatialReverbSend = null;
  let pannerPool = [];
  let pannerCursor = 0;
  let activeSpatialDest = null;
  const listenerPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const orientScratch = {};
  let convolvers = null;
  let crtGain = null;
  let roomGain = null;
  let voidGain = null;
  let creakTimer = 0;
  let reverbSlot = 0;
  let currentEnv = 'overview';
  let activeReverbKey = '';
  const irCache = new Map();

  let enabled = false;
  let lastTickTime = -1;
  let lastSweepTime = -1;
  let lastStepTime = -1;
  let lastShiftTime = -1;
  let lastTellTime = -1;

  function buildAudioBuffer(preset) {
    const key = `${ctx.sampleRate}:${preset.decay}:${preset.predelay}:${preset.metallic}`;
    let buffer = irCache.get(key);
    if (!buffer) {
      const { left, right, length } = buildImpulseResponseSamples(
        ctx.sampleRate,
        preset.decay,
        preset.predelay,
        { metallic: preset.metallic }
      );
      buffer = ctx.createBuffer(2, length, ctx.sampleRate);
      buffer.copyToChannel(left, 0);
      buffer.copyToChannel(right, 1);
      irCache.set(key, buffer);
    }
    return { key, buffer };
  }

  function playStructuralCreak() {
    tone(58, 44, 0.95, 'triangle', 0.028, 0, 140, true);
    filteredNoiseSweep(0.65, 260, 190, 5.2, 0.014, 0.08, true);
  }

  function syncCreakSchedule() {
    if (creakTimer) {
      clearTimeout(creakTimer);
      creakTimer = 0;
    }
    if (!enabled || !ctx || currentEnv === 'overview') return;
    creakTimer = setTimeout(() => {
      creakTimer = 0;
      if (!enabled || currentEnv === 'overview' || !ready()) return;
      playStructuralCreak();
      syncCreakSchedule();
    }, 11000 + Math.random() * 11000);
  }

  function applyEnvironment(name) {
    const preset = ACOUSTIC_PRESETS[name] ?? ACOUSTIC_PRESETS.overview;
    const amb = AMBIENT_PROFILES[name] ?? AMBIENT_PROFILES.overview;
    if (!ctx || !convolvers) return;
    const now = ctx.currentTime;
    if (crtGain) crtGain.gain.setTargetAtTime(amb.crt, now, 0.35);
    if (roomGain) roomGain.gain.setTargetAtTime(amb.room, now, 0.35);
    if (voidGain) voidGain.gain.setTargetAtTime(amb.voidWind, now, 0.35);
    syncCreakSchedule();
    if (preset.wet <= 0) {
      convolvers[0].wet.gain.setTargetAtTime(0, now, 0.14);
      convolvers[1].wet.gain.setTargetAtTime(0, now, 0.14);
      activeReverbKey = '';
      return;
    }
    const { key, buffer } = buildAudioBuffer(preset);
    if (key === activeReverbKey) {
      convolvers[reverbSlot].wet.gain.setTargetAtTime(preset.wet, now, 0.14);
      return;
    }
    activeReverbKey = key;
    const outgoing = convolvers[reverbSlot];
    const nextSlot = (reverbSlot + 1) % 2;
    const incoming = convolvers[nextSlot];
    incoming.conv.buffer = buffer;
    incoming.wet.gain.setTargetAtTime(preset.wet, now, 0.25);
    outgoing.wet.gain.setTargetAtTime(0, now, 0.25);
    reverbSlot = nextSlot;
  }

  function ensureContext() {
    if (!AudioCtx) return null;
    if (ctx) return ctx;
    ctx = new AudioCtx();

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -2;
    compressor.knee.value = 2;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.002;
    compressor.release.value = 0.08;
    compressor.connect(ctx.destination);

    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(compressor);

    reverbBus = ctx.createGain();
    reverbBus.gain.value = 1;
    spatialReverbSend = ctx.createGain();
    spatialReverbSend.gain.value = 0.55;
    spatialReverbSend.connect(reverbBus);

    pannerPool = [];
    if (typeof ctx.createPanner === 'function') {
      for (let i = 0; i < SPATIAL_POOL_SIZE; i += 1) {
        const panner = ctx.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = 5.5;
        panner.maxDistance = 48;
        panner.rolloffFactor = 0.72;
        panner.connect(master);
        panner.connect(spatialReverbSend);
        pannerPool.push(panner);
      }
    }

    convolvers = [0, 1].map(() => {
      const conv = ctx.createConvolver();
      const wet = ctx.createGain();
      wet.gain.value = 0;
      reverbBus.connect(conv);
      conv.connect(wet);
      wet.connect(master);
      return { conv, wet };
    });

    crtGain = ctx.createGain();
    crtGain.gain.value = AMBIENT_PROFILES.overview.crt;
    crtGain.connect(master);

    roomGain = ctx.createGain();
    roomGain.gain.value = AMBIENT_PROFILES.overview.room;
    roomGain.connect(master);

    voidGain = ctx.createGain();
    voidGain.gain.value = AMBIENT_PROFILES.overview.voidWind;
    voidGain.connect(master);

    // 60 Hz CRT transformer hum + soft 120 Hz harmonic
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 190;
    const humGain = ctx.createGain();
    humGain.gain.value = AMBIENT_BED_GAINS.crtHum;
    humFilter.connect(humGain);
    humGain.connect(crtGain);

    const osc60 = ctx.createOscillator();
    osc60.type = 'sine';
    osc60.frequency.value = 60;
    const osc120 = ctx.createOscillator();
    osc120.type = 'sine';
    osc120.frequency.value = 120;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.35;
    osc60.connect(humFilter);
    osc120.connect(subGain);
    subGain.connect(humFilter);
    osc60.start();
    osc120.start();

    // Shared 4 s procedural noise buffer for tape hiss, chamber ventilation, and void wind
    const sampleRate = ctx.sampleRate;
    const noiseLen = sampleRate * 4;
    const noiseBuffer = ctx.createBuffer(1, noiseLen, sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;

    // Tape hiss bed (CRT console)
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.value = 1850;
    hissFilter.Q.value = 0.85;
    const hissLfo = ctx.createOscillator();
    hissLfo.type = 'sine';
    hissLfo.frequency.value = 0.18;
    const hissLfoDepth = ctx.createGain();
    hissLfoDepth.gain.value = 180;
    hissLfo.connect(hissLfoDepth);
    hissLfoDepth.connect(hissFilter.frequency);
    hissLfo.start();

    const hissGain = ctx.createGain();
    hissGain.gain.value = AMBIENT_BED_GAINS.crtHiss;
    noise.connect(hissFilter);
    hissFilter.connect(hissGain);
    hissGain.connect(crtGain);
    noise.start();

    // Sealed 14 ft chamber room tone: pressurized HVAC + hollow duct air + steel room modes
    const roomNoise = ctx.createBufferSource();
    roomNoise.buffer = noiseBuffer;
    roomNoise.loop = true;

    const hvacLow = ctx.createBiquadFilter();
    hvacLow.type = 'lowpass';
    hvacLow.frequency.value = 145;
    const hvacSubGain = ctx.createGain();
    hvacSubGain.gain.value = AMBIENT_BED_GAINS.hvacSub;
    roomNoise.connect(hvacLow);
    hvacLow.connect(hvacSubGain);
    hvacSubGain.connect(roomGain);

    const ductBand = ctx.createBiquadFilter();
    ductBand.type = 'bandpass';
    ductBand.frequency.value = 340;
    ductBand.Q.value = 1.6;
    const ductLfo = ctx.createOscillator();
    ductLfo.type = 'sine';
    ductLfo.frequency.value = 0.09;
    const ductLfoDepth = ctx.createGain();
    ductLfoDepth.gain.value = 35;
    ductLfo.connect(ductLfoDepth);
    ductLfoDepth.connect(ductBand.frequency);
    ductLfo.start();

    const ductAirGain = ctx.createGain();
    ductAirGain.gain.value = AMBIENT_BED_GAINS.ductAir;
    const ductReverbSend = ctx.createGain();
    ductReverbSend.gain.value = 0.22;
    roomNoise.connect(ductBand);
    ductBand.connect(ductAirGain);
    ductAirGain.connect(roomGain);
    roomGain.connect(ductReverbSend);
    ductReverbSend.connect(reverbBus);
    roomNoise.start(0, 0.7);

    const modeLowpass = ctx.createBiquadFilter();
    modeLowpass.type = 'lowpass';
    modeLowpass.frequency.value = 360;
    const modeGain = ctx.createGain();
    modeGain.gain.value = AMBIENT_BED_GAINS.roomModeBus;
    modeLowpass.connect(modeGain);
    modeGain.connect(roomGain);

    const modeSpecs = [
      [40.5, 'sine', 0.028],
      [121.5, 'sine', 0.012],
      [243, 'triangle', 0.006]
    ];
    for (const [hz, waveType, level] of modeSpecs) {
      const osc = ctx.createOscillator();
      osc.type = waveType;
      osc.frequency.value = hz;
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g);
      g.connect(modeLowpass);
      osc.start();
      if (hz === 121.5) {
        const modeDrift = ctx.createOscillator();
        modeDrift.type = 'sine';
        modeDrift.frequency.value = 0.06;
        const modeDepth = ctx.createGain();
        modeDepth.gain.value = 1.2;
        modeDrift.connect(modeDepth);
        modeDepth.connect(osc.frequency);
        modeDrift.start();
      }
    }

    // Outer 15.5 ft containment shell draft & chasm pressure drone
    const voidNoise = ctx.createBufferSource();
    voidNoise.buffer = noiseBuffer;
    voidNoise.loop = true;

    const voidLow = ctx.createBiquadFilter();
    voidLow.type = 'bandpass';
    voidLow.frequency.value = 210;
    voidLow.Q.value = 2.4;
    const voidLowLfo = ctx.createOscillator();
    voidLowLfo.type = 'sine';
    voidLowLfo.frequency.value = 0.07;
    const voidLowDepth = ctx.createGain();
    voidLowDepth.gain.value = 45;
    voidLowLfo.connect(voidLowDepth);
    voidLowDepth.connect(voidLow.frequency);
    voidLowLfo.start();
    const voidLowGain = ctx.createGain();
    voidLowGain.gain.value = AMBIENT_BED_GAINS.voidLow;

    const voidMid = ctx.createBiquadFilter();
    voidMid.type = 'bandpass';
    voidMid.frequency.value = 640;
    voidMid.Q.value = 3.2;
    const voidMidLfo = ctx.createOscillator();
    voidMidLfo.type = 'sine';
    voidMidLfo.frequency.value = 0.11;
    const voidMidDepth = ctx.createGain();
    voidMidDepth.gain.value = 110;
    voidMidLfo.connect(voidMidDepth);
    voidMidDepth.connect(voidMid.frequency);
    voidMidLfo.start();
    const voidMidGain = ctx.createGain();
    voidMidGain.gain.value = AMBIENT_BED_GAINS.voidMid;

    const voidRevSend = ctx.createGain();
    voidRevSend.gain.value = 0.35;
    voidNoise.connect(voidLow);
    voidLow.connect(voidLowGain);
    voidLowGain.connect(voidGain);

    voidNoise.connect(voidMid);
    voidMid.connect(voidMidGain);
    voidMidGain.connect(voidGain);
    voidGain.connect(voidRevSend);
    voidRevSend.connect(reverbBus);
    voidNoise.start(0, 1.9);

    const voidDrone = ctx.createOscillator();
    voidDrone.type = 'sine';
    voidDrone.frequency.value = 34;
    const voidDroneLp = ctx.createBiquadFilter();
    voidDroneLp.type = 'lowpass';
    voidDroneLp.frequency.value = 90;
    const voidDroneGain = ctx.createGain();
    voidDroneGain.gain.value = AMBIENT_BED_GAINS.voidDrone;
    voidDrone.connect(voidDroneLp);
    voidDroneLp.connect(voidDroneGain);
    voidDroneGain.connect(voidGain);
    voidDrone.start();

    applyEnvironment(currentEnv);
    return ctx;
  }

  function ready() {
    if (!enabled) return null;
    const c = ensureContext();
    if (!c) return null;
    if (c.state === 'suspended') c.resume().catch(() => {});
    return c;
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    if (!AudioCtx) {
      enabled = false;
      return false;
    }
    const c = ensureContext();
    if (!c || !master) return false;
    if (enabled && c.state === 'suspended') c.resume().catch(() => {});
    const now = c.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(enabled ? 1.15 : 0, now + 0.16);
    syncCreakSchedule();
    return enabled;
  }

  function setEnvironment(name = 'overview') {
    currentEnv = ACOUSTIC_PRESETS[name] ? name : 'overview';
    if (ctx && convolvers) applyEnvironment(currentEnv);
    return currentEnv;
  }

  function setPannerPos(panner, x, y, z, atTime) {
    if (!panner) return;
    if (panner.positionX?.setValueAtTime) {
      panner.positionX.cancelScheduledValues?.(atTime);
      panner.positionY.cancelScheduledValues?.(atTime);
      panner.positionZ.cancelScheduledValues?.(atTime);
      panner.positionX.setValueAtTime(x, atTime);
      panner.positionY.setValueAtTime(y, atTime);
      panner.positionZ.setValueAtTime(z, atTime);
    } else if (typeof panner.setPosition === 'function') {
      panner.setPosition(x, y, z);
    }
  }

  function acquirePanner(x, y, z) {
    if (!ctx || pannerPool.length === 0) return null;
    const panner = pannerPool[pannerCursor % pannerPool.length];
    pannerCursor = (pannerCursor + 1) % pannerPool.length;
    setPannerPos(panner, x, y, z, ctx.currentTime);
    return panner;
  }

  function withSpatialPosition(pos, fn) {
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z)
        && pannerPool.length > 0 && ctx) {
      const prev = activeSpatialDest;
      activeSpatialDest = acquirePanner(pos.x, pos.y, pos.z);
      try {
        return fn();
      } finally {
        activeSpatialDest = prev;
      }
    }
    return fn();
  }

  function setListenerPose(x = 0, y = 0, z = 0, yaw = 0, pitch = 0) {
    listenerPose.x = Number.isFinite(x) ? x : 0;
    listenerPose.y = Number.isFinite(y) ? y : 0;
    listenerPose.z = Number.isFinite(z) ? z : 0;
    listenerPose.yaw = Number.isFinite(yaw) ? yaw : 0;
    listenerPose.pitch = Number.isFinite(pitch) ? pitch : 0;
    if (!ctx?.listener) return;
    const l = ctx.listener;
    const now = ctx.currentTime;
    computeListenerOrientation(listenerPose.yaw, listenerPose.pitch, orientScratch);
    if (l.positionX?.setValueAtTime) {
      l.positionX.setValueAtTime(listenerPose.x, now);
      l.positionY.setValueAtTime(listenerPose.y, now);
      l.positionZ.setValueAtTime(listenerPose.z, now);
    } else if (typeof l.setPosition === 'function') {
      l.setPosition(listenerPose.x, listenerPose.y, listenerPose.z);
    }
    if (l.forwardX?.setValueAtTime && l.upX?.setValueAtTime) {
      l.forwardX.setValueAtTime(orientScratch.fx, now);
      l.forwardY.setValueAtTime(orientScratch.fy, now);
      l.forwardZ.setValueAtTime(orientScratch.fz, now);
      l.upX.setValueAtTime(orientScratch.ux, now);
      l.upY.setValueAtTime(orientScratch.uy, now);
      l.upZ.setValueAtTime(orientScratch.uz, now);
    } else if (typeof l.setOrientation === 'function') {
      l.setOrientation(
        orientScratch.fx, orientScratch.fy, orientScratch.fz,
        orientScratch.ux, orientScratch.uy, orientScratch.uz
      );
    }
  }

  function tone(freq, endFreq, duration, type = 'sine', peak = 0.14, delay = 0, lowpassHz = 0, sendToReverb = false) {
    const c = ready();
    if (!c || !master) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    const attack = Math.min(0.004, duration * 0.2);
    const boostedPeak = Math.min(1.1, peak * 1.45);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(boostedPeak, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    if (lowpassHz > 0) {
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpassHz;
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(activeSpatialDest ?? master);
    if (!activeSpatialDest && sendToReverb && reverbBus) gain.connect(reverbBus);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noiseBurst(duration, freq = 1800, q = 1.4, peak = 0.16, delay = 0, sendToReverb = false) {
    const c = ready();
    if (!c || !master) return;
    const now = c.currentTime + delay;
    const len = Math.max(128, Math.floor(c.sampleRate * duration));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.65));
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = c.createGain();
    const boostedPeak = Math.min(1.4, peak * 2.1);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(boostedPeak, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(activeSpatialDest ?? master);
    if (!activeSpatialDest && sendToReverb && reverbBus) gain.connect(reverbBus);
    src.start(now);
  }

  function filteredNoiseSweep(duration, startHz, endHz, q = 2.0, peak = 0.14, delay = 0, sendToReverb = false, filterType = 'bandpass') {
    const c = ready();
    if (!c || !master) return;
    const dur = Math.max(0.03, duration);
    const now = c.currentTime + delay;
    const len = Math.max(128, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = 0.35 + 0.65 * Math.sin(Math.PI * (i / Math.max(1, len - 1)));
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(20, startHz), now);
    if (endHz && endHz !== startHz) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), now + dur);
    }
    const gain = c.createGain();
    const boostedPeak = Math.min(1.5, peak * 2.3);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(boostedPeak, now + Math.min(0.015, dur * 0.25));
    gain.gain.setValueAtTime(boostedPeak, now + dur * 0.42);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(activeSpatialDest ?? master);
    if (!activeSpatialDest && sendToReverb && reverbBus) gain.connect(reverbBus);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  function click() {
    noiseBurst(0.004, 3600, 2.0, 0.24);
    tone(165, 68, 0.016, 'sine', 0.22);
  }

  function tick() {
    const c = ready();
    if (!c) return;
    if (lastTickTime >= 0 && c.currentTime - lastTickTime < 0.055) return;
    lastTickTime = c.currentTime;
    noiseBurst(0.003, 2800, 2.4, 0.14);
    tone(1000, 1000, 0.014, 'sine', 0.10);
  }

  function telemetryBurst() {
    for (let i = 0; i < 3; i++) {
      const d = i * 0.038;
      noiseBurst(0.003, 3000, 2.2, 0.10, d);
      tone(1200, 1200, 0.014, 'sine', 0.11, d);
    }
  }

  function powerOn() {
    noiseBurst(0.006, 2400, 1.5, 0.24);
    tone(140, 55, 0.028, 'sine', 0.20);
    tone(110, 60, 0.24, 'sine', 0.24, 0.015);
    tone(1000, 1000, 0.045, 'sine', 0.12, 0.14);
  }

  function glitch() {
    noiseBurst(0.075, 1900, 1.15, 0.18);
    tone(110, 42, 0.12, 'sine', 0.20);
  }

  function dock() {
    tone(64, 36, 0.32, 'sine', 0.30, 0, 0, true);
    noiseBurst(0.018, 950, 1.5, 0.22, 0.008, true);
    tone(800, 800, 0.040, 'sine', 0.14, 0.065, 0, true);
    tone(800, 800, 0.040, 'sine', 0.14, 0.140, 0, true);
  }

  function hatch(opening = true, pos = null, quiet = false) {
    withSpatialPosition(pos, () => {
      const gainScale = quiet ? 0.35 : 1.0;
      const stepSpacing = quiet ? 0.095 : 0.048;
      // Stage 1: metallic lever ratchet & bolt clunk
      for (let i = 0; i < 3; i++) {
        const d = i * stepSpacing;
        noiseBurst(quiet ? 0.004 : 0.005, (quiet ? 1600 : 2400) + i * 260, 2.2, 0.14 * gainScale, d, true);
        tone((quiet ? 1150 : 1650) + i * 200, quiet ? 820 : 1100, 0.018, 'triangle', 0.055 * gainScale, d, 0, true);
      }
      tone(opening ? 185 : 135, opening ? 68 : 50, quiet ? 0.10 : 0.14, 'triangle', 0.22 * gainScale, 0.02, 0, true);

      // Stage 2: compressed-air pneumatic seal hiss
      if (opening) {
        noiseBurst(0.014, quiet ? 1950 : 2900, 1.5, 0.16 * gainScale, 0.10, true);
        filteredNoiseSweep(quiet ? 0.72 : 0.42, quiet ? 2200 : 3600, quiet ? 950 : 1350, 1.7, 0.15 * gainScale, 0.12, true);
      } else {
        filteredNoiseSweep(quiet ? 0.62 : 0.34, 1150, quiet ? 1800 : 2700, 1.9, 0.12 * gainScale, 0.26, true);
      }

      // Stage 3: heavy bulkhead slide/hinge sweep & damped stop
      filteredNoiseSweep(quiet ? 1.25 : 0.52, opening ? 360 : 620, opening ? 640 : 320, 4.2, 0.11 * gainScale, 0.18, true);
      tone(opening ? 310 : 250, opening ? 230 : 175, quiet ? 0.45 : 0.28, 'triangle', 0.065 * gainScale, 0.18, 1200, true);
      if (!quiet) {
        tone(90, 38, 0.11, 'sine', 0.16, 0.64, 0, true);
        noiseBurst(0.018, 1450, 1.8, 0.11, 0.64, true);
      }
    });
  }

  function alarm() {
    tone(440, 440, 0.14, 'sawtooth', 0.18, 0, 1100, true);
    tone(440, 440, 0.14, 'sawtooth', 0.18, 0.20, 1100, true);
  }

  function trapSequence(trapType = 'ferrofluid-orb', pos = null) {
    if (!ready()) return;
    withSpatialPosition(pos, () => {
      const hit = TRAP_CUTSCENE_TIMING.TELEGRAPH_END;
    // Stage 1 (0.00 - 1.32 s): rising tension chirps / magnetic hum before impact
    if (trapType === 'ferrofluid-orb') {
      const bloomAt = TRAP_CUTSCENE_TIMING.FERRO_BLOOM_AT;
      tone(58, 165, Math.max(0.5, bloomAt - 0.10), 'sawtooth', 0.075, 0.05, 480, true);
      filteredNoiseSweep(Math.max(0.5, bloomAt - 0.15), 220, 940, 3.2, 0.06, 0.08, true);
      tone(1480, 1480, 0.05, 'sawtooth', 0.075, 0.0, 2200, true);
      tone(1820, 1820, 0.06, 'sawtooth', 0.085, 1.35, 2400, true);
      tone(2120, 2120, 0.06, 'sawtooth', 0.09, 2.75, 2600, true);
      // Loud acoustic transient triggers the ferrofluid bloom
      noiseBurst(0.022, 3200, 1.3, 0.26, bloomAt - 0.04, true);
      tone(195, 52, 0.14, 'triangle', 0.24, bloomAt - 0.04, 0, true);
    } else if (trapType === 'laser-grid') {
      tone(180, 1420, Math.max(0.5, hit - 0.05), 'sawtooth', 0.065, 0.04, 2400, true);
      noiseBurst(0.015, 2900, 2.2, 0.14, 0.12, true);
      tone(1960, 1960, 0.05, 'sine', 0.08, hit - 0.12, 0, true);
    } else if (trapType === 'cryo-vent') {
      noiseBurst(0.02, 1600, 2.0, 0.16, 0.05, true);
      filteredNoiseSweep(Math.max(0.5, hit - 0.08), 1800, 4600, 2.2, 0.12, 0.08, true);
      tone(260, 190, Math.max(0.5, hit - 0.1), 'sine', 0.055, 0.1, 0, true);
    } else if (trapType === 'gravity-well') {
      tone(38, 72, Math.max(0.5, hit - 0.05), 'sine', 0.16, 0.04, 0, true);
      tone(76, 144, Math.max(0.5, hit - 0.08), 'triangle', 0.06, 0.08, 420, true);
      filteredNoiseSweep(Math.max(0.5, hit - 0.1), 220, 640, 3.0, 0.06, 0.1, true);
    } else if (trapType === 'tesla-arc') {
      filteredNoiseSweep(0.45, 520, 1250, 3.0, 0.08, 0.05, true);
      tone(60, 120, Math.max(0.5, hit - 0.05), 'sawtooth', 0.08, 0.05, 380, true);
      for (const oz of [0.35, 0.72, 1.05]) {
        noiseBurst(0.018, 4200, 2.5, 0.12, oz, true);
      }
    } else if (trapType === 'sonic-shatter') {
      const dur = Math.max(0.5, hit - 0.04);
      tone(110, 880, dur, 'sine', 0.11, 0.04, 0, true);
      tone(113, 892, dur, 'sine', 0.09, 0.04, 0, true);
    } else if (trapType === 'wall-press') {
      for (const lockAt of [0.08, 0.34]) {
        tone(115, 42, 0.12, 'triangle', 0.20, lockAt, 0, true);
        noiseBurst(0.02, 1850, 1.8, 0.16, lockAt, true);
      }
      tone(85, 220, Math.max(0.5, hit - 0.1), 'sawtooth', 0.075, 0.12, 480, true);
      filteredNoiseSweep(Math.max(0.5, hit - 0.15), 420, 1300, 2.4, 0.08, 0.16, true);
    } else if (trapType === 'chain-hooks') {
      const volleyStart = TRAP_CUTSCENE_TIMING.HOOK_VOLLEY_START;
      for (const linkAt of [0.12, 0.42, 0.78, 1.18]) {
        noiseBurst(0.018, 3400 + linkAt * 500, 3.2, 0.09, linkAt, true);
        tone(1900 - linkAt * 220, 1100, 0.05, 'triangle', 0.04, linkAt, 0, true);
      }
      tone(54, 145, Math.max(0.5, volleyStart - 0.1), 'sawtooth', 0.065, 0.08, 460, true);
      noiseBurst(0.024, 2800, 2.0, 0.20, volleyStart - 0.04, true);
      tone(140, 48, 0.12, 'triangle', 0.18, volleyStart - 0.04, 0, true);
    } else if (trapType === 'pendulum-scythes') {
      const ropeStart = TRAP_CUTSCENE_TIMING.PENDULUM_ROPE_START;
      tone(120, 48, 0.35, 'triangle', 0.14, 0.05, 320, true);
      noiseBurst(0.03, 1800, 2.2, 0.11, 0.06, true);
      for (const [idx, off] of [0.00, 0.45, 0.95, 1.40].entries()) {
        const shootAt = ropeStart + off;
        filteredNoiseSweep(0.18, 2400, 920, 2.4, 0.10, shootAt, true);
        tone(160 - idx * 12, 58, 0.10, 'triangle', 0.16, shootAt + 0.35, 0, true);
        noiseBurst(0.018, 2200, 2.0, 0.14, shootAt + 0.35, true);
      }
    } else if (trapType === 'shrapnel-vortex') {
      const cutAt = TRAP_CUTSCENE_TIMING.VORTEX_CUT_AT;
      for (const latchAt of [0.06, 0.24, 0.44]) {
        noiseBurst(0.018, 2200, 2.1, 0.12, latchAt, true);
        tone(145, 72, 0.08, 'triangle', 0.10, latchAt, 380, true);
      }
      filteredNoiseSweep(Math.max(0.5, cutAt - 0.15), 220, 1450, 2.0, 0.16, 0.12, true);
      for (const [idx, impAt] of VORTEX_IMPALE_TIMES.entries()) {
        const chimeFreq = 3200 + (idx % 3) * 680;
        tone(chimeFreq, chimeFreq * 0.68, 0.10, 'sine', 0.10, impAt, 0, true);
        noiseBurst(0.022, 4200, 2.2, 0.14, impAt, true);
        tone(105, 42, 0.11, 'sine', 0.14, impAt + 0.03, 0, true);
      }
    } else if (trapType === 'needle-loom') {
      for (const [idx, baseFreq] of [440, 554, 659, 880].entries()) {
        const tAt = 0.08 + idx * 0.42;
        noiseBurst(0.012, 2900, 3.2, 0.09, tAt, true);
        tone(baseFreq, baseFreq * 1.35, 0.36, 'sine', 0.07, tAt, 0, true);
      }
    } else if (trapType === 'steam-autoclave') {
      for (const sealAt of [0.06, 0.28]) {
        tone(95, 38, 0.18, 'triangle', 0.16, sealAt, 240, true);
        noiseBurst(0.02, 1600, 1.9, 0.12, sealAt, true);
      }
      filteredNoiseSweep(Math.max(0.5, hit - 0.1), 650, 2600, 1.8, 0.11, 0.12, true);
    } else if (trapType === 'induction-furnace') {
      noiseBurst(0.025, 1900, 1.8, 0.18, 0.04, true);
      tone(92, 36, 0.16, 'triangle', 0.16, 0.04, 240, true);
      tone(60, 120, Math.max(0.5, hit - 0.08), 'sawtooth', 0.10, 0.08, 320, true);
      tone(120, 240, Math.max(0.5, hit - 0.08), 'triangle', 0.06, 0.10, 480, true);
    } else if (trapType === 'floor-maw') {
      for (const pinAt of [0.05, 0.24]) {
        tone(78, 42, 0.25, 'triangle', 0.18, pinAt, 240, true);
        noiseBurst(0.025, 1600, 1.8, 0.14, pinAt, true);
      }
      // Twin counter-rotating turbine spin-up + rising steel whine + intake air vortex
      const spinDur = Math.max(0.5, hit - 0.18);
      tone(42, 195, spinDur, 'sawtooth', 0.16, 0.18, 720, true);
      tone(54, 248, spinDur, 'sawtooth', 0.11, 0.18, 1100, true);
      tone(210, 940, spinDur, 'triangle', 0.08, 0.18, 2200, true);
      filteredNoiseSweep(Math.max(0.5, hit - 0.16), 260, 1850, 1.8, 0.16, 0.16, true);
      // Accelerating blade-chop air-slice pulses as the counter-auger reaches full RPM
      let pulseAt = 0.30;
      const pulseEnd = hit - 0.08;
      for (let i = 0; i < 12 && pulseAt < pulseEnd; i++) {
        const u = i / 11;
        noiseBurst(0.018, 2200 + u * 2000, 2.2, 0.11 + u * 0.07, pulseAt, true);
        tone(1200 + u * 1400, 980 + u * 900, 0.045, 'triangle', 0.045 + u * 0.03, pulseAt, 2800, true);
        pulseAt += 0.24 - u * 0.175;
      }
    } else if (trapType === 'flood-chamber') {
      const cutAt = TRAP_CUTSCENE_TIMING.FLOOD_CUT_AT;
      for (const slamAt of [0.06, 0.26]) {
        tone(84, 34, 0.22, 'triangle', 0.20, slamAt, 220, true);
        noiseBurst(0.032, 1400, 1.8, 0.16, slamAt, true);
      }
      // Corner waterfall pour starts at 0.38s -> muffled underwater pressure at 4.30s -> 5 panicked breath-bubble gasps
      filteredNoiseSweep(5.65, 1750, 480, 1.3, 0.22, 0.38, true);
      tone(58, 36, Math.max(0.5, cutAt - 4.30), 'sine', 0.16, 4.30, 140, true);
      filteredNoiseSweep(Math.max(0.5, cutAt - 4.30), 320, 150, 2.2, 0.14, 4.30, true);
      for (const [idx, gAt] of [4.55, 5.20, 5.85, 6.45, 7.05].entries()) {
        tone(320 + idx * 45, 760 + idx * 55, 0.11, 'sine', 0.10, gAt, 0, true);
        tone(420 + idx * 50, 920 + idx * 40, 0.09, 'sine', 0.08, gAt + 0.07, 0, true);
        noiseBurst(0.03, 620, 2.4, 0.09, gAt + 0.02, true);
      }
    } else if (trapType === 'sentinel-sphere') {
      const lungeAt = TRAP_CUTSCENE_TIMING.SPHERE_LUNGE_AT;
      const latchAt = TRAP_CUTSCENE_TIMING.SPHERE_LATCH_AT;
      // 4 sweeping Doppler metallic whines as the chrome sphere swoops around the chamber
      for (const [idx, sAt] of [0.10, 0.95, 1.80, 2.65].entries()) {
        const upSweep = (idx & 1) === 0;
        filteredNoiseSweep(0.75, upSweep ? 620 : 1420, upSweep ? 1380 : 680, 2.8, 0.11, sAt, true);
        tone(upSweep ? 420 : 780, upSweep ? 760 : 410, 0.72, 'sine', 0.055, sAt, 0, true);
      }
      // Prong deployment snap + screaming lunge whoosh straight at the forehead
      noiseBurst(0.018, 3800, 3.0, 0.18, 3.18, true);
      tone(2200, 2900, 0.09, 'triangle', 0.10, 3.18, 0, true);
      filteredNoiseSweep(Math.max(0.2, latchAt - lungeAt), 920, 2800, 2.0, 0.20, lungeAt, true);
    } else if (trapType === 'gamma-pulse') {
      const dropStart = TRAP_CUTSCENE_TIMING.GAMMA_DROP_START;
      const openAt = TRAP_CUTSCENE_TIMING.GAMMA_OPEN_AT;
      const flashAt = TRAP_CUTSCENE_TIMING.GAMMA_FLASH_AT;
      // 5 panicked footsteps sprinting into the corner
      for (const stepAt of [0.12, 0.34, 0.56, 0.78, 1.00]) {
        tone(95, 38, 0.09, 'sine', 0.16, stepAt, 0, true);
        noiseBurst(0.018, 920, 1.8, 0.10, stepAt, true);
      }
      // Heavy hydraulic core drop & bottom stop clunk
      filteredNoiseSweep(1.25, 1100, 320, 2.0, 0.18, dropStart, true);
      tone(68, 28, 0.28, 'triangle', 0.24, dropStart + 1.25, 200, true);
      noiseBurst(0.032, 1300, 1.6, 0.20, dropStart + 1.25, true);
      // Accelerating Geiger clicks + lead shutter crank-open
      for (const clickAt of [1.40, 1.68, 1.92, 2.12, 2.28, 2.42, 2.54, 2.64, 2.72, 2.80]) {
        noiseBurst(0.009, 4200, 3.8, 0.16, clickAt, true);
      }
      filteredNoiseSweep(Math.max(0.3, flashAt - openAt), 380, 1450, 2.2, 0.18, openAt, true);
      tone(72, 142, Math.max(0.3, flashAt - openAt), 'sawtooth', 0.14, openAt, 320, true);
    } else if (trapType === 'abyss-drop') {
      tone(58, 36, 1.8, 'sawtooth', 0.08, 0.10, 180, true);
      for (const boltAt of [0.15, 0.35, 0.55, 0.75]) {
        noiseBurst(0.022, 2600, 2.0, 0.22, boltAt, true);
        tone(145, 52, 0.14, 'triangle', 0.18, boltAt, 280, true);
      }
      // 9 staggered breakaway floor panels + deeper heavy hinge-snap on center floor hatch door (2.45s)
      for (const [idx, pAt] of [0.55, 0.80, 1.05, 1.30, 1.55, 1.80, 2.05, 2.25, 2.45].entries()) {
        const isHatch = idx === 8;
        noiseBurst(isHatch ? 0.045 : 0.024, isHatch ? 1200 : 1850, 1.8, isHatch ? 0.26 : 0.15, pAt, true);
        tone(isHatch ? 110 : 140 - idx * 6, isHatch ? 30 : 42, isHatch ? 0.32 : 0.16, 'triangle', isHatch ? 0.24 : 0.13, pAt, 320, true);
      }
    } else if (trapType === 'sentry-turrets') {
      // Heavy ceiling bay unlatch + hydraulic drop + dual servo whirs + 3 escalating target-lock beeps + bolt chamber KA-CHUNK
      tone(92, 34, 0.26, 'triangle', 0.22, 0.02, 260, true);
      noiseBurst(0.032, 1650, 1.8, 0.18, 0.02, true);
      filteredNoiseSweep(0.45, 520, 1180, 2.2, 0.12, 0.08, true);
      tone(520, 740, 0.55, 'sine', 0.08, 0.22, 0, true);
      tone(1620, 1620, 0.07, 'sine', 0.12, 0.78, 0, true);
      tone(1840, 1840, 0.07, 'sine', 0.13, 1.04, 0, true);
      tone(2120, 2120, 0.10, 'sine', 0.15, Math.max(0.1, hit - 0.28), 0, true);
      tone(140, 48, 0.09, 'sawtooth', 0.20, Math.max(0.1, hit - 0.14), 480, true);
      noiseBurst(0.022, 2100, 1.6, 0.22, Math.max(0.1, hit - 0.14), true);
    } else if (trapType === 'vacuum-breach') {
      // Iris shutter unlatch + hurricane intake wind roar
      tone(120, 48, 0.22, 'triangle', 0.22, 0.04, 280, true);
      noiseBurst(0.032, 1800, 1.8, 0.20, 0.04, true);
      filteredNoiseSweep(Math.max(0.8, hit), 420, 1950, 1.4, 0.26, 0.08, true);
    } else if (trapType === 'iron-maiden') {
      // Floor-seam warning unlatch + steam hiss + heavy iron rise
      tone(155, 62, 0.18, 'triangle', 0.24, 0.02, 320, true);
      noiseBurst(0.036, 1850, 1.5, 0.22, 0.02, true);
      filteredNoiseSweep(0.45, 2200, 980, 1.6, 0.16, 0.05, true);
      tone(68, 42, 0.90, 'sawtooth', 0.18, 0.35, 220, true);
      filteredNoiseSweep(0.90, 280, 620, 1.8, 0.20, 0.35, true);
    } else if (trapType === 'locust-swarm') {
      // Four louver vents hiss open + rising frantic metallic chittering
      noiseBurst(0.045, 2400, 1.6, 0.20, 0.02, true);
      filteredNoiseSweep(Math.max(0.8, hit), 1200, 4200, 2.4, 0.18, 0.08, true);
      for (let c = 0; c < 10; c++) {
        tone(2200 + (c % 4) * 480, 1800, 0.032, 'square', 0.065, 0.25 + c * 0.12, 0, true);
      }
    } else if (trapType === 'mangle-rollers') {
      // Ceiling chain whip & wrist shackle clack + 6 ratcheting hoist winch clicks + hatch drop + hydraulic grinder lift
      noiseBurst(0.032, 2600, 2.2, 0.24, 0.04, true);
      tone(980, 340, 0.12, 'triangle', 0.22, 0.18, 0, true);
      for (let r = 0; r < 6; r++) {
        const at = 0.55 + r * 0.18;
        noiseBurst(0.018, 2100 + r * 90, 2.6, 0.18, at, true);
        tone(340 + r * 24, 180, 0.05, 'square', 0.10, at, 0, true);
      }
      const hatchDropAt = TRAP_CUTSCENE_TIMING.MANGLE_HATCH_DROP_AT;
      tone(120, 34, 0.34, 'triangle', 0.32, hatchDropAt, 280, true);
      noiseBurst(0.045, 1450, 1.4, 0.28, hatchDropAt, true);
      tone(58, 92, 0.55, 'sawtooth', 0.20, hatchDropAt + 0.35, 220, true);
      filteredNoiseSweep(0.55, 280, 720, 1.8, 0.18, hatchDropAt + 0.35, true);
    } else if (trapType === 'kinetic-railgun') {
      // Twin-rail capacitor whine screaming upward in pitch
      tone(180, 2650, Math.max(0.9, hit), 'sine', 0.20, 0.04, 0, true);
      tone(90, 1320, Math.max(0.9, hit), 'sawtooth', 0.10, 0.04, 800, true);
      noiseBurst(0.024, 3200, 2.2, 0.14, 0.15, true);
    } else if (trapType === 'centrifuge-room') {
      // Massive floor bearing unlock + 4 staggered steel barrel stave lock-in clanks + rising turbine spin rumble
      tone(48, 145, Math.max(1.0, hit), 'sawtooth', 0.20, 0.02, 260, true);
      filteredNoiseSweep(Math.max(1.0, hit), 220, 1420, 1.6, 0.20, 0.06, true);
      for (let s = 0; s < 4; s++) {
        const at = 0.18 + s * 0.20;
        noiseBurst(0.036, 1180 + s * 110, 1.8, 0.26, at, true);
        tone(145 - s * 10, 52, 0.16, 'triangle', 0.26, at, 320, true);
      }
    } else if (trapType === 'hemorrhage-dart') {
      const strikeAt = TRAP_CUTSCENE_TIMING.DART_STRIKE_AT;
      const pullAt = TRAP_CUTSCENE_TIMING.DART_PULL_AT;
      // Loud initial hazard chirp + compressed-air dart fire + chest thump
      tone(1950, 1950, 0.09, 'square', 0.22, 0.02, 0, true);
      noiseBurst(0.018, 3600, 2.6, 0.18, 0.12, true);
      filteredNoiseSweep(0.32, 3400, 1200, 2.4, 0.16, 0.12, true);
      tone(135, 48, 0.11, 'triangle', 0.20, strikeAt, 240, true);
      // Wet squelch pull-out + pressurized glass ampoule hiss
      tone(280, 95, 0.16, 'sine', 0.14, pullAt, 0, true);
      noiseBurst(0.045, 920, 1.5, 0.16, pullAt + 0.02, true);
      filteredNoiseSweep(0.55, 1600, 2900, 2.6, 0.10, pullAt + 0.14, true);
    } else if (trapType === 'flamethrower') {
      // Heavy overhead bulkhead port unlatch + low hydraulic barrel groan + steel lock-in + warm pilot snaps
      tone(82, 28, 0.26, 'sine', 0.28, 0.0, 0, true);
      noiseBurst(0.035, 980, 1.4, 0.22, 0.01, true);
      tone(68, 96, 0.62, 'sawtooth', 0.11, 0.16, 280, true);
      filteredNoiseSweep(0.62, 520, 960, 2.0, 0.14, 0.18, true);
      tone(118, 38, 0.18, 'triangle', 0.24, 0.78, 420, true);
      noiseBurst(0.03, 1250, 1.6, 0.20, 0.78, true);
      tone(48, 78, 0.85, 'sine', 0.16, 0.82, 180, true);
      filteredNoiseSweep(0.86, 360, 1150, 1.8, 0.16, 0.82, true);
      for (const snapAt of [1.02, 1.28, 1.52]) {
        tone(240, 110, 0.045, 'triangle', 0.15, snapAt, 900, true);
        noiseBurst(0.022, 1350, 2.0, 0.16, snapAt, true);
      }
    } else if (trapType === 'acid-spray') {
      // Heavy brass manifold release + beating liquid-tank resonance + warm caustic overpressure & gurgles
      tone(92, 34, 0.24, 'sine', 0.26, 0.0, 0, true);
      noiseBurst(0.032, 1100, 1.5, 0.20, 0.02, true);
      tone(96, 158, 0.72, 'triangle', 0.12, 0.18, 460, true);
      tone(101, 166, 0.72, 'sine', 0.10, 0.18, 460, true);
      filteredNoiseSweep(0.65, 420, 1180, 2.2, 0.14, 0.20, true);
      tone(130, 44, 0.16, 'triangle', 0.22, 0.76, 480, true);
      filteredNoiseSweep(0.92, 620, 1650, 2.0, 0.16, 0.80, true);
      for (const [idx, blopAt] of [1.00, 1.22, 1.44, 1.62].entries()) {
        tone(260 + idx * 35, 160, 0.075, 'sine', 0.12, blopAt, 780, true);
        noiseBurst(0.018, 1250, 2.2, 0.09, blopAt + 0.01, true);
      }
    } else {
      tone(1420, 1420, 0.055, 'sawtooth', 0.08, 0.0, 2200, true);
      tone(1620, 1620, 0.055, 'sawtooth', 0.085, 0.24, 2300, true);
      tone(1880, 1880, 0.065, 'sawtooth', 0.095, 0.52, 2400, true);
      noiseBurst(0.014, 2600, 2.2, 0.18, 0.14, true);
      tone(110, 48, 0.10, 'triangle', 0.22, 0.14, 0, true);
      tone(210, 560, Math.max(0.5, hit - 0.16), 'triangle', 0.075, 0.15, 1400, true);
      filteredNoiseSweep(Math.max(0.5, hit - 0.22), 620, 2100, 2.8, 0.065, 0.18, true);
    }

    // Stage 2 (hit = 1.35 s+): bespoke trap engagement
    if (trapType === 'ferrofluid-orb') {
      const bloomAt = TRAP_CUTSCENE_TIMING.FERRO_BLOOM_AT;
      tone(58, 22, 0.62, 'sine', 0.34, bloomAt, 0, true);
      filteredNoiseSweep(0.38, 2800, 1300, 3.2, 0.20, bloomAt, true);
      filteredNoiseSweep(0.40, 3600, 1800, 3.6, 0.18, bloomAt + 0.12, true);
      filteredNoiseSweep(0.44, 2100, 920, 2.9, 0.17, bloomAt + 0.26, true);
      filteredNoiseSweep(0.42, 4100, 1600, 3.8, 0.14, bloomAt + 0.40, true);
      tone(1180, 480, 0.56, 'sawtooth', 0.09, bloomAt + 0.04, 2600, true);

      // Wet arterial splatter leaks during impaled hold + heavy body slump thud once spikes retract
      const retStart = TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START;
      for (const sprayOff of [0.35, 0.85, 1.45]) {
        filteredNoiseSweep(0.28, 2200, 680, 1.8, 0.14, bloomAt + sprayOff, true);
      }
      tone(76, 26, 0.22, 'sine', 0.24, retStart + 0.58, 0, true);
      noiseBurst(0.028, 1250, 1.8, 0.14, retStart + 0.58, true);

      // Stage 4 (FERRO_RETRACT_START s+): brisk magnetic spike withdrawal right as the body collapses
      tone(125, 48, 0.90, 'triangle', 0.10, retStart, 360, true);
      filteredNoiseSweep(0.80, 1450, 320, 2.8, 0.11, retStart + 0.04, true);
      return;
    } else if (trapType === 'laser-grid') {
      const p2Start = TRAP_CUTSCENE_TIMING.LASER_PASS2_START;
      const collapseAt = TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT;
      // Pass 1: top-to-bottom horizontal plasma slice
      tone(76, 34, 0.30, 'sine', 0.24, hit, 0, true);
      tone(120, 240, 1.20, 'sawtooth', 0.16, hit, 950, true);
      filteredNoiseSweep(1.20, 3200, 1400, 2.8, 0.16, hit, true);
      // Pass 2: front-to-back vertical plasma slice
      tone(160, 300, 1.20, 'sawtooth', 0.16, hit + p2Start, 1050, true);
      filteredNoiseSweep(1.20, 2900, 1250, 3.0, 0.16, hit + p2Start, true);
      // Wet gory slab collapse thuds after eerie intact pause
      for (const slideOff of [0.08, 0.26, 0.46, 0.68]) {
        tone(76, 26, 0.14, 'sine', 0.16, hit + collapseAt + slideOff, 0, true);
        noiseBurst(0.024, 1150, 1.6, 0.12, hit + collapseAt + slideOff, true);
      }
      filteredNoiseSweep(1.8, 1800, 680, 2.0, 0.06, hit + collapseAt + 0.12, true);
      return;
    } else if (trapType === 'cryo-vent') {
      tone(68, 28, 0.45, 'sine', 0.26, hit, 0, true);
      filteredNoiseSweep(1.65, 5200, 900, 1.5, 0.22, hit, true);
      for (const crackOff of [0.25, 0.52, 0.82]) {
        noiseBurst(0.025, 3600, 3.2, 0.09, hit + crackOff, true);
        tone(2200, 1650, 0.06, 'sine', 0.04, hit + crackOff, 0, true);
      }
      for (const [idx, shatterOff] of [1.15, 1.23, 1.37, 1.53].entries()) {
        const shatterAt = hit + shatterOff;
        tone(2600 + idx * 450, 1800, 0.09, 'triangle', 0.075, shatterAt, 0, true);
        noiseBurst(0.032, 3400 + idx * 250, 2.2, 0.14, shatterAt, true);
      }
      filteredNoiseSweep(2.4, 3200, 1400, 1.8, 0.045, hit + 1.35, true);
      return;
    } else if (trapType === 'gravity-well') {
      tone(42, 130, 0.48, 'sine', 0.30, hit, 0, true);
      filteredNoiseSweep(0.45, 260, 1200, 2.2, 0.16, hit, true);
      tone(88, 28, 0.32, 'sine', 0.34, hit + 0.46, 0, true);
      noiseBurst(0.035, 1650, 1.8, 0.24, hit + 0.46, true);
      tone(54, 48, 0.52, 'sawtooth', 0.08, hit + 0.50, 240, true);
      tone(120, 30, 0.35, 'triangle', 0.22, hit + 1.05, 0, true);
      filteredNoiseSweep(0.62, 900, 240, 2.0, 0.14, hit + 1.08, true);
      tone(64, 22, 0.36, 'sine', 0.34, hit + 1.80, 0, true);
      noiseBurst(0.032, 1300, 1.6, 0.20, hit + 1.80, true);
      return;
    } else if (trapType === 'tesla-arc') {
      noiseBurst(0.04, 3800, 1.2, 0.30, hit, true);
      tone(70, 26, 0.35, 'sine', 0.28, hit, 0, true);
      tone(120, 118, 1.75, 'sawtooth', 0.15, hit, 1400, true);
      tone(240, 232, 1.70, 'sawtooth', 0.09, hit + 0.02, 2200, true);
      for (const cOff of [0.18, 0.42, 0.68, 0.96, 1.28]) {
        noiseBurst(0.032, 3400, 1.8, 0.16, hit + cOff, true);
      }
    } else if (trapType === 'sonic-shatter') {
      const ex = TRAP_CUTSCENE_TIMING.SONIC_EXPLODE_AT;
      tone(880, 1760, ex, 'sine', 0.14, hit, 0, true);
      tone(886, 1774, ex, 'triangle', 0.09, hit, 2600, true);
      tone(52, 24, ex, 'sine', 0.28, hit, 0, true);
      // Cranial rupture sub-boom + wet gore burst + glass shatter + tumbling giblet splats
      tone(72, 20, 0.55, 'sine', 0.38, hit + ex, 0, true);
      noiseBurst(0.065, 1650, 1.0, 0.34, hit + ex, true);
      noiseBurst(0.05, 3400, 1.0, 0.28, hit + ex, true);
      filteredNoiseSweep(0.75, 4200, 1200, 1.4, 0.18, hit + ex + 0.01, true);
      for (const splatOff of [0.13, 0.27, 0.43, 0.61]) {
        tone(520 - (ex + splatOff) * 180, 180, 0.075, 'sine', 0.09, hit + ex + splatOff, 0, true);
        noiseBurst(0.028, 1250, 1.6, 0.12, hit + ex + splatOff, true);
      }
      for (const [idx, shardOff] of [0, 0.12, 0.28, 0.48, 0.72].entries()) {
        const shardAt = hit + ex + shardOff;
        tone(3200 + idx * 380, 2100, 0.08, 'sine', 0.055, shardAt, 0, true);
        noiseBurst(0.02, 4200, 2.4, 0.08, shardAt, true);
      }
    } else if (trapType === 'wall-press') {
      filteredNoiseSweep(1.75, 580, 1450, 2.8, 0.18, hit, true);
      tone(52, 42, 1.75, 'sawtooth', 0.16, hit, 260, true);
      tone(68, 22, 0.42, 'sine', 0.36, hit + 1.72, 0, true);
      noiseBurst(0.045, 1450, 1.4, 0.28, hit + 1.72, true);
      // Wet strawberry-jam crush splatter + pulp droplet bursts
      filteredNoiseSweep(0.42, 2600, 380, 1.3, 0.28, hit + 1.66, true);
      for (const splatOff of [1.74, 1.88, 2.02, 2.15]) {
        tone(380 - (splatOff - 1.66) * 280, 120, 0.08, 'sine', 0.09, hit + splatOff, 0, true);
        noiseBurst(0.026, 1300, 1.5, 0.14, hit + splatOff, true);
      }
      const retStart = TRAP_CUTSCENE_TIMING.PRESS_RETRACT_START;
      // Wet suction peel as the smeared press plates pull apart
      filteredNoiseSweep(0.65, 920, 2200, 2.2, 0.10, retStart + 0.05, true);
      tone(92, 54, 3.2, 'sawtooth', 0.07, retStart, 280, true);
      filteredNoiseSweep(3.2, 980, 420, 3.2, 0.06, retStart + 0.1, true);
      noiseBurst(0.02, 1400, 2.0, 0.10, retStart + 3.4, true);
      return;
    } else if (trapType === 'chain-hooks') {
      const volleyStart = TRAP_CUTSCENE_TIMING.HOOK_VOLLEY_START;
      const cutAt = TRAP_CUTSCENE_TIMING.HOOK_CUT_AT;
      const tearAt = TRAP_CUTSCENE_TIMING.HOOK_TEAR_AT;
      // 10 sequential chain-whip sweeps + barbed hook-latch impacts one by one in first person
      for (let i = 0; i < 10; i++) {
        const latchAt = volleyStart + i * 0.33;
        filteredNoiseSweep(0.24, 3800 - i * 110, 1450, 2.8, 0.11, latchAt, true);
        noiseBurst(0.024, 2900 - i * 80, 2.4, 0.17, latchAt + 0.14, true);
        tone(140 - i * 4, 48, 0.12, 'sine', 0.18, latchAt + 0.14, 0, true);
      }
      // Tense all-winch ratchets during the third-person taut shot
      for (const rOff of [0.08, 0.34, 0.60, 0.86, 1.10]) {
        noiseBurst(0.015, 2400, 3.0, 0.13, cutAt + rOff, true);
        tone(185, 95, 0.08, 'sawtooth', 0.10, cutAt + rOff, 420, true);
      }
      tone(64, 132, Math.max(0.4, tearAt - cutAt), 'sawtooth', 0.12, cutAt, 360, true);
      // Simultaneous tear-apart transient + metallic rip
      tone(72, 22, 0.62, 'sine', 0.36, tearAt, 0, true);
      noiseBurst(0.055, 1950, 1.2, 0.28, tearAt, true);
      filteredNoiseSweep(0.56, 2600, 680, 1.8, 0.20, tearAt + 0.02, true);
      // Scattered floor clatter of severed segments
      for (const [idx, clatterOff] of [0.65, 0.84, 1.06, 1.30].entries()) {
        const pitch = 1.0 - idx * 0.08;
        const clatterAt = tearAt + clatterOff;
        tone(92 * pitch, 34 * pitch, 0.11, 'sine', 0.15, clatterAt, 0, true);
        noiseBurst(0.018, 1450 * pitch, 1.9, 0.08, clatterAt + 0.005, true);
      }
      // Slow metallic chain reel-in
      const retStart = TRAP_CUTSCENE_TIMING.HOOK_RETRACT_START;
      tone(98, 52, 3.8, 'triangle', 0.065, retStart, 260, true);
      filteredNoiseSweep(3.6, 1650, 520, 3.0, 0.055, retStart + 0.08, true);
      return;
    } else if (trapType === 'pendulum-scythes') {
      const cutAt = TRAP_CUTSCENE_TIMING.PENDULUM_CUT_AT;
      const suspendEnd = TRAP_CUTSCENE_TIMING.PENDULUM_SUSPEND_END;
      const bisectAt = TRAP_CUTSCENE_TIMING.PENDULUM_BISECT_AT;
      // Winches hoist player horizontal and stretch limbs taut
      tone(68, 94, Math.max(0.4, suspendEnd - cutAt), 'sawtooth', 0.085, cutAt, 380, true);
      filteredNoiseSweep(Math.max(0.4, suspendEnd - cutAt), 420, 1100, 2.6, 0.08, cutAt + 0.04, true);
      // Descending pendulum passes (3.1 rad/s => nadir every 1.013s before bisectAt)
      for (const [idx, passAt] of [bisectAt - 3.04, bisectAt - 2.03, bisectAt - 1.01].entries()) {
        filteredNoiseSweep(0.38, 1500, 310, 1.8, 0.13 + idx * 0.02, passAt - 0.12, true);
        tone(1520 + idx * 140, 880, 0.26, 'triangle', 0.065 + idx * 0.015, passAt - 0.04, 2400, true);
        noiseBurst(0.012, 2600, 2.6, 0.07, passAt + 0.18, true);
      }
      // Bisection cleave + sub-bass impact + two halves pulled & dropped to floor
      filteredNoiseSweep(0.32, 3400, 520, 1.9, 0.22, bisectAt - 0.04, true);
      tone(1480, 420, 0.22, 'sawtooth', 0.14, bisectAt, 2600, true);
      tone(74, 24, 0.48, 'sine', 0.30, bisectAt, 0, true);
      noiseBurst(0.032, 1650, 1.8, 0.18, bisectAt, true);
      tone(96, 36, 0.14, 'sine', 0.16, bisectAt + 0.95, 0, true);
      tone(88, 32, 0.15, 'sine', 0.16, bisectAt + 1.06, 0, true);
      return;
    } else if (trapType === 'shrapnel-vortex') {
      const cutAt = TRAP_CUTSCENE_TIMING.VORTEX_CUT_AT;
      const impEndV = TRAP_CUTSCENE_TIMING.VORTEX_IMPACT_END;
      filteredNoiseSweep(Math.max(1.2, impEndV - cutAt), 1100, 2250, 1.5, 0.22, cutAt, true);
      filteredNoiseSweep(1.8, 2100, 420, 1.8, 0.14, impEndV, true);
      for (const [idx, shardOff] of [0.15, 0.52, 0.96, 1.45, 1.98, 2.42].entries()) {
        const chimeFreq = 3200 + (idx % 3) * 680;
        tone(chimeFreq, chimeFreq * 0.72, 0.09, 'sine', 0.08, cutAt + shardOff, 0, true);
        noiseBurst(0.02, 4200, 2.4, 0.11, cutAt + shardOff, true);
      }
      for (const scatterOff of [0.35, 0.65, 0.95, 1.25]) {
        tone(4400 - scatterOff * 900, 2600, 0.06, 'sine', 0.045, impEndV + scatterOff, 0, true);
      }
      return;
    } else if (trapType === 'needle-loom') {
      const swingAt = TRAP_CUTSCENE_TIMING.LOOM_SWING_AT;
      const foldAt = TRAP_CUTSCENE_TIMING.LOOM_FOLD_START;
      const collapseAt = TRAP_CUTSCENE_TIMING.LOOM_COLLAPSE_AT;
      // Ceiling latch release on look-up + overhead fulcrum swing & 0.55s piano-wire air-slice sweep
      noiseBurst(0.024, 1850, 2.2, 0.18, swingAt, true);
      tone(175, 86, 0.55, 'sawtooth', 0.12, swingAt + 0.02, 1300, true);
      filteredNoiseSweep(0.55, 4200, 1450, 3.2, 0.22, swingAt + 0.02, true);
      // Vertical stop clank + mechanical accordion folding ratchets + eerie high wire ping
      tone(86, 30, 0.16, 'sine', 0.20, foldAt, 0, true);
      noiseBurst(0.028, 1550, 1.8, 0.18, foldAt, true);
      for (const rOff of [0.05, 0.25, 0.45, 0.65, 0.85]) {
        noiseBurst(0.015, 2200, 2.8, 0.11, foldAt + rOff, true);
        tone(195, 110, 0.07, 'triangle', 0.08, foldAt + rOff, 420, true);
      }
      tone(1760, 1735, 1.85, 'sine', 0.085, swingAt + 0.42, 0, true);
      tone(2349, 2310, 1.75, 'triangle', 0.055, swingAt + 0.46, 0, true);
      // Dramatic collapse after intact pause: wet shearing tear + cascading piece thuds on floor hatch
      filteredNoiseSweep(0.48, 1700, 420, 1.5, 0.17, collapseAt, true);
      for (const [idx, clatterOff] of [0.06, 0.26, 0.48, 0.72, 0.98].entries()) {
        const pitch = 1.0 - idx * 0.07;
        const thudAt = collapseAt + clatterOff;
        tone(88 * pitch, 26 * pitch, 0.14, 'sine', 0.16, thudAt, 0, true);
        noiseBurst(0.018, 1350 * pitch, 1.9, 0.09, thudAt + 0.005, true);
      }
      return;
    } else if (trapType === 'steam-autoclave') {
      // Heavy bell drop (0.65s->1.55s) + hydraulic clamp thud at 1.55s, inner-bell pressurized steam roar, and relief-valve lift
      filteredNoiseSweep(0.90, 1400, 420, 1.8, 0.14, 0.65, true);
      tone(68, 28, 0.24, 'sine', 0.26, 1.55, 0, true);
      noiseBurst(0.035, 1350, 1.8, 0.20, 1.55, true);
      filteredNoiseSweep(2.8, 2800, 950, 1.2, 0.26, hit, true);
      tone(110, 62, 1.6, 'sawtooth', 0.09, hit, 280, true);
      filteredNoiseSweep(1.9, 3800, 1800, 3.8, 0.12, hit + 2.7, true);
      tone(95, 165, 1.4, 'triangle', 0.08, hit + 2.9, 480, true);
      return;
    } else if (trapType === 'induction-furnace') {
      // Descending helical coil hum + snapping induction sparks + 60/120 Hz roar + cooling pings & lift
      tone(92, 120, Math.max(0.4, hit - 0.35), 'triangle', 0.09, 0.30, 380, true);
      tone(120, 122, 2.8, 'sawtooth', 0.20, hit, 520, true);
      tone(240, 244, 2.8, 'triangle', 0.12, hit, 840, true);
      filteredNoiseSweep(2.4, 1800, 620, 2.2, 0.12, hit + 0.15, true);
      for (const sparkOff of [0.15, 0.42, 0.72, 1.05, 1.40, 1.80, 2.20]) {
        noiseBurst(0.020, 3800, 2.6, 0.10, hit + sparkOff, true);
      }
      tone(110, 180, 1.4, 'triangle', 0.07, hit + 3.0, 420, true);
      for (const pingOff of [3.0, 3.35, 3.7, 4.1]) {
        tone(1480 - (pingOff - 3.0) * 260, 1180, 0.14, 'sine', 0.05, hit + pingOff, 0, true);
      }
      return;
    } else if (trapType === 'floor-maw') {
      // Hydraulic plunge at full RPM with screaming steel counter-rotating blades
      tone(195, 165, 0.45, 'sawtooth', 0.18, hit, 920, true);
      tone(248, 212, 0.45, 'sawtooth', 0.13, hit, 1300, true);
      tone(1680, 2450, 0.44, 'triangle', 0.10, hit + 0.02, 3200, true);
      tone(980, 1420, 0.44, 'sawtooth', 0.08, hit + 0.02, 2400, true);
      filteredNoiseSweep(0.48, 2600, 520, 1.5, 0.24, hit, true);
      // Contact impact + wet visceral shred crunch
      tone(74, 22, 0.44, 'sine', 0.34, hit + 0.42, 0, true);
      noiseBurst(0.055, 2400, 1.3, 0.30, hit + 0.42, true);
      filteredNoiseSweep(0.38, 2800, 460, 1.2, 0.28, hit + 0.42, true);
      // Sustained dissonant counter-rotating blade roar & terrifying metallic shriek harmonics
      tone(168, 132, 2.0, 'sawtooth', 0.19, hit + 0.45, 760, true);
      tone(216, 170, 2.0, 'sawtooth', 0.13, hit + 0.45, 1180, true);
      tone(1920, 1340, 1.9, 'triangle', 0.085, hit + 0.45, 2900, true);
      tone(2580, 1820, 1.85, 'triangle', 0.065, hit + 0.48, 3400, true);
      filteredNoiseSweep(2.0, 2500, 680, 1.7, 0.22, hit + 0.45, true);
      // Rapid steel-blade chop & spark bursts during shred
      for (let i = 0; i < 11; i++) {
        const bOff = 0.45 + i * 0.185;
        noiseBurst(0.022, 3400 + (i % 3) * 420, 2.3, 0.13, hit + bOff, true);
        tone(1480 + (i % 2) * 320, 820, 0.055, 'sawtooth', 0.055, hit + bOff, 2600, true);
      }
      // Scattered severed-piece floor thuds
      for (const [idx, thudOff] of [0.95, 1.18, 1.42, 1.68].entries()) {
        const pitch = 1.0 - idx * 0.07;
        tone(88 * pitch, 28 * pitch, 0.12, 'sine', 0.14, hit + thudOff, 0, true);
        noiseBurst(0.018, 1300 * pitch, 2.0, 0.08, hit + thudOff + 0.005, true);
      }
      // Aftermath twin-motor spin-down, descending blade whistle & final overhead iris lock
      tone(132, 34, 1.8, 'sawtooth', 0.14, hit + 2.50, 520, true);
      tone(170, 44, 1.8, 'sawtooth', 0.09, hit + 2.50, 740, true);
      tone(1600, 260, 1.7, 'triangle', 0.065, hit + 2.50, 2200, true);
      filteredNoiseSweep(1.5, 920, 280, 2.0, 0.11, hit + 2.65, true);
      tone(84, 34, 0.32, 'triangle', 0.18, hit + 4.25, 220, true);
      noiseBurst(0.028, 1300, 1.8, 0.15, hit + 4.25, true);
      return;
    } else if (trapType === 'flood-chamber') {
      const cutAt = TRAP_CUTSCENE_TIMING.FLOOD_CUT_AT;
      const drainStart = TRAP_CUTSCENE_TIMING.FLOOD_DRAIN_START;
      const drainEnd = TRAP_CUTSCENE_TIMING.FLOOD_DRAIN_END;
      // Eerie muffled underwater dead-fish float ambience with fading exhale bloops
      filteredNoiseSweep(Math.max(0.4, drainStart - cutAt), 340, 180, 2.2, 0.15, cutAt, true);
      tone(52, 34, Math.max(0.4, drainStart - cutAt), 'sine', 0.14, cutAt, 120, true);
      for (const bOff of [0.35, 0.92, 1.48]) {
        tone(340 + bOff * 40, 680, 0.09, 'sine', 0.06, cutAt + bOff, 0, true);
      }
      // Deep whirlpool drain suction, soft wet corpse settle near end of drain, and quiet dripping aftermath
      filteredNoiseSweep(Math.max(0.5, drainEnd - drainStart), 480, 180, 1.8, 0.22, drainStart, true);
      tone(72, 26, 0.34, 'sine', 0.20, drainEnd - 0.35, 0, true);
      noiseBurst(0.04, 1100, 1.5, 0.14, drainEnd - 0.35, true);
      for (const dOff of [0.25, 0.85, 1.55]) {
        tone(1120 - dOff * 120, 640, 0.06, 'sine', 0.04, drainEnd + dOff, 0, true);
      }
      return;
    } else if (trapType === 'sentinel-sphere') {
      const latchAt = TRAP_CUTSCENE_TIMING.SPHERE_LATCH_AT;
      const detachAt = TRAP_CUTSCENE_TIMING.SPHERE_DETACH_AT;
      const drillDur = Math.max(0.6, detachAt - latchAt);
      // Skull-latch impact + high-RPM cranial drill roar + arterial exhaust spray hiss + detach hover
      tone(98, 32, 0.20, 'triangle', 0.26, latchAt, 240, true);
      noiseBurst(0.028, 2400, 1.9, 0.22, latchAt, true);
      tone(280, 440, drillDur, 'sawtooth', 0.16, latchAt + 0.02, 1200, true);
      tone(860, 1320, drillDur, 'triangle', 0.10, latchAt + 0.02, 2200, true);
      filteredNoiseSweep(Math.max(0.5, drillDur - 0.20), 2400, 920, 2.0, 0.18, latchAt + 0.20, true);
      filteredNoiseSweep(1.4, 920, 540, 2.6, 0.08, detachAt, true);
      return;
    } else if (trapType === 'gamma-pulse') {
      const flashAt = TRAP_CUTSCENE_TIMING.GAMMA_FLASH_AT;
      const coolStart = TRAP_CUTSCENE_TIMING.GAMMA_COOL_START;
      const burnDur = Math.max(0.8, coolStart - flashAt);
      // Blinding Cherenkov flash boom + searing ionization hiss + sustained reactor hum
      tone(64, 20, 0.48, 'sine', 0.38, flashAt, 0, true);
      filteredNoiseSweep(burnDur, 5200, 2200, 1.3, 0.24, flashAt, true);
      tone(180, 184, burnDur, 'sine', 0.16, flashAt, 0, true);
      tone(360, 368, burnDur, 'triangle', 0.10, flashAt, 900, true);
      // Dry skeleton bone clatter on corner floor
      for (const [idx, bAt] of [3.40, 3.58, 3.76, 3.95].entries()) {
        tone(680 - idx * 75, 290, 0.065, 'triangle', 0.11, bAt, 1800, true);
        noiseBurst(0.015, 2400, 2.4, 0.10, bAt, true);
      }
      // Lead shutters seal closed
      tone(74, 42, 0.30, 'triangle', 0.18, coolStart, 200, true);
      noiseBurst(0.028, 1500, 1.8, 0.14, coolStart, true);
      return;
    } else if (trapType === 'abyss-drop') {
      const plummetAt = TRAP_CUTSCENE_TIMING.ABYSS_PLUMMET_AT;
      const resealStart = TRAP_CUTSCENE_TIMING.ABYSS_RESEAL_START;
      // Wile E. Coyote descending plummet whistle + rushing bottomless-shaft wind
      tone(1420, 145, 1.55, 'sine', 0.14, plummetAt, 0, true);
      filteredNoiseSweep(2.2, 420, 1500, 1.4, 0.22, plummetAt, true);
      filteredNoiseSweep(1.2, 1500, 220, 1.8, 0.10, plummetAt + 1.55, true);
      // 9 staggered reverse-lock mechanical clunks as center hatch and slabs fly back into place
      for (let revIdx = 0; revIdx < 9; revIdx++) {
        const at = resealStart + revIdx * 0.22 + 0.80;
        const baseFreq = 92 + revIdx * 10;
        tone(baseFreq, baseFreq * 0.52, 0.14, 'triangle', 0.15, at, 260, true);
        noiseBurst(0.020, 1150 + revIdx * 80, 1.8, 0.11, at, true);
      }
      // Heavy final 4-bolt lock thud sealing the room
      tone(88, 32, 0.30, 'triangle', 0.22, resealStart + 2.62, 220, true);
      noiseBurst(0.032, 1300, 1.5, 0.18, resealStart + 2.62, true);
      return;
    } else if (trapType === 'sentry-turrets') {
      // 26 thunderous alternating .50-cal autocannon shots + wet meat-impact thwacks + brass casing clinks + barrel hiss
      const barrageDur = Math.max(1.2, TRAP_CUTSCENE_TIMING.TURRET_STOP_AT - TRAP_CUTSCENE_TIMING.TURRET_FIRE_START);
      const shotCount = 26;
      for (let shot = 0; shot < shotCount; shot++) {
        const at = hit + (shot / shotCount) * barrageDur * 0.96;
        const alt = (shot % 2 === 0) ? 1.0 : 0.92;
        tone(105 * alt, 24, 0.15, 'sine', 0.34, at, 0, true);
        noiseBurst(0.036, 2350 * alt, 1.15, 0.30, at, true);
        filteredNoiseSweep(0.16, 1950, 380, 1.6, 0.18, at + 0.01, true);
        // Wet meat-impact thwack
        tone(210 * alt, 68, 0.065, 'triangle', 0.13, at + 0.018, 420, true);
        noiseBurst(0.018, 720, 1.6, 0.11, at + 0.02, true);
      }
      for (let clink = 0; clink < 16; clink++) {
        const at = hit + 0.45 + (clink / 16) * (barrageDur + 0.35);
        const f = 3600 + ((clink * 317) % 1200);
        tone(f, f * 0.84, 0.048, 'sine', 0.055, at, 0, true);
      }
      filteredNoiseSweep(1.35, 2200, 620, 1.8, 0.075, hit + barrageDur, true);
      return;
    } else if (trapType === 'vacuum-breach') {
      const extrudeAt = TRAP_CUTSCENE_TIMING.VAC_EXTRUDE_AT;
      const bonesAt = TRAP_CUTSCENE_TIMING.VAC_BONES_AT;
      const sealAt = TRAP_CUTSCENE_TIMING.VAC_SEAL_AT;
      filteredNoiseSweep(Math.max(0.8, sealAt - hit), 1850, 2800, 1.3, 0.30, hit, true);
      // Stage 1: wet flaying flesh ribbons ripping off into the grate
      for (let g = 0; g < 8; g++) {
        const at = extrudeAt + (g / 8) * Math.max(0.3, bonesAt - extrudeAt) * 0.92;
        tone(260 - g * 12, 74, 0.14, 'sawtooth', 0.16, at, 420, true);
        noiseBurst(0.04, 880, 1.4, 0.18, at, true);
      }
      // Stage 2: 12 staggered hollow bone cracks + sharp suction THWUP pops
      for (let b = 0; b < 12; b++) {
        const at = bonesAt + (b / 12) * Math.max(0.4, sealAt - bonesAt) * 0.92;
        noiseBurst(0.022, 2600 + (b % 3) * 320, 2.8, 0.22, at, true);
        tone(940 + (b % 4) * 140, 280, 0.09, 'triangle', 0.16, at, 0, true);
        tone(220, 720, 0.065, 'sine', 0.12, at + 0.04, 0, true);
      }
      // Heavy iris shutter slam shut
      tone(98, 26, 0.34, 'sine', 0.38, sealAt, 0, true);
      noiseBurst(0.042, 1450, 1.4, 0.30, sealAt, true);
      return;
    } else if (trapType === 'iron-maiden') {
      const slamAt = TRAP_CUTSCENE_TIMING.MAIDEN_SLAM_AT;
      const openAt = TRAP_CUTSCENE_TIMING.MAIDEN_OPEN_AT;
      // Hollow cast-iron CLANG + muffled shudder + blood drips + creak open + body flop
      tone(142, 38, 0.55, 'triangle', 0.36, slamAt, 640, true);
      tone(420, 185, 0.48, 'square', 0.14, slamAt, 900, true);
      noiseBurst(0.055, 1180, 1.2, 0.32, slamAt, true);
      for (let d = 0; d < 8; d++) {
        tone(760 - d * 35, 290, 0.055, 'sine', 0.075, slamAt + 0.4 + d * 0.24, 0, true);
      }
      filteredNoiseSweep(1.0, 520, 240, 2.8, 0.15, openAt, true);
      tone(78, 32, 0.22, 'sine', 0.28, openAt + 0.72, 0, true);
      noiseBurst(0.032, 760, 1.6, 0.18, openAt + 0.72, true);
      return;
    } else if (trapType === 'locust-swarm') {
      const stripEnd = TRAP_CUTSCENE_TIMING.SWARM_STRIP_END;
      const retreatEnd = TRAP_CUTSCENE_TIMING.SWARM_RETREAT_END;
      filteredNoiseSweep(Math.max(1.0, stripEnd - hit), 3600, 2400, 1.8, 0.24, hit, true);
      for (let c = 0; c < 22; c++) {
        const at = hit + (c / 22) * (stripEnd - hit);
        const f = 1900 + ((c * 431) % 2100);
        tone(f, f * 0.85, 0.028, 'square', 0.075, at, 0, true);
      }
      // Vent retreat + dry skeleton clatter on floor
      filteredNoiseSweep(Math.max(0.5, retreatEnd - stripEnd), 2600, 820, 2.0, 0.16, stripEnd, true);
      for (const boneOff of [0.22, 0.36, 0.52]) {
        noiseBurst(0.018, 2200, 3.2, 0.12, stripEnd + boneOff, true);
        tone(980 - boneOff * 420, 420, 0.045, 'triangle', 0.08, stripEnd + boneOff, 0, true);
      }
      return;
    } else if (trapType === 'mangle-rollers') {
      const spinAt = TRAP_CUTSCENE_TIMING.MANGLE_SPIN_AT;
      const grindStart = TRAP_CUTSCENE_TIMING.MANGLE_GRIND_START;
      const grindEnd = TRAP_CUTSCENE_TIMING.MANGLE_GRIND_END;
      const dur = grindEnd - grindStart;
      // Terrifying industrial turbine spin-up & steel teeth shriek
      tone(42, 145, Math.max(0.3, grindStart - spinAt), 'sawtooth', 0.26, spinAt, 380, true);
      filteredNoiseSweep(Math.max(0.3, grindStart - spinAt), 360, 2200, 2.0, 0.24, spinAt, true);
      filteredNoiseSweep(dur, 920, 1650, 1.4, 0.30, grindStart, true);
      // 18 visceral wet bone-crunch & tearing bursts with motor-load bog-down dips at knees (0.38) & ribcage (0.68)
      for (let g = 0; g < 18; g++) {
        const frac = g / 18;
        const at = grindStart + frac * dur * 0.96;
        const isStall = Math.abs(frac - 0.38) < 0.09 || Math.abs(frac - 0.68) < 0.09;
        const pitch = isStall ? 78 : 115 + (g % 3) * 18;
        tone(pitch, 32, isStall ? 0.22 : 0.14, 'sawtooth', isStall ? 0.28 : 0.20, at, 380, true);
        noiseBurst(isStall ? 0.055 : 0.036, isStall ? 760 : 1080 + (g % 4) * 180, 1.4, isStall ? 0.28 : 0.20, at, true);
        if (g % 2 === 0) {
          noiseBurst(0.022, 2400, 2.8, 0.16, at + 0.04, true); // wet bone snap
        }
      }
      // Slowing industrial motor whine aftermath
      filteredNoiseSweep(1.5, 1180, 240, 1.8, 0.14, grindEnd, true);
      tone(128, 34, 1.2, 'sawtooth', 0.12, grindEnd, 240, true);
      return;
    } else if (trapType === 'kinetic-railgun') {
      const fireAt = TRAP_CUTSCENE_TIMING.RAIL_FIRE_AT;
      const collapseAt = TRAP_CUTSCENE_TIMING.RAIL_COLLAPSE_AT;
      // Hypersonic railgun CRACK + sonic boom + sizzling molten crater
      tone(160, 18, 0.65, 'sine', 0.44, fireAt, 0, true);
      noiseBurst(0.085, 2800, 0.9, 0.40, fireAt, true);
      filteredNoiseSweep(0.85, 3200, 280, 1.2, 0.28, fireAt + 0.01, true);
      filteredNoiseSweep(2.0, 2600, 920, 2.2, 0.09, fireAt + 0.25, true);
      tone(74, 30, 0.22, 'triangle', 0.20, collapseAt, 200, true);
      return;
    } else if (trapType === 'centrifuge-room') {
      const peakEnd = TRAP_CUTSCENE_TIMING.CENT_PEAK_END;
      const brakeEnd = TRAP_CUTSCENE_TIMING.CENT_BRAKE_END;
      filteredNoiseSweep(Math.max(1.0, peakEnd - hit), 1200, 2400, 1.5, 0.24, hit, true);
      // Heavy screeching emergency brake + peeling body flop
      filteredNoiseSweep(Math.max(0.4, brakeEnd - peakEnd), 2800, 420, 3.2, 0.22, peakEnd, true);
      tone(92, 32, 0.26, 'sine', 0.28, brakeEnd, 0, true);
      noiseBurst(0.032, 740, 1.5, 0.18, brakeEnd, true);
      return;
    } else if (trapType === 'hemorrhage-dart') {
      const volleyAt = TRAP_CUTSCENE_TIMING.DART_VOLLEY_AT;
      const cutAt = TRAP_CUTSCENE_TIMING.DART_CUT_AT;
      const burstAt = TRAP_CUTSCENE_TIMING.DART_BURST_AT;
      // Loud escalating hazard warning beeps before the 12-dart barrage
      const alarmTimes = [1.85, 2.15, 2.40, 2.60, 2.75];
      for (let i = 0; i < alarmTimes.length; i++) {
        const freq = 1750 + i * 200;
        tone(freq, freq, 0.11, 'square', 0.24, alarmTimes[i], 0, true);
        tone(freq * 0.5, freq * 0.5, 0.11, 'triangle', 0.16, alarmTimes[i], 0, true);
      }
      // 12 staggered pneumatic dart launches + wet meat thunks from every wall
      for (let i = 0; i < 12; i++) {
        const at = volleyAt + (i / 12) * 0.42;
        noiseBurst(0.014, 3400 + (i % 3) * 350, 2.5, 0.16, at, true);
        tone(140 - (i % 4) * 12, 52, 0.075, 'triangle', 0.16, at + 0.20, 260, true);
      }
      // Taut rising hyperbaric inflation groan synced to third-person swell
      tone(56, 138, Math.max(0.4, burstAt - cutAt), 'sawtooth', 0.18, cutAt, 360, true);
      filteredNoiseSweep(Math.max(0.4, burstAt - cutAt), 420, 1280, 2.2, 0.13, cutAt, true);
      // Massive wet explosion + wall splatter rain
      tone(72, 18, 0.76, 'sine', 0.42, burstAt, 0, true);
      noiseBurst(0.072, 1750, 1.05, 0.34, burstAt, true);
      filteredNoiseSweep(0.95, 1680, 360, 1.35, 0.26, burstAt + 0.02, true);
      for (const splatOff of [0.32, 0.56, 0.82, 1.10, 1.40]) {
        tone(680 - splatOff * 160, 220, 0.07, 'sine', 0.065, burstAt + splatOff, 0, true);
      }
      return;
    } else if (trapType === 'flamethrower') {
      const igniteAt = Math.max(0.2, hit - 0.40);
      tone(52, 22, 0.72, 'sine', 0.36, igniteAt, 0, true);
      noiseBurst(0.055, 1950, 1.1, 0.26, igniteAt, true);
      filteredNoiseSweep(2.55, 820, 220, 1.15, 0.24, igniteAt + 0.02, true);
      filteredNoiseSweep(2.15, 1850, 440, 1.50, 0.14, igniteAt + 0.14, true);
      for (const popAt of [0.55, 1.05, 1.55, 2.05]) {
        noiseBurst(0.024, 1450 + popAt * 240, 1.8, 0.10, hit + popAt, true);
      }
    } else if (trapType === 'acid-spray') {
      const eruptAt = Math.max(0.2, hit - 0.38);
      noiseBurst(0.045, 2200, 1.4, 0.24, eruptAt, true);
      filteredNoiseSweep(2.35, 3400, 1100, 1.65, 0.24, eruptAt + 0.01, true);
      filteredNoiseSweep(1.85, 2200, 720, 1.8, 0.14, eruptAt + 0.12, true);
      for (const [idx, off] of [0.18, 0.48, 0.82, 1.18, 1.56, 1.98].entries()) {
        tone(520 - idx * 35, 210, 0.065, 'sine', 0.055, hit + off, 0, true);
        noiseBurst(0.045, 2300 + idx * 280, 2.2, 0.085, hit + off, true);
      }
    } else {
      // 'spike-array': 3-volley omni-directional pneumatic slams + metallic rail screech
      for (const volleyDelay of [hit, hit + 0.17, hit + 0.35]) {
        tone(96, 34, 0.22, 'sine', 0.28, volleyDelay, 0, true);
        noiseBurst(0.032, 1850, 1.5, 0.20, volleyDelay, true);
        filteredNoiseSweep(0.32, 1650, 740, 4.4, 0.12, volleyDelay + 0.01, true);
        tone(420, 210, 0.24, 'triangle', 0.085, volleyDelay + 0.01, 1800, true);
      }
      // Stage 4 (3.55 s+): slow eerie metallic spike retraction & pneumatic bleed
      const retStart = TRAP_CUTSCENE_TIMING.SPIKE_RETRACT_START;
      filteredNoiseSweep(2.8, 1250, 480, 3.8, 0.075, retStart, true);
      filteredNoiseSweep(2.4, 2100, 920, 1.6, 0.045, retStart + 0.15, true);
      noiseBurst(0.018, 1450, 2.2, 0.09, retStart + 2.95, true);
    }

    // Stage 3 (2.75 s): damped body collapse on steel plate
    tone(78, 30, 0.26, 'sine', 0.22, 2.75, 0, true);
    filteredNoiseSweep(0.22, 1150, 620, 1.8, 0.09, 2.74, true);
    });
  }

  function footstep(posture = 'stand', running = false, inDuct = false, barefoot = false) {
    const c = ready();
    if (!c) return;
    const minInterval = (posture === 'crawl' || inDuct) ? 0.24 : (running && posture === 'stand' ? 0.22 : 0.32);
    if (lastStepTime >= 0 && c.currentTime - lastStepTime < minInterval) return;
    lastStepTime = c.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;

    if (posture === 'crawl' || inDuct) {
      const ductBoost = inDuct ? 1.35 : 1.0;
      tone(290 * jitter, 210 * jitter, 0.042, 'triangle', 0.06 * ductBoost, 0, 1500, true);
      noiseBurst(0.022, (inDuct ? 1950 : 1550) * jitter, 2.0, 0.065 * ductBoost, 0.002, true);
      filteredNoiseSweep(0.115, 950 * jitter, 1480 * jitter, 2.6, 0.072 * ductBoost, 0.022, true);
      tone((inDuct ? 610 : 480) * jitter, (inDuct ? 460 : 340) * jitter, 0.048, 'triangle', 0.055 * ductBoost, 0.085, 2200, true);
      tone(105 * jitter, 52 * jitter, 0.052, 'sine', 0.095 * ductBoost, 0.085, 0, true);
      if (inDuct) {
        tone(840 * jitter, 620 * jitter, 0.040, 'sine', 0.032, 0.09, 2400, true);
      }
      return;
    }

    const scale = running ? 1.25 : 1.0;
    if (barefoot) {
      const skinFreq = running ? 132 : 118;
      tone(skinFreq * jitter, 56 * jitter, 0.036, 'sine', 0.058 * scale, 0, 0, true);
      noiseBurst(0.015, (running ? 2600 : 2250) * jitter, 1.2, 0.044 * scale, 0.002, true);
      return;
    }

    if (posture === 'crouch') {
      tone(74 * jitter, 38 * jitter, 0.048, 'sine', 0.075, 0, 0, true);
      noiseBurst(0.024, 1380 * jitter, 1.5, 0.052, 0.004, true);
      tone(410 * jitter, 290 * jitter, 0.026, 'triangle', 0.024, 0.004, 1500, true);
      return;
    }

    const thudStart = running ? 96 : 84;
    tone(thudStart * jitter, 38 * jitter, 0.058, 'sine', 0.13 * scale, 0, 0, true);
    noiseBurst(0.018, (running ? 1900 : 1650) * jitter, 1.8, 0.085 * scale, 0.003, true);
    tone(480 * jitter, 340 * jitter, 0.034, 'triangle', 0.045 * scale, 0.004, 1800, true);
  }

  function postureShift(posture = 'crouch') {
    const c = ready();
    if (!c) return;
    if (lastShiftTime >= 0 && c.currentTime - lastShiftTime < 0.12) return;
    lastShiftTime = c.currentTime;
    const isDown = posture === 'crawl' || posture === 'crouch';
    filteredNoiseSweep(0.11, isDown ? 1350 : 900, isDown ? 780 : 1450, 1.6, 0.055, 0, true);
    tone(isDown ? 240 : 180, isDown ? 140 : 260, 0.055, 'triangle', 0.035, 0.018, 1200, true);
  }

  function bootThrow() {
    if (!ready()) return;
    filteredNoiseSweep(0.12, 650, 1400, 1.4, 0.06, 0, true);
    tone(220, 140, 0.045, 'sine', 0.04, 0.01, 0, true);
  }

  function bootImpact(intensity = 0.6, metallicDoor = false, pos = null) {
    if (!ready()) return;
    const gain = Math.max(0.2, Math.min(1.0, intensity));
    const jitter = 0.92 + Math.random() * 0.16;
    withSpatialPosition(pos, () => {
      if (metallicDoor) {
        tone(190 * jitter, 92 * jitter, 0.14, 'triangle', 0.20 * gain, 0, 1600, true);
        noiseBurst(0.025, 2400 * jitter, 2.2, 0.16 * gain, 0, true);
        tone(540 * jitter, 380 * jitter, 0.18, 'sine', 0.08 * gain, 0.01, 2000, true);
      } else {
        tone(98 * jitter, 42 * jitter, 0.08, 'sine', 0.14 * gain, 0, 0, true);
        noiseBurst(0.022, 1320 * jitter, 1.6, 0.09 * gain, 0.002, true);
        tone(340 * jitter, 220 * jitter, 0.045, 'triangle', 0.04 * gain, 0.003, 1400, true);
      }
    });
  }

  function bridgeSweep(duration = 0.24) {
    const c = ready();
    if (!c || !master) return;
    const dur = Math.max(0.09, Math.min(duration, 0.72));
    if (lastSweepTime >= 0 && c.currentTime - lastSweepTime < Math.min(0.14, dur * 0.75)) return;
    lastSweepTime = c.currentTime;
    const now = c.currentTime;

    // Layer 1: digital resonant bandpass noise sweep
    const len = Math.max(256, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / (len - 1));
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 5.5;
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(1850, now + dur);
    const sweepGain = c.createGain();
    sweepGain.gain.setValueAtTime(0.0001, now);
    sweepGain.gain.linearRampToValueAtTime(0.12, now + dur * 0.35);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(bp);
    bp.connect(sweepGain);
    sweepGain.connect(master);
    src.start(now);
    src.stop(now + dur + 0.02);

    // Layer 2: subtle magnetic-rail servo undertone
    const osc = c.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + dur);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const subGain = c.createGain();
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.065, now + dur * 0.25);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(lp);
    lp.connect(subGain);
    subGain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function shiftRumble(docked = false, localVein = false, sweepDir = null) {
    if (!ready()) return;
    const sx = sweepDir && Number.isFinite(sweepDir.x) ? sweepDir.x : 0.85;
    const sy = sweepDir && Number.isFinite(sweepDir.y) ? sweepDir.y : 0;
    const sz = sweepDir && Number.isFinite(sweepDir.z) ? sweepDir.z : 0.52;
    const len = Math.hypot(sx, sy, sz) || 1;
    const dx = sx / len;
    const dy = sy / len;
    const dz = sz / len;
    const panner = acquirePanner(-dx * 18, -dy * 12, -dz * 18);
    if (panner && ctx && panner.positionX?.linearRampToValueAtTime) {
      const endAt = ctx.currentTime + (localVein ? 1.25 : 0.85);
      panner.positionX.linearRampToValueAtTime(dx * 18, endAt);
      panner.positionY.linearRampToValueAtTime(dy * 12, endAt);
      panner.positionZ.linearRampToValueAtTime(dz * 18, endAt);
    }
    const prev = activeSpatialDest;
    if (panner) activeSpatialDest = panner;
    try {
      if (localVein) {
        // Sustained local chamber translation: steel-rail rumble + brake lock-in
        tone(36, 22, 1.35, 'sine', 0.16, 0, 110, true);
        tone(118, 74, 1.15, 'sawtooth', 0.042, 0.04, 240, true);
        filteredNoiseSweep(1.22, 320, 110, 2.2, 0.085, 0.02, true);
        tone(96, 48, 0.18, 'triangle', 0.09, 1.12, 360, true);
        noiseBurst(0.045, 760, 2.0, 0.075, 1.12, true);
      } else {
        // Distant hydraulic wall-shift shudder sweeping across the megastructure frame
        tone(44, 26, 0.85, 'sine', docked ? 0.13 : 0.10, 0, 120, true);
        tone(88, 52, 0.48, 'sawtooth', docked ? 0.04 : 0.028, 0.04, 180, true);
        filteredNoiseSweep(0.72, 190, 82, 1.9, docked ? 0.065 : 0.05, 0.02, true);
      }
      if (docked) {
        // Heavy Bridge docking lock pulse
        tone(132, 68, 0.24, 'triangle', 0.085, 0.14, 480, true);
        tone(264, 136, 0.18, 'sine', 0.045, 0.18, 900, true);
        noiseBurst(0.035, 920, 2.1, 0.065, 0.14, true);
      }
    } finally {
      activeSpatialDest = prev;
    }
  }

  function hatchShear() {
    if (!ready()) return;
    // Steel guillotine shear between adjacent shifting bulkhead frames
    tone(42, 18, 0.95, 'sine', 0.22, 0, 120, true);
    tone(380, 95, 0.38, 'sawtooth', 0.085, 0.02, 1100, true);
    noiseBurst(0.06, 2600, 1.4, 0.28, 0.04, true);
    filteredNoiseSweep(0.65, 920, 160, 2.4, 0.14, 0.06, true);
    tone(110, 46, 0.26, 'triangle', 0.12, 0.22, 420, true);
  }

  function trapTell(trapType = 'ferrofluid-orb', pos = null) {
    const c = ready();
    if (!c) return;
    if (lastTellTime >= 0 && c.currentTime - lastTellTime < 2.0) return;
    lastTellTime = c.currentTime;
    withSpatialPosition(pos, () => {
      // Subtle diegetic pre-trigger mechanical/chemical tells inside armed or adjacent rooms
      if (trapType === 'ferrofluid-orb') {
        tone(2180, 1940, 0.08, 'triangle', 0.016, 0, 2600, true);
        tone(92, 64, 0.22, 'sine', 0.018, 0.02, 160, true);
      } else if (trapType === 'flamethrower') {
        filteredNoiseSweep(0.28, 950, 1420, 2.6, 0.018, 0, true);
        noiseBurst(0.012, 2200, 2.2, 0.015, 0.14, true);
      } else if (trapType === 'acid-spray') {
        filteredNoiseSweep(0.24, 2400, 1650, 3.2, 0.016, 0, true);
        tone(340, 290, 0.09, 'sine', 0.014, 0.06, 0, true);
      } else if (trapType === 'spike-array') {
        tone(145, 82, 0.09, 'triangle', 0.024, 0, 320, true);
        noiseBurst(0.01, 1480, 2.4, 0.018, 0.03, true);
      } else if (trapType === 'laser-grid') {
        tone(1640, 1790, 0.16, 'sine', 0.014, 0, 0, true);
        tone(820, 860, 0.14, 'triangle', 0.012, 0.03, 1800, true);
      } else if (trapType === 'cryo-vent') {
        filteredNoiseSweep(0.32, 3200, 2100, 2.8, 0.015, 0, true);
        tone(520, 440, 0.11, 'sine', 0.012, 0.04, 0, true);
      } else if (trapType === 'gravity-well') {
        tone(42, 34, 0.36, 'sine', 0.028, 0, 95, true);
        tone(84, 68, 0.24, 'triangle', 0.012, 0.04, 180, true);
      } else if (trapType === 'tesla-arc') {
        noiseBurst(0.012, 3800, 3.0, 0.020, 0, true);
        noiseBurst(0.01, 4400, 2.8, 0.016, 0.16, true);
        tone(120, 120, 0.18, 'sawtooth', 0.012, 0.02, 280, true);
      } else if (trapType === 'sonic-shatter') {
        tone(330, 342, 0.24, 'sine', 0.015, 0, 0, true);
        tone(660, 668, 0.20, 'sine', 0.010, 0.03, 0, true);
      } else if (trapType === 'chain-hooks') {
        tone(2420, 1980, 0.05, 'triangle', 0.014, 0, 2800, true);
        tone(2160, 1740, 0.05, 'triangle', 0.012, 0.08, 2600, true);
        noiseBurst(0.012, 3200, 3.2, 0.015, 0.04, true);
        tone(86, 54, 0.08, 'triangle', 0.018, 0.14, 210, true);
      } else if (trapType === 'pendulum-scythes') {
        tone(1420, 1180, 0.06, 'triangle', 0.015, 0, 2200, true);
        tone(165, 132, 0.22, 'sine', 0.016, 0.05, 320, true);
      } else if (trapType === 'shrapnel-vortex') {
        tone(3620, 3240, 0.05, 'sine', 0.012, 0, 0, true);
        filteredNoiseSweep(0.24, 480, 740, 2.6, 0.014, 0.03, true);
      } else if (trapType === 'needle-loom') {
        tone(1318, 1324, 0.26, 'sine', 0.012, 0, 0, true);
        noiseBurst(0.01, 3100, 3.5, 0.01, 0.08, true);
      } else if (trapType === 'steam-autoclave') {
        filteredNoiseSweep(0.28, 2800, 1900, 3.2, 0.016, 0, true);
        tone(420, 360, 0.09, 'sine', 0.012, 0.08, 0, true);
      } else if (trapType === 'induction-furnace') {
        tone(120, 120, 0.28, 'sawtooth', 0.016, 0, 260, true);
        noiseBurst(0.01, 2400, 3.0, 0.012, 0.12, true);
      } else if (trapType === 'floor-maw') {
        tone(58, 52, 0.24, 'sawtooth', 0.016, 0, 160, true);
        noiseBurst(0.012, 1650, 2.2, 0.014, 0.06, true);
      } else if (trapType === 'flood-chamber') {
        tone(760, 420, 0.07, 'sine', 0.015, 0, 0, true);
        tone(620, 380, 0.06, 'sine', 0.012, 0.14, 0, true);
        filteredNoiseSweep(0.22, 680, 420, 2.4, 0.012, 0.04, true);
      } else if (trapType === 'sentinel-sphere') {
        tone(740, 810, 0.24, 'sine', 0.014, 0, 0, true);
        noiseBurst(0.01, 3400, 3.2, 0.012, 0.10, true);
      } else if (trapType === 'gamma-pulse') {
        for (const tickAt of [0, 0.07, 0.19]) {
          noiseBurst(0.008, 4300, 3.8, 0.014, tickAt, true);
        }
      } else if (trapType === 'abyss-drop') {
        filteredNoiseSweep(0.28, 180, 110, 2.2, 0.016, 0, true);
        tone(380, 310, 0.06, 'triangle', 0.012, 0.08, 0, true);
      } else if (trapType === 'sentry-turrets') {
        tone(420, 560, 0.14, 'sine', 0.012, 0, 0, true);
        tone(1760, 1760, 0.05, 'sine', 0.014, 0.12, 0, true);
      } else if (trapType === 'vacuum-breach') {
        filteredNoiseSweep(0.28, 620, 1450, 1.6, 0.018, 0, true);
      } else if (trapType === 'iron-maiden') {
        tone(82, 54, 0.22, 'triangle', 0.016, 0, 240, true);
        noiseBurst(0.012, 1180, 2.0, 0.012, 0.08, true);
      } else if (trapType === 'locust-swarm') {
        for (const tAt of [0, 0.06, 0.13]) {
          noiseBurst(0.01, 3800, 3.0, 0.014, tAt, true);
        }
      } else if (trapType === 'mangle-rollers') {
        tone(56, 48, 0.24, 'sawtooth', 0.018, 0, 180, true);
        noiseBurst(0.014, 1280, 2.2, 0.012, 0.08, true);
      } else if (trapType === 'kinetic-railgun') {
        tone(520, 980, 0.24, 'sine', 0.014, 0, 0, true);
      } else if (trapType === 'centrifuge-room') {
        filteredNoiseSweep(0.28, 260, 740, 1.8, 0.016, 0, true);
      } else if (trapType === 'hemorrhage-dart') {
        filteredNoiseSweep(0.18, 2800, 1800, 3.4, 0.014, 0, true);
        noiseBurst(0.01, 2900, 3.0, 0.012, 0.10, true);
      } else {
        // wall-press hydraulic valve bleed
        tone(68, 46, 0.20, 'triangle', 0.022, 0, 180, true);
        filteredNoiseSweep(0.22, 620, 380, 2.2, 0.015, 0.02, true);
      }
    });
  }

  function heartbeat(intensity = 0.4) {
    if (!ready()) return;
    const amp = Math.min(1, Math.max(0.1, Number.isFinite(intensity) ? intensity : 0.4));
    tone(56, 36, 0.14, 'sine', 0.12 * amp, 0, 120, false);
    tone(92, 54, 0.08, 'triangle', 0.04 * amp, 0, 160, false);
    tone(50, 32, 0.12, 'sine', 0.085 * amp, 0.17, 110, false);
  }

  function breath(exhale = true, intensity = 0.35) {
    if (!ready()) return;
    const amp = Math.min(1, Math.max(0.1, Number.isFinite(intensity) ? intensity : 0.35));
    if (exhale) {
      filteredNoiseSweep(0.32, 780, 360, 1.6, 0.085 * amp, 0, false);
      if (amp >= 0.7) {
        noiseBurst(0.04, 1150, 1.8, 0.05 * amp, 0.02, false);
      }
    } else {
      filteredNoiseSweep(0.28, 380, 720, 1.8, 0.055 * amp, 0, false);
    }
  }

  function wallKnock(surface = 'chamber', pos = null) {
    if (!ready()) return;
    withSpatialPosition(pos, () => {
      tone(640, 290, 0.045, 'triangle', 0.08, 0, 1800, true);
      noiseBurst(0.015, 2200, 2.4, 0.06, 0, true);
      if (surface === 'void') {
        tone(190, 145, 0.75, 'sine', 0.055, 0.05, 420, true);
        tone(220, 175, 0.55, 'sine', 0.032, 0.34, 480, true);
        filteredNoiseSweep(0.85, 680, 240, 2.6, 0.035, 0.06, true);
      } else if (surface === 'bridge') {
        tone(138, 118, 0.48, 'triangle', 0.07, 0.03, 360, true);
        tone(276, 248, 0.32, 'sine', 0.035, 0.06, 620, true);
      } else {
        tone(260, 165, 0.18, 'triangle', 0.055, 0.02, 520, true);
        noiseBurst(0.025, 920, 2.0, 0.03, 0.05, true);
      }
    });
  }

  return {
    isEnabled: () => enabled,
    setEnabled,
    toggle: () => setEnabled(!enabled),
    setEnvironment,
    getEnvironment: () => currentEnv,
    setListenerPose,
    getListenerPose: () => ({ ...listenerPose }),
    click,
    tick,
    telemetryBurst,
    powerOn,
    glitch,
    dock,
    hatch,
    alarm,
    trapSequence,
    footstep,
    postureShift,
    bootThrow,
    bootImpact,
    bridgeSweep,
    shiftRumble,
    hatchShear,
    trapTell,
    heartbeat,
    breath,
    wallKnock
  };
}
