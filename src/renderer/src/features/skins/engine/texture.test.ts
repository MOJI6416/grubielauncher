import { describe, expect, it } from "vitest";
import { createPixelImage } from "../skinTexture";
import { paintRect, blankSkin } from "./testSkin";
import {
  createTexture,
  hasTranslucentOuter,
  prepareCape,
  prepareSkin,
  updateTexture,
} from "./texture";

const at = (
  image: { width: number; data: Uint8ClampedArray },
  x: number,
  y: number,
) => [
  ...image.data.subarray(
    (y * image.width + x) * 4,
    (y * image.width + x) * 4 + 4,
  ),
];

describe("skin preparation", () => {
  it("clears a second layer painted with a solid background", () => {
    const image = blankSkin();
    paintRect(image, 0, 0, 64, 64, [10, 20, 30, 255]);
    const skin = prepareSkin(image)!;

    expect(at(skin.image, 8, 8)).toEqual([10, 20, 30, 255]);
    expect(at(skin.image, 40, 8)).toEqual([0, 0, 0, 0]);
    expect(at(skin.image, 20, 36)).toEqual([0, 0, 0, 0]);
    expect(at(skin.image, 52, 52)).toEqual([0, 0, 0, 0]);
  });

  it("keeps a second layer that has transparent texels", () => {
    const image = blankSkin();
    paintRect(image, 0, 0, 64, 32, [10, 20, 30, 255]);
    const skin = prepareSkin(image)!;

    expect(at(skin.image, 40, 8)).toEqual([10, 20, 30, 255]);
  });

  it("mirrors the right limbs of an old 64x32 skin to the left", () => {
    const image = createPixelImage(64, 32);
    paintRect(image, 4, 20, 1, 1, [200, 0, 0, 255]);
    const skin = prepareSkin(image)!;

    expect(skin.image.height).toBe(64);
    expect(at(skin.image, 23, 52)).toEqual([200, 0, 0, 255]);
  });

  it("makes the first layer opaque without touching the source", () => {
    const image = blankSkin();
    paintRect(image, 8, 8, 1, 1, [50, 60, 70, 90]);
    const skin = prepareSkin(image)!;

    expect(at(skin.image, 8, 8)).toEqual([50, 60, 70, 255]);
    expect(at(skin.image, 9, 9)).toEqual([0, 0, 0, 255]);
    expect(at(image, 8, 8)).toEqual([50, 60, 70, 90]);
  });

  it("reads the scale of high resolution skins and rejects odd shapes", () => {
    expect(prepareSkin(blankSkin(8))!.scale).toBe(8);
    expect(prepareSkin(createPixelImage(32, 32))!.scale).toBe(1);
    expect(prepareSkin(createPixelImage(64, 48))).toBeNull();
  });

  it("finds see-through texels of the second layer", () => {
    const image = blankSkin();
    expect(hasTranslucentOuter(prepareSkin(image)!)).toBe(false);
    paintRect(image, 42, 10, 1, 1, [0, 0, 0, 100]);
    expect(hasTranslucentOuter(prepareSkin(image)!)).toBe(true);
  });
});

describe("cape preparation", () => {
  it.each([
    [64, 32, 1],
    [22, 17, 1],
    [46, 22, 1],
    [512, 256, 8],
  ])("fits a %ix%i cape", (width, height, scale) => {
    const cape = prepareCape(createPixelImage(width, height))!;
    expect(cape.scale).toBe(scale);
    expect(cape.image.width).toBe(64 * scale);
    expect(cape.image.height).toBe(32 * scale);
  });

  it("rejects other shapes", () => {
    expect(prepareCape(createPixelImage(64, 64))).toBeNull();
  });
});

describe("textures", () => {
  it("premultiplies alpha and counts versions", () => {
    const image = createPixelImage(1, 1);
    image.data.set([200, 100, 50, 128]);
    const texture = createTexture(image);
    expect([...texture.pixels]).toEqual([100, 50, 25, 128]);

    image.data.set([200, 100, 50, 255]);
    updateTexture(texture, image);
    expect([...texture.pixels]).toEqual([200, 100, 50, 255]);
    expect(texture.version).toBe(1);
  });
});
