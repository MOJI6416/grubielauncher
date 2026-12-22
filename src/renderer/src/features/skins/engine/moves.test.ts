import { describe, expect, it } from "vitest";
import { Animator } from "./animator";
import {
  CLIPS,
  clipMoment,
  clipSeconds,
  isMove,
  writeClip,
  type ClipName,
} from "./clips";
import { poseFloor } from "./floor";
import { transformPoint, type Vec3 } from "./math";
import { ORIGIN, createPose, poseToMatrices, type Pose } from "./pose";
import { BONE, BONE_COUNT, LIMBS, outerBox } from "./rig";

const MOVES = CLIPS.filter(isMove);
const GROUND = -16;
const FRAME = 1 / 60;
const SIDES = [-1, 1];

const BODY = LIMBS.flatMap((limb) => {
  const { center, size } = outerBox(limb, "classic");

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

function bodyOf(pose: Pose): Vec3[] {
  const bones = new Float32Array(BONE_COUNT * 16);
  poseToMatrices(pose, ORIGIN, bones);

  return BODY.map(({ at, point }) => transformPoint(bones, at, point));
}

function bodyAt(clip: ClipName, seconds: number): Vec3[] {
  const pose = createPose();
  writeClip(pose, clip, seconds);

  return bodyOf(pose);
}

function apart(from: Vec3[], to: Vec3[]): number {
  return Math.max(
    ...from.map(([x, y, z], index) =>
      Math.hypot(x - to[index][0], y - to[index][1], z - to[index][2]),
    ),
  );
}

function lowestOf(clip: ClipName): number {
  const pose = createPose();
  let lowest = GROUND;
  for (let step = 0; step < 60; step += 1) {
    writeClip(pose, clip, (clipSeconds(clip) * step) / 60);
    lowest = Math.min(lowest, poseFloor(pose));
  }

  return lowest;
}

describe("moves", () => {
  it("end where they began", () => {
    for (const clip of [...MOVES, "sneaks"] as ClipName[]) {
      const period = clipSeconds(clip);
      expect(period, clip).toBeGreaterThan(0.3);
      expect(period, clip).toBeLessThan(8);

      for (const at of [0, 0.21, 0.5, 0.83]) {
        const seconds = period * at;
        expect(
          apart(bodyAt(clip, seconds), bodyAt(clip, seconds + period)),
          clip,
        ).toBeLessThan(0.05);
      }
    }
  });

  it("never jump, the seam of the loop included", () => {
    for (const clip of MOVES) {
      let before = bodyAt(clip, 0);
      let largest = 0;
      for (let at = FRAME; at < clipSeconds(clip) + 0.1; at += FRAME) {
        const now = bodyAt(clip, at);
        largest = Math.max(largest, apart(before, now));
        before = now;
      }
      expect(largest, clip).toBeLessThan(10);
    }
  });

  it("are made of numbers and never sink into the ground", () => {
    for (const clip of MOVES) {
      const pose = createPose();
      for (let at = 0; at < clipSeconds(clip); at += 0.03) {
        writeClip(pose, clip, at);
        expect(pose.every(Number.isFinite), clip).toBe(true);
        expect(poseFloor(pose), clip).toBeGreaterThan(GROUND - 0.02);
      }
    }
  });

  it("pose for a still picture at a moment inside the loop", () => {
    for (const clip of CLIPS) {
      expect(clipMoment(clip), clip).toBeGreaterThanOrEqual(0);
      expect(clipMoment(clip), clip).toBeLessThan(clipSeconds(clip));
    }
  });

  it("flow from any one into any other without a jump or a sunken foot", () => {
    const grounded = CLIPS.filter((clip) => clip !== "fly");
    const lowest = new Map(grounded.map((clip) => [clip, lowestOf(clip)]));
    for (const from of grounded) {
      const animator = new Animator();
      for (const to of grounded) {
        if (from === to) continue;
        animator.play(from);
        for (let step = 0; step < 30; step += 1) animator.update(0.05, 0, null);

        const deepest = Math.min(
          lowest.get(from) ?? GROUND,
          lowest.get(to) ?? GROUND,
        );
        animator.play(to);
        let before = bodyOf(animator.pose);
        for (let step = 0; step < 20; step += 1) {
          animator.update(FRAME, 0, null);
          const now = bodyOf(animator.pose);
          const label = `${from} → ${to}`;
          expect(apart(before, now), label).toBeLessThan(12);
          expect(poseFloor(animator.pose), label).toBeGreaterThan(
            deepest - 0.1,
          );
          before = now;
        }
      }
    }
  });
});
