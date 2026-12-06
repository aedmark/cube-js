import { INTERIOR_SIZE_FEET } from './lattice.mjs';

const HALF = INTERIOR_SIZE_FEET / 2;

export function createFallenFigure(T) {
  const group = new T.Group();
  group.name = 'Fallen explorer';
  group.visible = false;

  const suitMat = new T.MeshStandardMaterial({
    color: '#2c353d',
    metalness: 0.18,
    roughness: 0.78
  });
  const trimMat = new T.MeshStandardMaterial({
    color: '#8ca2ad',
    metalness: 0.45,
    roughness: 0.48
  });
  const skinMat = new T.MeshStandardMaterial({
    color: '#9c8678',
    metalness: 0.05,
    roughness: 0.75
  });

  const part = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // Torso lying slumped slightly on its side on the chamber floor
  part(new T.BoxGeometry(1.18, 0.56, 1.85), suitMat, 0, 0.30, 0, 0, 0.08, 0.14);
  part(new T.BoxGeometry(1.22, 0.14, 0.24), trimMat, 0, 0.34, 0.22, 0, 0.08, 0.14);

  // Head
  part(new T.SphereGeometry(0.32, 14, 12), skinMat, -0.08, 0.36, -1.20, 0.1, 0.3, 0);

  // Arms sprawled asymmetrically
  part(new T.CylinderGeometry(0.16, 0.14, 1.55, 10), suitMat, 0.88, 0.18, -0.58, Math.PI / 2, 0.48, 0.12);
  part(new T.CylinderGeometry(0.16, 0.14, 1.50, 10), suitMat, -0.82, 0.17, -0.18, Math.PI / 2, -0.62, -0.1);

  // Legs bent slightly on floor
  part(new T.CylinderGeometry(0.20, 0.16, 1.85, 10), suitMat, 0.34, 0.20, 1.65, Math.PI / 2, -0.18, 0);
  part(new T.CylinderGeometry(0.20, 0.16, 1.80, 10), suitMat, -0.32, 0.19, 1.58, Math.PI / 2, 0.24, 0);

  return group;
}

export function createTrapRig(T) {
  const root = new T.Group();
  root.name = 'Chamber traps';

  const trapLight = new T.PointLight('#ff6422', 0, 26, 1.6);
  trapLight.position.set(0, 1.2, 0);
  root.add(trapLight);

  // Shared spray texture for flame & acid vapor
  const puffCanvas = document.createElement('canvas');
  puffCanvas.width = puffCanvas.height = 64;
  const pCtx = puffCanvas.getContext('2d');
  const pGrad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 31);
  pGrad.addColorStop(0, 'rgba(255,255,255,1)');
  pGrad.addColorStop(0.45, 'rgba(220,255,220,0.65)');
  pGrad.addColorStop(1, 'rgba(220,255,220,0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 64, 64);
  const puffMap = new T.CanvasTexture(puffCanvas);

  // 1. RAZOR-WIRE GRID
  const wireGroup = new T.Group();
  wireGroup.visible = false;
  const spoolMat = new T.MeshStandardMaterial({ color: '#1b2228', metalness: 0.8, roughness: 0.35 });
  const spoolGeo = new T.CylinderGeometry(0.16, 0.16, 0.24, 12);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const spool = new T.Mesh(spoolGeo, spoolMat);
        spool.position.set(sx * (HALF - 0.32), sy * (HALF - 0.32), sz * (HALF - 0.32));
        spool.rotation.set(Math.PI / 4, 0, Math.PI / 4);
        wireGroup.add(spool);
      }
    }
  }
  const wireMat = new T.MeshStandardMaterial({
    color: '#e6f4ff',
    emissive: new T.Color('#b8dcff'),
    emissiveIntensity: 0.45,
    metalness: 0.96,
    roughness: 0.12
  });
  const wireGeo = new T.CylinderGeometry(0.018, 0.018, 1, 6);
  const wireMeshes = [];
  const up = new T.Vector3(0, 1, 0);
  const wireSpans = [
    [[-6.6, -4.8, -6.6], [6.6, 4.5, 6.6]],
    [[6.6, -4.8, -6.6], [-6.6, 4.5, 6.6]],
    [[-6.6, 4.9, -6.6], [6.6, -4.3, 6.6]],
    [[6.6, 4.9, -6.6], [-6.6, -4.3, 6.6]],
    [[-6.6, -2.9, 2.3], [6.6, 2.9, -2.3]],
    [[-6.6, 2.4, -2.9], [6.6, -2.5, 2.9]],
    [[-2.5, -6.6, -4.8], [2.5, 6.6, 4.8]],
    [[2.5, -6.6, -4.8], [-2.5, 6.6, 4.8]],
    [[-4.9, -2.4, -6.6], [4.9, 2.4, 6.6]],
    [[4.9, -2.4, -6.6], [-4.9, 2.4, 6.6]],
    [[-6.6, 0.3, -4.4], [6.6, -0.4, 4.4]],
    [[-4.4, -6.6, 0.4], [4.4, 6.6, -0.4]],
    [[-6.6, -1.5, 4.7], [6.6, 1.7, -4.7]],
    [[-4.7, 1.3, -6.6], [4.7, -1.3, 6.6]],
    [[-6.6, -3.8, -1.6], [6.6, 3.8, 1.6]],
    [[-1.6, -6.6, 3.9], [1.6, 6.6, -3.9]]
  ];
  for (const [a, b] of wireSpans) {
    const start = new T.Vector3(...a);
    const end = new T.Vector3(...b);
    const delta = end.clone().sub(start);
    const len = delta.length();
    const mesh = new T.Mesh(wireGeo, wireMat);
    mesh.position.copy(start).addScaledVector(delta, 0.5);
    mesh.quaternion.setFromUnitVectors(up, delta.normalize());
    mesh.userData.len = len;
    mesh.scale.set(1, len, 1);
    mesh.visible = false;
    wireGroup.add(mesh);
    wireMeshes.push(mesh);
  }
  root.add(wireGroup);

  // 2. FLAMETHROWER JETS & 3. ACID SPRAY (shared 8 corner nozzle housings)
  const cornerVectors = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        cornerVectors.push(new T.Vector3(sx, sy, sz));
      }
    }
  }

  const flameGroup = new T.Group();
  flameGroup.visible = false;
  const nozzleMat = new T.MeshStandardMaterial({ color: '#2b2421', metalness: 0.78, roughness: 0.44 });
  const pilotMat = new T.MeshBasicMaterial({ color: new T.Color().setRGB(2.2, 0.75, 0.16) });
  const flameOuterMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(1.8, 0.46, 0.08),
    transparent: true,
    opacity: 0.48,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide
  });
  const flameCoreMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(2.35, 1.35, 0.36),
    transparent: true,
    opacity: 0.62,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide
  });
  const nozzleGeo = new T.CylinderGeometry(0.18, 0.24, 0.58, 12);
  const pilotGeo = new T.SphereGeometry(0.08, 8, 6);
  const jetConeGeo = new T.ConeGeometry(0.68, 7.6, 16, 1, true);
  jetConeGeo.translate(0, -3.8, 0); // Tip at origin, cone spreads along -Y
  const flameCones = [];
  for (const dir of cornerVectors) {
    const pos = dir.clone().multiplyScalar(HALF - 0.48);
    const inward = dir.clone().negate().normalize();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), inward);

    const housing = new T.Mesh(nozzleGeo, nozzleMat);
    housing.position.copy(pos);
    housing.quaternion.copy(q);
    const pilot = new T.Mesh(pilotGeo, pilotMat);
    pilot.position.copy(pos).addScaledVector(inward, 0.25);
    flameGroup.add(housing, pilot);

    const outer = new T.Mesh(jetConeGeo, flameOuterMat);
    outer.position.copy(pos).addScaledVector(inward, 0.3);
    outer.quaternion.copy(q);
    outer.visible = false;
    const core = new T.Mesh(jetConeGeo, flameCoreMat);
    core.position.copy(outer.position);
    core.quaternion.copy(q);
    core.scale.set(0.55, 0.76, 0.55);
    core.visible = false;
    flameGroup.add(outer, core);
    flameCones.push({ outer, core });
  }
  root.add(flameGroup);

  // 3. ACID SPRAY
  const acidGroup = new T.Group();
  acidGroup.visible = false;
  const brassMat = new T.MeshStandardMaterial({ color: '#586245', metalness: 0.72, roughness: 0.42 });
  const acidTipMat = new T.MeshBasicMaterial({ color: new T.Color().setRGB(0.65, 2.0, 0.35) });
  const acidConeMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(0.85, 2.4, 0.36),
    transparent: true,
    opacity: 0.46,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide
  });
  const acidCones = [];
  for (const dir of cornerVectors) {
    const pos = dir.clone().multiplyScalar(HALF - 0.48);
    const inward = dir.clone().negate().normalize();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), inward);

    const housing = new T.Mesh(nozzleGeo, brassMat);
    housing.position.copy(pos);
    housing.quaternion.copy(q);
    const tip = new T.Mesh(pilotGeo, acidTipMat);
    tip.position.copy(pos).addScaledVector(inward, 0.26);
    acidGroup.add(housing, tip);

    const spray = new T.Mesh(jetConeGeo, acidConeMat);
    spray.position.copy(pos).addScaledVector(inward, 0.3);
    spray.quaternion.copy(q);
    spray.visible = false;
    acidGroup.add(spray);
    acidCones.push(spray);
  }
  // Corrosive vapor cloud
  const vaporCount = 260;
  const vaporPositions = new Float32Array(vaporCount * 3);
  let vs = 7711;
  const vRand = () => {
    vs = (vs * 16807) % 2147483647;
    return (vs - 1) / 2147483646;
  };
  for (let i = 0; i < vaporCount; i++) {
    vaporPositions[i * 3] = (vRand() - 0.5) * 11.4;
    vaporPositions[i * 3 + 1] = (vRand() - 0.5) * 11.4;
    vaporPositions[i * 3 + 2] = (vRand() - 0.5) * 11.4;
  }
  const vaporGeo = new T.BufferGeometry();
  vaporGeo.setAttribute('position', new T.BufferAttribute(vaporPositions, 3));
  const acidVapor = new T.Points(vaporGeo, new T.PointsMaterial({
    color: new T.Color().setRGB(0.8, 2.2, 0.45),
    size: 1.65,
    map: puffMap,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: T.AdditiveBlending
  }));
  acidVapor.visible = false;
  acidGroup.add(acidVapor);
  root.add(acidGroup);

  // 4. RETRACTABLE SPIKE ARRAY
  const spikeGroup = new T.Group();
  spikeGroup.visible = false;
  const portMat = new T.MeshStandardMaterial({ color: '#1b232a', metalness: 0.78, roughness: 0.40 });
  const spikeMat = new T.MeshStandardMaterial({ color: '#c4d2de', metalness: 0.92, roughness: 0.20 });
  const portGeo = new T.CylinderGeometry(0.18, 0.20, 0.14, 8);
  const spikeLen = 5.6;
  const spikeGeo = new T.ConeGeometry(0.11, spikeLen, 8);
  spikeGeo.translate(0, spikeLen / 2, 0); // Base at 0, tip extends along +Y

  const spikeMeshes = [];
  const offsets = [-INTERIOR_SIZE_FEET / 6, INTERIOR_SIZE_FEET / 6];
  const spikeFaces = [
    [1, 0, 0], [-1, 0, 0],
    [0, 1, 0], [0, -1, 0],
    [0, 0, 1], [0, 0, -1]
  ];
  for (const [nx, ny, nz] of spikeFaces) {
    const normal = new T.Vector3(nx, ny, nz);
    const inward = normal.clone().negate();
    const q = new T.Quaternion().setFromUnitVectors(up, inward);
    const tangentA = new T.Vector3(ny, nz, nx);
    const tangentB = new T.Vector3(nz, nx, ny);
    for (const u of offsets) {
      for (const v of offsets) {
        const basePos = normal.clone().multiplyScalar(HALF - 0.04)
          .addScaledVector(tangentA, u)
          .addScaledVector(tangentB, v);

        const port = new T.Mesh(portGeo, portMat);
        port.position.copy(basePos);
        port.quaternion.copy(q);
        spikeGroup.add(port);

        const spike = new T.Mesh(spikeGeo, spikeMat);
        spike.position.copy(basePos);
        spike.quaternion.copy(q);
        spike.scale.set(1, 0.01, 1);
        spike.visible = false;
        spike.castShadow = true;
        spikeGroup.add(spike);
        spikeMeshes.push(spike);
      }
    }
  }
  root.add(spikeGroup);

  let activeType = null;
  let triggered = false;
  let triggerStart = 0;

  function setType(type) {
    activeType = type;
    triggered = false;
    trapLight.intensity = 0;
    wireGroup.visible = type === 'razor-wire';
    flameGroup.visible = type === 'flamethrower';
    acidGroup.visible = type === 'acid-spray';
    spikeGroup.visible = type === 'spike-array';
    for (const m of wireMeshes) m.visible = false;
    for (const { outer, core } of flameCones) {
      outer.visible = false;
      core.visible = false;
    }
    for (const s of acidCones) s.visible = false;
    acidVapor.visible = false;
    for (const sp of spikeMeshes) {
      sp.visible = false;
      sp.scale.set(1, 0.01, 1);
    }
  }

  function trigger(now = performance.now()) {
    if (!activeType || triggered) return;
    triggered = true;
    triggerStart = now;
    if (activeType === 'razor-wire') {
      for (const m of wireMeshes) m.visible = true;
      trapLight.color.set('#ffd6d6');
    } else if (activeType === 'flamethrower') {
      for (const { outer, core } of flameCones) {
        outer.visible = true;
        core.visible = true;
      }
      trapLight.color.set('#ff7a24');
    } else if (activeType === 'acid-spray') {
      for (const s of acidCones) s.visible = true;
      acidVapor.visible = true;
      trapLight.color.set('#80ff44');
    } else if (activeType === 'spike-array') {
      for (const sp of spikeMeshes) sp.visible = true;
      trapLight.color.set('#ffd0b8');
    }
  }

  function update(now = performance.now()) {
    if (!triggered || !activeType) return;
    const elapsed = Math.max(0, (now - triggerStart) / 1000);
    if (activeType === 'razor-wire') {
      const snap = Math.min(1, elapsed / 0.16);
      for (const m of wireMeshes) m.scale.set(1, m.userData.len * snap, 1);
      const pulse = Math.max(0, 1 - elapsed * 2.4);
      trapLight.intensity = 14 + pulse * 85;
    } else if (activeType === 'flamethrower') {
      const burst = Math.min(1, elapsed / 0.22);
      for (const [i, { outer, core }] of flameCones.entries()) {
        const flicker = 0.86 + 0.22 * Math.sin(elapsed * 26 + i * 1.7);
        outer.scale.set(1.0 * flicker, burst * flicker, 1.0 * flicker);
        core.scale.set(0.55 * flicker, burst * 0.78 * flicker, 0.55 * flicker);
      }
      trapLight.intensity = 95 + 32 * Math.sin(elapsed * 24);
    } else if (activeType === 'acid-spray') {
      const burst = Math.min(1, elapsed / 0.28);
      for (const [i, s] of acidCones.entries()) {
        const pulse = 0.90 + 0.14 * Math.sin(elapsed * 16 + i);
        s.scale.set(pulse, burst * pulse, pulse);
      }
      acidVapor.rotation.y = elapsed * 0.35;
      acidVapor.material.opacity = 0.25 + 0.35 * Math.min(1, elapsed / 0.6);
      trapLight.intensity = 72 + 16 * Math.sin(elapsed * 14);
    } else if (activeType === 'spike-array') {
      const thrust = Math.min(1, elapsed / 0.15);
      const eased = 1 - Math.pow(1 - thrust, 3);
      for (const sp of spikeMeshes) {
        sp.scale.set(1, 0.01 + eased * 0.99, 1);
      }
      trapLight.intensity = 40 * Math.max(0.25, 1 - elapsed * 1.5);
    }
  }

  return { root, setType, trigger, update };
}
