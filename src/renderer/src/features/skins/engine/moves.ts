import type { Frame, Move, Shape } from "./keyframes";
import type { Vec3 } from "./math";

type Side = "right" | "left";
type Pair = Pick<Shape, "rightArm" | "leftArm">;

const QUARTER = Math.PI / 2;
const HALF = Math.PI;
const FULL = Math.PI * 2;
const SHOULDER_X = 5;
const SHOULDER_Y = 6;
const LEG_LENGTH = 12;

function reach(side: Side, x: number, y: number, z: number): Vec3 {
  const dx = x - (side === "right" ? -SHOULDER_X : SHOULDER_X);
  const dy = y - SHOULDER_Y;
  const swing = Math.atan2(-z, -dy);

  return [
    swing > 2 ? swing - FULL : swing,
    0,
    Math.asin(dx / Math.hypot(dx, dy, z)),
  ];
}

function arms(swing: number, out = 0.06, twist = 0): Pair {
  return { rightArm: [swing, -twist, -out], leftArm: [swing, twist, out] };
}

function hands(x: number, y: number, z: number): Pair {
  return {
    rightArm: reach("right", -x, y, z),
    leftArm: reach("left", x, y, z),
  };
}

function stance(width: number, swing = 0): Shape {
  return { rightLeg: [swing, 0, -width], leftLeg: [swing, 0, width] };
}

function hips(x: number, width = 0): Shape {
  const lean = -x / LEG_LENGTH;

  return {
    shift: [x, 0, 0],
    rightLeg: [0, 0, lean - width],
    leftLeg: [0, 0, lean + width],
  };
}

function flip(value: Vec3 | undefined): Vec3 | undefined {
  return value && [value[0], -value[1], -value[2]];
}

function mirror(frame: Frame, delay = 0): Frame {
  const { at, ease, shift, shoulders } = frame;

  return {
    at: at + delay,
    ease,
    turn: flip(frame.turn),
    shift: shift && [-shift[0], shift[1], shift[2]],
    torso: flip(frame.torso),
    head: flip(frame.head),
    rightArm: flip(frame.leftArm),
    leftArm: flip(frame.rightArm),
    rightLeg: flip(frame.leftLeg),
    leftLeg: flip(frame.rightLeg),
    shoulders: shoulders && [shoulders[1], shoulders[0], 0],
  };
}

function sides(beats: number, frames: Frame[]): Frame[] {
  return [...frames, ...frames.map((frame) => mirror(frame, beats))];
}

function every(
  count: number,
  step: number,
  from: number,
  frame: (even: boolean, index: number) => Omit<Frame, "at">,
): Frame[] {
  return Array.from({ length: count }, (_, index) => ({
    at: from + index * step,
    ...frame(index % 2 === 0, index),
  }));
}

const STAND: Shape = {
  turn: [0, 0, 0],
  shift: [0, 0, 0],
  torso: [0, 0, 0],
  head: [0, 0, 0],
  ...arms(0),
  ...stance(0),
};

const RIGHT_UP: Shape = {
  torso: [-0.04, 0.05, -0.08],
  head: [0.04, -0.05, 0.14],
  rightArm: [-2.05, 0, -0.24],
  leftArm: [-0.95, 0, 0.24],
  shoulders: [0.9, -0.4, 0],
  shift: [0.5, 0, 0],
};

const LEFT_UP: Shape = mirror({ at: 0, ...RIGHT_UP });

function sixSeven(): Frame[] {
  return [0, 1, 2, 3, 4, 4.7, 5.4, 6.1, 7].map((at, index) => ({
    ...(index % 2 === 0 && index < 8 ? RIGHT_UP : LEFT_UP),
    ...stance(0.08),
    at,
  }));
}

function floss(): Frame[] {
  const swing = (at: number, front: boolean, side: number): Frame => {
    const near: Vec3 = [0, 0, side * 0.95];
    const far: Vec3 = [front ? -0.55 : 0.5, 0, side * 0.72];

    return {
      at,
      ...hips(-side * 1.9),
      torso: [0, 0, side * 0.13],
      head: [0, 0, -side * 0.08],
      rightArm: side > 0 ? far : near,
      leftArm: side > 0 ? near : far,
    };
  };

  return sides(3, [swing(0, true, 1), swing(1, false, -1), swing(2, true, 1)]);
}

function robot(): Frame[] {
  const level: Vec3 = [-QUARTER, 0, 0];
  const down: Vec3 = [0, 0, 0];
  const steps: (Shape & { at: number })[] = [
    { at: 0, torso: [0, 0, 0], head: [0, 0, 0], ...arms(0, 0.02) },
    { at: 1.6, rightArm: level, leftArm: down },
    { at: 3.2, rightArm: down, leftArm: level },
    { at: 4.8, rightArm: level, leftArm: level },
    { at: 6.4, torso: [0, 0.75, 0], head: [0, 0, 0] },
    { at: 7.6, head: [0, -0.75, 0] },
    { at: 8.8, torso: [0, -0.75, 0], head: [0, 0, 0] },
    { at: 10, head: [0, 0.75, 0] },
    { at: 11.2, torso: [0, 0, 0], head: [0, 0, 0.3] },
    { at: 12.4, torso: [0, 0, 0], head: [0, 0, -0.3] },
  ];

  return [
    ...steps.map((step): Frame => ({ ...step, ease: "snap" })),
    { at: 13.6, torso: [0, 0, 0], head: [0, 0, 0], ...arms(-QUARTER, 0.02) },
    { at: 14.8, ease: "fall", torso: [0.95, 0, 0], ...arms(-0.95, 0.02) },
    { at: 15.4, ease: "fall", head: [0.4, 0, 0], ...arms(-0.65, 0.02) },
    { at: 16, ...arms(-1.15, 0.02) },
    { at: 16.6, ...arms(-0.85, 0.02) },
    { at: 17.2, ...arms(-0.95, 0.02) },
    { at: 18, torso: [0.95, 0, 0], head: [0.4, 0, 0], ...arms(-0.95, 0.02) },
    { at: 18.8, ease: "snap", torso: [0.5, 0, 0], ...arms(-0.5, 0.02) },
    { at: 19.6, ease: "snap", torso: [0, 0, 0], head: [0.4, 0, 0] },
    { at: 0, ...stance(0.05) },
  ];
}

function moonwalk(): Frame[] {
  const side = QUARTER * 0.86;
  const slide = (from: number, facing: number, yaw: number): Frame[] => [
    { at: from, turn: [0, yaw, 0], shift: [facing * 5, 0, 0] },
    {
      at: from + 8,
      ease: "linear",
      turn: [0, yaw, 0],
      shift: [facing * -5, 0, 0],
    },
    ...every(5, 2, from, (even) => ({
      ease: "linear",
      torso: [0.1, even ? 0.08 : -0.08, 0],
      head: [0.16, 0, 0],
      rightLeg: [even ? -0.42 : 0.34, 0, 0],
      leftLeg: [even ? 0.34 : -0.42, 0, 0],
      leftArm: [even ? -0.45 : 0.35, 0, 0.1],
      rightArm: reach("right", -2.6, 16.6, 5.4),
    })),
  ];

  return [
    ...slide(0, 1, side),
    ...slide(10, -1, FULL - side),
    { at: 20, turn: [0, FULL + side, 0], shift: [5, 0, 0] },
  ];
}

function cartwheel(): Frame[] {
  const up: Pair = arms(0, 2.6);
  const roll: Frame[] = [
    { at: 0, ...STAND, ...arms(0, 2.5), ...stance(0.1), shift: [-3, 0, 0] },
    { at: 1.2, ...up, ...stance(0.45), turn: [0, 0, -0.1], shift: [-3, 0, 0] },
    {
      at: 4.6,
      ease: "linear",
      turn: [0, 0, -FULL],
      shift: [3, 0, 0],
      ...up,
      ...stance(0.45),
    },
    { at: 5.4, turn: [0, 0, -FULL], shift: [3, 0, 0], ...stance(0.1) },
  ];

  return [
    ...roll,
    ...roll.map((frame) => {
      const back = mirror(frame, 6);

      return back.turn
        ? { ...back, turn: [0, 0, back.turn[2] - FULL] as Vec3 }
        : back;
    }),
  ];
}

function defineMoves<Name extends string>(
  moves: Record<Name, Move>,
): Record<Name, Move> {
  return moves;
}

export const MOVES = defineMoves({
  sixSeven: { beats: 8, beat: 0.3, moment: 0, frames: sixSeven() },

  dab: {
    beats: 10,
    beat: 0.34,
    moment: 2.4,
    frames: sides(5, [
      { at: 0, ...STAND, ...hips(0, 0.06) },
      {
        at: 1.2,
        ...hips(-0.8, 0.06),
        torso: [0.12, -0.2, 0.08],
        head: [0.1, 0, 0],
        rightArm: [-0.5, 0, -0.5],
        leftArm: [-0.6, 0, 0.1],
      },
      {
        at: 1.9,
        ease: "snap",
        ...hips(1, 0.12),
        torso: [0.1, 0.22, -0.2],
        head: [0.52, 0.4, -0.1],
        rightArm: reach("right", 4, 9, 9),
        leftArm: [0, -0.15, 2.1],
      },
      {
        at: 3.8,
        ...hips(1.2, 0.12),
        torso: [0.12, 0.24, -0.23],
        head: [0.58, 0.42, -0.1],
        rightArm: reach("right", 4, 9.6, 8.6),
        leftArm: [0, -0.15, 2.18],
      },
    ]),
  },

  floss: { beats: 6, beat: 0.27, moment: 0, frames: floss() },

  heelTap: {
    beats: 12,
    beat: 0.24,
    moment: 1,
    frames: [
      ...every(4, 2, 1, (even) => {
        const kick: Vec3 = [-0.62, 0, even ? -0.12 : 0.12];
        const plant: Vec3 = [0.12, 0, 0];

        return {
          shift: [even ? 0.7 : -0.7, 0, 0],
          torso: [-0.1, even ? 0.14 : -0.14, 0],
          head: [0.05, 0, even ? 0.1 : -0.1],
          rightLeg: even ? kick : plant,
          leftLeg: even ? plant : kick,
          rightArm: [even ? 0.75 : -0.95, 0, -0.16],
          leftArm: [even ? -0.95 : 0.75, 0, 0.16],
        };
      }),
      ...every(4, 2, 0, () => ({
        ease: "rise",
        shift: [0, 1.4, 0],
        ...stance(0, -0.1),
      })),
      {
        at: 8.7,
        ease: "snap",
        shift: [0, 0, 0],
        torso: [-0.16, 0, 0],
        head: [-0.05, 0, 0],
        ...hands(2.4, 12.2, 6.4),
        ...stance(0.12),
      },
      {
        at: 9.8,
        torso: [-0.1, 0.22, 0],
        head: [0, 0.25, 0],
        ...hands(2.4, 12.4, 6.4),
        ...stance(0.12),
      },
      {
        at: 10.9,
        torso: [-0.1, -0.22, 0],
        head: [0, -0.25, 0],
        ...hands(2.4, 12.4, 6.4),
        ...stance(0.12),
      },
    ],
  },

  boatDance: {
    beats: 16,
    beat: 0.36,
    moment: 9,
    frames: [
      ...every(9, 0.5, 0, (_, index) => {
        const angle = index * QUARTER;
        const up = Math.sin(angle) * 0.34;
        const out = Math.cos(angle) * 0.05;
        const lean = index % 4 < 2 ? 1 : -1;

        return {
          ease: "flow",
          torso: [0, lean * 0.1, lean * 0.05],
          rightArm: [-1.25 - up, 0, 0.32 + out],
          leftArm: [-1.25 + up, 0, -0.32 + out],
        };
      }),
      { at: 0, head: [0.02, 0, 0], ...hips(0.8, 0.14) },
      { at: 2, ...hips(-0.8, 0.14) },
      { at: 4, ...hips(0.8, 0.14) },
      ...sides(5, [
        {
          at: 5.4,
          torso: [0, 0.2, 0.04],
          head: [0.02, 0.1, 0],
          rightArm: reach("right", 1, 4, 6),
          leftArm: [-1.1, 0, -0.35],
          ...hips(-1, 0.14),
        },
        {
          at: 7,
          torso: [0, -0.24, -0.05],
          head: [0.02, 0.18, 0],
          rightArm: reach("right", 2, 3, 6),
          leftArm: [0, -0.25, 1.45],
          ...hips(1.2, 0.14),
        },
        {
          at: 9,
          torso: [0, -0.3, -0.06],
          head: [0.02, 0.22, 0],
          rightArm: reach("right", 2.4, 3.4, 6),
          leftArm: [0, -0.1, 1.6],
          ...hips(1.4, 0.14),
        },
      ]),
      {
        at: 15,
        torso: [0, 0, 0],
        head: [0.02, 0, 0],
        ...arms(-1.1, -0.3),
        ...hips(0, 0.14),
      },
    ],
  },

  tPose: {
    beats: 8,
    beat: 0.5,
    moment: 0,
    frames: [
      { at: 0, shift: [0, 2, 0], turn: [0, 0, 0], ...arms(0, QUARTER) },
      { at: 2, shift: [0, 4.5, 0], turn: [0, 0.35, 0] },
      { at: 4, shift: [0, 2, 0], turn: [0, 0, 0] },
      { at: 6, shift: [0, 4.5, 0], turn: [0, -0.35, 0] },
    ],
  },

  ninjaRun: {
    beats: 4,
    beat: 0.13,
    moment: 0,
    facing: 0.85,
    wind: 0.75,
    frames: sides(2, [
      {
        at: 0,
        shift: [0, 0, 0],
        torso: [0.62, 0.06, 0],
        head: [-0.52, -0.05, 0],
        rightArm: [1.02, 0, -0.16],
        leftArm: [0.94, 0, 0.16],
        rightLeg: [-1.05, 0, 0],
        leftLeg: [0.95, 0, 0],
      },
      { at: 1, shift: [0, 1.8, 0] },
    ]),
  },

  goal: {
    beats: 14,
    beat: 0.24,
    moment: 9,
    frames: [
      { at: 0, ...STAND },
      ...every(4, 1, 1, (even) => {
        const step = even ? 1 : -1;

        return {
          shift: [0, 0.6, 0],
          torso: [0.22, 0, 0],
          rightLeg: [-0.9 * step, 0, 0],
          leftLeg: [0.8 * step, 0, 0],
          rightArm: [step, 0, -0.1],
          leftArm: [-step, 0, 0.1],
        };
      }),
      {
        at: 5,
        turn: [0, 0, 0],
        shift: [0, 0, 0],
        torso: [0.4, 0, 0],
        head: [-0.2, 0, 0],
        ...arms(0.7, 0.2),
        rightLeg: [-0.5, 0, -0.05],
        leftLeg: [0.45, 0, 0.05],
      },
      {
        at: 6.6,
        ease: "rise",
        shift: [0, 7.5, 0],
        torso: [-0.1, 0, 0],
        head: [-0.15, 0, 0],
        ...arms(-2.75, 0.5),
        ...stance(0.1),
      },
      {
        at: 8.1,
        ease: "fall",
        shift: [0, 0, 0],
        torso: [0.1, 0, 0],
        head: [0, 0, 0],
        ...arms(-0.2, 1.2),
        ...stance(0.42),
      },
      { at: 8.1, ease: "linear", turn: [0, FULL, 0] },
      {
        at: 8.6,
        ease: "snap",
        torso: [-0.2, 0, 0],
        head: [-0.18, 0, 0],
        ...arms(0.45, 0.5),
        ...stance(0.5),
      },
      {
        at: 12,
        torso: [-0.26, 0, 0],
        head: [-0.24, 0, 0],
        ...arms(0.5, 0.58),
        ...stance(0.5),
      },
      { at: 14, turn: [0, FULL, 0] },
    ],
  },

  jawline: {
    beats: 12,
    beat: 0.4,
    moment: 6.4,
    frames: [
      { at: 0, ...STAND, ...stance(0.05) },
      {
        at: 1.2,
        head: [0.04, 0, 0],
        rightArm: reach("right", 0.4, 9.6, 6.4),
      },
      {
        at: 3.4,
        torso: [0, 0, 0],
        head: [0.02, 0.05, 0.04],
        rightArm: reach("right", 0.4, 9.8, 6.4),
      },
      {
        at: 4.8,
        torso: [0, 0.3, 0],
        head: [-0.12, 0.75, 0],
        rightArm: reach("right", 1, 7.4, 6.2),
      },
      {
        at: 6.6,
        torso: [0, 0.32, 0],
        head: [-0.2, 0.85, 0],
        rightArm: reach("right", -4, 9.4, 5.6),
      },
      {
        at: 7.8,
        head: [-0.12, 0.85, 0],
        rightArm: reach("right", 1, 7.4, 6.2),
      },
      {
        at: 9.4,
        torso: [0, 0.3, 0],
        head: [-0.22, 0.8, 0],
        rightArm: reach("right", -4, 9.4, 5.6),
      },
    ],
  },

  whirl: {
    beats: 12,
    beat: 0.3,
    moment: 1,
    frames: [
      { at: 0, ...STAND, ...arms(0, 1.5), ...stance(0.06) },
      { at: 1.4, ease: "fall", turn: [0, HALF, 0] },
      { at: 5.6, ease: "linear", turn: [0, HALF * 7, 0], ...arms(0, 1.6) },
      { at: 5.6, torso: [0, 0, 0], head: [0, 0, 0], ...stance(0.06) },
      { at: 5.6, shift: [0, 0, 0] },
      { at: 7, ease: "rise", turn: [0, HALF * 8, 0] },
      {
        at: 7.6,
        ...hips(1.8, 0.2),
        torso: [0.1, 0.1, -0.2],
        head: [0.1, 0, -0.3],
        rightArm: [0.1, 0, -0.9],
        leftArm: [-0.3, 0, 0.5],
      },
      {
        at: 8.8,
        ...hips(-1.8, 0.2),
        torso: [-0.05, -0.1, 0.2],
        head: [-0.1, 0, 0.3],
        rightArm: [-0.4, 0, -0.5],
        leftArm: [0.1, 0, 0.9],
      },
      {
        at: 10,
        ...hips(1, 0.12),
        torso: [0.08, 0, -0.1],
        head: [0.12, 0, -0.2],
        rightArm: [0, 0, -0.6],
        leftArm: [0, 0, 0.5],
      },
      { at: 12, turn: [0, HALF * 8, 0] },
    ],
  },

  macarena: {
    beats: 16,
    beat: 0.32,
    moment: 6,
    frames: [
      { at: 0, ...STAND, ease: "snap" },
      { at: 1, ease: "snap", rightArm: [-1.57, 0, 0] },
      { at: 1, leftArm: [0, 0, 0.06] },
      { at: 2, ease: "snap", leftArm: [-1.57, 0, 0] },
      { at: 3, rightArm: [-1.57, 0, 0] },
      { at: 4, ease: "snap", rightArm: reach("right", 5, 5, 5) },
      { at: 4, leftArm: [-1.57, 0, 0] },
      { at: 5, ease: "snap", leftArm: reach("left", -5, 4, 6) },
      { at: 5.4, rightArm: reach("right", 5, 5, 5) },
      { at: 6.4, ease: "snap", rightArm: reach("right", -3.2, 14, 1) },
      { at: 6.4, leftArm: reach("left", -5, 4, 6) },
      { at: 7.4, ease: "snap", leftArm: reach("left", 3.2, 14, 1) },
      { at: 8, rightArm: reach("right", -3.2, 14, 1) },
      { at: 9, ease: "snap", rightArm: [0.1, 0, -0.34] },
      { at: 9, leftArm: reach("left", 3.2, 14, 1) },
      { at: 10, ease: "snap", leftArm: [0.1, 0, 0.34] },
      { at: 10, ...hips(0), torso: [0, 0, 0], head: [0, 0, 0] },
      { at: 11, ...hips(2.2), torso: [0, 0, 0.16], head: [0, 0, -0.1] },
      { at: 12, ...hips(-2.2), torso: [0, 0, -0.16], head: [0, 0, 0.1] },
      { at: 13, ...hips(2.2), torso: [0, 0, 0.16], head: [0, 0, -0.1] },
      {
        at: 14,
        ...hips(0),
        torso: [0.14, 0, 0],
        head: [0, 0, 0],
        ...arms(0.3, 0.3),
      },
      { at: 15, ease: "rise", shift: [0, 4, 0], torso: [0, 0, 0] },
    ],
  },

  robot: { beats: 21, beat: 0.26, moment: 5.6, frames: robot() },

  disco: {
    beats: 8,
    beat: 0.42,
    moment: 0,
    frames: sides(
      4,
      every(4, 1, 0, (even) => ({
        ...hips(even ? -1.8 : 1.2, 0.12),
        torso: even ? [-0.05, -0.12, 0.1] : [0.06, 0.25, -0.12],
        head: even ? [-0.18, -0.4, 0.05] : [0.14, 0.2, 0],
        rightArm: even ? [0, 0.15, -2.3] : reach("right", 5, -3, 5),
        leftArm: even ? [0.15, 0, 0.42] : [0.1, 0, 0.36],
      })),
    ),
  },

  twist: {
    beats: 16,
    beat: 0.24,
    moment: 4,
    frames: every(16, 1, 0, (even, index) => {
      const side = even ? 1 : -1;
      const phase = Math.sin((index / 16) * FULL);
      const depth = Math.abs(phase) * 0.5;
      const lead = phase < 0 ? -1 : 1;

      return {
        turn: [0, side * -0.55, 0],
        torso: [-0.1 * depth, side * 1.05, phase * 0.12],
        head: [0.04, side * -0.45, 0],
        rightArm: [-0.95 + side * 0.4, 0, 0.14 - side * 0.12],
        leftArm: [-0.95 - side * 0.4, 0, -0.14 - side * 0.12],
        rightLeg: [-lead * depth, 0, -0.1],
        leftLeg: [lead * depth, 0, 0.1],
      };
    }),
  },

  shuffle: {
    beats: 4,
    beat: 0.24,
    moment: 0,
    facing: 0.95,
    frames: sides(2, [
      {
        at: 0,
        shift: [0, 1.4, 0],
        torso: [0.2, 0.12, 0],
        head: [0.02, -0.08, 0],
        rightLeg: [-1.35, 0, 0],
        leftLeg: [0.12, 0, 0],
        rightArm: [0.9, 0, -0.14],
        leftArm: [-1.55, 0, 0.1],
      },
      {
        at: 1,
        ease: "fall",
        shift: [0, 0, 0],
        torso: [0.2, 0, 0],
        head: [0.04, 0, 0],
        rightLeg: [-0.42, 0, 0],
        leftLeg: [0.55, 0, 0],
        rightArm: [0, 0, -0.16],
        leftArm: [-0.4, 0, 0.12],
      },
    ]),
  },

  lasso: {
    beats: 8,
    beat: 0.23,
    moment: 1,
    frames: [
      ...every(8, 1, 0, (_, index) => {
        const angle = index * QUARTER;

        return {
          ease: "flow",
          rightArm: [
            0.1 - HALF - Math.cos(angle) * 0.42,
            0,
            Math.sin(angle) * 0.42,
          ],
        };
      }),
      ...every(4, 2, 0, (even) => {
        const side = even ? 1 : -1;

        return {
          torso: [0.04, side * 0.06, side * 0.08],
          head: [0.02, 0, side * -0.08],
          rightLeg: [even ? -0.5 : 0, 0, -0.32],
          leftLeg: [even ? 0 : -0.5, 0, 0.32],
        };
      }),
      ...every(4, 2, 0, () => ({
        ease: "fall",
        shift: [0, 0, 0],
        leftArm: [-1.15, 0, -0.2],
      })),
      ...every(4, 2, 1, () => ({
        ease: "rise",
        shift: [0, 2.2, 0],
        leftArm: [-0.9, 0, -0.2],
      })),
    ],
  },

  squatDance: {
    beats: 4,
    beat: 0.3,
    moment: 0,
    facing: 0.3,
    frames: sides(2, [
      {
        at: 0,
        ease: "fall",
        shift: [0, 0, 0],
        torso: [-0.06, 0, 0.05],
        head: [-0.05, 0, 0],
        rightArm: reach("right", 4, 4.4, 5.6),
        leftArm: reach("left", -4, 2.6, 4.6),
        rightLeg: [-1.42, 0, -0.16],
        leftLeg: [1.12, 0, 0.1],
      },
      {
        at: 1,
        ease: "rise",
        shift: [0, 3.4, 0],
        torso: [0.08, 0, 0],
        head: [0, 0, 0],
        rightLeg: [-0.5, 0, -0.06],
        leftLeg: [-0.35, 0, 0.06],
      },
    ]),
  },

  highKicks: {
    beats: 8,
    beat: 0.27,
    moment: 3,
    facing: 0.75,
    frames: sides(4, [
      { at: 0, ...STAND, ...arms(0, 1.35) },
      { at: 1, shift: [0, 1.2, 0], rightLeg: [-0.75, 0, 0.12] },
      { at: 2, shift: [0, 0, 0], rightLeg: [0.12, 0, 0] },
      {
        at: 3,
        ease: "rise",
        shift: [0, 1.4, 0],
        torso: [-0.12, 0, 0],
        head: [0.08, 0, 0],
        ...arms(0, 1.6),
        rightLeg: [-1.95, 0, -0.04],
        leftLeg: [0, 0, 0],
      },
    ]),
  },

  sprinkler: {
    beats: 12,
    beat: 0.24,
    moment: 4,
    frames: [
      ...every(8, 1, 0, (even, index) => {
        const share = index / 7;

        return {
          ease: "snap",
          torso: [0, share - 0.5, 0],
          head: [0.02, share * 0.24 - 0.12, 0],
          rightArm: [-1.5, 0, share * 1.9 - 1.35],
          leftArm: reach("left", 5.6, 13, -2),
          shift: [0, even ? 0 : 0.7, 0],
          ...stance(0.14),
        };
      }),
      {
        at: 8,
        torso: [0, 0.5, 0],
        rightArm: [-1.5, 0, 0.55],
        shift: [0, 0, 0],
      },
    ],
  },

  zombieDance: {
    beats: 16,
    beat: 0.3,
    moment: 1,
    frames: sides(8, [
      ...every(4, 1, 0, (even) => ({
        ...hips(even ? -2 : -1.2, 0.16),
        torso: [0.08, -0.3, even ? 0.24 : 0.12],
        head: [0.02, -0.25, even ? 0.12 : -0.1],
        rightArm: [even ? -2.2 : -1.8, 0, -0.5],
        leftArm: [even ? -1.75 : -1.4, 0, -0.5],
      })),
      {
        at: 4,
        ...hips(0, 0.1),
        torso: [0.35, 0, 0],
        head: [0.2, 0, 0.2],
        ...arms(-1.1, 0.2),
      },
      {
        at: 5,
        shift: [0, 0, 0],
        torso: [0.1, 0.1, 0],
        head: [-0.1, 0, -0.25],
        ...arms(-1.6, 0.05),
        rightLeg: [-0.35, 0, 0],
        leftLeg: [0.25, 0, 0],
      },
      {
        at: 6.4,
        torso: [0.1, -0.1, 0],
        head: [-0.1, 0, 0.25],
        ...arms(-1.45, 0.1),
        rightLeg: [0.25, 0, 0],
        leftLeg: [-0.35, 0, 0],
      },
    ]),
  },

  chicken: {
    beats: 16,
    beat: 0.2,
    moment: 1,
    frames: [
      ...every(12, 1, 0, (even) => arms(0.2, even ? 0.35 : 1.25)),
      ...every(6, 2, 0, (even) => ({
        torso: [0.42, 0, even ? 0.12 : -0.12],
        head: [-0.42, even ? 0.12 : -0.12, 0],
        ...hips(even ? -1.2 : 1.2, 0.18),
      })),
      ...every(6, 2, 1, () => ({ head: [0.1, 0, 0] })),
      ...every(4, 1, 12, (even) => ({
        torso: [0.05, 0, 0],
        head: [0, 0, 0],
        ...hips(0, 0.12),
        ...arms(-1.45, even ? 0.3 : -0.46),
      })),
    ],
  },

  rave: {
    beats: 8,
    beat: 0.24,
    moment: 1,
    frames: [
      ...every(4, 2, 0, () => ({
        ease: "fall",
        shift: [0, 0, 0],
        torso: [0.16, 0, 0],
        head: [0.22, 0, 0],
        ...stance(0.1, -0.12),
      })),
      ...every(4, 2, 1, (even) => ({
        ease: "rise",
        shift: [0, 5, 0],
        torso: [-0.06, even ? 0.12 : -0.12, 0],
        head: [-0.16, 0, 0],
        ...stance(0.16, 0.12),
      })),
      ...sides(
        4,
        every(4, 1, 0, (even) => ({
          rightArm: [even ? -2.1 : -3.05, 0, -0.18],
          leftArm: [even ? -0.2 : 0.1, 0, even ? 0.35 : 0.5],
        })),
      ),
    ],
  },

  ballet: {
    beats: 16,
    beat: 0.32,
    moment: 11.4,
    frames: [
      { at: 0, ...STAND, ...arms(-0.5, 0.3), rightLeg: [0.3, 0, -0.1] },
      {
        at: 2,
        ease: "fall",
        turn: [0, 0.6, 0],
        ...arms(-3.05, 0.14),
        rightLeg: [-0.9, 0, 0.35],
        head: [-0.05, 0, 0],
      },
      {
        at: 7,
        ease: "linear",
        turn: [0, FULL * 2.75, 0],
        ...arms(-3.05, 0.14),
        rightLeg: [-0.9, 0, 0.35],
      },
      { at: 7, torso: [0, 0, 0], head: [-0.05, 0, 0] },
      {
        at: 8.6,
        ease: "rise",
        turn: [0, FULL * 3 + 0.9, 0],
        rightLeg: [0, 0, 0],
        ...arms(0, 1.4),
      },
      {
        at: 10.2,
        torso: [0.5, 0, 0],
        head: [-0.45, 0, 0],
        rightArm: [0.5, 0, -1.3],
        leftArm: [-2.15, 0, 0.1],
        rightLeg: [1.3, 0, 0],
      },
      {
        at: 13,
        turn: [0, FULL * 3 + 0.9, 0],
        torso: [0.55, 0, 0],
        head: [-0.5, 0, 0],
        rightArm: [0.55, 0, -1.35],
        leftArm: [-2.25, 0, 0.1],
        rightLeg: [1.38, 0, 0],
      },
      { at: 16, turn: [0, FULL * 3, 0] },
    ],
  },

  moonwalk: { beats: 20, beat: 0.26, moment: 4, frames: moonwalk() },

  airGuitar: {
    beats: 16,
    beat: 0.18,
    moment: 4,
    frames: [
      ...every(16, 1, 0, (even) => ({
        rightArm: reach("right", 0, even ? 2.4 : -2.6, 5),
      })),
      ...every(8, 2, 0, (even) => ({
        torso: [even ? 0.12 : -0.2, 0.2, even ? 0.04 : 0.12],
        head: [even ? 0.5 : -0.22, 0.05, 0],
      })),
      { at: 0, leftArm: reach("left", 12, 9, 7), ...hips(0, 0.34) },
      { at: 5, leftArm: reach("left", 12, 6, 8) },
      { at: 8, leftArm: reach("left", 12, 11, 6), ...hips(0.9, 0.34) },
      { at: 12, leftArm: reach("left", 12, 7, 8), ...hips(-0.9, 0.34) },
    ],
  },

  applause: {
    beats: 8,
    beat: 0.16,
    moment: 0,
    frames: [
      ...every(8, 1, 0, (even) => arms(-1.5, even ? 0.32 : -0.44)),
      { at: 0, torso: [0.02, 0, 0.04], head: [-0.06, 0, 0.08], ...hips(0.4) },
      { at: 4, torso: [0.02, 0, -0.04], head: [0.06, 0, -0.08], ...hips(-0.4) },
    ],
  },

  cry: {
    beats: 16,
    beat: 0.2,
    moment: 3,
    frames: every(16, 1, 0, (even, index) => ({
      torso: [even ? 0.24 : 0.3, 0, 0],
      head: [even ? 0.36 : 0.44, 0, index < 8 ? 0.1 : -0.1],
      shoulders: [even ? 0.8 : 0, even ? 0.8 : 0, 0],
      rightArm: reach("right", -1.8, 11.4, even ? 6.2 : 6.8),
      leftArm: reach("left", 1.8, 11.4, even ? 6.8 : 6.2),
    })),
  },

  facepalm: {
    beats: 12,
    beat: 0.34,
    moment: 4,
    frames: [
      { at: 0, ...STAND },
      { at: 1, head: [-0.12, 0, 0], rightArm: [-1.1, 0, -0.3] },
      {
        at: 1.8,
        ease: "snap",
        torso: [0.14, 0, 0],
        head: [0.42, 0, 0],
        rightArm: reach("right", 0.6, 12.4, 6.6),
      },
      {
        at: 4,
        head: [0.42, 0.24, 0],
        rightArm: reach("right", 1.6, 12.4, 6.6),
      },
      {
        at: 5.4,
        head: [0.42, -0.24, 0],
        rightArm: reach("right", -0.6, 12.4, 6.6),
      },
      {
        at: 6.8,
        head: [0.42, 0.24, 0],
        rightArm: reach("right", 1.6, 12.4, 6.6),
      },
      {
        at: 8.6,
        torso: [0.16, 0, 0],
        head: [0.46, 0, 0],
        rightArm: reach("right", 0.6, 12.2, 6.6),
      },
      { at: 10.6, torso: [0, 0, 0], head: [0, 0, 0], rightArm: [0, 0, -0.06] },
    ],
  },

  shrug: {
    beats: 10,
    beat: 0.32,
    moment: 2,
    frames: [
      { at: 0, ...STAND, shoulders: [0, 0, 0] },
      ...[1.2, 3.2].map((at) => ({
        at,
        torso: [-0.06, 0, 0] as Vec3,
        head: [0.02, 0.1, 0.28] as Vec3,
        shoulders: [1.8, 1.8, 0] as Vec3,
        ...arms(-0.78, 0.98, -0.3),
      })),
      {
        at: 4.2,
        head: [0.06, 0, 0],
        shoulders: [0.4, 0.4, 0],
        ...arms(-0.55, 0.6, -0.2),
      },
      ...[5.2, 7].map((at) => ({
        at,
        torso: [-0.06, 0, 0] as Vec3,
        head: [0.02, -0.1, -0.28] as Vec3,
        shoulders: [1.8, 1.8, 0] as Vec3,
        ...arms(-0.78, 0.98, -0.3),
      })),
    ],
  },

  cheer: {
    beats: 8,
    beat: 0.24,
    moment: 1.4,
    frames: [
      ...every(2, 3, 0, () => ({
        ease: "fall",
        shift: [0, 0, 0],
        torso: [0.24, 0, 0],
        head: [0, 0, 0],
        ...arms(-1.6, 0.3),
        ...stance(0.08, -0.1),
      })),
      ...every(2, 3, 1.5, () => ({
        ease: "rise",
        shift: [0, 7, 0],
        torso: [-0.12, 0, 0],
        head: [-0.24, 0, 0],
        ...arms(-3, 0.42),
        ...stance(0.26, 0.2),
      })),
      {
        at: 6,
        ease: "fall",
        shift: [0, 0, 0],
        torso: [0.04, 0, 0],
        head: [-0.1, 0, 0],
        ...arms(-2.6, 0.4),
        ...stance(0.12),
      },
      { at: 6.8, ...arms(-3, 0.3), torso: [-0.08, 0, 0] },
    ],
  },

  airKiss: {
    beats: 10,
    beat: 0.36,
    moment: 4,
    frames: [
      { at: 0, ...STAND },
      {
        at: 1.4,
        torso: [-0.05, 0.1, 0],
        head: [0.06, 0, 0.1],
        rightArm: reach("right", 0.4, 10, 6.4),
        leftArm: [0.2, 0, 0.2],
        leftLeg: [0, 0, 0],
      },
      { at: 2.4, rightArm: reach("right", 0.4, 10, 6.4), head: [0.1, 0, 0.1] },
      {
        at: 3.6,
        ease: "rise",
        torso: [0.22, 0.14, 0],
        head: [-0.18, -0.05, 0.12],
        rightArm: [-1.72, 0, -0.18],
        leftArm: [0.5, 0, 0.35],
        leftLeg: [0.85, 0, 0.05],
      },
      {
        at: 6.4,
        torso: [0.24, -0.1, 0],
        head: [-0.18, 0.05, 0.12],
        rightArm: [-1.6, 0, -0.55],
        leftArm: [0.55, 0, 0.4],
        leftLeg: [0.95, 0, 0.05],
      },
      { at: 8.2, leftLeg: [0, 0, 0], torso: [0, 0, 0], head: [0, 0, 0] },
    ],
  },

  takeBow: {
    beats: 12,
    beat: 0.32,
    moment: 4.4,
    facing: 0.6,
    frames: [
      { at: 0, ...STAND },
      {
        at: 1.6,
        torso: [-0.08, 0, 0],
        head: [-0.05, 0, 0],
        rightArm: [0, 0, -1.7],
        leftArm: [0.1, 0, 0.3],
        ...stance(0),
      },
      ...[3.6, 6.4].map((at) => ({
        at,
        torso: [0.95, 0, 0] as Vec3,
        head: [0.38, 0, 0] as Vec3,
        rightArm: reach("right", 3, 0, 4.6),
        leftArm: [0.5, 0, 0.98] as Vec3,
        rightLeg: [0.36, 0, 0] as Vec3,
        leftLeg: [-0.12, 0, 0] as Vec3,
      })),
      { at: 9, ...STAND },
    ],
  },

  think: {
    beats: 16,
    beat: 0.3,
    moment: 3,
    facing: 0.2,
    frames: [
      {
        at: 0,
        torso: [0.02, 0.1, 0],
        head: [0.12, -0.2, 0.12],
        rightArm: reach("right", 0.6, 6.4, 6.6),
        leftArm: reach("left", -3.4, 0.6, 4.8),
        rightLeg: [0, 0, -0.04],
        leftLeg: [0, 0, 0.1],
      },
      { at: 5, head: [-0.24, -0.3, 0.1] },
      { at: 7, head: [-0.26, 0.35, -0.08] },
      { at: 10, head: [-0.22, 0.4, -0.1], torso: [0, -0.06, 0] },
      { at: 12, head: [0.1, 0.05, 0.04] },
      ...[1, 11].flatMap((from) =>
        every(5, 1, from, (even) => ({
          leftLeg: [even ? 0 : -0.22, 0, 0.1],
        })),
      ),
    ],
  },

  tantrum: {
    beats: 8,
    beat: 0.16,
    moment: 1,
    facing: 1.15,
    frames: [
      ...every(8, 1, 0, (even) => ({
        head: [-0.12, even ? 0.5 : -0.5, 0],
        rightArm: [even ? -2.3 : -1.05, 0, -0.42],
        leftArm: [even ? -1.05 : -2.3, 0, 0.42],
        rightLeg: [even ? -0.15 : -1.25, 0, -0.1],
        leftLeg: [even ? -1.25 : -0.15, 0, 0.1],
      })),
      { at: 0, turn: [-QUARTER, 0, 0] },
    ],
  },

  backflip: {
    beats: 10,
    beat: 0.24,
    moment: 4,
    facing: 0.8,
    frames: [
      { at: 0, ...STAND },
      {
        at: 1.8,
        turn: [0.12, 0, 0],
        shift: [0, 0, 0],
        torso: [0.5, 0, 0],
        head: [-0.3, 0, 0],
        ...arms(0.9, 0.15),
        ...stance(0.06, -0.4),
      },
      {
        at: 2.6,
        ease: "fall",
        turn: [-0.25, 0, 0],
        shift: [0, 2, 0],
        torso: [-0.15, 0, 0],
        head: [-0.2, 0, 0],
        ...arms(-2.9, 0.15),
        ...stance(0.05),
      },
      { at: 4.1, ease: "rise", shift: [0, 12, 0] },
      {
        at: 4.1,
        torso: [0.5, 0, 0],
        head: [0.3, 0, 0],
        ...arms(-1.3, 0),
        ...stance(0.05, -1.35),
      },
      { at: 5.7, ease: "fall", shift: [0, 0, 0] },
      { at: 5.7, ease: "linear", turn: [0.1 - FULL, 0, 0] },
      {
        at: 5.7,
        torso: [0.3, 0, 0],
        head: [-0.1, 0, 0],
        ...arms(-1.2, 0.3),
        ...stance(0.1, -0.35),
      },
      ...[7, 8.4].map((at) => ({
        at,
        turn: [-FULL, 0, 0] as Vec3,
        torso: [-0.1, 0, 0] as Vec3,
        head: [-0.15, 0, 0] as Vec3,
        ...arms(-0.1, 2.25),
        ...stance(0.05),
      })),
      { at: 10, turn: [-FULL, 0, 0] },
    ],
  },

  cartwheel: { beats: 12, beat: 0.26, moment: 2.9, frames: cartwheel() },

  handstand: {
    beats: 8,
    beat: 0.4,
    moment: 0,
    facing: 0.35,
    frames: [
      { at: 0, turn: [0, 0, HALF + 0.05], head: [-0.2, 0, 0] },
      { at: 4, turn: [0, 0, HALF - 0.05] },
      ...sides(4, [
        {
          at: 0,
          rightArm: [0.32 - HALF, 0, 0.02],
          leftArm: [-0.32 - HALF, 0, -0.02],
          rightLeg: [0.42, 0, -0.1],
          leftLeg: [-0.42, 0, 0.1],
        },
        {
          at: 2,
          rightArm: [-HALF, 0, 0.02],
          leftArm: [-HALF, 0, -0.02],
          ...stance(0.24),
        },
      ]),
    ],
  },

  headspin: {
    beats: 6,
    beat: 0.42,
    moment: 0.5,
    frames: [
      { at: 0, turn: [HALF, 0, 0] },
      { at: 6, ease: "linear", turn: [HALF, FULL * 2, 0] },
      {
        at: 0,
        ...arms(-0.4, 1.9),
        rightLeg: [0.3, 0, -0.75],
        leftLeg: [-0.3, 0, 0.75],
      },
      { at: 3, rightLeg: [-0.3, 0, -1.05], leftLeg: [0.3, 0, 1.05] },
    ],
  },

  pushUps: {
    beats: 4,
    beat: 0.42,
    moment: 0,
    facing: 1,
    frames: [
      {
        at: 0,
        turn: [1.17, 0, 0],
        head: [-0.6, 0, 0],
        ...arms(-1.17, 0.12),
        ...stance(0.03),
      },
      {
        at: 2,
        turn: [1.5, 0, 0],
        head: [-0.5, 0, 0],
        ...arms(-0.9, 1.25),
      },
    ],
  },

  starJumps: {
    beats: 4,
    beat: 0.26,
    moment: 2,
    frames: [
      { at: 0, ease: "fall", shift: [0, 0, 0] },
      { at: 1, ease: "rise", shift: [0, 3.4, 0] },
      { at: 2, ease: "fall", shift: [0, 0, 0] },
      { at: 3, ease: "rise", shift: [0, 3.4, 0] },
      {
        at: 0,
        torso: [0.03, 0, 0],
        head: [0, 0, 0],
        ...arms(0, 0.12),
        ...stance(0),
      },
      {
        at: 2,
        torso: [-0.03, 0, 0],
        head: [-0.08, 0, 0],
        ...arms(0, 2.5),
        ...stance(0.46),
      },
    ],
  },

  boxing: {
    beats: 12,
    beat: 0.2,
    moment: 2,
    frames: [
      ...[0, 4, 8, 10].map(
        (at): Frame => ({
          at,
          torso: [0.14, -0.3, 0],
          head: [0.02, 0.28, 0],
          rightArm: reach("right", -2, 9, 5.5),
          leftArm: reach("left", 2.6, 8.4, 7),
        }),
      ),
      {
        at: 1.8,
        ease: "snap",
        torso: [0.2, -0.75, 0],
        head: [0.02, 0.66, 0],
        rightArm: reach("right", -2, 9, 5.5),
        leftArm: [-1.55, 0, 0],
      },
      {
        at: 5.8,
        ease: "snap",
        torso: [0.24, 0.62, 0],
        head: [0.02, -0.5, 0],
        rightArm: [-1.55, 0, 0.05],
        leftArm: reach("left", 2.6, 8.4, 7),
      },
      {
        at: 9,
        torso: [0.1, 0.4, -0.12],
        head: [-0.1, -0.3, 0],
        rightArm: [-2.3, 0, 0.1],
      },
      ...every(6, 2, 0, (even) => ({
        shift: [even ? 0.6 : -0.6, 0, 0],
        rightLeg: [0.34, 0, -0.1],
        leftLeg: [-0.34, 0, 0.1],
      })),
      ...every(6, 2, 1, () => ({
        shift: [0, 1, 0],
        rightLeg: [0.26, 0, -0.1],
        leftLeg: [-0.26, 0, 0.1],
      })),
    ],
  },

  spinKick: {
    beats: 12,
    beat: 0.24,
    moment: 5,
    frames: [
      {
        at: 0,
        turn: [0, 0, 0],
        shift: [0, 0, 0],
        torso: [0.08, -0.35, 0],
        head: [0, 0.3, 0],
        rightArm: reach("right", -1, 5, 7),
        leftArm: reach("left", 2, 7, 8),
        rightLeg: [0.3, 0, -0.1],
        leftLeg: [-0.3, 0, 0.1],
      },
      {
        at: 2.4,
        turn: [0, -0.7, 0],
        shift: [0, 0, 0],
        torso: [0.18, -0.3, 0],
        rightLeg: [0.45, 0, -0.1],
        leftLeg: [-0.35, 0, 0.1],
      },
      { at: 4.6, ease: "rise", shift: [0, 5, 0] },
      {
        at: 4.6,
        torso: [-0.05, 0, -0.5],
        head: [0, 0, 0.35],
        rightArm: [0, 0, -1.2],
        leftArm: [0, 0, 1],
        rightLeg: [0, 0, -1.62],
        leftLeg: [-0.3, 0, 0.1],
      },
      {
        at: 6,
        torso: [-0.05, 0, -0.45],
        rightArm: [0, 0, -1.2],
        leftArm: [0, 0, 1],
        rightLeg: [0, 0, -1.55],
        leftLeg: [-0.1, 0, 0.1],
      },
      { at: 6.6, ease: "fall", shift: [0, 0, 0] },
      { at: 7, ease: "linear", turn: [0, FULL - 0.3, 0] },
      {
        at: 8,
        turn: [0, FULL, 0],
        torso: [0.2, -0.35, 0],
        head: [0, 0.3, 0],
        rightArm: reach("right", -1, 5, 7),
        leftArm: reach("left", 2, 7, 8),
        rightLeg: [0.42, 0, -0.1],
        leftLeg: [-0.42, 0, 0.1],
      },
      { at: 12, turn: [0, FULL, 0] },
    ],
  },

  chill: {
    beats: 12,
    beat: 0.5,
    moment: 1,
    facing: 0.45,
    frames: [
      {
        at: 0,
        torso: [-0.42, 0, 0],
        head: [0.3, -0.2, 0],
        ...arms(0.85, 0.3),
        rightLeg: [-1.5, 0, -0.1],
      },
      { at: 4, torso: [-0.4, 0, 0], head: [0.24, 0.24, 0.05] },
      { at: 8, torso: [-0.44, 0, 0], head: [0.1, 0.1, -0.08] },
      ...every(6, 2, 0, (even) => ({
        leftLeg: [-1.36, 0, even ? -0.18 : 0.02],
      })),
    ],
  },

  meditate: {
    beats: 8,
    beat: 0.6,
    moment: 0,
    frames: [
      {
        at: 0,
        shift: [0, 4, 0],
        head: [0.1, 0, 0],
        ...arms(-0.62, 0.5),
        rightLeg: [-1.38, 0, 0.52],
        leftLeg: [-1.5, 0, -0.52],
      },
      { at: 4, shift: [0, 7, 0], head: [0.02, 0, 0] },
    ],
  },

  doze: {
    beats: 12,
    beat: 0.5,
    moment: 6,
    frames: [
      { at: 0, ...STAND, shoulders: [0, 0, 0] },
      { at: 2, head: [0.3, 0, 0.05], torso: [0.04, 0, 0] },
      { at: 3, head: [0.16, 0, 0.05] },
      {
        at: 6,
        torso: [0.22, 0, 0.08],
        head: [0.72, 0, 0.2],
        ...arms(-0.14, 0.02),
        ...hips(-0.8),
      },
      {
        at: 8,
        torso: [0.3, 0, 0.12],
        head: [0.8, 0, 0.24],
        ...arms(-0.22, 0.02),
        ...hips(-1.3),
        shoulders: [0, 0, 0],
      },
      {
        at: 8.5,
        ease: "snap",
        torso: [-0.1, 0, 0],
        head: [-0.25, 0, 0],
        ...arms(0, 0.5),
        ...hips(0, 0.08),
        shoulders: [0.8, 0.8, 0],
      },
      { at: 9.4, torso: [0, 0, 0], head: [0, 0.45, 0], shoulders: [0, 0, 0] },
      { at: 10.4, head: [0, -0.45, 0], ...arms(0) },
    ],
  },

  mining: {
    beats: 4,
    beat: 0.16,
    moment: 1,
    facing: 0.45,
    frames: [
      {
        at: 0,
        torso: [0.08, -0.28, 0],
        head: [0.26, 0.2, 0],
        rightArm: [-2.05, 0, -0.16],
        leftArm: [-0.1, 0, 0.1],
        rightLeg: [0.16, 0, 0],
        leftLeg: [-0.16, 0, 0],
      },
      {
        at: 1.6,
        ease: "fall",
        torso: [0.16, 0.24, 0],
        head: [0.3, -0.16, 0],
        rightArm: [-0.85, 0, 0.22],
        leftArm: [0.12, 0, 0.12],
      },
    ],
  },

  swordStrike: {
    beats: 10,
    beat: 0.2,
    moment: 3,
    facing: 0.45,
    frames: [
      {
        at: 0,
        shift: [0, 0, 0],
        torso: [0.1, -0.2, 0],
        head: [0, 0.16, 0],
        rightArm: [-0.9, 0, -0.1],
        leftArm: [-0.5, 0, 0.2],
        rightLeg: [0.3, 0, 0],
        leftLeg: [-0.3, 0, 0],
      },
      {
        at: 3,
        ease: "rise",
        shift: [0, 7, 0],
        torso: [-0.12, -0.5, 0],
        head: [0.1, 0.4, 0],
        rightArm: [-3, 0, -0.1],
        leftArm: [-1, 0, 0.3],
        rightLeg: [0.6, 0, -0.05],
        leftLeg: [-0.5, 0, 0.05],
      },
      {
        at: 5,
        ease: "fall",
        shift: [0, 0, 0],
        torso: [0.42, 0.4, 0],
        head: [-0.2, -0.3, 0],
        rightArm: [-0.7, 0, 0.35],
        leftArm: [0.5, 0, 0.3],
        rightLeg: [0.5, 0, -0.05],
        leftLeg: [-0.55, 0, 0.05],
      },
      {
        at: 7,
        torso: [0.36, 0.36, 0],
        rightArm: [-0.6, 0, 0.35],
        leftArm: [0.4, 0, 0.3],
        rightLeg: [0.45, 0, -0.05],
        leftLeg: [-0.5, 0, 0.05],
      },
    ],
  },
});

export type MoveName = keyof typeof MOVES;

export const MOVE_NAMES = Object.keys(MOVES) as MoveName[];
