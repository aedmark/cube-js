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

  const target = pmrem.fromScene(envScene, 0.08);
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

  const target = pmrem.fromScene(envScene, 0.14);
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

  const compositeMat = new T.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      tBloom: { value: null },
      tStreak: { value: null },
      uBloomStrength: { value: 0.42 },
      uStreakStrength: { value: 0.16 },
      uChromatic: { value: 0.0012 },
      uVignette: { value: 0.28 },
      uGrain: { value: 0.018 },
      uTime: { value: 0 }
    },
    vertexShader: fullscreenVert,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D tBloom;
      uniform sampler2D tStreak;
      uniform float uBloomStrength;
      uniform float uStreakStrength;
      uniform float uChromatic;
      uniform float uVignette;
      uniform float uGrain;
      uniform float uTime;
      varying vec2 vUv;

      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      void main() {
        vec2 centered = vUv - 0.5;
        float distSq = dot(centered, centered);
        vec2 caOffset = centered * distSq * uChromatic * 4.0;

        float r = texture2D(tDiffuse, vUv + caOffset).r;
        vec4 base = texture2D(tDiffuse, vUv);
        float b = texture2D(tDiffuse, vUv - caOffset).b;
        vec3 sceneColor = vec3(r, base.g, b);

        vec3 bloom = texture2D(tBloom, vUv).rgb;
        vec3 streak = texture2D(tStreak, vUv).rgb * vec3(0.76, 0.96, 1.08);
        vec3 hdr = sceneColor + bloom * uBloomStrength + streak * uStreakStrength;

        // Soft optical vignette in linear space
        float vig = 1.0 - distSq * uVignette * 2.1;
        hdr *= clamp(vig, 0.48, 1.0);

        // Ultra-fine film grain
        float grain = (hash12(vUv * 1280.0 + fract(uTime * 17.31)) - 0.5) * uGrain;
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

  function setSize(w, h) {
    const pixelRatio = renderer.getPixelRatio();
    width = Math.max(1, Math.floor(w * pixelRatio));
    height = Math.max(1, Math.floor(h * pixelRatio));
    sceneTarget.setSize(width, height);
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

  function runPass(material, target) {
    quadMesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  }

  function render(scene, camera, time = 0, options = {}) {
    if (!isWebGL2 || options.bypass) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }
    const prevTone = renderer.toneMapping;
    renderer.toneMapping = T.NoToneMapping;
    renderer.setRenderTarget(sceneTarget);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.toneMapping = prevTone;

    // Extract HDR highlights
    extractMat.uniforms.tDiffuse.value = sceneTarget.texture;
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
    compositeMat.uniforms.tDiffuse.value = sceneTarget.texture;
    compositeMat.uniforms.tBloom.value = blurTargetB.texture;
    compositeMat.uniforms.tStreak.value = streakTargetB.texture;
    compositeMat.uniforms.uBloomStrength.value = options.bloom ?? 0.42;
    compositeMat.uniforms.uStreakStrength.value = options.streak ?? 0.16;
    compositeMat.uniforms.uChromatic.value = options.chromatic ?? 0.0012;
    compositeMat.uniforms.uVignette.value = options.vignette ?? 0.28;
    compositeMat.uniforms.uGrain.value = options.grain ?? 0.016;
    compositeMat.uniforms.uTime.value = time * 0.001;
    runPass(compositeMat, null);
  }

  return { setSize, render };
}
