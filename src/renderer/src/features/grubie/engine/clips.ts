import {
  bounce,
  easeIn,
  easeOut,
  linear,
  overshoot,
  path,
  pick,
  track,
  wave,
  type Vec,
} from "./math";
import type { Item, Pose } from "./pose";

export type Effect =
  | "dust"
  | "ring"
  | "spark"
  | "confetti"
  | "zed"
  | "crumb"
  | "note"
  | "drop"
  | "steam"
  | "heart"
  | "snow";

export interface Cue {
  at: number;
  emit: Effect;
  from: Vec;
  count?: number;
}

export interface ClipContext {
  progress: number;
}

export type ClipName =
  | "idle"
  | "look"
  | "juggle"
  | "scratch"
  | "yawn"
  | "wave"
  | "walk"
  | "carry"
  | "build"
  | "search"
  | "read"
  | "sleep"
  | "wake"
  | "cheer"
  | "dance"
  | "shrug"
  | "crash"
  | "broken"
  | "repair"
  | "collapse"
  | "rebuild"
  | "sit"
  | "fish"
  | "listen"
  | "point"
  | "peek"
  | "catch"
  | "refuse"
  | "take"
  | "sign"
  | "talk"
  | "think"
  | "idea"
  | "offline"
  | "gift"
  | "trophy"
  | "cold"
  | "paint"
  | "photo"
  | "play"
  | "mail"
  | "call"
  | "campfire"
  | "flag"
  | "love"
  | "land";

export interface Clip {
  length: number;
  loop?: boolean;
  next?: ClipName;
  blink?: boolean;
  gaze?: boolean;
  enter?: number;
  still?: number;
  cues?: readonly Cue[];
  pose: (time: number, context: ClipContext) => Partial<Pose>;
}

const STEP = 0.72;
const HAUL = STEP * 1.25;
const BLOCKS = [
  "block-clay",
  "block-sand",
  "block-grass",
  "block-lilac",
  "block-water",
] as const;

const HAMMER: readonly Vec[] = [
  [20, -31],
  [18, -32],
  [20, -27],
  [15, -23],
  [19, -26],
];
const BRUSH: readonly Vec[] = [
  [20, -25],
  [20, -22],
  [21, -18],
];
const SWING = [
  [0, 4],
  [0.13, 2],
  [0.2, 1],
  [0.27, 0],
  [0.47, 1],
  [0.53, 2],
  [0.6, 3],
  [0.8, 4],
] as const;

const breath = (time: number, period = 2.4): number =>
  0.5 - 0.5 * Math.cos((time / period) * Math.PI * 2);

function breathing(time: number, period?: number): Partial<Pose> {
  const lift = breath(time, period);
  return {
    head: [0, lift * 1.4],
    handL: [0, lift],
    handR: [0, lift],
  };
}

const item = (
  part: string,
  on: Item["on"],
  at: Vec = [0, 0],
  layer: Item["layer"] = "hand",
): Item => ({ part, on, at, layer });

const frame = (time: number, fps: number, names: readonly string[]): string =>
  names[Math.floor(time * fps) % names.length];

const FIST: Vec = [12, -11];

function heldRight(part: string, at: Vec, blink?: string): Partial<Pose> {
  return {
    palmR: "none",
    handR: [at[0] - FIST[0], at[1] - FIST[1]],
    items: [{ ...item(part, "handR", [3, 5]), blink }],
  };
}

function heldLeft(part: string, at: Vec): Partial<Pose> {
  return {
    palmL: "none",
    handL: [at[0] + FIST[0], at[1] - FIST[1]],
    items: [item(part, "handL", [-3, 5])],
  };
}

function heldBoth(
  part: string,
  reach: number,
  y: number,
  layer: Item["layer"] = "hand",
): Partial<Pose> {
  return {
    palmL: "none",
    palmR: "none",
    handL: [FIST[0] - reach, y - FIST[1]],
    handR: [reach - FIST[0], y - FIST[1]],
    items: [item(part, "hands", [0, 5], layer)],
  };
}

function together(left: Partial<Pose>, right: Partial<Pose>): Partial<Pose> {
  return {
    ...left,
    ...right,
    items: [...(left.items ?? []), ...(right.items ?? [])],
  };
}

const armsUp = (left: Vec, right: Vec = [-left[0], left[1]]): Partial<Pose> =>
  together(heldLeft("arm-up-l", left), heldRight("arm-up-r", right));

const HELLO: readonly Vec[] = [
  [22, -27],
  [20, -32],
  [17, -34],
];

function waving(time: number): Partial<Pose> {
  const swing = pick(time % 0.54, [
    [0, 0],
    [0.14, 1],
    [0.27, 2],
    [0.41, 1],
  ] as const);
  return heldRight(`arm-wave-${swing + 1}`, HELLO[swing]);
}

const gesture = (time: number): Partial<Pose> =>
  time % 1.2 < 0.7
    ? heldRight("arm-talk-1", [20, -19])
    : heldRight("arm-talk-2", [21, -23]);

const scratching = (time: number): Partial<Pose> =>
  Math.floor(time * 6) % 2 === 0
    ? heldLeft("hand-scratch-1", [-19, -33])
    : heldLeft("hand-scratch-2", [-19, -32]);

const ASIDE: Vec = [-47, 1];
const NEARBY: Vec = [13, 31];

const talking = (time: number): boolean => time < 1.8;

const SEATED: Partial<Pose> = {
  dip: 10,
  feet: "sole",
  footL: [-3, 0],
  footR: [3, 0],
};

function stride(time: number, length: number): Partial<Pose> {
  const phase = (time / length) % 1;
  const swing = Math.sin(phase * Math.PI * 2);
  const liftL = Math.max(0, Math.cos(phase * Math.PI * 2));
  const liftR = Math.max(0, -Math.cos(phase * Math.PI * 2));
  const bob = Math.abs(swing);
  return {
    body: "side",
    feet: "side",
    headPose: "side",
    footL: [5 * swing, -3.4 * liftL],
    footR: [-5 * swing, -3.4 * liftR],
    toeL: liftL > 0.35,
    toeR: liftR > 0.35,
    dip: bob * 1.6,
    head: [0.6 * swing, bob * 0.8],
    handL: [-6 * swing + 2, -bob],
    handR: [6 * swing - 2, -bob],
  };
}

const CLIPS: Record<ClipName, Clip> = {
  idle: {
    length: 7.2,
    loop: true,
    blink: true,
    gaze: true,
    pose: (time) => breathing(time),
  },

  look: {
    length: 3.6,
    next: "idle",
    blink: true,
    pose: (time) => ({
      ...breathing(time),
      headPose: pick(time, [
        [0, "front"],
        [0.25, "tilt-l"],
        [1.5, "front"],
        [1.75, "side"],
        [3.2, "front"],
      ] as const),
      look: path(time, [
        [0, [0, 0]],
        [0.2, [-2, 0]],
        [1.4, [-2, 0]],
        [1.7, [1, 0]],
        [3.1, [1, 0]],
        [3.4, [0, 0]],
      ]),
    }),
  },

  juggle: {
    length: 3.4,
    still: 0.95,
    next: "idle",
    pose: (time) => {
      const toss = track(time, [
        [0, 0],
        [0.5, 0],
        [0.95, -17, easeOut],
        [1.4, 0, easeIn],
        [1.85, -17, easeOut],
        [2.3, 0, easeIn],
        [3.4, 0],
      ]);
      const taking = track(time, [
        [0, 0],
        [0.45, 1],
        [2.4, 1],
        [3, 0],
      ]);
      const catching = track(time, [
        [0, 0],
        [0.45, 0],
        [0.55, -3],
        [0.95, 0],
        [1.4, 1.5],
        [1.5, -3],
        [1.85, 0],
        [2.3, 1.5],
        [2.6, 0],
        [3.4, 0],
      ]);
      return {
        ...breathing(time),
        palmR: taking > 0.3 ? "under" : "fist",
        handR: [8 * taking, -4 * taking + catching],
        cube: [2 * taking, 17 * taking + toss + catching],
        cubeSpin: 1.6,
        look: [2 * taking, toss < -7 ? -1 : taking],
        headPose: taking > 0.5 ? "tilt-r" : "front",
        mouth: taking > 0.5 ? "grin" : "smile",
      };
    },
  },

  scratch: {
    length: 2.6,
    still: 1.2,
    next: "idle",
    blink: true,
    pose: (time) => {
      const up = track(time, [
        [0, 0],
        [0.35, 1],
        [2, 1],
        [2.5, 0],
      ]);
      const rubbing = up > 0.75;
      return {
        ...breathing(time),
        ...(rubbing
          ? scratching(time)
          : { handL: [-7 * up, -18 * up] }),
        headPose: up > 0.6 ? "tilt-r" : "front",
        eyes: up > 0.8 ? "half" : "open",
        mouth: up > 0.6 ? "flat" : "smile",
        look: [1.4 * up, -up],
      };
    },
  },

  yawn: {
    length: 3,
    still: 1.2,
    next: "idle",
    pose: (time) => {
      const open = track(time, [
        [0, 0],
        [0.6, 1],
        [1.9, 1],
        [2.5, 0],
      ]);
      return {
        ...breathing(time),
        headPose: open > 0.6 ? "up" : "front",
        eyes: open > 0.4 ? "closed" : "half",
        mouth: open > 0.4 ? "yawn" : "flat",
        ...(open > 0.7
          ? heldRight("hand-cover", [5, -29])
          : { handR: [-7 * open, -12 * open] }),
        cube: [0, -2 * open],
      };
    },
  },

  wave: {
    length: 2.5,
    still: 0.9,
    next: "idle",
    pose: (time) => {
      const up = track(time, [
        [0, 0],
        [0.32, 1, overshoot],
        [2, 1],
        [2.4, 0],
      ]);
      return {
        ...breathing(time),
        ...(up > 0.7 ? waving(time) : { handR: [9 * up, -14 * up] }),
        headPose: up > 0.5 ? "tilt-l" : "front",
        eyes: time > 0.5 && time < 1.9 ? "happy" : "open",
        mouth: up > 0.4 ? "grin" : "smile",
        cube: [-10 * up, -10 * up],
        glow: up > 0.6 ? "bright" : "on",
      };
    },
  },

  walk: {
    length: STEP,
    loop: true,
    blink: true,
    cues: [
      { at: 0.18, emit: "dust", from: [-6, 0] },
      { at: 0.54, emit: "dust", from: [-6, 0] },
    ],
    pose: (time) => stride(time, STEP),
  },

  carry: {
    length: HAUL,
    loop: true,
    blink: true,
    cues: [{ at: 0.2, emit: "dust", from: [-7, 0] }],
    pose: (time, { progress }) => {
      const steps = stride(time, HAUL);
      const lean = wave(time, HAUL);
      const count = progress < 0.5 ? 1 : 2;
      return {
        ...steps,
        handL: [2 - lean * 4, 0],
        handR: [-2 + lean * 4, 0],
        eyes: "open",
        mouth: "effort",
        look: [0, -1],
        items: Array.from({ length: count }, (_, index) =>
          item(
            BLOCKS[index + 1],
            "head",
            [-3 + Math.round(lean * index * 1.4), 5 - index * 11],
            "front",
          ),
        ),
        cube: ASIDE,
        glow: "bright",
      };
    },
  },

  build: {
    length: 1.2,
    loop: true,
    blink: true,
    still: 0.3,
    cues: [
      { at: 0.6, emit: "spark", from: [46, -12], count: 2 },
      { at: 0.6, emit: "crumb", from: [44, -14], count: 3 },
    ],
    pose: (time, { progress }) => {
      const step = pick(time, SWING);
      const [x, y] = HAMMER[step];
      const hit = step === 3;
      return {
        ...heldRight(`hold-hammer-${step + 1}`, [x, y]),
        dip: hit ? 2 : 0,
        head: [0, step < 2 ? -1 : 0],
        headPose: step < 2 ? "tilt-l" : "side",
        look: [1, 1],
        eyes: "open",
        mouth: hit ? "effort" : step === 0 ? "grin" : "flat",
        items: [
          item(
            BLOCKS[Math.min(4, Math.floor(progress * 5))],
            "world",
            [38, 0],
            "back",
          ),
          ...(heldRight(`hold-hammer-${step + 1}`, [x, y]).items ?? []),
        ],
        cube: ASIDE,
        glow: hit ? "bright" : "on",
      };
    },
  },

  search: {
    length: 4.8,
    loop: true,
    blink: true,
    pose: (time) => {
      const lift = breath(time, 2.4);
      const aim = pick(time, [
        [0, "center"],
        [0.9, "right"],
        [2.1, "center"],
        [2.7, "left"],
        [4, "center"],
      ] as const);
      const lean = path(time, [
        [0, [0, 0]],
        [0.9, [0, 0]],
        [1.3, [3, 1]],
        [2, [3, 1]],
        [2.7, [0, 0]],
        [3.1, [-3, 1]],
        [3.9, [-3, 1]],
        [4.4, [0, 0]],
      ]);
      const held = heldRight(
        `hold-magnifier-${aim}`,
        [22, -20 + lift],
        "hold-magnifier-blink",
      );
      return {
        ...held,
        sway: lean[0],
        dip: lean[1],
        head: [0, lift],
        handL: [0, lift],
        look: [aim === "left" ? -2 : aim === "right" ? 2 : 0, 0],
        mouth: aim === "center" ? "smile" : "flat",
      };
    },
  },

  read: {
    length: 6,
    loop: true,
    blink: true,
    pose: (time) => {
      const turning = time > 5.2;
      const page = turning ? (time < 5.45 ? 2 : time < 5.7 ? 3 : 1) : 1;
      const lift = breath(time, 3);
      return {
        ...heldBoth(`hold-book-${page}`, 13, -14 + lift),
        head: [0, lift],
        headPose: "down",
        look: [
          track(time % 1.7, [
            [0, -1.6],
            [1.3, 1.6, linear],
            [1.5, -1.6],
            [1.7, -1.6],
          ]),
          1,
        ],
        mouth: null,
        eyes: time > 3.6 && time < 4.3 ? "wide" : "open",
      };
    },
  },

  sleep: {
    length: 3.6,
    loop: true,
    enter: 0.7,
    cues: [
      { at: 0.5, emit: "zed", from: [18, -34] },
      { at: 1.7, emit: "zed", from: [18, -34] },
    ],
    pose: (time) => {
      const lift = breath(time, 3.6);
      return {
        pile: 1,
        head: [0, lift * 1.6],
        handL: [0, lift * 0.8],
        handR: [0, lift * 0.8],
        eyes: "closed",
        mouth: time > 1.4 && time < 2.4 ? "o" : "smile",
        cube: NEARBY,
        cubeSpin: 0,
        glow: lift > 0.6 ? "on" : "dim",
      };
    },
  },

  wake: {
    length: 1.7,
    next: "idle",
    enter: 0.05,
    cues: [
      { at: 0.55, emit: "dust", from: [0, 0], count: 4 },
      { at: 0.55, emit: "ring", from: [0, 0] },
    ],
    pose: (time) => {
      const rise = track(time, [
        [0, 1],
        [0.35, 1.06],
        [0.62, 0, overshoot],
        [1.7, 0],
      ]);
      return {
        pile: Math.max(0, Math.min(1, rise)),
        eyes: time < 0.35 ? "closed" : time < 1.1 ? "wide" : "open",
        mouth: time < 0.4 ? "smile" : time < 1.1 ? "o" : "smile",
        cube: [
          Math.max(0, rise) * NEARBY[0],
          Math.max(0, rise) * NEARBY[1],
        ],
        cubeSpin: time < 1 ? 2 : 0.35,
        glow: time > 0.4 && time < 1.1 ? "bright" : "on",
        air: time > 0.6 && time < 0.9 ? 2 : 0,
      };
    },
  },

  cheer: {
    length: 1.05,
    loop: true,
    still: 0.36,
    cues: [
      { at: 0.24, emit: "confetti", from: [-26, -48], count: 4 },
      { at: 0.24, emit: "confetti", from: [26, -48], count: 4 },
      { at: 0.78, emit: "dust", from: [0, 0], count: 3 },
      { at: 0.78, emit: "ring", from: [0, 0] },
    ],
    pose: (time) => {
      const jump = track(time, [
        [0, 0],
        [0.16, 0],
        [0.45, 11, easeOut],
        [0.76, 0, easeIn],
        [1.05, 0],
      ]);
      const squash = track(time, [
        [0, 0],
        [0.13, 4],
        [0.24, -1],
        [0.76, -1],
        [0.84, 4],
        [1.05, 0],
      ]);
      const reach = track(time, [
        [0, 0],
        [0.13, 2],
        [0.34, -1],
        [0.76, 0],
        [0.88, 3],
        [1.05, 0],
      ]);
      return {
        ...armsUp([-20, -32 + reach]),
        air: jump,
        dip: squash,
        head: [0, squash * 0.4],
        footL: [-1, jump > 3 ? 1 : 0],
        footR: [1, jump > 3 ? 1 : 0],
        headPose: jump > 5 ? "up" : "front",
        eyes: "happy",
        mouth: "grin",
        cube: [-20, -17 + jump * 0.6],
        cubeSpin: 2.2,
        glow: "bright",
      };
    },
  },

  dance: {
    length: 1.6,
    loop: true,
    cues: [
      { at: 0.1, emit: "note", from: [-22, -34] },
      { at: 0.9, emit: "note", from: [22, -34] },
    ],
    pose: (time) => {
      const beat = wave(time, 1.6);
      const step = Math.abs(wave(time, 0.8));
      return {
        sway: beat * 3,
        dip: step * 2.4,
        head: [beat * 1.5, step],
        headPose: beat > 0.45 ? "tilt-r" : beat < -0.45 ? "tilt-l" : "front",
        handL: beat < 0 ? [9 * beat, 16 * beat] : [2, -4],
        handR: beat > 0 ? [9 * beat, -16 * beat] : [-2, -4],
        footL: [0, beat > 0.6 ? -2 : 0],
        footR: [0, beat < -0.6 ? -2 : 0],
        eyes: "happy",
        mouth: "grin",
        cubeSpin: 1.5,
        cube: [0, -step * 3],
        glow: step > 0.7 ? "bright" : "on",
      };
    },
  },

  shrug: {
    length: 3.2,
    still: 1.2,
    next: "idle",
    blink: true,
    pose: (time) => {
      const up = track(time, [
        [0, 0],
        [0.35, 1, overshoot],
        [1.9, 1],
        [2.5, 0],
      ]);
      return {
        ...breathing(time),
        handL: [-8 * up, -7 * up],
        handR: [8 * up, -7 * up],
        palmL: up > 0.4 ? "under" : "fist",
        palmR: up > 0.4 ? "under" : "fist",
        head: [0, 2 * up],
        headPose: up > 0.6 ? "tilt-r" : "front",
        mouth: up > 0.4 ? "flat" : "smile",
        look: [0, -up],
      };
    },
  },

  crash: {
    length: 2.7,
    next: "broken",
    cues: [
      { at: 0.42, emit: "crumb", from: [17, -24], count: 5 },
      { at: 0.95, emit: "dust", from: [24, 0], count: 3 },
    ],
    pose: (time) => {
      const off = time > 0.42;
      const fall = track(time, [
        [0, 0],
        [0.42, 0],
        [0.95, 1, bounce],
        [2.7, 1],
      ]);
      const flicker = Math.floor(time * 12) % 2 ? "dim" : "on";
      return {
        sway: time > 0.3 && time < 0.7 ? wave(time, 0.09) * 1.6 : 0,
        missing: off ? "r" : null,
        items: off
          ? [
              item("arm-r", "world", [18 + 3 * fall, -24 + 15 * fall], "front"),
              item("fist-r", "world", [21 + 8 * fall, -15 + 5 * fall], "front"),
            ]
          : [],
        headPose: time > 1 ? "tilt-r" : "front",
        eyes: time < 0.3 ? "open" : time < 1.1 ? "wide" : "sad",
        mouth: time < 0.3 ? "smile" : time < 1.1 ? "o" : "worry",
        look: time > 1 ? [2, 2] : [0, 0],
        cubeSpin: time < 1.2 ? 2.4 : 0.2,
        glow: off && time < 1.4 ? flicker : off ? "dim" : "on",
        cube: [2, off ? 3 : 0],
      };
    },
  },

  broken: {
    length: 4.8,
    loop: true,
    blink: true,
    cues: [{ at: 2.9, emit: "crumb", from: [16, -24] }],
    pose: (time) => {
      const lift = breath(time);
      const limp = pick(time, [
        [0, 1],
        [1.5, 2],
        [1.75, 1],
        [2, 2],
        [2.25, 1],
        [3.8, 2],
      ] as const);
      const shaking = time > 1.5 && time < 2.4;
      return {
        ...heldLeft(`hold-arm-${limp}`, [
          limp === 1 ? -21 : -22,
          -19 + lift - (shaking ? 1 : 0),
        ]),
        head: [0, lift * 1.4],
        missing: "r",
        headPose: time < 3 ? "tilt-l" : "front",
        eyes: "sad",
        mouth: shaking ? "o" : "worry",
        look: time < 3 ? [-2, 1] : [0, 0],
        glow: "dim",
        cubeSpin: 0.15,
        cube: [1, 3],
      };
    },
  },

  repair: {
    length: 2.5,
    next: "cheer",
    cues: [
      { at: 0.92, emit: "spark", from: [22, -22], count: 5 },
      { at: 1.5, emit: "spark", from: [27, -26], count: 3 },
    ],
    pose: (time) => {
      if (time < 0.45) {
        return {
          ...heldLeft("hold-arm-1", [-21, -20 - time * 4]),
          missing: "r",
          headPose: "tilt-l",
          mouth: "effort",
          look: [-2, 1],
          cubeSpin: 0.6,
        };
      }
      if (time <= 0.9) {
        return {
          missing: "r",
          handL: path(time, [
            [0.45, [-8, -7]],
            [0.9, [0, 0]],
          ]),
          palmL: "open",
          items: [
            item(
              "arm-r",
              "body",
              path(time, [
                [0.45, [-20, -26]],
                [0.68, [-4, -11]],
                [0.9, [7, -23], easeIn],
              ]),
              "front",
            ),
            item(
              "fist-r",
              "body",
              path(time, [
                [0.45, [-26, -36]],
                [0.62, [-16, -14]],
                [0.78, [4, -6]],
                [0.9, [9, -16], easeIn],
              ]),
              "front",
            ),
          ],
          headPose: "tilt-r",
          eyes: "wide",
          mouth: "o",
          look: [time < 0.65 ? -1 : 2, 2],
          cubeSpin: 3,
          glow: "bright",
        };
      }
      const flex = track(time, [
        [0.9, 0],
        [1.1, 0],
        [1.4, 1, overshoot],
        [2.5, 1],
      ]);
      return {
        handR: [8 * flex, -8 * flex + (time > 1.4 ? wave(time, 0.4) * 2 : 0)],
        headPose: time < 1.9 ? "tilt-r" : "front",
        look: time < 1.9 ? [2, 1] : [0, 0],
        eyes: time > 1.9 ? "happy" : "wide",
        mouth: "grin",
        glow: "bright",
        cubeSpin: 2,
      };
    },
  },

  collapse: {
    length: 1.5,
    next: "rebuild",
    enter: 0.03,
    cues: [
      { at: 0.3, emit: "crumb", from: [-20, -28], count: 3 },
      { at: 0.3, emit: "crumb", from: [20, -28], count: 3 },
      { at: 0.62, emit: "dust", from: [0, 0], count: 5 },
      { at: 0.62, emit: "ring", from: [0, 0] },
    ],
    pose: (time) => ({
      sway: time < 0.3 ? wave(time, 0.07) * 1.6 : 0,
      pile: track(time, [
        [0, 0],
        [0.28, 0],
        [0.72, 1, bounce],
        [1.5, 1],
      ]),
      pileShape: "rubble",
      eyes: time < 0.3 ? "wide" : time < 0.75 ? "closed" : "dizzy",
      mouth: time < 0.75 ? "o" : "flat",
      cube: path(time, [
        [0, [0, 0]],
        [0.3, [0, 0]],
        [0.7, [-3, -7], easeOut],
        [1.5, [-6, 2]],
      ]),
      cubeMode: time > 0.8 ? "face" : "spin",
      cubeSpin: 0,
      glow: "dim",
    }),
  },

  rebuild: {
    length: 1.9,
    next: "wave",
    enter: 0.02,
    cues: [
      { at: 0.7, emit: "spark", from: [-26, -14], count: 3 },
      { at: 0.7, emit: "spark", from: [26, -14], count: 3 },
      { at: 1.15, emit: "spark", from: [-26, -40], count: 3 },
      { at: 1.15, emit: "spark", from: [26, -40], count: 3 },
      { at: 1.15, emit: "ring", from: [0, 0] },
    ],
    pose: (time) => ({
      pile: track(time, [
        [0, 1],
        [0.45, 1],
        [1.2, 0, overshoot],
        [1.9, 0],
      ]),
      pileShape: "rubble",
      eyes: time < 0.5 ? "dizzy" : time < 1.1 ? "closed" : "star",
      mouth: time < 1.1 ? "flat" : "grin",
      cubeSpin: 3,
      cube: path(time, [
        [0, [-6, 2]],
        [0.6, [-12, -22]],
        [1.2, [0, -6]],
        [1.9, [0, 0]],
      ]),
      glow: "bright",
    }),
  },

  sit: {
    length: 6,
    loop: true,
    blink: true,
    gaze: true,
    pose: (time) => ({
      ...SEATED,
      handL: [-1, -2],
      handR: [1, -2],
      head: [0, breath(time) * 1.2],
    }),
  },

  fish: {
    length: 7.2,
    loop: true,
    blink: true,
    pose: (time) => {
      const rod = pick(time, [
        [0, 1],
        [4.2, 2],
        [4.5, 1],
        [4.8, 2],
        [5.1, 3],
        [6.4, 1],
      ] as const);
      const tug = rod === 3 ? wave(time, 0.3) : 0;
      const held = heldRight(`hold-rod-${rod}`, [17 + tug, -21]);
      return {
        ...SEATED,
        ...held,
        handL: [-1, -2],
        items: [
          item(
            rod === 1 ? frame(time, 1.2, ["pond-1", "pond-2"]) : "pond-2",
            "world",
            [36, 0],
            "back",
          ),
          ...(held.items ?? []),
        ],
        head: [tug, breath(time) * 1.2],
        headPose: "side",
        look: [2, 1],
        eyes: rod === 3 ? "wide" : rod === 2 ? "open" : time > 6.4 ? "happy" : "half",
        mouth: rod === 3 ? "effort" : rod === 2 ? "o" : "smile",
        cube: ASIDE,
      };
    },
  },

  listen: {
    length: 1.8,
    loop: true,
    cues: [
      { at: 0.3, emit: "note", from: [27, -40] },
      { at: 1.2, emit: "note", from: [27, -40] },
    ],
    pose: (time) => {
      const beat = wave(time, 1.8);
      return {
        head: [beat * 1.6, Math.abs(wave(time, 1.8)) * 1.4],
        headPose: beat > 0.6 ? "tilt-r" : beat < -0.6 ? "tilt-l" : "front",
        eyes: "closed",
        handL: [beat, -1],
        handR: [beat, -1],
        cube: [-53, -3],
        items: [
          item("headphones-back", "head", [0, 13], "back"),
          item("headphones-front", "head", [0, 13], "front"),
        ],
      };
    },
  },

  point: {
    length: 1.5,
    loop: true,
    blink: true,
    pose: (time) => {
      const poke = Math.max(0, wave(time, 0.75)) * 2.4;
      return {
        ...breathing(time, 1.5),
        palmR: "point",
        handR: [5 + poke, -8],
        headPose: "tilt-l",
        look: [2, 0],
        mouth: "grin",
        cube: [11 + poke, 16],
        glow: "bright",
      };
    },
  },

  peek: {
    length: 4.6,
    loop: true,
    blink: true,
    still: 1,
    pose: (time) => {
      const rise = track(time, [
        [0, 0],
        [0.5, 1, overshoot],
        [3.6, 1],
        [4, 0],
        [4.6, 0],
      ]);
      const holding = rise > 0.4;
      return {
        dip: 27 + 26 * (1 - rise),
        footL: [0, 40],
        footR: [0, 40],
        palmL: "none",
        palmR: "none",
        look: path(time, [
          [0, [0, 0]],
          [1, [-2, 0]],
          [1.8, [-2, 0]],
          [2.2, [2, 0]],
          [3.2, [2, 0]],
          [3.6, [0, 0]],
        ]),
        mouth: null,
        cube: [0, 4],
        items: [
          item("peek-ledge", "world", [0, 5], "front"),
          ...(holding
            ? [
                item("hand-ledge-l", "world", [-16, -4], "front"),
                item("hand-ledge-r", "world", [16, -4], "front"),
              ]
            : []),
        ],
      };
    },
  },

  catch: {
    length: 1.2,
    loop: true,
    blink: true,
    pose: (time) => {
      const hop = Math.abs(wave(time, 1.2));
      const reach = wave(time, 0.6);
      return {
        ...armsUp([-20, -32 + reach], [20, -32 - reach]),
        dip: 2 - hop * 2,
        headPose: "up",
        eyes: "star",
        mouth: "grin",
        cube: [-20, -13 - hop * 2],
        cubeSpin: 1.4,
        glow: "bright",
      };
    },
  },

  refuse: {
    length: 2.2,
    loop: true,
    blink: true,
    pose: (time) => {
      const shake = time < 1.1 ? wave(time, 0.55) : 0;
      return {
        ...heldBoth("arms-crossed", 6, -17),
        head: [shake * 1.8, 0],
        look: [shake * 1.2, 0],
        eyes: "half",
        mouth: "flat",
        glow: "dim",
        cubeSpin: 0.15,
      };
    },
  },

  take: {
    length: 1.6,
    next: "cheer",
    enter: 0.05,
    cues: [
      { at: 0.38, emit: "spark", from: [-18, -14], count: 3 },
      { at: 0.38, emit: "spark", from: [18, -14], count: 3 },
      { at: 0.42, emit: "ring", from: [0, 0] },
    ],
    pose: (time) => {
      const falling = time < 0.27;
      const give = track(time, [
        [0, 0],
        [0.34, 0],
        [0.44, 4],
        [0.7, -1],
        [0.9, 0],
        [1.6, 0],
      ]);
      const drop = track(time, [
        [0, -58],
        [0.27, -16, easeIn],
      ]);
      const sink = track(time, [
        [0.27, -13],
        [0.34, -9],
      ]);
      const waiting = armsUp([-20, -32 + time * 14]);
      return {
        ...(falling
          ? {
              ...waiting,
              items: [
                ...(waiting.items ?? []),
                item("block-lilac", "world", [0, drop], "front"),
              ],
            }
          : heldBoth("hold-block", 9, sink + Math.max(0, give) * 0.5)),
        dip: give,
        headPose: falling ? "up" : time < 1.1 ? "down" : "front",
        eyes: falling ? "wide" : time < 1.1 ? "star" : "happy",
        mouth: "grin",
        cube: ASIDE,
        glow: "bright",
      };
    },
  },

  sign: {
    length: 5.2,
    loop: true,
    blink: true,
    cues: [{ at: 2.4, emit: "drop", from: [-21, -38] }],
    pose: (time) => {
      const up = track(time, [
        [0, 0],
        [2.9, 0],
        [3.2, 1],
        [4.6, 1],
        [5, 0],
        [5.2, 0],
      ]);
      const puzzled = up > 0.75;
      const reading = time > 1 && time < 2.8;
      const held = scratching(time);
      return {
        ...breathing(time),
        ...(puzzled ? held : { handL: [-7 * up, -18 * up] }),
        items: [
          item("sign", "world", [31, 0], "back"),
          item("question", "world", [31, -19], "back"),
          ...(puzzled ? (held.items ?? []) : []),
        ],
        headPose: reading ? "side" : puzzled ? "tilt-r" : "front",
        look: reading ? [1.4, 1] : puzzled ? [1, -1] : [-1, 0],
        mouth: "flat",
        eyes: puzzled ? "half" : "open",
      };
    },
  },

  talk: {
    length: 2.4,
    loop: true,
    blink: true,
    gaze: true,
    pose: (time) => ({
      ...breathing(time),
      ...gesture(time),
      mouth: pick(time % 0.8, [
        [0, "talk"],
        [0.14, "smile"],
        [0.28, "o"],
        [0.42, "talk"],
        [0.6, "smile"],
      ] as const),
      headPose: time > 1.2 ? "tilt-r" : "front",
    }),
  },

  think: {
    length: 3.2,
    loop: true,
    blink: true,
    pose: (time) => {
      const lift = breath(time, 1.6);
      const turn = time < 1.6 ? -1 : 1;
      return {
        ...heldRight("hand-chin", [turn < 0 ? 9 : 10, -20 + lift]),
        head: [0, lift],
        handL: [0, lift],
        headPose: turn < 0 ? "tilt-l" : "tilt-r",
        look: [turn * 1.4, -2],
        mouth: "flat",
        cube: [-20 + wave(time, 3.2) * 18, -10 + wave(time, 3.2, 0.25) * 3],
        cubeSpin: 1.4,
        glow: Math.floor(time * 2.5) % 2 ? "bright" : "on",
      };
    },
  },

  idea: {
    length: 2,
    still: 1,
    next: "idle",
    cues: [
      { at: 0.3, emit: "spark", from: [-14, -60], count: 2 },
      { at: 0.3, emit: "spark", from: [8, -62], count: 2 },
    ],
    pose: (time) => {
      const shown = time > 0.2 && time < 1.7;
      const held = heldRight("hand-up", [
        21,
        -31 + track(time, [
          [0, 10],
          [0.3, 0, overshoot],
          [2, 0],
        ]),
      ]);
      return {
        ...breathing(time),
        ...(shown
          ? held
          : { handR: [8 * Math.min(1, time * 5), -10 * Math.min(1, time * 5)] }),
        air: track(time, [
          [0, 0],
          [0.25, 4, easeOut],
          [0.5, 0, easeIn],
          [2, 0],
        ]),
        eyes: shown ? "star" : "wide",
        mouth: "grin",
        items: shown
          ? [...(held.items ?? []), item("idea", "head", [-4, -12], "front")]
          : [],
        cube: ASIDE,
        glow: "bright",
      };
    },
  },

  offline: {
    length: 4.4,
    loop: true,
    blink: true,
    pose: (time) => {
      const lift = breath(time, 4.4);
      const looking = time < 2.6;
      return {
        ...heldRight(frame(time, 1.6, ["hold-plug-1", "hold-plug-2"]), [
          22,
          -18 + lift,
        ]),
        head: [0, lift * 1.4],
        handL: [0, lift],
        cubeMode: "off",
        cubeSpin: 0,
        cube: [5, 4],
        headPose: looking ? "tilt-r" : "front",
        look: looking ? [2, 1] : [0, 0],
        eyes: "sad",
        mouth: looking ? "flat" : "worry",
        glow: "dim",
      };
    },
  },

  gift: {
    length: 2.4,
    loop: true,
    blink: true,
    cues: [
      { at: 1.25, emit: "spark", from: [-18, -20], count: 2 },
      { at: 1.25, emit: "spark", from: [18, -20], count: 2 },
    ],
    pose: (time) => {
      const offer = breath(time, 1.2) * 2;
      const open = time > 1.2 && time < 1.9;
      return {
        ...heldBoth(open ? "hold-gift-2" : "hold-gift-1", 9, -10 + offer),
        head: [0, offer * 0.6],
        eyes: open ? "star" : "happy",
        mouth: "grin",
        headPose: time < 1.2 ? "tilt-l" : "front",
      };
    },
  },

  trophy: {
    length: 1.6,
    loop: true,
    cues: [
      { at: 0.1, emit: "confetti", from: [-26, -48], count: 4 },
      { at: 0.7, emit: "spark", from: [30, -48], count: 2 },
      { at: 0.9, emit: "confetti", from: [26, -48], count: 4 },
    ],
    pose: (time) => {
      const lift = Math.abs(wave(time, 1.6)) * 2;
      return {
        ...heldRight(frame(time, 2.5, ["hold-trophy-1", "hold-trophy-2"]), [
          21,
          -28 - lift,
        ]),
        handL: [-1, -lift],
        dip: 2 - lift,
        eyes: "happy",
        mouth: "grin",
        cube: ASIDE,
        cubeSpin: 1.6,
        glow: "bright",
      };
    },
  },

  cold: {
    length: 3.2,
    loop: true,
    blink: true,
    cues: [
      { at: 0.1, emit: "snow", from: [-24, -58] },
      { at: 0.9, emit: "snow", from: [26, -58] },
      { at: 1.7, emit: "snow", from: [-30, -58] },
      { at: 2.5, emit: "snow", from: [32, -58] },
    ],
    pose: (time) => {
      const shiver = time < 1.6 ? wave(time, 0.16) * 0.7 : 0;
      const held = heldBoth(
        frame(time, 3, ["hold-mug-1", "hold-mug-2", "hold-mug-3"]),
        9,
        -11,
      );
      return {
        ...held,
        sway: shiver,
        head: [0, 1],
        eyes: time < 1.6 ? "sad" : "half",
        mouth: time < 1.6 ? "effort" : "smile",
        items: [item("scarf-wool", "body", [0, -22]), ...(held.items ?? [])],
      };
    },
  },

  paint: {
    length: 7.2,
    loop: true,
    blink: true,
    pose: (time) => {
      const height = pick(time % 0.8, [
        [0, 0],
        [0.2, 1],
        [0.4, 2],
        [0.6, 1],
      ] as const);
      const step = 1 + Math.min(2, Math.floor(time / 2));
      const admiring = time > 6;
      const held = heldRight(`hold-brush-${height + 1}`, BRUSH[height]);
      return {
        ...breathing(time),
        ...(admiring ? {} : held),
        items: [
          item(`easel-${step}`, "world", [37, 0], "back"),
          ...(admiring ? [] : (held.items ?? [])),
        ],
        headPose: admiring ? "tilt-r" : "front",
        look: [2, admiring ? 0 : height - 1],
        eyes: admiring ? "happy" : "open",
        mouth: admiring ? "grin" : "smile",
        cube: ASIDE,
      };
    },
  },

  photo: {
    length: 3.2,
    loop: true,
    cues: [
      { at: 1.8, emit: "spark", from: [-20, -26], count: 2 },
      { at: 1.8, emit: "spark", from: [20, -26], count: 2 },
    ],
    blink: true,
    pose: (time) => {
      const flash = time > 1.75 && time < 2;
      const lift = breath(time, 3.2);
      return {
        ...heldBoth(flash ? "hold-camera-2" : "hold-camera-1", 12, -15 + lift),
        head: [0, lift],
        eyes: flash ? "closed" : time > 2 && time < 2.8 ? "happy" : "open",
        mouth: flash ? "o" : time > 2 ? "grin" : "smile",
        headPose: time < 1.2 ? "tilt-l" : "front",
        glow: flash ? "bright" : "on",
      };
    },
  },

  play: {
    length: 2.8,
    loop: true,
    blink: true,
    pose: (time) => {
      const press = pick(time % 0.7, [
        [0, 1],
        [0.14, 2],
        [0.28, 1],
        [0.42, 3],
        [0.56, 2],
      ] as const);
      const lean = wave(time, 2.8);
      return {
        ...SEATED,
        ...heldBoth(`hold-gamepad-${press}`, 12, -19),
        sway: lean * 1.6,
        head: [lean, 0],
        headPose: lean > 0.5 ? "tilt-r" : lean < -0.5 ? "tilt-l" : "front",
        look: [lean, 1],
        mouth: time < 1.6 ? "effort" : "grin",
      };
    },
  },

  mail: {
    length: 2.6,
    loop: true,
    blink: true,
    pose: (time) => {
      const lift = breath(time, 1.3);
      return {
        ...heldRight(frame(time, 3, ["hold-letter-1", "hold-letter-2"]), [
          22,
          -24 - lift * 3,
        ]),
        head: [0, lift],
        handL: [0, lift],
        cube: ASIDE,
        mouth: "grin",
        headPose: "tilt-l",
        look: time < 1.6 ? [2, 0] : [0, 0],
        eyes: time > 1.8 && time < 2.4 ? "happy" : "open",
      };
    },
  },

  call: {
    length: 2.8,
    loop: true,
    blink: true,
    pose: (time) => ({
      ...together(
        heldLeft("hold-phone", [-22, -28]),
        talking(time) ? gesture(time) : {},
      ),
      headPose: "tilt-l",
      look: [talking(time) ? 1 : -1, 0],
      mouth: talking(time)
        ? pick(time % 0.6, [
            [0, "talk"],
            [0.2, "smile"],
            [0.4, "o"],
          ] as const)
        : "smile",
      glow: Math.floor(time * 3) % 2 ? "bright" : "on",
    }),
  },

  campfire: {
    length: 8.4,
    loop: true,
    blink: true,
    cues: [
      { at: 6.4, emit: "steam", from: [33, -38] },
      { at: 7, emit: "steam", from: [35, -38] },
    ],
    pose: (time) => {
      const roast = time < 3 ? 1 : time < 5.6 ? 2 : 3;
      const burnt = roast === 3;
      const held = heldRight(`hold-stick-${roast}`, [
        16,
        -23 + (burnt && time < 6.6 ? wave(time, 0.3) : 0),
      ]);
      return {
        ...SEATED,
        ...held,
        handL: [-1, -2],
        head: [0, breath(time) * 1.2],
        headPose: "side",
        look: [1, burnt ? -1 : 0],
        eyes: burnt
          ? time < 6.6
            ? "wide"
            : "sad"
          : time > 3.6
            ? "happy"
            : "half",
        mouth: burnt ? (time < 6.6 ? "o" : "flat") : "smile",
        items: [
          item(
            frame(time, 7, ["campfire-1", "campfire-2", "campfire-3"]),
            "world",
            [34, 0],
            "back",
          ),
          ...(held.items ?? []),
        ],
        cube: ASIDE,
      };
    },
  },

  flag: {
    length: 1.6,
    loop: true,
    blink: true,
    pose: (time) => {
      const lift = breath(time, 0.8);
      return {
        ...heldRight(
          frame(time, 7.5, [
            "hold-flag-1",
            "hold-flag-2",
            "hold-flag-3",
            "hold-flag-4",
          ]),
          [22, -26 - lift],
        ),
        head: [0, lift],
        handL: [0, lift],
        cube: ASIDE,
        eyes: "happy",
        mouth: "grin",
      };
    },
  },

  love: {
    length: 1.8,
    loop: true,
    cues: [
      { at: 0.2, emit: "heart", from: [-14, -50] },
      { at: 1.1, emit: "heart", from: [12, -52] },
    ],
    pose: (time) => {
      const beat = time % 0.9 < 0.3;
      return {
        ...heldBoth(beat ? "hold-heart-2" : "hold-heart-1", 12, -10),
        head: [0, beat ? 0 : 1],
        eyes: "heart",
        mouth: "grin",
        headPose: time < 0.9 ? "tilt-l" : "tilt-r",
        cube: ASIDE,
        glow: "bright",
      };
    },
  },

  land: {
    length: 1,
    next: "wave",
    enter: 0,
    cues: [
      { at: 0.4, emit: "ring", from: [0, 0] },
      { at: 0.4, emit: "dust", from: [0, 0], count: 5 },
    ],
    pose: (time) => {
      const arms = path(time, [
        [0, [10, -16]],
        [0.4, [10, -16]],
        [0.55, [1, 3]],
        [1, [0, 0]],
      ]);
      return {
        air: track(time, [
          [0, 60],
          [0.4, 0, easeIn],
          [1, 0],
        ]),
        dip: track(time, [
          [0, -1],
          [0.4, -1],
          [0.48, 6],
          [0.75, -1],
          [1, 0],
        ]),
        handL: [-arms[0], arms[1]],
        handR: arms,
        eyes: time < 0.42 ? "wide" : time < 0.6 ? "closed" : "open",
        mouth: time < 0.42 ? "o" : "smile",
        cube: [
          0,
          track(time, [
            [0, -8],
            [0.5, -12],
            [1, 0],
          ]),
        ],
      };
    },
  },
};

export const CLIP_NAMES = Object.keys(CLIPS) as ClipName[];

export function clipOf(name: ClipName): Clip {
  return CLIPS[name];
}
