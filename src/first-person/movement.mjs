import { INTERIOR_SIZE_FEET, ROOM_SIZE_FEET, worldAxis } from '../lattice.mjs';

export const EYE_HEIGHT_FEET = 5.25;
export const CROUCH_HEIGHT_FEET = 3.25;
export const CRAWL_HEIGHT_FEET = 1.65;
export const WALL_CLEARANCE_FEET = 1;
export const WALK_SPEED_FEET_PER_SECOND = 3;
export const CLIMB_SPEED_FEET_PER_SECOND = 5.2;
export const RUN_SPEED_MULTIPLIER = 1.85;
export const HATCH_PASS_LATERAL_LIMIT = 1.15;
export const ROOM_HALF = ROOM_SIZE_FEET / 2;
export const INTERIOR_HALF = INTERIOR_SIZE_FEET / 2;
export const DUCT_ENTRY_ALONG = INTERIOR_HALF - 0.85;
export const LADDER_ZONE_ALONG = INTERIOR_HALF - 2.6;
export const PEEK_MAX_ALONG = INTERIOR_HALF - 0.55;
export const DEATH_STAGE_BOUND = INTERIOR_HALF - 3.6;
export const THRESHOLD_EYE_Y = -0.30;
export const FLOOR_EYE_Y = EYE_HEIGHT_FEET - INTERIOR_HALF;
export const CROUCH_EYE_Y = CROUCH_HEIGHT_FEET - INTERIOR_HALF;
export const CRAWL_EYE_Y = CRAWL_HEIGHT_FEET - INTERIOR_HALF;
export const GAMEPAD_DEADZONE = 0.2;
export const OPEN_MS = 2300;
export const ENTER_MS = 3000;
export const ABORT_MS = 1350;
export const DOOR_CLOSE_MS = 850;
export const DOOR_OPEN_ANGLE = 1.72;
export const FLOOR_FALL_RADIUS = 1.25;
export const WALL_RUNG_CHANNEL_OFFSET = INTERIOR_SIZE_FEET / 6;
export const WALL_RUNG_STANDOFF = INTERIOR_HALF - 1.05;

export function applyDeadzone(value, deadzone = GAMEPAD_DEADZONE) {
  if (!Number.isFinite(value) || Math.abs(value) <= deadzone) return 0;
  const sign = value < 0 ? -1 : 1;
  return sign * Math.min(1, (Math.abs(value) - deadzone) / (1 - deadzone));
}

export function computeThumbstickAxes(dx, dy, maxRadius = 42, deadzone = 0.16, out = null) {
  const res = out ?? { x: 0, y: 0, knobX: 0, knobY: 0 };
  const radius = Number.isFinite(maxRadius) && maxRadius > 0 ? maxRadius : 42;
  const dz = Number.isFinite(deadzone) && deadzone >= 0 && deadzone < 0.99 ? deadzone : 0.16;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    res.x = 0;
    res.y = 0;
    res.knobX = 0;
    res.knobY = 0;
    return res;
  }
  const dist = Math.hypot(dx, dy);
  const norm = Math.min(1, dist / radius);
  if (norm <= dz || dist <= 1e-6) {
    res.x = 0;
    res.y = 0;
    res.knobX = 0;
    res.knobY = 0;
    return res;
  }
  const scaled = (norm - dz) / (1 - dz);
  const ux = dx / dist;
  const uy = dy / dist;
  const clampedDist = Math.min(dist, radius);
  res.x = ux * scaled + 0;
  res.y = -uy * scaled + 0;
  res.knobX = ux * clampedDist + 0;
  res.knobY = uy * clampedDist + 0;
  return res;
}

export function postureEyeY(posture) {
  if (posture === 'crawl') return CRAWL_EYE_Y;
  if (posture === 'crouch') return CROUCH_EYE_Y;
  return FLOOR_EYE_Y;
}

export function postureSpeedScale(posture) {
  if (posture === 'crawl') return 0.38;
  if (posture === 'crouch') return 0.62;
  return 1.0;
}

export function effectiveSpeedScale(posture, running = false) {
  if (running && posture === 'stand') return RUN_SPEED_MULTIPLIER;
  return postureSpeedScale(posture);
}

export function canPassHatchAperture(posture, doorAOpen, doorBOpen, lateralOffset = 0) {
  return Boolean(
    doorAOpen
    && doorBOpen
    && (posture === 'crouch' || posture === 'crawl')
    && Math.abs(lateralOffset) <= HATCH_PASS_LATERAL_LIMIT
  );
}

export function resolveEyeTargetY(posture, doorAOpen = false, along = 0, lateralOffset = 0) {
  if (doorAOpen && along > DUCT_ENTRY_ALONG) return THRESHOLD_EYE_Y;
  if (
    doorAOpen
    && (posture === 'crouch' || posture === 'crawl')
    && along >= LADDER_ZONE_ALONG
    && Math.abs(lateralOffset) <= 1.35
  ) {
    return THRESHOLD_EYE_Y;
  }
  return postureEyeY(posture);
}

export function stepVerticalClimb(y, dirY, inputUpDown, dtSec, doorBOpen, isVoid = false) {
  const nextY = y + inputUpDown * CLIMB_SPEED_FEET_PER_SECOND * dtSec;
  if (dirY > 0) {
    if (nextY <= FLOOR_EYE_Y && inputUpDown < 0) {
      return { y: FLOOR_EYE_Y, committed: false, dismounted: true };
    }
    const maxY = (doorBOpen && !isVoid) ? ROOM_HALF + 2.4 : INTERIOR_HALF - 0.15;
    const clampedY = Math.max(FLOOR_EYE_Y, Math.min(maxY, nextY));
    return {
      y: clampedY,
      committed: Boolean(doorBOpen && !isVoid && clampedY >= ROOM_HALF + 1.85),
      dismounted: false
    };
  }
  if (nextY >= FLOOR_EYE_Y && inputUpDown > 0) {
    return { y: FLOOR_EYE_Y, committed: false, dismounted: true };
  }
  const minY = (doorBOpen && !isVoid) ? -(ROOM_HALF + 2.4) : -(INTERIOR_HALF + 0.15);
  const clampedY = Math.min(FLOOR_EYE_Y, Math.max(minY, nextY));
  return {
    y: clampedY,
    committed: Boolean(doorBOpen && !isVoid && clampedY <= -(ROOM_HALF + 1.85)),
    dismounted: false
  };
}

export function resolvePostureTap(current) {
  return current === 'stand' ? 'crouch' : 'stand';
}

export function resolvePostureHold(current) {
  return current === 'crawl' ? 'stand' : 'crawl';
}

/** Pick the nearest embedded wall grout rung column on any of the 4 chamber side walls. */
export function pickNearestWallRungAnchor(x, z) {
  const px = Number.isFinite(x) ? x : 0;
  const pz = Number.isFinite(z) ? z : 0;
  let bestX = 0;
  let bestZ = -WALL_RUNG_STANDOFF;
  let bestDistSq = Infinity;
  for (const wallSign of [-1, 1]) {
    for (const colSign of [-1, 1]) {
      const col = colSign * WALL_RUNG_CHANNEL_OFFSET;
      const wall = wallSign * WALL_RUNG_STANDOFF;
      // Side walls along +/- Z
      const dZ = (px - col) * (px - col) + (pz - wall) * (pz - wall);
      if (dZ < bestDistSq) {
        bestDistSq = dZ;
        bestX = col;
        bestZ = wall;
      }
      // Side walls along +/- X
      const dX = (px - wall) * (px - wall) + (pz - col) * (pz - col);
      if (dX < bestDistSq) {
        bestDistSq = dX;
        bestX = wall;
        bestZ = col;
      }
    }
  }
  return { x: bestX, z: bestZ };
}

/** Follow wall rungs up to ceiling height, then traverse ceiling grout rungs to the center hatch. */
export function computeCeilingClimbPosition(y, anchorX, anchorZ, out = null) {
  const res = out ?? {};
  const ceilStart = INTERIOR_HALF - 2.2;
  const ceilEnd = INTERIOR_HALF - 0.35;
  if (y <= ceilStart) {
    res.x = anchorX;
    res.z = anchorZ;
    return res;
  }
  if (y >= ceilEnd) {
    res.x = 0;
    res.z = 0;
    return res;
  }
  const u = (y - ceilStart) / (ceilEnd - ceilStart);
  const s = u * u * (3 - 2 * u);
  res.x = anchorX * (1 - s);
  res.z = anchorZ * (1 - s);
  return res;
}

/** Integrate vertical freefall down an open floor hatch toward lower room floor or shell void. */
export function stepPlayerFloorFall(y, vy, dtSec, targetY, isVoid = false, out = null) {
  const dt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;
  const nextVy = vy - 32.2 * dt;
  const nextY = y + nextVy * dt;
  const res = out ?? {};
  if (!isVoid && nextY <= targetY) {
    res.y = targetY;
    res.vy = nextVy;
    res.landed = true;
    res.voidLost = false;
  } else if (isVoid && nextY <= targetY) {
    res.y = targetY;
    res.vy = nextVy;
    res.landed = false;
    res.voidLost = true;
  } else {
    res.y = nextY;
    res.vy = nextVy;
    res.landed = false;
    res.voidLost = false;
  }
  return res;
}

export function hatchFacePosition(hatchIndex, dist = INTERIOR_HALF, out = null) {
  const res = out ?? { x: 0, y: 0, z: 0 };
  const idx = Number.isInteger(hatchIndex) && hatchIndex >= 0 && hatchIndex <= 5 ? hatchIndex : 0;
  const axis = worldAxis(Math.floor(idx / 2));
  const sign = idx % 2 ? 1 : -1;
  res.x = axis === 0 ? sign * dist : 0;
  res.y = axis === 1 ? sign * dist : 0;
  res.z = axis === 2 ? sign * dist : 0;
  return res;
}
