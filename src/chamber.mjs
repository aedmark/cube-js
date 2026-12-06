import { INTERIOR_SIZE_FEET, ROOM_SIZE_FEET, worldAxis } from './lattice.mjs';
import { createAtmosphericDust, createBrushedMetalMaps } from './cinema.mjs';
import { createFallenFigure, createTrapRig } from './traps.mjs';

const HALF = INTERIOR_SIZE_FEET / 2;
const PITCH_HALF = ROOM_SIZE_FEET / 2;
const HATCH = 3.25;
const FRAME = 3.8;
const COLORS = ['#cfc8bc', '#568bb8', '#bf4d3d', '#6d9964', '#c99e5e'];

function heightToNormalCanvas(bumpCanvas, strength = 2.8) {
  const w = bumpCanvas.width;
  const h = bumpCanvas.height;
  const src = bumpCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = w;
  normalCanvas.height = h;
  const nCtx = normalCanvas.getContext('2d');
  const out = nCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x, y) => {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const l = sample(x - 1, y);
      const bl = sample(x - 1, y + 1);
      const tr = sample(x + 1, y - 1);
      const r = sample(x + 1, y);
      const br = sample(x + 1, y + 1);
      const t = sample(x, y - 1);
      const b = sample(x, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);
  return normalCanvas;
}

function panelMaps(T) {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  const emissiveCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const metalCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  for (const c of [colorCanvas, emissiveCanvas, roughCanvas, metalCanvas, bumpCanvas]) {
    c.width = c.height = size;
  }

  const ctx = colorCanvas.getContext('2d');
  const eCtx = emissiveCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const mCtx = metalCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  const glow = ctx.createRadialGradient(512, 512, 48, 512, 512, 720);
  glow.addColorStop(0, '#ded8cc');
  glow.addColorStop(0.58, '#a4a098');
  glow.addColorStop(1, '#5c5e60');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  const eGlow = eCtx.createRadialGradient(512, 512, 40, 512, 512, 720);
  eGlow.addColorStop(0, '#d8d4cc');
  eGlow.addColorStop(0.58, '#94928c');
  eGlow.addColorStop(1, '#3c3e42');
  eCtx.fillStyle = eGlow;
  eCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#b8b8b8';
  rCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = '#080808';
  mCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, size, size);

  let noiseSeed = 9182;
  const nRand = () => {
    noiseSeed = (noiseSeed * 16807) % 2147483647;
    return (noiseSeed - 1) / 2147483646;
  };
  for (let i = 0; i < 6500; i++) {
    const x = nRand() * size;
    const y = nRand() * size;
    const w = 1 + nRand() * 4;
    const vR = 168 + Math.floor(nRand() * 45);
    const vB = 90 + Math.floor(nRand() * 14);
    rCtx.fillStyle = `rgb(${vR},${vR},${vR})`;
    rCtx.fillRect(x, y, w, 1);
    bCtx.fillStyle = `rgb(${vB},${vB},${vB})`;
    bCtx.fillRect(x, y, w, 1);
  }
  for (let i = 0; i < 60; i++) {
    const sx = nRand() * size;
    const sy = nRand() * size;
    const sr = 55 + nRand() * 90;
    for (const target of [ctx, eCtx]) {
      const smudge = target.createRadialGradient(sx, sy, 4, sx, sy, sr);
      smudge.addColorStop(0, 'rgba(28, 25, 22, 0.065)');
      smudge.addColorStop(1, 'rgba(28, 25, 22, 0)');
      target.fillStyle = smudge;
      target.beginPath();
      target.arc(sx, sy, sr, 0, Math.PI * 2);
      target.fill();
    }
  }

  const drawCubePanel = (target, webColor, gussetColor, strokeScale = 1) => {
    target.strokeStyle = webColor;
    target.fillStyle = webColor;
    target.lineJoin = 'miter';
    target.lineCap = 'butt';

    // Quadrant 0 (Top-Left, 28..470): Bundled parallel PCB bus + outer 45-degree corner chamfer
    target.save();
    target.beginPath();
    target.rect(28, 28, 442, 442);
    target.clip();

    target.lineWidth = 9 * strokeScale;
    for (let i = 0; i < 7; i++) {
      const o = i * 22;
      target.beginPath();
      target.moveTo(28, 128 + o);
      target.lineTo(138 - o * 0.35, 128 + o);
      target.lineTo(258 - o * 0.35, 248 + o);
      target.lineTo(368, 248 + o);
      target.stroke();
    }

    target.lineWidth = 7 * strokeScale;
    for (let i = 0; i < 5; i++) {
      const o = i * 18;
      target.beginPath();
      target.moveTo(36 + o, 470);
      target.lineTo(136 + o, 370);
      target.lineTo(246 + o, 370);
      target.stroke();
    }

    target.lineWidth = 6 * strokeScale;
    for (const [bx, by, len] of [[310, 62, 120], [342, 92, 100], [374, 122, 80]]) {
      target.beginPath();
      target.moveTo(bx, 28);
      target.lineTo(bx, by);
      target.lineTo(bx + len, by + len);
      target.stroke();
      target.fillRect(bx - 8, by - 8, 16, 16);
    }

    // Corner chamfer wedge
    target.beginPath();
    target.moveTo(28, 28);
    target.lineTo(190, 28);
    target.lineTo(28, 190);
    target.closePath();
    target.fill();
    target.restore();

    // Quadrant 1 (Top-Right, 554..996): Pentagonal gable window + stacked micro-fin column
    target.save();
    target.beginPath();
    target.rect(554, 28, 442, 442);
    target.clip();

    // Vertical micro-fin column
    target.lineWidth = 5 * strokeScale;
    for (const rx of [740, 776, 812]) {
      target.beginPath();
      target.moveTo(rx, 86);
      target.lineTo(rx, 430);
      target.stroke();
    }
    target.lineWidth = 3.5 * strokeScale;
    target.beginPath();
    for (let fy = 104; fy <= 390; fy += 13) {
      target.moveTo(724, fy);
      target.lineTo(828, fy);
    }
    target.stroke();

    // Two clean intersecting diagonal structural ribs + orthogonal sub-grid
    target.lineWidth = 10 * strokeScale;
    target.beginPath();
    target.moveTo(554, 298);
    target.lineTo(816, 36);
    target.moveTo(724, 28);
    target.lineTo(996, 300);
    target.stroke();

    target.lineWidth = 5 * strokeScale;
    for (let i = 0; i < 4; i++) {
      const gx = 582 + i * 24;
      target.beginPath();
      target.moveTo(gx, 320);
      target.lineTo(gx, 470);
      target.stroke();
    }
    for (const gy of [356, 396, 434]) {
      target.beginPath();
      target.moveTo(554, gy);
      target.lineTo(720, gy);
      target.stroke();
    }

    // One clean unspoked hollow circle
    target.lineWidth = 6 * strokeScale;
    target.beginPath();
    target.arc(888, 378, 30, 0, Math.PI * 2);
    target.stroke();

    // 45-degree pitched gable masks forming the pentagonal window
    target.beginPath();
    target.moveTo(554, 28);
    target.lineTo(775, 28);
    target.lineTo(554, 249);
    target.closePath();
    target.fill();

    target.beginPath();
    target.moveTo(996, 28);
    target.lineTo(775, 28);
    target.lineTo(996, 249);
    target.closePath();
    target.fill();
    target.restore();

    // Quadrant 2 (Bottom-Left, 28..470 x 554..996): Parallel 45-degree conduits + unspoked rings
    target.save();
    target.beginPath();
    target.rect(28, 554, 442, 442);
    target.clip();

    // Three parallel 45-degree conduits
    target.lineWidth = 12 * strokeScale;
    for (const d of [-24, 0, 24]) {
      target.beginPath();
      target.moveTo(28, 636 + d);
      target.lineTo(388 - d, 996);
      target.stroke();
    }
    // Perpendicular fin ticks along outer conduit
    target.lineWidth = 4 * strokeScale;
    target.beginPath();
    for (let s = 44; s <= 350; s += 14) {
      const cx = 28 + s;
      const cy = 636 + s - 24;
      target.moveTo(cx + 8, cy - 8);
      target.lineTo(cx + 26, cy - 26);
    }
    target.stroke();

    // Secondary parallel 4-line 45-degree bundle in upper-right triangle
    target.lineWidth = 6 * strokeScale;
    for (let i = 0; i < 4; i++) {
      const off = i * 15;
      target.beginPath();
      target.moveTo(195 + off, 554);
      target.lineTo(470, 829 - off);
      target.stroke();
    }

    // Two clean unspoked hollow rings nestled against conduits
    target.lineWidth = 6.5 * strokeScale;
    target.beginPath();
    target.arc(138, 868, 34, 0, Math.PI * 2);
    target.stroke();
    target.beginPath();
    target.arc(214, 922, 22, 0, Math.PI * 2);
    target.stroke();

    // Outer bottom-left corner chamfer
    target.beginPath();
    target.moveTo(28, 996);
    target.lineTo(28, 836);
    target.lineTo(188, 996);
    target.closePath();
    target.fill();
    target.restore();

    // Quadrant 3 (Bottom-Right, 554..996 x 554..996): Fine diagonal grate + massive chamfered gusset plate
    target.save();
    target.beginPath();
    target.rect(554, 554, 442, 442);
    target.clip();

    // Open inner-left triangular window with parallel truss bars, louver grate band & small ring
    target.lineWidth = 8 * strokeScale;
    for (let i = 0; i < 5; i++) {
      const o = i * 20;
      target.beginPath();
      target.moveTo(554, 620 + o);
      target.lineTo(620 + o, 554);
      target.moveTo(554 + o, 860);
      target.lineTo(860, 554 + o);
      target.stroke();
    }

    target.save();
    target.translate(650, 685);
    target.rotate(-Math.PI / 4);
    target.lineWidth = 3.5 * strokeScale;
    target.beginPath();
    for (let i = 0; i < 14; i++) {
      const lx = -98 + i * 14;
      target.moveTo(lx, -34);
      target.lineTo(lx, 34);
    }
    target.stroke();
    target.lineWidth = 5 * strokeScale;
    target.beginPath();
    target.moveTo(-102, -34);
    target.lineTo(90, -34);
    target.moveTo(-102, 34);
    target.lineTo(90, 34);
    target.stroke();
    target.restore();

    target.lineWidth = 6 * strokeScale;
    target.beginPath();
    target.arc(624, 836, 20, 0, Math.PI * 2);
    target.stroke();

    // Massive solid chamfered metallic gusset plate covering outer bottom-right half
    target.fillStyle = gussetColor;
    target.beginPath();
    target.moveTo(996, 554);
    target.lineTo(996, 996);
    target.lineTo(554, 996);
    target.lineTo(554, 920);
    target.lineTo(920, 554);
    target.closePath();
    target.fill();

    // Crisp recessed seam lines, inner bevel rib & diagonal edge bolts on gusset plate
    target.strokeStyle = webColor;
    target.lineWidth = 6 * strokeScale;
    target.beginPath();
    target.moveTo(584, 966);
    target.lineTo(966, 584);
    target.moveTo(646, 996);
    target.lineTo(996, 646);
    target.stroke();

    target.fillStyle = webColor;
    for (const [bx, by] of [[650, 868], [724, 794], [794, 724], [868, 650]]) {
      target.beginPath();
      target.arc(bx, by, 7, 0, Math.PI * 2);
      target.fill();
    }
    target.restore();

    // Heavy 28 px outer border & 84 px central structural cross with flared 45-degree chamfer junctions
    target.lineWidth = 28 * strokeScale;
    target.strokeStyle = webColor;
    target.strokeRect(14, 14, size - 28, size - 28);

    target.fillStyle = webColor;
    target.fillRect(512 - 42, 0, 84, size);
    target.fillRect(0, 512 - 42, size, 84);

    // Bold 45-degree flared diamond center hub (±118 px)
    target.beginPath();
    target.moveTo(512, 512 - 118);
    target.lineTo(512 + 118, 512);
    target.lineTo(512, 512 + 118);
    target.lineTo(512 - 118, 512);
    target.closePath();
    target.fill();

    // Flared edge T-junction gussets (±86 px tapering to ±42 px)
    for (const edge of [0, 1, 2, 3]) {
      target.save();
      target.translate(512, 512);
      target.rotate(edge * (Math.PI / 2));
      target.beginPath();
      target.moveTo(-86, -484);
      target.lineTo(86, -484);
      target.lineTo(42, -432);
      target.lineTo(-42, -432);
      target.closePath();
      target.fill();
      target.restore();
    }
  };

  drawCubePanel(ctx, '#181c20', '#38414a', 1);
  drawCubePanel(eCtx, '#000000', '#000000', 1.04);
  drawCubePanel(rCtx, '#585858', '#666666', 1);
  drawCubePanel(mCtx, '#b8b8b8', '#c4c4c4', 1);
  drawCubePanel(bCtx, '#d8d8d8', '#e2e2e2', 1);

  const normalCanvas = heightToNormalCanvas(bumpCanvas, 2.4);
  const map = new T.CanvasTexture(colorCanvas);
  map.colorSpace = T.SRGBColorSpace;
  const emissiveMap = new T.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = T.SRGBColorSpace;
  const roughnessMap = new T.CanvasTexture(roughCanvas);
  const metalnessMap = new T.CanvasTexture(metalCanvas);
  const normalMap = new T.CanvasTexture(normalCanvas);

  for (const tex of [map, emissiveMap, roughnessMap, metalnessMap, normalMap]) {
    tex.anisotropy = 4;
  }
  return { map, emissiveMap, roughnessMap, metalnessMap, normalMap };
}

function drawPlaqueCanvas(canvas, codes) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#1e2831');
  bg.addColorStop(0.5, '#2b3844');
  bg.addColorStop(1, '#171f26');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Brushed horizontal grain
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 4; y < h; y += 3) ctx.fillRect(0, y, w, 1);

  // Recessed machined border & rivets
  ctx.strokeStyle = '#536775';
  ctx.lineWidth = 3;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.strokeStyle = '#0c1217';
  ctx.lineWidth = 2;
  ctx.strokeRect(9, 9, w - 18, h - 18);

  ctx.fillStyle = '#8fa4b2';
  for (const [rx, ry] of [[18, 18], [w - 18, 18], [18, h - 18], [w - 18, h - 18]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 12px "IBM Plex Mono", Consolas, monospace';
  ctx.fillStyle = '#7eb8c4';
  ctx.fillText('THRESHOLD // HATCH CODES', w / 2, 22);

  const label = codes.join('   ');
  ctx.font = '700 44px "IBM Plex Mono", Consolas, monospace';
  ctx.fillStyle = '#090e12';
  ctx.fillText(label, w / 2 + 2, 60);
  ctx.fillStyle = '#ecf7fa';
  ctx.fillText(label, w / 2, 58);
}

function createVentMaterial(T) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#151c22';
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createLinearGradient(0, 8, 0, h - 8);
  glow.addColorStop(0, '#ffd8a8');
  glow.addColorStop(0.5, '#fff3df');
  glow.addColorStop(1, '#ffd8a8');
  ctx.fillStyle = glow;
  ctx.fillRect(8, 8, w - 16, h - 16);

  const slats = 15;
  const span = w - 16;
  for (let i = 0; i <= slats; i++) {
    const x = 8 + (i / slats) * span - 3;
    ctx.fillStyle = '#182028';
    ctx.fillRect(x, 6, 6, h - 12);
    ctx.fillStyle = '#3a4752';
    ctx.fillRect(x + 4, 6, 2, h - 12);
  }

  ctx.fillStyle = '#1c242c';
  ctx.fillRect(6, h / 2 - 3, w - 12, 6);
  ctx.fillStyle = '#475563';
  ctx.fillRect(6, h / 2 - 1, w - 12, 2);

  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;

  return new T.MeshStandardMaterial({
    map: tex,
    emissive: new T.Color('#ffe9c6'),
    emissiveMap: tex,
    emissiveIntensity: 1.35,
    metalness: 0.55,
    roughness: 0.42
  });
}

export function createChamber(T, envMap = null) {
  const scene = new T.Scene();
  scene.background = new T.Color('#090e13');
  scene.fog = new T.FogExp2('#06080b', 0.024);
  if (envMap) {
    scene.environment = envMap;
    scene.environmentIntensity = 0.85;
  }

  const hemi = new T.HemisphereLight('#c4bdb2', '#524c46', 0.90);
  const ambient = new T.AmbientLight('#b8b2a8', 0.42);
  scene.add(hemi, ambient);

  const dust = createAtmosphericDust(T, {
    count: 160,
    span: 14.2,
    size: 0.10,
    color: '#d9cbb8',
    opacity: 0.36,
    seed: 1997
  });
  scene.add(dust);

  const fallenFigure = createFallenFigure(T);
  scene.add(fallenFigure);

  const box = new T.BoxGeometry();
  const cylinder = new T.CylinderGeometry(1, 1, 1, 14);
  const bolt = new T.CylinderGeometry(.076, .085, .09, 6);
  bolt.rotateX(Math.PI / 2);
  const ventGeo = new T.PlaneGeometry(2.10, 0.40);
  const ventMat = createVentMaterial(T);

  const pMaps = panelMaps(T);
  const mMaps = createBrushedMetalMaps(T);

  const makeFrostMaterial = () => new T.MeshStandardMaterial({
    map: pMaps.map,
    emissive: new T.Color('#dcebf7'),
    emissiveMap: pMaps.emissiveMap,
    emissiveIntensity: 0.62,
    roughnessMap: pMaps.roughnessMap,
    metalnessMap: pMaps.metalnessMap,
    normalMap: pMaps.normalMap,
    normalScale: new T.Vector2(0.85, 0.85),
    roughness: 0.92,
    metalness: 0.95
  });

  const shell = new T.MeshStandardMaterial({
    color: '#22282e',
    metalness: 0.62,
    roughness: 0.62,
    roughnessMap: mMaps.roughnessMap,
    bumpMap: mMaps.bumpMap,
    bumpScale: 0.015
  });
  const ribs = new T.MeshStandardMaterial({
    color: '#161a1f',
    metalness: 0.72,
    roughness: 0.54,
    roughnessMap: mMaps.roughnessMap,
    bumpMap: mMaps.bumpMap,
    bumpScale: 0.012
  });
  const steel = new T.MeshStandardMaterial({
    color: '#848c94',
    metalness: 0.86,
    roughness: 0.44,
    roughnessMap: mMaps.roughnessMap,
    bumpMap: mMaps.bumpMap,
    bumpScale: 0.01
  });
  const door = new T.MeshStandardMaterial({
    color: '#4c535a',
    metalness: 0.68,
    roughness: 0.62,
    roughnessMap: mMaps.roughnessMap,
    bumpMap: mMaps.bumpMap,
    bumpScale: 0.016
  });
  const bronze = new T.MeshStandardMaterial({
    color: '#846b45',
    metalness: 0.78,
    roughness: 0.50,
    roughnessMap: mMaps.roughnessMap,
    bumpMap: mMaps.bumpMap,
    bumpScale: 0.014
  });
  const aluminum = new T.MeshStandardMaterial({
    color: '#6a727a',
    metalness: 0.76,
    roughness: 0.56,
    roughnessMap: mMaps.roughnessMap,
    bumpMap: mMaps.bumpMap,
    bumpScale: 0.016
  });
  const grout = new T.MeshStandardMaterial({
    color: '#11161c',
    metalness: 0.45,
    roughness: 0.68
  });
  const sealed = new T.MeshStandardMaterial({
    color: '#28252b',
    metalness: 0.58,
    roughness: 0.62,
    roughnessMap: mMaps.roughnessMap,
    bumpMap: mMaps.bumpMap,
    bumpScale: 0.018
  });

  function part(group, material, x, y, z, width, height, depth, shadows = true) {
    const mesh = new T.Mesh(box, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    if (shadows) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    group.add(mesh);
    return mesh;
  }

  function rod(group, material, x, y, z, radius, length, rx = 0, rz = 0) {
    const mesh = new T.Mesh(cylinder, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(radius, length, radius);
    mesh.rotation.set(rx, 0, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  function buildLever(parent, dirZ, shadows) {
    rod(parent, steel, 0, 0, 0, .12, .20, Math.PI / 2, 0);
    rod(parent, ribs, 0, 0, dirZ * .06, .15, .06, Math.PI / 2, 0);
    rod(parent, steel, 0, 0, dirZ * .12, .075, .06, Math.PI / 2, 0);
    const bar = rod(parent, steel, 0, 0, dirZ * .05, .042, 1.54, 0, 0);
    bar.castShadow = shadows;
    for (const side of [-1, 1]) {
      const sleeve = rod(parent, ribs, 0, side * .52, dirZ * .05, .052, .36, 0, 0);
      sleeve.castShadow = shadows;
    }
  }

  const tile = INTERIOR_SIZE_FEET / 3;
  const channelWidth = 0.56;
  const panelSize = tile - channelWidth;
  const surroundWidth = (panelSize - HATCH) / 2;
  const surroundCenter = HATCH / 2 + surroundWidth / 2;
  const hullOpeningHalf = HATCH / 2 + 0.08;
  const hullBorder = PITCH_HALF - hullOpeningHalf;
  const hullOuter = (PITCH_HALF + hullOpeningHalf) / 2;
  const wallDepth = PITCH_HALF - HALF - 0.05;
  const wallCenter = HALF + 0.04 + wallDepth / 2;
  const ductStart = HALF + 0.015;
  const ductEnd = PITCH_HALF - 0.004;
  const ductDepth = ductEnd - ductStart;
  const ductCenter = (ductStart + ductEnd) / 2;

  function buildRig(castShadows, includePlaques = false) {
    const group = new T.Group();
    const frost = makeFrostMaterial();
    const groutLightMat = new T.MeshBasicMaterial({ color: '#eef7ff' });
    const faces = [];
    const hatches = [];
    const statusBars = [];
    const doorControls = [];
    const plaques = [];
    const traps = createTrapRig(T);
    group.add(traps.root);

    for (let index = 0; index < 6; index++) {
      const axis = worldAxis(Math.floor(index / 2));
      const sign = index % 2 ? 1 : -1;
      const face = new T.Group();
      face.name = 'Chamber face ' + index;
      face.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3().setComponent(axis, sign));
      group.add(face);
      faces.push(face);

      // Structural hull wall (0.75 ft per room -> 1.5 ft crawlspace between opposing doors)
      part(face, shell, 0, hullOuter, wallCenter, ROOM_SIZE_FEET, hullBorder, wallDepth, false);
      part(face, shell, 0, -hullOuter, wallCenter, ROOM_SIZE_FEET, hullBorder, wallDepth, false);
      part(face, shell, hullOuter, 0, wallCenter, hullBorder, hullOpeningHalf * 2, wallDepth, false);
      part(face, shell, -hullOuter, 0, wallCenter, hullBorder, hullOpeningHalf * 2, wallDepth, false);

      // 0.75 ft brushed steel crawlspace duct walls (combine across ±7.75 ft to form 1.5 ft passage)
      part(face, door, 0, HATCH / 2 + .04, ductCenter, HATCH + .16, .08, ductDepth, false);
      part(face, door, 0, -HATCH / 2 - .04, ductCenter, HATCH + .16, .08, ductDepth, false);
      part(face, door, HATCH / 2 + .04, 0, ductCenter, .08, HATCH, ductDepth, false);
      part(face, door, -HATCH / 2 - .04, 0, ductCenter, .08, HATCH, ductDepth, false);

      // Stepped, clamped metal center seam where adjacent room hulls meet at ±7.75 ft
      const seamZ = PITCH_HALF - 0.045;
      for (const side of [-1, 1]) {
        part(face, door, 0, side * (HATCH / 2 - .044), seamZ, HATCH - .008, .08, .075, false);
        part(face, door, side * (HATCH / 2 - .044), 0, seamZ, .08, HATCH - .168, .075, false);
        part(face, ribs, 0, side * (HATCH / 2 - .095), PITCH_HALF - .095, HATCH - .16, .032, .024, false);
        part(face, ribs, side * (HATCH / 2 - .095), 0, PITCH_HALF - .095, .032, HATCH - .224, .024, false);

        for (const off of [-0.85, 0, 0.85]) {
          part(face, ribs, off, side * (HATCH / 2 - .044), PITCH_HALF - .105, .24, .064, .044, false);
          part(face, ribs, side * (HATCH / 2 - .044), off, PITCH_HALF - .105, .064, .24, .044, false);
        }
      }
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          part(face, ribs, sx * 1.54, sy * 1.54, PITCH_HALF - .105, .13, .13, .044, false);
          const clampBolt = new T.Mesh(bolt, steel);
          clampBolt.position.set(sx * 1.54, sy * 1.54, PITCH_HALF - .132);
          clampBolt.scale.set(0.45, 0.45, 0.45);
          face.add(clampBolt);
        }
      }

      // Backlit slatted louver vents framed in 3D dark-metal bezels along the passage walls
      const ventZ = ductCenter - 0.03;
      const addVent = (vx, vy, rx, ry, rz) => {
        const vg = new T.Group();
        vg.position.set(vx, vy, ventZ);
        vg.rotation.set(rx, ry, rz);
        vg.add(new T.Mesh(ventGeo, ventMat));
        part(vg, ribs, 0, .22, .006, 2.18, .04, .024, false);
        part(vg, ribs, 0, -.22, .006, 2.18, .04, .024, false);
        part(vg, ribs, -1.07, 0, .006, .04, .40, .024, false);
        part(vg, ribs, 1.07, 0, .006, .04, .40, .024, false);
        face.add(vg);
      };
      addVent(0, HATCH / 2 - 0.014, Math.PI / 2, 0, 0);
      addVent(-HATCH / 2 + 0.014, 0, 0, Math.PI / 2, Math.PI / 2);
      addVent(HATCH / 2 - 0.014, 0, 0, -Math.PI / 2, Math.PI / 2);

      if (includePlaques) {
        const plaqueCanvas = document.createElement('canvas');
        plaqueCanvas.width = 512;
        plaqueCanvas.height = 96;
        drawPlaqueCanvas(plaqueCanvas, ['000', '000', '000']);
        const plaqueTex = new T.CanvasTexture(plaqueCanvas);
        plaqueTex.colorSpace = T.SRGBColorSpace;
        plaqueTex.anisotropy = 4;

        const plaqueMat = new T.MeshStandardMaterial({
          map: plaqueTex,
          emissive: new T.Color('#8ad4e0'),
          emissiveMap: plaqueTex,
          emissiveIntensity: 0.28,
          metalness: 0.65,
          roughness: 0.36
        });
        const plaqueGroup = new T.Group();
        part(plaqueGroup, steel, 0, -HATCH / 2 + 0.012, ventZ, 2.36, 0.016, 0.46, false);
        const plaqueMesh = new T.Mesh(new T.PlaneGeometry(2.30, 0.40), plaqueMat);
        plaqueMesh.position.set(0, -HATCH / 2 + 0.022, ventZ);
        plaqueMesh.rotation.order = 'YXZ';
        plaqueMesh.rotation.set(-Math.PI / 2, Math.PI, 0);
        plaqueGroup.add(plaqueMesh);
        for (const bx of [-1.08, 1.08]) {
          for (const bz of [-0.14, 0.14]) {
            const rivet = new T.Mesh(bolt, steel);
            rivet.position.set(bx, -HATCH / 2 + 0.026, ventZ + bz);
            rivet.rotation.x = Math.PI / 2;
            rivet.scale.set(0.42, 0.42, 0.35);
            plaqueGroup.add(rivet);
          }
        }
        face.add(plaqueGroup);
        plaques.push({ canvas: plaqueCanvas, texture: plaqueTex, group: plaqueGroup, key: '' });
      } else {
        addVent(0, -HATCH / 2 + 0.014, -Math.PI / 2, 0, 0);
      }

      // The 8 main backlit panels keep their inner face at exact HALF (7.0 ft)
      for (const x of [-1, 0, 1]) {
        for (const y of [-1, 0, 1]) {
          if (x || y) {
            const p = part(face, frost, x * tile, y * tile, HALF + .02, panelSize, panelSize, .04, false);
            p.rotation.z = (((x + 1) * 3 + (y + 1) * 5 + index) & 3) * (Math.PI / 2);
            p.receiveShadow = true;
          }
        }
      }

      // Recessed dark grout channels with lip rails separating the 3x3 bays
      const channelOffset = tile / 2;
      const groutLights = new T.InstancedMesh(box, groutLightMat, 12);
      const glDummy = new T.Object3D();
      let glIndex = 0;
      for (const side of [-1, 1]) {
        part(face, grout, side * channelOffset, 0, HALF + .03, channelWidth, INTERIOR_SIZE_FEET, .02, false);
        part(face, grout, 0, side * channelOffset, HALF + .03, INTERIOR_SIZE_FEET, channelWidth, .02, false);
        for (const seg of [-tile, 0, tile]) {
          glDummy.position.set(side * channelOffset, seg, HALF + .012);
          glDummy.scale.set(.16, 1.55, .015);
          glDummy.updateMatrix();
          groutLights.setMatrixAt(glIndex++, glDummy.matrix);

          glDummy.position.set(seg, side * channelOffset, HALF + .012);
          glDummy.scale.set(1.55, .16, .015);
          glDummy.updateMatrix();
          groutLights.setMatrixAt(glIndex++, glDummy.matrix);
        }
        for (const edge of [-1, 1]) {
          part(face, ribs, side * channelOffset + edge * (channelWidth / 2), 0, HALF - .06, .07, INTERIOR_SIZE_FEET, .16, castShadows);
          part(face, ribs, 0, side * channelOffset + edge * (channelWidth / 2), HALF - .06, INTERIOR_SIZE_FEET, .07, .16, castShadows);
        }

        // Perimeter corner structural girders
        part(face, ribs, side * (HALF - .14), 0, HALF - .14, .28, INTERIOR_SIZE_FEET, .28, castShadows);
        part(face, ribs, 0, side * (HALF - .14), HALF - .14, INTERIOR_SIZE_FEET, .28, .28, castShadows);
      }
      groutLights.instanceMatrix.needsUpdate = true;
      face.add(groutLights);

      // Bronze-plated channel intersections with corner bolts
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const jx = sx * channelOffset;
          const jy = sy * channelOffset;
          part(face, shell, jx, jy, HALF - .04, channelWidth + .04, channelWidth + .04, .16, castShadows);
          part(face, bronze, jx, jy, HALF - .125, .38, .38, .04, castShadows);
          for (const bx of [-0.14, 0.14]) {
            for (const by of [-0.14, 0.14]) {
              const jBolt = new T.Mesh(bolt, steel);
              jBolt.position.set(jx + bx, jy + by, HALF - .15);
              jBolt.scale.set(0.35, 0.35, 0.35);
              face.add(jBolt);
            }
          }
        }
      }

      // Evenly spaced cylindrical steel ladder rungs inside all 4 grout channels
      const rungs = new T.InstancedMesh(cylinder, steel, 48);
      rungs.castShadow = castShadows;
      rungs.receiveShadow = true;
      const rungDummy = new T.Object3D();
      let rungIndex = 0;
      const rungLength = channelWidth + .04;
      for (const side of [-1, 1]) {
        for (const seg of [-tile, 0, tile]) {
          for (const off of [-1.50, -0.50, 0.50, 1.50]) {
            rungDummy.position.set(side * channelOffset, seg + off, HALF - .08);
            rungDummy.rotation.set(0, 0, Math.PI / 2);
            rungDummy.scale.set(.034, rungLength, .034);
            rungDummy.updateMatrix();
            rungs.setMatrixAt(rungIndex++, rungDummy.matrix);

            rungDummy.position.set(seg + off, side * channelOffset, HALF - .08);
            rungDummy.rotation.set(0, 0, 0);
            rungDummy.scale.set(.034, rungLength, .034);
            rungDummy.updateMatrix();
            rungs.setMatrixAt(rungIndex++, rungDummy.matrix);
          }
        }
      }
      rungs.instanceMatrix.needsUpdate = true;
      face.add(rungs);

      // Wide matte-steel hatch surround & triple-stud trim framing the central hatch
      for (const side of [-1, 1]) {
        part(face, door, 0, side * surroundCenter, HALF - .09, panelSize, surroundWidth, .20, castShadows);
        part(face, door, side * surroundCenter, 0, HALF - .09, surroundWidth, HATCH, .20, castShadows);
        part(face, ribs, 0, side * (panelSize / 2 - .03), HALF - .19, panelSize, .06, .05, castShadows);
        part(face, ribs, side * (panelSize / 2 - .03), 0, HALF - .19, .06, panelSize, .05, castShadows);

        for (const studOff of [-0.13, 0, 0.13]) {
          const hStud = new T.Mesh(bolt, ribs);
          hStud.position.set(studOff, side * surroundCenter, HALF - .20);
          hStud.scale.set(0.36, 0.36, 0.45);
          face.add(hStud);

          const vStud = new T.Mesh(bolt, ribs);
          vStud.position.set(side * surroundCenter, studOff, HALF - .20);
          vStud.scale.set(0.36, 0.36, 0.45);
          face.add(vStud);
        }
      }

      // Slim status LED strip inset at top edge of stationary hatch surround
      const ledMat = new T.MeshBasicMaterial({ color: '#7bf5e3' });
      const led = part(face, ledMat, 0, HATCH / 2 + surroundWidth - .08, HALF - .20, .85, .045, .03, false);
      statusBars.push(led);

      // Hinged bulkhead hatch door assembly (pivots inward into the room along -X edge)
      const hingePivot = new T.Group();
      hingePivot.position.set(-HATCH / 2, 0, HALF - .02);
      face.add(hingePivot);

      const leaf = new T.Group();
      leaf.position.set(HATCH / 2, 0, -.04);
      hingePivot.add(leaf);

      // Main hatch door slab (raycast target in hatches[])
      const panel = part(leaf, bronze, 0, 0, 0, HATCH, HATCH, .20, castShadows);
      panel.name = 'Hatch ' + index;
      hatches.push(panel);

      // Bronze perimeter border lip & central bronze cross on both faces
      for (const zSide of [-1, 1]) {
        const zCross = zSide * 0.1125;
        const doShadow = zSide < 0 ? castShadows : false;
        part(leaf, bronze, 0, 0, zCross, .26, HATCH - .08, .025, doShadow);
        part(leaf, bronze, 0, 0, zCross, HATCH - .08, .26, .025, doShadow);
        for (const edgeSide of [-1, 1]) {
          part(leaf, bronze, 0, edgeSide * (HATCH / 2 - .08), zCross, HATCH, .16, .025, doShadow);
          part(leaf, bronze, edgeSide * (HATCH / 2 - .08), 0, zCross, .16, HATCH - .32, .025, doShadow);
        }
      }

      // Four stepped silver/aluminum quadrants on room-facing and crawlspace-facing sides
      for (const qx of [-1, 1]) {
        for (const qy of [-1, 1]) {
          part(leaf, aluminum, qx * .78, qy * .78, -.125, 1.22, 1.22, .05, castShadows);
          part(leaf, aluminum, qx * .94, qy * .94, -.155, .86, .86, .035, castShadows);
          part(leaf, steel, qx * 1.10, qy * 1.10, -.175, .50, .50, .025, castShadows);

          part(leaf, aluminum, qx * .78, qy * .78, .125, 1.22, 1.22, .04, false);
          part(leaf, steel, qx * .98, qy * .98, .15, .68, .68, .025, false);
        }
      }

      // Room-facing spinning straight lever
      const wheelGroup = new T.Group();
      wheelGroup.position.set(0, 0, -.24);
      leaf.add(wheelGroup);
      buildLever(wheelGroup, -1, castShadows);

      // Crawlspace-facing spinning straight lever (visible on Door B across the 1.5 ft crawlspace)
      const backWheelGroup = new T.Group();
      backWheelGroup.position.set(0, 0, .24);
      leaf.add(backWheelGroup);
      buildLever(backWheelGroup, 1, false);

      doorControls.push({ hingePivot, wheelGroup, backWheelGroup });
    }

    return { group, frost, groutLightMat, faces, hatches, statusBars, doorControls, plaques, traps };
  }

  const primary = buildRig(true, true);
  const adjacent = buildRig(false, false);
  adjacent.group.visible = false;

  // Outer 15.5 ft containment shell chasm + far outer wall (shown when opening boundary hatches)
  const shellVoid = new T.Group();
  shellVoid.visible = false;
  const farShellZ = PITCH_HALF + ROOM_SIZE_FEET;
  part(shellVoid, ribs, 0, 0, farShellZ + 0.25, 34, 34, 0.5, false);
  part(shellVoid, shell, 0, 0, farShellZ - 0.1, 32, 32, 0.12, false);
  for (let g = -13.5; g <= 13.5; g += 4.5) {
    part(shellVoid, ribs, g, 0, farShellZ - 0.35, 0.45, 32, 0.5, false);
    part(shellVoid, ribs, 0, g, farShellZ - 0.35, 32, 0.45, 0.5, false);
  }
  const beaconMat = new T.MeshBasicMaterial({ color: '#c44b3c' });
  for (const bx of [-9, 9]) {
    for (const by of [-4.5, 4.5]) {
      part(shellVoid, beaconMat, bx, by, farShellZ - 0.62, 0.18, 0.65, 0.08, false);
    }
  }
  const voidGlow = new T.Mesh(
    new T.PlaneGeometry(34, 34),
    new T.MeshBasicMaterial({ color: '#091117', transparent: true, opacity: 0.72, side: T.DoubleSide })
  );
  voidGlow.position.set(0, 0, farShellZ + 0.6);
  shellVoid.add(voidGlow);

  scene.add(primary.group, adjacent.group, shellVoid);

  const roomColorHex = room => {
    const [x, y, z] = room;
    return COLORS[(x + 2 * y + 4 * z) % COLORS.length];
  };

  function applyRoomState(rig, room, openStates, trapType) {
    const hex = roomColorHex(room);
    rig.frost.color.set(hex);
    rig.frost.emissive.set(hex);
    rig.groutLightMat.color.set(hex).lerp(new T.Color('#f5ead8'), 0.25);
    for (let i = 0; i < 6; i++) {
      const open = openStates[i];
      rig.hatches[i].material = open ? bronze : sealed;
      rig.statusBars[i].material.color.setRGB(...(open ? [0.65, 2.2, 1.95] : [2.1, 0.52, 0.34]));
      rig.doorControls[i].hingePivot.visible = true;
      rig.doorControls[i].hingePivot.rotation.y = 0;
      rig.doorControls[i].wheelGroup.rotation.z = 0;
      rig.doorControls[i].backWheelGroup.rotation.z = 0;
    }
    rig.traps.setType(trapType);
    return hex;
  }

  return {
    scene,
    hatches: primary.hatches,
    setColor(room) {
      const hex = roomColorHex(room);
      primary.frost.color.set(hex);
      primary.frost.emissive.set(hex);
      primary.groutLightMat.color.set(hex).lerp(new T.Color('#f5ead8'), 0.25);
      hemi.color.set(hex).lerp(new T.Color('#d8d2c8'), 0.35);
      hemi.groundColor.set(hex).multiplyScalar(0.45);
      ambient.color.set(hex).lerp(new T.Color('#c8c2b8'), 0.40);
    },
    setHatch(index, open) {
      primary.hatches[index].material = open ? bronze : sealed;
      primary.statusBars[index].material.color.setRGB(...(open ? [0.65, 2.2, 1.95] : [2.1, 0.52, 0.34]));
    },
    setDoorPose(index, { wheelAngle = 0, openAngle = 0, visible = true } = {}) {
      const ctrl = primary.doorControls[index];
      if (!ctrl) return;
      ctrl.hingePivot.visible = visible;
      ctrl.wheelGroup.rotation.z = wheelAngle;
      ctrl.backWheelGroup.rotation.z = -wheelAngle;
      ctrl.hingePivot.rotation.y = openAngle;
    },
    setAdjacentDoorPose(index, { wheelAngle = 0, openAngle = 0, visible = true } = {}) {
      const ctrl = adjacent.doorControls[index];
      if (!ctrl) return;
      ctrl.hingePivot.visible = visible;
      ctrl.wheelGroup.rotation.z = wheelAngle;
      ctrl.backWheelGroup.rotation.z = -wheelAngle;
      ctrl.hingePivot.rotation.y = openAngle;
    },
    resetAllDoors() {
      for (const rig of [primary, adjacent]) {
        for (const ctrl of rig.doorControls) {
          ctrl.hingePivot.visible = true;
          ctrl.hingePivot.rotation.y = 0;
          ctrl.wheelGroup.rotation.z = 0;
          ctrl.backWheelGroup.rotation.z = 0;
        }
      }
    },
    setTrap(trapType) {
      primary.traps.setType(trapType);
    },
    setThresholdPlaque(faceIndex, codes, visible = true) {
      const entry = primary.plaques[faceIndex];
      if (!entry) return;
      entry.group.visible = visible;
      if (!visible) return;
      const key = codes.join('/');
      if (entry.key === key) return;
      entry.key = key;
      drawPlaqueCanvas(entry.canvas, codes);
      entry.texture.needsUpdate = true;
    },
    triggerTrap(now) {
      primary.traps.trigger(now);
    },
    showFallen(x, z, yaw) {
      fallenFigure.position.set(x, -HALF + 0.02, z);
      fallenFigure.rotation.y = yaw;
      fallenFigure.visible = true;
    },
    hideFallen() {
      fallenFigure.visible = false;
    },
    stageAdjacent(nextRoom, offsetVec, openStates, trapType) {
      shellVoid.visible = false;
      adjacent.group.position.copy(offsetVec);
      adjacent.group.visible = true;
      applyRoomState(adjacent, nextRoom, openStates, trapType);
    },
    stageShellVoid(faceIndex) {
      adjacent.group.visible = false;
      const axis = worldAxis(Math.floor(faceIndex / 2));
      const sign = faceIndex % 2 ? 1 : -1;
      shellVoid.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3().setComponent(axis, sign));
      shellVoid.visible = true;
    },
    clearAdjacent() {
      adjacent.group.visible = false;
      shellVoid.visible = false;
    },
    update(time, { animateDust = true } = {}) {
      if (animateDust) {
        dust.rotation.y = time * 0.000018;
        dust.position.y = Math.sin(time * 0.0004) * 0.18;
      }
      primary.traps.update(time);
      adjacent.traps.update(time);
    }
  };
}
