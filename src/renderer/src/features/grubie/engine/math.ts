export type Vec = readonly [number, number];

export type Ease = (t: number) => number;

export const linear: Ease = (t) => t;
export const smooth: Ease = (t) => t * t * (3 - 2 * t);
export const easeOut: Ease = (t) => 1 - (1 - t) * (1 - t);
export const easeIn: Ease = (t) => t * t;
export const hold: Ease = (t) => (t < 1 ? 0 : 1);
export const overshoot: Ease = (t) => {
  const back = t - 1;
  return 1 + 2.4 * back * back * back + 1.4 * back * back;
};
export const bounce: Ease = (t) => {
  if (t < 0.55) return (t / 0.55) ** 2;
  if (t < 0.8) return 1 - 0.22 * (1 - ((t - 0.675) / 0.125) ** 2);
  return 1 - 0.07 * (1 - ((t - 0.9) / 0.1) ** 2);
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function mix(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

export function mixVec(from: Vec, to: Vec, t: number): Vec {
  return [mix(from[0], to[0], t), mix(from[1], to[1], t)];
}

export function add(a: Vec, b: Vec): Vec {
  return [a[0] + b[0], a[1] + b[1]];
}

export function wave(t: number, period: number, phase = 0): number {
  return Math.sin((t / period + phase) * Math.PI * 2);
}

type Key<T> = readonly [time: number, value: T, ease?: Ease];

function sample<T>(
  time: number,
  keys: readonly Key<T>[],
  blend: (from: T, to: T, t: number) => T,
): T {
  const next = keys.findIndex((key) => key[0] > time);
  if (next === 0) return keys[0][1];
  if (next === -1) return keys[keys.length - 1][1];
  const [start, from] = keys[next - 1];
  const [end, to, ease = smooth] = keys[next];
  return blend(from, to, ease((time - start) / (end - start)));
}

export function track(time: number, keys: readonly Key<number>[]): number {
  return sample(time, keys, mix);
}

export function path(time: number, keys: readonly Key<Vec>[]): Vec {
  return sample(time, keys, mixVec);
}

export function pick<T>(time: number, keys: readonly (readonly [number, T])[]): T {
  let value = keys[0][1];
  for (const [start, next] of keys) if (time >= start) value = next;
  return value;
}

export function randomSource(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
