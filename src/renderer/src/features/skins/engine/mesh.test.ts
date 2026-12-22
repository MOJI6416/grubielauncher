import { describe, expect, it } from "vitest";
import {
  VERTEX_STRIDE,
  buildBoxes,
  buildFlatOuterLayer,
  buildInnerLayer,
  type Mesh,
} from "./mesh";
import { cross, dot, normalize, subtract, type Vec3 } from "./math";
import { WING_BOXES } from "./rig";
import { paintRect, blankSkin } from "./testSkin";
import { buildVoxelLayer } from "./voxels";

interface Vertex {
  position: Vec3;
  uv: [number, number];
  bounds: [number, number, number, number];
  normal: Vec3;
  bone: number;
}

function readVertex(mesh: Mesh, index: number): Vertex {
  const view = new DataView(
    mesh.vertices.buffer,
    mesh.vertices.byteOffset + index * VERTEX_STRIDE,
    VERTEX_STRIDE,
  );
  const float = (at: number) => view.getFloat32(at, true);
  const short = (at: number) => view.getUint16(at, true);

  return {
    position: [float(0), float(4), float(8)],
    uv: [float(12), float(16)],
    bounds: [short(20), short(22), short(24), short(26)],
    normal: [
      view.getInt8(28) / 127,
      view.getInt8(29) / 127,
      view.getInt8(30) / 127,
    ],
    bone: view.getUint8(31),
  };
}

function triangles(mesh: Mesh): Vertex[][] {
  const found: Vertex[][] = [];
  for (let at = 0; at < mesh.indices.length; at += 3) {
    found.push(
      [0, 1, 2].map((step) => readVertex(mesh, mesh.indices[at + step])),
    );
  }

  return found;
}

function expectOutwardWinding(mesh: Mesh): void {
  for (const [a, b, c] of triangles(mesh)) {
    const facing = normalize(
      cross(subtract(b.position, a.position), subtract(c.position, a.position)),
    );
    expect(dot(facing, a.normal)).toBeCloseTo(1, 4);
  }
}

function quads(mesh: Mesh | null): number {
  return mesh ? mesh.indices.length / 6 : 0;
}

const RED: [number, number, number, number] = [255, 0, 0, 255];
const GLASS: [number, number, number, number] = [0, 0, 255, 120];

describe("skin meshes", () => {
  it("winds every triangle towards its normal", () => {
    for (const model of ["classic", "slim"] as const) {
      expectOutwardWinding(buildInnerLayer(model, 1)!);
      expectOutwardWinding(buildFlatOuterLayer(model, 2)!);
    }
    expectOutwardWinding(buildBoxes(WING_BOXES, { scale: 1, sides: "both" })!);
  });

  it("draws six faces per limb and both sides of the flat layer", () => {
    expect(quads(buildInnerLayer("classic", 1))).toBe(36);
    expect(quads(buildFlatOuterLayer("classic", 1))).toBe(72);
    expect(buildInnerLayer("classic", 1)!.parts).toHaveLength(6);
  });

  it("scales texel coordinates for high resolution skins", () => {
    const [first] = triangles(buildInnerLayer("classic", 4)!);
    expect(first[0].bounds).toEqual([64, 32, 96, 64]);
  });
});

describe("volumetric layer", () => {
  it("is empty for a skin without a second layer", () => {
    const layer = buildVoxelLayer(blankSkin(), "classic", 1);
    expect(layer.opaque).toBeNull();
    expect(layer.translucent).toBeNull();
  });

  it("raises a lone texel with four walls and a top", () => {
    const image = blankSkin();
    paintRect(image, 43, 11, 1, 1, RED);
    const { opaque } = buildVoxelLayer(image, "classic", 1);

    expect(quads(opaque)).toBe(5);
    expectOutwardWinding(opaque!);
    for (const triangle of triangles(opaque!)) {
      for (const vertex of triangle) {
        expect(vertex.bounds).toEqual([43, 11, 44, 12]);
        expect(vertex.position[2]).toBeGreaterThanOrEqual(4);
        expect(vertex.position[2]).toBeLessThanOrEqual(4.6);
      }
    }
  });

  it("joins neighbouring texels into one top and no inner walls", () => {
    const image = blankSkin();
    paintRect(image, 42, 10, 3, 2, RED);
    const { opaque } = buildVoxelLayer(image, "classic", 1);

    expect(quads(opaque)).toBe(5);
  });

  it("closes the underside of texels hanging over an edge", () => {
    const image = blankSkin();
    paintRect(image, 40, 12, 1, 1, RED);
    const { opaque } = buildVoxelLayer(image, "classic", 1);

    expect(quads(opaque)).toBe(6);
    expectOutwardWinding(opaque!);
    const undersides = triangles(opaque!).filter(
      ([vertex]) => vertex.normal[2] < -0.9,
    );
    expect(undersides).toHaveLength(2);
  });

  it("drops the walls between two faces that meet on an edge", () => {
    const image = blankSkin();
    paintRect(image, 40, 12, 1, 1, RED);
    paintRect(image, 39, 12, 1, 1, RED);
    const { opaque } = buildVoxelLayer(image, "classic", 1);

    expect(quads(opaque)).toBe(8);
    expectOutwardWinding(opaque!);
  });

  it("wraps a full hat without holes or walls", () => {
    const image = blankSkin();
    paintRect(image, 40, 0, 16, 8, RED);
    paintRect(image, 32, 8, 32, 8, RED);
    const { opaque } = buildVoxelLayer(image, "classic", 1);

    expect(quads(opaque)).toBe(6);
  });

  it("keeps see-through texels apart from solid ones", () => {
    const image = blankSkin();
    paintRect(image, 42, 10, 1, 1, RED);
    paintRect(image, 43, 10, 1, 1, GLASS);
    const layer = buildVoxelLayer(image, "classic", 1);

    expect(quads(layer.opaque)).toBe(5);
    expect(quads(layer.translucent)).toBe(4);
  });

  it("does not multiply geometry for high resolution skins", () => {
    const image = blankSkin(8);
    paintRect(image, 40 * 8, 8 * 8, 64, 64, RED);
    const { opaque } = buildVoxelLayer(image, "slim", 8);

    expect(quads(opaque)).toBe(9);
  });
});
