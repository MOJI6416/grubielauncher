import { BONES, BONE, BONE_COUNT, BONE_REST, type BoneName } from "./rig";
import {
  composeTransform,
  lerp,
  wrapAngle,
  multiplyInto,
  type Vec3,
} from "./math";

export const JOINT_STRIDE = 6;

export type Pose = Float32Array;

const PIVOT_OFFSETS = BONES.map((name): Vec3 => {
  const { parent, pivot } = BONE_REST[name];
  if (!parent) return pivot;

  const origin = BONE_REST[parent].pivot;
  return [pivot[0] - origin[0], pivot[1] - origin[1], pivot[2] - origin[2]];
});

const PARENTS = BONES.map((name) => {
  const { parent } = BONE_REST[name];
  return parent ? BONE[parent] : -1;
});

const REST = buildRest();

function buildRest(): Pose {
  const pose = new Float32Array(BONE_COUNT * JOINT_STRIDE);
  BONES.forEach((name, index) => {
    pose.set(BONE_REST[name].rotation ?? [0, 0, 0], index * JOINT_STRIDE);
  });

  return pose;
}

export function createPose(): Pose {
  return new Float32Array(REST);
}

export function resetPose(pose: Pose): void {
  pose.set(REST);
}

export function turnJoint(
  pose: Pose,
  bone: BoneName,
  rx: number,
  ry: number,
  rz: number,
): void {
  const at = BONE[bone] * JOINT_STRIDE;
  pose[at] = rx;
  pose[at + 1] = ry;
  pose[at + 2] = rz;
}

export function moveJoint(
  pose: Pose,
  bone: BoneName,
  x: number,
  y: number,
  z: number,
): void {
  const at = BONE[bone] * JOINT_STRIDE + 3;
  pose[at] = x;
  pose[at + 1] = y;
  pose[at + 2] = z;
}

export function jointRotation(pose: Pose, bone: BoneName): Vec3 {
  const at = BONE[bone] * JOINT_STRIDE;

  return [pose[at], pose[at + 1], pose[at + 2]];
}

export function mirrorWings(pose: Pose): void {
  const left = BONE.leftWing * JOINT_STRIDE;
  turnJoint(pose, "rightWing", pose[left], -pose[left + 1], -pose[left + 2]);
}

export function blendPoses(
  out: Pose,
  from: Pose,
  to: Pose,
  amount: number,
  turns: Pose = new Float32Array(out.length),
): void {
  for (let index = 0; index < out.length; index += 1) {
    if (index % JOINT_STRIDE < 3) {
      turns[index] += wrapAngle(to[index] - from[index] - turns[index]);
      out[index] = from[index] + turns[index] * amount;
    } else {
      out[index] = lerp(from[index], to[index], amount);
    }
  }
}

export interface Placement {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export const ORIGIN: Placement = { x: 0, y: 0, z: 0, yaw: 0 };

const placementMatrix = new Float32Array(16);
const localMatrix = new Float32Array(16);

export function poseToMatrices(
  pose: Pose,
  placement: Placement,
  out: Float32Array,
): void {
  composeTransform(
    placementMatrix,
    0,
    placement.x,
    placement.y,
    placement.z,
    0,
    placement.yaw,
    0,
  );

  for (let bone = 0; bone < BONE_COUNT; bone += 1) {
    const at = bone * JOINT_STRIDE;
    const pivot = PIVOT_OFFSETS[bone];
    composeTransform(
      localMatrix,
      0,
      pivot[0] + pose[at + 3],
      pivot[1] + pose[at + 4],
      pivot[2] + pose[at + 5],
      pose[at],
      pose[at + 1],
      pose[at + 2],
    );

    const parent = PARENTS[bone];
    multiplyInto(
      out,
      bone * 16,
      parent < 0 ? placementMatrix : out,
      parent < 0 ? 0 : parent * 16,
      localMatrix,
      0,
    );
  }
}
