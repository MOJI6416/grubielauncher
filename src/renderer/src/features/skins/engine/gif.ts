export interface GifFrame {
  data: Uint8ClampedArray;
}

export interface Palette {
  colors: Uint8Array;
  lookup: Uint8Array;
}

const BUCKETS = 32 * 32 * 32;
const TRANSPARENT_INDEX = 255;
const MAX_COLORS = 255;
const ALPHA_CUTOFF = 128;
const MAX_CODE = 4095;

const bucketOf = (red: number, green: number, blue: number) =>
  ((red >> 3) << 10) | ((green >> 3) << 5) | (blue >> 3);

export class PaletteBuilder {
  private readonly counts = new Uint32Array(BUCKETS);
  private readonly sums = new Float64Array(BUCKETS * 3);

  add({ data }: GifFrame, step = 1): void {
    for (let at = 0; at < data.length; at += 4 * step) {
      if (data[at + 3] < ALPHA_CUTOFF) continue;
      const bucket = bucketOf(data[at], data[at + 1], data[at + 2]);
      this.counts[bucket] += 1;
      this.sums[bucket * 3] += data[at];
      this.sums[bucket * 3 + 1] += data[at + 1];
      this.sums[bucket * 3 + 2] += data[at + 2];
    }
  }

  build(): Palette {
    const used: number[] = [];
    for (let bucket = 0; bucket < BUCKETS; bucket += 1) {
      if (this.counts[bucket] > 0) used.push(bucket);
    }
    const boxes = used.length > 0 ? this.split(used) : [];
    const colors = new Uint8Array(256 * 3);
    const averages = boxes.map((box, index) => {
      const average = this.average(box);
      colors.set(average, index * 3);
      return average;
    });

    return { colors, lookup: this.nearest(averages) };
  }

  private channel(bucket: number, channel: number): number {
    return this.sums[bucket * 3 + channel] / this.counts[bucket];
  }

  private split(used: number[]): number[][] {
    const boxes = [used];
    while (boxes.length < MAX_COLORS) {
      let widest = -1;
      let widestScore = 0;
      let widestChannel = 0;
      boxes.forEach((box, index) => {
        if (box.length < 2) return;
        const { score, channel } = this.spread(box);
        if (score > widestScore) {
          widest = index;
          widestScore = score;
          widestChannel = channel;
        }
      });
      if (widest < 0) break;

      const box = boxes[widest].sort(
        (a, b) =>
          this.channel(a, widestChannel) - this.channel(b, widestChannel),
      );
      const total = box.reduce((sum, bucket) => sum + this.counts[bucket], 0);
      let seen = 0;
      let cut = 1;
      for (let index = 0; index < box.length - 1; index += 1) {
        seen += this.counts[box[index]];
        cut = index + 1;
        if (seen * 2 >= total) break;
      }
      boxes.splice(widest, 1, box.slice(0, cut), box.slice(cut));
    }

    return boxes;
  }

  private spread(box: number[]): { score: number; channel: number } {
    let score = 0;
    let channel = 0;
    let weight = 0;
    for (const bucket of box) weight += this.counts[bucket];
    for (let candidate = 0; candidate < 3; candidate += 1) {
      let low = 255;
      let high = 0;
      for (const bucket of box) {
        const value = this.channel(bucket, candidate);
        low = Math.min(low, value);
        high = Math.max(high, value);
      }
      const width = (high - low) * Math.sqrt(Math.sqrt(weight));
      if (width > score) {
        score = width;
        channel = candidate;
      }
    }

    return { score, channel };
  }

  private average(box: number[]): [number, number, number] {
    let weight = 0;
    const sum = [0, 0, 0];
    for (const bucket of box) {
      weight += this.counts[bucket];
      for (let channel = 0; channel < 3; channel += 1) {
        sum[channel] += this.sums[bucket * 3 + channel];
      }
    }

    return sum.map((value) => Math.round(value / weight)) as [
      number,
      number,
      number,
    ];
  }

  private nearest(averages: [number, number, number][]): Uint8Array {
    const lookup = new Uint8Array(BUCKETS);
    if (averages.length === 0) return lookup;

    for (let bucket = 0; bucket < BUCKETS; bucket += 1) {
      const known = this.counts[bucket] > 0;
      const red = known ? this.channel(bucket, 0) : ((bucket >> 10) << 3) + 4;
      const green = known
        ? this.channel(bucket, 1)
        : (((bucket >> 5) & 31) << 3) + 4;
      const blue = known ? this.channel(bucket, 2) : ((bucket & 31) << 3) + 4;
      let best = 0;
      let bestDistance = Number.POSITIVE_INFINITY;
      for (let index = 0; index < averages.length; index += 1) {
        const [r, g, b] = averages[index];
        const distance =
          (r - red) ** 2 * 2 + (g - green) ** 2 * 4 + (b - blue) ** 2 * 3;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = index;
        }
      }
      lookup[bucket] = best;
    }

    return lookup;
  }
}

export function indexFrame({ data }: GifFrame, palette: Palette): Uint8Array {
  const indices = new Uint8Array(data.length / 4);
  for (let pixel = 0; pixel < indices.length; pixel += 1) {
    const at = pixel * 4;
    indices[pixel] =
      data[at + 3] < ALPHA_CUTOFF
        ? TRANSPARENT_INDEX
        : palette.lookup[bucketOf(data[at], data[at + 1], data[at + 2])];
  }

  return indices;
}

class ByteWriter {
  private readonly chunks: Uint8Array[] = [];
  private chunk = new Uint8Array(65_536);
  private used = 0;

  byte(value: number): void {
    if (this.used === this.chunk.length) this.flush();
    this.chunk[this.used] = value;
    this.used += 1;
  }

  short(value: number): void {
    this.byte(value & 255);
    this.byte((value >> 8) & 255);
  }

  bytes(values: Uint8Array): void {
    for (const value of values) this.byte(value);
  }

  text(value: string): void {
    for (const char of value) this.byte(char.charCodeAt(0));
  }

  private flush(): void {
    this.chunks.push(this.chunk.subarray(0, this.used));
    this.chunk = new Uint8Array(65_536);
    this.used = 0;
  }

  result(): Uint8Array<ArrayBuffer> {
    this.flush();
    const total = this.chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const out = new Uint8Array(total);
    let at = 0;
    for (const chunk of this.chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }

    return out;
  }
}

function writeLzw(writer: ByteWriter, indices: Uint8Array): void {
  const clearCode = 256;
  const endCode = 257;
  const block = new Uint8Array(255);
  let blockSize = 0;
  let bits = 0;
  let bitCount = 0;
  let codeSize = 9;
  let nextCode = 258;
  let known = new Map<number, number>();

  const flushBlock = () => {
    if (blockSize === 0) return;
    writer.byte(blockSize);
    writer.bytes(block.subarray(0, blockSize));
    blockSize = 0;
  };
  const emit = (code: number) => {
    bits |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      block[blockSize] = bits & 255;
      blockSize += 1;
      if (blockSize === 255) flushBlock();
      bits >>>= 8;
      bitCount -= 8;
    }
  };

  writer.byte(8);
  emit(clearCode);
  let prefix = indices[0];
  for (let at = 1; at < indices.length; at += 1) {
    const next = indices[at];
    const key = (prefix << 8) | next;
    const code = known.get(key);
    if (code !== undefined) {
      prefix = code;
      continue;
    }

    emit(prefix);
    if (nextCode > MAX_CODE) {
      emit(clearCode);
      known = new Map();
      codeSize = 9;
      nextCode = 258;
    } else {
      known.set(key, nextCode);
      if (nextCode === 1 << codeSize) codeSize += 1;
      nextCode += 1;
    }
    prefix = next;
  }
  emit(prefix);
  emit(endCode);
  if (bitCount > 0) {
    block[blockSize] = bits & 255;
    blockSize += 1;
  }
  flushBlock();
  writer.byte(0);
}

export class GifWriter {
  private readonly writer = new ByteWriter();

  constructor(
    private readonly width: number,
    private readonly height: number,
    private readonly palette: Palette,
    private readonly transparent: boolean,
  ) {
    const { writer } = this;
    writer.text("GIF89a");
    writer.short(width);
    writer.short(height);
    writer.byte(0xf7);
    writer.byte(transparent ? TRANSPARENT_INDEX : 0);
    writer.byte(0);
    writer.bytes(palette.colors);
    writer.byte(0x21);
    writer.byte(0xff);
    writer.byte(11);
    writer.text("NETSCAPE2.0");
    writer.byte(3);
    writer.byte(1);
    writer.short(0);
    writer.byte(0);
  }

  frame(frame: GifFrame, hundredths: number): void {
    const { writer } = this;
    writer.byte(0x21);
    writer.byte(0xf9);
    writer.byte(4);
    writer.byte(this.transparent ? 0b1001 : 0b0100);
    writer.short(hundredths);
    writer.byte(this.transparent ? TRANSPARENT_INDEX : 0);
    writer.byte(0);
    writer.byte(0x2c);
    writer.short(0);
    writer.short(0);
    writer.short(this.width);
    writer.short(this.height);
    writer.byte(0);
    writeLzw(writer, indexFrame(frame, this.palette));
  }

  finish(): Uint8Array<ArrayBuffer> {
    this.writer.byte(0x3b);

    return this.writer.result();
  }
}
