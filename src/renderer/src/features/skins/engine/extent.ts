import { clipSeconds, writeClip, type ClipName } from "./clips";
import { transformPoint, type Vec3 } from "./math";
import { ORIGIN, createPose, poseToMatrices, type Pose } from "./pose";
import { BONE, BONE_COUNT, LIMBS, outerBox, type BoxShape } from "./rig";

export interface Extent {
  halfWidth: number;
  halfHeight: number;
}

export interface ClipExtent extends Extent {
  headTop: number;
}

const FRONT_PLANE = 4.5;
const EYE_DISTANCE = 44;
const SAMPLE_SECONDS = 0.05;

const SIDES = [-1, 1];

interface Corner {
  at: number;
  point: Vec3;
  isHead: boolean;
}

const SKIN_CORNERS = LIMBS.flatMap((limb) =>
  cornersOf(outerBox(limb, "classic")),
);

function cornersOf({ bone, center, size }: BoxShape): Corner[] {
  return SIDES.flatMap((x) =>
    SIDES.flatMap((y) =>
      SIDES.map((z) => ({
        at: BONE[bone] * 16,
        point: [x, y, z].map(
          (side, axis) => center[axis] + (side * size[axis]) / 2,
        ) as Vec3,
        isHead: bone === "head",
      })),
    ),
  );
}

export function poseExtent(pose: Pose): Extent {
  const bones = new Float32Array(BONE_COUNT * 16);
  poseToMatrices(pose, ORIGIN, bones);
  let halfWidth = 0;
  let halfHeight = 0;

  for (const { at, point } of SKIN_CORNERS) {
    const [x, y] = transformPoint(bones, at, point);
    halfWidth = Math.max(halfWidth, Math.abs(x));
    halfHeight = Math.max(halfHeight, Math.abs(y));
  }

  return { halfWidth, halfHeight };
}

const measured = new Map<ClipName, ClipExtent>();

export function clipExtent(clip: ClipName): ClipExtent {
  const known = measured.get(clip);
  if (known) return known;

  const pose = createPose();
  const bones = new Float32Array(BONE_COUNT * 16);
  const seconds = clipSeconds(clip);
  const count = Math.ceil(seconds / SAMPLE_SECONDS);
  const extent: ClipExtent = { halfWidth: 0, halfHeight: 0, headTop: 0 };

  for (let index = 0; index < count; index += 1) {
    writeClip(pose, clip, (index / count) * seconds);
    poseToMatrices(pose, ORIGIN, bones);
    for (const { at, point, isHead } of SKIN_CORNERS) {
      const [x, y, z] = transformPoint(bones, at, point);
      const radius = Math.hypot(x, z);
      const reach = EYE_DISTANCE - FRONT_PLANE;
      extent.halfWidth = Math.max(
        extent.halfWidth,
        (radius * reach) / Math.sqrt(EYE_DISTANCE ** 2 - radius ** 2),
      );
      extent.halfHeight = Math.max(
        extent.halfHeight,
        (Math.abs(y) * reach) / (EYE_DISTANCE - radius),
      );
      if (isHead) extent.headTop = Math.max(extent.headTop, y);
    }
  }
  measured.set(clip, extent);

  return extent;
}
