import {
  CAPACITY, FILM_ROOM, LATTICE_SIZE_FEET, ROOM_SIZE_FEET, SHELL_INTERIOR_FEET, SIDE,
  findSafePath, formatFactorization, neighbor, roomCenterFeet, roomCodes, roomHazard,
  seededSpawnRoom, visibleRooms, wireframePositions, worldAxis
} from './lattice.mjs';
import { BRIDGE_INNER_DOCK, BRIDGE_SLOTS, SHELL_EXITS } from './bridge-cycle.mjs';
import { createAllExitHatches, createOuterShell } from './outer-shell.mjs';
import { attachInstanceGlow, createAtmosphericDust, createInstancedGlowMaterial } from './cinema.mjs';

const ROOM_HALF = ROOM_SIZE_FEET / 2;

function createSelectionReticle(T, cellGeometry) {
  const group = new T.Group();
  group.name = 'Selected room reticle';

  const cage = new T.LineSegments(
    new T.EdgesGeometry(cellGeometry),
    new T.LineBasicMaterial({
      color: new T.Color().setRGB(0.65, 2.7, 2.2),
      transparent: true,
      opacity: .95,
      depthWrite: false
    })
  );
  cage.scale.setScalar(1.028);
  cage.renderOrder = 5;

  const fill = new T.Mesh(
    cellGeometry,
    new T.MeshBasicMaterial({
      color: '#7bf5e3',
      transparent: true,
      opacity: .14,
      depthWrite: false
    })
  );
  fill.scale.setScalar(1.015);
  fill.renderOrder = 4;

  const cornerGeo = new T.BoxGeometry(2.1, 2.1, 2.1);
  const cornerMat = new T.MeshBasicMaterial({
    color: new T.Color().setRGB(0.75, 2.8, 2.3),
    transparent: true,
    opacity: .72,
    depthWrite: false
  });
  const offset = ROOM_HALF * 1.01;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new T.Mesh(cornerGeo, cornerMat);
        corner.position.set(sx * offset, sy * offset, sz * offset);
        group.add(corner);
      }
    }
  }

  group.add(cage, fill);
  return group;
}

export function createOverviewScene(T, {
  envMap, podMaps, stage, find, currentAxis, depthControl, fullButton,
  isWireframe, isHazardScan, isSolvePhase, onUpdateModeStatus, onSelectRoom
}) {
  const overview = new T.Scene();
  overview.background = new T.Color('#04080d');
  overview.fog = new T.FogExp2('#04080d', 0.00038);
  overview.environment = envMap;

  const orbit = new T.OrthographicCamera(-280, 280, 280, -280, 1, 4200);
  const matrix = new T.Matrix4();
  const origin = new T.Vector3();
  const cameraAxis = new T.Vector3();
  const panRight = new T.Vector3();
  const panUp = new T.Vector3();

  const cellGeometry = new T.BoxGeometry(ROOM_SIZE_FEET, ROOM_SIZE_FEET, ROOM_SIZE_FEET);
  const cellGlow = attachInstanceGlow(T, cellGeometry, CAPACITY, 0.22);
  const cellMaterial = createInstancedGlowMaterial(T, {
    map: podMaps.map,
    emissiveMap: podMaps.emissiveMap,
    roughnessMap: podMaps.roughnessMap,
    bumpMap: podMaps.bumpMap,
    bumpScale: 0.14,
    metalness: 0.62,
    roughness: 0.44
  });
  const cells = new T.InstancedMesh(cellGeometry, cellMaterial, CAPACITY);
  cells.instanceMatrix.setUsage(T.DynamicDrawUsage);

  const wire = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({
    color: '#7ef5e2', transparent: true, opacity: .16, depthWrite: false
  }));
  wire.visible = false;

  const boundsGeometry = new T.BoxGeometry(LATTICE_SIZE_FEET, LATTICE_SIZE_FEET, LATTICE_SIZE_FEET);
  const bounds = new T.LineSegments(new T.EdgesGeometry(boundsGeometry), new T.LineDashedMaterial({
    color: '#6bb8b8', transparent: true, opacity: .55, depthWrite: false, dashSize: 5, gapSize: 4
  }));
  boundsGeometry.dispose();
  bounds.computeLineDistances();

  const outline = createSelectionReticle(T, cellGeometry);
  const slotEdges = new T.EdgesGeometry(cellGeometry);

  const exitDockMarkers = new T.Group();
  const exitDockEdgeMat = new T.LineBasicMaterial({
    color: new T.Color().setRGB(2.5, 1.85, 0.78),
    transparent: true,
    opacity: 0.92,
    depthTest: false,
    depthWrite: false
  });
  const exitDockFillMat = new T.MeshBasicMaterial({
    color: '#efc17c',
    transparent: true,
    opacity: 0.24,
    depthTest: false,
    depthWrite: false
  });
  const exitShellEdgeMat = new T.LineBasicMaterial({
    color: new T.Color().setRGB(0.85, 2.8, 2.3),
    transparent: true,
    opacity: 0.85,
    depthTest: false,
    depthWrite: false
  });
  for (const exit of SHELL_EXITS) {
    const markerGroup = new T.Group();
    markerGroup.userData.exitId = exit.id;
    const dockPos = roomCenterFeet(exit.inner);
    const dockEdges = new T.LineSegments(slotEdges, exitDockEdgeMat);
    const dockFill = new T.Mesh(cellGeometry, exitDockFillMat);
    dockEdges.scale.setScalar(1.06);
    dockEdges.position.set(...dockPos);
    dockFill.position.copy(dockEdges.position);
    dockEdges.renderOrder = 6;
    dockFill.renderOrder = 5;
    const shellEdges = new T.LineSegments(slotEdges, exitShellEdgeMat);
    shellEdges.position.set(...roomCenterFeet(exit.slot));
    shellEdges.renderOrder = 6;
    markerGroup.add(dockEdges, dockFill, shellEdges);
    exitDockMarkers.add(markerGroup);
  }
  exitDockMarkers.visible = false;

  const solvePath = [];
  const solveSteps = [];
  const solveCentroid = new T.Vector3();
  const solvePoints = [];

  const solveMarkers = new T.Group();
  const solveLineGeo = new T.BufferGeometry();
  const solveLine = new T.Line(solveLineGeo, new T.LineBasicMaterial({
    color: new T.Color().setRGB(0.65, 2.8, 2.3),
    transparent: true,
    opacity: .95,
    depthTest: false,
    depthWrite: false
  }));
  solveLine.renderOrder = 6;

  function rebuildSolvePath() {
    const spawn = seededSpawnRoom();
    const innerSolvePath = findSafePath(spawn, BRIDGE_INNER_DOCK) ?? [spawn];
    solvePath.length = 0;
    solvePath.push(...innerSolvePath, BRIDGE_SLOTS[0]);
    solveSteps.length = 0;
    for (let index = 0; index < solvePath.length; index++) {
      const coord = solvePath[index];
      if (index === solvePath.length - 1) {
        solveSteps.push({
          coord: [...BRIDGE_SLOTS[0]],
          isBridge: true,
          codes: null,
          factors: null,
          adjTraps: []
        });
      } else {
        const hazard = roomHazard(coord);
        const adjTraps = [0, 1, 2, 3, 4, 5].map(d => neighbor(coord, d)).filter(n => n && roomHazard(n).trapped);
        solveSteps.push({
          coord,
          isBridge: false,
          codes: roomCodes(coord),
          factors: hazard.axes.map(axis => formatFactorization(axis)).join(' · '),
          adjTraps
        });
      }
    }
    solveCentroid.set(0, 0, 0);
    solvePoints.length = 0;
    for (const coord of solvePath) {
      const pt = new T.Vector3(...roomCenterFeet(coord));
      solveCentroid.add(pt);
      solvePoints.push(pt);
    }
    solveCentroid.divideScalar(Math.max(1, solvePoints.length));
    solveLineGeo.setFromPoints(solvePoints);
    solveLineGeo.computeBoundingSphere();
  }
  rebuildSolvePath();
  const solveActiveCage = new T.LineSegments(slotEdges, new T.LineBasicMaterial({
    color: new T.Color().setRGB(0.85, 3.0, 2.6),
    transparent: true,
    depthTest: false,
    depthWrite: false
  }));
  solveActiveCage.scale.setScalar(1.04);
  solveActiveCage.renderOrder = 6;
  const solveActiveFill = new T.Mesh(cellGeometry, new T.MeshBasicMaterial({
    color: '#7bf5e3',
    transparent: true,
    opacity: .24,
    depthTest: false,
    depthWrite: false
  }));
  solveActiveFill.renderOrder = 5;
  const solveBridgeCage = new T.LineSegments(slotEdges, new T.LineBasicMaterial({
    color: new T.Color().setRGB(2.8, 1.85, 0.72),
    transparent: true,
    depthTest: false,
    depthWrite: false
  }));
  solveBridgeCage.scale.setScalar(1.06);
  solveBridgeCage.renderOrder = 6;
  solveBridgeCage.position.set(...roomCenterFeet(BRIDGE_SLOTS[0]));
  const solveBridgeFill = new T.Mesh(cellGeometry, new T.MeshBasicMaterial({
    color: '#e8a848',
    transparent: true,
    opacity: .28,
    depthTest: false,
    depthWrite: false
  }));
  solveBridgeFill.renderOrder = 5;
  solveBridgeFill.position.copy(solveBridgeCage.position);
  solveMarkers.add(solveLine, solveActiveCage, solveActiveFill, solveBridgeCage, solveBridgeFill);

  const solveTrapEdgeMat = new T.LineBasicMaterial({
    color: new T.Color().setRGB(2.6, 0.58, 0.48),
    transparent: true,
    opacity: .92,
    depthTest: false,
    depthWrite: false
  });
  const solveTrapFillMat = new T.MeshBasicMaterial({
    color: '#e85245',
    transparent: true,
    opacity: .18,
    depthTest: false,
    depthWrite: false
  });
  const solveTrapBoxes = Array.from({ length: 6 }, () => {
    const edges = new T.LineSegments(slotEdges, solveTrapEdgeMat);
    const fill = new T.Mesh(cellGeometry, solveTrapFillMat);
    edges.renderOrder = 6;
    fill.renderOrder = 5;
    edges.visible = false;
    fill.visible = false;
    solveMarkers.add(edges, fill);
    return { edges, fill };
  });
  solveMarkers.visible = false;

  const ambient = new T.HemisphereLight('#c4f0f8', '#1b2a33', 1.1);
  const sun = new T.DirectionalLight('#dcfaff', 2.45);
  sun.position.set(420, 640, 340);
  const rim = new T.DirectionalLight('#f2b468', 1.25);
  rim.position.set(-480, -160, -440);
  const overviewDust = createAtmosphericDust(T, {
    count: 240, span: 540, size: 1.45, color: '#9cf5ec', opacity: 0.20, seed: 403
  });
  const overviewExits = createAllExitHatches(T);
  overviewExits.setActiveExit(null);

  const customRouteGroup = new T.Group();
  const customRouteLine = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      color: new T.Color().setRGB(2.6, 1.9, 0.72),
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false
    })
  );
  customRouteLine.renderOrder = 6;
  const customRouteGhost = new T.Mesh(
    new T.BoxGeometry(ROOM_SIZE_FEET * 0.72, ROOM_SIZE_FEET * 0.72, ROOM_SIZE_FEET * 0.72),
    new T.MeshBasicMaterial({
      color: new T.Color().setRGB(3.2, 2.2, 0.85),
      transparent: true,
      opacity: 0.82,
      depthTest: false,
      depthWrite: false
    })
  );
  customRouteGhost.renderOrder = 7;
  customRouteGhost.visible = false;
  const ghostFrom = new T.Vector3();
  const ghostTo = new T.Vector3();
  customRouteGroup.add(customRouteLine, customRouteGhost);
  customRouteGroup.visible = false;

  overview.add(
    cells, wire, bounds, outline, solveMarkers, exitDockMarkers, customRouteGroup,
    createOuterShell(T), overviewExits.group, overviewDust, ambient, sun, rim
  );

  find('shell-span').textContent = SHELL_INTERIOR_FEET + ' ft shell';
  const positions = [];
  let selectedCellIndex = -1;
  let azimuth = .57;
  let elevation = .43;
  let zoom = 1;

  const cellPalette = ['#3b6a73', '#427780', '#4a7f87', '#53868d', '#588a92'].map(value => new T.Color(value));
  const safeScanColor = new T.Color('#274852');
  const trappedScanColor = new T.Color('#d94b43');
  const cellGlows = pos => {
    if (isHazardScan()) return roomHazard(pos).trapped ? 1.15 : 0.12;
    const [x, y, z] = pos;
    return 0.16 + ((x * 13 + y * 7 + z * 19) % 5) * 0.032;
  };
  const cellTint = pos => {
    if (isHazardScan()) return roomHazard(pos).trapped ? trappedScanColor : safeScanColor;
    const [x, y, z] = pos;
    return cellPalette[(x * 29 + y * 17 + z * 43) % cellPalette.length];
  };

  const scaleFeet = ROOM_SIZE_FEET * 5;
  const scale = find('scale-marker');
  find('scale-label').textContent = scaleFeet + ' ft';
  const cutMarker = find('cut-marker');
  const orientationAxes = [...find('survey-overlay').querySelectorAll('[data-orientation-axis]')];

  function readoutInsets() {
    return [0, 0];
  }

  function updateOrbit() {
    const height = Math.max(1, stage.clientHeight);
    const width = Math.max(1, stage.clientWidth);
    const aspect = width / height;
    const [insetX, insetY] = isSolvePhase() ? readoutInsets(width) : [0, 0];
    // Fit the shorter unobstructed dimension with equal pixel scale on both axes.
    const span = Math.max(1, Math.min(width - insetX, height - insetY));
    const halfHeight = SHELL_INTERIOR_FEET * .88 * zoom * height / span;
    const horizontalOffset = insetX * halfHeight / height;
    const verticalOffset = insetY * halfHeight / height;
    orbit.left = -halfHeight * aspect + horizontalOffset;
    orbit.right = halfHeight * aspect + horizontalOffset;
    orbit.top = halfHeight - verticalOffset;
    scale.style.setProperty('--scale-width', scaleFeet * height / (2 * halfHeight) + 'px');
    orbit.bottom = -halfHeight - verticalOffset;
    orbit.updateProjectionMatrix();
    const distance = ROOM_SIZE_FEET * 70;
    const horizontal = distance * Math.cos(elevation);
    orbit.position.set(horizontal * Math.sin(azimuth), distance * Math.sin(elevation), horizontal * Math.cos(azimuth)).add(origin);
    orbit.lookAt(origin);
    orbit.updateMatrixWorld();
    for (const [axis, indicator] of orientationAxes.entries()) {
      cameraAxis.set(0, 0, 0).setComponent(worldAxis(axis), 1).transformDirection(orbit.matrixWorldInverse);
      const x = 24 * cameraAxis.x;
      const y = -24 * cameraAxis.y;
      indicator.style.setProperty('--axis-x', x + 'px');
      indicator.style.setProperty('--axis-y', y + 'px');
      indicator.style.setProperty('--axis-length', Math.hypot(x, y) + 'px');
      indicator.style.setProperty('--axis-angle', Math.atan2(y, x) + 'rad');
    }
  }

  function panOrbit(dxPx, dyPx) {
    panRight.setFromMatrixColumn(orbit.matrixWorld, 0).normalize();
    panUp.setFromMatrixColumn(orbit.matrixWorld, 1).normalize();
    const worldPerPx = (orbit.top - orbit.bottom) / Math.max(1, stage.clientHeight);
    origin.addScaledVector(panRight, -dxPx * worldPerPx).addScaledVector(panUp, dyPx * worldPerPx);
    const limit = SHELL_INTERIOR_FEET * 0.85;
    origin.x = T.MathUtils.clamp(origin.x, -limit, limit);
    origin.y = T.MathUtils.clamp(origin.y, -limit, limit);
    origin.z = T.MathUtils.clamp(origin.z, -limit, limit);
    updateOrbit();
  }

  function highlightSelectedRoom(room) {
    if (selectedCellIndex >= 0 && selectedCellIndex < positions.length) {
      cellGlow.setX(selectedCellIndex, cellGlows(positions[selectedCellIndex]));
    }
    outline.visible = room[currentAxis()] <= Number(depthControl.value);
    outline.position.set(...roomCenterFeet(room));
    if (outline.visible) {
      selectedCellIndex = positions.findIndex(pos => pos[0] === room[0] && pos[1] === room[1] && pos[2] === room[2]);
      if (selectedCellIndex >= 0) cellGlow.setX(selectedCellIndex, 1.75);
    } else {
      selectedCellIndex = -1;
    }
    cellGlow.needsUpdate = true;
  }

  function refreshWireframe(asLines = isWireframe()) {
    cells.visible = !asLines;
    wire.visible = asLines;
    if (!asLines) return;
    wire.material.opacity = isSolvePhase() ? .035 : .12;
    wire.geometry.dispose();
    wire.geometry = new T.BufferGeometry();
    const lines = wireframePositions(currentAxis(), Number(depthControl.value));
    wire.geometry.setAttribute('position', new T.Float32BufferAttribute(lines, 3));
  }

  function fillLattice() {
    const depth = Number(depthControl.value);
    bounds.visible = depth < SIDE;
    cutMarker.hidden = !bounds.visible;
    cutMarker.textContent = 'Cut ' + 'XYZ'[currentAxis()] + ' ≤ ' + depth;
    depthControl.style.setProperty('--cut-ratio', (depth - 1) / (SIDE - 1) * 100 + '%');
    positions.length = 0;
    selectedCellIndex = -1;
    for (const coordinate of visibleRooms(currentAxis(), depth)) {
      const index = positions.length;
      positions.push(coordinate);
      cells.setMatrixAt(index, matrix.makeTranslation(...roomCenterFeet(coordinate)));
      cells.setColorAt(index, cellTint(coordinate));
      cellGlow.setX(index, cellGlows(coordinate));
    }
    cells.count = positions.length;
    cells.instanceMatrix.needsUpdate = true;
    cells.instanceColor.needsUpdate = true;
    cellGlow.needsUpdate = true;
    cells.computeBoundingSphere();
    refreshWireframe();
    find('amount').textContent = depth + ' / ' + SIDE;
    fullButton.textContent = depth === SIDE ? 'Restore cutaway' : 'Show full cube';
    onUpdateModeStatus(cells.count);
    onSelectRoom();
  }

  function pickRoom(ray) {
    overview.updateMatrixWorld();
    const hit = ray.intersectObject(cells, false)[0];
    return hit ? [...positions[hit.instanceId]] : null;
  }

  function setCustomRoute(rooms) {
    if (!Array.isArray(rooms) || rooms.length < 2) {
      customRouteGroup.visible = false;
      customRouteGhost.visible = false;
      return;
    }
    customRouteLine.geometry.dispose();
    customRouteLine.geometry = new T.BufferGeometry().setFromPoints(
      rooms.map(coord => new T.Vector3(...roomCenterFeet(coord)))
    );
    customRouteGroup.visible = true;
  }

  function setCustomRouteGhost(coordA, coordB = null, localT = 0) {
    if (!coordA) {
      customRouteGhost.visible = false;
      return;
    }
    const cA = roomCenterFeet(coordA);
    const cB = roomCenterFeet(coordB ?? coordA);
    ghostFrom.set(cA[0], cA[1], cA[2]);
    ghostTo.set(cB[0], cB[1], cB[2]);
    const alpha = Math.max(0, Math.min(1, localT));
    customRouteGhost.position.copy(ghostFrom).lerp(ghostTo, alpha);
    customRouteGhost.visible = true;
  }

  return {
    scene: overview,
    camera: orbit,
    origin,
    wire,
    outline,
    exitDockMarkers,
    solveMarkers,
    solvePath,
    solveSteps,
    solvePoints,
    solveCentroid,
    solveLineGeo,
    solveActiveCage,
    solveActiveFill,
    solveTrapBoxes,
    overviewDust,
    overviewExits,
    readoutInsets,
    panOrbit,
    updateOrbit,
    refreshWireframe,
    fillLattice,
    rebuildSolvePath,
    highlightSelectedRoom,
    pickRoom,
    setCustomRoute,
    setCustomRouteGhost,
    setExitMode: (mode) => {
      const canon = mode === 'canon';
      overviewExits.setExitMode?.(mode);
      for (const child of exitDockMarkers.children) {
        child.visible = !canon || child.userData.exitId === '+Y';
      }
    },
    getCellCount: () => cells.count,
    getOrbitState: () => ({ azimuth, elevation, zoom }),
    setOrbitState: (next) => {
      if (next.azimuth !== undefined) azimuth = next.azimuth;
      if (next.elevation !== undefined) elevation = next.elevation;
      if (next.zoom !== undefined) zoom = next.zoom;
    },
    orbitBy: (dAzimuth, dElevation) => {
      azimuth += dAzimuth;
      elevation = T.MathUtils.clamp(elevation + dElevation, -1.48, 1.48);
      updateOrbit();
    },
    zoomBy: (factor) => {
      zoom = T.MathUtils.clamp(zoom * factor, .35, 2);
      updateOrbit();
    },
    recenter: () => {
      origin.set(0, 0, 0);
      updateOrbit();
    }
  };
}
