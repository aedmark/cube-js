import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../vendor/three.module.min.js';
import { TRAP_TYPES } from '../src/lattice.mjs';
import { FLOOR_HATCH_TOP, HALF, chamberFloorY } from '../src/traps/shared.mjs';
import { TRAP_CUTSCENE_TIMING, createFallenFigure, createTrapRig } from '../src/traps.mjs';

test('chamberFloorY clears raised center floor hatch and sits flush on surrounding floor', () => {
  assert.ok(chamberFloorY(0, 0) > FLOOR_HATCH_TOP, 'center hatch surface should sit above FLOOR_HATCH_TOP');
  assert.ok(chamberFloorY(4, 4) > -HALF + 0.03 && chamberFloorY(4, 4) < -HALF + 0.1, 'outer floor surface should clear -HALF');
});

test('TRAP_CUTSCENE_TIMING defines monotonically ordered cutscene beats', () => {
  assert.ok(TRAP_CUTSCENE_TIMING.TELEGRAPH_END > 0.5);
  assert.ok(TRAP_CUTSCENE_TIMING.IMPACT_END > TRAP_CUTSCENE_TIMING.TELEGRAPH_END);
  assert.ok(TRAP_CUTSCENE_TIMING.OVERLAY_AT > TRAP_CUTSCENE_TIMING.IMPACT_END);
  assert.ok(TRAP_CUTSCENE_TIMING.FERRO_CUT_AT < TRAP_CUTSCENE_TIMING.FERRO_BLOOM_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.FERRO_BLOOM_AT < TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START);
  assert.ok(TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START < TRAP_CUTSCENE_TIMING.FERRO_OVERLAY_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START >= TRAP_CUTSCENE_TIMING.SPIKE_RETRACT_START);
  assert.ok(TRAP_CUTSCENE_TIMING.FERRO_RETRACT_DURATION > 0.3 && TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START + TRAP_CUTSCENE_TIMING.FERRO_RETRACT_DURATION < TRAP_CUTSCENE_TIMING.FERRO_OVERLAY_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.HOOK_VOLLEY_START < TRAP_CUTSCENE_TIMING.HOOK_CUT_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.HOOK_CUT_AT < TRAP_CUTSCENE_TIMING.HOOK_TEAR_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.HOOK_TEAR_AT < TRAP_CUTSCENE_TIMING.HOOK_RETRACT_START);
  assert.ok(TRAP_CUTSCENE_TIMING.HOOK_RETRACT_START >= TRAP_CUTSCENE_TIMING.SPIKE_RETRACT_START);
  assert.ok(TRAP_CUTSCENE_TIMING.HOOK_RETRACT_DURATION > 0);
  assert.ok(TRAP_CUTSCENE_TIMING.PENDULUM_ROPE_START < TRAP_CUTSCENE_TIMING.PENDULUM_CUT_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.PENDULUM_CUT_AT < TRAP_CUTSCENE_TIMING.PENDULUM_SUSPEND_END);
  assert.ok(TRAP_CUTSCENE_TIMING.PENDULUM_SUSPEND_END < TRAP_CUTSCENE_TIMING.PENDULUM_BISECT_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.PENDULUM_BISECT_AT < TRAP_CUTSCENE_TIMING.PENDULUM_OVERLAY_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.VORTEX_CUT_AT < TRAP_CUTSCENE_TIMING.VORTEX_IMPACT_END);
  assert.ok(TRAP_CUTSCENE_TIMING.VORTEX_IMPACT_END < TRAP_CUTSCENE_TIMING.VORTEX_OVERLAY_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.LOOM_SWING_AT < TRAP_CUTSCENE_TIMING.LOOM_CUT_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.LOOM_CUT_AT < TRAP_CUTSCENE_TIMING.LOOM_FOLD_START);
  assert.ok(TRAP_CUTSCENE_TIMING.LOOM_FOLD_START < TRAP_CUTSCENE_TIMING.LOOM_COLLAPSE_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.LOOM_COLLAPSE_AT < TRAP_CUTSCENE_TIMING.LOOM_IMPACT_END);
  assert.ok(TRAP_CUTSCENE_TIMING.LOOM_IMPACT_END < TRAP_CUTSCENE_TIMING.LOOM_OVERLAY_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.LASER_PASS1_END < TRAP_CUTSCENE_TIMING.LASER_PASS2_START);
  assert.ok(TRAP_CUTSCENE_TIMING.LASER_PASS2_START < TRAP_CUTSCENE_TIMING.LASER_PASS2_END);
  assert.ok(TRAP_CUTSCENE_TIMING.LASER_PASS2_END < TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.TELEGRAPH_END + TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT < TRAP_CUTSCENE_TIMING.LASER_OVERLAY_AT);
});

test('createFallenFigure exposes ragdoll-driven articulated segments and burns or melts on trap type', () => {
  const figure = createFallenFigure(T);
  const { ragdoll, segments, setPose, resetPose, setHeadVisible, getFocusLocal, getEffectState } = figure.userData;
  assert.ok(ragdoll && segments.pelvisSeg && segments.chestSeg && segments.headSeg);
  assert.ok(segments.leftUpperArm && segments.leftForearm && segments.rightUpperArm && segments.rightForearm);
  assert.ok(segments.leftThigh && segments.leftShin && segments.leftBoot && segments.rightThigh && segments.rightShin && segments.rightBoot);

  resetPose();
  setHeadVisible(false);
  assert.equal(segments.headSeg.visible, false, 'setHeadVisible(false) should hide head mesh for first-person grapple');
  resetPose();
  assert.equal(segments.headSeg.visible, true, 'resetPose() should restore headSeg visibility');
  const standY = segments.pelvisSeg.position.y;
  assert.ok(standY > 2.5, `expected standing pelvis height > 2.5 ft, got ${standY}`);
  assert.equal(getEffectState().fireVisible, false);
  assert.equal(getEffectState().meltVisible, false);

  for (const trapType of TRAP_TYPES) {
    resetPose();
    setPose('fallen', 2.4, trapType);
    const fallenY = segments.pelvisSeg.position.y;
    assert.ok(fallenY < 0.9, `expected collapsed floor pelvis height < 0.9 ft for ${trapType}, got ${fallenY}`);
    const focus = getFocusLocal(new T.Vector3());
    assert.ok(focus.y >= 0.25 && focus.y < 1.2, `expected valid focus height for ${trapType}, got ${focus.y}`);
  }

  for (const sliceTrap of ['laser-grid', 'cryo-vent', 'chain-hooks', 'needle-loom', 'floor-maw', 'hemorrhage-dart']) {
    resetPose();
    setPose('fallen', 2.4, sliceTrap);
    const sliceState = getEffectState();
    assert.equal(sliceState.severed, true, `${sliceTrap} should dismember explorer into separate pieces`);
    if (sliceTrap === 'cryo-vent') {
      assert.ok(sliceState.freezeProgress > 0.8, `expected freezeProgress > 0.8, got ${sliceState.freezeProgress}`);
    }
    assert.ok(
      segments.headSeg.position.distanceTo(segments.chestSeg.position) > 0.9,
      `severed headSeg should separate physically from chestSeg for ${sliceTrap}`
    );
    for (const seg of Object.values(segments)) {
      assert.ok(seg.position.y >= 0.08 && seg.position.y < 1.2, `severed piece should settle on floor for ${sliceTrap}, got y=${seg.position.y}`);
    }
  }

  resetPose();
  setPose('impact', 2.4, 'laser-grid');
  assert.equal(getEffectState().severed, false, 'laser-grid should keep explorer intact through both laser passes');
  assert.ok(segments.pelvisSeg.position.y > 2.5, `expected standing laser-grid pelvis height > 2.5 ft before collapse, got ${segments.pelvisSeg.position.y}`);
  setPose('impact', 4.4, 'laser-grid');
  assert.equal(getEffectState().severed, true, 'laser-grid explorer should collapse into gory slabs after lasers clear');

  // Verify live dtSec stepping animates slabs falling smoothly instead of resetting effectElapsed
  resetPose();
  const dt = 1 / 60;
  const collapseAt = TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT;
  for (let f = 0; f < Math.floor((collapseAt - 0.10) / dt); f++) {
    setPose('impact', 0, 'laser-grid', dt);
  }
  assert.equal(getEffectState().severed, false, 'live laser-grid must stay intact until LASER_COLLAPSE_AT');
  assert.ok(segments.pelvisSeg.position.y > 2.5, `expected standing pelvis before live collapse, got ${segments.pelvisSeg.position.y}`);
  for (let f = 0; f < Math.ceil(0.35 / dt); f++) {
    setPose('impact', 0, 'laser-grid', dt);
  }
  assert.equal(getEffectState().severed, true, 'live laser-grid must sever smoothly after LASER_COLLAPSE_AT');
  assert.ok(segments.headSeg.position.y > 1.2, `expected headSeg mid-fall above floor at collapse+0.25s, got ${segments.headSeg.position.y}`);
  for (let f = 0; f < Math.ceil(1.2 / dt); f++) {
    setPose('impact', 0, 'laser-grid', dt);
  }
  assert.ok(segments.headSeg.position.y < 1.2, `expected headSeg settled on floor at collapse+1.4s, got ${segments.headSeg.position.y}`);

  resetPose();
  const sonicDt = 1 / 60;
  for (let f = 0; f < Math.ceil(0.60 / sonicDt); f++) {
    setPose('impact', 0, 'sonic-shatter', sonicDt);
  }
  assert.equal(getEffectState().headExploded, false, 'sonic-shatter head should still be swelling before SONIC_EXPLODE_AT');
  assert.equal(segments.headSeg.visible, true);
  assert.ok(segments.pelvisSeg.position.y > 2.4, `expected standing pelvis while head swells, got ${segments.pelvisSeg.position.y}`);
  for (let f = 0; f < Math.ceil((1.25 - 0.60) / sonicDt); f++) {
    setPose('impact', 0, 'sonic-shatter', sonicDt);
  }
  assert.equal(getEffectState().headExploded, true, 'sonic-shatter should explode head into giblets before ragdoll release');
  assert.equal(segments.headSeg.visible, false);
  assert.ok(segments.pelvisSeg.position.y > 2.4, `expected headless body STILL standing right after head burst, got ${segments.pelvisSeg.position.y}`);
  for (let f = 0; f < Math.ceil((3.20 - 1.25) / sonicDt); f++) {
    setPose('fallen', 0, 'sonic-shatter', sonicDt);
  }
  assert.equal(getEffectState().headExploded, true, 'sonic-shatter head should stay exploded after collapse');
  assert.ok(segments.pelvisSeg.position.y < 1.1, `expected headless body collapsed on floor after SONIC_RAGDOLL_AT, got ${segments.pelvisSeg.position.y}`);

  resetPose();
  setPose('fallen', 1.4, 'wall-press');
  assert.ok(getEffectState().jamProgress > 0.8, `expected wall-press explorer liquefied into strawberry jam, got ${getEffectState().jamProgress}`);
  assert.ok(segments.pelvisSeg.scale.y < 0.3, `expected wall-press pelvis flattened wafer-thin, got ${segments.pelvisSeg.scale.y}`);

  resetPose();
  const vortexDt = 1 / 60;
  for (let f = 0; f < Math.ceil(1.0 / vortexDt); f++) {
    setPose('impact', 0, 'shrapnel-vortex', vortexDt);
  }
  assert.ok(segments.pelvisSeg.position.y > 3.2, `expected shrapnel-vortex ragdoll spinning aloft mid-tornado, got ${segments.pelvisSeg.position.y}`);
  for (let f = 0; f < Math.ceil(2.0 / vortexDt); f++) {
    setPose('fallen', 0, 'shrapnel-vortex', vortexDt);
  }
  assert.ok(segments.pelvisSeg.position.y < 1.0, `expected shrapnel-vortex ragdoll dropped onto floor after tornado stops, got ${segments.pelvisSeg.position.y}`);

  resetPose();
  const floodDt = 1 / 60;
  for (let f = 0; f < Math.ceil(0.70 / floodDt); f++) {
    setPose('impact', 0, 'flood-chamber', floodDt);
  }
  assert.ok(segments.pelvisSeg.position.y > 4.0, `expected flood-chamber drowned ragdoll floating like a dead fish, got ${segments.pelvisSeg.position.y}`);
  for (let f = 0; f < Math.ceil((1.45 - 0.70) / floodDt); f++) {
    setPose('fallen', 0, 'flood-chamber', floodDt);
  }
  const midDrainY = segments.pelvisSeg.position.y;
  assert.ok(midDrainY > 1.2 && midDrainY < 6.8, `expected flood-chamber body drifting down mid-drain, got ${midDrainY}`);
  for (let f = 0; f < Math.ceil((2.60 - 1.45) / floodDt); f++) {
    setPose('fallen', 0, 'flood-chamber', floodDt);
  }
  assert.ok(segments.pelvisSeg.position.y < 1.0, `expected flood-chamber corpse left on floor after drain, got ${segments.pelvisSeg.position.y}`);

  resetPose();
  setPose('impact', 0.5, 'gamma-pulse');
  assert.equal(getEffectState().skeletonVisible, true, 'expected gamma-pulse flesh vaporized to glowing skeleton almost instantly');

  resetPose();
  setPose('impact', 1.8, 'ferrofluid-orb');
  assert.equal(getEffectState().severed, false, 'ferrofluid-orb should keep explorer pinned intact on spikes during impact');
  assert.ok(segments.pelvisSeg.position.y > 2.5, `expected pinned upright ferrofluid-orb pelvis height > 2.5 ft while bleeding, got ${segments.pelvisSeg.position.y}`);

  setPose('fallen', 2.4, 'ferrofluid-orb');
  assert.equal(getEffectState().severed, false, 'ferrofluid-orb spikes should keep explorer intact when dropped onto floor');
  assert.ok(segments.pelvisSeg.position.y < 0.9, `expected collapsed ferrofluid-orb pelvis height < 0.9 ft after retraction drop, got ${segments.pelvisSeg.position.y}`);

  resetPose();
  setPose('grapple', 1.5, 'pendulum-scythes');
  assert.equal(getEffectState().severed, false, 'pendulum grapple should keep explorer intact while standing');
  assert.ok(segments.pelvisSeg.position.y > 2.5, `expected standing grapple pelvis height > 2.5 ft, got ${segments.pelvisSeg.position.y}`);

  resetPose();
  setPose('impact', 2.0, 'pendulum-scythes');
  assert.equal(getEffectState().severed, false, 'pendulum explorer should stay whole while stretched horizontally');
  assert.ok(segments.pelvisSeg.position.y > 2.0 && segments.chestSeg.position.y > 2.0, 'pendulum explorer should be hoisted horizontal off floor');
  assert.ok(Math.abs(segments.chestSeg.position.y - segments.pelvisSeg.position.y) < 0.35, 'pendulum explorer should be level horizontally');
  for (const seg of Object.values(segments)) {
    assert.ok(Math.abs(seg.position.z) < 4.5, `suspended piece should stay clear of chamber walls, got z=${seg.position.z}`);
  }

  resetPose();
  setPose('fallen', 2.4, 'pendulum-scythes');
  assert.equal(getEffectState().severed, true, 'pendulum explorer should be bisected after impact');
  assert.ok(segments.chestSeg.position.distanceTo(segments.pelvisSeg.position) > 1.3, 'pendulum upper and lower halves should separate cleanly at waist');
  assert.ok(segments.headSeg.position.distanceTo(segments.chestSeg.position) < 1.25, 'pendulum upper half should remain intact');
  assert.ok(segments.leftThigh.position.distanceTo(segments.pelvisSeg.position) < 1.35, 'pendulum lower half should remain intact');
  for (const seg of Object.values(segments)) {
    assert.ok(seg.position.y >= 0.08 && seg.position.y < 1.2, `bisected half piece should rest on floor, got y=${seg.position.y}`);
    assert.ok(Math.abs(seg.position.z) < 4.5, `bisected piece should stay clear of chamber walls, got z=${seg.position.z}`);
  }

  resetPose();
  setPose('impact', 1.8, 'needle-loom');
  assert.equal(getEffectState().severed, false, 'needle-loom explorer should stay standing intact during 2s pause');
  assert.ok(segments.pelvisSeg.position.y > 2.5, `expected standing needle-loom pelvis height > 2.5 ft during pause, got ${segments.pelvisSeg.position.y}`);

  resetPose();
  setPose('fallen', 4.2, 'needle-loom');
  assert.equal(getEffectState().severed, true, 'needle-loom explorer should collapse into diced pieces after pause');
  assert.ok(segments.headSeg.position.distanceTo(segments.chestSeg.position) > 0.9, 'needle-loom headSeg should separate from chestSeg after collapse');
  for (const seg of Object.values(segments)) {
    assert.ok(seg.position.y >= 0.08 && seg.position.y < 1.2, `diced needle-loom piece should rest on floor, got y=${seg.position.y}`);
  }

  resetPose();
  setPose('fallen', 2.4, 'flamethrower');
  const fireState = getEffectState();
  assert.equal(fireState.fireVisible, true);
  assert.ok(fireState.burnProgress > 0.5, `expected burnProgress > 0.5, got ${fireState.burnProgress}`);
  setPose('fallen', 6.8, 'flamethrower');
  assert.equal(getEffectState().fireVisible, false, 'flamethrower open flames should burn out to leave a charred smoking corpse');

  resetPose();
  setPose('fallen', 2.4, 'acid-spray');
  const acidState = getEffectState();
  assert.equal(acidState.meltVisible, true);
  assert.equal(acidState.skeletonVisible, true, 'acid-spray should reveal skeleton as suit and flesh dissolve');
  assert.ok(acidState.meltProgress > 0.5, `expected meltProgress > 0.5, got ${acidState.meltProgress}`);
  assert.equal(segments.chestSeg.scale.y, 1, 'chestSeg should keep full scale so the revealed skeleton holds ragdoll proportions');
  const fleshHidden = segments.chestSeg.children.filter(c => c.isMesh).every(m => !m.visible);
  assert.equal(fleshHidden, true, 'suit and flesh meshes on chestSeg should dissolve away at 2.4s');

  resetPose();
  setPose('impact', 0.75, 'gravity-well');
  assert.ok(segments.pelvisSeg.position.y > 10.0, `expected gravity-well ceiling slam y > 10.0 ft at 0.75s, got ${segments.pelvisSeg.position.y}`);
  setPose('fallen', 2.4, 'gravity-well');
  assert.ok(segments.pelvisSeg.position.y < 0.9, `expected gravity-well drop to floor y < 0.9 ft at 2.4s, got ${segments.pelvisSeg.position.y}`);

  resetPose();
  setPose('grapple', 2.5, 'chain-hooks');
  assert.ok(segments.pelvisSeg.position.y > 2.5, `expected standing chain-hooks grapple pelvis height > 2.5 ft, got ${segments.pelvisSeg.position.y}`);
  assert.equal(getEffectState().severed, false, 'chain-hooks grapple should keep explorer intact while hooks embed');

  resetPose();
  setPose('grapple', 2.0, 'shrapnel-vortex');
  assert.ok(segments.pelvisSeg.position.y > 2.5, `expected standing vortex grapple pelvis height > 2.5 ft, got ${segments.pelvisSeg.position.y}`);
  assert.equal(getEffectState().severed, false, 'vortex grapple should keep explorer intact before fling');

  resetPose();
  setPose('impact', 0.6, 'chain-hooks');
  assert.ok(segments.pelvisSeg.position.y > 2.5, `expected body fixed upright on floor while chains land, got y=${segments.pelvisSeg.position.y}`);
  assert.equal(getEffectState().severed, false, 'body should stay intact until all chains land');

  resetPose();
  setPose('impact', 0.6, 'tesla-arc');
  assert.ok(getEffectState().shockIntensity > 0.3, `expected tesla-arc shockIntensity > 0.3 at 0.6s, got ${getEffectState().shockIntensity}`);

  resetPose();
  setPose('fallen', 2.4, 'induction-furnace');
  const kilnBody = getEffectState();
  assert.equal(kilnBody.fireVisible, false);
  assert.ok(kilnBody.burnProgress > 0.5, `expected induction-furnace char burnProgress > 0.5, got ${kilnBody.burnProgress}`);

  resetPose();
  setPose('fallen', 2.4, 'gamma-pulse');
  const gammaBody = getEffectState();
  assert.equal(gammaBody.fireVisible, false);
  assert.ok(gammaBody.burnProgress > 0.5, `expected gamma-pulse blistered burnProgress > 0.5, got ${gammaBody.burnProgress}`);

  resetPose();
  assert.equal(getEffectState().shockIntensity, 0);
  assert.equal(segments.chestSeg.scale.y, 1);
  assert.equal(getEffectState().severed, false);
  assert.equal(getEffectState().fireVisible, false);
  assert.equal(getEffectState().meltVisible, false);
});

test('createTrapRig progresses across telegraph, impact, and aftermath without DOM in Node', () => {
  const rig = createTrapRig(T);
  assert.ok(rig.spikeCount >= 120, `expected dense omni-directional spikes, got ${rig.spikeCount}`);
  assert.ok(rig.ferroSpikeCount >= 60, `expected dense radial ferrofluid spikes, got ${rig.ferroSpikeCount}`);
  assert.ok(rig.napalmGlobCount >= 40, `expected clinging napalm splatter globs, got ${rig.napalmGlobCount}`);
  assert.ok(rig.napalmSprayCount >= 200, `expected sticky napalm gel spray clumps, got ${rig.napalmSprayCount}`);
  assert.ok(rig.acidFluidSlugCount >= 300, `expected ballistic acid fluid stream slugs, got ${rig.acidFluidSlugCount}`);
  assert.equal(rig.pendulumRopeCount, 4, 'expected 4 limb-binding pendulum ropes');
  assert.ok(rig.vortexShardCount >= 120, `expected dense vortex glass shards, got ${rig.vortexShardCount}`);
  assert.ok(rig.loomWireCount >= 16, `expected dense needle-loom wires, got ${rig.loomWireCount}`);
  assert.ok(rig.kilnCoilCount >= 12, `expected wall induction coils, got ${rig.kilnCoilCount}`);
  assert.ok(rig.mawPlateCount >= 8, `expected iris floor diaphragm plates, got ${rig.mawPlateCount}`);
  assert.equal(rig.abyssBoltCount, 4);
  assert.equal(rig.turretPodCount, 2);

  for (const trapType of TRAP_TYPES) {
    rig.setType(trapType);
    rig.update(500); // dormant pre-trigger update
    if (trapType === 'ferrofluid-orb') {
      assert.equal(rig.isFerroVisible(), false, 'ferrofluid orb should remain hidden until triggered');
    } else if (trapType === 'flamethrower') {
      assert.equal(rig.isFlameVisible(), false, 'flamethrower nozzles should remain hidden until triggered');
    } else if (trapType === 'acid-spray') {
      assert.equal(rig.isAcidVisible(), false, 'acid nozzles should remain hidden until triggered');
    } else if (trapType === 'spike-array') {
      assert.equal(rig.isSpikeVisible(), false, 'spike array ports should remain hidden until triggered');
    } else if (trapType === 'laser-grid') {
      assert.equal(rig.isLaserVisible(), false, 'laser grid should remain hidden until triggered');
    } else if (trapType === 'cryo-vent') {
      assert.equal(rig.isCryoVisible(), false, 'cryo vents should remain hidden until triggered');
    } else if (trapType === 'gravity-well') {
      assert.equal(rig.isGravVisible(), false, 'gravity rings should remain hidden until triggered');
    } else if (trapType === 'tesla-arc') {
      assert.equal(rig.isTeslaVisible(), false, 'tesla electrodes should remain hidden until triggered');
    } else if (trapType === 'sonic-shatter') {
      assert.equal(rig.isSonicVisible(), false, 'acoustic resonance chamber should remain hidden until triggered');
    } else if (trapType === 'wall-press') {
      assert.equal(rig.isPressVisible(), false, 'hydraulic wall press should remain hidden until triggered');
    } else if (trapType === 'chain-hooks') {
      assert.equal(rig.isHooksVisible(), false, 'barbed chain hooks should remain hidden until triggered');
    } else if (trapType === 'pendulum-scythes') {
      assert.equal(rig.isPendulumVisible(), false, 'pendulum scythes should remain hidden until triggered');
    } else if (trapType === 'shrapnel-vortex') {
      assert.equal(rig.isVortexVisible(), false, 'shrapnel vortex should remain hidden until triggered');
    } else if (trapType === 'needle-loom') {
      assert.equal(rig.isLoomVisible(), false, 'needle loom should remain hidden until triggered');
    } else if (trapType === 'steam-autoclave') {
      assert.equal(rig.isSteamVisible(), false, 'steam autoclave should remain hidden until triggered');
    } else if (trapType === 'induction-furnace') {
      assert.equal(rig.isKilnVisible(), false, 'induction kiln should remain hidden until triggered');
    } else if (trapType === 'floor-maw') {
      assert.equal(rig.isMawVisible(), false, 'floor maw should remain hidden until triggered');
    } else if (trapType === 'flood-chamber') {
      assert.equal(rig.isFloodVisible(), false, 'flood chamber should remain hidden until triggered');
    } else if (trapType === 'sentinel-sphere') {
      assert.equal(rig.isSphereVisible(), false, 'sentinel sphere should remain hidden until triggered');
    } else if (trapType === 'gamma-pulse') {
      assert.equal(rig.isGammaVisible(), false, 'gamma pulse core should remain hidden until triggered');
    } else if (trapType === 'abyss-drop') {
      assert.equal(rig.isAbyssVisible(), false, 'abyss shaft should remain hidden until triggered');
    } else if (trapType === 'sentry-turrets') {
      assert.equal(rig.isTurretVisible(), false, 'sentry turrets should remain hidden until triggered');
    } else if (trapType === 'hemorrhage-dart') {
      assert.equal(rig.isDartVisible(), false, 'hemorrhage dart should remain hidden until triggered');
    } else if (trapType === 'vacuum-breach') {
      assert.equal(rig.isVacVisible(), false, 'vacuum breach should remain hidden until triggered');
    } else if (trapType === 'iron-maiden') {
      assert.equal(rig.isMaidenVisible(), false, 'iron maiden should remain hidden until triggered');
    } else if (trapType === 'locust-swarm') {
      assert.equal(rig.isSwarmVisible(), false, 'locust swarm should remain hidden until triggered');
    } else if (trapType === 'mangle-rollers') {
      assert.equal(rig.isMangleVisible(), false, 'mangle rollers should remain hidden until triggered');
    } else if (trapType === 'kinetic-railgun') {
      assert.equal(rig.isRailVisible(), false, 'kinetic railgun should remain hidden until triggered');
    } else if (trapType === 'centrifuge-room') {
      assert.equal(rig.isCentVisible(), false, 'centrifuge room should remain hidden until triggered');
    }
    rig.trigger(1000);
    if (['flamethrower', 'acid-spray', 'tesla-arc', 'ferrofluid-orb', 'chain-hooks', 'pendulum-scythes', 'shrapnel-vortex', 'needle-loom', 'floor-maw', 'sentinel-sphere', 'sentry-turrets', 'hemorrhage-dart', 'iron-maiden', 'locust-swarm'].includes(trapType)) {
      rig.setTargetPose(2.4, -1.9, 0.5);
    }
    rig.update(1000 + TRAP_CUTSCENE_TIMING.TELEGRAPH_END * 500);
    if (trapType === 'ferrofluid-orb') {
      assert.equal(rig.isFerroVisible(), true, 'ferrofluid orb should appear once triggered');
      const orbScale = rig.getFerroOrbScale();
      assert.ok(orbScale > 0.15 && orbScale < 0.98, `expected forming orb scale during telegraph, got ${orbScale}`);
    } else if (trapType === 'flamethrower') {
      assert.equal(rig.isFlameVisible(), true, 'flamethrower nozzles should appear once triggered');
    } else if (trapType === 'acid-spray') {
      assert.equal(rig.isAcidVisible(), true, 'acid nozzles should appear once triggered');
    } else if (trapType === 'spike-array') {
      assert.equal(rig.isSpikeVisible(), true, 'spike array ports should appear once triggered');
    } else if (trapType === 'laser-grid') {
      assert.equal(rig.isLaserVisible(), true, 'laser grid should appear once triggered');
    } else if (trapType === 'cryo-vent') {
      assert.equal(rig.isCryoVisible(), true, 'cryo vents should appear once triggered');
    } else if (trapType === 'gravity-well') {
      assert.equal(rig.isGravVisible(), true, 'gravity rings should appear once triggered');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + 0.5) * 1000);
      assert.equal(rig.getGravDirection(), 1, 'gravity should invert upward during crush window');
    } else if (trapType === 'tesla-arc') {
      assert.equal(rig.isTeslaVisible(), true, 'tesla electrodes should extend once triggered');
    } else if (trapType === 'sonic-shatter') {
      assert.equal(rig.isSonicVisible(), true, 'acoustic resonance chamber should appear once triggered');
      assert.equal(rig.isSonicShattered(), false, 'panels should not shatter before harmonic peak');
    } else if (trapType === 'wall-press') {
      assert.equal(rig.isPressVisible(), true, 'hydraulic wall press should appear once triggered');
    } else if (trapType === 'chain-hooks') {
      assert.equal(rig.isHooksVisible(), true, 'barbed chain hooks should appear once triggered');
    } else if (trapType === 'pendulum-scythes') {
      assert.equal(rig.isPendulumVisible(), true, 'pendulum scythes should appear once triggered');
      assert.ok(Math.abs(rig.getPendulumSwingAngle()) > 0.1, 'expected pendulum arm swinging overhead during telegraph');
      assert.ok(rig.getPendulumRopeExtension() > 0.25, 'expected limb ropes shooting out during telegraph');
    } else if (trapType === 'shrapnel-vortex') {
      assert.equal(rig.isVortexVisible(), true, 'shrapnel vortex should appear once triggered');
    } else if (trapType === 'needle-loom') {
      assert.equal(rig.isLoomVisible(), true, 'needle loom should appear once triggered');
      rig.update(1000 + 500);
      assert.ok(rig.getLoomSwingAngle() < -1.4, `expected wire grid flush with ceiling at start, got angle=${rig.getLoomSwingAngle()}`);
      assert.ok(rig.getLoomFoldProgress() < 0.05, `expected wire grid unfolded while flush on ceiling, got fold=${rig.getLoomFoldProgress()}`);
    } else if (trapType === 'steam-autoclave') {
      assert.equal(rig.isSteamVisible(), true, 'steam autoclave should appear once triggered');
    } else if (trapType === 'induction-furnace') {
      assert.equal(rig.isKilnVisible(), true, 'induction kiln should appear once triggered');
    } else if (trapType === 'floor-maw') {
      assert.equal(rig.isMawVisible(), true, 'floor maw should appear once triggered');
    } else if (trapType === 'flood-chamber') {
      assert.equal(rig.isFloodVisible(), true, 'flood chamber should appear once triggered');
    } else if (trapType === 'sentinel-sphere') {
      assert.equal(rig.isSphereVisible(), true, 'sentinel sphere should appear once triggered');
    } else if (trapType === 'gamma-pulse') {
      assert.equal(rig.isGammaVisible(), true, 'gamma pulse core should appear once triggered');
    } else if (trapType === 'abyss-drop') {
      assert.equal(rig.isAbyssVisible(), true, 'abyss shaft should appear once triggered');
    } else if (trapType === 'sentry-turrets') {
      assert.equal(rig.isTurretVisible(), true, 'sentry turrets should appear once triggered');
    } else if (trapType === 'hemorrhage-dart') {
      assert.equal(rig.isDartVisible(), true, 'hemorrhage dart should appear once triggered');
    }
    rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + 0.9) * 1000);
    if (trapType === 'ferrofluid-orb') {
      assert.ok(rig.getFerroOrbScale() > 0.7, `expected coalesced orb during extended buildup, got ${rig.getFerroOrbScale()}`);
      assert.ok(rig.getFerroMeanExtension() < 0.25, `expected ferrofluid spikes restrained before bloom, got ${rig.getFerroMeanExtension()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.FERRO_BLOOM_AT + 0.9) * 1000);
      assert.ok(rig.getFerroMeanExtension() > 0.8, `expected radial ferrofluid spikes extended, got ${rig.getFerroMeanExtension()}`);
      rig.root.traverse(obj => {
        if (!obj.isInstancedMesh) return;
        let vis = true;
        for (let cur = obj; cur; cur = cur.parent) {
          if (!cur.visible) {
            vis = false;
            break;
          }
        }
        if (vis) {
          assert.equal(obj.frustumCulled, false, 'dynamic ferrofluid instanced meshes should disable frustum culling');
        }
      });
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START - 0.15) * 1000);
      assert.ok(rig.getFerroMeanExtension() > 0.85, `expected ferrofluid spikes to stay extended until retraction start, got ${rig.getFerroMeanExtension()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START + TRAP_CUTSCENE_TIMING.FERRO_RETRACT_DURATION * 0.45) * 1000);
      const midRetractExt = rig.getFerroMeanExtension();
      assert.ok(midRetractExt > 0.20 && midRetractExt < 0.85, `expected brisk mid-retract spike pull, got ${midRetractExt}`);
      assert.ok(rig.getFerroBloodOpacity() > 0.4, `expected spreading ferrofluid blood pool in aftermath, got ${rig.getFerroBloodOpacity()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START + TRAP_CUTSCENE_TIMING.FERRO_RETRACT_DURATION + 0.35) * 1000);
      assert.ok(rig.getFerroMeanExtension() < 0.1, `expected ferrofluid spikes retracted, got ${rig.getFerroMeanExtension()}`);
    } else if (trapType === 'flamethrower') {
      assert.ok(rig.getFlameBarrelExtension() > 0.5, `expected corner flamethrower barrel extended, got ${rig.getFlameBarrelExtension()}`);
      assert.equal(rig.isFlameSpraying(), true, 'sticky napalm gel should be spraying during impact');
      rig.root.traverse(obj => {
        if (!obj.isInstancedMesh) return;
        let vis = true;
        for (let cur = obj; cur; cur = cur.parent) {
          if (!cur.visible) {
            vis = false;
            break;
          }
        }
        if (vis) {
          assert.equal(obj.frustumCulled, false, 'dynamic flamethrower napalm instanced meshes should disable frustum culling');
        }
      });
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.IMPACT_END + 2.4) * 1000);
      assert.equal(rig.isFlameSpraying(), false, 'flamethrower napalm jets should sputter off in aftermath');
    } else if (trapType === 'acid-spray') {
      assert.ok(rig.getAcidBarrelExtension() > 0.5, `expected corner acid injector barrel extended, got ${rig.getAcidBarrelExtension()}`);
      assert.equal(rig.isAcidSpraying(), true, 'acid liquid slugs should be spraying during impact');
      rig.root.traverse(obj => {
        if (!obj.isInstancedMesh) return;
        let vis = true;
        for (let cur = obj; cur; cur = cur.parent) {
          if (!cur.visible) {
            vis = false;
            break;
          }
        }
        if (vis) {
          assert.equal(obj.frustumCulled, false, 'dynamic acid fluid instanced meshes should disable frustum culling');
        }
      });
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.IMPACT_END + 2.6) * 1000);
      assert.equal(rig.isAcidSpraying(), false, 'acid liquid jets should dribble off and stop in late aftermath');
    } else if (trapType === 'laser-grid') {
      assert.equal(rig.isLaserSheetActive(), true, 'laser-grid Pass 1 sheet should be active at +0.9s');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + TRAP_CUTSCENE_TIMING.LASER_PASS2_START + 0.4) * 1000);
      assert.equal(rig.isLaserSheetActive(), true, 'laser-grid Pass 2 sheet should be active');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + TRAP_CUTSCENE_TIMING.LASER_PASS2_END + 0.15) * 1000);
      assert.equal(rig.isLaserSheetActive(), false, 'laser-grid sheets should both be off before collapse');
      assert.ok(rig.getLaserScarHeat() > 0.6, `expected glowing laser heat scars during impact, got ${rig.getLaserScarHeat()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + TRAP_CUTSCENE_TIMING.LASER_COLLAPSE_AT + 0.8) * 1000);
      assert.ok(rig.getLaserBloodOpacity() > 0.4, `expected hatch gore pool after laser collapse, got ${rig.getLaserBloodOpacity()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + 6.5) * 1000);
      assert.ok(rig.getLaserScarHeat() < 0.25, `expected laser heat scars cooled in aftermath, got ${rig.getLaserScarHeat()}`);
    } else if (trapType === 'cryo-vent') {
      assert.ok(rig.getCryoFrostLevel() > 0.5, `expected cryo frost growing during impact, got ${rig.getCryoFrostLevel()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.IMPACT_END + 1.0) * 1000);
      assert.ok(rig.getCryoFrostLevel() >= 0.95, `expected full frost saturation in aftermath, got ${rig.getCryoFrostLevel()}`);
    } else if (trapType === 'gravity-well') {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + 1.6) * 1000);
      assert.equal(rig.getGravDirection(), -1, 'gravity should snap downward after ceiling hold');
    } else if (trapType === 'tesla-arc') {
      assert.equal(rig.isTeslaArcActive(), true, 'tesla lightning arcs should be active during impact');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.IMPACT_END + 1.0) * 1000);
      assert.equal(rig.isTeslaArcActive(), false, 'tesla lightning arcs should cease in aftermath');
    } else if (trapType === 'sonic-shatter') {
      assert.equal(rig.isSonicShattered(), false, 'panels should not shatter before SONIC_EXPLODE_AT');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + 1.25) * 1000);
      assert.equal(rig.isSonicShattered(), true, 'panels should shatter after SONIC_EXPLODE_AT');
      assert.ok(rig.sonicGibletCount >= 40, `expected tumbling sonic head-explosion giblets, got ${rig.sonicGibletCount}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + 2.3) * 1000);
      assert.ok(rig.getSonicBloodOpacity() > 0.4, `expected sonic head-explosion hatch blood pool, got ${rig.getSonicBloodOpacity()}`);
      rig.root.traverse(obj => {
        if (!obj.isInstancedMesh) return;
        let vis = true;
        for (let cur = obj; cur; cur = cur.parent) {
          if (!cur.visible) {
            vis = false;
            break;
          }
        }
        if (vis) {
          assert.equal(obj.frustumCulled, false, 'dynamic sonic gore instanced meshes should disable frustum culling');
        }
      });
    } else if (trapType === 'wall-press') {
      assert.ok(rig.pressPulpCount >= 50, `expected chunky wall-press jam pulp blobs, got ${rig.pressPulpCount}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + 1.8) * 1000);
      assert.ok(rig.getPressClosure() > 0.95, `expected wall press closed during impact, got ${rig.getPressClosure()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + 2.4) * 1000);
      assert.ok(rig.getPressJamOpacity() > 0.4, `expected wall-press strawberry jam pool after crush, got ${rig.getPressJamOpacity()}`);
      rig.root.traverse(obj => {
        if (!obj.isInstancedMesh) return;
        let vis = true;
        for (let cur = obj; cur; cur = cur.parent) {
          if (!cur.visible) {
            vis = false;
            break;
          }
        }
        if (vis) {
          assert.equal(obj.frustumCulled, false, 'dynamic wall-press jam instanced meshes should disable frustum culling');
        }
      });
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.PRESS_RETRACT_START + 4.0) * 1000);
      assert.ok(rig.getPressClosure() < 0.1, `expected wall press retracted after death, got ${rig.getPressClosure()}`);
    } else if (trapType === 'chain-hooks') {
      assert.ok(rig.hookCount >= 8 && rig.hookCount <= 12, `expected 8-12 barbed chains, got ${rig.hookCount}`);
      rig.setTargetPose(2.5, -1.8, 0.7);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.HOOK_VOLLEY_START + 1.2) * 1000);
      const midExt = rig.getHookExtension();
      assert.ok(midExt > 0.2 && midExt < 0.75, `expected sequential partial extension mid-volley, got ${midExt}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.HOOK_CUT_AT + 0.6) * 1000);
      assert.ok(rig.getHookExtension() > 0.9, `expected all chains latched inward in third-person ratchet, got ${rig.getHookExtension()}`);
      assert.ok(rig.getHookTension() > 0.7, `expected taut chain tension when all hooks landed, got ${rig.getHookTension()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.HOOK_TEAR_AT + 0.4) * 1000);
      assert.ok(rig.getHookExtension() < 0.6, `expected chains yanked outward on tear, got ${rig.getHookExtension()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.HOOK_TEAR_AT + 1.2) * 1000);
      assert.ok(rig.getHookBloodOpacity() > 0.4, `expected spreading hook blood pool after tear, got ${rig.getHookBloodOpacity()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.HOOK_RETRACT_START + TRAP_CUTSCENE_TIMING.HOOK_RETRACT_DURATION + 0.4) * 1000);
      assert.ok(rig.getHookExtension() < 0.1, `expected chains retracted after death, got ${rig.getHookExtension()}`);
    } else if (trapType === 'pendulum-scythes') {
      assert.ok(rig.getPendulumRopeExtension() > 0.95, 'expected all 4 ropes stretched taut during horizontal hoist');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.PENDULUM_SUSPEND_END + 1.5) * 1000);
      assert.ok(rig.getPendulumDrop() > 1.5, `expected pendulum descending while swinging, got drop=${rig.getPendulumDrop()}`);
      assert.ok(Math.abs(rig.getPendulumSwingAngle()) > 0.05, 'expected active pendulum sweep during descent');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.PENDULUM_BISECT_AT - 0.05) * 1000);
      assert.ok(rig.getPendulumDrop() > 4.8, `expected pendulum descended to waist height at bisection, got drop=${rig.getPendulumDrop()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.PENDULUM_BISECT_AT + 2.5) * 1000);
      assert.ok(rig.getPendulumRopeExtension() < 0.25, 'expected winch ropes released and retracted after bisection');
      assert.ok(rig.getPendulumBloodOpacity() > 0.4, `expected expanding pendulum blood pool after bisection, got ${rig.getPendulumBloodOpacity()}`);
      assert.ok(Math.abs(rig.getPendulumSwingAngle()) < 0.5, 'expected damped residual sway in aftermath');
    } else if (trapType === 'shrapnel-vortex') {
      assert.ok(rig.getVortexIntensity() > 0.6, `expected active glass tornado intensity during impact, got ${rig.getVortexIntensity()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.VORTEX_IMPACT_END + 1.8) * 1000);
      assert.ok(rig.getVortexBloodOpacity() > 0.4, `expected spreading vortex blood pool in aftermath, got ${rig.getVortexBloodOpacity()}`);
      assert.ok(rig.getVortexIntensity() < 0.2, `expected settled glass scatter in aftermath, got ${rig.getVortexIntensity()}`);
    } else if (trapType === 'needle-loom') {
      assert.ok(rig.getLoomTension() > 0.8, `expected peak needle-loom tension during impact, got ${rig.getLoomTension()}`);
      assert.ok(Math.abs(rig.getLoomSwingAngle()) < 0.15, `expected needle-loom stopped vertical, got angle=${rig.getLoomSwingAngle()}`);
      assert.ok(rig.getLoomFoldProgress() > 0.8, `expected accordion folded up while hanging vertical, got fold=${rig.getLoomFoldProgress()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.LOOM_IMPACT_END + 1.5) * 1000);
      assert.ok(rig.getLoomTension() < 0.5, `expected relaxed needle-loom tension in aftermath, got ${rig.getLoomTension()}`);
      assert.ok(rig.getLoomFoldProgress() > 0.95, `expected accordion fully folded in aftermath, got fold=${rig.getLoomFoldProgress()}`);
      assert.ok(rig.getLoomBloodOpacity() > 0.4, `expected spreading needle-loom blood pool in aftermath, got ${rig.getLoomBloodOpacity()}`);
    } else if (trapType === 'steam-autoclave') {
      assert.ok(rig.getSteamPressure() > 0.7, `expected pressurized steam fill during impact, got ${rig.getSteamPressure()}`);
      assert.ok(rig.getSteamBellDrop() > 0.8, `expected glass autoclave bell clamped onto floor hatch during impact, got ${rig.getSteamBellDrop()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.IMPACT_END + 2.2) * 1000);
      assert.ok(rig.getSteamPressure() < 0.3, `expected vented relief wisps in aftermath, got ${rig.getSteamPressure()}`);
      assert.ok(rig.getSteamBellDrop() < 0.2, `expected glass autoclave bell lifted to ceiling in aftermath, got ${rig.getSteamBellDrop()}`);
    } else if (trapType === 'induction-furnace') {
      assert.ok(rig.getKilnHeat() > 0.75, `expected glowing kiln heat during impact, got ${rig.getKilnHeat()}`);
      assert.ok(rig.getKilnCoilDrop() > 0.8, `expected helical foundry coil lowered around explorer during impact, got ${rig.getKilnCoilDrop()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.IMPACT_END + 2.4) * 1000);
      assert.ok(rig.getKilnHeat() < 0.4, `expected cooling kiln ember aftermath, got ${rig.getKilnHeat()}`);
      assert.ok(rig.getKilnCoilDrop() < 0.2, `expected helical foundry coil retracted to ceiling in aftermath, got ${rig.getKilnCoilDrop()}`);
    } else if (trapType === 'floor-maw') {
      assert.ok(rig.getMawAperture() > 0.8, `expected open ceiling maw aperture during impact, got ${rig.getMawAperture()}`);
      assert.ok(rig.getMawDropDepth() > 0.7, `expected ceiling counter-auger dropped onto explorer during impact, got ${rig.getMawDropDepth()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.IMPACT_END + 2.2) * 1000);
      assert.ok(rig.getMawAperture() < 0.25, `expected resealing ceiling iris in aftermath, got ${rig.getMawAperture()}`);
      assert.ok(rig.getMawDropDepth() < 0.2, `expected counter-auger retracted back to ceiling, got ${rig.getMawDropDepth()}`);
      assert.ok(rig.getMawBloodOpacity() > 0.4, `expected spreading maw blood pool in aftermath, got ${rig.getMawBloodOpacity()}`);
    } else if (trapType === 'flood-chamber') {
      rig.update(1000 + 0.40 * 1000);
      assert.equal(rig.getFloodLevel(), 0, 'floor should stay dry before corner waterfalls hit the ground');
      rig.update(1000 + 2.0 * 1000);
      assert.ok(rig.getFloodLevel() > 0 && rig.getFloodLevel() < 0.20, `expected shallow pooling while watching waterfalls pour, got ${rig.getFloodLevel()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.FLOOD_CUT_AT - 0.5) * 1000);
      assert.ok(rig.getFloodLevel() > 0.85, `expected full flood chamber before cut, got ${rig.getFloodLevel()}`);
      rig.root.traverse(obj => {
        if (!obj.isInstancedMesh) return;
        let vis = true;
        for (let cur = obj; cur; cur = cur.parent) {
          if (!cur.visible) {
            vis = false;
            break;
          }
        }
        if (vis) {
          assert.equal(obj.frustumCulled, false, 'dynamic flood instanced meshes should disable frustum culling');
        }
      });
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.FLOOD_DRAIN_END + 0.25) * 1000);
      assert.ok(rig.getFloodLevel() < 0.2, `expected drained flood chamber in aftermath, got ${rig.getFloodLevel()}`);
    } else if (trapType === 'sentinel-sphere') {
      rig.update(1000 + 2.0 * 1000);
      assert.equal(rig.isSphereLatched(), false, 'expected sentinel sphere still swooping before SPHERE_LATCH_AT');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.SPHERE_LATCH_AT + 0.8) * 1000);
      assert.equal(rig.isSphereLatched(), true, 'expected sentinel sphere latched during drilling');
      assert.ok(rig.getSphereSprayIntensity() > 0.5, `expected arterial exhaust jet during drilling, got ${rig.getSphereSprayIntensity()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.SPHERE_DETACH_AT + 1.5) * 1000);
      assert.equal(rig.isSphereLatched(), false, 'expected sentinel sphere detached in aftermath');
      assert.ok(rig.getSphereSprayIntensity() < 0.2, `expected exhaust spray faded in aftermath, got ${rig.getSphereSprayIntensity()}`);
    } else if (trapType === 'gamma-pulse') {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.GAMMA_FLASH_AT + 0.5) * 1000);
      assert.ok(rig.getGammaDose() > 0.75, `expected high Cherenkov radiation dose during flash, got ${rig.getGammaDose()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.GAMMA_COOL_START + 2.2) * 1000);
      assert.ok(rig.getGammaDose() < 0.35, `expected decaying radiation afterglow in aftermath, got ${rig.getGammaDose()}`);
    } else if (trapType === 'abyss-drop') {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.ABYSS_PLUMMET_AT + 0.5) * 1000);
      assert.ok(rig.getAbyssDropDepth() > 0.7, `expected deep floor opening during plummet, got ${rig.getAbyssDropDepth()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.ABYSS_RESEAL_START + 2.4) * 1000);
      assert.ok(rig.getAbyssDropDepth() < 0.2, `expected floor resealed in aftermath, got ${rig.getAbyssDropDepth()}`);
    } else if (trapType === 'sentry-turrets') {
      assert.equal(rig.isTurretFiring(), true, 'expected sentry turrets firing during impact');
      assert.ok(rig.getTurretRoundsFired() > 0, `expected rounds fired > 0, got ${rig.getTurretRoundsFired()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.IMPACT_END + 1.5) * 1000);
      assert.equal(rig.isTurretFiring(), false, 'expected sentry turrets to stop firing in aftermath');
    } else if (trapType === 'hemorrhage-dart') {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.DART_CUT_AT + 0.85) * 1000);
      assert.ok(rig.getDartBloat() > 0.5, `expected progressive hyperbaric bloat before burst, got ${rig.getDartBloat()}`);
      assert.equal(rig.isDartBurst(), false, 'expected body not burst before DART_BURST_AT');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.DART_BURST_AT + 0.35) * 1000);
      assert.equal(rig.isDartBurst(), true, 'expected hyperbaric burst after DART_BURST_AT');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.DART_BURST_AT + 2.5) * 1000);
      assert.equal(rig.isDartBurst(), true, 'expected burst aftermath puddle to remain');
    } else if (trapType === 'vacuum-breach') {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.VAC_EXTRUDE_AT + 0.4) * 1000);
      assert.equal(rig.isVacExtruding(), true, 'expected vacuum grate extruding during impact');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.VAC_SEAL_AT + 1.0) * 1000);
      assert.equal(rig.getVacAperture(), 0, 'expected vacuum iris sealed shut in aftermath');
    } else if (trapType === 'iron-maiden') {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.MAIDEN_SLAM_AT + 0.5) * 1000);
      assert.equal(rig.getMaidenClosure(), 1, 'expected iron maiden sealed during shudder');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.MAIDEN_OPEN_AT + 1.5) * 1000);
      assert.equal(rig.getMaidenClosure(), 0, 'expected iron maiden swung open in aftermath');
    } else if (trapType === 'locust-swarm') {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.SWARM_CUT_AT + 0.5) * 1000);
      assert.ok(rig.getSwarmDensity() > 0.8, `expected active swarm density, got ${rig.getSwarmDensity()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.SWARM_RETREAT_END + 0.5) * 1000);
      assert.equal(rig.getSwarmDensity(), 0, 'expected swarm retreated into vents in aftermath');
    } else if (trapType === 'mangle-rollers') {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.MANGLE_GRIND_START + 0.5) * 1000);
      assert.ok(rig.getMangleSpeed() > 0.9, `expected rollers near full grinding speed, got ${rig.getMangleSpeed()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.MANGLE_GRIND_END + 2.0) * 1000);
      assert.equal(rig.getMangleSpeed(), 0, 'expected rollers stopped in aftermath');
    } else if (trapType === 'kinetic-railgun') {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.RAIL_FIRE_AT - 0.2) * 1000);
      assert.equal(rig.isRailFired(), false, 'expected railgun charging before RAIL_FIRE_AT');
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.RAIL_FIRE_AT + 0.3) * 1000);
      assert.equal(rig.isRailFired(), true, 'expected railgun fired after RAIL_FIRE_AT');
    } else if (trapType === 'centrifuge-room') {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.CENT_CUT_AT + 0.5) * 1000);
      assert.ok(rig.getCentSpinRate() > 0.8, `expected high spin rate, got ${rig.getCentSpinRate()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.CENT_BRAKE_END + 0.5) * 1000);
      assert.equal(rig.getCentSpinRate(), 0, 'expected centrifuge stopped in aftermath');
    } else if (trapType === 'spike-array') {
      assert.ok(rig.getSpikeMeanExtension() > 0.8, `expected extended spikes during impact, got ${rig.getSpikeMeanExtension()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.SPIKE_RETRACT_START + TRAP_CUTSCENE_TIMING.SPIKE_RETRACT_DURATION + 0.8) * 1000);
      assert.ok(rig.getSpikeMeanExtension() < 0.1, `expected spikes retracted after death, got ${rig.getSpikeMeanExtension()}`);
    } else {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.IMPACT_END + 1.0) * 1000);
    }

    rig.setType(trapType);
    rig.setTargetPose(1.1, -0.9, 0.4);
    rig.showAftermath(25000);
  }
});
