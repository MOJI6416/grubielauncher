import type { Vec3 } from "./math";
import type { Pose } from "./pose";
import type { BoneName, LimbName } from "./rig";

import {
  clamp,
  composeTransform,
  createMat4,
  multiplyInto,
  smoothstep,
} from "./math";
import { mirrorWings, moveJoint, turnJoint } from "./pose";
import {
  BONE_REST,
  CAPE_REST_ANGLE,
  LIMBS,
  WING_REST_ANGLE,
  limbBox,
} from "./rig";

export type Ease = "smooth" | "linear" | "snap" | "rise" | "fall" | "flow";

const JOINTS = [
  "turn",
  "shift",
  "torso",
  "head",
  "rightArm",
  "leftArm",
  "rightLeg",
  "leftLeg",
  "shoulders",
] as const;

type Joint = (typeof JOINTS)[number];

export type Shape = Partial<Record<Joint, Vec3>>;

export interface Frame extends Shape {
  at: number;
  ease?: Ease;
}

export interface Move {
  beats: number;
  beat: number;
  moment: number;
  frames: Frame[];
  facing?: number;
  wind?: number;
}

interface Key {
  at: number;
  ease: Ease;
  value: Vec3;
}

type Track = Key[] | null;

interface Score {
  beats: number;
  tracks: Record<Joint, Track>;
}

export const GROUND = -16;

const REST: Record<Joint, Vec3> = {
  turn: [0, 0, 0],
  shift: [0, 0, 0],
  torso: [0, 0, 0],
  head: [0, 0, 0],
  rightArm: [0, 0, -0.06],
  leftArm: [0, 0, 0.06],
  rightLeg: [0, 0, 0],
  leftLeg: [0, 0, 0],
  shoulders: [0, 0, 0],
};

const CLOTH_LENGTH = 16.5;
const WING_LENGTH = 21;
const WING_YAW = 0.01;
const CLOTH_LIMIT = 2.5;
const WING_LIMIT = 1.7;
const DRAG_SECONDS = 0.06;

const SOLIDS = LIMBS.map((limb) => {
  const { center, size } = limbBox(limb, "classic");
  const { parent, pivot } = BONE_REST[limb];
  const origin = BONE_REST[parent ?? "root"].pivot;

  return {
    limb,
    pivot: pivot.map((part, axis) => part - origin[axis]) as Vec3,
    center,
    half: size.map((side) => side / 2) as Vec3,
  };
});

const CLOTH_PIVOT = offsetFromTorso("cape");

function offsetFromTorso(bone: BoneName): Vec3 {
  const origin = BONE_REST.torso.pivot;

  return BONE_REST[bone].pivot.map((part, axis) => part - origin[axis]) as Vec3;
}

const scores = new WeakMap<Move, Score>();

function scoreOf(move: Move): Score {
  let score = scores.get(move);

  if (!score) {
    const tracks = {} as Record<Joint, Track>;

    for (const joint of JOINTS) {
      const keys: Key[] = [];

      for (const frame of move.frames) {
        const value = frame[joint];

        if (value)
          keys.push({ at: frame.at, ease: frame.ease ?? "smooth", value });
      }
      keys.sort((a, b) => a.at - b.at);
      tracks[joint] = keys.length > 0 ? keys : null;
    }
    score = { beats: move.beats, tracks };
    scores.set(move, score);
  }

  return score;
}

const EASES: Record<Exclude<Ease, "flow">, (share: number) => number> = {
  smooth: smoothstep,
  linear: (share) => share,
  snap: (share) => 1 - (1 - share) ** 4,
  rise: (share) => 1 - (1 - share) ** 2,
  fall: (share) => share * share,
};

function sample(track: Key[], beats: number, at: number, out: Vec3): void {
  const { length } = track;

  if (length === 1) {
    copy(track[0].value, out);

    return;
  }

  let next = track.findIndex((key) => key.at > at);

  if (next < 0) next = length;

  const to = track[next % length];
  const from = track[(next - 1 + length) % length];
  const start = next === 0 ? from.at - beats : from.at;
  const end = next === length ? to.at + beats : to.at;
  const span = end - start;

  if (span < 1e-6) {
    copy(from.value, out);

    return;
  }

  const share = (at - start) / span;

  if (to.ease === "flow") {
    const before = track[(next - 2 + length * 2) % length];
    const after = track[(next + 1) % length];

    for (let axis = 0; axis < 3; axis += 1) {
      out[axis] = curve(
        before.value[axis],
        from.value[axis],
        to.value[axis],
        after.value[axis],
        share,
      );
    }

    return;
  }

  const amount = EASES[to.ease](share);

  for (let axis = 0; axis < 3; axis += 1) {
    out[axis] = from.value[axis] + (to.value[axis] - from.value[axis]) * amount;
  }
}

function copy(from: Vec3, to: Vec3): void {
  for (let axis = 0; axis < 3; axis += 1) to[axis] = from[axis];
}

function curve(
  before: number,
  from: number,
  to: number,
  after: number,
  share: number,
): number {
  const leaving = (to - before) / 2;
  const arriving = (after - from) / 2;
  const squared = share * share;
  const cubed = squared * share;

  return (
    (2 * cubed - 3 * squared + 1) * from +
    (cubed - 2 * squared + share) * leaving +
    (3 * squared - 2 * cubed) * to +
    (cubed - squared) * arriving
  );
}

function wrap(value: number, length: number): number {
  return ((value % length) + length) % length;
}

const now = Object.fromEntries(
  JOINTS.map((joint) => [joint, [0, 0, 0]]),
) as unknown as Record<Joint, Vec3>;
const earlier: Vec3 = [0, 0, 0];
const rootUp: Vec3 = [0, 0, 0];
const torsoUp: Vec3 = [0, 0, 0];
const limbUp: Vec3 = [0, 0, 0];
const WORLD_UP: Vec3 = [0, 1, 0];
const turned = createMat4();
const facing = createMat4();

function turnUp(up: Vec3, rotation: Vec3, out: Vec3): void {
  const a = Math.cos(rotation[0]);
  const b = Math.sin(rotation[0]);
  const c = Math.cos(rotation[1]);
  const d = Math.sin(rotation[1]);
  const e = Math.cos(rotation[2]);
  const f = Math.sin(rotation[2]);
  const [x, y, z] = up;

  out[0] = x * c * e + y * (a * f + b * e * d) + z * (b * f - a * e * d);
  out[1] = -x * c * f + y * (a * e - b * f * d) + z * (b * e + a * f * d);
  out[2] = x * d - y * b * c + z * a * c;
}

function along(up: Vec3, point: Vec3): number {
  return up[0] * point[0] + up[1] * point[1] + up[2] * point[2];
}

function rotationOf(limb: LimbName): Vec3 | null {
  return limb === "body" ? null : now[limb];
}

function lowestPoint(): number {
  turnUp(WORLD_UP, now.turn, rootUp);
  turnUp(rootUp, now.torso, torsoUp);

  const waist = along(rootUp, BONE_REST.torso.pivot);
  let lowest = Number.POSITIVE_INFINITY;

  for (const { limb, pivot, center, half } of SOLIDS) {
    const onTorso = limb !== "rightLeg" && limb !== "leftLeg";
    const up = onTorso ? torsoUp : rootUp;
    const rotation = rotationOf(limb);
    let height = (onTorso ? waist : 0) + along(up, pivot);

    if (limb === "rightArm") height += up[1] * now.shoulders[0];
    if (limb === "leftArm") height += up[1] * now.shoulders[1];
    if (rotation) turnUp(up, rotation, limbUp);
    else copy(up, limbUp);
    height +=
      along(limbUp, center) -
      Math.abs(limbUp[0]) * half[0] -
      Math.abs(limbUp[1]) * half[1] -
      Math.abs(limbUp[2]) * half[2];
    lowest = Math.min(lowest, height);
  }

  return lowest;
}

function hangAngle(
  wanted: number,
  length: number,
  lowest: number,
  limit: number,
  clearance: number,
): number {
  const angle = clamp(wanted, lowest, limit);
  const reach = length * Math.hypot(torsoUp[1], torsoUp[2]);

  if (reach <= clearance) return angle;

  const quarter = Math.PI / 2;
  const middle =
    wrap(Math.atan2(torsoUp[2], torsoUp[1]) + quarter, Math.PI * 2) - quarter;
  const width = Math.acos(clamp(clearance / reach, -1, 1));

  if (Math.abs(angle - middle) >= width) return angle;

  const lifted = middle + width;

  return clamp(lifted <= limit ? lifted : middle - width, 0, limit);
}

function dressBack(pose: Pose, move: Move, seconds: number, lift: number) {
  const { tracks, beats } = scoreOf(move);
  const past = wrap((seconds - DRAG_SECONDS) / move.beat, beats);
  let drag = (move.wind ?? 0) * (1 + Math.sin(seconds * flutter(move)) * 0.12);

  if (tracks.shift) {
    sample(tracks.shift, beats, past, earlier);
    drag += clamp((earlier[1] - now.shift[1]) * 0.16, 0, 0.7);
    drag += clamp(Math.abs(earlier[0] - now.shift[0]) * 0.1, 0, 0.3);
  }
  if (tracks.turn) {
    sample(tracks.turn, beats, past, earlier);

    const spun = Math.abs(earlier[1] - now.turn[1]);

    drag += spun > 2 ? 0 : clamp(spun * 0.9, 0, 0.6);
  }

  const waist = along(rootUp, BONE_REST.torso.pivot);
  const clearance = Math.max(
    0,
    waist + along(torsoUp, CLOTH_PIVOT) + lift - GROUND,
  );
  const pull =
    Math.max(0, torsoUp[2]) * (Math.PI / 2) + Math.max(0, -torsoUp[1]) * 2.3;
  const kicked = Math.max(
    0,
    now.rightLeg[0] - now.torso[0],
    now.leftLeg[0] - now.torso[0],
  );
  const cape = hangAngle(
    CAPE_REST_ANGLE + Math.max(pull + drag, Math.min(kicked, 1.2) * 0.6),
    CLOTH_LENGTH,
    CAPE_REST_ANGLE,
    CLOTH_LIMIT,
    clearance,
  );
  const wing = hangAngle(
    WING_REST_ANGLE + drag * 0.4,
    WING_LENGTH,
    WING_REST_ANGLE,
    WING_LIMIT,
    clearance,
  );

  turnJoint(pose, "cape", cape, Math.PI, 0);
  turnJoint(pose, "leftWing", wing, WING_YAW, WING_REST_ANGLE + drag * 0.5);
  mirrorWings(pose);
}

function flutter(move: Move): number {
  const length = move.beats * move.beat;

  return (Math.PI * 2 * Math.max(1, Math.round(length * 3))) / length;
}

function faceRoot(pose: Pose, yaw: number): void {
  const [rx, ry, rz] = now.turn;

  if (yaw === 0) {
    turnJoint(pose, "root", rx, ry, rz);

    return;
  }

  composeTransform(turned, 0, 0, 0, 0, rx, ry, rz);
  composeTransform(facing, 0, 0, 0, 0, 0, yaw, 0);
  multiplyInto(turned, 0, facing, 0, turned, 0);
  turnJoint(
    pose,
    "root",
    Math.atan2(-turned[9], turned[10]),
    Math.asin(clamp(turned[8], -1, 1)),
    Math.atan2(-turned[4], turned[0]),
  );
}

export function moveSeconds(move: Move): number {
  return move.beats * move.beat;
}

export function writeMove(pose: Pose, move: Move, seconds: number): void {
  const { tracks, beats } = scoreOf(move);
  const at = wrap(seconds / move.beat, beats);

  for (const joint of JOINTS) {
    const track = tracks[joint];

    if (track) sample(track, beats, at, now[joint]);
    else copy(REST[joint], now[joint]);
  }

  const lift = GROUND - lowestPoint() + now.shift[1];

  faceRoot(pose, move.facing ?? 0);
  moveJoint(pose, "root", now.shift[0], lift, now.shift[2]);
  turnJoint(pose, "torso", now.torso[0], now.torso[1], now.torso[2]);
  for (const { limb } of SOLIDS) {
    const rotation = rotationOf(limb);

    if (rotation) turnJoint(pose, limb, rotation[0], rotation[1], rotation[2]);
  }
  moveJoint(pose, "rightArm", 0, now.shoulders[0], 0);
  moveJoint(pose, "leftArm", 0, now.shoulders[1], 0);
  dressBack(pose, move, seconds, lift);
}
