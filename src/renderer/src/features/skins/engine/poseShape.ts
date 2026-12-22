import { clamp, type Vec3 } from "./math";
import {
  createPose,
  moveJoint,
  turnJoint,
  type Pose,
} from "./pose";
import { CAPE_REST_ANGLE } from "./rig";

export const POSE_JOINTS = [
  "torso",
  "head",
  "rightArm",
  "leftArm",
  "rightLeg",
  "leftLeg",
] as const;

export type PoseJoint = (typeof POSE_JOINTS)[number];

export interface PoseShape {
  joints: Record<PoseJoint, Vec3>;
  lift: number;
}

export interface SavedPose {
  id: string;
  name: string;
  shape: PoseShape;
}

export const POSE_FORMAT_VERSION = 1;
export const MAX_SAVED_POSES = 24;
export const MAX_POSE_NAME = 24;

const MAX_LIFT = 32;

const LIMITS: Record<PoseJoint, [Vec3, Vec3]> = {
  torso: [
    [-0.8, -Math.PI, -0.8],
    [1.7, Math.PI, 0.8],
  ],
  head: [
    [-Math.PI, -Math.PI, -Math.PI],
    [Math.PI, Math.PI, Math.PI],
  ],
  rightArm: [
    [-Math.PI, -Math.PI, -Math.PI],
    [Math.PI, Math.PI, Math.PI],
  ],
  leftArm: [
    [-Math.PI, -Math.PI, -Math.PI],
    [Math.PI, Math.PI, Math.PI],
  ],
  rightLeg: [
    [-2.2, -Math.PI, -1.4],
    [1.6, Math.PI, 1.4],
  ],
  leftLeg: [
    [-2.2, -Math.PI, -1.4],
    [1.6, Math.PI, 1.4],
  ],
};

export const POSE_PRESETS = [
  "sit",
  "victory",
  "bow",
  "dance",
  "zombie",
  "salute",
] as const;

export type PosePreset = (typeof POSE_PRESETS)[number];

export function restShape(): PoseShape {
  return {
    joints: {
      torso: [0, 0, 0],
      head: [0, 0, 0],
      rightArm: [0, 0, -0.06],
      leftArm: [0, 0, 0.06],
      rightLeg: [0, 0, 0],
      leftLeg: [0, 0, 0],
    },
    lift: 0,
  };
}

function shaped(
  joints: Partial<Record<PoseJoint, Vec3>>,
  lift = 0,
): PoseShape {
  const rest = restShape();

  return { joints: { ...rest.joints, ...joints }, lift };
}

const PRESET_SHAPES: Record<PosePreset, PoseShape> = {
  sit: shaped(
    {
      rightLeg: [-1.45, 0, -0.2],
      leftLeg: [-1.45, 0, 0.2],
      rightArm: [-0.62, 0, 0.12],
      leftArm: [-0.62, 0, -0.12],
    },
    -10,
  ),
  victory: shaped({
    torso: [-0.06, 0, 0],
    head: [-0.22, 0, 0],
    rightArm: [Math.PI, 0, -0.42],
    leftArm: [Math.PI, 0, 0.42],
    rightLeg: [0, 0, -0.12],
    leftLeg: [0, 0, 0.12],
  }),
  bow: shaped({
    torso: [0.85, 0, 0],
    head: [0.25, 0, 0],
    rightArm: [-0.95, 0, 0.62],
    leftArm: [0.7, 0, 0.2],
  }),
  dance: shaped({
    torso: [0, 0.2, -0.16],
    head: [-0.12, 0.3, 0.1],
    rightArm: [-0.2, 0, -1.25],
    leftArm: [Math.PI, 0, 0.55],
    rightLeg: [-0.55, 0, -0.18],
    leftLeg: [0.12, 0, 0.1],
  }),
  zombie: shaped({
    head: [0.12, 0, 0.12],
    rightArm: [-1.5, 0.08, 0],
    leftArm: [-1.62, -0.08, 0],
    rightLeg: [0.22, 0, 0],
    leftLeg: [-0.22, 0, 0],
  }),
  salute: shaped({
    head: [-0.06, 0, 0],
    rightArm: [-2.5, 0, 0.1],
    leftArm: [0, 0, 0.03],
  }),
};

export function presetShape(preset: PosePreset): PoseShape {
  return cloneShape(PRESET_SHAPES[preset]);
}

export function cloneShape(shape: PoseShape): PoseShape {
  return {
    joints: Object.fromEntries(
      POSE_JOINTS.map((joint) => [joint, [...shape.joints[joint]]]),
    ) as Record<PoseJoint, Vec3>,
    lift: shape.lift,
  };
}

export function limitJoint(joint: PoseJoint, rotation: Vec3): Vec3 {
  const [low, high] = LIMITS[joint];

  return rotation.map((value, axis) =>
    clamp(value, low[axis], high[axis]),
  ) as Vec3;
}

const MIRRORED: Partial<Record<PoseJoint, PoseJoint>> = {
  rightArm: "leftArm",
  leftArm: "rightArm",
  rightLeg: "leftLeg",
  leftLeg: "rightLeg",
};

export function withJoint(
  shape: PoseShape,
  joint: PoseJoint,
  rotation: Vec3,
  mirrored = false,
): PoseShape {
  const next = cloneShape(shape);
  next.joints[joint] = limitJoint(joint, rotation);
  const other = mirrored ? MIRRORED[joint] : undefined;
  if (other) {
    const [rx, ry, rz] = next.joints[joint];
    next.joints[other] = [rx, -ry, -rz];
  }

  return next;
}

export function shapeToPose(shape: PoseShape): Pose {
  const pose = createPose();
  for (const joint of POSE_JOINTS) turnJoint(pose, joint, ...shape.joints[joint]);
  moveJoint(pose, "root", 0, shape.lift, 0);

  const lean = shape.joints.torso[0];
  turnJoint(
    pose,
    "cape",
    CAPE_REST_ANGLE + Math.max(0, -lean) + Math.max(0, lean * 0.12),
    Math.PI,
    0,
  );

  return pose;
}

function readNumber(value: unknown, low: number, high: number): number | null {
  return typeof value === "number" && Number.isFinite(value)
    ? clamp(value, low, high)
    : null;
}

function readShape(value: unknown): PoseShape | null {
  if (typeof value !== "object" || value === null) return null;
  const { joints, lift } = value as { joints?: unknown; lift?: unknown };
  if (typeof joints !== "object" || joints === null) return null;

  const shape = restShape();
  for (const joint of POSE_JOINTS) {
    const raw = (joints as Record<string, unknown>)[joint];
    if (raw === undefined) continue;
    if (!Array.isArray(raw) || raw.length !== 3) return null;

    const rotation = raw.map((part) => readNumber(part, -Math.PI, Math.PI));
    if (rotation.some((part) => part === null)) return null;
    shape.joints[joint] = limitJoint(joint, rotation as Vec3);
  }
  shape.lift = readNumber(lift, -MAX_LIFT, MAX_LIFT) ?? 0;

  return shape;
}

export function poseName(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_POSE_NAME);
}

export function parsePoses(text: string | null): SavedPose[] {
  if (!text) return [];

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return [];
  }
  if (typeof raw !== "object" || raw === null) return [];
  const { version, poses } = raw as { version?: unknown; poses?: unknown };
  if (version !== POSE_FORMAT_VERSION || !Array.isArray(poses)) return [];

  const seen = new Set<string>();
  const found: SavedPose[] = [];
  for (const entry of poses as Record<string, unknown>[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { id, name } = entry;
    const shape = readShape(entry.shape);
    if (typeof id !== "string" || !id || seen.has(id)) continue;
    if (typeof name !== "string" || !poseName(name) || !shape) continue;

    seen.add(id);
    found.push({ id, name: poseName(name), shape });
    if (found.length === MAX_SAVED_POSES) break;
  }

  return found;
}

const rounded = (value: number) => Math.round(value * 1000) / 1000;

export function serializePoses(poses: SavedPose[]): string {
  return JSON.stringify({
    version: POSE_FORMAT_VERSION,
    poses: poses.slice(0, MAX_SAVED_POSES).map(({ id, name, shape }) => ({
      id,
      name,
      shape: {
        lift: rounded(shape.lift),
        joints: Object.fromEntries(
          POSE_JOINTS.map((joint) => [
            joint,
            shape.joints[joint].map(rounded),
          ]),
        ),
      },
    })),
  });
}
