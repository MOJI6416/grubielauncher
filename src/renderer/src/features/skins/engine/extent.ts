import { transformPoint, type Vec3 } from "./math";
import { ORIGIN, poseToMatrices, type Pose } from "./pose";
import { BONE, BONE_COUNT, LIMBS, outerBox } from "./rig";

export interface Extent {
  halfWidth: number;
  halfHeight: number;
}

const CORNERS = [-1, 1].flatMap((x) =>
  [-1, 1].flatMap((y) => [-1, 1].map((z): Vec3 => [x, y, z])),
);

export function poseExtent(pose: Pose): Extent {
  const bones = new Float32Array(BONE_COUNT * 16);
  poseToMatrices(pose, ORIGIN, bones);
  let halfWidth = 0;
  let halfHeight = 0;

  for (const limb of LIMBS) {
    const { bone, center, size } = outerBox(limb, "classic");
    for (const corner of CORNERS) {
      const [x, y] = transformPoint(
        bones,
        BONE[bone] * 16,
        corner.map(
          (side, axis) => center[axis] + (side * size[axis]) / 2,
        ) as Vec3,
      );
      halfWidth = Math.max(halfWidth, Math.abs(x));
      halfHeight = Math.max(halfHeight, Math.abs(y));
    }
  }

  return { halfWidth, halfHeight };
}
