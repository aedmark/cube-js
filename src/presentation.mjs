import {
  INTERIOR_SIZE_FEET, ROOM_SIZE_FEET, SIDE,
  neighbor, roomCenterFeet, roomCodes, roomHazard, roomSurvey, sampleRoom
} from './lattice.mjs';
import { BRIDGE_DOCK_SHIFT, BRIDGE_INNER_DOCK, CYCLE_SHIFTS } from './bridge-cycle.mjs';
import { DOOR_OPEN_ANGLE, FLOOR_EYE_Y } from './first-person.mjs';

const ROOM_HALF = ROOM_SIZE_FEET / 2;
const INTERIOR_HALF = INTERIOR_SIZE_FEET / 2;
const SURVEY_MS = 8500;
const APPROACH_MS = 3900;
const INSPECT_MS = 14500;
const SOLVE_MS = 18000;
const SOLVE_TRAVEL_MS = 15200;
const FADE_MS = 320;
const MOTION_CHAPTERS = [
  { title: 'Full movement cycle · 0 → 180 (24h)', duration: 32000, from: 0, to: CYCLE_SHIFTS, travel: 30000, full: true, showCount: true, followBridge: true, wireframe: true, slideStart: 0.08 },
  { title: 'Bridge docking · exit schematic', duration: 11000, from: BRIDGE_DOCK_SHIFT - 4, to: BRIDGE_DOCK_SHIFT, travel: 3740, full: false, schematic: true, slideStart: 0.08 },
  { title: 'Exit alignment · full megastructure', duration: 28000, from: 0, to: CYCLE_SHIFTS, travel: 25000, full: true, orbit: true, wireframe: false, cinematic: true, slideStart: 0.08 }
];
export const INSPECTION_END = SURVEY_MS + APPROACH_MS + INSPECT_MS;
export const SOLVE_END = INSPECTION_END + SOLVE_MS;
export const TOUR_END = SOLVE_END + MOTION_CHAPTERS.reduce((duration, chapter) => duration + chapter.duration, 0);

export function createPresentationDirector(T, {
  canvas, renderer, viewer, stage, find, format, pipeline, audio, bridge, chamber,
  overview, eye, reducedMotion, axisControls, depthControl, currentAxis,
  enterButton, playButton, getRoom, setRoom, isInRoom, setMode,
  getInBridge, setBridgeMode, setInspectorOpen, selectedRoom, clearDrag, draw
}) {
  const readout = find('presentation-readout');
  const readoutPhase = find('presentation-phase');
  const readoutProgress = find('presentation-progress');
  const readoutChapter = find('presentation-chapter');
  const readoutRoom = find('presentation-room');
  const readoutMechanics = find('presentation-mechanics');
  const readoutSolve = find('presentation-solve');
  const readoutSection = find('presentation-section');

  let presentation;

  function startSurvey() {
    if (presentation.phase && presentation.phase !== 'survey') {
      pipeline.triggerGlitch(0.55);
      audio.glitch();
    }
    presentation.elapsed = 0;
    presentation.phase = 'survey';
    readoutPhase.textContent = 'Exterior survey · 6 outer-shell exits';
    readoutRoom.hidden = true;
    readoutMechanics.hidden = true;
    readoutSolve.hidden = true;
    overview.solveMarkers.visible = false;
    overview.exitDockMarkers.visible = true;
    overview.overviewExits.setActiveExit(null);
    axisControls[2].checked = true;
    depthControl.value = SIDE;
    overview.origin.set(0, 0, 0);
    overview.setOrbitState({ azimuth: .57, elevation: .43, zoom: 1 });
    overview.updateOrbit();
    if (isInRoom()) setMode(false);
    else overview.fillLattice();
    overview.outline.visible = false;
  }

  function updatePresentationRoomReadout(targetRoom) {
    const { boundaryDepth, openHatches, centerOffsetFeet } = roomSurvey(targetRoom);
    find('presentation-coordinate').textContent = 'Room (' + targetRoom.join(', ') + ')';
    find('presentation-code').textContent = roomCodes(targetRoom).join(' / ');
    find('presentation-depth').textContent = boundaryDepth === 0 ? 'At face' : boundaryDepth + (boundaryDepth === 1 ? ' room' : ' rooms');
    find('presentation-hatches').textContent = openHatches + ' / 6';
    find('presentation-offset').textContent = format.format(Math.round(centerOffsetFeet)) + ' ft';
  }

  function startApproach() {
    presentation.phase = 'approach';
    pipeline.triggerGlitch(0.55);
    audio.glitch();
    overview.exitDockMarkers.visible = false;
    overview.overviewExits.setActiveExit(null);
    let candidate = sampleRoomSafe(presentation.lastSample);
    setRoom(candidate);
    presentation.lastSample = candidate;
    updatePresentationRoomReadout(candidate);
    readoutPhase.textContent = 'Approach to starting slot';
    readoutRoom.hidden = false;
    depthControl.value = candidate[2];
    overview.fillLattice();
    overview.origin.set(...roomCenterFeet(candidate));
    overview.setOrbitState({ azimuth: .57, elevation: .43, zoom: 1 });
    overview.updateOrbit();
  }

  function pickPresentationNeighbor(sourceRoom) {
    const srcTint = (sourceRoom[0] + sourceRoom[1] + sourceRoom[2]) % 5;
    let fallbackSafe = null;
    let fallbackAny = null;
    for (const index of [0, 1, 2, 3]) {
      const next = neighbor(sourceRoom, index);
      if (!next) continue;
      if (!fallbackAny) fallbackAny = { index, next };
      if (!roomHazard(next).trapped) {
        if (!fallbackSafe) fallbackSafe = { index, next };
        if ((next[0] + next[1] + next[2]) % 5 !== srcTint) return { index, next };
      }
    }
    return fallbackSafe ?? fallbackAny;
  }

  function startInteriorDemo(state) {
    state.phase = 'interior';
    state.interior = null;
    pipeline.triggerGlitch(0.55);
    audio.glitch();
    audio.telemetryBurst();
    readoutPhase.textContent = 'Room inspection';
    setMode(true);
    chamber.clearAdjacent();
    chamber.resetAllDoors();
    const room = getRoom();
    const pick = pickPresentationNeighbor(room);
    if (!pick) return;
    const { index, next } = pick;
    const entryHatch = index ^ 1;
    const offset = new T.Vector3(...roomCenterFeet(next)).sub(new T.Vector3(...roomCenterFeet(room)));
    const dir = offset.clone().normalize();
    const nextCodes = roomCodes(next);
    const nextHazard = roomHazard(next);
    const nextOpenStates = [0, 1, 2, 3, 4, 5].map(i => neighbor(next, i) !== null);
    chamber.setThresholdPlaque(index, nextCodes, true);
    chamber.stageAdjacent(next, offset, nextOpenStates, nextHazard.trapType);

    const lookProbe = eye.clone();
    lookProbe.position.set(0, 0, 0);
    lookProbe.lookAt(dir);
    const sillPos = dir.clone().multiplyScalar(INTERIOR_HALF - 1.35).setY(0.05);
    const inspectProbe = eye.clone();
    inspectProbe.position.copy(sillPos);
    inspectProbe.lookAt(dir.clone().multiplyScalar(ROOM_HALF - 0.35).setY(-1.25));

    const startPos = eye.position.clone();
    const panEndPos = startPos.clone().add(new T.Vector3(0, 0, -0.45));
    const startEuler = new T.Euler().setFromQuaternion(eye.quaternion, 'YXZ');
    const panEndQuat = new T.Quaternion().setFromEuler(new T.Euler(startEuler.x, startEuler.y - 0.52, 0, 'YXZ'));

    const landPos = dir.clone().multiplyScalar(ROOM_SIZE_FEET - INTERIOR_HALF + 3.4).setY(FLOOR_EYE_Y);
    const faceQuat = lookProbe.quaternion.clone();

    state.interior = {
      hatchIndex: index,
      entryHatch,
      nextRoom: next,
      offset,
      dir,
      startPos,
      panEndPos,
      startEuler,
      panEndQuat,
      prePos: dir.clone().multiplyScalar(INTERIOR_HALF - 3.85).setY(-1.15),
      sillPos,
      throughPos: dir.clone().multiplyScalar(ROOM_SIZE_FEET - INTERIOR_HALF + 2.6).setY(-0.22),
      landPos,
      faceQuat,
      inspectQuat: inspectProbe.quaternion.clone(),
      settleStart: landPos.clone().sub(offset),
      settleEuler: new T.Euler().setFromQuaternion(faceQuat, 'YXZ'),
      doorAPlayed: false,
      doorBPlayed: false,
      committed: false
    };
  }

  function stepInteriorDemo(state, progress) {
    const demo = state.interior;
    if (!demo) return;
    if (progress < 0.22) {
      const u = T.MathUtils.smoothstep(progress, 0, 0.22);
      eye.position.lerpVectors(demo.startPos, demo.panEndPos, u);
      eye.rotation.set(
        demo.startEuler.x + 0.14 * Math.sin(Math.PI * u),
        demo.startEuler.y + 0.52 * Math.sin(Math.PI * 1.5 * u),
        0
      );
      return;
    }
    if (progress < 0.38) {
      const s = T.MathUtils.smoothstep(progress, 0.22, 0.38);
      eye.position.lerpVectors(demo.panEndPos, demo.prePos, s);
      eye.quaternion.slerpQuaternions(demo.panEndQuat, demo.faceQuat, s);
      return;
    }
    if (progress < 0.54) {
      if (!demo.doorAPlayed) {
        demo.doorAPlayed = true;
        audio.hatch(true);
        readoutPhase.textContent = 'Room inspection · threshold check';
      }
      const u = (progress - 0.38) / 0.16;
      const wheelAngle = Math.min(1, u / 0.45) * Math.PI * 2.5;
      const openAngle = T.MathUtils.smoothstep(u, 0.18, 0.72) * DOOR_OPEN_ANGLE;
      chamber.setDoorPose(demo.hatchIndex, { wheelAngle, openAngle, visible: true });
      const lean = T.MathUtils.smoothstep(u, 0.48, 1.0);
      eye.position.lerpVectors(demo.prePos, demo.sillPos, lean);
      eye.quaternion.slerpQuaternions(demo.faceQuat, demo.inspectQuat, lean);
      return;
    }
    if (!demo.committed) {
      chamber.setDoorPose(demo.hatchIndex, { wheelAngle: Math.PI * 2.5, openAngle: DOOR_OPEN_ANGLE, visible: true });
    }
    if (progress < 0.66) {
      if (!demo.doorBPlayed) {
        demo.doorBPlayed = true;
        audio.hatch(true);
        readoutPhase.textContent = 'Room inspection · unlatching Door B';
      }
      const u = (progress - 0.54) / 0.12;
      const doorBWheel = Math.min(1, u / 0.48) * Math.PI * 2.5;
      const doorBOpen = T.MathUtils.smoothstep(u, 0.38, 1.0) * DOOR_OPEN_ANGLE;
      chamber.setAdjacentDoorPose(demo.entryHatch, { wheelAngle: doorBWheel, openAngle: doorBOpen });
      eye.position.copy(demo.sillPos);
      eye.quaternion.slerpQuaternions(demo.inspectQuat, demo.faceQuat, T.MathUtils.smoothstep(u, 0, 0.85));
      return;
    }
    if (progress < 0.84) {
      if (!demo.committed) {
        chamber.setAdjacentDoorPose(demo.entryHatch, { wheelAngle: Math.PI * 2.5, openAngle: DOOR_OPEN_ANGLE });
      }
      const u = (progress - 0.66) / 0.18;
      if (u < 0.72) {
        const s = T.MathUtils.smoothstep(u, 0, 0.72);
        eye.position.lerpVectors(demo.sillPos, demo.throughPos, s);
        eye.position.y += 0.12 * Math.sin(s * Math.PI * 2);
      } else {
        const s = T.MathUtils.smoothstep(u, 0.72, 1.0);
        eye.position.lerpVectors(demo.throughPos, demo.landPos, s);
      }
      eye.quaternion.copy(demo.faceQuat);
      return;
    }
    if (!demo.committed) {
      demo.committed = true;
      const nextRoom = [...demo.nextRoom];
      setRoom(nextRoom);
      chamber.clearAdjacent();
      chamber.resetAllDoors();
      selectedRoom();
      updatePresentationRoomReadout(nextRoom);
      readoutPhase.textContent = 'Room inspection · entered (' + nextRoom.join(', ') + ')';
      audio.telemetryBurst();
      eye.position.copy(demo.settleStart);
    }
    const s = T.MathUtils.smoothstep(progress, 0.84, 1.0);
    eye.position.copy(demo.settleStart).addScaledVector(demo.dir, 1.15 * s);
    eye.rotation.set(
      demo.settleEuler.x + 0.04 * Math.sin(Math.PI * s),
      demo.settleEuler.y + 0.22 * Math.sin(Math.PI * s),
      0
    );
  }

  function showSolveRun(time, still) {
    if (presentation.phase !== 'solve') {
      presentation.phase = 'solve';
      presentation.interior = null;
      presentation.solveStep = -1;
      chamber.clearAdjacent();
      chamber.resetAllDoors();
      pipeline.triggerGlitch(0.65);
      audio.glitch();
      readoutPhase.textContent = 'Solving the Cube · safe route';
      readoutRoom.hidden = true;
      readoutMechanics.hidden = true;
      readoutSolve.hidden = false;
      overview.solveMarkers.visible = true;
      overview.exitDockMarkers.visible = false;
      overview.overviewExits.setActiveExit(null);
      if (isInRoom()) setMode(false);
      axisControls[2].checked = true;
      depthControl.value = Math.max(...overview.solvePath.map(p => p[2]));
      overview.fillLattice();
      overview.refreshWireframe(true);
      overview.outline.visible = false;
      overview.origin.copy(overview.solveCentroid);
      overview.setOrbitState({ elevation: .44, zoom: .26 });
    }
    const orbitProgress = still ? 1 : time / SOLVE_MS;
    overview.setOrbitState({ azimuth: .52 + (still ? 0 : .42 * orbitProgress) });
    overview.updateOrbit();
    const travelProgress = still ? 1 : Math.min(1, time / SOLVE_TRAVEL_MS);
    const step = still
      ? overview.solveSteps.length - 1
      : Math.min(overview.solveSteps.length - 1, Math.floor(travelProgress * overview.solveSteps.length));
    if (step !== presentation.solveStep) {
      if (presentation.solveStep !== -1) audio.tick(step);
      presentation.solveStep = step;
      const info = overview.solveSteps[step];
      setRoom(info.isBridge ? [...BRIDGE_INNER_DOCK] : [...info.coord]);
      overview.solveLineGeo.setDrawRange(0, Math.max(1, step + 1));
      overview.solveActiveCage.position.copy(overview.solvePoints[step]);
      overview.solveActiveFill.position.copy(overview.solvePoints[step]);
      for (let i = 0; i < overview.solveTrapBoxes.length; i++) {
        const box = overview.solveTrapBoxes[i];
        const trapCoord = info.adjTraps[i];
        box.edges.visible = Boolean(trapCoord);
        box.fill.visible = Boolean(trapCoord);
        if (trapCoord) {
          box.edges.position.set(...roomCenterFeet(trapCoord));
          box.fill.position.copy(box.edges.position);
        }
      }
      find('solve-step').textContent = 'Step ' + (step + 1) + ' / ' + overview.solveSteps.length + ' · (' + info.coord.join(', ') + ')' + (info.isBridge ? ' · Bridge' : '');
      find('solve-codes').textContent = info.isBridge ? 'Exit bridge · Y = 27 shell gap' : info.codes.join(' / ');
      find('solve-check').textContent = info.isBridge ? 'Safe · outer shell exit' : 'Composite · ' + info.factors;
      find('solve-traps').textContent = info.isBridge
        ? 'Bridge reached · exit ahead'
        : (info.adjTraps.length
          ? info.adjTraps.length + ' adjacent prime-power ' + (info.adjTraps.length === 1 ? 'hazard' : 'hazards')
          : 'None on adjacent hatches');
    }
  }

  function showMotionChapter(chapter, time, still) {
    const state = presentation;
    if (state.phase !== chapter.title) {
      state.phase = chapter.title;
      state.mechanicsKey = undefined;
      state.dockedId = null;
      state.schematicStage = -1;
      pipeline.triggerGlitch(0.6);
      audio.glitch();
      readoutPhase.textContent = chapter.title;
      readoutRoom.hidden = true;
      readoutSolve.hidden = true;
      overview.solveMarkers.visible = false;
      overview.exitDockMarkers.visible = false;
      readoutMechanics.hidden = false;
      find('presentation-shift-row').hidden = !chapter.showCount;
      readoutSection.hidden = !chapter.section;
      for (const row of readoutMechanics.querySelectorAll('[data-presentation-exit-row]')) {
        row.hidden = Boolean(chapter.section);
      }
    }
    const fraction = still ? 1 : Math.min(time / chapter.travel, 1);
    const at = T.MathUtils.lerp(chapter.from, chapter.to, fraction);
    const schematicProgress = chapter.schematic ? (still ? 0.92 : Math.min(1, time / chapter.duration)) : null;
    let section;
    if (chapter.section) {
      const [insetX, insetY] = overview.readoutInsets(stage.clientWidth);
      section = { plane: chapter.section, right: insetX / stage.clientWidth, bottom: insetY / stage.clientHeight };
    }
    const { shift, elapsed, moving, movingBridge, scheduled, sectionScheduled, dockedExit } = bridge.present(
      renderer, at, chapter.full, section, performance.now(),
      {
        orbit: Boolean(chapter.orbit && !still),
        followBridge: Boolean(chapter.followBridge && !still),
        slideStart: chapter.slideStart,
        wireframe: Boolean(chapter.wireframe),
        focusExit: Boolean(chapter.focusExit),
        schematicProgress,
        cinematic: Boolean(chapter.cinematic)
      }
    );
    const key = shift + ':' + moving;
    if (state.mechanicsKey !== key) {
      if (state.mechanicsKey !== undefined) {
        if (movingBridge) {
          const shiftMs = chapter.travel / Math.max(1, Math.abs(chapter.to - chapter.from));
          audio.bridgeSweep((shiftMs * (1 - (chapter.slideStart ?? 0.08))) / 1000);
        } else if (!chapter.schematic) {
          audio.tick(shift);
        }
      }
      if (!chapter.schematic && dockedExit && dockedExit.id !== state.dockedId) audio.dock();
      state.dockedId = dockedExit?.id ?? null;
      state.mechanicsKey = key;
      if (!chapter.schematic) {
        const clock = 'Simulated shift ' + shift + ' / ' + CYCLE_SHIFTS;
        find('presentation-clock').textContent = chapter.section ? clock : clock + ' · ' + elapsed;
        if (chapter.showCount) find('presentation-shifting').textContent = format.format(scheduled);
        if (chapter.section) find('presentation-section-count').textContent = format.format(sectionScheduled);
        find('presentation-docking').textContent = dockedExit ? 'Docked · ' + dockedExit.id : 'In transit';
        find('presentation-latch').textContent = dockedExit ? 'Open · ' + dockedExit.id : 'Locked';
      }
    }
    if (chapter.schematic) {
      const stageIndex = schematicProgress < 0.34 ? 0 : schematicProgress < 0.54 ? 1 : schematicProgress < 0.74 ? 2 : 3;
      if (state.schematicStage !== stageIndex) {
        state.schematicStage = stageIndex;
        if (stageIndex === 0) {
          readoutPhase.textContent = 'Bridge docking · 1/4 Vertical approach';
          find('presentation-clock').textContent = 'Shaft (14, 27, 10 → 14)';
          find('presentation-docking').textContent = 'Approaching +Y dock';
          find('presentation-latch').textContent = 'Sealed';
        } else if (stageIndex === 1) {
          audio.dock();
          readoutPhase.textContent = 'Bridge docking · 2/4 Clamps & inner seal';
          find('presentation-clock').textContent = 'Inner (14, 26, 14) ↔ Bridge (14, 27, 14)';
          find('presentation-docking').textContent = 'Docked · Clamps locked';
          find('presentation-latch').textContent = 'Inner seal active';
        } else if (stageIndex === 2) {
          audio.hatch(true);
          readoutPhase.textContent = 'Bridge docking · 3/4 Outer shell unseals';
          find('presentation-clock').textContent = 'Bridge (14, 27, 14) → Y = 27.5 portal';
          find('presentation-docking').textContent = 'Docked · Portal open';
          find('presentation-latch').textContent = 'Unsealed · Exterior';
        } else {
          audio.telemetryBurst();
          readoutPhase.textContent = 'Bridge docking · 4/4 Exit traversal';
          find('presentation-clock').textContent = '(14, 26, 14) → Bridge → Exterior';
          find('presentation-docking').textContent = 'Traversal complete';
          find('presentation-latch').textContent = 'Open · Cube exited';
        }
      }
    }
    canvas.style.opacity = still ? '1' : String(Math.min(1, time / FADE_MS, (chapter.duration - time) / FADE_MS));
  }

  function playFrame(time) {
    const state = presentation;
    state.elapsed += Math.min(time - (state.previousTime ?? time), 100);
    state.previousTime = time;
    if (state.elapsed >= TOUR_END) startSurvey();

    const still = reducedMotion.matches;
    const elapsed = state.elapsed;
    const exteriorEnd = SURVEY_MS + APPROACH_MS;
    if (readoutProgress) readoutProgress.style.setProperty('--tour-progress', (elapsed / TOUR_END * 100).toFixed(2) + '%');
    let opacity = 1;
    if (elapsed < SURVEY_MS) {
      if (readoutChapter) readoutChapter.textContent = '01 / 07';
      const orbitProgress = still ? 0 : elapsed / SURVEY_MS;
      overview.setOrbitState({
        azimuth: .57 + 1.25 * Math.PI * orbitProgress,
        elevation: .43 + (still ? 0 : .06 * Math.sin(2 * Math.PI * orbitProgress))
      });
      overview.updateOrbit();
      if (!still) opacity = Math.min(1, elapsed / FADE_MS, (SURVEY_MS - elapsed) / FADE_MS);
    } else if (elapsed < exteriorEnd) {
      if (readoutChapter) readoutChapter.textContent = '02 / 07';
      if (state.phase !== 'approach') startApproach();
      const progress = still ? 1 : T.MathUtils.smoothstep(elapsed, SURVEY_MS, exteriorEnd);
      overview.origin.set(...roomCenterFeet(getRoom()));
      overview.setOrbitState({
        azimuth: .57 - .24 * progress,
        elevation: .43 - .21 * progress,
        zoom: Math.exp(Math.log(.055) * progress)
      });
      overview.updateOrbit();
      if (!still) opacity = Math.min(1, (elapsed - SURVEY_MS) / FADE_MS, (exteriorEnd - elapsed) / FADE_MS);
    } else if (elapsed < INSPECTION_END) {
      if (readoutChapter) readoutChapter.textContent = '03 / 07';
      if (state.phase !== 'interior') startInteriorDemo(state);
      if (!still) {
        const progress = (elapsed - exteriorEnd) / INSPECT_MS;
        stepInteriorDemo(state, progress);
        opacity = Math.min(1, (elapsed - exteriorEnd) / FADE_MS, (INSPECTION_END - elapsed) / FADE_MS);
      }
    } else if (elapsed < SOLVE_END) {
      if (readoutChapter) readoutChapter.textContent = '04 / 07';
      const solveTime = elapsed - INSPECTION_END;
      showSolveRun(solveTime, still);
      if (!still) opacity = Math.min(1, solveTime / FADE_MS, (SOLVE_END - elapsed) / FADE_MS);
    } else {
      let remaining = elapsed - SOLVE_END;
      for (const [index, chapter] of MOTION_CHAPTERS.entries()) {
        if (remaining < chapter.duration) {
          if (readoutChapter) readoutChapter.textContent = String(index + 5).padStart(2, '0') + ' / 07';
          showMotionChapter(chapter, remaining, still);
          return true;
        }
        remaining -= chapter.duration;
      }
    }
    canvas.style.opacity = String(opacity);
    return false;
  }

  function start(startAt = 0) {
    const orbitState = overview.getOrbitState();
    presentation = {
      elapsed: startAt,
      lastSample: getRoom(),
      prior: {
        room: getRoom(),
        axis: currentAxis(),
        depth: depthControl.value,
        azimuth: orbitState.azimuth,
        elevation: orbitState.elevation,
        zoom: orbitState.zoom,
        inRoom: isInRoom(),
        eyePosition: eye.position.clone(),
        eyeRotation: eye.rotation.clone(),
        motionScope: getInBridge(),
        motionPlaying: bridge.isPlaying()
      }
    };
    if (getInBridge()) setBridgeMode('');
    setInspectorOpen(false);
    clearDrag();
    viewer.classList.add('is-presenting');
    pipeline.resetMotionBlur();
    pipeline.setMotionBlur(0.38);
    readout.hidden = false;
    enterButton.disabled = true;
    playButton.textContent = 'Stop presentation';
    if (startAt === 0) startSurvey();
    draw();
  }

  function stop() {
    const prior = presentation.prior;
    presentation = undefined;
    pipeline.setMotionBlur(0);
    pipeline.resetMotionBlur();
    chamber.clearAdjacent();
    chamber.resetAllDoors();
    viewer.classList.remove('is-presenting');
    readout.hidden = true;
    enterButton.disabled = false;
    playButton.textContent = 'Play presentation';
    canvas.style.removeProperty('opacity');
    overview.solveMarkers.visible = false;
    overview.exitDockMarkers.visible = false;
    overview.overviewExits.setActiveExit(null);
    readoutSolve.hidden = true;
    setRoom(prior.room);
    axisControls[prior.axis].checked = true;
    depthControl.value = prior.depth;
    overview.origin.set(0, 0, 0);
    overview.setOrbitState({ azimuth: prior.azimuth, elevation: prior.elevation, zoom: prior.zoom });
    overview.updateOrbit();
    setMode(prior.inRoom);
    eye.position.copy(prior.eyePosition);
    eye.rotation.copy(prior.eyeRotation);
    depthControl.value = prior.depth;
    overview.fillLattice();
    if (prior.motionScope) setBridgeMode(prior.motionScope, prior.motionPlaying);
  }

  return {
    start,
    stop,
    playFrame,
    isActive: () => Boolean(presentation),
    getPhase: () => presentation?.phase ?? null
  };
}

function sampleRoomSafe(lastSample) {
  let candidate = sampleRoom(lastSample);
  for (let attempt = 0; attempt < 24 && roomHazard(candidate).trapped; attempt++) {
    candidate = sampleRoom(candidate);
  }
  return candidate;
}
