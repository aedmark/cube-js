import { INTERIOR_SIZE_FEET } from './lattice.mjs';
import { TRAP_CUTSCENE_TIMING } from './traps/shared.mjs';

const INTERIOR_HALF = INTERIOR_SIZE_FEET / 2;
const GRAVITY = -32.2;
const SUBSTEP_DT = 1 / 120;
const SOLVER_ITERATIONS = 8;
const VORTEX_SPIN_END = Math.max(0.5, TRAP_CUTSCENE_TIMING.VORTEX_IMPACT_END - TRAP_CUTSCENE_TIMING.VORTEX_CUT_AT - 0.05);
const CENT_SPIN_END = Math.max(0.5, TRAP_CUTSCENE_TIMING.CENT_PEAK_END - TRAP_CUTSCENE_TIMING.CENT_CUT_AT - 0.05);
const CENT_DRUM_RADIUS = 5.85;

export const RAGDOLL_JOINTS = Object.freeze([
  { name: 'pelvis', pos: [0, 2.90, 0], mass: 2.4, radius: 0.32 },
  { name: 'spine', pos: [0, 3.55, 0], mass: 2.2, radius: 0.32 },
  { name: 'chest', pos: [0, 4.30, 0], mass: 2.6, radius: 0.36 },
  { name: 'head', pos: [0, 5.20, 0], mass: 1.4, radius: 0.34 },
  { name: 'lShoulder', pos: [-0.64, 4.35, 0], mass: 1.0, radius: 0.22 },
  { name: 'lElbow', pos: [-0.78, 3.50, -0.05], mass: 0.75, radius: 0.18 },
  { name: 'lHand', pos: [-0.86, 2.70, 0.08], mass: 0.45, radius: 0.16 },
  { name: 'rShoulder', pos: [0.64, 4.35, 0], mass: 1.0, radius: 0.22 },
  { name: 'rElbow', pos: [0.78, 3.50, -0.05], mass: 0.75, radius: 0.18 },
  { name: 'rHand', pos: [0.86, 2.70, 0.08], mass: 0.45, radius: 0.16 },
  { name: 'lHip', pos: [-0.27, 2.75, 0], mass: 1.4, radius: 0.24 },
  { name: 'lKnee', pos: [-0.30, 1.50, 0.06], mass: 1.1, radius: 0.22 },
  { name: 'lFoot', pos: [-0.30, 0.28, 0], mass: 0.85, radius: 0.26 },
  { name: 'rHip', pos: [0.27, 2.75, 0], mass: 1.4, radius: 0.24 },
  { name: 'rKnee', pos: [0.30, 1.50, 0.06], mass: 1.1, radius: 0.22 },
  { name: 'rFoot', pos: [0.30, 0.28, 0], mass: 0.85, radius: 0.26 }
]);

const JOINT_INDEX = Object.fromEntries(RAGDOLL_JOINTS.map((j, i) => [j.name, i]));

export const RAGDOLL_BONES = Object.freeze([
  ['pelvis', 'spine'],
  ['spine', 'chest'],
  ['chest', 'head'],
  ['chest', 'lShoulder'],
  ['lShoulder', 'lElbow'],
  ['lElbow', 'lHand'],
  ['chest', 'rShoulder'],
  ['rShoulder', 'rElbow'],
  ['rElbow', 'rHand'],
  ['pelvis', 'lHip'],
  ['lHip', 'lKnee'],
  ['lKnee', 'lFoot'],
  ['pelvis', 'rHip'],
  ['rHip', 'rKnee'],
  ['rKnee', 'rFoot']
]);

function dist3(ax, ay, az, bx, by, bz) {
  return Math.hypot(bx - ax, by - ay, bz - az);
}

function restDist(nameA, nameB) {
  const a = RAGDOLL_JOINTS[JOINT_INDEX[nameA]].pos;
  const b = RAGDOLL_JOINTS[JOINT_INDEX[nameB]].pos;
  return dist3(a[0], a[1], a[2], b[0], b[1], b[2]);
}

function buildConstraints() {
  const list = [];
  const add = (nameA, nameB, stiffness = 1.0, mode = 'exact', targetDist = null) => {
    const a = JOINT_INDEX[nameA];
    const b = JOINT_INDEX[nameB];
    const rest = targetDist ?? restDist(nameA, nameB);
    list.push({ a, b, rest, stiffness, mode });
  };

  for (const [a, b] of RAGDOLL_BONES) add(a, b, 1.0, 'exact');

  // Structural torso triangulation keeps chest/pelvis solid while neck & limbs flop freely
  add('lShoulder', 'rShoulder', 1.0, 'exact');
  add('lHip', 'rHip', 1.0, 'exact');
  add('chest', 'pelvis', 0.96, 'exact');
  add('lShoulder', 'pelvis', 0.94, 'exact');
  add('rShoulder', 'pelvis', 0.94, 'exact');
  add('lShoulder', 'lHip', 0.92, 'exact');
  add('rShoulder', 'rHip', 0.92, 'exact');
  add('lShoulder', 'rHip', 0.90, 'exact');
  add('rShoulder', 'lHip', 0.90, 'exact');
  add('spine', 'lHip', 0.90, 'exact');
  add('spine', 'rHip', 0.90, 'exact');
  add('spine', 'lShoulder', 0.90, 'exact');
  add('spine', 'rShoulder', 0.90, 'exact');

  // Minimum-distance anatomical bend & anti-collapse limits
  add('head', 'pelvis', 0.75, 'min', restDist('head', 'pelvis') * 0.80);
  add('head', 'lShoulder', 0.70, 'min', restDist('head', 'lShoulder') * 0.65);
  add('head', 'rShoulder', 0.70, 'min', restDist('head', 'rShoulder') * 0.65);
  add('lHand', 'lShoulder', 0.65, 'min', 0.42);
  add('rHand', 'rShoulder', 0.65, 'min', 0.42);
  add('lFoot', 'lHip', 0.75, 'min', 0.72);
  add('rFoot', 'rHip', 0.75, 'min', 0.72);
  add('lKnee', 'rKnee', 0.50, 'min', 0.36);
  add('lFoot', 'rFoot', 0.50, 'min', 0.34);
  add('lElbow', 'pelvis', 0.55, 'min', 0.48);
  add('rElbow', 'pelvis', 0.55, 'min', 0.48);

  return list;
}

const CONSTRAINTS = buildConstraints();

export function createRagdollSkeleton() {
  const n = RAGDOLL_JOINTS.length;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const z = new Float64Array(n);
  const px = new Float64Array(n);
  const py = new Float64Array(n);
  const pz = new Float64Array(n);
  const invMass = new Float64Array(n);
  const radius = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    invMass[i] = 1 / RAGDOLL_JOINTS[i].mass;
    radius[i] = RAGDOLL_JOINTS[i].radius;
  }

  let active = false;
  let activeTrap = null;
  let freezeRemaining = 0;
  let pendingTrap = null;
  let simTime = 0;
  let accumulator = 0;

  function reset() {
    for (let i = 0; i < n; i++) {
      const [jx, jy, jz] = RAGDOLL_JOINTS[i].pos;
      x[i] = px[i] = jx;
      y[i] = py[i] = jy;
      z[i] = pz[i] = jz;
    }
    active = false;
    activeTrap = null;
    freezeRemaining = 0;
    pendingTrap = null;
    simTime = 0;
    accumulator = 0;
  }

  function addVel(name, vx, vy, vz) {
    const i = JOINT_INDEX[name];
    px[i] -= vx * SUBSTEP_DT;
    py[i] -= vy * SUBSTEP_DT;
    pz[i] -= vz * SUBSTEP_DT;
  }

  function applyTrapImpulse(trapType) {
    // Ground feet briefly so collapse pivots realistically before sliding
    if (trapType === 'ferrofluid-orb') {
      addVel('head', 0.4, -0.6, -0.9);
      addVel('chest', 0.2, -1.2, -0.8);
      addVel('lShoulder', -0.4, -1.0, -0.5);
      addVel('rShoulder', 0.5, -1.1, -0.6);
      addVel('lHand', -0.9, -0.4, -0.3);
      addVel('rHand', 0.8, -0.5, -0.4);
      addVel('pelvis', 0.1, -1.8, 0.3);
      addVel('lKnee', -0.2, -0.6, 0.9);
      addVel('rKnee', 0.3, -0.6, 0.8);
    } else if (trapType === 'flamethrower') {
      addVel('chest', -1.2, 2.6, -6.4);
      addVel('spine', -1.0, 2.2, -5.8);
      addVel('pelvis', -0.8, 1.8, -5.2);
      addVel('head', -1.5, 3.2, -6.8);
      addVel('lShoulder', -2.0, 2.4, -6.0);
      addVel('rShoulder', -0.6, 2.8, -6.2);
      addVel('lElbow', 0.8, 4.6, -3.5);
      addVel('rElbow', -0.8, 4.8, -3.5);
      addVel('lHand', 1.6, 5.4, -1.8);
      addVel('rHand', -1.6, 5.6, -1.8);
      addVel('lKnee', -0.6, 1.4, -2.8);
      addVel('rKnee', 0.6, 1.8, -3.4);
      addVel('lFoot', -0.4, 1.2, -1.6);
      addVel('rFoot', 0.4, 1.6, -2.0);
    } else if (trapType === 'acid-spray') {
      addVel('chest', 1.9, -3.6, 2.4);
      addVel('spine', 1.6, -3.2, 1.8);
      addVel('head', 2.2, -2.2, 3.0);
      addVel('pelvis', 1.5, -4.0, -0.6);
      addVel('lElbow', 2.4, 3.2, 2.6);
      addVel('rElbow', 1.2, 3.4, 2.8);
      addVel('lHand', 2.6, 4.8, 3.4);
      addVel('rHand', 1.0, 5.0, 3.6);
      addVel('lKnee', 1.0, -0.6, 3.4);
      addVel('rKnee', 1.8, -0.8, 2.8);
    } else if (trapType === 'laser-grid') {
      addVel('head', 0.2, -0.5, 0.9);
      addVel('chest', 0.1, -0.6, 0.8);
      addVel('pelvis', 0, -0.4, 0.4);
      addVel('lShoulder', -0.3, -0.4, 0.6);
      addVel('rShoulder', 0.3, -0.4, 0.6);
      addVel('lKnee', -0.2, 0, 0.5);
      addVel('rKnee', 0.2, 0, 0.5);
    } else if (trapType === 'cryo-vent') {
      // Frozen statue tips over rigidly along +X/+Z
      addVel('head', 2.4, -0.4, 2.0);
      addVel('chest', 2.0, -0.5, 1.7);
      addVel('spine', 1.6, -0.6, 1.3);
      addVel('lShoulder', 1.9, -0.5, 1.6);
      addVel('rShoulder', 2.1, -0.5, 1.8);
      addVel('pelvis', 0.9, -0.8, 0.8);
    } else if (trapType === 'gravity-well') {
      addVel('head', 1.2, 2.4, -1.0);
      addVel('chest', 0.8, 2.0, -0.8);
      addVel('lHand', -2.6, 3.0, 1.2);
      addVel('rHand', 2.8, 3.0, -1.4);
      addVel('lKnee', -1.0, 1.6, 1.2);
      addVel('rKnee', 1.2, 1.8, -1.2);
    } else if (trapType === 'tesla-arc') {
      addVel('chest', -0.9, 2.4, -3.2);
      addVel('head', -1.1, 2.8, -3.6);
      addVel('lElbow', -3.0, 3.4, -1.6);
      addVel('rElbow', 3.2, 3.2, -1.8);
      addVel('lHand', -3.8, 3.8, -1.2);
      addVel('rHand', 4.0, 3.6, -1.4);
      addVel('lKnee', -0.8, 1.2, 1.4);
      addVel('rKnee', 1.0, 1.4, 1.0);
    } else if (trapType === 'sonic-shatter') {
      // Headless body crumples lifelessly after the standing cranial burst
      addVel('lHand', -2.0, -1.6, 0.8);
      addVel('rHand', 2.0, -1.6, 0.8);
      addVel('lElbow', -1.8, -1.4, 0.6);
      addVel('rElbow', 1.8, -1.4, 0.6);
      addVel('lShoulder', -1.0, -1.8, 0.4);
      addVel('rShoulder', 1.0, -1.8, 0.4);
      addVel('head', 0.1, -3.6, 1.4);
      addVel('chest', 0.1, -3.4, 1.4);
      addVel('spine', 0, -3.6, 1.0);
      addVel('pelvis', 0, -3.8, 0.6);
      addVel('lKnee', -0.4, -1.6, 0.8);
      addVel('rKnee', 0.4, -1.6, 0.8);
    } else if (trapType === 'wall-press') {
      addVel('lShoulder', 3.4, -0.6, 0.4);
      addVel('lElbow', 3.8, -0.4, 0.6);
      addVel('lHand', 4.2, 0.4, 0.8);
      addVel('lKnee', 2.4, -0.2, 0.4);
      addVel('rShoulder', -3.4, -0.6, -0.4);
      addVel('rElbow', -3.8, -0.4, -0.6);
      addVel('rHand', -4.2, 0.4, -0.8);
      addVel('rKnee', -2.4, -0.2, -0.4);
      addVel('head', 0, -2.2, 1.2);
      addVel('chest', 0, -2.6, 0.8);
      addVel('spine', 0, -3.0, 0.5);
      addVel('pelvis', 0, -3.4, 0.2);
    } else if (trapType === 'pendulum-scythes') {
      // Crisp horizontal bisecting shear impulse across torso & hips
      addVel('head', 2.8, -0.4, 0.5);
      addVel('chest', 2.6, -0.8, 0.4);
      addVel('lShoulder', 2.4, -0.5, 0.7);
      addVel('rShoulder', 2.5, -0.6, -0.5);
      addVel('spine', -1.8, -1.8, -0.3);
      addVel('pelvis', -2.4, -2.4, -0.4);
      addVel('lKnee', -1.6, -1.2, 0.4);
      addVel('rKnee', -1.4, -1.2, -0.4);
    } else if (trapType === 'shrapnel-vortex') {
      // Strong updraft and tangential swirl fling the body aloft into the spinning glass funnel
      addVel('pelvis', 4.6, 7.6, -2.4);
      addVel('spine', 4.2, 8.0, -1.8);
      addVel('chest', 3.6, 8.4, 2.2);
      addVel('head', 2.8, 9.2, 3.0);
      addVel('lShoulder', 4.8, 8.2, 3.2);
      addVel('lElbow', 5.6, 8.8, 3.8);
      addVel('lHand', 6.2, 9.4, 4.4);
      addVel('rShoulder', -4.2, 7.8, -3.0);
      addVel('rElbow', -5.0, 8.4, -3.6);
      addVel('rHand', -5.6, 9.0, -4.2);
      addVel('lKnee', 3.8, 6.8, -2.2);
      addVel('rKnee', -3.6, 6.6, 2.4);
      addVel('lFoot', 2.6, 6.2, -1.8);
      addVel('rFoot', -2.6, 6.0, 1.8);
    } else if (trapType === 'hemorrhage-dart') {
      // Radial hyperbaric burst scatter after torso/limb inflation
      addVel('head', 0.4, 3.6, 0.8);
      addVel('chest', 0.2, 2.2, -1.6);
      addVel('spine', -0.2, 1.4, -1.2);
      addVel('pelvis', 0, -2.4, 0.2);
      addVel('lShoulder', -2.8, 2.4, 0.6);
      addVel('rShoulder', 2.8, 2.4, -0.6);
      addVel('lElbow', -3.6, 2.8, 1.0);
      addVel('rElbow', 3.6, 2.8, -1.0);
      addVel('lHand', -4.2, 3.0, 1.4);
      addVel('rHand', 4.2, 3.0, -1.4);
    } else if (trapType === 'sentry-turrets') {
      // Heavy kinetic .50-cal crossfire jolts knocking body backward onto floor
      addVel('chest', 0.8, 1.6, -4.4);
      addVel('spine', 0.5, 1.2, -3.8);
      addVel('pelvis', 0.2, 0.8, -3.0);
      addVel('head', 1.1, 2.0, -4.8);
      addVel('lShoulder', -1.8, 1.8, -3.6);
      addVel('rShoulder', 1.8, 1.8, -3.6);
      addVel('lElbow', -2.4, 2.2, -2.6);
      addVel('rElbow', 2.4, 2.2, -2.6);
    } else if (trapType === 'vacuum-breach') {
      // Compressed suction collapse inward against floor
      addVel('chest', 0, -2.4, -2.8);
      addVel('spine', 0, -2.2, -2.2);
      addVel('pelvis', 0, -2.8, -1.6);
      addVel('head', 0, -2.0, -3.0);
    } else if (trapType === 'iron-maiden') {
      // Skewered corpse flops straight forward face-down out of opening doors
      addVel('head', 0, -1.2, 4.4);
      addVel('chest', 0, -1.6, 3.8);
      addVel('spine', 0, -1.8, 3.0);
      addVel('pelvis', 0, -2.0, 2.0);
      addVel('lHand', -1.2, -0.8, 4.2);
      addVel('rHand', 1.2, -0.8, 4.2);
    } else if (trapType === 'mangle-rollers') {
      addVel('pelvis', 0, -4.6, 0);
      addVel('spine', 0, -4.2, 0);
      addVel('chest', 0, -3.6, 0);
      addVel('head', 0, -3.0, 0);
      addVel('lHand', -1.8, 2.6, 0.5);
      addVel('rHand', 1.8, 2.6, -0.5);
    } else if (trapType === 'kinetic-railgun') {
      // Shock collapse straight backward from hypersonic torso punch
      addVel('chest', 0.4, 1.2, 4.8);
      addVel('spine', 0.2, 0.8, 4.2);
      addVel('pelvis', 0, 0.4, 2.8);
      addVel('head', 0.6, 1.8, 5.2);
    } else if (trapType === 'centrifuge-room') {
      // Violent radial/tangential fling slamming explorer into the spinning steel barrel wall
      addVel('pelvis', 10.5, 1.2, 6.2);
      addVel('spine', 10.2, 1.8, 6.8);
      addVel('chest', 9.6, 2.4, 7.6);
      addVel('head', 8.8, 3.6, 8.8);
      addVel('lShoulder', 11.0, 2.2, 8.4);
      addVel('lElbow', 12.2, 3.4, 9.6);
      addVel('lHand', 13.4, 4.4, 10.8);
      addVel('rShoulder', 8.4, 1.6, 5.2);
      addVel('rElbow', 7.2, 2.8, 3.8);
      addVel('rHand', 6.4, 3.8, 2.6);
      addVel('lHip', 10.8, 0.8, 5.8);
      addVel('lKnee', 11.6, 1.8, 4.4);
      addVel('lFoot', 12.4, 2.8, 3.2);
      addVel('rHip', 9.8, 0.6, 6.8);
      addVel('rKnee', 8.8, 1.4, 8.2);
      addVel('rFoot', 7.6, 2.2, 9.6);
    } else if (trapType === 'locust-swarm') {
      // Picked-clean skeleton crumples straight down into a loose heap
      addVel('head', 0.3, -3.8, 0.5);
      addVel('chest', -0.2, -4.0, 0.3);
      addVel('spine', 0.1, -4.2, 0.1);
      addVel('pelvis', 0, -4.5, 0);
      addVel('lHand', -1.6, -2.2, 0.8);
      addVel('rHand', 1.6, -2.2, -0.6);
    } else if (trapType === 'abyss-drop') {
      // Weightless tumbling plunge: splayed arms & fast drop
      addVel('lHand', -2.4, 3.2, 1.2);
      addVel('rHand', 2.4, 3.2, -1.2);
      addVel('lElbow', -1.8, 2.4, 0.9);
      addVel('rElbow', 1.8, 2.4, -0.9);
      addVel('pelvis', 0, -4.6, 0);
      addVel('spine', 0.2, -4.2, 0.2);
      addVel('chest', 0.4, -3.6, 0.4);
      addVel('head', 0.6, -3.0, 0.6);
    } else if (trapType === 'gamma-pulse') {
      // Blistered ionizing collapse: hands shield eyes while knees buckle forward
      addVel('lHand', -0.4, 3.0, 1.0);
      addVel('rHand', 0.4, 3.0, 1.0);
      addVel('lElbow', -0.7, 2.0, 0.8);
      addVel('rElbow', 0.7, 2.0, 0.8);
      addVel('head', 0.1, -1.8, 1.2);
      addVel('chest', 0.1, -2.2, 1.0);
      addVel('spine', 0, -2.6, 0.7);
      addVel('pelvis', 0, -3.0, 0.3);
      addVel('lKnee', -0.3, -1.2, 0.8);
      addVel('rKnee', 0.3, -1.2, 0.8);
    } else if (trapType === 'sentinel-sphere') {
      // Hands clutch forehead as chrome orb drills in, then body crumples backward
      addVel('lHand', -0.5, 2.9, 1.1);
      addVel('rHand', 0.5, 2.9, 1.1);
      addVel('lElbow', -0.9, 2.0, 0.7);
      addVel('rElbow', 0.9, 2.0, 0.7);
      addVel('head', 0.2, -1.0, -3.2);
      addVel('chest', 0.1, -1.8, -2.4);
      addVel('spine', 0, -2.2, -1.6);
      addVel('pelvis', 0, -2.8, -1.0);
    } else if (trapType === 'flood-chamber') {
      // Limp horizontal dead-fish buoyancy lift into upper chamber water
      addVel('pelvis', 0.4, 5.2, 0.2);
      addVel('spine', 0.3, 5.4, 0.0);
      addVel('chest', 0.2, 5.5, -0.3);
      addVel('head', 0.1, 4.4, -0.6);
      addVel('lShoulder', -0.4, 4.8, -0.2);
      addVel('rShoulder', 0.4, 4.8, -0.2);
      addVel('lElbow', -0.8, 3.8, 0.2);
      addVel('rElbow', 0.8, 3.8, 0.2);
      addVel('lHand', -1.1, 3.2, 0.4);
      addVel('rHand', 1.1, 3.2, 0.4);
      addVel('lKnee', -0.3, 3.6, 0.6);
      addVel('rKnee', 0.3, 3.6, 0.6);
      addVel('lFoot', -0.4, 2.8, 0.9);
      addVel('rFoot', 0.4, 2.8, 0.9);
    } else if (trapType === 'floor-maw') {
      // Counter-rotating ceiling auger drops down to shred standing explorer outward and down
      addVel('lHand', -2.6, 1.4, 2.2);
      addVel('rHand', 2.6, 1.4, -2.2);
      addVel('lElbow', -2.2, 0.8, 1.8);
      addVel('rElbow', 2.2, 0.8, -1.8);
      addVel('pelvis', 0.4, -4.4, -0.4);
      addVel('spine', -0.4, -4.0, 0.4);
      addVel('chest', -1.2, -3.6, -0.8);
      addVel('head', 1.4, -3.2, 0.9);
      addVel('lKnee', -1.8, -2.8, 1.2);
      addVel('rKnee', 1.8, -2.8, -1.2);
    } else if (trapType === 'induction-furnace') {
      // Convulsive heat-stroke collapse: limbs draw inward, torso buckles down
      addVel('lShoulder', 1.4, -1.2, 0.5);
      addVel('rShoulder', -1.4, -1.2, 0.5);
      addVel('lElbow', 2.0, 1.4, 0.8);
      addVel('rElbow', -2.0, 1.4, 0.8);
      addVel('lHand', 1.6, 2.0, 1.0);
      addVel('rHand', -1.6, 2.0, 1.0);
      addVel('head', 0.2, -2.6, 0.4);
      addVel('chest', 0.1, -2.8, 0.3);
      addVel('spine', 0, -3.0, 0.1);
      addVel('pelvis', 0, -3.2, 0);
    } else if (trapType === 'steam-autoclave') {
      // Recoiling blistering collapse: arms shield face while body curls back onto floor
      addVel('lHand', -0.8, 3.4, 1.4);
      addVel('rHand', 0.8, 3.4, 1.4);
      addVel('lElbow', -1.2, 2.2, 0.8);
      addVel('rElbow', 1.2, 2.2, 0.8);
      addVel('head', 0.2, -1.2, -1.8);
      addVel('chest', 0.1, -1.6, -1.5);
      addVel('spine', 0, -2.0, -1.1);
      addVel('pelvis', 0, -2.6, -0.7);
    } else if (trapType === 'needle-loom') {
      // Staggered horizontal micro-shear slump
      addVel('head', 1.9, -1.2, 0.3);
      addVel('chest', 1.5, -0.9, 0.2);
      addVel('lShoulder', 1.4, -0.7, 0.4);
      addVel('rShoulder', 1.6, -0.8, -0.3);
      addVel('spine', -1.2, -1.6, -0.2);
      addVel('pelvis', -1.5, -2.0, -0.2);
      addVel('lKnee', -1.1, -1.1, 0.3);
      addVel('rKnee', -1.0, -1.1, -0.3);
    } else if (trapType === 'chain-hooks') {
      // Barbed hooks latch sequentially while feet stay planted, then yank down/outward on release
      addVel('head', 0.3, -2.4, 0.8);
      addVel('chest', 0.2, -2.8, 0.7);
      addVel('spine', 0.1, -3.0, 0.5);
      addVel('pelvis', 0, -3.4, 0.2);
      addVel('lShoulder', -2.0, -1.6, 0.4);
      addVel('rShoulder', 2.0, -1.6, -0.4);
      addVel('lElbow', -2.8, -1.0, 0.6);
      addVel('rElbow', 2.8, -1.0, -0.6);
      addVel('lHand', -3.2, -0.6, 0.8);
      addVel('rHand', 3.2, -0.6, -0.8);
      addVel('lKnee', -1.2, -0.4, 0.6);
      addVel('rKnee', 1.2, -0.4, -0.6);
    } else {
      // 'spike-array': violent upward-backward pneumatic jolt
      addVel('chest', 1.0, 3.8, -5.4);
      addVel('spine', 0.8, 3.4, -4.8);
      addVel('pelvis', 0.6, 2.6, -3.8);
      addVel('head', 1.2, 4.2, -5.8);
      addVel('lShoulder', -1.2, 3.6, -5.2);
      addVel('rShoulder', 2.2, 3.8, -5.0);
      addVel('lElbow', -3.6, 3.8, -3.6);
      addVel('rElbow', 4.0, 3.6, -3.8);
      addVel('lHand', -4.6, 4.2, -2.2);
      addVel('rHand', 4.8, 4.0, -2.4);
      addVel('lKnee', -1.4, 2.0, -2.2);
      addVel('rKnee', 1.6, 2.2, -2.6);
    }
  }

  function launch(trapType = 'ferrofluid-orb') {
    reset();
    active = true;
    activeTrap = trapType;
    if (trapType === 'ferrofluid-orb' || trapType === 'laser-grid' || trapType === 'cryo-vent' || trapType === 'sonic-shatter' || trapType === 'chain-hooks' || trapType === 'pendulum-scythes' || trapType === 'needle-loom' || trapType === 'floor-maw' || trapType === 'steam-autoclave' || trapType === 'induction-furnace' || trapType === 'sentinel-sphere' || trapType === 'hemorrhage-dart' || trapType === 'gamma-pulse' || trapType === 'abyss-drop' || trapType === 'sentry-turrets' || trapType === 'vacuum-breach' || trapType === 'iron-maiden' || trapType === 'locust-swarm' || trapType === 'mangle-rollers' || trapType === 'kinetic-railgun') {
      freezeRemaining = trapType === 'kinetic-railgun' ? 1.50 : trapType === 'mangle-rollers' ? 0.35 : trapType === 'iron-maiden' ? 0.35 : trapType === 'locust-swarm' ? 1.35 : trapType === 'vacuum-breach' ? 1.00 : trapType === 'sentry-turrets' ? 1.70 : trapType === 'chain-hooks' ? 1.35 : trapType === 'needle-loom' ? 2.38 : trapType === 'hemorrhage-dart' ? 1.35 : trapType === 'induction-furnace' ? 0.75 : trapType === 'sentinel-sphere' ? 1.15 : trapType === 'steam-autoclave' ? 0.70 : trapType === 'cryo-vent' ? 0.65 : trapType === 'sonic-shatter' ? TRAP_CUTSCENE_TIMING.SONIC_RAGDOLL_AT : trapType === 'laser-grid' ? 0.52 : trapType === 'gamma-pulse' ? 0.42 : trapType === 'abyss-drop' ? 1.40 : (trapType === 'pendulum-scythes' || trapType === 'floor-maw') ? 0.38 : trapType === 'ferrofluid-orb' ? 0.22 : 0.36;
      pendingTrap = trapType;
    } else {
      freezeRemaining = 0;
      pendingTrap = null;
      applyTrapImpulse(trapType);
    }
  }

  function stepSub(dt, originX, originZ, cosY, sinY, waterDepth = null) {
    const dt2 = dt * dt;
    const vortexActive = activeTrap === 'shrapnel-vortex' && simTime < VORTEX_SPIN_END;
    const vortexDropping = activeTrap === 'shrapnel-vortex' && simTime >= VORTEX_SPIN_END;
    const centActive = activeTrap === 'centrifuge-room' && simTime < CENT_SPIN_END;
    const centDropping = activeTrap === 'centrifuge-room' && simTime >= CENT_SPIN_END;
    let curWaterY = 0;
    let floodFloating = false;
    let floodDraining = false;
    if (activeTrap === 'flood-chamber') {
      if (typeof waterDepth === 'number' && Number.isFinite(waterDepth)) {
        curWaterY = waterDepth;
      } else if (simTime < 0.85) {
        curWaterY = 8.4;
      } else {
        const dtDrain = Math.min(1, (simTime - 0.85) / 1.05);
        const sDrain = dtDrain * dtDrain * (3 - 2 * dtDrain);
        curWaterY = 8.4 * (1 - sDrain) + 0.25 * sDrain;
      }
      floodFloating = curWaterY > 0.72;
      floodDraining = !floodFloating;
    }
    const damp = vortexActive ? 0.976 : centActive ? 0.978 : centDropping ? 0.980 : floodFloating ? 0.945 : floodDraining ? 0.975 : vortexDropping ? 0.984 : 0.992;
    const g = activeTrap === 'gravity-well'
      ? (simTime < 1.05 ? -GRAVITY * 3.0 : GRAVITY * 1.45)
      : floodFloating
        ? 0
        : floodDraining
          ? GRAVITY * 1.15
          : vortexActive
            ? 0
            : centActive
              ? GRAVITY * 0.12
              : centDropping
                ? GRAVITY * 2.15
                : vortexDropping
                  ? GRAVITY * 2.05
                  : GRAVITY;

    for (let i = 0; i < n; i++) {
      const vx = (x[i] - px[i]) * damp;
      const vy = (y[i] - py[i]) * damp;
      const vz = (z[i] - pz[i]) * damp;
      px[i] = x[i];
      py[i] = y[i];
      pz[i] = z[i];
      x[i] += vx;
      y[i] += vy + g * dt2;
      z[i] += vz;
      if (vortexActive) {
        const rx = x[i];
        const rz = z[i];
        const r = Math.hypot(rx, rz);
        const dirX = r > 0.15 ? rx / r : Math.cos(simTime * 5.0 + i * 0.7);
        const dirZ = r > 0.15 ? rz / r : Math.sin(simTime * 5.0 + i * 0.7);
        const rTarget = 1.95 + 0.35 * Math.sin(simTime * 2.5 + i * 0.3);
        const radialAcc = (rTarget - r) * 20.0;
        const tangentialAcc = 34.0;
        const targetY = 5.0 + Math.sin(simTime * 3.6 + i * 0.45) * 1.35;
        const ay = (targetY - y[i]) * 26.0;
        const tumble = Math.sin(simTime * 8.5 + i * 1.4) * 9.0;
        x[i] += (dirX * radialAcc - dirZ * tangentialAcc + tumble * 0.45) * dt2;
        y[i] += (ay + tumble) * dt2;
        z[i] += (dirZ * radialAcc + dirX * tangentialAcc - tumble * 0.45) * dt2;
      } else if (centActive) {
        const rx = x[i];
        const rz = z[i];
        const r = Math.hypot(rx, rz);
        const dirX = r > 0.15 ? rx / r : Math.cos(simTime * 6.8 + i * 0.6);
        const dirZ = r > 0.15 ? rz / r : Math.sin(simTime * 6.8 + i * 0.6);
        const radialAcc = 78.0;
        const tangentialAcc = 56.0;
        const targetY = 3.15 + Math.sin(simTime * 5.2 + i * 0.75) * 1.15;
        const ay = (targetY - y[i]) * 20.0;
        const tumble = Math.sin(simTime * 9.5 + i * 1.6) * 8.5;
        x[i] += (dirX * radialAcc - dirZ * tangentialAcc + tumble * 0.40) * dt2;
        y[i] += (ay + tumble) * dt2;
        z[i] += (dirZ * radialAcc + dirX * tangentialAcc - tumble * 0.40) * dt2;
      } else if (floodFloating) {
        const isTorso = i <= 2;
        const isHead = i === 3;
        const torsoY = Math.min(8.4, Math.max(0.45, curWaterY - 0.95));
        const targetY = Math.max(0.32, (isTorso ? torsoY : isHead ? torsoY - 0.38 : torsoY - 0.62) + Math.sin(simTime * 2.1 + i * 0.42) * 0.22);
        const targetX = (i === 0 ? 0.0 : i === 1 ? -0.35 : i === 2 ? -0.75 : isHead ? -1.10 : (RAGDOLL_JOINTS[i].pos[0] * 1.15)) + Math.sin(simTime * 0.9 + i * 0.3) * 0.38;
        const targetZ = (i === 0 ? 0.45 : i === 1 ? 0.15 : i === 2 ? -0.25 : isHead ? -0.60 : (RAGDOLL_JOINTS[i].pos[2] + (i >= 10 ? 1.45 : -0.45))) + Math.cos(simTime * 0.8 + i * 0.25) * 0.34;
        x[i] += (targetX - x[i]) * 9.5 * dt2;
        y[i] += (targetY - y[i]) * 30.0 * dt2;
        z[i] += (targetZ - z[i]) * 9.5 * dt2;
      } else if (activeTrap === 'tesla-arc' && simTime < 1.25) {
        x[i] += Math.sin(simTime * 55 + i * 2.1) * 0.008;
        z[i] += Math.cos(simTime * 61 + i * 1.7) * 0.006;
      } else if (activeTrap === 'sentry-turrets' && simTime < 2.65 && Math.sin(simTime * 58) > 0.72) {
        const kick = ((i % 5 === 0) ? 14.0 : 8.5) * dt2;
        const side = Math.sin(simTime * 29 + i * 1.7);
        x[i] += side * kick * 0.6;
        y[i] += kick;
        z[i] += Math.cos(simTime * 37 + i * 2.1) * kick * 0.5;
      }
    }

    for (let iter = 0; iter < SOLVER_ITERATIONS; iter++) {
      for (let c = 0; c < CONSTRAINTS.length; c++) {
        const con = CONSTRAINTS[c];
        const a = con.a;
        const b = con.b;
        const dx = x[b] - x[a];
        const dy = y[b] - y[a];
        const dz = z[b] - z[a];
        const d = Math.hypot(dx, dy, dz);
        if (d < 1e-6) continue;
        if (con.mode === 'min' && d >= con.rest) continue;

        const wA = invMass[a];
        const wB = invMass[b];
        const wSum = wA + wB;
        if (wSum <= 0) continue;

        const diff = ((d - con.rest) / d) * con.stiffness;
        const corrX = dx * diff;
        const corrY = dy * diff;
        const corrZ = dz * diff;
        const fA = wA / wSum;
        const fB = wB / wSum;

        x[a] += corrX * fA;
        y[a] += corrY * fA;
        z[a] += corrZ * fA;
        x[b] -= corrX * fB;
        y[b] -= corrY * fB;
        z[b] -= corrZ * fB;
      }

      // Enforce chamber boundaries & floor on every solver iteration to guarantee zero noclipping
      for (let i = 0; i < n; i++) {
        const r = radius[i];
        const minY = r;
        const maxY = INTERIOR_SIZE_FEET - r;
        const limit = INTERIOR_HALF - r;

        if (y[i] < minY) {
          const vx = (x[i] - px[i]) * 0.74;
          const vy = y[i] - py[i];
          const vz = (z[i] - pz[i]) * 0.74;
          y[i] = minY;
          px[i] = x[i] - vx;
          pz[i] = z[i] - vz;
          py[i] = minY + Math.min(0.04, Math.max(0, -vy * 0.10));
        } else if (y[i] > maxY) {
          const vx = (x[i] - px[i]) * 0.74;
          const vy = y[i] - py[i];
          const vz = (z[i] - pz[i]) * 0.74;
          y[i] = maxY;
          px[i] = x[i] - vx;
          pz[i] = z[i] - vz;
          py[i] = maxY - Math.min(0.04, Math.max(0, vy * 0.10));
        }

        const wx = originX + x[i] * cosY + z[i] * sinY;
        const wz = originZ - x[i] * sinY + z[i] * cosY;
        let clamped = false;
        let cwx = wx;
        let cwz = wz;
        if (wx < -limit) {
          cwx = -limit;
          clamped = true;
        } else if (wx > limit) {
          cwx = limit;
          clamped = true;
        }
        if (wz < -limit) {
          cwz = -limit;
          clamped = true;
        } else if (wz > limit) {
          cwz = limit;
          clamped = true;
        }
        if (activeTrap === 'centrifuge-room') {
          const drumLimit = CENT_DRUM_RADIUS - r;
          const wr = Math.hypot(cwx, cwz);
          if (wr > drumLimit && wr > 1e-4) {
            const s = drumLimit / wr;
            cwx *= s;
            cwz *= s;
            clamped = true;
          }
        }
        if (clamped) {
          const relX = cwx - originX;
          const relZ = cwz - originZ;
          x[i] = relX * cosY - relZ * sinY;
          z[i] = relX * sinY + relZ * cosY;
        }
      }
    }
  }

  function step(dtSec, worldOriginX = 0, worldOriginZ = 0, worldYaw = 0, waterDepth = null) {
    if (!active) return;
    const clampedDt = Math.min(Math.max(0, dtSec || 0), 0.05);
    if (clampedDt <= 0) return;
    simTime += clampedDt;

    if (freezeRemaining > 0) {
      freezeRemaining -= clampedDt;
      if (activeTrap === 'abyss-drop') {
        const setFreezeJoint = (name, jx, jy, jz) => {
          const idx = JOINT_INDEX[name];
          x[idx] = jx;
          y[idx] = jy;
          z[idx] = jz;
          px[idx] = jx;
          py[idx] = jy;
          pz[idx] = jz;
        };
        if (simTime >= 0.25) {
          const wave = Math.sin((simTime - 0.25) * 15) * 0.42;
          setFreezeJoint('rShoulder', 0.64, 4.38, 0.08);
          setFreezeJoint('rElbow', 0.95, 4.65, 0.25);
          setFreezeJoint('rHand', 0.95 + wave, 5.38, 0.35);
          setFreezeJoint('head', Math.sin(simTime * 3) * 0.04, 5.20, 0.06);
        }
      } else if (activeTrap === 'sentry-turrets') {
        const setFreezeJoint = (name, jx, jy, jz) => {
          const idx = JOINT_INDEX[name];
          x[idx] = jx;
          y[idx] = jy;
          z[idx] = jz;
          px[idx] = jx;
          py[idx] = jy;
          pz[idx] = jz;
        };
        const pulse = Math.sin(simTime * 58);
        const jolt = Math.sin(simTime * 29);
        const sway = Math.sin(simTime * 11) * 0.14;
        setFreezeJoint('head', sway + pulse * 0.18, 5.14 + Math.abs(pulse) * 0.08, -0.14 - Math.abs(jolt) * 0.16);
        setFreezeJoint('chest', sway * 0.6 + jolt * 0.16, 4.28, -0.10 - Math.abs(pulse) * 0.18);
        setFreezeJoint('spine', sway * 0.35 + jolt * 0.09, 3.52, -0.06 - Math.abs(pulse) * 0.10);
        setFreezeJoint('lShoulder', -0.68 - Math.abs(pulse) * 0.08, 4.40 + pulse * 0.10, -0.08 + jolt * 0.14);
        setFreezeJoint('rShoulder', 0.68 + Math.abs(pulse) * 0.08, 4.40 - pulse * 0.10, -0.08 - jolt * 0.14);
        setFreezeJoint('lElbow', -1.08 - Math.abs(jolt) * 0.22, 4.25 + pulse * 0.35, 0.15 - jolt * 0.25);
        setFreezeJoint('rElbow', 1.08 + Math.abs(jolt) * 0.22, 4.25 - pulse * 0.35, 0.15 + jolt * 0.25);
        setFreezeJoint('lHand', -1.32 - Math.abs(pulse) * 0.30, 4.65 + jolt * 0.55, 0.22 + pulse * 0.32);
        setFreezeJoint('rHand', 1.32 + Math.abs(pulse) * 0.30, 4.65 - jolt * 0.55, 0.22 - pulse * 0.32);
      } else if (activeTrap === 'vacuum-breach') {
        const setFreezeJoint = (name, jx, jy, jz) => {
          const idx = JOINT_INDEX[name];
          x[idx] = jx;
          y[idx] = jy;
          z[idx] = jz;
          px[idx] = jx;
          py[idx] = jy;
          pz[idx] = jz;
        };
        const flail = Math.sin(simTime * 36) * 0.26;
        const vib = Math.sin(simTime * 62) * 0.03;
        setFreezeJoint('head', vib, 4.95, -0.18);
        setFreezeJoint('chest', vib, 4.18, -0.12);
        setFreezeJoint('lElbow', -0.95, 4.35, 0.35 + flail);
        setFreezeJoint('rElbow', 0.95, 4.35, 0.35 - flail);
        setFreezeJoint('lHand', -1.18, 4.75 + flail * 0.4, 0.68);
        setFreezeJoint('rHand', 1.18, 4.75 - flail * 0.4, 0.68);
        setFreezeJoint('lKnee', -0.34, 1.85 + Math.abs(flail) * 0.5, 0.45);
        setFreezeJoint('rKnee', 0.34, 1.85 + Math.abs(flail) * 0.5, 0.45);
      } else if (activeTrap === 'iron-maiden') {
        const setFreezeJoint = (name, jx, jy, jz) => {
          const idx = JOINT_INDEX[name];
          x[idx] = jx;
          y[idx] = jy;
          z[idx] = jz;
          px[idx] = jx;
          py[idx] = jy;
          pz[idx] = jz;
        };
        const shudder = Math.sin(simTime * 48) * 0.04;
        setFreezeJoint('head', shudder, 5.12, 0);
        setFreezeJoint('chest', shudder, 4.28, 0);
      } else if (activeTrap === 'locust-swarm') {
        const setFreezeJoint = (name, jx, jy, jz) => {
          const idx = JOINT_INDEX[name];
          x[idx] = jx;
          y[idx] = jy;
          z[idx] = jz;
          px[idx] = jx;
          py[idx] = jy;
          pz[idx] = jz;
        };
        const swat = Math.sin(simTime * 28) * 0.38;
        const jit = Math.sin(simTime * 54) * 0.03;
        setFreezeJoint('head', jit, 5.14, jit);
        setFreezeJoint('chest', jit * 0.6, 4.28, 0.04);
        setFreezeJoint('lElbow', -0.92, 4.45 + swat * 0.25, 0.45);
        setFreezeJoint('rElbow', 0.92, 4.45 - swat * 0.25, 0.45);
        setFreezeJoint('lHand', -0.35 + swat, 5.02 + Math.abs(swat) * 0.3, 0.55);
        setFreezeJoint('rHand', 0.35 + swat, 5.02 - Math.abs(swat) * 0.3, 0.55);
      } else if (activeTrap === 'hemorrhage-dart') {
        const setFreezeJoint = (name, jx, jy, jz) => {
          const idx = JOINT_INDEX[name];
          x[idx] = jx;
          y[idx] = jy;
          z[idx] = jz;
          px[idx] = jx;
          py[idx] = jy;
          pz[idx] = jz;
        };
        const p = Math.min(1, simTime / 1.35);
        const trem = 0.015 + 0.045 * p;
        const jx = Math.sin(simTime * 58) * trem;
        const jz = Math.cos(simTime * 52) * trem;
        setFreezeJoint('head', jx * 0.8, 5.10 + p * 0.06, -0.05 + jz * 0.5);
        setFreezeJoint('chest', jx * 0.5, 4.24 - p * 0.04, 0.08 + p * 0.08);
        setFreezeJoint('spine', jx * 0.3, 3.50 - p * 0.04, 0.04 + p * 0.06);
        setFreezeJoint('lShoulder', -0.68 - p * 0.14, 4.30 - p * 0.06, 0.08);
        setFreezeJoint('rShoulder', 0.68 + p * 0.14, 4.30 - p * 0.06, 0.08);
        setFreezeJoint('lElbow', -0.82 - p * 0.20, 3.85, 0.36 + p * 0.12);
        setFreezeJoint('rElbow', 0.82 + p * 0.20, 3.85, 0.36 + p * 0.12);
        setFreezeJoint('lHand', -0.28 + jx, 3.68, 0.52 + p * 0.22);
        setFreezeJoint('rHand', 0.28 - jx, 3.68, 0.52 + p * 0.22);
      } else if (activeTrap === 'sonic-shatter') {
        const explodeAt = TRAP_CUTSCENE_TIMING.SONIC_EXPLODE_AT;
        const setFreezeJoint = (name, jx, jy, jz) => {
          const idx = JOINT_INDEX[name];
          x[idx] = jx;
          y[idx] = jy;
          z[idx] = jz;
          px[idx] = jx;
          py[idx] = jy;
          pz[idx] = jz;
        };
        if (simTime < explodeAt) {
          const u = Math.min(1, simTime / explodeAt);
          const s = u * u * (3 - 2 * u);
          const trem = (0.01 + 0.032 * s);
          const jx = Math.sin(simTime * 62) * trem;
          const jz = Math.cos(simTime * 54) * trem * 0.6;
          setFreezeJoint('head', jx, 5.18, jz);
          setFreezeJoint('chest', jx * 0.45, 4.30, jz * 0.4);
          setFreezeJoint('spine', jx * 0.2, 3.55, 0);
          setFreezeJoint('lShoulder', -0.64 + jx * 0.3, 4.38 + s * 0.06, 0.04);
          setFreezeJoint('rShoulder', 0.64 + jx * 0.3, 4.38 + s * 0.06, 0.04);
          setFreezeJoint('lElbow', -0.92 + jx * 0.5, 4.72 + s * 0.14, 0.36);
          setFreezeJoint('rElbow', 0.92 + jx * 0.5, 4.72 + s * 0.14, 0.36);
          setFreezeJoint('lHand', -0.42 + jx, 4.95 + Math.sin(simTime * 48) * trem * 0.5, 0.14 + jz);
          setFreezeJoint('rHand', 0.42 + jx, 4.95 - Math.sin(simTime * 48) * trem * 0.5, 0.14 + jz);
        } else {
          const post = Math.min(1, (simTime - explodeAt) / Math.max(0.05, TRAP_CUTSCENE_TIMING.SONIC_RAGDOLL_AT - explodeAt));
          const shock = post * post * (3 - 2 * post);
          const sway = Math.sin(simTime * 36) * 0.025 * (1 - shock);
          setFreezeJoint('chest', sway, 4.28 - shock * 0.12, -shock * 0.10);
          setFreezeJoint('spine', sway * 0.5, 3.54 - shock * 0.06, -shock * 0.05);
          setFreezeJoint('lShoulder', -0.66, 4.36 - shock * 0.12, -shock * 0.04);
          setFreezeJoint('rShoulder', 0.66, 4.36 - shock * 0.12, -shock * 0.04);
          setFreezeJoint('lElbow', -0.92 - shock * 0.14, 4.72 - shock * 0.36, 0.30 - shock * 0.10);
          setFreezeJoint('rElbow', 0.92 + shock * 0.14, 4.72 - shock * 0.36, 0.30 - shock * 0.10);
          setFreezeJoint('lHand', -0.42 - shock * 0.46, 4.95 - shock * 0.52, 0.14 + shock * 0.18);
          setFreezeJoint('rHand', 0.42 + shock * 0.46, 4.95 - shock * 0.52, 0.14 + shock * 0.18);
        }
      } else {
        // Subtle shock quiver during freeze (plus staggered hook-impact flinch for chain-hooks)
        const shiver = Math.sin(simTime * 48) * 0.012;
        const flinch = activeTrap === 'chain-hooks' ? Math.sin(simTime * 21) * 0.018 : 0;
        x[JOINT_INDEX.head] = RAGDOLL_JOINTS[JOINT_INDEX.head].pos[0] + shiver + flinch;
        x[JOINT_INDEX.chest] = RAGDOLL_JOINTS[JOINT_INDEX.chest].pos[0] - shiver * 0.6 + flinch * 0.5;
        if (activeTrap === 'chain-hooks') {
          z[JOINT_INDEX.chest] = RAGDOLL_JOINTS[JOINT_INDEX.chest].pos[2] + Math.cos(simTime * 19) * 0.014;
        }
      }
      if (freezeRemaining <= 0 && pendingTrap) {
        const t = pendingTrap;
        pendingTrap = null;
        applyTrapImpulse(t);
      }
      return;
    }

    const cosY = Math.cos(worldYaw);
    const sinY = Math.sin(worldYaw);
    accumulator += clampedDt;
    while (accumulator >= SUBSTEP_DT) {
      stepSub(SUBSTEP_DT, worldOriginX, worldOriginZ, cosY, sinY, waterDepth);
      accumulator -= SUBSTEP_DT;
    }
  }

  function getJointPosition(nameOrIndex, out = null) {
    const idx = typeof nameOrIndex === 'number' ? nameOrIndex : JOINT_INDEX[nameOrIndex];
    if (out) {
      out.set(x[idx], y[idx], z[idx]);
      return out;
    }
    return { x: x[idx], y: y[idx], z: z[idx] };
  }

  reset();

  return {
    jointCount: n,
    jointIndex: JOINT_INDEX,
    x,
    y,
    z,
    radius,
    reset,
    launch,
    step,
    getJointPosition,
    isActive: () => active
  };
}
