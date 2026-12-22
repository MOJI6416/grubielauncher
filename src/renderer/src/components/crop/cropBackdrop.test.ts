import { describe, expect, it } from "vitest";
import {
  type PixelSample,
  backdropColor,
  blurredBackdrop,
  brightness,
  hasTransparency,
  looksLikePixelArt,
} from "./cropBackdrop";

type Rgba = [number, number, number, number];

const sample = (
  width: number,
  height: number,
  at: (x: number, y: number) => Rgba,
): PixelSample => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) data.set(at(x, y), (y * width + x) * 4);
  }
  return { data, width, height };
};

const isEdge = (x: number, y: number, side: number) =>
  x === 0 || y === 0 || x === side - 1 || y === side - 1;

describe("transparency", () => {
  it("is found even in a single soft pixel", () => {
    expect(hasTransparency(sample(8, 8, () => [1, 2, 3, 255]))).toBe(false);
    expect(
      hasTransparency(
        sample(8, 8, (x, y) => [1, 2, 3, x === 3 && y === 5 ? 120 : 255]),
      ),
    ).toBe(true);
  });
});

describe("colour from the picture", () => {
  it("continues the edge of an opaque picture", () => {
    const picture = sample(16, 16, (x, y) =>
      isEdge(x, y, 16) ? [40, 90, 200, 255] : [250, 10, 10, 255],
    );
    expect(backdropColor(picture)).toEqual([40, 90, 200]);
  });

  it("stands out behind a light logo and behind a dark one", () => {
    const logo = (color: [number, number, number]) =>
      sample(16, 16, (x, y) =>
        x > 3 && x < 12 && y > 3 && y < 12 ? [...color, 255] : [0, 0, 0, 0],
      );
    const behindLight = backdropColor(logo([240, 220, 120]));
    const behindDark = backdropColor(logo([30, 40, 90]));
    expect(brightness(behindLight)).toBeLessThan(0.2);
    expect(brightness(behindDark)).toBeGreaterThan(0.8);
    expect(behindDark[2]).toBeGreaterThan(behindDark[0]);
  });

  it("survives a fully transparent picture", () => {
    expect(backdropColor(sample(4, 4, () => [0, 0, 0, 0]))).toEqual([
      128, 128, 128,
    ]);
  });
});

describe("blurred copy", () => {
  it("keeps a flat picture flat up to the very edge", () => {
    const flat = blurredBackdrop(
      sample(12, 9, () => [10, 120, 240, 255]),
      [0, 0, 0],
      4,
    );
    for (let index = 0; index < flat.data.length; index += 4) {
      expect([...flat.data.slice(index, index + 4)]).toEqual([
        10, 120, 240, 255,
      ]);
    }
  });

  it("smooths a hard border and stays opaque", () => {
    const half = blurredBackdrop(
      sample(32, 4, (x) => (x < 16 ? [0, 0, 0, 255] : [255, 255, 255, 255])),
      [0, 0, 0],
      3,
    );
    const row = Array.from({ length: 32 }, (_, x) => half.data[x * 4]);
    expect(row[0]).toBe(0);
    expect(row[31]).toBe(255);
    for (let x = 1; x < 32; x += 1) {
      expect(row[x]).toBeGreaterThanOrEqual(row[x - 1]);
    }
    expect(row[15]).toBeGreaterThan(80);
    expect(row[16]).toBeLessThan(175);
  });

  it("puts the chosen colour under the transparent parts", () => {
    const clear = blurredBackdrop(
      sample(6, 6, () => [255, 0, 0, 0]),
      [20, 30, 40],
      2,
    );
    expect([...clear.data.slice(0, 4)]).toEqual([20, 30, 40, 255]);
  });
});

describe("pixel art", () => {
  it("is assumed only for small pictures", () => {
    expect(looksLikePixelArt(16, 16)).toBe(true);
    expect(looksLikePixelArt(64, 32)).toBe(true);
    expect(looksLikePixelArt(65, 10)).toBe(false);
    expect(looksLikePixelArt(256, 256)).toBe(false);
  });
});
