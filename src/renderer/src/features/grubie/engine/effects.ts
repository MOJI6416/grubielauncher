import type { Effect } from "./clips";
import type { Vec } from "./math";

export interface Particle {
  frames: readonly string[];
  at: Vec;
  speed: Vec;
  fall: number;
  drift: number;
  sway: number;
  floor: number;
  life: number;
  age: number;
  behind: boolean;
}

type Random = () => number;
type Emitter = (at: Vec, random: Random, index: number) => Particle;

const STILL: Omit<Particle, "frames" | "at" | "life"> = {
  speed: [0, 0],
  fall: 0,
  drift: 0,
  sway: 0,
  floor: 400,
  age: 0,
  behind: false,
};

const spread = (random: Random, width: number): number =>
  (random() - 0.5) * 2 * width;

const DUST = ["dust-1", "dust-2", "dust-3", "dust-4"];
const SPARK = ["spark-1", "spark-2", "spark-3", "spark-4", "spark-2"];

export const CUE_EFFECTS: Record<Effect, Emitter> = {
  dust: (at, random, index) => {
    const side = index % 2 ? 1 : -1;
    return {
      ...STILL,
      frames: DUST,
      at: [at[0] + side * (6 + random() * 8), at[1] - 1 - random() * 2],
      speed: [side * (10 + random() * 14), -5 - random() * 5],
      life: 0.42 + random() * 0.16,
    };
  },
  ring: (at) => ({
    ...STILL,
    frames: ["ring-1", "ring-2", "ring-3"],
    at,
    life: 0.3,
    behind: true,
  }),
  spark: (at, random) => ({
    ...STILL,
    frames: SPARK,
    at: [at[0] + spread(random, 5), at[1] + spread(random, 4)],
    speed: [Math.sign(at[0]) * 10 + spread(random, 16), -14 + spread(random, 14)],
    fall: 14,
    life: 0.45 + random() * 0.3,
  }),
  confetti: (at, random) => ({
    ...STILL,
    frames: [`confetti-${1 + Math.floor(random() * 6)}`],
    at: [at[0] + spread(random, 6), at[1]],
    speed: [Math.sign(at[0]) * 8 + spread(random, 24), -34 - random() * 22],
    fall: 42,
    drift: 1.6,
    sway: random() * 6,
    floor: -1,
    life: 1.3 + random() * 0.5,
    behind: true,
  }),
  zed: (at) => ({
    ...STILL,
    frames: ["zed-a", "zed-b", "zed-b", "zed-c", "zed-c"],
    at,
    speed: [5, -10],
    drift: 1.8,
    life: 1.9,
  }),
  crumb: (at, random) => ({
    ...STILL,
    frames: [`crumb-${1 + Math.floor(random() * 4)}`],
    at: [at[0] + spread(random, 5), at[1]],
    speed: [Math.sign(at[0]) * 8 + spread(random, 14), -16 - random() * 14],
    fall: 95,
    floor: -1,
    life: 0.9 + random() * 0.5,
  }),
  note: (at, random) => ({
    ...STILL,
    frames: [random() < 0.5 ? "note-1" : "note-2"],
    at,
    speed: [Math.sign(at[0]) * 4, -12],
    drift: 2,
    sway: random() * 6,
    life: 1.4,
  }),
  drop: (at) => ({
    ...STILL,
    frames: ["drop"],
    at,
    speed: [-6, 2],
    fall: 18,
    life: 0.8,
  }),
  steam: (at, random) => ({
    ...STILL,
    frames: ["dust-1", "dust-2", "dust-3", "dust-4"],
    at,
    speed: [2, -11],
    drift: 1.5,
    sway: random() * 6,
    life: 1.6,
  }),
  heart: (at, random) => ({
    ...STILL,
    frames: ["heart"],
    at: [at[0] + spread(random, 3), at[1]],
    speed: [0, -11],
    drift: 2.2,
    sway: random() * 6,
    life: 1.4,
  }),
  snow: (at, random) => ({
    ...STILL,
    frames: ["snow"],
    at: [at[0] + spread(random, 14), at[1]],
    speed: [3, 17],
    drift: 3,
    sway: random() * 6,
    floor: -1,
    life: 3.4,
  }),
};
