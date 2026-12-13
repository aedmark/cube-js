import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../vendor/three.module.min.js';
import { TRAP_TYPES } from '../src/lattice.mjs';
import { TRAP_CUTSCENE_TIMING, createFallenFigure, createTrapRig } from '../src/traps.mjs';

test('TRAP_CUTSCENE_TIMING defines monotonically ordered cutscene beats', () => {
  assert.ok(TRAP_CUTSCENE_TIMING.TELEGRAPH_END > 0.5);
  assert.ok(TRAP_CUTSCENE_TIMING.IMPACT_END > TRAP_CUTSCENE_TIMING.TELEGRAPH_END);
  assert.ok(TRAP_CUTSCENE_TIMING.OVERLAY_AT > TRAP_CUTSCENE_TIMING.IMPACT_END);
  assert.ok(TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START >= TRAP_CUTSCENE_TIMING.SPIKE_RETRACT_START);
  assert.ok(TRAP_CUTSCENE_TIMING.FERRO_RETRACT_DURATION > TRAP_CUTSCENE_TIMING.SPIKE_RETRACT_DURATION);
  assert.ok(TRAP_CUTSCENE_TIMING.HOOK_VOLLEY_START < TRAP_CUTSCENE_TIMING.HOOK_CUT_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.HOOK_CUT_AT < TRAP_CUTSCENE_TIMING.HOOK_TEAR_AT);
  assert.ok(TRAP_CUTSCENE_TIMING.HOOK_TEAR_AT < TRAP_CUTSCENE_TIMING.HOOK_RETRACT_START);
  assert.ok(TRAP_CUTSCENE_TIMING.HOOK_RETRACT_START >= TRAP_CUTSCENE_TIMING.SPIKE_RETRACT_START);
  assert.ok(TRAP_CUTSCENE_TIMING.HOOK_RETRACT_DURATION > 0);
});

test('createFallenFigure exposes ragdoll-driven articulated segments and burns or melts on trap type', () => {
  const figure = createFallenFigure(T);
  const { ragdoll, segments, setPose, resetPose, getFocusLocal, getEffectState } = figure.userData;
  assert.ok(ragdoll && segments.pelvisSeg && segments.chestSeg && segments.headSeg);
  assert.ok(segments.leftUpperArm && segments.leftForearm && segments.rightUpperArm && segments.rightForearm);
  assert.ok(segments.leftThigh && segments.leftShin && segments.leftBoot && segments.rightThigh && segments.rightShin && segments.rightBoot);

  resetPose();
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

  for (const sliceTrap of ['razor-wire', 'laser-grid', 'cryo-vent', 'chain-hooks']) {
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
  setPose('fallen', 2.4, 'flamethrower');
  const fireState = getEffectState();
  assert.equal(fireState.fireVisible, true);
  assert.ok(fireState.burnProgress > 0.5, `expected burnProgress > 0.5, got ${fireState.burnProgress}`);

  resetPose();
  setPose('fallen', 2.4, 'acid-spray');
  const acidState = getEffectState();
  assert.equal(acidState.meltVisible, true);
  assert.ok(acidState.meltProgress > 0.5, `expected meltProgress > 0.5, got ${acidState.meltProgress}`);
  assert.ok(segments.chestSeg.scale.y < 0.7, `expected melted chest scale.y < 0.7, got ${segments.chestSeg.scale.y}`);

  resetPose();
  setPose('impact', 0.75, 'gravity-well');
  assert.ok(segments.pelvisSeg.position.y > 10.0, `expected gravity-well ceiling slam y > 10.0 ft at 0.75s, got ${segments.pelvisSeg.position.y}`);
  setPose('fallen', 2.4, 'gravity-well');
  assert.ok(segments.pelvisSeg.position.y < 0.9, `expected gravity-well drop to floor y < 0.9 ft at 2.4s, got ${segments.pelvisSeg.position.y}`);

  resetPose();
  setPose('impact', 0.6, 'chain-hooks');
  assert.ok(segments.pelvisSeg.position.y > 2.5, `expected body fixed upright on floor while chains land, got y=${segments.pelvisSeg.position.y}`);
  assert.equal(getEffectState().severed, false, 'body should stay intact until all chains land');

  resetPose();
  setPose('impact', 0.6, 'tesla-arc');
  assert.ok(getEffectState().shockIntensity > 0.3, `expected tesla-arc shockIntensity > 0.3 at 0.6s, got ${getEffectState().shockIntensity}`);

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

  for (const trapType of TRAP_TYPES) {
    rig.setType(trapType);
    rig.update(500); // dormant pre-trigger update
    if (trapType === 'razor-wire') {
      assert.equal(rig.isFerroVisible(), false, 'ferrofluid orb should remain hidden until triggered');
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
    }
    rig.trigger(1000);
    if (['flamethrower', 'acid-spray', 'tesla-arc', 'razor-wire', 'chain-hooks'].includes(trapType)) {
      rig.setTargetPose(2.4, -1.9, 0.5);
    }
    rig.update(1000 + TRAP_CUTSCENE_TIMING.TELEGRAPH_END * 500);
    if (trapType === 'razor-wire') {
      assert.equal(rig.isFerroVisible(), true, 'ferrofluid orb should appear once triggered');
      const orbScale = rig.getFerroOrbScale();
      assert.ok(orbScale > 0.15 && orbScale < 0.98, `expected forming orb scale during telegraph, got ${orbScale}`);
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
    }
    rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + 0.9) * 1000);
    if (trapType === 'razor-wire') {
      assert.ok(rig.getFerroMeanExtension() > 0.8, `expected radial ferrofluid spikes extended, got ${rig.getFerroMeanExtension()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START + 2.5) * 1000);
      assert.ok(rig.getFerroMeanExtension() > 0.25, `expected ferrofluid spikes still retracting slowly mid-retract, got ${rig.getFerroMeanExtension()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.FERRO_RETRACT_START + TRAP_CUTSCENE_TIMING.FERRO_RETRACT_DURATION + 1.3) * 1000);
      assert.ok(rig.getFerroMeanExtension() < 0.1, `expected ferrofluid spikes retracted, got ${rig.getFerroMeanExtension()}`);
    } else if (trapType === 'laser-grid') {
      assert.ok(rig.getLaserScarHeat() > 0.6, `expected glowing laser heat scars during impact, got ${rig.getLaserScarHeat()}`);
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + 5.5) * 1000);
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
      assert.equal(rig.isSonicShattered(), true, 'panels should shatter after harmonic peak');
    } else if (trapType === 'wall-press') {
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.TELEGRAPH_END + 1.8) * 1000);
      assert.ok(rig.getPressClosure() > 0.95, `expected wall press closed during impact, got ${rig.getPressClosure()}`);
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
      rig.update(1000 + (TRAP_CUTSCENE_TIMING.HOOK_RETRACT_START + TRAP_CUTSCENE_TIMING.HOOK_RETRACT_DURATION + 0.4) * 1000);
      assert.ok(rig.getHookExtension() < 0.1, `expected chains retracted after death, got ${rig.getHookExtension()}`);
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
