import { INTERIOR_SIZE_FEET, ROOM_SIZE_FEET, worldAxis } from './lattice.mjs';
import { createAtmosphericDust, createBrushedMetalMaps } from './cinema.mjs';
import { createFallenFigure, createThrownBoot, createTrapRig } from './traps.mjs';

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

function drawPlaqueCanvas(colorCanvas, bumpCanvas, codes) {
  const ctx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const w = colorCanvas.width;
  const h = colorCanvas.height;

  // Brushed stainless steel base
  const steelBg = ctx.createLinearGradient(0, 0, w, h);
  steelBg.addColorStop(0, '#b2bac2');
  steelBg.addColorStop(0.28, '#cfd6dc');
  steelBg.addColorStop(0.55, '#9ea7b0');
  steelBg.addColorStop(0.82, '#c8d0d6');
  steelBg.addColorStop(1, '#a9b2ba');
  ctx.fillStyle = steelBg;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, w, h);

  // Fine horizontal brushed-steel grain
  for (let y = 1; y < h; y += 2) {
    const shade = (y % 4 === 0) ? 'rgba(255,255,255,0.065)' : 'rgba(25,30,36,0.045)';
    ctx.fillStyle = shade;
    ctx.fillRect(0, y, w, 1);
    bCtx.fillStyle = (y % 4 === 0) ? '#d2d2d2' : '#bebebe';
    bCtx.fillRect(0, y, w, 1);
  }

  // Machined bevel highlight & subtle recessed border groove
  ctx.strokeStyle = '#e5ebf0';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  ctx.strokeStyle = '#535b64';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.strokeStyle = '#e2e8ed';
  ctx.lineWidth = 1;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  bCtx.strokeStyle = '#323232';
  bCtx.lineWidth = 3;
  bCtx.strokeRect(8, 8, w - 16, h - 16);

  // Corner countersunk machine screws
  for (const [rx, ry] of [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]]) {
    ctx.fillStyle = '#4e565e';
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#bcc4cc';
    ctx.beginPath();
    ctx.arc(rx - 0.5, ry - 0.5, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#383e45';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(rx - 2.5, ry - 1.5);
    ctx.lineTo(rx + 2.5, ry + 1.5);
    ctx.stroke();

    bCtx.fillStyle = '#555555';
    bCtx.beginPath();
    bCtx.arc(rx, ry, 5, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Engraved old-school elevator-style numerals (no header label)
  const slots = [w * 0.21, w * 0.50, w * 0.79];
  const fontSpec = '700 54px "DIN Alternate", "Bahnschrift", "Arial Narrow", "Liberation Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = fontSpec;
  bCtx.textAlign = 'center';
  bCtx.textBaseline = 'middle';
  bCtx.font = fontSpec;

  const midY = h / 2 + 2;
  for (let i = 0; i < 3; i++) {
    const code = codes[i] ?? '---';
    const x = slots[i];

    // Lower-right bright specular bevel edge & upper-left cut wall
    ctx.fillStyle = 'rgba(244, 248, 252, 0.72)';
    ctx.fillText(code, x + 1.4, midY + 1.4);
    ctx.fillStyle = '#464d54';
    ctx.fillText(code, x - 0.8, midY - 0.8);
    // Deep acid/mechanical-etched dark trough
    ctx.fillStyle = '#1b2026';
    ctx.fillText(code, x, midY);

    // Deep recessed groove in bump map
    bCtx.fillStyle = '#181818';
    bCtx.fillText(code, x, midY);
  }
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

function drawChalkMarkCanvas(canvas, mark) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  if (!mark || mark === 'CLEAR') return;

  const styles = {
    SAFE: { stroke: 'rgba(232, 248, 240, 0.90)', glow: 'rgba(130, 245, 200, 0.35)', glyph: '✓ SAFE' },
    TRAP: { stroke: 'rgba(255, 134, 108, 0.94)', glow: 'rgba(255, 82, 58, 0.42)', glyph: '✕ TRAP' },
    VOID: { stroke: 'rgba(166, 232, 255, 0.92)', glow: 'rgba(110, 210, 255, 0.35)', glyph: '∅ VOID' }
  };
  const cfg = styles[mark];
  if (!cfg) return;

  ctx.save();
  ctx.strokeStyle = cfg.stroke;
  ctx.fillStyle = cfg.stroke;
  ctx.shadowColor = cfg.glow;
  ctx.shadowBlur = 6;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(14, 12);
  ctx.lineTo(w - 14, 10);
  ctx.lineTo(w - 16, h - 12);
  ctx.lineTo(12, h - 10);
  ctx.closePath();
  ctx.stroke();

  ctx.font = '700 34px ui-monospace, "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cfg.glyph, w / 2, h / 2 + 2);
  ctx.restore();
}

function createGhostFigure(T) {
  const root = new T.Group();
  root.visible = false;
  const holoMat = new T.MeshBasicMaterial({
    color: '#64f6ff',
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  });
  const wireMat = new T.MeshBasicMaterial({
    color: '#c8ffff',
    wireframe: true,
    transparent: true,
    opacity: 0.24,
    depthWrite: false
  });

  const bodyRoot = new T.Group();
  root.add(bodyRoot);

  const torso = new T.Group();
  torso.position.set(0, 3.05, 0);
  bodyRoot.add(torso);
  const torsoMesh = new T.Mesh(new T.BoxGeometry(1.18, 1.85, 0.62), holoMat);
  torsoMesh.position.y = 0.82;
  const torsoWire = new T.Mesh(new T.BoxGeometry(1.22, 1.89, 0.66), wireMat);
  torsoWire.position.y = 0.82;
  torso.add(torsoMesh, torsoWire);

  const head = new T.Mesh(new T.SphereGeometry(0.42, 12, 10), holoMat);
  head.position.set(0, 2.25, 0);
  const headWire = new T.Mesh(new T.SphereGeometry(0.44, 10, 8), wireMat);
  headWire.position.copy(head.position);
  torso.add(head, headWire);

  const limbGeo = new T.BoxGeometry(0.32, 1.48, 0.34);
  const leftArm = new T.Group();
  leftArm.position.set(-0.78, 1.68, 0);
  const leftArmMesh = new T.Mesh(limbGeo, holoMat);
  leftArmMesh.position.y = -0.68;
  leftArm.add(leftArmMesh);

  const rightArm = new T.Group();
  rightArm.position.set(0.78, 1.68, 0);
  const rightArmMesh = new T.Mesh(limbGeo, holoMat);
  rightArmMesh.position.y = -0.68;
  rightArm.add(rightArmMesh);
  torso.add(leftArm, rightArm);

  const legGeo = new T.BoxGeometry(0.38, 1.60, 0.40);
  const leftLeg = new T.Group();
  leftLeg.position.set(-0.34, 3.0, 0);
  const leftLegMesh = new T.Mesh(legGeo, holoMat);
  leftLegMesh.position.y = -0.78;
  leftLeg.add(leftLegMesh);

  const rightLeg = new T.Group();
  rightLeg.position.set(0.34, 3.0, 0);
  const rightLegMesh = new T.Mesh(legGeo, holoMat);
  rightLegMesh.position.y = -0.78;
  rightLeg.add(rightLegMesh);
  bodyRoot.add(leftLeg, rightLeg);

  function setPose({ x = 0, y = 0, z = 0, yaw = 0, posture = 'walk', phase = 0, visible = true } = {}) {
    root.visible = Boolean(visible);
    if (!root.visible) return;
    root.position.set(x, y, z);
    root.rotation.y = yaw;
    holoMat.opacity = 0.34 + 0.12 * (0.5 + 0.5 * Math.sin(phase * 6));
    wireMat.opacity = 0.18 + 0.10 * (0.5 + 0.5 * Math.cos(phase * 5));

    const stride = Math.sin(phase * 6.4);
    if (posture === 'crouch' || posture === 'crawl' || posture === 'hatch') {
      bodyRoot.position.y = posture === 'hatch' ? -1.35 : -1.05;
      torso.rotation.x = posture === 'hatch' ? 0.65 : 0.42;
      leftArm.rotation.x = -0.65 + stride * 0.42;
      rightArm.rotation.x = -0.65 - stride * 0.42;
      leftLeg.rotation.x = 0.72 - stride * 0.35;
      rightLeg.rotation.x = 0.72 + stride * 0.35;
    } else if (posture === 'climb') {
      bodyRoot.position.y = -0.35;
      torso.rotation.x = 0.18;
      leftArm.rotation.x = -1.75 + stride * 0.65;
      rightArm.rotation.x = -1.75 - stride * 0.65;
      leftLeg.rotation.x = -0.45 - stride * 0.50;
      rightLeg.rotation.x = -0.45 + stride * 0.50;
    } else if (posture === 'stand') {
      bodyRoot.position.y = 0;
      torso.rotation.x = 0.03;
      leftArm.rotation.x = Math.sin(phase * 1.4) * 0.05;
      rightArm.rotation.x = -Math.sin(phase * 1.4) * 0.05;
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
    } else {
      bodyRoot.position.y = Math.abs(stride) * 0.08;
      torso.rotation.x = 0.08;
      leftArm.rotation.x = stride * 0.52;
      rightArm.rotation.x = -stride * 0.52;
      leftLeg.rotation.x = -stride * 0.58;
      rightLeg.rotation.x = stride * 0.58;
    }
  }

  return { root, setPose };
}

export function computeChamberLightingModulation({
  timeSec = 0,
  brownoutRemaining = 0,
  preShiftIntensity = 0,
  emergency = false,
  reducedMotion = false
} = {}, out = null) {
  const res = out ?? { panelIntensity: 1, lightScale: 1, emergencyBlend: 0 };
  const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
  const emergencyTarget = (emergency ? 0.55 : 0) + (preShiftIntensity > 0 ? preShiftIntensity * 0.32 : 0);
  res.emergencyBlend = Math.max(0, Math.min(0.72, emergencyTarget));

  if (reducedMotion) {
    res.panelIntensity = 1;
    res.lightScale = 1;
    return res;
  }

  const flicker = 1 + Math.sin(safeTime * 19.3) * 0.014 + Math.sin(safeTime * 47.1) * 0.008;
  const dipWave = Math.sin(safeTime * 2.3) * Math.sin(safeTime * 7.1);
  const ballastDip = dipWave > 0.92 ? (1 - (dipWave - 0.92) * 1.6) : 1;
  const bNorm = brownoutRemaining > 0 ? Math.max(0, Math.min(1, brownoutRemaining / 1.2)) : 0;
  const brownoutFactor = 1 - bNorm * 0.52 * (0.78 + 0.22 * Math.sin(safeTime * 38));

  res.panelIntensity = Math.max(0.35, Math.min(1.15, flicker * ballastDip * brownoutFactor));
  res.lightScale = Math.max(0.38, Math.min(1.12, (0.96 + 0.04 * flicker) * brownoutFactor));
  return res;
}

export function classifyThermalTell(trapType) {
  if (trapType === 'flamethrower' || trapType === 'laser-grid' || trapType === 'induction-furnace' || trapType === 'gamma-pulse' || trapType === 'hemorrhage-dart' || trapType === 'kinetic-railgun') return 'heat';
  if (trapType === 'cryo-vent' || trapType === 'steam-autoclave') return 'frost';
  return null;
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
  const thrownBoot = createThrownBoot(T);
  scene.add(fallenFigure, thrownBoot);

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
    const chalkMarks = [];
    const traps = createTrapRig(T, { useRealFloorTiles: true });
    group.add(traps.root);
    const floorShellGroup = new T.Group();
    const floorGridGroup = new T.Group();
    const floorBreakTiles = [];

    for (let index = 0; index < 6; index++) {
      const axis = worldAxis(Math.floor(index / 2));
      const sign = index % 2 ? 1 : -1;
      const face = new T.Group();
      face.name = 'Chamber face ' + index;
      face.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3().setComponent(axis, sign));
      group.add(face);
      faces.push(face);

      const isFloorFace = index === 4;
      const shellTarget = isFloorFace ? floorShellGroup : face;
      const gridTarget = isFloorFace ? floorGridGroup : face;
      if (isFloorFace) face.add(floorShellGroup, floorGridGroup);

      // Structural hull wall (0.75 ft per room -> 1.5 ft crawlspace between opposing doors)
      part(shellTarget, shell, 0, hullOuter, wallCenter, ROOM_SIZE_FEET, hullBorder, wallDepth, false);
      part(shellTarget, shell, 0, -hullOuter, wallCenter, ROOM_SIZE_FEET, hullBorder, wallDepth, false);
      part(shellTarget, shell, hullOuter, 0, wallCenter, hullBorder, hullOpeningHalf * 2, wallDepth, false);
      part(shellTarget, shell, -hullOuter, 0, wallCenter, hullBorder, hullOpeningHalf * 2, wallDepth, false);

      // 0.75 ft brushed steel crawlspace duct walls (combine across ±7.75 ft to form 1.5 ft passage)
      part(shellTarget, door, 0, HATCH / 2 + .04, ductCenter, HATCH + .16, .08, ductDepth, false);
      part(shellTarget, door, 0, -HATCH / 2 - .04, ductCenter, HATCH + .16, .08, ductDepth, false);
      part(shellTarget, door, HATCH / 2 + .04, 0, ductCenter, .08, HATCH, ductDepth, false);
      part(shellTarget, door, -HATCH / 2 - .04, 0, ductCenter, .08, HATCH, ductDepth, false);

      // Stepped, clamped metal center seam where adjacent room hulls meet at ±7.75 ft
      const seamZ = PITCH_HALF - 0.045;
      for (const side of [-1, 1]) {
        part(shellTarget, door, 0, side * (HATCH / 2 - .044), seamZ, HATCH - .008, .08, .075, false);
        part(shellTarget, door, side * (HATCH / 2 - .044), 0, seamZ, .08, HATCH - .168, .075, false);
        part(shellTarget, ribs, 0, side * (HATCH / 2 - .095), PITCH_HALF - .095, HATCH - .16, .032, .024, false);
        part(shellTarget, ribs, side * (HATCH / 2 - .095), 0, PITCH_HALF - .095, .032, HATCH - .224, .024, false);

        for (const off of [-0.85, 0, 0.85]) {
          part(shellTarget, ribs, off, side * (HATCH / 2 - .044), PITCH_HALF - .105, .24, .064, .044, false);
          part(shellTarget, ribs, side * (HATCH / 2 - .044), off, PITCH_HALF - .105, .064, .24, .044, false);
        }
      }
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          part(shellTarget, ribs, sx * 1.54, sy * 1.54, PITCH_HALF - .105, .13, .13, .044, false);
          const clampBolt = new T.Mesh(bolt, steel);
          clampBolt.position.set(sx * 1.54, sy * 1.54, PITCH_HALF - .132);
          clampBolt.scale.set(0.45, 0.45, 0.45);
          shellTarget.add(clampBolt);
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
        shellTarget.add(vg);
      };
      addVent(0, HATCH / 2 - 0.014, Math.PI / 2, 0, 0);
      addVent(-HATCH / 2 + 0.014, 0, 0, Math.PI / 2, Math.PI / 2);
      addVent(HATCH / 2 - 0.014, 0, 0, -Math.PI / 2, Math.PI / 2);

      if (includePlaques) {
        const plaqueCanvas = document.createElement('canvas');
        plaqueCanvas.width = 512;
        plaqueCanvas.height = 112;
        const plaqueBumpCanvas = document.createElement('canvas');
        plaqueBumpCanvas.width = 512;
        plaqueBumpCanvas.height = 112;
        drawPlaqueCanvas(plaqueCanvas, plaqueBumpCanvas, ['000', '000', '000']);

        const plaqueTex = new T.CanvasTexture(plaqueCanvas);
        plaqueTex.colorSpace = T.SRGBColorSpace;
        plaqueTex.anisotropy = 4;
        const plaqueBumpTex = new T.CanvasTexture(plaqueBumpCanvas);
        plaqueBumpTex.anisotropy = 4;

        const plaqueMat = new T.MeshStandardMaterial({
          map: plaqueTex,
          bumpMap: plaqueBumpTex,
          bumpScale: 0.032,
          metalness: 0.86,
          roughness: 0.30
        });
        const plaqueGroup = new T.Group();
        part(plaqueGroup, aluminum, 0, -HATCH / 2 + 0.012, ventZ, 2.36, 0.016, 0.48, false);
        const plaqueMesh = new T.Mesh(new T.PlaneGeometry(2.30, 0.44), plaqueMat);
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
        shellTarget.add(plaqueGroup);
        plaques.push({
          canvas: plaqueCanvas,
          bumpCanvas: plaqueBumpCanvas,
          texture: plaqueTex,
          bumpTexture: plaqueBumpTex,
          group: plaqueGroup,
          key: ''
        });
      } else {
        addVent(0, -HATCH / 2 + 0.014, -Math.PI / 2, 0, 0);
      }

      // The 8 main backlit panels keep their inner face at exact HALF (7.0 ft)
      for (const x of [-1, 0, 1]) {
        for (const y of [-1, 0, 1]) {
          if (x || y) {
            if (isFloorFace) {
              const tileGroup = new T.Group();
              tileGroup.position.set(x * tile, y * tile, HALF + .02);
              const p = part(tileGroup, frost, 0, 0, 0, panelSize, panelSize, .04, false);
              p.rotation.z = (((x + 1) * 3 + (y + 1) * 5 + index) & 3) * (Math.PI / 2);
              p.receiveShadow = true;
              part(tileGroup, shell, 0, 0, 0.06, panelSize, panelSize, 0.08, false);
              face.add(tileGroup);
              floorBreakTiles.push({ gx: x + 1, gz: y + 1, bx: x * tile, by: y * tile, bz: HALF + .02, group: tileGroup });
            } else {
              const p = part(face, frost, x * tile, y * tile, HALF + .02, panelSize, panelSize, .04, false);
              p.rotation.z = (((x + 1) * 3 + (y + 1) * 5 + index) & 3) * (Math.PI / 2);
              p.receiveShadow = true;
            }
          }
        }
      }

      // Recessed dark grout channels with lip rails separating the 3x3 bays
      const channelOffset = tile / 2;
      const groutLights = new T.InstancedMesh(box, groutLightMat, 12);
      const glDummy = new T.Object3D();
      let glIndex = 0;
      for (const side of [-1, 1]) {
        part(gridTarget, grout, side * channelOffset, 0, HALF + .03, channelWidth, INTERIOR_SIZE_FEET, .02, false);
        part(gridTarget, grout, 0, side * channelOffset, HALF + .03, INTERIOR_SIZE_FEET, channelWidth, .02, false);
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
          part(gridTarget, ribs, side * channelOffset + edge * (channelWidth / 2), 0, HALF - .06, .07, INTERIOR_SIZE_FEET, .16, castShadows);
          part(gridTarget, ribs, 0, side * channelOffset + edge * (channelWidth / 2), HALF - .06, INTERIOR_SIZE_FEET, .07, .16, castShadows);
        }

        // Perimeter corner structural girders
        part(face, ribs, side * (HALF - .14), 0, HALF - .14, .28, INTERIOR_SIZE_FEET, .28, castShadows);
        part(face, ribs, 0, side * (HALF - .14), HALF - .14, INTERIOR_SIZE_FEET, .28, .28, castShadows);
      }
      groutLights.instanceMatrix.needsUpdate = true;
      gridTarget.add(groutLights);

      // Bronze-plated channel intersections with corner bolts
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const jx = sx * channelOffset;
          const jy = sy * channelOffset;
          part(gridTarget, shell, jx, jy, HALF - .04, channelWidth + .04, channelWidth + .04, .16, castShadows);
          part(gridTarget, bronze, jx, jy, HALF - .125, .38, .38, .04, castShadows);
          for (const bx of [-0.14, 0.14]) {
            for (const by of [-0.14, 0.14]) {
              const jBolt = new T.Mesh(bolt, steel);
              jBolt.position.set(jx + bx, jy + by, HALF - .15);
              jBolt.scale.set(0.35, 0.35, 0.35);
              gridTarget.add(jBolt);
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
      gridTarget.add(rungs);

      // Center hatch bay (surround, status LED, chalk mark, and hinged door)
      let centerParent = face;
      let centerZ = HALF;
      if (isFloorFace) {
        const centerTile = new T.Group();
        centerTile.position.set(0, 0, HALF);
        face.add(centerTile);
        floorBreakTiles.push({ gx: 1, gz: 1, bx: 0, by: 0, bz: HALF, group: centerTile });
        centerParent = centerTile;
        centerZ = 0;
      }

      // Wide matte-steel hatch surround & triple-stud trim framing the central hatch
      for (const side of [-1, 1]) {
        part(centerParent, door, 0, side * surroundCenter, centerZ - .09, panelSize, surroundWidth, .20, castShadows);
        part(centerParent, door, side * surroundCenter, 0, centerZ - .09, surroundWidth, HATCH, .20, castShadows);
        part(centerParent, ribs, 0, side * (panelSize / 2 - .03), centerZ - .19, panelSize, .06, .05, castShadows);
        part(centerParent, ribs, side * (panelSize / 2 - .03), 0, centerZ - .19, .06, panelSize, .05, castShadows);

        for (const studOff of [-0.13, 0, 0.13]) {
          const hStud = new T.Mesh(bolt, ribs);
          hStud.position.set(studOff, side * surroundCenter, centerZ - .20);
          hStud.scale.set(0.36, 0.36, 0.45);
          centerParent.add(hStud);

          const vStud = new T.Mesh(bolt, ribs);
          vStud.position.set(side * surroundCenter, studOff, centerZ - .20);
          vStud.scale.set(0.36, 0.36, 0.45);
          centerParent.add(vStud);
        }
      }

      // Slim status LED strip inset at top edge of stationary hatch surround
      const ledMat = new T.MeshBasicMaterial({ color: '#7bf5e3' });
      const led = part(centerParent, ledMat, 0, HATCH / 2 + surroundWidth - .08, centerZ - .20, .85, .045, .03, false);
      statusBars.push(led);

      if (includePlaques) {
        const chalkCanvas = document.createElement('canvas');
        chalkCanvas.width = 256;
        chalkCanvas.height = 80;
        const chalkTex = new T.CanvasTexture(chalkCanvas);
        chalkTex.colorSpace = T.SRGBColorSpace;
        const chalkMat = new T.MeshBasicMaterial({
          map: chalkTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.92
        });
        const chalkMesh = new T.Mesh(new T.PlaneGeometry(1.65, 0.52), chalkMat);
        chalkMesh.position.set(0, HATCH / 2 + surroundWidth * 0.45, centerZ - 0.198);
        chalkMesh.rotation.y = Math.PI;
        chalkMesh.visible = false;
        centerParent.add(chalkMesh);
        chalkMarks.push({ mesh: chalkMesh, canvas: chalkCanvas, texture: chalkTex, mark: null });
      }

      // Hinged bulkhead hatch door assembly (pivots inward into the room along -X edge)
      const hingePivot = new T.Group();
      hingePivot.position.set(-HATCH / 2, 0, centerZ - .02);
      centerParent.add(hingePivot);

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

    return { group, frost, groutLightMat, faces, hatches, statusBars, doorControls, plaques, chalkMarks, traps, floorShellGroup, floorGridGroup, floorBreakTiles };
  }

  const primary = buildRig(true, true);
  const adjacent = buildRig(false, false);
  adjacent.group.visible = false;
  const primaryHatchOpen = [true, true, true, true, true, true];
  let preShiftActive = false;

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

  // Docked amber Bridge tunnel & glowing outer-shell exit portal (when opening a Bridge exit hatch)
  const bridgeExit = new T.Group();
  bridgeExit.visible = false;
  const ghostFigure = createGhostFigure(T);
  const bridgeMidZ = PITCH_HALF + ROOM_SIZE_FEET / 2;
  const bridgeFrameMat = new T.MeshStandardMaterial({
    color: '#c9883b',
    emissive: '#945218',
    emissiveIntensity: 0.55,
    metalness: 0.72,
    roughness: 0.36
  });
  part(bridgeExit, ribs, 0, -HALF - 0.12, bridgeMidZ, INTERIOR_SIZE_FEET, 0.24, ROOM_SIZE_FEET, false);
  part(bridgeExit, ribs, 0, HALF + 0.12, bridgeMidZ, INTERIOR_SIZE_FEET, 0.24, ROOM_SIZE_FEET, false);
  for (const s of [-1, 1]) {
    part(bridgeExit, bridgeFrameMat, s * (HALF - 0.35), 0, bridgeMidZ, 0.7, INTERIOR_SIZE_FEET, ROOM_SIZE_FEET - 1.2, false);
    part(bridgeExit, bronze, s * 2.1, 0, PITCH_HALF + 0.35, 0.35, 3.8, 0.45, false);
    part(bridgeExit, bronze, 0, s * 2.1, PITCH_HALF + 0.35, 3.8, 0.35, 0.45, false);
  }
  const exitPortal = new T.Mesh(
    new T.PlaneGeometry(6.8, 6.8),
    new T.MeshBasicMaterial({ color: new T.Color().setRGB(3.0, 3.5, 3.0), side: T.DoubleSide })
  );
  exitPortal.position.set(0, 0, farShellZ - 0.4);
  bridgeExit.add(exitPortal);

  // Diegetic Door B thermal tells (heat shimmer & cryo frost condensation inside the 1.5 ft crawlspace)
  const thermalTell = new T.Group();
  thermalTell.visible = false;
  let activeThermalKind = null;

  const heatGroup = new T.Group();
  const heatMatOuter = new T.MeshBasicMaterial({
    color: '#ff8a36',
    transparent: true,
    opacity: 0.24,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide
  });
  const heatMatInner = new T.MeshBasicMaterial({
    color: '#ffd285',
    transparent: true,
    opacity: 0.30,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide
  });
  const heatOuter = new T.Mesh(new T.PlaneGeometry(2.75, 2.75), heatMatOuter);
  heatOuter.position.set(0, 0, HALF + 1.38);
  const heatInner = new T.Mesh(new T.PlaneGeometry(2.1, 2.1), heatMatInner);
  heatInner.position.set(0, 0, HALF + 1.43);
  heatGroup.add(heatOuter, heatInner);

  const frostGroup = new T.Group();
  const frostMatVeil = new T.MeshBasicMaterial({
    color: '#aee9ff',
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: T.DoubleSide
  });
  const frostMatRim = new T.MeshBasicMaterial({
    color: '#dff6ff',
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    side: T.DoubleSide
  });
  const frostVeil = new T.Mesh(new T.PlaneGeometry(2.85, 2.85), frostMatVeil);
  frostVeil.position.set(0, 0, HALF + 1.40);
  const frostRim = new T.Mesh(new T.RingGeometry(1.12, 1.44, 4), frostMatRim);
  frostRim.rotation.z = Math.PI / 4;
  frostRim.position.set(0, 0, HALF + 1.44);
  frostGroup.add(frostVeil, frostRim);
  thermalTell.add(heatGroup, frostGroup);

  scene.add(primary.group, adjacent.group, shellVoid, bridgeExit, thermalTell, ghostFigure.root);

  const GROUT_BLEND = new T.Color('#f5ead8');
  const HEMI_BLEND = new T.Color('#d8d2c8');
  const AMBIENT_BLEND = new T.Color('#c8c2b8');
  const EMERGENCY_TINT = new T.Color('#ff6e36');
  const baseRoomColor = new T.Color('#dcebf7');
  const lightingColorScratch = new T.Color();
  const lightingModScratch = { panelIntensity: 1, lightScale: 1, emergencyBlend: 0 };
  const UP_AXIS = new T.Vector3(0, 1, 0);
  const FWD_AXIS = new T.Vector3(0, 0, 1);
  const scratchNormal = new T.Vector3();

  const roomColorHex = room => {
    const [x, y, z] = room;
    return COLORS[(x + 2 * y + 4 * z) % COLORS.length];
  };

  function syncWallPress(rig) {
    const closure = rig.traps.getPressClosure ? rig.traps.getPressClosure() : 0;
    const shift = closure * (HALF - 0.52);
    rig.faces[2].position.x = shift;
    rig.faces[3].position.x = -shift;
    const abyssOpen = Boolean(rig.traps.isAbyssVisible?.() && rig.traps.getAbyssDropDepth?.() > 0.01);
    const mangleHatch = rig.traps.isMangleVisible?.() ? (rig.traps.getMangleHatchDrop?.() ?? 0) : 0;
    rig.faces[4].visible = true;
    if (!abyssOpen && mangleHatch <= 0.01) {
      rig.floorShellGroup.visible = true;
      rig.floorGridGroup.visible = true;
      rig.floorGridGroup.position.z = 0;
      for (let i = 0; i < rig.floorBreakTiles.length; i++) {
        const tile = rig.floorBreakTiles[i];
        tile.group.position.set(tile.bx, tile.by, tile.bz);
        tile.group.rotation.set(0, 0, 0);
      }
    } else if (!abyssOpen && mangleHatch > 0.01) {
      // Mangle rollers: drop ONLY the real center floor hatch into the pit while keeping all 8 floor panels intact
      rig.floorShellGroup.visible = false;
      rig.floorGridGroup.visible = true;
      rig.floorGridGroup.position.z = 0;
      for (let i = 0; i < rig.floorBreakTiles.length; i++) {
        const tile = rig.floorBreakTiles[i];
        if (tile.gx === 1 && tile.gz === 1) {
          tile.group.position.set(tile.bx, tile.by, tile.bz + mangleHatch * 14);
          tile.group.rotation.set(mangleHatch * 1.1, 0, mangleHatch * 0.4);
        } else {
          tile.group.position.set(tile.bx, tile.by, tile.bz);
          tile.group.rotation.set(0, 0, 0);
        }
      }
    } else {
      rig.floorShellGroup.visible = false;
      const states = rig.traps.getAbyssTileStates?.();
      if (states) {
        for (let i = 0; i < rig.floorBreakTiles.length; i++) {
          const tile = rig.floorBreakTiles[i];
          for (let j = 0; j < states.length; j++) {
            const s = states[j];
            if (s.gx === tile.gx && s.gz === tile.gz) {
              tile.group.position.set(tile.bx + s.dx, tile.by + s.dz, tile.bz + s.dropY);
              tile.group.rotation.set(s.rx, s.rz, 0);
              break;
            }
          }
        }
      }
      const gridDropY = rig.traps.getAbyssGridDropY?.() ?? 0;
      rig.floorGridGroup.position.z = gridDropY;
      rig.floorGridGroup.visible = gridDropY < 44;
    }
  }

  function applyRoomState(rig, room, openStates, trapType) {
    const hex = roomColorHex(room);
    if (rig === primary) baseRoomColor.set(hex);
    rig.frost.color.set(hex);
    rig.frost.emissive.set(hex);
    rig.groutLightMat.color.set(hex).lerp(GROUT_BLEND, 0.25);
    for (let i = 0; i < 6; i++) {
      const open = openStates[i];
      if (rig === primary) primaryHatchOpen[i] = Boolean(open);
      rig.hatches[i].material = open ? bronze : sealed;
      if (rig !== primary || !preShiftActive) {
        rig.statusBars[i].material.color.setRGB(...(open ? [0.65, 2.2, 1.95] : [2.1, 0.52, 0.34]));
      }
      rig.doorControls[i].hingePivot.visible = true;
      rig.doorControls[i].hingePivot.rotation.y = 0;
      rig.doorControls[i].wheelGroup.rotation.z = 0;
      rig.doorControls[i].backWheelGroup.rotation.z = 0;
    }
    rig.traps.setType(trapType);
    syncWallPress(rig);
    return hex;
  }

  return {
    scene,
    hatches: primary.hatches,
    setColor(room) {
      const hex = roomColorHex(room);
      baseRoomColor.set(hex);
      primary.frost.color.set(hex);
      primary.frost.emissive.set(hex);
      primary.groutLightMat.color.set(hex).lerp(GROUT_BLEND, 0.25);
      hemi.color.set(hex).lerp(HEMI_BLEND, 0.35);
      hemi.groundColor.set(hex).multiplyScalar(0.45);
      ambient.color.set(hex).lerp(AMBIENT_BLEND, 0.40);
    },
    updateDynamicLighting({
      timeSec = 0,
      brownoutRemaining = 0,
      preShiftIntensity = 0,
      emergency = false,
      reducedMotion = false
    } = {}) {
      computeChamberLightingModulation({
        timeSec,
        brownoutRemaining,
        preShiftIntensity,
        emergency,
        reducedMotion
      }, lightingModScratch);
      primary.frost.emissiveIntensity = 0.62 * lightingModScratch.panelIntensity;
      lightingColorScratch.copy(baseRoomColor).lerp(EMERGENCY_TINT, lightingModScratch.emergencyBlend);
      primary.frost.emissive.copy(lightingColorScratch);
      hemi.color.copy(lightingColorScratch).lerp(HEMI_BLEND, 0.35);
      ambient.color.copy(lightingColorScratch).lerp(AMBIENT_BLEND, 0.40);
      hemi.intensity = 0.90 * lightingModScratch.lightScale;
      ambient.intensity = 0.42 * lightingModScratch.lightScale;
    },
    setHatch(index, open) {
      primaryHatchOpen[index] = Boolean(open);
      primary.hatches[index].material = open ? bronze : sealed;
      if (!preShiftActive) {
        primary.statusBars[index].material.color.setRGB(...(open ? [0.65, 2.2, 1.95] : [2.1, 0.52, 0.34]));
      }
    },
    setHatchChalkMark(index, mark) {
      const entry = primary.chalkMarks?.[index];
      if (!entry) return;
      const next = mark && mark !== 'CLEAR' ? mark : null;
      if (!next) {
        entry.mark = null;
        entry.mesh.visible = false;
        return;
      }
      if (entry.mark !== next) {
        entry.mark = next;
        drawChalkMarkCanvas(entry.canvas, next);
        entry.texture.needsUpdate = true;
      }
      entry.mesh.visible = true;
    },
    setPreShiftTell(intensity = 0, timeSec = 0, reducedMotion = false) {
      if (!(intensity > 0)) {
        if (preShiftActive) {
          preShiftActive = false;
          primary.group.position.set(0, 0, 0);
          for (let i = 0; i < 6; i++) {
            primary.statusBars[i].material.color.setRGB(...(primaryHatchOpen[i] ? [0.65, 2.2, 1.95] : [2.1, 0.52, 0.34]));
          }
        }
        return;
      }
      preShiftActive = true;
      const k = Math.max(0, Math.min(1, intensity));
      const pulse = reducedMotion
        ? 0.78
        : (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * (5 + k * 12))));
      for (let i = 0; i < 6; i++) {
        primary.statusBars[i].material.color.setRGB(2.45 * pulse, 1.48 * pulse, 0.18 * pulse);
      }
      if (reducedMotion) {
        primary.group.position.set(0, 0, 0);
      } else {
        const amp = 0.018 * k;
        primary.group.position.set(
          Math.sin(timeSec * 53) * amp,
          Math.cos(timeSec * 47) * amp * 0.65,
          Math.sin(timeSec * 61) * amp
        );
      }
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
      thermalTell.visible = false;
      activeThermalKind = null;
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
      syncWallPress(primary);
    },
    setTrapTarget(x, z, yaw) {
      primary.traps.setTargetPose?.(x, z, yaw);
    },
    setThresholdPlaque(faceIndex, codes, visible = true) {
      const entry = primary.plaques[faceIndex];
      if (!entry) return;
      entry.group.visible = visible;
      if (!visible) return;
      const key = codes.join('/');
      if (entry.key === key) return;
      entry.key = key;
      drawPlaqueCanvas(entry.canvas, entry.bumpCanvas, codes);
      entry.texture.needsUpdate = true;
      entry.bumpTexture.needsUpdate = true;
    },
    triggerTrap(now) {
      primary.traps.trigger(now);
    },
    triggerAdjacentTrap(now) {
      adjacent.traps.trigger(now);
    },
    showTrapAftermath(now = performance.now()) {
      primary.traps.showAftermath?.(now);
      syncWallPress(primary);
    },
    showAdjacentTrapAftermath(now = performance.now()) {
      adjacent.traps.showAftermath?.(now);
      syncWallPress(adjacent);
    },
    setThrownBootPose(x, y, z, rx, ry, rz, visible = true) {
      thrownBoot.position.set(x, y, z);
      thrownBoot.rotation.set(rx, ry, rz);
      thrownBoot.visible = visible;
    },
    setThrownBootWarm(isWarm = false) {
      const hex = isWarm ? 0xff7722 : 0x000000;
      const intensity = isWarm ? 1.85 : 0;
      for (const child of thrownBoot.children) {
        if (child.material?.emissive) {
          child.material.emissive.setHex(hex);
          child.material.emissiveIntensity = intensity;
        }
      }
    },
    hideThrownBoot() {
      thrownBoot.visible = false;
    },
    showFallen(x, z, yaw) {
      fallenFigure.position.set(x, -HALF + 0.02, z);
      fallenFigure.rotation.y = yaw;
      fallenFigure.userData.resetPose?.();
      fallenFigure.visible = true;
    },
    setFallenVerticalOffset(dy = 0) {
      fallenFigure.position.y = -HALF + 0.02 + dy;
    },
    setFallenHeadVisible(visible) {
      fallenFigure.userData.setHeadVisible?.(visible);
    },
    getFloodDepth() {
      return primary.traps.getFloodDepth?.() ?? null;
    },
    updateFallenPose(phase, elapsed, trapType, dtSec = null, waterDepth = null) {
      fallenFigure.userData.setPose?.(
        phase,
        elapsed,
        trapType,
        dtSec,
        fallenFigure.position.x,
        fallenFigure.position.z,
        fallenFigure.rotation.y,
        waterDepth
      );
    },
    getFallenFocus(out) {
      if (!fallenFigure.userData.getFocusLocal) return out;
      fallenFigure.userData.getFocusLocal(out);
      const lx = out.x;
      const lz = out.z;
      const yaw = fallenFigure.rotation.y;
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      out.x = fallenFigure.position.x + lx * c + lz * s;
      out.y = fallenFigure.position.y + out.y;
      out.z = fallenFigure.position.z - lx * s + lz * c;
      return out;
    },
    hideFallen() {
      fallenFigure.position.y = -HALF + 0.02;
      fallenFigure.userData.setHeadVisible?.(true);
      fallenFigure.visible = false;
    },
    setGhostPose(pose) {
      ghostFigure.setPose(pose);
    },
    hideGhost() {
      ghostFigure.root.visible = false;
    },
    stageAdjacent(nextRoom, offsetVec, openStates, trapType) {
      shellVoid.visible = false;
      bridgeExit.visible = false;
      adjacent.group.position.copy(offsetVec);
      adjacent.group.visible = true;
      applyRoomState(adjacent, nextRoom, openStates, trapType);
    },
    stageShellVoid(faceIndex) {
      adjacent.group.visible = false;
      bridgeExit.visible = false;
      thermalTell.visible = false;
      activeThermalKind = null;
      const axis = worldAxis(Math.floor(faceIndex / 2));
      const sign = faceIndex % 2 ? 1 : -1;
      scratchNormal.set(0, 0, 0).setComponent(axis, sign);
      if (scratchNormal.z < -0.5) shellVoid.quaternion.setFromAxisAngle(UP_AXIS, Math.PI);
      else shellVoid.quaternion.setFromUnitVectors(FWD_AXIS, scratchNormal);
      shellVoid.visible = true;
    },
    stageBridgeExit(faceIndex) {
      adjacent.group.visible = false;
      shellVoid.visible = false;
      thermalTell.visible = false;
      activeThermalKind = null;
      const axis = worldAxis(Math.floor(faceIndex / 2));
      const sign = faceIndex % 2 ? 1 : -1;
      scratchNormal.set(0, 0, 0).setComponent(axis, sign);
      if (scratchNormal.z < -0.5) bridgeExit.quaternion.setFromAxisAngle(UP_AXIS, Math.PI);
      else bridgeExit.quaternion.setFromUnitVectors(FWD_AXIS, scratchNormal);
      bridgeExit.visible = true;
    },
    setCrawlspaceThermalTell(faceIndex, trapType) {
      const kind = classifyThermalTell(trapType);
      if (!kind || !Number.isInteger(faceIndex) || faceIndex < 0 || faceIndex > 5) {
        thermalTell.visible = false;
        activeThermalKind = null;
        return;
      }
      const axis = worldAxis(Math.floor(faceIndex / 2));
      const sign = faceIndex % 2 ? 1 : -1;
      scratchNormal.set(0, 0, 0).setComponent(axis, sign);
      if (scratchNormal.z < -0.5) thermalTell.quaternion.setFromAxisAngle(UP_AXIS, Math.PI);
      else thermalTell.quaternion.setFromUnitVectors(FWD_AXIS, scratchNormal);
      heatGroup.visible = kind === 'heat';
      frostGroup.visible = kind === 'frost';
      thermalTell.visible = true;
      activeThermalKind = kind;
    },
    clearAdjacent() {
      adjacent.group.visible = false;
      shellVoid.visible = false;
      bridgeExit.visible = false;
      thermalTell.visible = false;
      activeThermalKind = null;
    },
    update(time, { animateDust = true } = {}) {
      if (animateDust) {
        dust.rotation.y = time * 0.000018;
        dust.position.y = Math.sin(time * 0.0004) * 0.18;
        if (thermalTell.visible && activeThermalKind === 'heat') {
          const tSec = time * 0.001;
          heatOuter.position.y = Math.sin(tSec * 7.2) * 0.055;
          heatInner.position.y = Math.cos(tSec * 9.4) * 0.045;
          heatMatOuter.opacity = 0.20 + 0.09 * Math.sin(tSec * 11.0);
          heatMatInner.opacity = 0.26 + 0.10 * Math.cos(tSec * 13.5);
        } else if (thermalTell.visible && activeThermalKind === 'frost') {
          const tSec = time * 0.001;
          frostMatVeil.opacity = 0.28 + 0.06 * Math.sin(tSec * 3.2);
          frostMatRim.opacity = 0.24 + 0.05 * Math.cos(tSec * 2.5);
        }
      }
      primary.traps.update(time);
      adjacent.traps.update(time);
      syncWallPress(primary);
      syncWallPress(adjacent);
    }
  };
}
