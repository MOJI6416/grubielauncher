import { moveSeconds, writeMove } from "./keyframes";
import { TAU, clamp, smoothstep } from "./math";
import { MOVES, MOVE_NAMES, type MoveName } from "./moves";
import {
  mirrorWings,
  moveJoint,
  resetPose,
  turnJoint,
  type Pose,
} from "./pose";
import { CAPE_REST_ANGLE, WING_REST_ANGLE } from "./rig";

export const CLIPS = [
  "none",
  "idle",
  "walk",
  "run",
  "fly",
  "wave",
  "crouch",
  "dance",
  "sneaks",
  ...MOVE_NAMES,
] as const;

export type ClipName = (typeof CLIPS)[number];

type ClipWriter = (pose: Pose, seconds: number) => void;

const ARM_REST = Math.PI * 0.02;
const CAPE_REST = Math.PI * 0.06;
const WING_YAW = 0.01;
const WAVE_ARM_LIFT = 180 - Math.PI * 58;

const CROUCH_PERIOD = 2.4;
const CROUCH_MOVE = 0.22;

const SNEAKS_PERIOD = 2.6;
const SNEAK_SECONDS = 0.3;
const SNEAK_COUNT = 6;

function idle(pose: Pose, seconds: number): void {
  const t = seconds * 2;
  const sway = Math.cos(t) * 0.03;

  turnJoint(pose, "leftArm", 0, 0, ARM_REST + sway);
  turnJoint(pose, "rightArm", 0, 0, -ARM_REST - sway);
  turnJoint(pose, "cape", Math.sin(t) * 0.01 + CAPE_REST, Math.PI, 0);
}

function walk(pose: Pose, seconds: number): void {
  const t = seconds * 8;
  const swing = Math.sin(t) * 0.5;
  const sway = Math.cos(t) * 0.03;

  turnJoint(pose, "leftLeg", swing, 0, 0);
  turnJoint(pose, "rightLeg", -swing, 0, 0);
  turnJoint(pose, "leftArm", -swing, 0, ARM_REST + sway);
  turnJoint(pose, "rightArm", swing, 0, -ARM_REST - sway);
  turnJoint(pose, "head", Math.sin(t / 5) * 0.1, Math.sin(t / 4) * 0.2, 0);
  turnJoint(pose, "cape", Math.sin(t / 1.5) * 0.06 + CAPE_REST, Math.PI, 0);
}

function run(pose: Pose, seconds: number): void {
  const t = seconds * 15 + Math.PI / 2;
  const step = Math.cos(t);
  const armOut = Math.PI * 0.1 + step * 0.1;

  turnJoint(pose, "leftLeg", -step * 1.3, 0, 0);
  turnJoint(pose, "rightLeg", step * 1.3, 0, 0);
  turnJoint(pose, "leftArm", step * 1.5, 0, armOut);
  turnJoint(pose, "rightArm", -step * 1.5, 0, -armOut);
  moveJoint(pose, "root", step * 0.15, Math.cos(t * 2), 0);
  turnJoint(pose, "root", 0, 0, -step * 0.01);
  turnJoint(pose, "cape", Math.sin(t * 2) * 0.1 + Math.PI * 0.3, Math.PI, 0);
}

function fly(pose: Pose, seconds: number): void {
  const t = Math.max(0, seconds) * 20;
  const takeoff = clamp((t * t) / 100, 0, 1);
  const lean = (takeoff * Math.PI) / 2;
  const armOut = Math.PI * 0.25 * takeoff;
  const folded = Math.pow(0.9, t);
  const open = 0.34906584;

  turnJoint(pose, "root", lean, 0, 0);
  turnJoint(pose, "head", takeoff > 0.5 ? Math.PI / 4 - lean : 0, 0, 0);
  turnJoint(pose, "leftArm", 0, 0, armOut);
  turnJoint(pose, "rightArm", 0, 0, -armOut);
  turnJoint(
    pose,
    "leftWing",
    open + folded * (WING_REST_ANGLE - open),
    WING_YAW,
    Math.PI / 2 + folded * (WING_REST_ANGLE - Math.PI / 2),
  );
  mirrorWings(pose);
}

function wave(pose: Pose, seconds: number): void {
  turnJoint(
    pose,
    "leftArm",
    WAVE_ARM_LIFT,
    0,
    Math.sin(seconds * Math.PI) * 0.5,
  );
}

export function writeCrouch(pose: Pose, depth: number): void {
  turnJoint(pose, "body", 0.4537860552 * depth, 0, 0);
  moveJoint(pose, "body", 0, -2.103677462 * depth, -2.1244129377 * depth);
  moveJoint(pose, "head", 0, -3.618325234674 * depth, 0);

  const armLift = 0.410367746202 * depth;
  turnJoint(pose, "leftArm", armLift, 0, 0.1);
  turnJoint(pose, "rightArm", armLift, 0, -0.1);
  moveJoint(pose, "leftArm", 0, -2.53943318 * depth, 0.168294196974 * depth);
  moveJoint(pose, "rightArm", 0, -2.53943318 * depth, 0.168294196974 * depth);
  moveJoint(pose, "leftLeg", 0, 0, -3.4500310377 * depth);
  moveJoint(pose, "rightLeg", 0, 0, -3.4500310377 * depth);

  const backLean = 0.294220265771 * depth;
  const backDrop = -1.851236166577372 * depth;
  const backShift = 0.3365883943 * depth;
  turnJoint(pose, "cape", CAPE_REST_ANGLE + backLean, Math.PI, 0);
  moveJoint(pose, "cape", 0, backDrop, backShift);
  turnJoint(pose, "elytra", backLean, 0, 0);
  moveJoint(pose, "elytra", 0, backDrop, backShift);
  turnJoint(
    pose,
    "leftWing",
    WING_REST_ANGLE,
    WING_YAW,
    WING_REST_ANGLE + 0.4582006 * depth,
  );
  mirrorWings(pose);
}

export function crouchDepth(seconds: number): number {
  const at = ((seconds % CROUCH_PERIOD) + CROUCH_PERIOD) % CROUCH_PERIOD;
  const half = CROUCH_PERIOD / 2;

  return at < half
    ? smoothstep(at / CROUCH_MOVE)
    : 1 - smoothstep((at - half) / CROUCH_MOVE);
}

function sneakDepth(seconds: number): number {
  const at = ((seconds % SNEAKS_PERIOD) + SNEAKS_PERIOD) % SNEAKS_PERIOD;
  if (at >= SNEAK_COUNT * SNEAK_SECONDS) return 0;

  return smoothstep(0.5 - Math.cos((at / SNEAK_SECONDS) * TAU) * 0.5);
}

function dance(pose: Pose, seconds: number): void {
  const t = seconds * Math.PI * 2.2;
  const step = Math.sin(t);
  const pump = Math.cos(t * 2) * 0.35;

  moveJoint(pose, "root", step * 1.2, Math.abs(Math.cos(t)) * 0.9, 0);
  turnJoint(pose, "torso", 0, step * 0.25, -step * 0.12);
  turnJoint(pose, "head", 0.05, 0, step * 0.14);
  turnJoint(pose, "rightArm", pump - 1.4, 0, -0.35 - step * 0.35);
  turnJoint(pose, "leftArm", -pump - 1.4, 0, 0.35 - step * 0.35);
  turnJoint(pose, "rightLeg", -Math.max(0, step) * 0.7, 0, -0.08);
  turnJoint(pose, "leftLeg", -Math.max(0, -step) * 0.7, 0, 0.08);
  turnJoint(pose, "cape", CAPE_REST + Math.abs(step) * 0.2, Math.PI, 0);
}

const PERIODS: Record<Exclude<ClipName, MoveName>, number> = {
  none: 3,
  idle: Math.PI,
  walk: TAU / 8,
  run: TAU / 15,
  fly: 3,
  wave: 2,
  crouch: CROUCH_PERIOD,
  dance: 2 / 2.2,
  sneaks: SNEAKS_PERIOD,
};

const MOMENTS: Record<Exclude<ClipName, MoveName>, number> = {
  none: 0,
  idle: 0,
  walk: 0.25,
  run: 0.18,
  fly: 0.4,
  wave: 0.4,
  crouch: 0.3,
  dance: 0.5,
  sneaks: 0.15,
};

const WRITERS: Record<Exclude<ClipName, MoveName>, ClipWriter | null> = {
  none: null,
  idle,
  walk,
  run,
  fly,
  wave,
  crouch: (pose, seconds) => writeCrouch(pose, crouchDepth(seconds)),
  dance,
  sneaks: (pose, seconds) => writeCrouch(pose, sneakDepth(seconds)),
};

export function isMove(clip: ClipName): clip is MoveName {
  return clip in MOVES;
}

export function clipSeconds(clip: ClipName): number {
  return isMove(clip) ? moveSeconds(MOVES[clip]) : PERIODS[clip];
}

export function clipMoment(clip: ClipName): number {
  return isMove(clip) ? MOVES[clip].moment * MOVES[clip].beat : MOMENTS[clip];
}

export function writeClip(pose: Pose, clip: ClipName, seconds: number): void {
  resetPose(pose);
  if (isMove(clip)) writeMove(pose, MOVES[clip], seconds);
  else WRITERS[clip]?.(pose, seconds);
}

export function isMovingClip(clip: ClipName): boolean {
  return isMove(clip) || WRITERS[clip] !== null;
}
