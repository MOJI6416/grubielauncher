import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  (globalThis as { window?: unknown }).window = { api: { other: {} } };
});

import { createPixelImage } from "../skinTexture";
import { assetRequest, firstFrame, pickAssetFiles } from "./gameAssets";
import { ARMOR_PIECES, armorBoxes, buildSprite, handTransform } from "./gear";
import { transformPoint } from "./math";
import { VERTEX_STRIDE } from "./mesh";
import { faceRects } from "./rig";
import { SCENES, SCENE_LAYOUTS, overlayTinted } from "./scenes";
import { paintRect } from "./testSkin";

describe("game textures", () => {
  it("asks only for names the main process accepts", () => {
    const names = assetRequest();
    expect(names.length).toBeLessThanOrEqual(400);
    for (const name of names) {
      expect(name).toMatch(/^assets\/minecraft\/textures\/[a-z0-9_/]+\.png$/);
    }
  });

  it("prefers the newest name of a texture", () => {
    const path = (name: string) => `assets/minecraft/textures/${name}.png`;
    const files = pickAssetFiles({
      [path("items/diamond_sword")]: "old",
      [path("item/diamond_sword")]: "new",
      [path("models/armor/iron_layer_1")]: "iron",
    });
    expect(files.get("item.diamond_sword")).toBe("new");
    expect(files.get("armor.iron.outer")).toBe("iron");
    expect(files.has("armor.netherite.outer")).toBe(false);
  });

  it("takes the first frame of an animated block but not of the glint", () => {
    const strip = createPixelImage(16, 64);
    expect(firstFrame(strip, "block.magma").height).toBe(16);
    expect(firstFrame(strip, "glint.item").height).toBe(64);
  });
});

describe("items in hands", () => {
  it("holds the handle of a sword in the fist", () => {
    for (const hand of ["right", "left"] as const) {
      const matrix = handTransform("diamond_sword", hand);
      const [x, y, z] = transformPoint(matrix, 0, [2.5, 2.5, 8]);
      expect(Math.abs(x)).toBeLessThan(3);
      expect(y).toBeLessThan(-7);
      expect(y).toBeGreaterThan(-13);
      expect(Math.abs(z)).toBeLessThan(5);

      const tip = transformPoint(matrix, 0, [15, 15, 8]);
      expect(tip[2]).toBeGreaterThan(z + 8);
    }
  });

  it("extrudes a sprite with closed sides", () => {
    const image = createPixelImage(16, 16);
    paintRect(image, 4, 4, 2, 3, [9, 9, 9, 255]);
    const mesh = buildSprite(image, "right", handTransform("bow", "right"))!;
    const perRow = 3 * 2;
    const perColumn = 2 * 2;
    expect(mesh.indices.length / 6).toBeLessThanOrEqual(2 + perRow + perColumn);
    expect(mesh.indices.length / 6).toBe(6);
    expect(mesh.vertices.length % VERTEX_STRIDE).toBe(0);
  });
});

describe("armor", () => {
  it("reuses the right side of the texture for the left limbs", () => {
    const boots = armorBoxes("boots");
    expect(boots.map((box) => box.mirror)).toEqual([false, true]);
    expect(boots[0].uv).toEqual(boots[1].uv);
  });

  it("stays inside a 64x32 sheet", () => {
    for (const piece of ARMOR_PIECES) {
      for (const box of armorBoxes(piece)) {
        for (const rect of faceRects(box)) {
          expect(rect.x + rect.width).toBeLessThanOrEqual(64);
          expect(rect.y + rect.height).toBeLessThanOrEqual(32);
        }
      }
    }
  });
});

describe("scenes", () => {
  it("leaves room for the player and never doubles a block", () => {
    for (const scene of SCENES) {
      const { blocks, plants } = SCENE_LAYOUTS[scene];
      const spots = blocks.map(({ at }) => at.join());
      expect(new Set(spots).size, scene).toBe(spots.length);
      for (const { at } of [...blocks, ...plants]) {
        const underFeet = at[0] === 0 && at[2] === 0 && at[1] >= 0 && at[1] < 3;
        expect(underFeet, `${scene} ${at.join()}`).toBe(false);
      }
      for (const { at } of plants) {
        const ground = [at[0], at[1] - 1, at[2]].join();
        expect(spots, `${scene} ${at.join()}`).toContain(ground);
        expect(spots, `${scene} ${at.join()}`).not.toContain(at.join());
      }
    }
  });

  it("tints the grass edge over the dirt", () => {
    const side = createPixelImage(1, 1);
    side.data.set([100, 80, 60, 255]);
    const overlay = createPixelImage(1, 1);
    overlay.data.set([200, 200, 200, 255]);
    const [red, green, blue] = overlayTinted(
      side,
      overlay,
      [145, 189, 89, 255],
    ).data;
    expect(green).toBeGreaterThan(red);
    expect(green).toBeGreaterThan(blue);
  });
});
