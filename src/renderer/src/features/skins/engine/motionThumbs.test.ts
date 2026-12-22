import { describe, expect, it } from "vitest";
import { projectPoint } from "./camera";
import { CLIPS, clipSeconds, writeClip } from "./clips";
import { transformPoint, type Vec3 } from "./math";
import { thumbCamera, thumbShot } from "./motionThumbs";
import { createPose, poseToMatrices, type Pose } from "./pose";
import { POSE_PRESETS, presetShape, shapeToPose } from "./poseShape";
import { BONE, BONE_COUNT, LIMBS, outerBox } from "./rig";

const ASPECT = 1.1;
const SIDES = [-1, 1];

function furthest(pose: Pose, shot: ReturnType<typeof thumbShot>): number {
  const camera = thumbCamera(shot);
  const bones = new Float32Array(BONE_COUNT * 16);
  poseToMatrices(pose, { x: 0, y: 0, z: 0, yaw: 0.42 }, bones);

  let most = 0;
  for (const limb of LIMBS) {
    const { center, size } = outerBox(limb, "classic");
    for (const x of SIDES) {
      for (const y of SIDES) {
        for (const z of SIDES) {
          const point = [x, y, z].map(
            (side, axis) => center[axis] + (side * size[axis]) / 2,
          ) as Vec3;
          const place = projectPoint(
            camera,
            ASPECT,
            transformPoint(bones, BONE[limb] * 16, point),
          );
          most = Math.max(
            most,
            Math.abs(place.x - 0.5) * 2,
            Math.abs(place.y - 0.5) * 2,
          );
        }
      }
    }
  }

  return most;
}

describe("thumbShot", () => {
  it("keeps every animation inside its tile", () => {
    const pose = createPose();
    for (const clip of CLIPS) {
      const shot = thumbShot({ clip }, ASPECT);
      for (let step = 0; step < 60; step += 1) {
        writeClip(pose, clip, (clipSeconds(clip) * step) / 60);
        expect(furthest(pose, shot), clip).toBeLessThan(1.02);
      }
    }
  });

  it("keeps every pose inside its tile and fills it", () => {
    for (const preset of POSE_PRESETS) {
      const pose = shapeToPose(presetShape(preset));
      const most = furthest(pose, thumbShot({ pose }, ASPECT));
      expect(most, preset).toBeLessThan(1);
      expect(most, preset).toBeGreaterThan(0.7);
    }
  });
});
