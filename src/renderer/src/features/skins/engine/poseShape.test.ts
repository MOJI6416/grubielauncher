import { describe, expect, it } from "vitest";
import { createCamera, screenRay } from "./camera";
import { transformPoint, type Vec3 } from "./math";
import { intersectBox, pickLimb, pickTexel, pointOnSphere } from "./picking";
import { ORIGIN, createPose, jointRotation, poseToMatrices } from "./pose";
import {
  MAX_POSE_NAME,
  MAX_SAVED_POSES,
  POSE_FORMAT_VERSION,
  POSE_PRESETS,
  limitJoint,
  parsePoses,
  presetShape,
  restShape,
  serializePoses,
  shapeToPose,
  withJoint,
  type SavedPose,
} from "./poseShape";
import { limbRotation, torsoRotation } from "./poseTool";
import { BONE, BONE_COUNT, limbBox } from "./rig";

function bonesOf(pose = createPose()): Float32Array {
  const bones = new Float32Array(BONE_COUNT * 16);
  poseToMatrices(pose, ORIGIN, bones);

  return bones;
}

function saved(id: string, name = id): SavedPose {
  return { id, name, shape: presetShape("bow") };
}

describe("saved poses", () => {
  it("survives a round trip", () => {
    const poses = POSE_PRESETS.map((preset) => ({
      id: preset,
      name: preset,
      shape: presetShape(preset),
    }));
    const back = parsePoses(serializePoses(poses));

    expect(back.map((pose) => pose.id)).toEqual([...POSE_PRESETS]);
    back.forEach((pose, index) => {
      expect(pose.shape.lift).toBeCloseTo(poses[index].shape.lift, 3);
      expect(pose.shape.joints.rightArm[0]).toBeCloseTo(
        poses[index].shape.joints.rightArm[0],
        2,
      );
    });
  });

  it("ignores broken, foreign and duplicate records", () => {
    expect(parsePoses(null)).toEqual([]);
    expect(parsePoses("{oops")).toEqual([]);
    expect(parsePoses(JSON.stringify({ version: 99, poses: [] }))).toEqual([]);

    const good = JSON.parse(serializePoses([saved("a")])).poses[0];
    const text = JSON.stringify({
      version: POSE_FORMAT_VERSION,
      poses: [
        good,
        good,
        null,
        { id: "b", name: "  ", shape: good.shape },
        { id: "c", name: "c", shape: { joints: { head: [0, "x", 0] } } },
        { id: "d", name: "d", shape: { joints: { head: [0, 1] } } },
        { id: "e", name: "e", shape: { joints: {} } },
      ],
    });
    expect(parsePoses(text).map((pose) => pose.id)).toEqual(["a", "e"]);
  });

  it("keeps names short and the list bounded", () => {
    const many = Array.from({ length: 40 }, (_, index) =>
      saved(`pose-${index}`, "x".repeat(60)),
    );
    const back = parsePoses(serializePoses(many));
    expect(back).toHaveLength(MAX_SAVED_POSES);
    expect(back[0].name).toHaveLength(MAX_POSE_NAME);
  });

  it("keeps joints inside their limits", () => {
    expect(limitJoint("rightLeg", [-9, 0, 5])).toEqual([-2.2, 0, 1.4]);
    const text = JSON.stringify({
      version: POSE_FORMAT_VERSION,
      poses: [
        {
          id: "a",
          name: "a",
          shape: { joints: { torso: [3, 0, 0] }, lift: 900 },
        },
      ],
    });
    const [pose] = parsePoses(text);
    expect(pose.shape.joints.torso[0]).toBe(1.7);
    expect(pose.shape.lift).toBe(32);
  });
});

describe("posing", () => {
  it("mirrors a limb onto the other side", () => {
    const shape = withJoint(restShape(), "rightArm", [-1, 0.2, -0.5], true);
    expect(shape.joints.leftArm).toEqual([-1, -0.2, 0.5]);
    expect(withJoint(shape, "head", [0.1, 0, 0], true).joints.head).toEqual([
      0.1, 0, 0,
    ]);
  });

  it("does not change the source shape", () => {
    const shape = restShape();
    withJoint(shape, "head", [1, 0, 0]);
    expect(shape).toEqual(restShape());
  });

  it("points a limb along the wanted direction", () => {
    for (const direction of [
      [0.6, 0, 0.8],
      [-0.5, 0.5, Math.SQRT1_2],
      [0, -0.6, -0.8],
    ] as Vec3[]) {
      const pose = shapeToPose(
        withJoint(restShape(), "rightArm", limbRotation(direction)),
      );
      const bones = bonesOf(pose);
      const at = BONE.rightArm * 16;
      const tip = transformPoint(bones, at, [0, -1, 0]);
      const pivot = transformPoint(bones, at, [0, 0, 0]);
      tip.forEach((value, axis) =>
        expect(value - pivot[axis]).toBeCloseTo(direction[axis], 4),
      );
    }
  });

  it("leans the torso towards the wanted direction", () => {
    const direction: Vec3 = [0.3, 0.8, Math.sqrt(1 - 0.09 - 0.64)];
    const pose = shapeToPose(
      withJoint(restShape(), "torso", torsoRotation(direction)),
    );
    const bones = bonesOf(pose);
    const tip = transformPoint(bones, BONE.torso * 16, [0, 1, 0]);
    expect(tip[0]).toBeCloseTo(0.3, 4);
    expect(tip[1] + 4).toBeCloseTo(0.8, 4);
  });

  it("raises both hands above the head for a victory", () => {
    const bones = bonesOf(shapeToPose(presetShape("victory")));
    const right = transformPoint(bones, BONE.rightArm * 16, [-1, -10, 0]);
    const left = transformPoint(bones, BONE.leftArm * 16, [1, -10, 0]);
    expect(right[1]).toBeGreaterThan(13);
    expect(right[0]).toBeLessThan(-7);
    expect(left[0]).toBeGreaterThan(7);
  });

  it("lets the cape fall when leaning back", () => {
    const back = withJoint(restShape(), "torso", [-0.5, 0, 0]);
    expect(jointRotation(shapeToPose(back), "cape")[0]).toBeGreaterThan(0.6);
  });
});

describe("picking", () => {
  const camera = createCamera();

  it("finds the limb under the pointer", () => {
    const bones = bonesOf();
    const middle = screenRay(camera, 1, 0.5, 0.5);
    expect(pickLimb(middle, bones, "classic")?.limb).toBe("body");
    expect(
      pickLimb(screenRay(camera, 1, 0.5, 0.16), bones, "classic")?.limb,
    ).toBe("head");
    expect(
      pickLimb(screenRay(camera, 1, 0.02, 0.02), bones, "classic"),
    ).toBeNull();
  });

  it("hits the front face with texture coordinates", () => {
    const hit = intersectBox(
      { origin: [-3.5, 15.5, 50], direction: [0, 0, -1] },
      limbBox("head", "classic"),
      bonesOf(),
    )!;
    expect(hit.face).toBe(4);
    expect(hit.across).toBeCloseTo(0.0625);
    expect(hit.downward).toBeCloseTo(0.0625);
  });

  it("looks through empty texels of the second layer", () => {
    const ray = { origin: [-3.5, 15.5, 50], direction: [0, 0, -1] } as const;
    const pick = (full: boolean) =>
      pickTexel(
        { origin: [...ray.origin], direction: [...ray.direction] },
        bonesOf(),
        [{ outer: true }, { outer: false }],
        { model: "classic", scale: 1, accepts: (hit) => full || !hit.outer },
      );
    expect(pick(true)).toMatchObject({
      limb: "head",
      outer: true,
      x: 40,
      y: 8,
    });
    expect(pick(false)).toMatchObject({
      limb: "head",
      outer: false,
      x: 8,
      y: 8,
    });
  });

  it("projects the pointer on the reach of a limb", () => {
    const ray = { origin: [0, 0, 50] as Vec3, direction: [0, 0, -1] as Vec3 };
    expect(pointOnSphere(ray, [0, 0, 0], 5, false).direction[2]).toBeCloseTo(1);
    expect(pointOnSphere(ray, [0, 0, 0], 5, true).direction[2]).toBeCloseTo(-1);
    const miss = pointOnSphere(ray, [0, 20, 0], 5, false);
    expect(miss.missed).toBe(true);
    expect(miss.direction[1]).toBeCloseTo(-1);
  });
});
