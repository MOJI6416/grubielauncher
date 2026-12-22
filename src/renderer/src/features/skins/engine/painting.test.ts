import { describe, expect, it } from "vitest";
import {
  PaintHistory,
  colorAt,
  dab,
  flood,
  hexToRgb,
  mainColors,
  mirrorTexel,
  rgbToHex,
  type PaintSurface,
} from "./painting";
import type { TexelHit } from "./picking";
import { BOX_FACES, LIMBS, facePoint, faceRects, limbBox } from "./rig";
import { blankSkin, paintRect } from "./testSkin";
import { prepareSkin } from "./texture";

const FRONT = 4;
const surface = (scale = 1): PaintSurface => ({
  image: blankSkin(scale),
  model: "classic",
  scale,
});
const headFront = (x: number, y: number): TexelHit => ({
  limb: "head",
  face: FRONT,
  outer: false,
  x: 8 + x,
  y: 8 + y,
});

describe("painting", () => {
  it("keeps a wide brush inside the face", () => {
    const target = surface();
    expect(dab(target, headFront(0, 0), [1, 2, 3], 3)).toBe(true);
    expect(colorAt(target.image, 8, 8)).toEqual([1, 2, 3]);
    expect(colorAt(target.image, 9, 9)).toEqual([1, 2, 3]);
    expect(colorAt(target.image, 7, 8)).toBeNull();
    expect(colorAt(target.image, 8, 7)).toBeNull();
    expect(dab(target, headFront(0, 0), [1, 2, 3], 3)).toBe(false);
  });

  it("erases only the second layer", () => {
    const target = surface();
    paintRect(target.image, 0, 0, 64, 64, [5, 5, 5, 255]);
    expect(dab(target, headFront(2, 2), null, 1)).toBe(false);
    const hat: TexelHit = {
      limb: "head",
      face: FRONT,
      outer: true,
      x: 42,
      y: 10,
    };
    expect(dab(target, hat, null, 1)).toBe(true);
    expect(colorAt(target.image, 42, 10)).toBeNull();
  });

  it("fills one connected area of a face", () => {
    const target = surface();
    paintRect(target.image, 8, 8, 8, 8, [10, 10, 10, 255]);
    paintRect(target.image, 11, 8, 1, 8, [90, 0, 0, 255]);
    expect(flood(target, headFront(0, 0), [0, 200, 0])).toBe(true);
    expect(colorAt(target.image, 10, 15)).toEqual([0, 200, 0]);
    expect(colorAt(target.image, 11, 12)).toEqual([90, 0, 0]);
    expect(colorAt(target.image, 12, 12)).toEqual([10, 10, 10]);
    expect(flood(target, headFront(0, 0), [0, 200, 0])).toBe(false);
  });

  it("fills a noisy area but stops at another color", () => {
    const target = surface();
    for (let x = 0; x < 8; x += 1) {
      const shade = x < 5 ? 40 + (x % 2) * 14 : 120;
      paintRect(target.image, 8 + x, 8, 1, 8, [shade, shade, shade, 255]);
    }
    expect(flood(target, headFront(0, 0), [50, 50, 50])).toBe(true);
    expect(colorAt(target.image, 12, 15)).toEqual([50, 50, 50]);
    expect(colorAt(target.image, 13, 15)).toEqual([120, 120, 120]);
  });

  it("mirrors a texel to the same place on the other side of the body", () => {
    const target = surface(2);
    for (const limb of LIMBS) {
      const shape = limbBox(limb, "classic");
      faceRects(shape).forEach((rect, face) => {
        const hit: TexelHit = {
          limb,
          face,
          outer: false,
          x: rect.x * 2 + 1,
          y: rect.y * 2 + 3,
        };
        const twin = mirrorTexel(target, hit);
        expect(mirrorTexel(target, twin)).toEqual(hit);

        const place = (spot: TexelHit) => {
          const owner = limbBox(spot.limb, "classic");
          const area = faceRects(owner)[spot.face];
          return facePoint(
            owner,
            BOX_FACES[spot.face],
            (spot.x + 0.5 - area.x * 2) / (area.width * 2),
            (spot.y + 0.5 - area.y * 2) / (area.height * 2),
          );
        };
        const [x, y, z] = place(hit);
        const [tx, ty, tz] = place(twin);
        expect(tx).toBeCloseTo(-x);
        expect(ty).toBeCloseTo(y);
        expect(tz).toBeCloseTo(z);
      });
    }
  });

  it("undoes and redoes strokes without touching the source skin", () => {
    const source = prepareSkin(blankSkin())!;
    const history = new PaintHistory(source, "classic");
    expect(history.changed).toBe(false);

    history.checkpoint();
    dab(history.surface, headFront(1, 1), [7, 7, 7], 1);
    expect(history.changed).toBe(true);
    expect(colorAt(source.image, 9, 9)).toEqual([0, 0, 0]);

    expect(history.undo()).toBe(true);
    expect(colorAt(history.surface.image, 9, 9)).toEqual([0, 0, 0]);
    expect(history.changed).toBe(false);
    expect(history.redo()).toBe(true);
    expect(colorAt(history.surface.image, 9, 9)).toEqual([7, 7, 7]);
    expect(history.redo()).toBe(false);

    history.markSaved();
    expect(history.changed).toBe(false);
  });

  it("offers the main colours of a skin first", () => {
    const target = surface();
    paintRect(target.image, 8, 8, 8, 8, [200, 10, 10, 255]);
    paintRect(target.image, 20, 20, 8, 3, [10, 10, 200, 255]);
    paintRect(target.image, 20, 24, 1, 1, [205, 12, 10, 255]);
    expect(mainColors(target, 2)).toEqual(["#c80a0a", "#0a0ac8"]);
  });

  it("reads and writes colours", () => {
    expect(rgbToHex([255, 0, 16])).toBe("#ff0010");
    expect(hexToRgb("#FF0010")).toEqual([255, 0, 16]);
    expect(hexToRgb("red")).toBeNull();
  });
});
