import { describe, expect, it } from "vitest";
import {
  BOX_FACES,
  LIMBS,
  WING_BOXES,
  facePoint,
  faceRects,
  limbBox,
  outerBox,
  type SkinModel,
} from "./rig";
import { cross, dot, type Vec3 } from "./math";

const MODELS: SkinModel[] = ["classic", "slim"];
const [LEFT, RIGHT, TOP, BOTTOM, FRONT, BACK] = [0, 1, 2, 3, 4, 5];

function texelOwners(model: SkinModel): Map<string, string> {
  const owners = new Map<string, string>();
  for (const limb of LIMBS) {
    for (const [layer, shape] of [
      ["inner", limbBox(limb, model)],
      ["outer", outerBox(limb, model)],
    ] as const) {
      faceRects(shape).forEach((rect, face) => {
        for (let y = rect.y; y < rect.y + rect.height; y += 1) {
          for (let x = rect.x; x < rect.x + rect.width; x += 1) {
            const key = `${x}:${y}`;
            const owner = `${limb} ${layer} ${face}`;
            expect(owners.get(key), `${key} is shared with ${owner}`).toBe(
              undefined,
            );
            owners.set(key, owner);
          }
        }
      });
    }
  }

  return owners;
}

describe("skin layout", () => {
  it.each(MODELS)("gives every face of a %s skin its own texels", (model) => {
    const owners = texelOwners(model);
    const arms = model === "slim" ? 2 * 2 * (12 * 2 + 4 * 2) : 0;

    expect(owners.size).toBe(2 * 1632 - arms);
    for (const key of owners.keys()) {
      const [x, y] = key.split(":").map(Number);
      expect(x).toBeLessThan(64);
      expect(y).toBeLessThan(64);
    }
  });

  it("matches the known Minecraft rectangles", () => {
    const head = faceRects(limbBox("head", "classic"));
    expect(head[FRONT]).toEqual({ x: 8, y: 8, width: 8, height: 8 });
    expect(head[BACK]).toEqual({ x: 24, y: 8, width: 8, height: 8 });
    expect(head[RIGHT]).toEqual({ x: 0, y: 8, width: 8, height: 8 });
    expect(head[LEFT]).toEqual({ x: 16, y: 8, width: 8, height: 8 });
    expect(head[TOP]).toEqual({ x: 8, y: 0, width: 8, height: 8 });
    expect(head[BOTTOM]).toEqual({ x: 16, y: 0, width: 8, height: 8 });

    const slimArm = faceRects(limbBox("rightArm", "slim"));
    expect(slimArm[FRONT]).toEqual({ x: 44, y: 20, width: 3, height: 12 });
    expect(slimArm[BACK]).toEqual({ x: 51, y: 20, width: 3, height: 12 });

    const jacket = faceRects(outerBox("body", "classic"));
    expect(jacket[FRONT]).toEqual({ x: 20, y: 36, width: 8, height: 12 });
  });

  it("puts the first texel of a face where the game draws it", () => {
    const head = limbBox("head", "classic");
    const corner = (face: number) => facePoint(head, BOX_FACES[face], 0, 0);

    expect(corner(FRONT)).toEqual([-4, 8, 4]);
    expect(corner(BACK)).toEqual([4, 8, -4]);
    expect(corner(RIGHT)).toEqual([-4, 8, -4]);
    expect(corner(LEFT)).toEqual([4, 8, 4]);
    expect(corner(TOP)).toEqual([-4, 8, -4]);
    expect(corner(BOTTOM)).toEqual([-4, 0, -4]);
  });

  it("keeps arms attached to the shoulder for both models", () => {
    for (const model of MODELS) {
      const right = limbBox("rightArm", model);
      const left = limbBox("leftArm", model);
      expect(right.center[0] + right.size[0] / 2).toBe(1);
      expect(left.center[0] - left.size[0] / 2).toBe(-1);
    }
  });

  it("grows the outer layer around the same centre", () => {
    for (const limb of LIMBS) {
      const inner = limbBox(limb, "classic");
      const outer = outerBox(limb, "classic");
      const grown = limb === "head" ? 1 : 0.5;
      expect(outer.center).toEqual(inner.center);
      expect(outer.size).toEqual(inner.size.map((side) => side + grown));
      expect(outer.texels).toEqual(inner.texels);
    }
  });

  it("knows which faces are mirrored in the texture", () => {
    for (const face of BOX_FACES) {
      const up = face.down.map((value) => -value) as Vec3;
      const handedness = dot(cross(face.right, up), face.normal);
      expect(handedness).toBe(face.mirrored ? -1 : 1);
    }
  });

  it("mirrors the right wing of the elytra", () => {
    const [left, right] = WING_BOXES;
    expect(right.center[0]).toBe(-left.center[0]);
    expect(right.mirror).toBe(true);
    expect(right.uv).toEqual(left.uv);
  });
});
