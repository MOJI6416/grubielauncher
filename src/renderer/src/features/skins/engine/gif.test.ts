import { describe, expect, it } from "vitest";
import { GifWriter, PaletteBuilder, indexFrame, type GifFrame } from "./gif";

function readGif(bytes: Uint8Array): {
  width: number;
  height: number;
  frames: { indices: number[]; delay: number; transparent: boolean }[];
} {
  let at = 6;
  const byte = () => bytes[at++];
  const short = () => byte() | (byte() << 8);
  const width = short();
  const height = short();
  at += 3 + 256 * 3;
  const frames: { indices: number[]; delay: number; transparent: boolean }[] =
    [];
  let delay = 0;
  let transparent = false;

  for (;;) {
    const marker = byte();
    if (marker === 0x3b) return { width, height, frames };
    if (marker === 0x21) {
      const label = byte();
      if (label === 0xf9) {
        at += 1;
        transparent = (byte() & 1) === 1;
        delay = short();
        at += 2;
        continue;
      }
      for (let size = byte(); size > 0; size = byte()) at += size;
      continue;
    }
    expect(marker).toBe(0x2c);
    at += 9;
    const minimum = byte();
    const data: number[] = [];
    for (let size = byte(); size > 0; size = byte()) {
      data.push(...bytes.subarray(at, at + size));
      at += size;
    }
    frames.push({ indices: readLzw(data, minimum), delay, transparent });
  }
}

function readLzw(data: number[], minimum: number): number[] {
  const clear = 1 << minimum;
  const end = clear + 1;
  const out: number[] = [];
  let size = minimum + 1;
  let table: number[][] = [];
  let previous: number[] | null = null;
  let bits = 0;
  let count = 0;
  let at = 0;
  const reset = () => {
    table = Array.from({ length: clear }, (_, index) => [index]);
    table.push([], []);
    size = minimum + 1;
    previous = null;
  };
  reset();

  for (;;) {
    while (count < size) {
      bits |= data[at++] << count;
      count += 8;
    }
    const code = bits & ((1 << size) - 1);
    bits >>>= size;
    count -= size;
    if (code === clear) {
      reset();
      continue;
    }
    if (code === end) return out;
    const entry: number[] = table[code] ?? [
      ...(previous ?? []),
      (previous ?? [])[0],
    ];
    out.push(...entry);
    if (previous && table.length < 4096) table.push([...previous, entry[0]]);
    if (table.length === 1 << size && size < 12) size += 1;
    previous = entry;
  }
}

function noise(size: number, seed: number): GifFrame {
  const data = new Uint8ClampedArray(size * size * 4);
  let state = seed;
  for (let at = 0; at < data.length; at += 1) {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    data[at] = at % 4 === 3 ? ((state >> 16) % 5 === 0 ? 0 : 255) : state >> 16;
  }

  return { data };
}

describe("gif", () => {
  it("writes frames that decode back to the same colours", () => {
    const frames = [noise(96, 3), noise(96, 11)];
    const builder = new PaletteBuilder();
    for (const frame of frames) builder.add(frame);
    const palette = builder.build();
    const writer = new GifWriter(96, 96, palette, true);
    for (const frame of frames) writer.frame(frame, 5);
    const back = readGif(writer.finish());

    expect([back.width, back.height]).toEqual([96, 96]);
    expect(back.frames).toHaveLength(2);
    back.frames.forEach((frame, index) => {
      expect(frame.delay).toBe(5);
      expect(frame.transparent).toBe(true);
      expect(frame.indices).toEqual([...indexFrame(frames[index], palette)]);
    });
  });

  it("keeps a picture with few colours exact", () => {
    const data = new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 9, 9, 9, 0,
    ]);
    const builder = new PaletteBuilder();
    builder.add({ data });
    const palette = builder.build();
    const indices = indexFrame({ data }, palette);
    const color = (index: number) => [
      ...palette.colors.subarray(index * 3, index * 3 + 3),
    ];

    expect(color(indices[0])).toEqual([255, 0, 0]);
    expect(color(indices[1])).toEqual([0, 255, 0]);
    expect(color(indices[2])).toEqual([0, 0, 255]);
    expect(indices[3]).toBe(255);
  });
});
