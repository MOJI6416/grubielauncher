import { mix, mixVec, type Vec } from "./math";

export type HeadPose =
  | "front"
  | "tilt-l"
  | "tilt-r"
  | "down"
  | "up"
  | "side"
  | "back";

export type Eyes =
  | "open"
  | "half"
  | "closed"
  | "happy"
  | "wide"
  | "focus"
  | "sad"
  | "dizzy"
  | "heart"
  | "star";

export type Mouth =
  | "smile"
  | "grin"
  | "flat"
  | "worry"
  | "o"
  | "talk"
  | "effort"
  | "yawn";

export type Palm = "fist" | "open" | "point" | "under" | "none";

export type Layer = "back" | "body" | "hand" | "front";

export type Anchor = "world" | "body" | "head" | "handL" | "handR" | "hands";

export interface Item {
  part: string;
  at: Vec;
  on: Anchor;
  layer: Layer;
  blink?: string;
}

export interface Pose {
  x: number;
  air: number;
  sway: number;
  dip: number;
  head: Vec;
  look: Vec;
  handL: Vec;
  handR: Vec;
  footL: Vec;
  footR: Vec;
  cube: Vec;
  pile: number;
  pileShape: "stack" | "rubble";
  cubeSpin: number;
  headPose: HeadPose;
  eyes: Eyes;
  mouth: Mouth | null;
  palmL: Palm;
  palmR: Palm;
  body: "front" | "side" | "back";
  feet: "front" | "side" | "sole";
  toeL: boolean;
  toeR: boolean;
  glow: "dim" | "on" | "bright";
  cubeMode: "spin" | "face" | "off" | "none";
  missing: "l" | "r" | null;
  items: readonly Item[];
}

export const REST: Pose = {
  x: 0,
  air: 0,
  sway: 0,
  dip: 0,
  head: [0, 0],
  look: [0, 0],
  handL: [0, 0],
  handR: [0, 0],
  footL: [0, 0],
  footR: [0, 0],
  cube: [0, 0],
  pile: 0,
  pileShape: "stack",
  cubeSpin: 0.35,
  headPose: "front",
  eyes: "open",
  mouth: "smile",
  palmL: "fist",
  palmR: "fist",
  body: "front",
  feet: "front",
  toeL: false,
  toeR: false,
  glow: "on",
  cubeMode: "spin",
  missing: null,
  items: [],
};

export function blendPose(from: Pose, to: Pose, t: number): Pose {
  if (t >= 1) return to;
  const shape = t < 0.5 ? from : to;
  return {
    ...shape,
    x: mix(from.x, to.x, t),
    air: mix(from.air, to.air, t),
    sway: mix(from.sway, to.sway, t),
    dip: mix(from.dip, to.dip, t),
    head: mixVec(from.head, to.head, t),
    look: mixVec(from.look, to.look, t),
    handL: mixVec(from.handL, to.handL, t),
    handR: mixVec(from.handR, to.handR, t),
    footL: mixVec(from.footL, to.footL, t),
    footR: mixVec(from.footR, to.footR, t),
    cube: mixVec(from.cube, to.cube, t),
    pile: mix(from.pile, to.pile, t),
    cubeSpin: mix(from.cubeSpin, to.cubeSpin, t),
  };
}
