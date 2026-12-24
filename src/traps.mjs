import { createClassicTraps } from './traps/rig-classic.mjs';
import { createExpandedTraps } from './traps/rig-expanded.mjs';
import { createAcousticTraps } from './traps/rig-acoustic.mjs';
import { createCinemaTraps } from './traps/rig-cinema.mjs';
import { createHorrorTraps } from './traps/rig-horror.mjs';
import {
  FERRO_STAGE_Z, LOOM_STAGE_Z, TRAP_CUTSCENE_TIMING, VORTEX_IMPALE_TIMES, computeFerroHoverY,
  computeSentinelSpherePos, createThrownBoot, makeBloodSplatterMap, makeDropletSpriteMap, makeFlameSpriteMap,
  makeRadialPuffMap, makeSmokeSpriteMap
} from './traps/shared.mjs';
import { createFallenFigure } from './traps/fallen-figure.mjs';

export {
  FERRO_STAGE_Z, LOOM_STAGE_Z, TRAP_CUTSCENE_TIMING, VORTEX_IMPALE_TIMES, computeFerroHoverY,
  computeSentinelSpherePos, createFallenFigure, createThrownBoot
};

export function createTrapRig(T, { floorPanelMat = null, floorHatchMat = null, useRealFloorTiles = false } = {}) {
  const root = new T.Group();
  root.name = 'Chamber traps';

  const trapLight = new T.PointLight('#ff6422', 0, 26, 1.6);
  trapLight.position.set(0, 1.2, 0);
  root.add(trapLight);

  const maps = {
    puffMap: makeRadialPuffMap(T),
    flameSpriteMap: makeFlameSpriteMap(T),
    smokeSpriteMap: makeSmokeSpriteMap(T),
    dropletSpriteMap: makeDropletSpriteMap(T),
    bloodSplatterMap: makeBloodSplatterMap(T)
  };

  const classic = createClassicTraps(T, { root, trapLight, maps });
  const expanded = createExpandedTraps(T, { root, trapLight, maps });
  const acoustic = createAcousticTraps(T, { root, trapLight, maps });
  const cinema = createCinemaTraps(T, { root, trapLight, maps, floorPanelMat, floorHatchMat, useRealFloorTiles });
  const horror = createHorrorTraps(T, { root, trapLight, maps });

  let activeType = null;
  let triggered = false;
  let triggerStart = 0;

  function setType(type) {
    activeType = type;
    triggered = false;
    trapLight.intensity = 0;
    classic.reset(type);
    expanded.reset();
    acoustic.reset();
    cinema.reset();
    horror.reset();
  }

  function setTargetPose(typeOrX = 0, z = 0, yaw = 0) {
    const tx = Number.isFinite(typeOrX) ? typeOrX : 0;
    const tz = Number.isFinite(z) ? z : 0;
    const tyaw = Number.isFinite(yaw) ? yaw : 0;
    classic.setTargetPose(activeType, tx, tz);
    expanded.setTargetPose(activeType, tx, tz, tyaw);
    acoustic.setTargetPose(activeType, tx, tz);
    cinema.setTargetPose(activeType, tx, tz, tyaw);
    horror.setTargetPose(activeType, tx, tz);
  }

  function trigger(now = performance.now()) {
    if (!activeType || triggered) return;
    triggered = true;
    triggerStart = now;
    if (!classic.trigger(activeType, now) && !expanded.trigger(activeType) && !acoustic.trigger(activeType) && !cinema.trigger(activeType)) {
      horror.trigger(activeType);
    }
  }

  function showAftermath(now = performance.now()) {
    if (!activeType) return;
    triggered = true;
    triggerStart = now - 16000;
    if (!classic.trigger(activeType, triggerStart) && !expanded.trigger(activeType) && !acoustic.trigger(activeType) && !cinema.trigger(activeType)) {
      horror.trigger(activeType);
    }
    update(now);
  }

  function update(now = performance.now()) {
    if (!activeType || !triggered) return;
    const elapsed = Math.max(0, (now - triggerStart) / 1000);
    const telEnd = TRAP_CUTSCENE_TIMING.TELEGRAPH_END;
    const impEnd = TRAP_CUTSCENE_TIMING.IMPACT_END;
    if (!classic.update(activeType, now, elapsed, telEnd, impEnd)
        && !expanded.update(activeType, elapsed, telEnd, impEnd)
        && !acoustic.update(activeType, elapsed, telEnd, impEnd)
        && !cinema.update(activeType, elapsed, telEnd, impEnd)) {
      horror.update(activeType, elapsed, telEnd, impEnd);
    }
  }

  return {
    root,
    setType,
    setTargetPose,
    trigger,
    showAftermath,
    update,
    spikeCount: classic.spikeCount,
    isSpikeVisible: classic.isSpikeVisible,
    getSpikeMeanExtension: classic.getSpikeMeanExtension,
    ferroSpikeCount: classic.ferroSpikeCount,
    getFerroMeanExtension: classic.getFerroMeanExtension,
    isFerroVisible: classic.isFerroVisible,
    getFerroOrbScale: classic.getFerroOrbScale,
    getFerroOrbY: classic.getFerroOrbY,
    getFerroBloodOpacity: classic.getFerroBloodOpacity,
    napalmGlobCount: classic.napalmGlobCount,
    napalmSprayCount: classic.napalmSprayCount,
    isFlameVisible: classic.isFlameVisible,
    getFlameBarrelExtension: classic.getFlameBarrelExtension,
    isFlameSpraying: classic.isFlameSpraying,
    acidFluidSlugCount: classic.acidFluidSlugCount,
    isAcidVisible: classic.isAcidVisible,
    getAcidBarrelExtension: classic.getAcidBarrelExtension,
    isAcidSpraying: classic.isAcidSpraying,
    isLaserVisible: expanded.isLaserVisible,
    isLaserSheetActive: expanded.isLaserSheetActive,
    getLaserScarHeat: expanded.getLaserScarHeat,
    getLaserBloodOpacity: expanded.getLaserBloodOpacity,
    isCryoVisible: expanded.isCryoVisible,
    getCryoFrostLevel: expanded.getCryoFrostLevel,
    isGravVisible: expanded.isGravVisible,
    getGravDirection: expanded.getGravDirection,
    isTeslaVisible: expanded.isTeslaVisible,
    isTeslaArcActive: expanded.isTeslaArcActive,
    isSonicVisible: expanded.isSonicVisible,
    isSonicShattered: expanded.isSonicShattered,
    sonicGibletCount: expanded.sonicGibletCount,
    getSonicBloodOpacity: expanded.getSonicBloodOpacity,
    isPressVisible: expanded.isPressVisible,
    getPressClosure: expanded.getPressClosure,
    pressPulpCount: expanded.pressPulpCount,
    getPressJamOpacity: expanded.getPressJamOpacity,
    hookCount: expanded.hookCount,
    isHooksVisible: expanded.isHooksVisible,
    getHookExtension: expanded.getHookExtension,
    getHookTension: expanded.getHookTension,
    getHookBloodOpacity: expanded.getHookBloodOpacity,
    pendulumRopeCount: acoustic.pendulumRopeCount,
    isPendulumVisible: acoustic.isPendulumVisible,
    getPendulumSwingAngle: acoustic.getPendulumSwingAngle,
    getPendulumRopeExtension: acoustic.getPendulumRopeExtension,
    getPendulumDrop: acoustic.getPendulumDrop,
    getPendulumBloodOpacity: acoustic.getPendulumBloodOpacity,
    vortexShardCount: acoustic.vortexShardCount,
    isVortexVisible: acoustic.isVortexVisible,
    getVortexIntensity: acoustic.getVortexIntensity,
    getVortexBloodOpacity: acoustic.getVortexBloodOpacity,
    loomWireCount: acoustic.loomWireCount,
    isLoomVisible: acoustic.isLoomVisible,
    getLoomTension: acoustic.getLoomTension,
    getLoomSwingAngle: acoustic.getLoomSwingAngle,
    getLoomFoldProgress: acoustic.getLoomFoldProgress,
    getLoomCarriageZ: acoustic.getLoomCarriageZ,
    getLoomBloodOpacity: acoustic.getLoomBloodOpacity,
    isSteamVisible: acoustic.isSteamVisible,
    getSteamPressure: acoustic.getSteamPressure,
    getSteamBellDrop: acoustic.getSteamBellDrop,
    kilnCoilCount: acoustic.kilnCoilCount,
    isKilnVisible: acoustic.isKilnVisible,
    getKilnHeat: acoustic.getKilnHeat,
    getKilnCoilDrop: acoustic.getKilnCoilDrop,
    mawPlateCount: acoustic.mawPlateCount,
    isMawVisible: acoustic.isMawVisible,
    getMawAperture: acoustic.getMawAperture,
    getMawDropDepth: acoustic.getMawDropDepth,
    getMawBloodOpacity: acoustic.getMawBloodOpacity,
    isFloodVisible: cinema.isFloodVisible,
    getFloodLevel: cinema.getFloodLevel,
    getFloodDepth: cinema.getFloodDepth,
    isSphereVisible: cinema.isSphereVisible,
    isSphereLatched: cinema.isSphereLatched,
    getSphereSprayIntensity: cinema.getSphereSprayIntensity,
    isGammaVisible: cinema.isGammaVisible,
    getGammaDose: cinema.getGammaDose,
    abyssBoltCount: cinema.abyssBoltCount,
    isAbyssVisible: cinema.isAbyssVisible,
    getAbyssDropDepth: cinema.getAbyssDropDepth,
    getAbyssTileStates: cinema.getAbyssTileStates,
    getAbyssGridDropY: cinema.getAbyssGridDropY,
    turretPodCount: cinema.turretPodCount,
    isTurretVisible: cinema.isTurretVisible,
    isTurretFiring: cinema.isTurretFiring,
    getTurretRoundsFired: cinema.getTurretRoundsFired,
    isDartVisible: cinema.isDartVisible,
    getDartBloat: cinema.getDartBloat,
    isDartBurst: cinema.isDartBurst,
    isVacVisible: horror.isVacVisible,
    getVacAperture: horror.getVacAperture,
    isVacExtruding: horror.isVacExtruding,
    isMaidenVisible: horror.isMaidenVisible,
    getMaidenClosure: horror.getMaidenClosure,
    swarmBugCount: horror.swarmBugCount,
    isSwarmVisible: horror.isSwarmVisible,
    getSwarmDensity: horror.getSwarmDensity,
    isMangleVisible: horror.isMangleVisible,
    getMangleSpeed: horror.getMangleSpeed,
    getMangleHatchDrop: horror.getMangleHatchDrop,
    isRailVisible: horror.isRailVisible,
    isRailFired: horror.isRailFired,
    isCentVisible: horror.isCentVisible,
    getCentSpinRate: horror.getCentSpinRate
  };
}
