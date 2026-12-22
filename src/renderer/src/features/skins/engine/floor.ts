import type { Vec3 } from "./math";
import { ORIGIN, poseToMatrices, type Pose } from "./pose";
import { BONE, BONE_COUNT, LIMBS, limbBox } from "./rig";

const SIDES = [-1, 1];

const CORNERS = LIMBS.flatMap((limb) => {
  const { center, size } = limbBox(limb, "classic");

  return SIDES.flatMap((x) =>
    SIDES.flatMap((y) =>
      SIDES.map((z) => ({
        at: BONE[limb] * 16,
        point: [x, y, z].map(
          (side, axis) => center[axis] + (side * size[axis]) / 2,
        ) as Vec3,
      })),
    ),
  );
});

const bones = new Float32Array(BONE_COUNT * 16);

export function poseFloor(pose: Pose): number {
  let lowest = Number.POSITIVE_INFINITY;

  poseToMatrices(pose, ORIGIN, bones);
  for (const { at, point } of CORNERS) {
    lowest = Math.min(
      lowest,
      bones[at + 1] * point[0] +
        bones[at + 5] * point[1] +
        bones[at + 9] * point[2] +
        bones[at + 13],
    );
  }

  return lowest;
}
