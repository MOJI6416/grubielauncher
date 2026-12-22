import { add, clamp, mixVec, type Vec } from "./math";
import type { Anchor, HeadPose, Item, Palm, Pose } from "./pose";

export interface SheetPart {
  x: number;
  y: number;
  w: number;
  h: number;
  px: number;
  py: number;
}

export interface HeadPoints {
  eyeL?: Vec;
  eyeR?: Vec;
  mouth?: Vec;
  cube: Vec;
  hat: Vec;
}

export interface Sheet {
  width: number;
  height: number;
  parts: Readonly<Record<string, SheetPart>>;
  heads: Readonly<Record<string, HeadPoints>>;
  rest: Readonly<Record<string, Vec>>;
}

export interface Sprite {
  part: string;
  x: number;
  y: number;
}

type Stone =
  | "head"
  | "torso"
  | "armL"
  | "armR"
  | "handL"
  | "handR"
  | "legL"
  | "legR"
  | "footL"
  | "footR";

type Layout = Readonly<Record<Stone, Vec>>;

const REST_NAMES: Record<Stone, string> = {
  head: "head-front",
  torso: "torso",
  armL: "arm-l",
  armR: "arm-r",
  handL: "fist-l",
  handR: "fist-r",
  legL: "leg-l",
  legR: "leg-r",
  footL: "foot-l",
  footR: "foot-r",
};

const PILES: Record<Pose["pileShape"], Layout> = {
  stack: {
    head: [0, -13],
    torso: [0, 0],
    armL: [-14, -15],
    armR: [14, -15],
    handL: [-15, -8],
    handR: [15, -8],
    legL: [-7, -6],
    legR: [7, -6],
    footL: [-8, -4],
    footR: [8, -4],
  },
  rubble: {
    head: [3, -3],
    torso: [-13, 0],
    armL: [-27, -8],
    armR: [25, -8],
    handL: [-23, -9],
    handR: [27, -9],
    legL: [-16, -13],
    legR: [18, -6],
    footL: [-6, -4],
    footR: [14, -4],
  },
};

const TURNED: Partial<Record<Stone, Vec>> = {
  armL: [9, 0],
  handL: [10, 0],
  armR: [-9, 0],
  handR: [-10, 0],
  legL: [4, 0],
  footL: [4, 0],
  legR: [-3, 0],
  footR: [-3, 0],
};

function restLayout(sheet: Sheet): Layout {
  return Object.fromEntries(
    Object.entries(REST_NAMES).map(([stone, name]) => [stone, sheet.rest[name]]),
  ) as Record<Stone, Vec>;
}

function shoulder(hand: Vec): Vec {
  return [clamp(hand[0] * 0.5, -7, 7), clamp(hand[1] * 0.42, -10, 4)];
}

function place(pose: Pose, sheet: Sheet): Record<Stone, Vec> {
  const rest = restLayout(sheet);
  const turn = (stone: Stone): Vec =>
    pose.body === "side" ? (TURNED[stone] ?? [0, 0]) : [0, 0];
  const world: Vec = [pose.x, -pose.air];
  const body: Vec = [pose.x + pose.sway, pose.dip - pose.air];
  const foot = (stone: "footL" | "footR", offset: Vec): Vec =>
    add(add(add(rest[stone], turn(stone)), world), offset);
  const footL = foot("footL", pose.footL);
  const footR = foot("footR", pose.footR);
  const leg = (stone: "legL" | "legR", from: "footL" | "footR", at: Vec): Vec => {
    const hip = add(add(rest[stone], turn(stone)), body);
    const ankle = add(at, [
      rest[stone][0] - rest[from][0],
      rest[stone][1] - rest[from][1],
    ]);
    return mixVec(hip, ankle, 0.55);
  };
  const arm = (stone: "armL" | "armR", hand: Vec): Vec =>
    add(add(add(rest[stone], turn(stone)), body), shoulder(hand));
  const hand = (stone: "handL" | "handR", offset: Vec): Vec =>
    add(add(add(rest[stone], turn(stone)), body), offset);

  const standing: Record<Stone, Vec> = {
    head: add(add(rest.head, body), pose.head),
    torso: add(rest.torso, body),
    armL: arm("armL", pose.handL),
    armR: arm("armR", pose.handR),
    handL: hand("handL", pose.handL),
    handR: hand("handR", pose.handR),
    legL: leg("legL", "footL", footL),
    legR: leg("legR", "footR", footR),
    footL,
    footR,
  };
  if (pose.pile === 0) return standing;

  const pile = PILES[pose.pileShape];
  const fallen: Partial<Record<Stone, Vec>> = {
    head: add(pile.head, pose.head),
    handL: add(pile.handL, pose.handL),
    handR: add(pile.handR, pose.handR),
  };
  return Object.fromEntries(
    Object.entries(standing).map(([stone, at]) => [
      stone,
      mixVec(at, add(fallen[stone as Stone] ?? pile[stone as Stone], world), pose.pile),
    ]),
  ) as Record<Stone, Vec>;
}

function palmPart(palm: Palm, side: "l" | "r"): string {
  if (palm === "fist") return `fist-${side}`;
  return `hand-${palm}-${side}`;
}

const HEAD_PARTS: Record<HeadPose, string> = {
  front: "head-front",
  "tilt-l": "head-tilt-l",
  "tilt-r": "head-tilt-r",
  down: "head-down",
  up: "head-up",
  side: "head-side",
  back: "head-back",
};

const PAIRED_EYES = new Set(["focus", "sad"]);

export interface Outfit {
  hat?: string | null;
  scarf?: boolean;
  glasses?: boolean;
}

export interface CubeState {
  at: Vec;
  part: string;
}

export function cubeHome(pose: Pose, sheet: Sheet): Vec {
  const head = place(pose, sheet).head;
  const name = HEAD_PARTS[pose.headPose];
  const part = sheet.parts[name];
  const point = sheet.heads[name].cube;
  return [
    head[0] - part.px + point[0] + pose.cube[0],
    head[1] - part.py + point[1] + pose.cube[1],
  ];
}

export function drawPuppet(
  pose: Pose,
  sheet: Sheet,
  outfit: Outfit = {},
  cube: CubeState | null = null,
): Sprite[] {
  const at = place(pose, sheet);
  const sprites: Sprite[] = [];
  const put = (part: string, [x, y]: Vec): void => {
    const source = sheet.parts[part];
    if (!source) return;
    sprites.push({
      part,
      x: Math.round(x) - source.px,
      y: Math.round(y) - source.py,
    });
  };

  const headName = HEAD_PARTS[pose.headPose];
  const headPart = sheet.parts[headName];
  const points = sheet.heads[headName];
  const headCorner: Vec = [
    Math.round(at.head[0]) - headPart.px,
    Math.round(at.head[1]) - headPart.py,
  ];
  const anchors: Record<Anchor, Vec> = {
    world: [pose.x, -pose.air],
    body: [pose.x + pose.sway, pose.dip - pose.air],
    head: add(headCorner, points.hat),
    handL: at.handL,
    handR: at.handR,
    hands: mixVec(at.handL, at.handR, 0.5),
  };
  const putItem = (entry: Item): void =>
    put(entry.part, add(anchors[entry.on], entry.at));
  const layer = (name: Item["layer"], on?: Anchor): void => {
    for (const entry of pose.items) {
      if (entry.layer !== name) continue;
      const held = entry.on === "handL" || entry.on === "handR";
      if (name === "hand" && (on ? entry.on !== on : held)) continue;
      putItem(entry);
    }
  };

  const hand = (side: "l" | "r"): void => {
    if (pose.missing === side) return;
    const key = side === "l" ? "handL" : "handR";
    const palm = side === "l" ? pose.palmL : pose.palmR;
    layer("hand", key);
    if (palm === "none") return;
    put(palmPart(palm, pose.body === "side" ? "r" : side), at[key]);
  };
  const upperArm = (side: "l" | "r"): void => {
    if (pose.missing === side) return;
    put(`arm-${side}`, side === "l" ? at.armL : at.armR);
  };
  const foot = (side: "l" | "r"): void => {
    const position = side === "l" ? at.footL : at.footR;
    const toe = side === "l" ? pose.toeL : pose.toeR;
    if (pose.feet === "side") put(toe ? "foot-side-up" : "foot-side", position);
    else if (pose.feet === "sole") put(`sole-${side}`, position);
    else put(`foot-${side}`, position);
  };
  const head = (): void => {
    layer("back", undefined);
    put(headName, at.head);
    if (points.eyeL && points.eyeR) {
      const look: Vec = [
        clamp(Math.round(pose.look[0]), -2, 2),
        clamp(Math.round(pose.look[1]), -2, 2),
      ];
      const paired = PAIRED_EYES.has(pose.eyes);
      const eye = (side: "l" | "r"): string =>
        paired ? `eye-${pose.eyes}-${side}` : `eye-${pose.eyes}`;
      put(eye("l"), add(add(headCorner, points.eyeL), look));
      put(eye("r"), add(add(headCorner, points.eyeR), look));
      if (outfit.glasses) {
        put("glasses", [
          headCorner[0] + (points.eyeL[0] + points.eyeR[0]) / 2,
          headCorner[1] + (points.eyeL[1] + points.eyeR[1]) / 2,
        ]);
      }
      if (pose.mouth && points.mouth) {
        put(`mouth-${pose.mouth}`, [
          headCorner[0] + points.mouth[0] + Math.round(look[0] / 2),
          headCorner[1] + points.mouth[1] + Math.round(look[1] / 2),
        ]);
      }
    }
    if (outfit.hat) put(outfit.hat, add(headCorner, points.hat));
  };
  const torso = (): void => {
    put(
      pose.body === "side"
        ? "torso-side"
        : pose.body === "back"
          ? "torso-back"
          : "torso",
      at.torso,
    );
    if (pose.body !== "back") {
      put(
        pose.body === "side" ? "g-side" : `g-${pose.glow}`,
        add(at.torso, [
          sheet.rest["g-on"][0] - sheet.rest.torso[0],
          sheet.rest["g-on"][1] - sheet.rest.torso[1],
        ]),
      );
    }
    if (pose.missing) {
      const joint = sheet.rest[`arm-${pose.missing}`];
      put(
        `socket-${pose.missing}`,
        add(at.torso, [
          joint[0] - sheet.rest.torso[0],
          joint[1] - sheet.rest.torso[1],
        ]),
      );
    }
  };

  const sitting = pose.feet === "sole";
  if (pose.body === "side") {
    upperArm("r");
    hand("r");
    put("leg-r", at.legR);
    foot("r");
    put("leg-l", at.legL);
    foot("l");
    torso();
    if (outfit.scarf) put("scarf", at.head);
    head();
    layer("hand");
    upperArm("l");
    hand("l");
  } else {
    if (!sitting) {
      put("leg-l", at.legL);
      put("leg-r", at.legR);
      foot("l");
      foot("r");
    }
    upperArm("l");
    upperArm("r");
    torso();
    if (outfit.scarf) put("scarf", at.head);
    head();
    if (sitting) {
      foot("l");
      foot("r");
    }
    layer("hand");
    hand("l");
    hand("r");
  }
  if (cube) put(cube.part, cube.at);
  layer("front");
  return sprites;
}
