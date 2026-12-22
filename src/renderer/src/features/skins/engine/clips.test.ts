import { describe, expect, it } from "vitest";
import { Animator, headGaze, headRotation, limitGaze } from "./animator";
import { CLIPS, crouchDepth, writeClip, writeCrouch } from "./clips";
import {
  JOINT_STRIDE,
  ORIGIN,
  blendPoses,
  createPose,
  jointRotation,
  poseToMatrices,
} from "./pose";
import { transformPoint } from "./math";
import { BONE, BONE_COUNT, CAPE_REST_ANGLE } from "./rig";

function bonesOf(pose = createPose()): Float32Array {
  const bones = new Float32Array(BONE_COUNT * 16);
  poseToMatrices(pose, ORIGIN, bones);

  return bones;
}

describe("poses", () => {
  it("stands inside the 32 unit tall reference box at rest", () => {
    const bones = bonesOf();
    expect(transformPoint(bones, BONE.head * 16, [0, 8, 0])[1]).toBeCloseTo(16);
    expect(
      transformPoint(bones, BONE.leftLeg * 16, [0, -12, 0])[1],
    ).toBeCloseTo(-16);
    expect(transformPoint(bones, BONE.rightArm * 16, [0, 0, 0])).toEqual([
      -5, 6, 0,
    ]);
  });

  it("hangs the cape behind the back", () => {
    const bones = bonesOf();
    const hem = transformPoint(bones, BONE.cape * 16, [0, -16, 1]);
    expect(hem[2]).toBeLessThan(-4);
    expect(jointRotation(createPose(), "cape")[0]).toBeCloseTo(CAPE_REST_ANGLE);
  });

  it("blends angles the short way round", () => {
    const from = createPose();
    const to = createPose();
    const at = BONE.head * JOINT_STRIDE + 1;
    from[at] = Math.PI - 0.1;
    to[at] = -Math.PI + 0.1;
    blendPoses(from, from, to, 0.5);
    expect(Math.abs(from[at])).toBeCloseTo(Math.PI, 4);
  });

  it("keeps to one side when the target passes the half turn", () => {
    const from = createPose();
    const to = createPose();
    const out = createPose();
    const turns = new Float32Array(out.length);
    const at = BONE.rightArm * JOINT_STRIDE;
    to[at] = -Math.PI + 0.1;
    blendPoses(out, from, to, 0.5, turns);
    const before = out[at];
    to[at] = Math.PI - 0.1;
    blendPoses(out, from, to, 0.5, turns);
    expect(Math.abs(out[at] - before)).toBeLessThan(0.2);
  });
});

describe("animations", () => {
  it("starts every animation from a complete pose", () => {
    const pose = createPose();
    for (const clip of CLIPS) {
      pose.fill(9);
      writeClip(pose, clip, 0.7);
      expect(Math.max(...pose)).toBeLessThan(9);
    }
  });

  it("swings opposite limbs while walking", () => {
    const pose = createPose();
    writeClip(pose, "walk", 0.1);
    const [left] = jointRotation(pose, "leftLeg");
    const [right] = jointRotation(pose, "rightLeg");
    expect(left).toBeCloseTo(Math.sin(0.8) * 0.5);
    expect(right).toBeCloseTo(-left);
    expect(jointRotation(pose, "rightArm")[0]).toBeCloseTo(left);
  });

  it("lies flat with spread wings when flying", () => {
    const pose = createPose();
    writeClip(pose, "fly", 10);
    expect(jointRotation(pose, "root")[0]).toBeCloseTo(Math.PI / 2);
    expect(jointRotation(pose, "leftWing")[2]).toBeCloseTo(Math.PI / 2);
    expect(jointRotation(pose, "rightWing")[2]).toBeCloseTo(-Math.PI / 2);
  });

  it("lifts the waving arm above the shoulder", () => {
    const pose = createPose();
    writeClip(pose, "wave", 0);
    const hand = transformPoint(bonesOf(pose), BONE.leftArm * 16, [1, -10, 0]);
    expect(hand[1]).toBeGreaterThan(11);
    expect(hand[2]).toBeGreaterThan(4);
  });

  it("sneaks down and back up smoothly", () => {
    expect(crouchDepth(0)).toBe(0);
    expect(crouchDepth(0.6)).toBe(1);
    expect(crouchDepth(2)).toBe(0);
    const pose = createPose();
    writeCrouch(pose, 1);
    const head = transformPoint(bonesOf(pose), BONE.head * 16, [0, 0, 0]);
    expect(head[1]).toBeCloseTo(8 - 3.618, 2);
  });
});

describe("animator", () => {
  it("crossfades between animations instead of jumping", () => {
    const animator = new Animator();
    animator.play("run");
    animator.update(1, 0, null);
    const before = Float32Array.from(animator.pose);
    animator.play("idle");
    animator.update(0.016, 0, null);
    const jump = Math.max(
      ...animator.pose.map((value, index) => Math.abs(value - before[index])),
    );
    expect(jump).toBeLessThan(0.05);

    for (let step = 0; step < 30; step += 1) animator.update(0.016, 0, null);
    const idle = createPose();
    writeClip(idle, "idle", 0.016 * 31);
    animator.pose.forEach((value, index) =>
      expect(value).toBeCloseTo(idle[index], 4),
    );
  });

  it("switches at once when motion is reduced", () => {
    const animator = new Animator();
    animator.lively = false;
    animator.play("fly");
    animator.update(0, 0, null);
    animator.seek(5);
    animator.update(0, 0, null);
    expect(jointRotation(animator.pose, "root")[0]).toBeCloseTo(Math.PI / 2);
  });

  it("rests when nothing moves", () => {
    const animator = new Animator();
    animator.play("none");
    animator.update(1, 0, null);
    expect(animator.active).toBe(false);
  });

  it("turns the head towards the pointer and lets go behind the back", () => {
    const animator = new Animator();
    for (let step = 0; step < 90; step += 1) {
      animator.update(0.016, 0, { yaw: 0.6, pitch: 0.2 });
    }
    const gaze = headGaze(jointRotation(animator.pose, "head"));
    expect(gaze.yaw).toBeCloseTo(0.6, 2);
    expect(gaze.pitch).toBeCloseTo(0.2, 2);

    for (let step = 0; step < 90; step += 1) {
      animator.update(0.016, 0, { yaw: 3, pitch: 0 });
    }
    expect(headGaze(jointRotation(animator.pose, "head")).yaw).toBeCloseTo(
      0,
      2,
    );
  });

  it("limits how far the head turns", () => {
    expect(limitGaze({ yaw: 0.4, pitch: 0.2 })).toMatchObject({
      yaw: 0.4,
      pitch: 0.2,
      weight: 1,
    });
    expect(limitGaze({ yaw: 1.4, pitch: 0 }).yaw).toBeCloseTo(0.9);
    expect(limitGaze({ yaw: 0, pitch: -2 }).pitch).toBeCloseTo(-0.5);

    const corner = limitGaze({ yaw: 1.4, pitch: 0.8 });
    expect(Math.hypot(corner.yaw / 0.9, corner.pitch / 0.5)).toBeCloseTo(1);
    expect(limitGaze({ yaw: 3, pitch: 0 }).weight).toBe(0);
  });

  it("converts gaze to a rotation and back", () => {
    for (const gaze of [
      { yaw: 0.9, pitch: 0.5 },
      { yaw: -1, pitch: -0.6 },
    ]) {
      const back = headGaze(headRotation(gaze));
      expect(back.yaw).toBeCloseTo(gaze.yaw);
      expect(back.pitch).toBeCloseTo(gaze.pitch);
    }
  });

  it("swings the cape while turning and settles afterwards", () => {
    const animator = new Animator();
    for (let step = 0; step < 20; step += 1) animator.update(0.016, 4, null);
    const [lifted, , rolled] = jointRotation(animator.pose, "cape");
    expect(lifted).toBeGreaterThan(CAPE_REST_ANGLE + 0.1);
    expect(Math.abs(rolled)).toBeGreaterThan(0.1);

    for (let step = 0; step < 200; step += 1) animator.update(0.016, 0, null);
    expect(animator.active).toBe(false);
  });
});
