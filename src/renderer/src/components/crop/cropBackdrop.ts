export type Rgb = [number, number, number];

export interface PixelSample {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

const SOLID_ALPHA = 200;
const VISIBLE_ALPHA = 32;
const EDGE_SHARE = 0.9;
const BUCKET_SHIFT = 5;
const DARK_TARGET = 0.16;
const LIGHT_TARGET = 0.88;
const PIXEL_ART_SIDE = 64;
const FALLBACK: Rgb = [128, 128, 128];

export function hasTransparency({ data }: PixelSample): boolean {
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] < 250) return true;
  }
  return false;
}

export function looksLikePixelArt(width: number, height: number): boolean {
  return Math.max(width, height) <= PIXEL_ART_SIDE;
}

function commonColor({ data }: PixelSample, offsets: number[]): Rgb | null {
  const buckets = new Map<number, [number, number, number, number]>();
  for (const offset of offsets) {
    const alpha = data[offset + 3];
    if (alpha < VISIBLE_ALPHA) continue;
    const key =
      ((data[offset] >> BUCKET_SHIFT) << 6) |
      ((data[offset + 1] >> BUCKET_SHIFT) << 3) |
      (data[offset + 2] >> BUCKET_SHIFT);
    const bucket = buckets.get(key) ?? [0, 0, 0, 0];
    bucket[0] += data[offset] * alpha;
    bucket[1] += data[offset + 1] * alpha;
    bucket[2] += data[offset + 2] * alpha;
    bucket[3] += alpha;
    buckets.set(key, bucket);
  }

  let best: [number, number, number, number] | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket[3] > best[3]) best = bucket;
  }
  if (!best) return null;
  const weight = best[3];
  return [
    Math.round(best[0] / weight),
    Math.round(best[1] / weight),
    Math.round(best[2] / weight),
  ];
}

export function brightness([red, green, blue]: Rgb): number {
  return (red * 0.2126 + green * 0.7152 + blue * 0.0722) / 255;
}

function contrasting(color: Rgb): Rgb {
  const light = brightness(color);
  if (light > 0.5) {
    const factor = DARK_TARGET / light;
    return [
      Math.round(color[0] * factor),
      Math.round(color[1] * factor),
      Math.round(color[2] * factor),
    ];
  }
  const lift = (LIGHT_TARGET - light) / (1 - light);
  return [
    Math.round(color[0] + (255 - color[0]) * lift),
    Math.round(color[1] + (255 - color[1]) * lift),
    Math.round(color[2] + (255 - color[2]) * lift),
  ];
}

export function backdropColor(sample: PixelSample): Rgb {
  const { data, width, height } = sample;
  const edge: number[] = [];
  const all: number[] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      all.push(offset);
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        edge.push(offset);
      }
    }
  }

  const solid = edge.filter((offset) => data[offset + 3] >= SOLID_ALPHA);
  if (edge.length > 0 && solid.length >= edge.length * EDGE_SHARE) {
    return commonColor(sample, solid) ?? FALLBACK;
  }

  const subject = commonColor(sample, all);
  return subject ? contrasting(subject) : FALLBACK;
}

function blurLine(
  source: Float32Array,
  target: Float32Array,
  start: number,
  step: number,
  count: number,
  radius: number,
): void {
  const span = radius * 2 + 1;
  const at = (index: number) =>
    start + Math.min(count - 1, Math.max(0, index)) * step;

  for (let channel = 0; channel < 3; channel += 1) {
    let sum = 0;
    for (let index = -radius; index <= radius; index += 1) {
      sum += source[at(index) + channel];
    }
    for (let index = 0; index < count; index += 1) {
      target[at(index) + channel] = sum / span;
      sum +=
        source[at(index + radius + 1) + channel] -
        source[at(index - radius) + channel];
    }
  }
}

export function blurredBackdrop(
  sample: PixelSample,
  color: Rgb,
  radius: number,
  passes = 3,
): PixelSample {
  const { data, width, height } = sample;
  let from = new Float32Array(width * height * 3);
  let to = new Float32Array(from.length);
  for (let index = 0; index < width * height; index += 1) {
    const alpha = data[index * 4 + 3] / 255;
    for (let channel = 0; channel < 3; channel += 1) {
      from[index * 3 + channel] =
        data[index * 4 + channel] * alpha + color[channel] * (1 - alpha);
    }
  }

  for (let pass = 0; pass < passes; pass += 1) {
    for (let y = 0; y < height; y += 1) {
      blurLine(from, to, y * width * 3, 3, width, radius);
    }
    [from, to] = [to, from];
    for (let x = 0; x < width; x += 1) {
      blurLine(from, to, x * 3, width * 3, height, radius);
    }
    [from, to] = [to, from];
  }

  const result = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    result[index * 4] = from[index * 3];
    result[index * 4 + 1] = from[index * 3 + 1];
    result[index * 4 + 2] = from[index * 3 + 2];
    result[index * 4 + 3] = 255;
  }
  return { data: result, width, height };
}
