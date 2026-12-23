import { ROOM_SIZE_FEET } from '../lattice.mjs';
import { INTERIOR_HALF, ROOM_HALF } from './movement.mjs';

export const BOOT_PICKUP_RADIUS = 2.6;
export const WARM_PROBE_CHARGES = 3;
export const WALL_KNOCK_NOISE = 0.64;
export const BOOT_IMPACT_NOISE_SCALE = 0.12;
export const BOOT_DESTROYING_TRAPS = new Set(['flamethrower', 'acid-spray', 'laser-grid', 'ferrofluid-orb']);

export function computeBootImpactNoise(impactSpeed, hitDoor = false) {
  const spd = Number.isFinite(impactSpeed) && impactSpeed > 0 ? impactSpeed : 0;
  return Math.min(1, Math.max(0, spd * BOOT_IMPACT_NOISE_SCALE + (hitDoor ? 0.24 : 0)));
}

/** Classify metallic bulkhead knock echo decay and adjacent sound-trap baiting. */
export function classifyWallKnockEcho({
  isVoid = false,
  isDockedBridge = false,
  adjacentTrapped = false,
  adjacentSensorType = null,
  doorOpen = false
} = {}, out = null) {
  const res = out ?? {};
  if (isDockedBridge) {
    res.surface = 'bridge';
    res.decaySec = 0.72;
    res.resonance = 0.85;
    res.notice = 'Deep hollow bridge hull resonance behind bulkhead';
  } else if (isVoid) {
    res.surface = 'void';
    res.decaySec = 1.45;
    res.resonance = 0.25;
    res.notice = 'Hollow metallic clang — long echo into open void';
  } else {
    res.surface = 'chamber';
    res.decaySec = 0.42;
    res.resonance = 0.60;
    res.notice = 'Damped double-wall thud — chamber beyond bulkhead';
  }
  res.alertsAdjacentSoundTrap = Boolean(doorOpen && !isVoid && adjacentTrapped && adjacentSensorType === 'sound');
  return res;
}

export function stepBootPhysics(boot, dtSec, openDoorCtx = null, out = null) {
  const res = out ?? { bounced: false, impactSpeed: 0, hitDoor: false, enteredAdjacent: false, expired: false };
  res.bounced = false;
  res.impactSpeed = 0;
  res.hitDoor = false;
  res.enteredAdjacent = false;
  res.expired = false;

  if (!boot?.active || dtSec <= 0) return res;
  const r = 0.22;
  const wallLimit = INTERIOR_HALF - r;
  const adjLimit = ROOM_SIZE_FEET + INTERIOR_HALF - r;
  const doorBPlane = ROOM_HALF + 0.55 - r;
  const subSteps = dtSec > 0.02 ? 2 : 1;
  const subDt = dtSec / subSteps;

  boot.age += dtSec;

  for (let s = 0; s < subSteps; s++) {
    boot.vy -= 32.2 * subDt;
    boot.x += boot.vx * subDt;
    boot.y += boot.vy * subDt;
    boot.z += boot.vz * subDt;
    boot.rx += boot.wx * subDt;
    boot.ry += boot.wy * subDt;
    boot.rz += boot.wz * subDt;

    const hasCtx = Boolean(openDoorCtx && openDoorCtx.doorAOpen);
    const isVertical = Boolean(hasCtx && Math.abs(openDoorCtx.dirY || 0) > 0.5);
    let inChute = false;
    let inVoidDrop = false;
    let inAdj = false;

    if (hasCtx && !isVertical) {
      const along = boot.x * openDoorCtx.dirX + boot.z * openDoorCtx.dirZ;
      const lat = boot.x * openDoorCtx.dirZ - boot.z * openDoorCtx.dirX;
      const inApY = Math.abs(boot.y) <= 1.32;
      const inApLat = Math.abs(lat) <= 1.32;

      if (along > wallLimit) {
        if (openDoorCtx.isVoid && (along > INTERIOR_HALF + 0.75 || (inApY && inApLat))) {
          inVoidDrop = true;
          const farVoidLimit = INTERIOR_HALF + ROOM_SIZE_FEET - r;
          if (along > farVoidLimit) {
            boot.x -= openDoorCtx.dirX * (along - farVoidLimit);
            boot.z -= openDoorCtx.dirZ * (along - farVoidLimit);
            const vAlong = boot.vx * openDoorCtx.dirX + boot.vz * openDoorCtx.dirZ;
            if (vAlong > 0) {
              boot.vx -= openDoorCtx.dirX * vAlong * 1.36;
              boot.vz -= openDoorCtx.dirZ * vAlong * 1.36;
              if (vAlong > 1.0) {
                res.bounced = true;
                if (vAlong > res.impactSpeed) res.impactSpeed = vAlong;
              }
            }
          }
          if (boot.y < -28) {
            res.expired = true;
            boot.active = false;
            return res;
          }
        } else if (openDoorCtx.doorBOpen && !openDoorCtx.isVoid && along > ROOM_HALF + 0.75) {
          inAdj = true;
          res.enteredAdjacent = true;
          if (along > adjLimit) {
            const vAlong = boot.vx * openDoorCtx.dirX + boot.vz * openDoorCtx.dirZ;
            boot.x -= openDoorCtx.dirX * (along - adjLimit);
            boot.z -= openDoorCtx.dirZ * (along - adjLimit);
            if (vAlong > 0) {
              const spd = vAlong;
              boot.vx -= openDoorCtx.dirX * vAlong * 1.36;
              boot.vz -= openDoorCtx.dirZ * vAlong * 1.36;
              if (spd > 1.0) {
                res.bounced = true;
                if (spd > res.impactSpeed) res.impactSpeed = spd;
              }
            }
          }
          if (Math.abs(lat) > wallLimit) {
            const clampedLat = lat < 0 ? -wallLimit : wallLimit;
            const dLat = clampedLat - lat;
            boot.x += openDoorCtx.dirZ * dLat;
            boot.z -= openDoorCtx.dirX * dLat;
            const vLat = boot.vx * openDoorCtx.dirZ - boot.vz * openDoorCtx.dirX;
            if ((lat > 0 && vLat > 0) || (lat < 0 && vLat < 0)) {
              const spd = Math.abs(vLat);
              boot.vx -= openDoorCtx.dirZ * vLat * 1.36;
              boot.vz += openDoorCtx.dirX * vLat * 1.36;
              if (spd > 1.0) {
                res.bounced = true;
                if (spd > res.impactSpeed) res.impactSpeed = spd;
              }
            }
          }
        } else if (inApY && inApLat) {
          inChute = true;
          if (!openDoorCtx.doorBOpen && !openDoorCtx.isVoid && along > doorBPlane) {
            boot.x -= openDoorCtx.dirX * (along - doorBPlane);
            boot.z -= openDoorCtx.dirZ * (along - doorBPlane);
            const vAlong = boot.vx * openDoorCtx.dirX + boot.vz * openDoorCtx.dirZ;
            if (vAlong > 0) {
              boot.vx -= openDoorCtx.dirX * vAlong * 1.42;
              boot.vz -= openDoorCtx.dirZ * vAlong * 1.42;
              res.bounced = true;
              res.hitDoor = true;
              if (vAlong > res.impactSpeed) res.impactSpeed = vAlong;
            }
          }
        } else {
          // Hit primary wall outside open Door A frame
          boot.x -= openDoorCtx.dirX * (along - wallLimit);
          boot.z -= openDoorCtx.dirZ * (along - wallLimit);
          const vAlong = boot.vx * openDoorCtx.dirX + boot.vz * openDoorCtx.dirZ;
          if (vAlong > 0) {
            boot.vx -= openDoorCtx.dirX * vAlong * 1.36;
            boot.vz -= openDoorCtx.dirZ * vAlong * 1.36;
            if (vAlong > 1.0) {
              res.bounced = true;
              if (vAlong > res.impactSpeed) res.impactSpeed = vAlong;
            }
          }
        }
      }
    } else if (isVertical) {
      const dirY = Math.sign(openDoorCtx.dirY);
      const alongY = boot.y * dirY;
      const inApXZ = Math.abs(boot.x) <= 1.38 && Math.abs(boot.z) <= 1.38;

      if (alongY > wallLimit) {
        if (openDoorCtx.isVoid && (alongY > INTERIOR_HALF + 0.75 || inApXZ)) {
          inVoidDrop = true;
          if (boot.y < -28 || boot.y > 28) {
            res.expired = true;
            boot.active = false;
            return res;
          }
        } else if (openDoorCtx.doorBOpen && !openDoorCtx.isVoid && alongY > ROOM_HALF + 0.75) {
          inAdj = true;
          res.enteredAdjacent = true;
          if (boot.x < -wallLimit) {
            boot.x = -wallLimit;
            if (boot.vx < 0) {
              if (-boot.vx > 1.0) { res.bounced = true; if (-boot.vx > res.impactSpeed) res.impactSpeed = -boot.vx; }
              boot.vx = -boot.vx * 0.36;
            }
          } else if (boot.x > wallLimit) {
            boot.x = wallLimit;
            if (boot.vx > 0) {
              if (boot.vx > 1.0) { res.bounced = true; if (boot.vx > res.impactSpeed) res.impactSpeed = boot.vx; }
              boot.vx = -boot.vx * 0.36;
            }
          }
          if (boot.z < -wallLimit) {
            boot.z = -wallLimit;
            if (boot.vz < 0) {
              if (-boot.vz > 1.0) { res.bounced = true; if (-boot.vz > res.impactSpeed) res.impactSpeed = -boot.vz; }
              boot.vz = -boot.vz * 0.36;
            }
          } else if (boot.z > wallLimit) {
            boot.z = wallLimit;
            if (boot.vz > 0) {
              if (boot.vz > 1.0) { res.bounced = true; if (boot.vz > res.impactSpeed) res.impactSpeed = boot.vz; }
              boot.vz = -boot.vz * 0.36;
            }
          }
          const adjCenterY = dirY * ROOM_SIZE_FEET;
          const adjFloorY = adjCenterY - INTERIOR_HALF + r;
          const adjCeilY = adjCenterY + INTERIOR_HALF - r;
          if (dirY < 0) {
            if (boot.y <= adjFloorY) {
              boot.y = adjFloorY;
              if (boot.vy < 0) {
                const spd = -boot.vy;
                boot.vy = spd > 1.8 ? spd * 0.34 : 0;
                boot.vx *= 0.70;
                boot.vz *= 0.70;
                boot.wx *= 0.55;
                boot.wy *= 0.55;
                boot.wz *= 0.55;
                if (spd > 1.2) { res.bounced = true; if (spd > res.impactSpeed) res.impactSpeed = spd; }
              } else {
                boot.vx *= 0.90;
                boot.vz *= 0.90;
              }
            } else if (!inApXZ && boot.y > adjCeilY) {
              boot.y = adjCeilY;
              if (boot.vy > 0) boot.vy = -boot.vy * 0.34;
            }
          } else if (boot.y >= adjCeilY) {
            boot.y = adjCeilY;
            if (boot.vy > 0) {
              const spd = boot.vy;
              boot.vy = -spd * 0.34;
              if (spd > 1.2) { res.bounced = true; if (spd > res.impactSpeed) res.impactSpeed = spd; }
            }
          } else if (!inApXZ && boot.y <= adjFloorY) {
            boot.y = adjFloorY;
            if (boot.vy < 0) {
              const spd = -boot.vy;
              boot.vy = spd > 1.8 ? spd * 0.34 : 0;
              boot.vx *= 0.70;
              boot.vz *= 0.70;
              boot.wx *= 0.55;
              boot.wy *= 0.55;
              boot.wz *= 0.55;
              if (spd > 1.2) { res.bounced = true; if (spd > res.impactSpeed) res.impactSpeed = spd; }
            }
          }
        } else if (inApXZ) {
          inChute = true;
          if (boot.x < -1.35) {
            boot.x = -1.35;
            if (boot.vx < 0) boot.vx = -boot.vx * 0.35;
          } else if (boot.x > 1.35) {
            boot.x = 1.35;
            if (boot.vx > 0) boot.vx = -boot.vx * 0.35;
          }
          if (boot.z < -1.35) {
            boot.z = -1.35;
            if (boot.vz < 0) boot.vz = -boot.vz * 0.35;
          } else if (boot.z > 1.35) {
            boot.z = 1.35;
            if (boot.vz > 0) boot.vz = -boot.vz * 0.35;
          }
          if (!openDoorCtx.doorBOpen && !openDoorCtx.isVoid && alongY > doorBPlane) {
            boot.y = dirY * doorBPlane;
            const vAlong = boot.vy * dirY;
            if (vAlong > 0) {
              boot.vy -= dirY * vAlong * 1.42;
              boot.vx *= 0.72;
              boot.vz *= 0.72;
              boot.wx *= 0.6;
              boot.wz *= 0.6;
              res.bounced = true;
              res.hitDoor = true;
              if (vAlong > res.impactSpeed) res.impactSpeed = vAlong;
            }
          }
        }
      }
    }

    if (!inVoidDrop && !inChute && !inAdj) {
      if (boot.x < -wallLimit) {
        boot.x = -wallLimit;
        if (boot.vx < 0) {
          if (-boot.vx > 1.0) { res.bounced = true; if (-boot.vx > res.impactSpeed) res.impactSpeed = -boot.vx; }
          boot.vx = -boot.vx * 0.36;
        }
      } else if (boot.x > wallLimit) {
        boot.x = wallLimit;
        if (boot.vx > 0) {
          if (boot.vx > 1.0) { res.bounced = true; if (boot.vx > res.impactSpeed) res.impactSpeed = boot.vx; }
          boot.vx = -boot.vx * 0.36;
        }
      }
      if (boot.z < -wallLimit) {
        boot.z = -wallLimit;
        if (boot.vz < 0) {
          if (-boot.vz > 1.0) { res.bounced = true; if (-boot.vz > res.impactSpeed) res.impactSpeed = -boot.vz; }
          boot.vz = -boot.vz * 0.36;
        }
      } else if (boot.z > wallLimit) {
        boot.z = wallLimit;
        if (boot.vz > 0) {
          if (boot.vz > 1.0) { res.bounced = true; if (boot.vz > res.impactSpeed) res.impactSpeed = boot.vz; }
          boot.vz = -boot.vz * 0.36;
        }
      }
    }

    // Floor & ceiling collisions
    if (inChute && !isVertical) {
      if (boot.y < -1.35) {
        boot.y = -1.35;
        if (boot.vy < 0) {
          const spd = -boot.vy;
          boot.vy = spd > 1.5 ? spd * 0.32 : 0;
          boot.vx *= 0.72;
          boot.vz *= 0.72;
          boot.wx *= 0.6;
          boot.wz *= 0.6;
          if (spd > 1.2) { res.bounced = true; if (spd > res.impactSpeed) res.impactSpeed = spd; }
        }
      } else if (boot.y > 1.35) {
        boot.y = 1.35;
        if (boot.vy > 0) boot.vy = -boot.vy * 0.32;
      }
    } else if (!inVoidDrop && !(isVertical && (inChute || inAdj))) {
      const floorY = -INTERIOR_HALF + r;
      const ceilY = INTERIOR_HALF - r;
      if (boot.y <= floorY) {
        boot.y = floorY;
        if (boot.vy < 0) {
          const spd = -boot.vy;
          boot.vy = spd > 1.8 ? spd * 0.34 : 0;
          boot.vx *= 0.70;
          boot.vz *= 0.70;
          boot.wx *= 0.55;
          boot.wy *= 0.55;
          boot.wz *= 0.55;
          if (spd > 1.2) {
            res.bounced = true;
            if (spd > res.impactSpeed) res.impactSpeed = spd;
          }
        } else {
          boot.vx *= 0.90;
          boot.vz *= 0.90;
        }
      } else if (boot.y > ceilY) {
        boot.y = ceilY;
        if (boot.vy > 0) boot.vy = -boot.vy * 0.34;
      }
    }
  }

  if (boot.age > 7.0) {
    boot.active = false;
    res.expired = true;
  }
  return res;
}

export function doesBootTriggerTrap(sensorType, { bounced = false, impactSpeed = 0, warm = false } = {}) {
  if (sensorType === 'motion') return true;
  if (sensorType === 'sound') return Boolean(bounced && impactSpeed >= 2.2);
  if (sensorType === 'thermal') return Boolean(warm);
  return false;
}

export function createWarmProbeInventory(maxCharges = WARM_PROBE_CHARGES) {
  const cap = Number.isInteger(maxCharges) && maxCharges > 0 ? maxCharges : WARM_PROBE_CHARGES;
  let charges = cap;

  function remaining() {
    return charges;
  }

  function max() {
    return cap;
  }

  function consume() {
    if (charges <= 0) return false;
    charges -= 1;
    return true;
  }

  function reset() {
    charges = cap;
  }

  function snapshot() {
    return { remaining: charges, max: cap };
  }

  return { remaining, max, consume, reset, snapshot };
}

export function doesTrapDestroyBoot(trapType) {
  return BOOT_DESTROYING_TRAPS.has(trapType);
}

export function resolveFootstepBarefoot(carriedBoots, stepIndex = 0) {
  if (!Number.isFinite(carriedBoots) || carriedBoots <= 0) return true;
  if (carriedBoots >= 2) return false;
  return (Math.abs(Math.floor(Number.isFinite(stepIndex) ? stepIndex : 0)) % 2) === 1;
}

export function createBootInventory() {
  const slots = {
    left: { status: 'carried', floor: null },
    right: { status: 'carried', floor: null }
  };

  function reset() {
    slots.left = { status: 'carried', floor: null };
    slots.right = { status: 'carried', floor: null };
  }

  function carriedCount() {
    return Number(slots.left.status === 'carried') + Number(slots.right.status === 'carried');
  }

  function nextThrowableSlot() {
    if (slots.right.status === 'carried') return 'right';
    if (slots.left.status === 'carried') return 'left';
    return null;
  }

  function consumeThrow() {
    const slot = nextThrowableSlot();
    if (!slot) return null;
    slots[slot].status = 'thrown';
    slots[slot].floor = null;
    return slot;
  }

  function landOnFloor(slot, placement) {
    if (!slots[slot] || !placement || !Array.isArray(placement.room)) return false;
    slots[slot].status = 'floor';
    slots[slot].floor = {
      room: [...placement.room],
      x: placement.x,
      y: placement.y,
      z: placement.z,
      rx: placement.rx ?? 0,
      ry: placement.ry ?? 0,
      rz: placement.rz ?? 0
    };
    return true;
  }

  function loseBoot(slot) {
    if (!slots[slot]) return false;
    slots[slot].status = 'lost';
    slots[slot].floor = null;
    return true;
  }

  function sameRoom(a, b) {
    return Array.isArray(a) && Array.isArray(b) && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  }

  function getFloorBootInRoom(room) {
    for (const slot of ['right', 'left']) {
      const entry = slots[slot];
      if (entry.status === 'floor' && entry.floor && sameRoom(entry.floor.room, room)) {
        return { slot, ...entry.floor };
      }
    }
    return null;
  }

  function findPickupInRoom(room, px, pz, radius = BOOT_PICKUP_RADIUS) {
    for (const slot of ['right', 'left']) {
      const entry = slots[slot];
      if (entry.status === 'floor' && entry.floor && sameRoom(entry.floor.room, room)) {
        if (Math.hypot(px - entry.floor.x, pz - entry.floor.z) <= radius) {
          return slot;
        }
      }
    }
    return null;
  }

  function pickupBoot(slot) {
    if (!slots[slot]) return false;
    if (slots[slot].status !== 'floor' && slots[slot].status !== 'thrown') return false;
    slots[slot].status = 'carried';
    slots[slot].floor = null;
    return true;
  }

  function snapshot() {
    let floorCount = 0;
    let lostCount = 0;
    for (const slot of ['left', 'right']) {
      if (slots[slot].status === 'floor') floorCount += 1;
      else if (slots[slot].status === 'lost') lostCount += 1;
    }
    return {
      left: slots.left.status,
      right: slots.right.status,
      carried: carriedCount(),
      floorCount,
      lostCount
    };
  }

  return {
    reset,
    carriedCount,
    nextThrowableSlot,
    consumeThrow,
    landOnFloor,
    loseBoot,
    getFloorBootInRoom,
    findPickupInRoom,
    pickupBoot,
    snapshot
  };
}
