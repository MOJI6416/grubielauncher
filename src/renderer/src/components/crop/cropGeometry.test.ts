import { describe, expect, it } from "vitest";
import {
  type CropView,
  type Size,
  blendViews,
  clampView,
  coversFrame,
  fitView,
  flipView,
  initialView,
  normalizeAngle,
  panView,
  rotateView,
  snapAngle,
  stageFrame,
  viewMatrix,
  viewScale,
  wheelFactor,
  zoomRange,
  zoomView,
} from "./cropGeometry";

type Pixel = [number, number, number, number];
type Raster = Size & { at: (x: number, y: number) => Pixel };

const EMPTY: Pixel = [0, 0, 0, 0];
const COVER: Size = { width: 256, height: 256 };
const ICON: Size = { width: 64, height: 64 };

const numbered = (width: number, height: number): Raster => ({
  width,
  height,
  at: (x, y) => [x % 256, y % 256, 7, (x + y) % 3 === 0 ? 0 : 255],
});

function render(image: Raster, view: CropView, frame: Size): Pixel[][] {
  const [a, b, c, d, e, f] = viewMatrix(view, image, frame, {
    scale: 1,
    center: { x: frame.width / 2, y: frame.height / 2 },
  });
  const det = a * d - b * c;
  return Array.from({ length: frame.height }, (_, row) =>
    Array.from({ length: frame.width }, (_, column) => {
      const px = column + 0.5 - e;
      const py = row + 0.5 - f;
      const x = Math.floor((d * px - c * py) / det);
      const y = Math.floor((a * py - b * px) / det);
      return x >= 0 && y >= 0 && x < image.width && y < image.height
        ? image.at(x, y)
        : EMPTY;
    }),
  );
}

const source = (image: Raster): Pixel[][] =>
  Array.from({ length: image.height }, (_, y) =>
    Array.from({ length: image.width }, (_, x) => image.at(x, y)),
  );

const sourceUnder = (
  view: CropView,
  image: Size,
  frame: Size,
  point: { x: number; y: number },
) => {
  const [a, b, c, d, e, f] = viewMatrix(view, image, frame, {
    scale: 1,
    center: { x: 0, y: 0 },
  });
  const det = a * d - b * c;
  return {
    x: (d * (point.x - e) - c * (point.y - f)) / det,
    y: (a * (point.y - f) - b * (point.x - e)) / det,
  };
};

describe("opening a picture", () => {
  it("leaves an already cropped picture untouched, transparent pixels included", () => {
    for (const frame of [COVER, ICON]) {
      const image = numbered(frame.width, frame.height);
      expect(render(image, initialView(image), frame)).toEqual(source(image));
    }
  });

  it("fills the frame and centres a picture of another shape", () => {
    const wide = { width: 1920, height: 1080 };
    const view = clampView(initialView(wide), wide, COVER);
    expect(viewScale(view, wide, COVER)).toBeCloseTo(256 / 1080);
    expect(view).toMatchObject({ x: 960, y: 540, zoom: 1 });
    expect(coversFrame(view, wide, COVER)).toBe(true);
  });

  it("scales a tiny picture up in whole blocks", () => {
    const image = numbered(16, 16);
    const pixels = render(image, initialView(image), ICON);
    pixels.forEach((row, y) =>
      row.forEach((pixel, x) =>
        expect(pixel).toEqual(image.at(Math.floor(x / 4), Math.floor(y / 4))),
      ),
    );
  });

  it("handles a very large and a very narrow picture", () => {
    for (const image of [
      { width: 8000, height: 8000 },
      { width: 8000, height: 40 },
      { width: 1, height: 1 },
    ]) {
      const view = clampView(initialView(image), image, COVER);
      expect(coversFrame(view, image, COVER)).toBe(true);
      const near = zoomView(view, image, COVER, 1e6);
      expect(viewScale(near, image, COVER)).toBeGreaterThanOrEqual(4);
      expect(coversFrame(near, image, COVER)).toBe(true);
    }
  });
});

describe("moving", () => {
  const image = { width: 1000, height: 600 };

  it("follows the pointer one to one", () => {
    const start = zoomView(initialView(image), image, COVER, 2);
    const moved = panView(start, image, COVER, { x: 10, y: -6 });
    const point = { x: 20, y: 30 };
    const before = sourceUnder(start, image, COVER, point);
    const after = sourceUnder(moved, image, COVER, { x: 30, y: 24 });
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it("stops at every edge at any angle and zoom", () => {
    for (const angle of [0, 90, 180, -90, 17, 45, -133]) {
      for (const zoom of [1, 1.7, 5]) {
        for (const shift of [
          { x: 1e5, y: 1e5 },
          { x: -1e5, y: 3 },
          { x: 12, y: -1e5 },
        ]) {
          const turned = rotateView(initialView(image), image, COVER, angle);
          const near = zoomView(turned, image, COVER, zoom);
          const moved = panView(near, image, COVER, shift);
          expect(coversFrame(moved, image, COVER)).toBe(true);
        }
      }
    }
  });

  it("follows the pointer when the picture is rotated and mirrored", () => {
    const turned = flipView(
      rotateView(initialView(image), image, COVER, 30),
      "x",
    );
    const start = zoomView(turned, image, COVER, 3);
    const moved = panView(start, image, COVER, { x: 9, y: 4 });
    const before = sourceUnder(start, image, COVER, { x: 0, y: 0 });
    const after = sourceUnder(moved, image, COVER, { x: 9, y: 4 });
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });
});

describe("zooming", () => {
  const image = { width: 1000, height: 600 };

  it("keeps the point under the cursor in place", () => {
    for (const angle of [0, 90, 25]) {
      const start = zoomView(
        rotateView(initialView(image), image, COVER, angle),
        image,
        COVER,
        2,
      );
      const cursor = { x: -40, y: 25 };
      const near = zoomView(start, image, COVER, 1.3, cursor);
      const before = sourceUnder(start, image, COVER, cursor);
      const after = sourceUnder(near, image, COVER, cursor);
      expect(after.x).toBeCloseTo(before.x);
      expect(after.y).toBeCloseTo(before.y);
    }
  });

  it("never shows an empty edge when zooming out", () => {
    const near = zoomView(initialView(image), image, COVER, 6, {
      x: 128,
      y: 128,
    });
    const far = zoomView(near, image, COVER, 0.01, { x: -128, y: -128 });
    expect(far.zoom).toBe(1);
    expect(coversFrame(far, image, COVER)).toBe(true);
  });

  it("limits the zoom range", () => {
    const view = initialView(image);
    const range = zoomRange(view, image, COVER);
    expect(zoomView(view, image, COVER, 1e9).zoom).toBe(range.max);
    expect(zoomRange(fitView(view, image, "contain"), image, COVER).min).toBe(
      0.25,
    );
  });

  it("turns wheel steps into gentle factors", () => {
    expect(wheelFactor(-100, false)).toBeCloseTo(1.1);
    expect(wheelFactor(100, false)).toBeCloseTo(1 / 1.1);
    expect(wheelFactor(-3, true)).toBeCloseTo(wheelFactor(-99, false));
    expect(wheelFactor(-5000, false)).toBeLessThan(1.13);
    expect(wheelFactor(0, false)).toBe(1);
  });
});

describe("rotating", () => {
  it("turns the pixels clockwise by quarters without loss", () => {
    const image = numbered(64, 64);
    const right = render(
      image,
      rotateView(initialView(image), image, ICON, 90),
      ICON,
    );
    const half = render(
      image,
      rotateView(initialView(image), image, ICON, 180),
      ICON,
    );
    const left = render(
      image,
      rotateView(initialView(image), image, ICON, -90),
      ICON,
    );
    for (const [x, y] of [
      [0, 0],
      [63, 0],
      [5, 40],
      [63, 63],
    ]) {
      expect(right[x][63 - y]).toEqual(image.at(x, y));
      expect(half[63 - y][63 - x]).toEqual(image.at(x, y));
      expect(left[63 - x][y]).toEqual(image.at(x, y));
    }
  });

  it("comes back to the same picture after four turns", () => {
    const image = { width: 900, height: 500 };
    const start = panView(
      zoomView(initialView(image), image, COVER, 3),
      image,
      COVER,
      { x: 30, y: 10 },
    );
    let view = start;
    for (let turn = 0; turn < 4; turn += 1) {
      view = rotateView(view, image, COVER, view.angle + 90);
    }
    expect(view).toEqual(start);
  });

  it("covers the frame at any angle", () => {
    const image = { width: 700, height: 300 };
    for (let angle = -180; angle <= 180; angle += 7) {
      const view = rotateView(initialView(image), image, COVER, angle);
      expect(coversFrame(view, image, COVER)).toBe(true);
    }
  });

  it("sticks to the quarter turns", () => {
    expect(snapAngle(3)).toBe(0);
    expect(snapAngle(-3)).toBe(0);
    expect(snapAngle(87)).toBe(90);
    expect(snapAngle(-94)).toBe(-90);
    expect(snapAngle(178)).toBe(180);
    expect(snapAngle(-178)).toBe(-180);
    expect(snapAngle(5)).toBe(5);
    expect(snapAngle(45)).toBe(45);
    expect(Object.is(normalizeAngle(-360), -0)).toBe(false);
    expect(normalizeAngle(270)).toBe(-90);
    expect(normalizeAngle(-180)).toBe(180);
  });
});

describe("mirroring", () => {
  it("mirrors the pixels on both axes and back", () => {
    const image = numbered(64, 64);
    const view = initialView(image);
    const across = render(image, flipView(view, "x"), ICON);
    const down = render(image, flipView(view, "y"), ICON);
    for (const [x, y] of [
      [0, 0],
      [11, 40],
      [63, 2],
    ]) {
      expect(across[y][63 - x]).toEqual(image.at(x, y));
      expect(down[63 - y][x]).toEqual(image.at(x, y));
    }
    expect(flipView(flipView(view, "x"), "x")).toEqual(view);
  });

  it("mirrors what is on screen even when the picture is turned", () => {
    const image = numbered(64, 64);
    const turned = rotateView(initialView(image), image, ICON, 90);
    const before = render(image, turned, ICON);
    const after = render(image, flipView(turned, "x"), ICON);
    expect(after.map((row) => [...row].reverse())).toEqual(before);
  });

  it("keeps the frame covered", () => {
    const image = { width: 900, height: 500 };
    const start = panView(
      rotateView(initialView(image), image, COVER, 20),
      image,
      COVER,
      { x: 500, y: 0 },
    );
    expect(coversFrame(flipView(start, "x"), image, COVER)).toBe(true);
    expect(coversFrame(flipView(start, "y"), image, COVER)).toBe(true);
  });
});

describe("showing the whole picture", () => {
  const image = numbered(200, 100);
  const whole = fitView(initialView(image), image, "contain");

  it("fits the picture and leaves transparent bands", () => {
    const pixels = render(image, whole, COVER);
    expect(viewScale(whole, image, COVER)).toBeCloseTo(1.28);
    expect(pixels[10][128]).toEqual(EMPTY);
    expect(pixels[245][128]).toEqual(EMPTY);
    expect(pixels[128][0]).toEqual(image.at(0, 50));
    expect(coversFrame(whole, image, COVER)).toBe(false);
  });

  it("keeps a smaller picture inside the frame", () => {
    const small = zoomView(whole, image, COVER, 0.5);
    const moved = panView(small, image, COVER, { x: 1e4, y: 1e4 });
    const [a, , , d, e, f] = viewMatrix(moved, image, COVER, {
      scale: 1,
      center: { x: 128, y: 128 },
    });
    expect(e + a * image.width).toBeCloseTo(256);
    expect(f + d * image.height).toBeCloseTo(256);
  });

  it("does not let an enlarged picture leave the frame", () => {
    const near = zoomView(whole, image, COVER, 4);
    const moved = panView(near, image, COVER, { x: 1e4, y: -1e4 });
    expect(coversFrame(moved, image, COVER)).toBe(true);
  });

  it("goes back to filling the frame", () => {
    const filled = fitView(whole, image, "cover");
    expect(filled).toEqual(initialView(image));
  });
});

describe("animating", () => {
  const image = { width: 900, height: 500 };

  it("starts and ends exactly on the given views and never shows a gap", () => {
    const from = zoomView(initialView(image), image, COVER, 2);
    const to = rotateView(initialView(image), image, COVER, 90);
    expect(blendViews(from, to, image, COVER, 1)).toBe(to);
    const first = blendViews(from, to, image, COVER, 0);
    expect(viewScale(first, image, COVER)).toBeCloseTo(
      viewScale(from, image, COVER),
    );
    for (let step = 0; step <= 1; step += 0.05) {
      expect(
        coversFrame(blendViews(from, to, image, COVER, step), image, COVER),
      ).toBe(true);
    }
  });

  it("turns the short way round", () => {
    const from = rotateView(initialView(image), image, COVER, 180);
    const to = rotateView(initialView(image), image, COVER, -90);
    expect(
      normalizeAngle(blendViews(from, to, image, COVER, 0.5).angle),
    ).toBeCloseTo(-135);
  });
});

describe("stage frame", () => {
  it("shows the output in whole steps and keeps its shape", () => {
    const stage = { width: 408, height: 320 };
    expect(stageFrame(stage, COVER, 24)).toEqual(COVER);
    expect(stageFrame(stage, ICON, 24)).toEqual({ width: 256, height: 256 });
    const wide = stageFrame(stage, { width: 1600, height: 400 }, 24);
    expect(wide.width / wide.height).toBeCloseTo(4);
    expect(wide.width).toBeCloseTo(360);
  });
});
