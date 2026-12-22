export const SOUND_RATE = 48000;

const LOUDNESS_WINDOW = Math.round(0.4 * SOUND_RATE);
const PEAK_CEILING = 10 ** (-1 / 20);
const SILENCE = 1e-5;
const HEAD_THRESHOLD = 10 ** (-40 / 20);
const TAIL_THRESHOLD = 10 ** (-60 / 20);
const TAIL_ROOM = Math.round(0.012 * SOUND_RATE);
const FADE_FRAMES = Math.round(0.01 * SOUND_RATE);

export type Channels = Float32Array[];

type Biquad = readonly [number, number, number, number, number];

const SHELF: Biquad = [
  1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241,
  0.73248077421585,
];
const HIGHPASS: Biquad = [1, -2, 1, -1.99004745483398, 0.99007225036621];

function filter(input: Float64Array, [b0, b1, b2, a1, a2]: Biquad) {
  const output = new Float64Array(input.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let index = 0; index < input.length; index += 1) {
    const x = input[index];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    output[index] = y;
  }
  return output;
}

export function decibels(value: number): number {
  return 10 ** (value / 20);
}

export function peakOf(channels: Channels): number {
  let peak = 0;
  for (const channel of channels) {
    for (const sample of channel) peak = Math.max(peak, Math.abs(sample));
  }
  return peak;
}

export function loudnessOf(channels: Channels): number {
  const frames = channels[0]?.length ?? 0;
  const power = new Float64Array(frames);
  for (const channel of channels) {
    const weighted = filter(filter(Float64Array.from(channel), SHELF), HIGHPASS);
    for (let index = 0; index < frames; index += 1) {
      power[index] += weighted[index] ** 2;
    }
  }

  let sum = 0;
  let loudest = 0;
  for (let index = 0; index < frames; index += 1) {
    sum += power[index];
    if (index >= LOUDNESS_WINDOW) sum -= power[index - LOUDNESS_WINDOW];
    loudest = Math.max(loudest, sum);
  }
  return -0.691 + 10 * Math.log10(loudest / LOUDNESS_WINDOW + 1e-12);
}

export function firstAudibleFrame(channels: Channels): number {
  const threshold = peakOf(channels) * HEAD_THRESHOLD;
  if (threshold < SILENCE * HEAD_THRESHOLD) return 0;
  const frames = channels[0]?.length ?? 0;
  for (let index = 0; index < frames; index += 1) {
    if (channels.some((channel) => Math.abs(channel[index]) > threshold)) {
      return index;
    }
  }
  return 0;
}

function lastAudibleFrame(channels: Channels, threshold: number): number {
  for (let index = channels[0].length - 1; index > 0; index -= 1) {
    if (channels.some((channel) => Math.abs(channel[index]) > threshold)) {
      return index;
    }
  }
  return 0;
}

function foldInto(channel: Float32Array, frames: number): Float32Array {
  const folded = new Float32Array(frames);
  for (let index = 0; index < channel.length; index += 1) {
    folded[index % frames] += channel[index];
  }
  return folded;
}

export function finishSound(
  channels: Channels,
  { level, loopFrames }: { level: number; loopFrames?: number },
): Channels | null {
  if (peakOf(channels) < SILENCE) return null;

  const shaped = loopFrames
    ? channels.map((channel) => foldInto(channel, loopFrames))
    : channels.map((channel) => Float32Array.from(channel));

  const gain = Math.min(
    decibels(level - loudnessOf(shaped)),
    PEAK_CEILING / peakOf(shaped),
  );
  for (const channel of shaped) {
    for (let index = 0; index < channel.length; index += 1) {
      channel[index] *= gain;
    }
  }
  if (loopFrames) return shaped;

  const last = lastAudibleFrame(shaped, peakOf(shaped) * TAIL_THRESHOLD);
  const end = Math.min(shaped[0].length, last + TAIL_ROOM);
  const fade = Math.min(FADE_FRAMES, end);
  return shaped.map((channel) => {
    const cut = channel.slice(0, end);
    for (let index = 0; index < fade; index += 1) {
      cut[end - 1 - index] *= index / fade;
    }
    return cut;
  });
}

const FULL_VOLUME_GAIN = decibels(7);
const VOLUME_CURVE = 1.5;

export function volumeGain(volume: number): number {
  const share = Math.min(100, Math.max(0, volume)) / 100;
  return share ** VOLUME_CURVE * FULL_VOLUME_GAIN;
}

const LIMITER_KNEE = 0.7;
const LIMITER_CEILING = 0.98;
export const LIMITER_RANGE = 4;

export function limited(sample: number): number {
  const magnitude = Math.abs(sample);
  if (magnitude <= LIMITER_KNEE) return sample;
  const span = LIMITER_CEILING - LIMITER_KNEE;
  return (
    Math.sign(sample) *
    (LIMITER_KNEE + span * Math.tanh((magnitude - LIMITER_KNEE) / span))
  );
}

export function limiterCurve(points = 8193): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(points);
  for (let index = 0; index < points; index += 1) {
    curve[index] = limited(((index / (points - 1)) * 2 - 1) * LIMITER_RANGE);
  }
  return curve;
}
