import assert from 'node:assert/strict';
import test from 'node:test';
import { INTERIOR_SIZE_FEET, TRAP_TYPES } from '../src/lattice.mjs';
import { RAGDOLL_BONES, RAGDOLL_JOINTS, createRagdollSkeleton } from '../src/ragdoll.mjs';

const HALF = INTERIOR_SIZE_FEET / 2;

test('ragdoll skeleton keeps all joints above floor and inside walls across all traps', () => {
  const ragdoll = createRagdollSkeleton();
  const originX = 3.2;
  const originZ = -3.1;
  const yaw = 0.55;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);

  for (const trapType of TRAP_TYPES) {
    ragdoll.launch(trapType);
    for (let step = 0; step < 180; step++) {
      ragdoll.step(1 / 60, originX, originZ, yaw);
      for (let i = 0; i < ragdoll.jointCount; i++) {
        const lx = ragdoll.x[i];
        const ly = ragdoll.y[i];
        const lz = ragdoll.z[i];
        const r = ragdoll.radius[i];
        assert.ok(Number.isFinite(lx) && Number.isFinite(ly) && Number.isFinite(lz), 'joint coordinates must stay finite');
        assert.ok(ly >= r - 1e-4, `${RAGDOLL_JOINTS[i].name} clipped floor (${ly} < ${r}) in ${trapType}`);
        const wx = originX + lx * cosY + lz * sinY;
        const wz = originZ - lx * sinY + lz * cosY;
        assert.ok(Math.abs(wx) <= HALF + 1e-3 && Math.abs(wz) <= HALF + 1e-3, `joint exceeded chamber wall in ${trapType}`);
      }
    }

    const pelvisY = ragdoll.getJointPosition('pelvis').y;
    const headY = ragdoll.getJointPosition('head').y;
    assert.ok(pelvisY < 0.9, `expected collapsed pelvis < 0.9 ft in ${trapType}, got ${pelvisY}`);
    assert.ok(headY < 1.2, `expected collapsed head < 1.2 ft in ${trapType}, got ${headY}`);

    // Bone lengths should remain rigid within 4% tolerance
    for (const [nameA, nameB] of RAGDOLL_BONES) {
      const iA = ragdoll.jointIndex[nameA];
      const iB = ragdoll.jointIndex[nameB];
      const [ax, ay, az] = RAGDOLL_JOINTS[iA].pos;
      const [bx, by, bz] = RAGDOLL_JOINTS[iB].pos;
      const rest = Math.hypot(bx - ax, by - ay, bz - az);
      const pA = ragdoll.getJointPosition(iA);
      const pB = ragdoll.getJointPosition(iB);
      const actual = Math.hypot(pB.x - pA.x, pB.y - pA.y, pB.z - pA.z);
      assert.ok(
        Math.abs(actual - rest) <= rest * 0.04,
        `bone ${nameA}-${nameB} stretched beyond 4% (${actual.toFixed(3)} vs ${rest.toFixed(3)}) in ${trapType}`
      );
    }
  }
});
