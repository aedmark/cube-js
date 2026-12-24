import { INTERIOR_SIZE_FEET } from '../lattice.mjs';

export const HALF = INTERIOR_SIZE_FEET / 2;
export const FLOOR_HATCH_HALF = 2.38;
export const FLOOR_HATCH_TOP = -HALF + 0.26;

export function chamberFloorY(x = 0, z = 0, pad = 0.02) {
  const onHatch = Math.abs(x) <= FLOOR_HATCH_HALF && Math.abs(z) <= FLOOR_HATCH_HALF;
  return (onHatch ? FLOOR_HATCH_TOP : -HALF + 0.03) + pad;
}

export const TRAP_CUTSCENE_TIMING = Object.freeze({
  TELEGRAPH_END: 2.15,
  IMPACT_END: 5.15,
  OVERLAY_AT: 7.40,
  SPIKE_RETRACT_START: 5.45,
  SPIKE_RETRACT_DURATION: 4.2,
  FERRO_CUT_AT: 3.85,
  FERRO_BLOOM_AT: 4.15,
  FERRO_RETRACT_START: 7.60,
  FERRO_RETRACT_DURATION: 0.68,
  FERRO_OVERLAY_AT: 9.80,
  PRESS_RETRACT_START: 6.20,
  HOOK_VOLLEY_START: 1.55,
  HOOK_CUT_AT: 5.25,
  HOOK_TEAR_AT: 6.60,
  HOOK_OVERLAY_AT: 9.20,
  HOOK_RETRACT_START: 8.40,
  HOOK_RETRACT_DURATION: 4.2,
  PENDULUM_ROPE_START: 0.55,
  PENDULUM_CUT_AT: 3.15,
  PENDULUM_SUSPEND_END: 4.45,
  PENDULUM_BISECT_AT: 7.35,
  PENDULUM_OVERLAY_AT: 9.55,
  VORTEX_CUT_AT: 3.65,
  VORTEX_IMPACT_END: 5.50,
  VORTEX_OVERLAY_AT: 8.20,
  LOOM_SWING_AT: 0.80,
  LOOM_CUT_AT: 1.00,
  LOOM_FOLD_START: 1.70,
  LOOM_COLLAPSE_AT: 3.40,
  LOOM_IMPACT_END: 5.20,
  LOOM_OVERLAY_AT: 7.40,
  LASER_PASS1_END: 1.25,
  LASER_PASS2_START: 1.35,
  LASER_PASS2_END: 2.55,
  LASER_COLLAPSE_AT: 3.15,
  LASER_OVERLAY_AT: 7.80,
  SONIC_EXPLODE_AT: 1.05,
  SONIC_RAGDOLL_AT: 1.48,
  FLOOD_CUT_AT: 7.60,
  FLOOD_DRAIN_START: 9.45,
  FLOOD_DRAIN_END: 12.45,
  FLOOD_OVERLAY_AT: 12.95,
  SPHERE_LUNGE_AT: 3.45,
  SPHERE_LATCH_AT: 3.85,
  SPHERE_CUT_AT: 4.95,
  SPHERE_DETACH_AT: 6.75,
  SPHERE_OVERLAY_AT: 8.40,
  GAMMA_DROP_START: 0.70,
  GAMMA_OPEN_AT: 2.05,
  GAMMA_FLASH_AT: 2.85,
  GAMMA_CUT_AT: 2.95,
  GAMMA_COOL_START: 5.20,
  GAMMA_OVERLAY_AT: 7.40,
  ABYSS_CUT_AT: 4.15,
  ABYSS_PLUMMET_AT: 5.55,
  ABYSS_RESEAL_START: 8.10,
  ABYSS_OVERLAY_AT: 11.40,
  TURRET_FIRE_START: 1.65,
  TURRET_CUT_AT: 1.85,
  TURRET_DROP_AT: 3.55,
  TURRET_STOP_AT: 5.45,
  TURRET_OVERLAY_AT: 7.40,
  DART_STRIKE_AT: 0.55,
  DART_PULL_AT: 1.35,
  DART_VOLLEY_AT: 2.85,
  DART_CUT_AT: 3.10,
  DART_BURST_AT: 4.45,
  DART_OVERLAY_AT: 6.50,
  VAC_CUT_AT: 2.35,
  VAC_EXTRUDE_AT: 2.95,
  VAC_BONES_AT: 4.35,
  VAC_SEAL_AT: 6.15,
  VAC_OVERLAY_AT: 7.80,
  MAIDEN_RISE_END: 1.25,
  MAIDEN_CUT_AT: 1.35,
  MAIDEN_SLAM_AT: 2.75,
  MAIDEN_OPEN_AT: 4.45,
  MAIDEN_OVERLAY_AT: 6.90,
  SWARM_CUT_AT: 2.15,
  SWARM_STRIP_END: 4.55,
  SWARM_RETREAT_END: 5.85,
  SWARM_OVERLAY_AT: 7.20,
  MANGLE_HOIST_END: 1.65,
  MANGLE_CUT_AT: 1.85,
  MANGLE_HATCH_DROP_AT: 2.15,
  MANGLE_SPIN_AT: 3.45,
  MANGLE_GRIND_START: 4.15,
  MANGLE_GRIND_END: 6.95,
  MANGLE_OVERLAY_AT: 8.60,
  RAIL_CUT_AT: 1.95,
  RAIL_FIRE_AT: 2.35,
  RAIL_COLLAPSE_AT: 3.45,
  RAIL_OVERLAY_AT: 6.20,
  CENT_CUT_AT: 2.15,
  CENT_PEAK_END: 4.55,
  CENT_BRAKE_END: 5.35,
  CENT_OVERLAY_AT: 7.20
});

export const VORTEX_IMPALE_TIMES = Object.freeze([1.15, 1.38, 1.60, 1.82, 2.05, 2.28, 2.52, 2.75, 2.98, 3.22]);
export const LOOM_STAGE_Z = 1.75;
export const FERRO_STAGE_Z = 2.25;

export function computeFerroHoverY(elapsed) {
  const bloomAt = TRAP_CUTSCENE_TIMING.FERRO_BLOOM_AT;
  const retStart = TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START;
  const retDur = TRAP_CUTSCENE_TIMING.FERRO_RETRACT_DURATION;
  if (elapsed < bloomAt) {
    return lerp(2.65, 0.35, smooth01(elapsed / 3.15));
  }
  if (elapsed < retStart) {
    return 0.20 + Math.sin(elapsed * 14) * 0.04;
  }
  const retT = clamp01((elapsed - retStart) / (retDur + 0.25));
  return lerp(0.20, 0.35, smooth01(retT));
}

export function computeSentinelSpherePos(elapsed, out) {
  const lungeAt = TRAP_CUTSCENE_TIMING.SPHERE_LUNGE_AT;
  const latchAt = TRAP_CUTSCENE_TIMING.SPHERE_LATCH_AT;
  const headY = -HALF + 5.15;
  if (elapsed < 2.90) {
    const sx = Math.sin(elapsed * 2.55) * 4.5;
    const sy = -HALF + 4.9 + Math.sin(elapsed * 5.1) * 1.45;
    const sz = 3.2 + Math.cos(elapsed * 2.55) * 2.1;
    out.set(sx, sy, sz);
  } else if (elapsed < lungeAt) {
    const t0 = 2.90;
    const u = smooth01((elapsed - t0) / (lungeAt - t0));
    const sx0 = Math.sin(t0 * 2.55) * 4.5;
    const sy0 = -HALF + 4.9 + Math.sin(t0 * 5.1) * 1.45;
    const sz0 = 3.2 + Math.cos(t0 * 2.55) * 2.1;
    const vib = Math.sin(elapsed * 52) * 0.04 * u;
    out.set(lerp(sx0, 0, u) + vib, lerp(sy0, -HALF + 5.20, u) + Math.cos(elapsed * 46) * 0.03 * u, lerp(sz0, 3.6, u));
  } else {
    const u = smooth01((elapsed - lungeAt) / Math.max(0.05, latchAt - lungeAt));
    out.set(0, lerp(-HALF + 5.20, headY, u), lerp(3.6, 0.68, u));
  }
  return out;
}

export const PENDULUM_SUSPEND_Y = 2.65;
export const PENDULUM_SPLIT_PULL = 0.85;
export const PENDULUM_LIMB_STANDING = Object.freeze([
  Object.freeze([-0.58, 4.30, 1.15]),
  Object.freeze([0.58, 4.30, 1.15]),
  Object.freeze([-0.34, 0.28, 0.55]),
  Object.freeze([0.34, 0.28, 0.55])
]);
export const PENDULUM_LIMB_HORIZONTAL = Object.freeze([
  Object.freeze([-1.45, PENDULUM_SUSPEND_Y, -2.48]),
  Object.freeze([1.45, PENDULUM_SUSPEND_Y, -2.48]),
  Object.freeze([-0.98, PENDULUM_SUSPEND_Y, 2.80]),
  Object.freeze([0.98, PENDULUM_SUSPEND_Y, 2.80])
]);

export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smooth01(v) {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function makeFabricMaps(T) {
  if (typeof document === 'undefined') return { bumpMap: null, roughnessMap: null };
  const size = 128;
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  bumpCanvas.width = bumpCanvas.height = size;
  roughCanvas.width = roughCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c4c4c4';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const twill = ((x + y) % 4 === 0) ? 18 : -14;
      const bVal = 128 + twill;
      const rVal = 192 - Math.floor(twill * 0.6);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(x, y, 2, 1);
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.fillRect(x, y, 2, 1);
    }
  }

  const bumpMap = new T.CanvasTexture(bumpCanvas);
  const roughnessMap = new T.CanvasTexture(roughCanvas);
  for (const tex of [bumpMap, roughnessMap]) {
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(4, 4);
  }
  return { bumpMap, roughnessMap };
}

export function makeRadialPuffMap(T) {
  if (typeof document === 'undefined') return null;
  const puffCanvas = document.createElement('canvas');
  puffCanvas.width = puffCanvas.height = 64;
  const pCtx = puffCanvas.getContext('2d');
  const pGrad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 31);
  pGrad.addColorStop(0, 'rgba(255,255,255,1)');
  pGrad.addColorStop(0.45, 'rgba(220,255,220,0.65)');
  pGrad.addColorStop(1, 'rgba(220,255,220,0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 64, 64);
  return new T.CanvasTexture(puffCanvas);
}

export function makeFlameSpriteMap(T) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);

  const outer = ctx.createRadialGradient(32, 42, 3, 32, 34, 28);
  outer.addColorStop(0, 'rgba(255, 250, 210, 0.98)');
  outer.addColorStop(0.32, 'rgba(255, 165, 42, 0.86)');
  outer.addColorStop(0.68, 'rgba(225, 55, 12, 0.42)');
  outer.addColorStop(1, 'rgba(140, 20, 0, 0)');
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.moveTo(32, 4);
  ctx.bezierCurveTo(48, 22, 54, 42, 44, 56);
  ctx.quadraticCurveTo(32, 62, 20, 56);
  ctx.bezierCurveTo(10, 42, 16, 22, 32, 4);
  ctx.fill();

  const inner = ctx.createRadialGradient(32, 46, 1, 32, 42, 14);
  inner.addColorStop(0, 'rgba(255, 255, 255, 1)');
  inner.addColorStop(0.55, 'rgba(255, 228, 120, 0.78)');
  inner.addColorStop(1, 'rgba(255, 140, 20, 0)');
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.ellipse(32, 44, 11, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  return new T.CanvasTexture(c);
}

export function makeSmokeSpriteMap(T) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  for (const [cx, cy, r, a] of [
    [32, 32, 26, 0.55],
    [24, 34, 18, 0.40],
    [40, 30, 17, 0.38],
    [32, 22, 16, 0.35]
  ]) {
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, `rgba(28, 26, 26, ${a})`);
    g.addColorStop(0.55, `rgba(42, 38, 36, ${a * 0.55})`);
    g.addColorStop(1, 'rgba(30, 28, 28, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new T.CanvasTexture(c);
}

export function makeDropletSpriteMap(T) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  const g = ctx.createRadialGradient(32, 34, 2, 32, 34, 24);
  g.addColorStop(0, 'rgba(215, 255, 140, 0.96)');
  g.addColorStop(0.45, 'rgba(110, 235, 52, 0.78)');
  g.addColorStop(0.85, 'rgba(55, 165, 24, 0.30)');
  g.addColorStop(1, 'rgba(40, 120, 16, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(32, 8);
  ctx.bezierCurveTo(46, 26, 50, 44, 38, 55);
  ctx.quadraticCurveTo(32, 59, 26, 55);
  ctx.bezierCurveTo(14, 44, 18, 26, 32, 8);
  ctx.fill();
  return new T.CanvasTexture(c);
}

export function makeBloodSplatterMap(T) {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  let s = 0x9e3779b9;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  const cx = size * 0.5;
  const cy = size * 0.5;
  const core = ctx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.42);
  core.addColorStop(0, 'rgba(138, 10, 16, 0.98)');
  core.addColorStop(0.52, 'rgba(110, 8, 14, 0.92)');
  core.addColorStop(0.82, 'rgba(72, 4, 8, 0.65)');
  core.addColorStop(1, 'rgba(48, 2, 4, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.40, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 22; i++) {
    const a = rand() * Math.PI * 2;
    const dist = (0.14 + rand() * 0.24) * size;
    const r = (0.04 + rand() * 0.11) * size;
    const bx = cx + Math.cos(a) * dist;
    const by = cy + Math.sin(a) * dist;
    const grad = ctx.createRadialGradient(bx, by, 2, bx, by, r);
    grad.addColorStop(0, 'rgba(128, 10, 15, 0.92)');
    grad.addColorStop(0.75, 'rgba(84, 5, 10, 0.72)');
    grad.addColorStop(1, 'rgba(54, 2, 6, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 28; i++) {
    const a = rand() * Math.PI * 2;
    const len = (0.24 + rand() * 0.24) * size;
    const w = 1.5 + rand() * 4.5;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(145, 12, 18, 0.86)' : 'rgba(92, 6, 11, 0.76)';
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * size * 0.12, cy + Math.sin(a) * size * 0.12);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();

    if (rand() > 0.35) {
      const dropD = len + 6 + rand() * 14;
      const dropR = 1.5 + rand() * 4.2;
      ctx.fillStyle = 'rgba(132, 10, 16, 0.88)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * dropD, cy + Math.sin(a) * dropD, dropR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return new T.CanvasTexture(c);
}

export function createBloodPool(T, { bloodMap = null, outerRadius = 2.8, hatchRadius = 2.15, color = '#6e080e' } = {}) {
  const group = new T.Group();
  const mat = new T.MeshBasicMaterial({
    color,
    map: bloodMap || null,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  const hatchDisc = new T.Mesh(new T.CircleGeometry(hatchRadius, 24), mat);
  hatchDisc.rotation.x = -Math.PI / 2;
  hatchDisc.position.set(0, FLOOR_HATCH_TOP, 0);
  group.add(hatchDisc);

  const outerDisc = new T.Mesh(new T.CircleGeometry(outerRadius, 24), mat);
  outerDisc.rotation.x = -Math.PI / 2;
  outerDisc.rotation.z = 1.1;
  outerDisc.position.set(0, -HALF + 0.035, 0);
  group.add(outerDisc);

  function setProgress(opacity, scale = 1, x = 0, z = 0) {
    mat.opacity = opacity;
    const s = Math.max(0.05, scale);
    const vis = opacity > 0.005;
    group.visible = vis;
    hatchDisc.visible = vis && Math.abs(x) <= FLOOR_HATCH_HALF && Math.abs(z) <= FLOOR_HATCH_HALF;
    hatchDisc.position.set(x, FLOOR_HATCH_TOP, z);
    hatchDisc.scale.setScalar(s);
    outerDisc.position.set(x, -HALF + 0.035, z);
    outerDisc.scale.setScalar(s);
  }

  function reset() {
    setProgress(0, 0.25, 0, 0);
  }

  reset();
  return { group, mat, setProgress, reset };
}

export function createWallBloodSplatters(T, { bloodMap = null, count = 14, seed = 0x51a7, walls = ['+x', '-x', '+z', '-z'] } = {}) {
  const group = new T.Group();
  group.visible = false;
  const mat = new T.MeshBasicMaterial({
    color: '#8e0a12',
    map: bloodMap || null,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  let s = seed >>> 0;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  for (let i = 0; i < count; i++) {
    const w = walls[i % walls.length];
    const u = lerp(-HALF + 1.1, HALF - 1.1, rand());
    const v = lerp(-HALF + 1.4, -HALF + 6.8, rand());
    const onCenterHatch = Math.abs(u) <= 2.4 && Math.abs(v) <= 2.4;
    const inset = onCenterHatch ? (HALF - 0.265) : (HALF - 0.06);
    const sz = lerp(1.5, 3.2, rand());

    const holder = new T.Group();
    if (w === '+x') {
      holder.position.set(inset, v, u);
      holder.rotation.y = -Math.PI / 2;
    } else if (w === '-x') {
      holder.position.set(-inset, v, u);
      holder.rotation.y = Math.PI / 2;
    } else if (w === '+z') {
      holder.position.set(u, v, inset);
      holder.rotation.y = Math.PI;
    } else {
      holder.position.set(u, v, -inset);
      holder.rotation.y = 0;
    }

    const quad = new T.Mesh(new T.PlaneGeometry(sz, sz), mat);
    quad.rotation.z = rand() * Math.PI * 2;
    holder.add(quad);
    group.add(holder);
  }

  function setOpacity(opacity) {
    mat.opacity = clamp01(opacity);
    group.visible = mat.opacity > 0.005;
  }

  function reset() {
    setOpacity(0);
  }

  return { group, mat, setOpacity, reset };
}

export function createThrownBoot(T) {
  const boot = new T.Group();
  boot.name = 'Thrown boot';
  boot.visible = false;

  const leatherMat = new T.MeshStandardMaterial({
    color: '#25292e',
    metalness: 0.22,
    roughness: 0.64
  });
  const soleMat = new T.MeshStandardMaterial({
    color: '#14171a',
    metalness: 0.08,
    roughness: 0.90
  });
  const laceMat = new T.MeshStandardMaterial({
    color: '#7d8a96',
    metalness: 0.55,
    roughness: 0.40
  });

  const addPart = (geo, mat, x, y, z, rx = 0) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    m.receiveShadow = true;
    boot.add(m);
  };

  addPart(new T.CylinderGeometry(0.14, 0.15, 0.26, 10), leatherMat, 0, 0.08, -0.06);
  addPart(new T.BoxGeometry(0.24, 0.16, 0.46), leatherMat, 0, -0.06, 0.06);
  addPart(new T.SphereGeometry(0.12, 10, 8), leatherMat, 0, -0.06, 0.26);
  addPart(new T.BoxGeometry(0.26, 0.06, 0.50), soleMat, 0, -0.15, 0.07);
  addPart(new T.BoxGeometry(0.14, 0.04, 0.16), laceMat, 0, 0.06, 0.06, -0.25);

  return boot;
}
