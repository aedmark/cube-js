import { SHELL_EXITS, shellExitCenterFeet } from './bridge-cycle.mjs';
import { ROOM_SIZE_FEET, SHELL_INTERIOR_FEET, SIDE, worldAxis } from './lattice.mjs';

export function createOuterShell(T) {
  const span = SHELL_INTERIOR_FEET;
  const half = span / 2;
  const geometry = new T.BoxGeometry(span, span, span);
  const shell = new T.Group();
  shell.name = 'Outer containment shell';

  // Exact 434-ft containment interior boundary surface
  shell.add(new T.Mesh(geometry, new T.MeshBasicMaterial({
    color: '#7ab3cf',
    side: T.BackSide,
    transparent: true,
    opacity: .038,
    depthWrite: false
  })));
  shell.add(new T.LineSegments(new T.EdgesGeometry(geometry), new T.LineBasicMaterial({
    color: '#9ad0ea',
    transparent: true,
    opacity: .56,
    depthWrite: false
  })));

  // External architectural megastructure exo-trusses strictly outside the 434-ft boundary
  const trussMaterial = new T.MeshStandardMaterial({
    color: '#1e2c35',
    metalness: 0.78,
    roughness: 0.42
  });
  const nodeMaterial = new T.MeshStandardMaterial({
    color: '#46616e',
    metalness: 0.85,
    roughness: 0.3
  });
  const beamGeo = new T.BoxGeometry(1, 1, 1);
  const beamThickness = 3.2;
  const beamOffset = half + beamThickness / 2 + 0.4;
  const beamLen = span + beamThickness * 2 + 0.8;

  const trussMesh = new T.InstancedMesh(beamGeo, trussMaterial, 12);
  const matrix = new T.Matrix4();
  const scale = new T.Vector3();
  const pos = new T.Vector3();
  const quat = new T.Quaternion();
  let beamIndex = 0;

  for (const axis of [0, 1, 2]) {
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    for (const su of [-1, 1]) {
      for (const sv of [-1, 1]) {
        pos.set(0, 0, 0).setComponent(u, su * beamOffset).setComponent(v, sv * beamOffset);
        scale.set(beamThickness, beamThickness, beamThickness).setComponent(axis, beamLen);
        matrix.compose(pos, quat, scale);
        trussMesh.setMatrixAt(beamIndex++, matrix);
      }
    }
  }
  trussMesh.instanceMatrix.needsUpdate = true;
  shell.add(trussMesh);

  // 8 corner anchor nodes
  const nodeGeo = new T.BoxGeometry(7.2, 7.2, 7.2);
  const nodes = new T.InstancedMesh(nodeGeo, nodeMaterial, 8);
  let nodeIndex = 0;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        matrix.makeTranslation(sx * beamOffset, sy * beamOffset, sz * beamOffset);
        nodes.setMatrixAt(nodeIndex++, matrix);
      }
    }
  }
  nodes.instanceMatrix.needsUpdate = true;
  shell.add(nodes);

  // Subtle calibration tick marks along the 26-slot exterior lattice rails
  const tickPositions = [];
  const tickExtent = (SIDE * ROOM_SIZE_FEET) / 2;
  for (let i = 0; i <= SIDE; i++) {
    const t = -tickExtent + i * ROOM_SIZE_FEET;
    const major = i === 0 || i === SIDE || i === SIDE / 2;
    const len = major ? 5.5 : 2.6;
    tickPositions.push(t, -half, half, t, -half, half + len);
    tickPositions.push(t, half, half, t, half, half + len);
    tickPositions.push(-half, t, half, -half - len, t, half);
    tickPositions.push(half, t, half, half + len, t, half);
  }
  const tickGeo = new T.BufferGeometry();
  tickGeo.setAttribute('position', new T.Float32BufferAttribute(tickPositions, 3));
  shell.add(new T.LineSegments(tickGeo, new T.LineBasicMaterial({
    color: '#6fb5c4',
    transparent: true,
    opacity: .34,
    depthWrite: false
  })));

  return shell;
}

export function createExitHatch(T, exit = SHELL_EXITS[0]) {
  const halfSize = ROOM_SIZE_FEET * .3;
  const outline = new T.LineLoop(new T.BufferGeometry().setFromPoints([
    new T.Vector3(-halfSize, -halfSize, 0), new T.Vector3(halfSize, -halfSize, 0),
    new T.Vector3(halfSize, halfSize, 0), new T.Vector3(-halfSize, halfSize, 0)
  ]), new T.LineBasicMaterial({ color: '#efc17c', depthTest: false, depthWrite: false }));
  outline.name = 'Shell exit hatch ' + exit.id;
  outline.position.set(...shellExitCenterFeet(exit));
  const normal = new T.Vector3().setComponent(worldAxis(exit.axis), exit.sign);
  if (normal.z < -0.5) {
    outline.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
  } else {
    outline.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), normal);
  }
  outline.renderOrder = 5;

  // 3D Armored docking collar & volumetric exit portal attached to outline's local frame
  const collarMat = new T.MeshStandardMaterial({
    color: '#34424c',
    metalness: 0.82,
    roughness: 0.34
  });
  const frameThick = 1.15;
  const frameSpan = halfSize * 2 + frameThick * 2;
  const hFrameGeo = new T.BoxGeometry(frameSpan, frameThick, 1.5);
  const vFrameGeo = new T.BoxGeometry(frameThick, halfSize * 2, 1.5);
  for (const side of [-1, 1]) {
    const topBar = new T.Mesh(hFrameGeo, collarMat);
    topBar.position.set(0, side * (halfSize + frameThick / 2), 0.75);
    const sideBar = new T.Mesh(vFrameGeo, collarMat);
    sideBar.position.set(side * (halfSize + frameThick / 2), 0, 0.75);
    outline.add(topBar, sideBar);
  }

  const beaconMat = new T.MeshBasicMaterial({ color: new T.Color().setRGB(1.8, 1.15, 0.45) });
  const beaconBarGeo = new T.BoxGeometry(halfSize * 1.9, 0.48, 0.42);
  for (const side of [-1, 1]) {
    const hBar = new T.Mesh(beaconBarGeo, beaconMat);
    hBar.position.set(0, side * (halfSize * 1.12), 1.55);
    outline.add(hBar);
  }

  // Blinding exterior portal light spill when exit opens at shift 182
  const portalCanvas = document.createElement('canvas');
  portalCanvas.width = portalCanvas.height = 128;
  const pCtx = portalCanvas.getContext('2d');
  const pGrad = pCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  pGrad.addColorStop(0, 'rgba(255,255,255,1)');
  pGrad.addColorStop(0.45, 'rgba(170,255,235,0.85)');
  pGrad.addColorStop(1, 'rgba(120,240,220,0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 128, 128);
  const portalMap = new T.CanvasTexture(portalCanvas);

  const portalMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(2.6, 3.8, 3.4),
    map: portalMap,
    transparent: true,
    opacity: 0.0,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false
  });
  const portal = new T.Mesh(new T.PlaneGeometry(halfSize * 3.6, halfSize * 3.6), portalMat);
  portal.position.z = 0.3;
  portal.renderOrder = 4;

  const coreMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(2.8, 3.6, 3.4),
    transparent: true,
    opacity: 0.0,
    side: T.DoubleSide,
    depthWrite: false
  });
  const core = new T.Mesh(new T.PlaneGeometry(halfSize * 1.85, halfSize * 1.85), coreMat);
  core.position.z = 0.12;
  core.renderOrder = 4;

  outline.add(portal, core);

  return {
    outline,
    setOpen(open) {
      outline.material.color.set(open ? '#a4ffe1' : '#efc17c');
      if (open) {
        beaconMat.color.setRGB(1.3, 3.4, 2.8);
        portalMat.opacity = 0.92;
        coreMat.opacity = 0.95;
      } else {
        beaconMat.color.setRGB(1.85, 1.15, 0.42);
        portalMat.opacity = 0.0;
        coreMat.opacity = 0.0;
      }
    }
  };
}

export function createAllExitHatches(T) {
  const group = new T.Group();
  const hatches = SHELL_EXITS.map(exit => {
    const hatch = createExitHatch(T, exit);
    group.add(hatch.outline);
    return { id: exit.id, hatch };
  });
  return {
    group,
    setActiveExit(exitId) {
      for (const { id, hatch } of hatches) hatch.setOpen(id === exitId);
    },
    setExitMode(mode) {
      const canon = mode === 'canon';
      for (const { id, hatch } of hatches) {
        hatch.outline.visible = !canon || id === '+Y';
      }
    }
  };
}
