import type { Vec3 } from "./math";

export const BONES = [
  "root",
  "torso",
  "head",
  "body",
  "rightArm",
  "leftArm",
  "rightLeg",
  "leftLeg",
  "cape",
  "elytra",
  "leftWing",
  "rightWing",
  "nameTag",
] as const;

export type BoneName = (typeof BONES)[number];

export const BONE_COUNT = BONES.length;

export const BONE = Object.fromEntries(
  BONES.map((name, index) => [name, index]),
) as Record<BoneName, number>;

interface BoneRest {
  parent: BoneName | null;
  pivot: Vec3;
  rotation?: Vec3;
}

export const CAPE_REST_ANGLE = (10.8 * Math.PI) / 180;
export const WING_REST_ANGLE = 0.2617994;

const WING_REST_YAW = 0.01;

export const BONE_REST: Record<BoneName, BoneRest> = {
  root: { parent: null, pivot: [0, 0, 0] },
  torso: { parent: "root", pivot: [0, -4, 0] },
  head: { parent: "torso", pivot: [0, 8, 0] },
  body: { parent: "torso", pivot: [0, 2, 0] },
  rightArm: { parent: "torso", pivot: [-5, 6, 0] },
  leftArm: { parent: "torso", pivot: [5, 6, 0] },
  rightLeg: { parent: "root", pivot: [-1.9, -4, -0.1] },
  leftLeg: { parent: "root", pivot: [1.9, -4, -0.1] },
  cape: {
    parent: "torso",
    pivot: [0, 8, -2],
    rotation: [CAPE_REST_ANGLE, Math.PI, 0],
  },
  elytra: { parent: "torso", pivot: [0, 8, -2] },
  leftWing: {
    parent: "elytra",
    pivot: [5, 8, -2],
    rotation: [WING_REST_ANGLE, WING_REST_YAW, WING_REST_ANGLE],
  },
  rightWing: {
    parent: "elytra",
    pivot: [-5, 8, -2],
    rotation: [WING_REST_ANGLE, -WING_REST_YAW, -WING_REST_ANGLE],
  },
  nameTag: { parent: null, pivot: [0, 20, 0] },
};

export const BONE_DEPTH_BIAS: Record<BoneName, number> = {
  root: 0,
  torso: 0,
  head: 0,
  body: 0,
  rightArm: 1,
  leftArm: 1,
  rightLeg: 1,
  leftLeg: 2,
  cape: 0,
  elytra: 0,
  leftWing: 0,
  rightWing: 1,
  nameTag: 0,
};

export type SkinModel = "classic" | "slim";

export interface BoxShape {
  bone: BoneName;
  center: Vec3;
  size: Vec3;
  texels: Vec3;
  uv: [number, number];
  mirror?: boolean;
}

export type LimbName =
  | "head"
  | "body"
  | "rightArm"
  | "leftArm"
  | "rightLeg"
  | "leftLeg";

export const LIMBS: LimbName[] = [
  "head",
  "body",
  "rightArm",
  "leftArm",
  "rightLeg",
  "leftLeg",
];

export const OUTER_UV: Record<LimbName, [number, number]> = {
  head: [32, 0],
  body: [16, 32],
  rightArm: [40, 32],
  leftArm: [48, 48],
  rightLeg: [0, 32],
  leftLeg: [0, 48],
};

const INNER_UV: Record<LimbName, [number, number]> = {
  head: [0, 0],
  body: [16, 16],
  rightArm: [40, 16],
  leftArm: [32, 48],
  rightLeg: [0, 16],
  leftLeg: [16, 48],
};

export function limbBox(limb: LimbName, model: SkinModel): BoxShape {
  const arm = model === "slim" ? 3 : 4;
  const uv = INNER_UV[limb];

  switch (limb) {
    case "head":
      return box(limb, [0, 4, 0], [8, 8, 8], uv);
    case "body":
      return box(limb, [0, 0, 0], [8, 12, 4], uv);
    case "rightArm":
      return box(limb, [1 - arm / 2, -4, 0], [arm, 12, 4], uv);
    case "leftArm":
      return box(limb, [arm / 2 - 1, -4, 0], [arm, 12, 4], uv);
    default:
      return box(limb, [0, -6, 0], [4, 12, 4], uv);
  }
}

function box(
  bone: LimbName,
  center: Vec3,
  texels: Vec3,
  uv: [number, number],
): BoxShape {
  return { bone, center, size: texels, texels, uv };
}

export function inflateBox(shape: BoxShape, amount: number): BoxShape {
  return {
    ...shape,
    size: shape.size.map((side) => side + amount * 2) as Vec3,
  };
}

export function outerBox(limb: LimbName, model: SkinModel): BoxShape {
  return {
    ...inflateBox(limbBox(limb, model), limb === "head" ? 0.5 : 0.25),
    uv: OUTER_UV[limb],
  };
}

export const CAPE_BOX: BoxShape = {
  bone: "cape",
  center: [0, -8, 0.5],
  size: [10, 16, 1],
  texels: [10, 16, 1],
  uv: [0, 0],
};

export const WING_BOXES: BoxShape[] = [
  {
    bone: "leftWing",
    center: [-5, -10, -1],
    size: [12, 22, 4],
    texels: [10, 20, 2],
    uv: [22, 0],
  },
  {
    bone: "rightWing",
    center: [5, -10, -1],
    size: [12, 22, 4],
    texels: [10, 20, 2],
    uv: [22, 0],
    mirror: true,
  },
];

export interface BoxFace {
  normal: Vec3;
  right: Vec3;
  down: Vec3;
  mirrored: boolean;
}

export const BOX_FACES: BoxFace[] = [
  { normal: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0], mirrored: false },
  { normal: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0], mirrored: false },
  { normal: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1], mirrored: false },
  { normal: [0, -1, 0], right: [1, 0, 0], down: [0, 0, 1], mirrored: true },
  { normal: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0], mirrored: false },
  { normal: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0], mirrored: false },
];

export interface FaceRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function faceRects(shape: BoxShape): FaceRect[] {
  const [u, v] = shape.uv;
  const [width, height, depth] = shape.texels;

  return [
    { x: u + depth + width, y: v + depth, width: depth, height },
    { x: u, y: v + depth, width: depth, height },
    { x: u + depth, y: v, width, height: depth },
    { x: u + depth + width, y: v, width, height: depth },
    { x: u + depth, y: v + depth, width, height },
    { x: u + depth * 2 + width, y: v + depth, width, height },
  ];
}

export function axisOf(direction: Vec3): 0 | 1 | 2 {
  return direction[0] !== 0 ? 0 : direction[1] !== 0 ? 1 : 2;
}

export function facePoint(
  shape: BoxShape,
  face: BoxFace,
  across: number,
  downward: number,
): Vec3 {
  const point: Vec3 = [...shape.center];

  for (let axis = 0; axis < 3; axis += 1) {
    const half = shape.size[axis] / 2;
    point[axis] +=
      half *
      (face.normal[axis] +
        face.right[axis] * (across * 2 - 1) +
        face.down[axis] * (downward * 2 - 1));
  }

  return point;
}
