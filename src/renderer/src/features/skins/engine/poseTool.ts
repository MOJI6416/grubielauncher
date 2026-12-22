import type { Actor } from "./actor";
import { headGaze, headRotation } from "./animator";
import type { PointerTool } from "./controls";
import { clamp, transformPoint, untransformDirection, type Vec3 } from "./math";
import { pickLimb, pointOnSphere, type LimbHit } from "./picking";
import {
  restShape,
  shapeToPose,
  withJoint,
  type PoseJoint,
  type PoseShape,
} from "./poseShape";
import { BONE, limbBox, type BoneName, type LimbName } from "./rig";
import { projectPoint } from "./camera";
import type { SkinViewer } from "./viewer";

const HEAD_PER_PIXEL = 0.012;
const HEAD_YAW_LIMIT = 1.45;
const HEAD_PITCH_LIMIT = 1.2;
const TORSO_REACH = 12;
const DOUBLE_CLICK_MS = 350;
const DOUBLE_CLICK_PX = 6;

const JOINT_OF: Record<LimbName, PoseJoint> = {
  head: "head",
  body: "torso",
  rightArm: "rightArm",
  leftArm: "leftArm",
  rightLeg: "rightLeg",
  leftLeg: "leftLeg",
};

const PARENT_OF: Record<PoseJoint, BoneName> = {
  torso: "root",
  head: "torso",
  rightArm: "torso",
  leftArm: "torso",
  rightLeg: "root",
  leftLeg: "root",
};

export function limbRotation(direction: Vec3): Vec3 {
  const [x, y, z] = direction;

  return [Math.atan2(-z, -y), 0, Math.asin(clamp(x, -1, 1))];
}

export function torsoRotation(direction: Vec3): Vec3 {
  const [x, y, z] = direction;

  return [Math.atan2(z, y), 0, -Math.asin(clamp(x, -1, 1))];
}

interface Grab {
  joint: PoseJoint;
  startX: number;
  startY: number;
  tipX: number;
  tipY: number;
  reach: number;
  behind: boolean;
  gaze: { yaw: number; pitch: number };
}

export interface PoseToolOptions {
  viewer: SkinViewer;
  actor: Actor;
  shape: PoseShape;
  mirrored: boolean;
  onChange: (shape: PoseShape) => void;
  onHover: (limb: LimbName | null) => void;
}

export class PoseTool implements PointerTool {
  mirrored: boolean;
  private shape: PoseShape;
  private grab: Grab | null = null;
  private hovered: LimbName | null = null;
  private lastClick: {
    at: number;
    x: number;
    y: number;
    limb: LimbName;
  } | null = null;

  constructor(private readonly options: PoseToolOptions) {
    this.shape = options.shape;
    this.mirrored = options.mirrored;
  }

  setShape(shape: PoseShape): void {
    this.shape = shape;
  }

  private pick(event: PointerEvent): LimbHit | null {
    const { viewer, actor } = this.options;

    return pickLimb(
      viewer.ray(event.clientX, event.clientY),
      actor.bones,
      actor.model,
    );
  }

  private hover(limb: LimbName | null): void {
    if (this.hovered === limb) return;
    this.hovered = limb;
    this.options.onHover(limb);
  }

  down(event: PointerEvent): boolean {
    const hit = this.pick(event);
    if (!hit) return false;

    const now = performance.now();
    const last = this.lastClick;
    this.lastClick = {
      at: now,
      x: event.clientX,
      y: event.clientY,
      limb: hit.limb,
    };
    if (
      last &&
      last.limb === hit.limb &&
      now - last.at < DOUBLE_CLICK_MS &&
      Math.hypot(event.clientX - last.x, event.clientY - last.y) <
        DOUBLE_CLICK_PX
    ) {
      this.lastClick = null;
      const joint = JOINT_OF[hit.limb];
      this.apply(joint, restShape().joints[joint]);
      return true;
    }

    this.grab = this.startGrab(hit.limb, event);
    this.hover(hit.limb);

    return true;
  }

  private startGrab(limb: LimbName, event: PointerEvent): Grab {
    const { viewer, actor } = this.options;
    const { camera } = viewer;
    const joint = JOINT_OF[limb];
    const bone = joint === "torso" ? BONE.torso : BONE[limb];
    const reach =
      joint === "torso"
        ? TORSO_REACH
        : Math.abs(limbBox(limb, actor.model).center[1]) + 4;
    const tip = transformPoint(actor.bones, bone * 16, [
      0,
      joint === "torso" ? reach : -reach,
      0,
    ]);
    const pivot = transformPoint(actor.bones, bone * 16, [0, 0, 0]);
    const place = projectPoint(camera, viewer.aspect, tip);
    const box = viewer.canvas.getBoundingClientRect();

    return {
      joint,
      startX: event.clientX,
      startY: event.clientY,
      tipX: box.left + place.x * box.width,
      tipY: box.top + place.y * box.height,
      reach,
      behind:
        place.depth > projectPoint(camera, viewer.aspect, pivot).depth + 0.5,
      gaze: headGaze(this.shape.joints.head),
    };
  }

  move(event: PointerEvent): void {
    const { grab } = this;
    if (!grab) {
      this.hover(this.pick(event)?.limb ?? null);
      return;
    }

    const dx = event.clientX - grab.startX;
    const dy = event.clientY - grab.startY;
    if (grab.joint === "head") {
      this.apply(
        "head",
        headRotation({
          yaw: clamp(
            grab.gaze.yaw + dx * HEAD_PER_PIXEL,
            -HEAD_YAW_LIMIT,
            HEAD_YAW_LIMIT,
          ),
          pitch: clamp(
            grab.gaze.pitch + dy * HEAD_PER_PIXEL,
            -HEAD_PITCH_LIMIT,
            HEAD_PITCH_LIMIT,
          ),
        }),
      );
      return;
    }

    const { viewer, actor } = this.options;
    const { bones } = actor;
    const pivot = transformPoint(bones, BONE[grab.joint] * 16, [0, 0, 0]);
    const { direction, missed } = pointOnSphere(
      viewer.ray(grab.tipX + dx, grab.tipY + dy),
      pivot,
      grab.reach,
      grab.behind,
    );
    if (missed) grab.behind = false;

    const local = untransformDirection(
      bones,
      BONE[PARENT_OF[grab.joint]] * 16,
      direction,
    );
    this.apply(
      grab.joint,
      grab.joint === "torso" ? torsoRotation(local) : limbRotation(local),
    );
  }

  up(): void {
    this.grab = null;
  }

  leave(): void {
    if (!this.grab) this.hover(null);
  }

  private apply(joint: PoseJoint, rotation: Vec3): void {
    const { viewer, actor, onChange } = this.options;
    this.shape = withJoint(
      this.shape,
      joint,
      joint === "head" ? rotation : [rotation[0], 0, rotation[2]],
      this.mirrored,
    );
    actor.animator.hold(shapeToPose(this.shape), false);
    viewer.invalidate();
    onChange(this.shape);
  }
}
