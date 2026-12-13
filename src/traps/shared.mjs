import { INTERIOR_SIZE_FEET } from '../lattice.mjs';

export const HALF = INTERIOR_SIZE_FEET / 2;

export const TRAP_CUTSCENE_TIMING = Object.freeze({
  TELEGRAPH_END: 2.15,
  IMPACT_END: 5.15,
  OVERLAY_AT: 7.40,
  SPIKE_RETRACT_START: 5.45,
  SPIKE_RETRACT_DURATION: 4.2,
  FERRO_RETRACT_START: 6.00,
  FERRO_RETRACT_DURATION: 6.2,
  PRESS_RETRACT_START: 6.20,
  HOOK_VOLLEY_START: 1.55,
  HOOK_CUT_AT: 5.25,
  HOOK_TEAR_AT: 6.60,
  HOOK_OVERLAY_AT: 9.20,
  HOOK_RETRACT_START: 8.40,
  HOOK_RETRACT_DURATION: 4.2
});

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
