const ACES_DEFAULT_EXPOSURE = 1.08;

export function createEnvironmentMap(T, renderer) {
  const pmrem = new T.PMREMGenerator(renderer);
  const envScene = new T.Scene();
  envScene.background = new T.Color('#04080d');

  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = cardCanvas.height = 128;
  const cCtx = cardCanvas.getContext('2d');
  const cGrad = cCtx.createRadialGradient(64, 64, 6, 64, 64, 64);
  cGrad.addColorStop(0, '#ffffff');
  cGrad.addColorStop(0.55, '#888888');
  cGrad.addColorStop(1, '#000000');
  cCtx.fillStyle = cGrad;
  cCtx.fillRect(0, 0, 128, 128);
  const cardMap = new T.CanvasTexture(cardCanvas);

  const panelGeo = new T.PlaneGeometry(1, 1);
  const panels = [
    // Overhead cool key softbox
    { pos: [0, 14, 0], rot: [Math.PI / 2, 0, 0], scale: [22, 22, 1], color: [2.4, 3.2, 3.6] },
    // Rim cyan strip (+X / +Z)
    { pos: [14, 4, 10], rot: [0, -Math.PI * 0.68, 0], scale: [14, 16, 1], color: [1.7, 3.1, 3.4] },
    // Cool slate fill (-X)
    { pos: [-15, 2, -4], rot: [0, Math.PI * 0.45, 0], scale: [18, 14, 1], color: [0.9, 1.4, 1.9] },
    // Warm tungsten accent strip (-Z / +Y)
    { pos: [6, -3, -15], rot: [0, 0, 0], scale: [14, 8, 1], color: [2.4, 1.5, 0.7] },
    // Deep teal ground bounce
    { pos: [0, -14, 0], rot: [-Math.PI / 2, 0, 0], scale: [24, 24, 1], color: [0.3, 0.6, 0.7] }
  ];
  const materials = [];
  for (const spec of panels) {
    const mat = new T.MeshBasicMaterial({ map: cardMap, side: T.DoubleSide });
    mat.color.setRGB(...spec.color);
    materials.push(mat);
    const mesh = new T.Mesh(panelGeo, mat);
    mesh.position.set(...spec.pos);
    mesh.rotation.set(...spec.rot);
    mesh.scale.set(...spec.scale);
    envScene.add(mesh);
  }

  const target = pmrem.fromScene(envScene, 0.04);
  panelGeo.dispose();
  cardMap.dispose();
  for (const mat of materials) mat.dispose();
  pmrem.dispose();
  return target.texture;
}

export function createChamberEnvironmentMap(T, renderer) {
  const pmrem = new T.PMREMGenerator(renderer);
  const envScene = new T.Scene();
  envScene.background = new T.Color('#1e2022');

  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = wallCanvas.height = 128;
  const ctx = wallCanvas.getContext('2d');
  ctx.fillStyle = '#1e2022';
  ctx.fillRect(0, 0, 128, 128);

  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, '#86827c');
  grad.addColorStop(0.55, '#62605c');
  grad.addColorStop(1, '#3e3e3e');
  ctx.fillStyle = grad;
  ctx.fillRect(6, 6, 116, 116);

  const wallTex = new T.CanvasTexture(wallCanvas);
  const wallGeo = new T.BoxGeometry(16, 16, 16);
  const wallMat = new T.MeshBasicMaterial({ map: wallTex, side: T.BackSide });
  envScene.add(new T.Mesh(wallGeo, wallMat));

  const target = pmrem.fromScene(envScene, 0.04);
  wallGeo.dispose();
  wallMat.dispose();
  wallTex.dispose();
  pmrem.dispose();
  return target.texture;
}

export function createBrushedMetalMaps(T) {
  const size = 256;
  const roughCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  roughCanvas.width = roughCanvas.height = size;
  bumpCanvas.width = bumpCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  rCtx.fillStyle = '#888';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1100; i++) {
    const y = Math.floor(rand() * size);
    const x = Math.floor(rand() * size);
    const len = 18 + Math.floor(rand() * 72);
    const vR = 95 + Math.floor(rand() * 90);
    const vB = 112 + Math.floor(rand() * 34);
    rCtx.fillStyle = `rgb(${vR},${vR},${vR})`;
    rCtx.fillRect(x, y, len, 1);
    bCtx.fillStyle = `rgb(${vB},${vB},${vB})`;
    bCtx.fillRect(x, y, len, 1);
  }

  const roughnessMap = new T.CanvasTexture(roughCanvas);
  const bumpMap = new T.CanvasTexture(bumpCanvas);
  for (const tex of [roughnessMap, bumpMap]) {
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = 4;
  }
  return { roughnessMap, bumpMap };
}

export function createPodMaps(T) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  const emissiveCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  for (const c of [colorCanvas, emissiveCanvas, roughCanvas, bumpCanvas]) {
    c.width = c.height = size;
  }

  const cCtx = colorCanvas.getContext('2d');
  const eCtx = emissiveCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');

  // Outer machined chassis base
  cCtx.fillStyle = '#5c717a';
  cCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#060a0d';
  eCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#5c5c5c'; // ~0.36 metallic sheen
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#dcdcdc';
  bCtx.fillRect(0, 0, size, size);

  // Outer perimeter bevel & shadow groove
  cCtx.strokeStyle = '#1d272d';
  cCtx.lineWidth = 14;
  cCtx.strokeRect(7, 7, size - 14, size - 14);
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 14;
  bCtx.strokeRect(7, 7, size - 14, size - 14);

  // Structural corner gussets
  cCtx.fillStyle = '#3c4d55';
  bCtx.fillStyle = '#f2f2f2';
  for (const [cx, cy] of [[0, 0], [size - 56, 0], [0, size - 56], [size - 56, size - 56]]) {
    cCtx.fillRect(cx + 12, cy + 12, 44, 44);
    bCtx.fillRect(cx + 12, cy + 12, 44, 44);
  }

  // 3x3 recessed backlit chamber panels
  const margin = 38;
  const span = size - margin * 2;
  const cell = span / 3;
  const pad = 10;
  for (let gx = 0; gx < 3; gx++) {
    for (let gy = 0; gy < 3; gy++) {
      const px = margin + gx * cell + pad;
      const py = margin + gy * cell + pad;
      const pw = cell - pad * 2;
      const ph = cell - pad * 2;

      if (gx === 1 && gy === 1) {
        // Center hatch bulkhead bay
        cCtx.fillStyle = '#2b3940';
        cCtx.fillRect(px - 2, py - 2, pw + 4, ph + 4);
        bCtx.fillStyle = '#606060';
        bCtx.fillRect(px - 2, py - 2, pw + 4, ph + 4);
        rCtx.fillStyle = '#747474';
        rCtx.fillRect(px - 2, py - 2, pw + 4, ph + 4);

        // Hatch circular ring & locking collar
        const mid = size / 2;
        cCtx.strokeStyle = '#9bb8c2';
        cCtx.lineWidth = 6;
        cCtx.strokeRect(px + 14, py + 14, pw - 28, ph - 28);
        cCtx.beginPath();
        cCtx.arc(mid, mid, pw * 0.24, 0, Math.PI * 2);
        cCtx.strokeStyle = '#cfe4eb';
        cCtx.lineWidth = 5;
        cCtx.stroke();

        eCtx.strokeStyle = '#78b8c4';
        eCtx.lineWidth = 3;
        eCtx.beginPath();
        eCtx.arc(mid, mid, pw * 0.24, 0, Math.PI * 2);
        eCtx.stroke();

        bCtx.strokeStyle = '#ffffff';
        bCtx.lineWidth = 6;
        bCtx.beginPath();
        bCtx.arc(mid, mid, pw * 0.24, 0, Math.PI * 2);
        bCtx.stroke();
        continue;
      }

      // Frosted backlit sub-panel gradient
      const cx = px + pw / 2;
      const cy = py + ph / 2;
      const grad = cCtx.createRadialGradient(cx, cy, 4, cx, cy, pw * 0.7);
      grad.addColorStop(0, '#eef7fa');
      grad.addColorStop(0.65, '#a8bec6');
      grad.addColorStop(1, '#586e77');
      cCtx.fillStyle = grad;
      cCtx.fillRect(px, py, pw, ph);

      // Emissive backlight core
      const eGrad = eCtx.createRadialGradient(cx, cy, 3, cx, cy, pw * 0.68);
      eGrad.addColorStop(0, '#ffffff');
      eGrad.addColorStop(0.55, '#9cb6be');
      eGrad.addColorStop(1, '#202e34');
      eCtx.fillStyle = eGrad;
      eCtx.fillRect(px, py, pw, ph);

      // Recessed panel bump & frosted roughness
      bCtx.fillStyle = '#909090';
      bCtx.fillRect(px, py, pw, ph);
      rCtx.fillStyle = '#b4b4b4';
      rCtx.fillRect(px, py, pw, ph);

      // Micro circuit trace silhouette
      cCtx.strokeStyle = '#2f3d44';
      cCtx.lineWidth = 2.5;
      cCtx.strokeRect(px + 10, py + 10, pw - 20, ph - 20);
      eCtx.strokeStyle = '#151f24';
      eCtx.lineWidth = 3;
      eCtx.strokeRect(px + 10, py + 10, pw - 20, ph - 20);

      eCtx.beginPath();
      eCtx.moveTo(px + 10, cy);
      eCtx.lineTo(px + pw * 0.36, cy);
      eCtx.lineTo(px + pw * 0.45, py + ph * 0.34);
      eCtx.lineTo(px + pw * 0.66, py + ph * 0.34);
      eCtx.stroke();
    }
  }

  const map = new T.CanvasTexture(colorCanvas);
  map.colorSpace = T.SRGBColorSpace;
  const emissiveMap = new T.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = T.SRGBColorSpace;
  const roughnessMap = new T.CanvasTexture(roughCanvas);
  const bumpMap = new T.CanvasTexture(bumpCanvas);

  for (const tex of [map, emissiveMap, roughnessMap, bumpMap]) {
    tex.anisotropy = 4;
  }
  return { map, emissiveMap, roughnessMap, bumpMap };
}

export function createCinematicHullMaps(T) {
  const size = 512;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    return [c, c.getContext('2d')];
  };
  const [colorCanvas, cCtx] = make();
  const [emissiveCanvas, eCtx] = make();
  const [roughCanvas, rCtx] = make();
  const [bumpCanvas, bCtx] = make();

  // Dark brushed titanium / gunmetal industrial hull base
  cCtx.fillStyle = '#4e5962';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#848484';
  rCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#030506';
  eCtx.fillRect(0, 0, size, size);

  // Subtle anisotropic brushed-metal streaks & micro-grit
  let seed = 4201;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 18 + rand() * 75;
    const shade = 70 + Math.floor(rand() * 44);
    cCtx.fillStyle = `rgba(${shade}, ${shade + 6}, ${shade + 12}, 0.16)`;
    cCtx.fillRect(x, y, w, 1.5);
    const bShade = 68 + Math.floor(rand() * 45);
    bCtx.fillStyle = `rgba(${bShade}, ${bShade}, ${bShade}, 0.22)`;
    bCtx.fillRect(x, y, w, 1.5);
  }

  // Deep recessed perimeter flange & corner grime weathering
  const edgeGrad = cCtx.createRadialGradient(size / 2, size / 2, size * 0.22, size / 2, size / 2, size * 0.72);
  edgeGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
  edgeGrad.addColorStop(1, 'rgba(8,11,14,0.46)');
  cCtx.fillStyle = edgeGrad;
  cCtx.fillRect(0, 0, size, size);

  // Heavy structural frame & corner bolted anchor plates
  cCtx.strokeStyle = '#1f262b';
  cCtx.lineWidth = 22;
  cCtx.strokeRect(11, 11, size - 22, size - 22);
  bCtx.strokeStyle = '#141414';
  bCtx.lineWidth = 22;
  bCtx.strokeRect(11, 11, size - 22, size - 22);
  rCtx.strokeStyle = '#cfcfcf';
  rCtx.lineWidth = 22;
  rCtx.strokeRect(11, 11, size - 22, size - 22);

  // Raised steel inner lip
  cCtx.strokeStyle = '#8b99a3';
  cCtx.lineWidth = 6;
  cCtx.strokeRect(24, 24, size - 48, size - 48);
  bCtx.strokeStyle = '#e0e0e0';
  bCtx.lineWidth = 7;
  bCtx.strokeRect(24, 24, size - 48, size - 48);
  rCtx.strokeStyle = '#4c4c4c';
  rCtx.lineWidth = 6;
  rCtx.strokeRect(24, 24, size - 48, size - 48);

  // Corner anchor plates with machined rivet studs
  for (const [cx, cy] of [[0, 0], [size - 64, 0], [0, size - 64], [size - 64, size - 64]]) {
    cCtx.fillStyle = '#73818b';
    cCtx.fillRect(cx + 12, cy + 12, 52, 52);
    bCtx.fillStyle = '#cfcfcf';
    bCtx.fillRect(cx + 12, cy + 12, 52, 52);
    rCtx.fillStyle = '#565656';
    rCtx.fillRect(cx + 12, cy + 12, 52, 52);
    for (const [bx, by] of [[22, 22], [54, 22], [22, 54], [54, 54]]) {
      cCtx.fillStyle = '#b4c2cb';
      cCtx.beginPath();
      cCtx.arc(cx + bx, cy + by, 4.2, 0, Math.PI * 2);
      cCtx.fill();
      bCtx.fillStyle = '#ffffff';
      bCtx.beginPath();
      bCtx.arc(cx + bx, cy + by, 4.2, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  // 3x3 recessed armored hull bays
  const margin = 38;
  const span = size - margin * 2;
  const cell = span / 3;
  const pad = 10;
  const mid = size / 2;
  for (let gx = 0; gx < 3; gx++) {
    for (let gy = 0; gy < 3; gy++) {
      const px = margin + gx * cell + pad;
      const py = margin + gy * cell + pad;
      const pw = cell - pad * 2;
      const ph = cell - pad * 2;

      // Seam trench around every sub-panel
      cCtx.strokeStyle = '#181e23';
      cCtx.lineWidth = 5;
      cCtx.strokeRect(px - 2, py - 2, pw + 4, ph + 4);
      bCtx.strokeStyle = '#121212';
      bCtx.lineWidth = 6;
      bCtx.strokeRect(px - 2, py - 2, pw + 4, ph + 4);

      if (gx === 1 && gy === 1) {
        // Central heavy pressure-hatch bulkhead bay + collar spokes
        cCtx.fillStyle = '#2d373f';
        cCtx.fillRect(px, py, pw, ph);
        bCtx.fillStyle = '#383838';
        bCtx.fillRect(px, py, pw, ph);
        rCtx.fillStyle = '#626262';
        rCtx.fillRect(px, py, pw, ph);

        cCtx.strokeStyle = '#8b9ba6';
        cCtx.lineWidth = 7;
        cCtx.beginPath();
        cCtx.arc(mid, mid, pw * 0.34, 0, Math.PI * 2);
        cCtx.stroke();
        bCtx.strokeStyle = '#f2f2f2';
        bCtx.lineWidth = 8;
        bCtx.beginPath();
        bCtx.arc(mid, mid, pw * 0.34, 0, Math.PI * 2);
        bCtx.stroke();
        rCtx.strokeStyle = '#404040';
        rCtx.lineWidth = 7;
        rCtx.beginPath();
        rCtx.arc(mid, mid, pw * 0.34, 0, Math.PI * 2);
        rCtx.stroke();

        // Locking spokes & warm practical center collar ring
        for (let a = 0; a < 4; a++) {
          const ang = a * Math.PI / 2 + Math.PI / 4;
          const x1 = mid + Math.cos(ang) * (pw * 0.14);
          const y1 = mid + Math.sin(ang) * (pw * 0.14);
          const x2 = mid + Math.cos(ang) * (pw * 0.42);
          const y2 = mid + Math.sin(ang) * (pw * 0.42);
          cCtx.strokeStyle = '#9aaab5';
          cCtx.lineWidth = 5;
          cCtx.beginPath();
          cCtx.moveTo(x1, y1);
          cCtx.lineTo(x2, y2);
          cCtx.stroke();
          bCtx.strokeStyle = '#ffffff';
          bCtx.lineWidth = 5;
          bCtx.beginPath();
          bCtx.moveTo(x1, y1);
          bCtx.lineTo(x2, y2);
          bCtx.stroke();
        }
        eCtx.strokeStyle = '#92cfd6';
        eCtx.lineWidth = 3.5;
        eCtx.beginPath();
        eCtx.arc(mid, mid, pw * 0.25, 0, Math.PI * 2);
        eCtx.stroke();
        continue;
      }

      // Outer beveled steel armor plate with dark louvered vents
      const grad = cCtx.createLinearGradient(px, py, px + pw, py + ph);
      grad.addColorStop(0, '#72808b');
      grad.addColorStop(0.55, '#59656f');
      grad.addColorStop(1, '#39424a');
      cCtx.fillStyle = grad;
      cCtx.fillRect(px, py, pw, ph);

      bCtx.fillStyle = '#9c9c9c';
      bCtx.fillRect(px + 3, py + 3, pw - 6, ph - 6);
      rCtx.fillStyle = '#6c6c6c';
      rCtx.fillRect(px + 3, py + 3, pw - 6, ph - 6);

      // Horizontal machined vent louvers + subtle practical bulkhead light slit
      for (let row = 0; row < 4; row++) {
        const ly = py + 22 + row * 20;
        cCtx.fillStyle = '#20262b';
        cCtx.fillRect(px + 18, ly, pw - 36, 7);
        bCtx.fillStyle = '#181818';
        bCtx.fillRect(px + 18, ly, pw - 36, 7);
        rCtx.fillStyle = '#c8c8c8';
        rCtx.fillRect(px + 18, ly, pw - 36, 7);
      }
      eCtx.fillStyle = '#709aa2';
      eCtx.fillRect(px + pw * 0.26, py + ph - 18, pw * 0.48, 4);
    }
  }

  const map = new T.CanvasTexture(colorCanvas);
  map.colorSpace = T.SRGBColorSpace;
  const emissiveMap = new T.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = T.SRGBColorSpace;
  const roughnessMap = new T.CanvasTexture(roughCanvas);
  const bumpMap = new T.CanvasTexture(bumpCanvas);

  for (const tex of [map, emissiveMap, roughnessMap, bumpMap]) {
    tex.anisotropy = 8;
  }
  return { map, emissiveMap, roughnessMap, bumpMap };
}

export function createInstancedGlowMaterial(T, options = {}) {
  const material = new T.MeshStandardMaterial({
    emissive: new T.Color('#ffffff'),
    emissiveIntensity: 1.0,
    ...options
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float instanceGlow;
        varying float vInstanceGlow;
        varying vec3 vPodEmissiveColor;`
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        vInstanceGlow = instanceGlow;
        #ifdef USE_INSTANCING_COLOR
          vPodEmissiveColor = instanceColor.xyz;
        #else
          vPodEmissiveColor = vec3(1.0);
        #endif`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vInstanceGlow;
        varying vec3 vPodEmissiveColor;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance *= vPodEmissiveColor * vInstanceGlow;`
      );
  };
  material.customProgramCacheKey = () => 'instanced-pod-glow-v1';
  return material;
}

export function attachInstanceGlow(T, geometry, count, defaultGlow = 0.25) {
  const array = new Float32Array(count);
  array.fill(defaultGlow);
  const attr = new T.InstancedBufferAttribute(array, 1);
  attr.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('instanceGlow', attr);
  return attr;
}

export function createAtmosphericDust(T, {
  count = 420,
  span = 460,
  size = 2.6,
  color = '#a6f2eb',
  opacity = 0.42,
  seed = 42
} = {}) {
  const positions = new Float32Array(count * 3);
  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (rand() - 0.5) * span;
    positions[i * 3 + 1] = (rand() - 0.5) * span;
    positions[i * 3 + 2] = (rand() - 0.5) * span;
  }

  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = spriteCanvas.height = 32;
  const ctx = spriteCanvas.getContext('2d');
  const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(220,250,255,0.55)');
  grad.addColorStop(1, 'rgba(220,250,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const map = new T.CanvasTexture(spriteCanvas);

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  const material = new T.PointsMaterial({
    color,
    size,
    map,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: T.AdditiveBlending,
    sizeAttenuation: true
  });
  const points = new T.Points(geometry, material);
  points.name = 'Atmospheric dust';
  points.frustumCulled = false;
  return points;
}

export function createCinematicPipeline(T, renderer) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = ACES_DEFAULT_EXPOSURE;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const isWebGL2 = renderer.capabilities.isWebGL2;
  const maxSamples = isWebGL2 ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0;
  let width = 1;
  let height = 1;

  const rtParams = {
    type: T.HalfFloatType,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false
  };
  const sceneTarget = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
    samples: maxSamples
  });
  const brightTarget = new T.WebGLRenderTarget(1, 1, rtParams);
  const blurTargetA = new T.WebGLRenderTarget(1, 1, rtParams);
  const blurTargetB = new T.WebGLRenderTarget(1, 1, rtParams);
  const streakTargetA = new T.WebGLRenderTarget(1, 1, rtParams);
  const streakTargetB = new T.WebGLRenderTarget(1, 1, rtParams);
  const motionTarget = new T.WebGLRenderTarget(1, 1, rtParams);
  const fxaaTarget = new T.WebGLRenderTarget(1, 1, rtParams);

  const quadGeo = new T.PlaneGeometry(2, 2);
  const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadScene = new T.Scene();
  const quadMesh = new T.Mesh(quadGeo);
  quadMesh.frustumCulled = false;
  quadScene.add(quadMesh);

  const fullscreenVert = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  const extractMat = new T.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uThreshold: { value: 0.78 },
      uKnee: { value: 0.38 }
    },
    vertexShader: fullscreenVert,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uThreshold;
      uniform float uKnee;
      varying vec2 vUv;
      void main() {
        vec4 texel = texture2D(tDiffuse, vUv);
        vec3 c = texel.rgb;
        float br = max(c.r, max(c.g, c.b));
        float rq = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
        rq = (rq * rq) / (4.0 * uKnee + 0.0001);
        float weight = max(rq, br - uThreshold) / max(br, 0.0001);
        gl_FragColor = vec4(c * clamp(weight, 0.0, 4.0), texel.a);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });

  const blurMat = new T.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uDirection: { value: new T.Vector2(1, 0) },
      uResolution: { value: new T.Vector2(1, 1) }
    },
    vertexShader: fullscreenVert,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uDirection;
      uniform vec2 uResolution;
      varying vec2 vUv;
      void main() {
        vec2 off1 = 1.3846153846 * uDirection / uResolution;
        vec2 off2 = 3.2307692308 * uDirection / uResolution;
        vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.2270270270;
        sum += texture2D(tDiffuse, vUv + off1).rgb * 0.3162162162;
        sum += texture2D(tDiffuse, vUv - off1).rgb * 0.3162162162;
        sum += texture2D(tDiffuse, vUv + off2).rgb * 0.0702702703;
        sum += texture2D(tDiffuse, vUv - off2).rgb * 0.0702702703;
        gl_FragColor = vec4(sum, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });

  const motionBlurMat = new T.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uVelocity: { value: new T.Vector2() },
      uRadial: { value: 0 }
    },
    vertexShader: fullscreenVert,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uVelocity;
      uniform float uRadial;
      varying vec2 vUv;
      void main() {
        vec2 vel = uVelocity + (vUv - 0.5) * uRadial;
        float speed = length(vel);
        if (speed < 0.00035) {
          gl_FragColor = texture2D(tDiffuse, vUv);
          return;
        }
        vel = vel * (min(speed, 0.0048) / speed);
        vec3 acc = vec3(0.0);
        float wsum = 0.0;
        for (int i = 0; i < 8; i++) {
          float fi = (float(i) / 7.0) - 0.5;
          float w = 1.0 - abs(fi) * 0.7;
          vec2 uv = clamp(vUv + vel * fi, vec2(0.001), vec2(0.999));
          acc += texture2D(tDiffuse, uv).rgb * w;
          wsum += w;
        }
        gl_FragColor = vec4(acc / wsum, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });

  const fxaaMat = new T.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uInvResolution: { value: new T.Vector2(1 / 1280, 1 / 720) }
    },
    vertexShader: fullscreenVert,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uInvResolution;
      varying vec2 vUv;

      float hdrLuma(vec3 c) {
        vec3 t = max(c, vec3(0.0));
        t = t / (1.0 + t);
        return dot(t, vec3(0.299, 0.587, 0.114));
      }

      void main() {
        vec3 rgbM = texture2D(tDiffuse, vUv).rgb;
        float lumaNW = hdrLuma(texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * uInvResolution).rgb);
        float lumaNE = hdrLuma(texture2D(tDiffuse, vUv + vec2( 1.0, -1.0) * uInvResolution).rgb);
        float lumaSW = hdrLuma(texture2D(tDiffuse, vUv + vec2(-1.0,  1.0) * uInvResolution).rgb);
        float lumaSE = hdrLuma(texture2D(tDiffuse, vUv + vec2( 1.0,  1.0) * uInvResolution).rgb);
        float lumaM  = hdrLuma(rgbM);

        float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
        float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
        float lumaRange = lumaMax - lumaMin;

        if (lumaRange < max(0.0312, lumaMax * 0.125)) {
          gl_FragColor = vec4(rgbM, 1.0);
          return;
        }

        vec2 dir;
        dir.x = -((lumaNW + lumaNE) - (lumaSW + lumaSE));
        dir.y =  ((lumaNW + lumaSW) - (lumaNE + lumaSE));

        float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
        float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
        dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * uInvResolution;

        vec3 rgbA = 0.5 * (
          texture2D(tDiffuse, clamp(vUv + dir * (1.0 / 3.0 - 0.5), vec2(0.0), vec2(1.0))).rgb +
          texture2D(tDiffuse, clamp(vUv + dir * (2.0 / 3.0 - 0.5), vec2(0.0), vec2(1.0))).rgb
        );
        vec3 rgbB = rgbA * 0.5 + 0.25 * (
          texture2D(tDiffuse, clamp(vUv + dir * -0.5, vec2(0.0), vec2(1.0))).rgb +
          texture2D(tDiffuse, clamp(vUv + dir *  0.5, vec2(0.0), vec2(1.0))).rgb
        );
        float lumaB = hdrLuma(rgbB);
        vec3 result = (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;
        gl_FragColor = vec4(result, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false
  });

  const PHOSPHOR_PRESETS = {
    green: { tint: [0.64, 1.24, 0.72], mix: 0.72, streak: [0.62, 1.22, 0.74] },
    amber: { tint: [1.32, 0.86, 0.34], mix: 0.76, streak: [1.30, 0.86, 0.36] },
    blue:  { tint: [0.66, 0.96, 1.32], mix: 0.72, streak: [0.66, 0.96, 1.32] }
  };
  let activePhosphor = PHOSPHOR_PRESETS.green;

  const compositeMat = new T.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      tBloom: { value: null },
      tStreak: { value: null },
      uResolution: { value: new T.Vector2(1280, 800) },
      uPhosphorTint: { value: new T.Vector3(...PHOSPHOR_PRESETS.green.tint) },
      uPhosphorMix: { value: PHOSPHOR_PRESETS.green.mix },
      uStreakTint: { value: new T.Vector3(...PHOSPHOR_PRESETS.green.streak) },
      uBloomStrength: { value: 0.42 },
      uStreakStrength: { value: 0.16 },
      uChromatic: { value: 0.0012 },
      uVignette: { value: 0.28 },
      uGrain: { value: 0.022 },
      uGlitch: { value: 0 },
      uReducedMotion: { value: 0 },
      uTime: { value: 0 }
    },
    vertexShader: fullscreenVert,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D tBloom;
      uniform sampler2D tStreak;
      uniform vec2 uResolution;
      uniform vec3 uPhosphorTint;
      uniform float uPhosphorMix;
      uniform vec3 uStreakTint;
      uniform float uBloomStrength;
      uniform float uStreakStrength;
      uniform float uChromatic;
      uniform float uVignette;
      uniform float uGrain;
      uniform float uGlitch;
      uniform float uReducedMotion;
      uniform float uTime;
      varying vec2 vUv;

      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        // Subtle 1987 NTSC CRT barrel curvature
        vec2 centered = vUv - 0.5;
        float distSq = dot(centered, centered);
        vec2 uv = centered * (1.0 + distSq * 0.075) + 0.5;
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
          gl_FragColor = vec4(0.01, 0.012, 0.012, 1.0);
          return;
        }

        // Minor horizontal sync tear during chapter cuts / alarms
        float g = uGlitch * (1.0 - uReducedMotion);
        if (g > 0.01) {
          float band = floor(uv.y * 36.0 + uTime * 22.0);
          float n = hash12(vec2(band, floor(uTime * 30.0)));
          if (n > 0.72) {
            uv.x = fract(uv.x + (n - 0.86) * g * 0.045);
          }
        }

        // NTSC RGB convergence offset toward tube corners
        vec2 caOffset = centered * distSq * uChromatic * 4.8 + vec2(g * 0.0055, 0.0);
        float r = texture2D(tDiffuse, uv + caOffset).r;
        vec4 base = texture2D(tDiffuse, uv);
        float b = texture2D(tDiffuse, uv - caOffset).b;
        vec3 sceneColor = vec3(r, base.g, b);

        vec3 bloom = texture2D(tBloom, uv).rgb;
        vec3 streak = texture2D(tStreak, uv).rgb * uStreakTint;
        vec3 hdr = sceneColor + bloom * uBloomStrength + streak * uStreakStrength;

        // Horizontal NTSC raster scanlines
        float scanRows = clamp(uResolution.y, 240.0, 480.0);
        float scan = 0.89 + 0.11 * sin(uv.y * scanRows * 6.2831853);
        hdr *= scan;

        // Subtle 60 Hz rolling hum bar
        if (uReducedMotion < 0.5) {
          float hum = 1.0 - 0.024 * pow(0.5 + 0.5 * sin(uv.y * 6.2831853 - uTime * 0.85), 6.0);
          hdr *= hum;
        }

    // Phosphor monitor color grading (luminance-driven P31 green / P3 amber / P11 blue; bypassed when uPhosphorMix is 0)
        float lum = dot(hdr, vec3(0.2126, 0.7152, 0.0722));
        vec3 phosphorColor = vec3(lum) * uPhosphorTint;
        vec3 graded = mix(hdr * uPhosphorTint, phosphorColor, uPhosphorMix);
        hdr = mix(hdr, graded, step(0.001, uPhosphorMix));

        // Soft optical vignette + analog tube static
        float vig = 1.0 - distSq * uVignette * 2.25;
        hdr *= clamp(vig, 0.44, 1.0);

        float grainAmp = uGrain + g * 0.045;
        float grain = (hash12(uv * 1280.0 + fract(uTime * 17.31)) - 0.5) * grainAmp;
        hdr = max(hdr + grain * (0.35 + hdr * 0.4), 0.0);

        gl_FragColor = vec4(hdr, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: true
  });

  let glitchAmount = 0;
  let lastRenderTime;
  let motionBlurAmount = 0;
  let reducedMotion = false;
  let prevCamera = null;
  let hasPrevCam = false;
  let prevZoom = 0;
  const prevCamPos = new T.Vector3();
  const prevCamRight = new T.Vector3();
  const prevCamUp = new T.Vector3();
  const prevCamForward = new T.Vector3();
  const currCamPos = new T.Vector3();
  const currCamRight = new T.Vector3();
  const currCamUp = new T.Vector3();
  const currCamForward = new T.Vector3();
  const deltaCamPos = new T.Vector3();

  function setSize(w, h) {
    const pixelRatio = renderer.getPixelRatio();
    width = Math.max(1, Math.floor(w * pixelRatio));
    height = Math.max(1, Math.floor(h * pixelRatio));
    compositeMat.uniforms.uResolution.value.set(width, height);
    fxaaMat.uniforms.uInvResolution.value.set(1 / width, 1 / height);
    sceneTarget.setSize(width, height);
    motionTarget.setSize(width, height);
    fxaaTarget.setSize(width, height);
    hasPrevCam = false;
    const halfW = Math.max(1, Math.floor(width / 2));
    const halfH = Math.max(1, Math.floor(height / 2));
    const quarterW = Math.max(1, Math.floor(width / 4));
    const quarterH = Math.max(1, Math.floor(height / 4));
    brightTarget.setSize(halfW, halfH);
    blurTargetA.setSize(halfW, halfH);
    blurTargetB.setSize(halfW, halfH);
    streakTargetA.setSize(quarterW, quarterH);
    streakTargetB.setSize(quarterW, quarterH);
  }

  const lastStats = {
    sceneCalls: 0,
    sceneTriangles: 0,
    totalCalls: 0,
    passes: 0,
    motionBlur: false
  };

  function runPass(material, target) {
    quadMesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
    lastStats.passes += 1;
    lastStats.totalCalls += renderer.info.render.calls;
  }

  function render(scene, camera, time = 0, options = {}) {
    if (!isWebGL2 || options.bypass) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      lastStats.sceneCalls = renderer.info.render.calls;
      lastStats.sceneTriangles = renderer.info.render.triangles;
      lastStats.totalCalls = lastStats.sceneCalls;
      lastStats.passes = 1;
      lastStats.motionBlur = false;
      return;
    }
    const prevTone = renderer.toneMapping;
    renderer.toneMapping = T.NoToneMapping;
    renderer.setRenderTarget(sceneTarget);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.toneMapping = prevTone;
    lastStats.sceneCalls = renderer.info.render.calls;
    lastStats.sceneTriangles = renderer.info.render.triangles;
    lastStats.totalCalls = lastStats.sceneCalls;
    lastStats.passes = 1;
    lastStats.motionBlur = false;

    const now = typeof performance !== 'undefined' ? performance.now() : time;
    const dt = lastRenderTime !== undefined ? Math.min(Math.max(1, now - lastRenderTime), 100) : 16.67;
    lastRenderTime = now;
    if (glitchAmount > 0.005) glitchAmount *= Math.exp(-dt / 85);
    else glitchAmount = 0;

    // Directional camera-velocity motion blur (8-tap shutter blur, zero ghosting)
    let displayTexture = sceneTarget.texture;
    const baseBlur = options.motionBlur ?? motionBlurAmount;
    const currZoom = camera.isOrthographicCamera ? Math.abs(camera.top - camera.bottom) : (camera.fov || 45);
    currCamPos.setFromMatrixPosition(camera.matrixWorld);
    currCamRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    currCamUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    currCamForward.setFromMatrixColumn(camera.matrixWorld, 2).multiplyScalar(-1).normalize();

    if (camera !== prevCamera || dt > 80) {
      hasPrevCam = false;
      prevCamera = camera;
    }

    if (!reducedMotion && baseBlur > 0.001) {
      if (hasPrevCam) {
        let vx;
        let vy;
        let radial;
        if (camera.isOrthographicCamera) {
          vx = (-currCamForward.dot(prevCamRight) * 0.16) * baseBlur;
          vy = (-currCamForward.dot(prevCamUp) * 0.16) * baseBlur;
          radial = (((prevZoom - currZoom) / Math.max(1, currZoom)) * 0.28) * baseBlur;
        } else {
          const camDist = Math.max(14, currCamPos.length());
          const zoomScale = 45 / Math.max(10, currZoom);
          const panScale = (0.24 / camDist) * zoomScale;
          deltaCamPos.copy(currCamPos).sub(prevCamPos);
          vx = (-currCamForward.dot(prevCamRight) * 0.78 * zoomScale - deltaCamPos.dot(currCamRight) * panScale) * baseBlur;
          vy = (-currCamForward.dot(prevCamUp) * 0.78 * zoomScale - deltaCamPos.dot(currCamUp) * panScale) * baseBlur;
          radial = ((-deltaCamPos.dot(currCamForward) * (0.15 / camDist)) + ((prevZoom - currZoom) / Math.max(1, currZoom)) * 0.35) * baseBlur;
        }
        if (Math.hypot(vx, vy) > 0.0004 || Math.abs(radial) > 0.0004) {
          lastStats.motionBlur = true;
          motionBlurMat.uniforms.tDiffuse.value = displayTexture;
          motionBlurMat.uniforms.uVelocity.value.set(vx, vy);
          motionBlurMat.uniforms.uRadial.value = radial;
          runPass(motionBlurMat, motionTarget);
          displayTexture = motionTarget.texture;
        }
      }
      prevCamPos.copy(currCamPos);
      prevCamRight.copy(currCamRight);
      prevCamUp.copy(currCamUp);
      prevCamForward.copy(currCamForward);
      prevZoom = currZoom;
      hasPrevCam = true;
    } else {
      hasPrevCam = false;
    }

    // Perceptual-luma HDR FXAA before CRT scanlines/bloom/grain
    fxaaMat.uniforms.tDiffuse.value = displayTexture;
    runPass(fxaaMat, fxaaTarget);
    displayTexture = fxaaTarget.texture;

    // Extract HDR highlights
    extractMat.uniforms.tDiffuse.value = displayTexture;
    extractMat.uniforms.uThreshold.value = options.threshold ?? 0.78;
    runPass(extractMat, brightTarget);

    // Core bloom (2 separable iterations)
    blurMat.uniforms.uResolution.value.set(brightTarget.width, brightTarget.height);
    blurMat.uniforms.tDiffuse.value = brightTarget.texture;
    blurMat.uniforms.uDirection.value.set(1.3, 0);
    runPass(blurMat, blurTargetA);
    blurMat.uniforms.tDiffuse.value = blurTargetA.texture;
    blurMat.uniforms.uDirection.value.set(0, 1.3);
    runPass(blurMat, blurTargetB);

    blurMat.uniforms.tDiffuse.value = blurTargetB.texture;
    blurMat.uniforms.uDirection.value.set(2.4, 0);
    runPass(blurMat, blurTargetA);
    blurMat.uniforms.tDiffuse.value = blurTargetA.texture;
    blurMat.uniforms.uDirection.value.set(0, 2.4);
    runPass(blurMat, blurTargetB);

    // Wide horizontal Panavision anamorphic streak
    blurMat.uniforms.uResolution.value.set(streakTargetA.width, streakTargetA.height);
    blurMat.uniforms.tDiffuse.value = blurTargetB.texture;
    blurMat.uniforms.uDirection.value.set(5.2, 0);
    runPass(blurMat, streakTargetA);
    blurMat.uniforms.tDiffuse.value = streakTargetA.texture;
    blurMat.uniforms.uDirection.value.set(7.5, 0);
    runPass(blurMat, streakTargetB);

    // Final composite to canvas with ACES Filmic tone mapping
    compositeMat.uniforms.tDiffuse.value = displayTexture;
    compositeMat.uniforms.tBloom.value = blurTargetB.texture;
    compositeMat.uniforms.tStreak.value = streakTargetB.texture;
    compositeMat.uniforms.uBloomStrength.value = options.bloom ?? 0.42;
    compositeMat.uniforms.uStreakStrength.value = options.streak ?? 0.16;
    compositeMat.uniforms.uChromatic.value = options.chromatic ?? 0.0012;
    compositeMat.uniforms.uVignette.value = options.vignette ?? 0.28;
    compositeMat.uniforms.uGrain.value = options.grain ?? 0.020;
    compositeMat.uniforms.uPhosphorMix.value = options.phosphorMix ?? activePhosphor.mix;
    compositeMat.uniforms.uGlitch.value = glitchAmount;
    compositeMat.uniforms.uTime.value = time * 0.001;
    runPass(compositeMat, null);
  }

  function setPhosphor(name) {
    const preset = PHOSPHOR_PRESETS[name] ?? PHOSPHOR_PRESETS.green;
    activePhosphor = preset;
    compositeMat.uniforms.uPhosphorTint.value.set(...preset.tint);
    compositeMat.uniforms.uPhosphorMix.value = preset.mix;
    compositeMat.uniforms.uStreakTint.value.set(...preset.streak);
  }

  function resetMotionBlur() {
    hasPrevCam = false;
  }

  function setMotionBlur(amount = 0) {
    motionBlurAmount = Math.max(0, Math.min(0.88, Number(amount) || 0));
    if (motionBlurAmount <= 0.001) hasPrevCam = false;
  }

  function triggerGlitch(amount = 0.65) {
    glitchAmount = Math.max(glitchAmount, amount);
    resetMotionBlur();
  }

  function setReducedMotion(flag) {
    reducedMotion = Boolean(flag);
    compositeMat.uniforms.uReducedMotion.value = flag ? 1 : 0;
    if (flag) {
      glitchAmount = 0;
      resetMotionBlur();
    }
  }

  function setExposureScale(scale = 1) {
    const safe = Number.isFinite(scale) ? Math.max(0.65, Math.min(1.25, scale)) : 1;
    renderer.toneMappingExposure = ACES_DEFAULT_EXPOSURE * safe;
  }

  return {
    setSize,
    render,
    setPhosphor,
    setMotionBlur,
    resetMotionBlur,
    triggerGlitch,
    setReducedMotion,
    setExposureScale,
    isGlitching: () => glitchAmount > 0.01,
    getStats: () => lastStats
  };
}
