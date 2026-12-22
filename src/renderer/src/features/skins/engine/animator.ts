import { isMovingClip, writeClip, type ClipName } from "./clips";
import { poseFloor } from "./floor";
import {
  approach,
  clamp,
  lerp,
  lerpAngle,
  smoothstep,
  type Vec3,
} from "./math";
import { JOINT_STRIDE, blendPoses, createPose, type Pose } from "./pose";
import { BONE } from "./rig";

const TRANSITION_SECONDS = 0.35;
const GAZE_RATE = 9;
const GAZE_MAX_YAW = 0.9;
const GAZE_LOST_YAW = 1.5;
const GAZE_LOST_SPAN = 0.6;
const GAZE_MAX_PITCH = 0.5;
const SETTLED = 0.0008;

const SWAY_STIFFNESS = 70;
const SWAY_DAMPING = 9;
const SWAY_ROLL = 0.11;
const SWAY_ROLL_LIMIT = 0.4;
const SWAY_LIFT = 0.12;
const SWAY_LIFT_LIMIT = 0.55;

const CARRY_TILT = Math.PI / 10;
const CAPE_OVER_ARMOR: Vec3 = [0, 0.85, -1.1];

const CARRY_CLIPS = new Set<ClipName>([
  "none",
  "idle",
  "walk",
  "run",
  "crouch",
]);
const GAZE_CLIPS = new Set<ClipName>([
  "none",
  "idle",
  "walk",
  "wave",
  "crouch",
]);

export interface Load {
  right: boolean;
  left: boolean;
  chestplate: boolean;
}

const NO_LOAD: Load = { right: false, left: false, chestplate: false };

export interface Gaze {
  yaw: number;
  pitch: number;
}

export function headRotation({ yaw, pitch }: Gaze): Vec3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  return [
    Math.atan2(sp, cy * cp),
    Math.asin(clamp(sy * cp, -1, 1)),
    Math.atan2(-sy * sp, cy),
  ];
}

export function headGaze(rotation: Vec3): Gaze {
  const [rx, ry] = rotation;

  return {
    yaw: Math.atan2(Math.sin(ry), Math.cos(rx) * Math.cos(ry)),
    pitch: Math.asin(clamp(Math.sin(rx) * Math.cos(ry), -1, 1)),
  };
}

export function limitGaze(gaze: Gaze): Gaze & { weight: number } {
  const excess = Math.max(
    1,
    Math.hypot(gaze.yaw / GAZE_MAX_YAW, gaze.pitch / GAZE_MAX_PITCH),
  );

  return {
    yaw: gaze.yaw / excess,
    pitch: gaze.pitch / excess,
    weight:
      1 - smoothstep((Math.abs(gaze.yaw) - GAZE_LOST_YAW) / GAZE_LOST_SPAN),
  };
}

class Spring {
  value = 0;
  private speed = 0;

  step(target: number, seconds: number): void {
    const steps = Math.max(1, Math.ceil(seconds / 0.016));
    const slice = seconds / steps;
    for (let index = 0; index < steps; index += 1) {
      this.speed +=
        ((target - this.value) * SWAY_STIFFNESS - this.speed * SWAY_DAMPING) *
        slice;
      this.value += this.speed * slice;
    }
  }

  get settled(): boolean {
    return Math.abs(this.value) < SETTLED && Math.abs(this.speed) < SETTLED * 4;
  }

  stop(): void {
    this.value = 0;
    this.speed = 0;
  }
}

export class Animator {
  readonly pose: Pose = createPose();
  lively = true;
  load: Load = NO_LOAD;
  private clip: ClipName = "none";
  private held: Pose | null = null;
  private seconds = 0;
  private readonly base = createPose();
  private readonly from = createPose();
  private readonly turns = createPose();
  private fromFloor = 0;
  private transition = 1;
  private gazeWeight = 0;
  private gazeYaw = 0;
  private gazePitch = 0;
  private gazeMoving = false;
  private readonly roll = new Spring();
  private readonly lift = new Spring();

  get clipName(): ClipName {
    return this.clip;
  }

  get holding(): boolean {
    return this.held !== null;
  }

  show(pose: Pose): void {
    this.base.set(pose);
    if (!this.held) this.applyCarry();
    if (this.load.chestplate) this.shiftCape();
    this.pose.set(this.base);
  }

  play(clip: ClipName): void {
    if (clip === this.clip && !this.held) return;
    this.startTransition();
    this.clip = clip;
    this.held = null;
    this.seconds = 0;
  }

  hold(pose: Pose | null, smooth = true): void {
    if (!pose && !this.held) return;
    if (smooth) this.startTransition();
    else this.transition = 1;
    this.held = pose;
    this.seconds = 0;
  }

  seek(seconds: number): void {
    this.seconds = seconds;
    this.transition = 1;
  }

  private startTransition(): void {
    if (!this.lively) {
      this.transition = 1;
      return;
    }
    this.from.set(this.base);
    this.turns.fill(0);
    this.fromFloor = poseFloor(this.from);
    this.transition = 0;
  }

  get active(): boolean {
    return (
      this.transition < 1 ||
      (!this.held && isMovingClip(this.clip)) ||
      this.gazeMoving ||
      !this.roll.settled ||
      !this.lift.settled
    );
  }

  update(seconds: number, spin: number, gaze: Gaze | null): void {
    this.seconds += seconds;
    if (this.held) this.base.set(this.held);
    else {
      writeClip(this.base, this.clip, this.seconds);
      this.applyCarry();
    }
    if (this.load.chestplate) this.shiftCape();

    if (this.transition < 1) {
      this.transition = Math.min(
        1,
        this.transition + seconds / TRANSITION_SECONDS,
      );
      const floor = Math.min(this.fromFloor, poseFloor(this.base));
      blendPoses(
        this.base,
        this.from,
        this.base,
        smoothstep(this.transition),
        this.turns,
      );
      const sunk = floor - poseFloor(this.base);
      if (sunk > 0) this.base[BONE.root * JOINT_STRIDE + 4] += sunk;
    }

    this.pose.set(this.base);
    this.applyGaze(seconds, gaze);
    this.applySway(seconds, spin);
  }

  private applyCarry(): void {
    if (!CARRY_CLIPS.has(this.clip)) return;
    const { load, base } = this;
    if (load.right) {
      const at = BONE.rightArm * JOINT_STRIDE;
      base[at] = base[at] * 0.5 - CARRY_TILT;
    }
    if (load.left) {
      const at = BONE.leftArm * JOINT_STRIDE;
      base[at] = base[at] * 0.5 - CARRY_TILT;
    }
  }

  private shiftCape(): void {
    for (const bone of [BONE.cape, BONE.elytra]) {
      const at = bone * JOINT_STRIDE + 3;
      for (let axis = 0; axis < 3; axis += 1) {
        this.base[at + axis] += CAPE_OVER_ARMOR[axis];
      }
    }
  }

  private applyGaze(seconds: number, gaze: Gaze | null): void {
    const follows =
      this.lively && !this.held && gaze !== null && GAZE_CLIPS.has(this.clip);
    const target = follows ? limitGaze(gaze) : { yaw: 0, pitch: 0, weight: 0 };
    const amount = approach(GAZE_RATE, seconds);
    const weight = lerp(this.gazeWeight, target.weight, amount);
    const yaw = follows ? lerp(this.gazeYaw, target.yaw, amount) : this.gazeYaw;
    const pitch = follows
      ? lerp(this.gazePitch, target.pitch, amount)
      : this.gazePitch;

    this.gazeMoving =
      Math.abs(weight - target.weight) > SETTLED ||
      (follows &&
        (Math.abs(yaw - target.yaw) > SETTLED ||
          Math.abs(pitch - target.pitch) > SETTLED));
    this.gazeWeight = this.gazeMoving ? weight : target.weight;
    this.gazeYaw = yaw;
    this.gazePitch = pitch;
    if (this.gazeWeight <= SETTLED) return;

    const at = BONE.head * JOINT_STRIDE;
    const look = headRotation({ yaw, pitch });
    for (let axis = 0; axis < 3; axis += 1) {
      this.pose[at + axis] = lerpAngle(
        this.pose[at + axis],
        look[axis],
        this.gazeWeight,
      );
    }
  }

  private applySway(seconds: number, spin: number): void {
    if (!this.lively) {
      this.roll.stop();
      this.lift.stop();
      return;
    }
    this.roll.step(
      clamp(spin * SWAY_ROLL, -SWAY_ROLL_LIMIT, SWAY_ROLL_LIMIT),
      seconds,
    );
    this.lift.step(
      Math.min(Math.abs(spin) * SWAY_LIFT, SWAY_LIFT_LIMIT),
      seconds,
    );

    const at = BONE.cape * JOINT_STRIDE;
    this.pose[at] += Math.max(0, this.lift.value);
    this.pose[at + 2] += this.roll.value;
  }
}
