import { normalize, transformPoint, type Mat4, type Vec3 } from "./math";
import {
  BONE,
  BONE_REST,
  BOX_FACES,
  LIMBS,
  faceRects,
  facePoint,
  limbBox,
  outerBox,
  type BoneName,
  type BoxShape,
  type LimbName,
  type SkinModel,
} from "./rig";

export const VERTEX_STRIDE = 36;

export type Rgba = [number, number, number, number];

const WHITE: Rgba = [255, 255, 255, 255];

export interface MeshPart {
  start: number;
  count: number;
  bone: number;
  center: Vec3;
}

export interface Mesh {
  vertices: Uint8Array;
  indices: Uint32Array;
  parts: MeshPart[];
}

export interface TexelRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Quad {
  bone: BoneName;
  corners: [Vec3, Vec3, Vec3, Vec3];
  normal: Vec3;
  uv: [number, number, number, number];
  bounds: TexelRect;
  color?: Rgba;
  flip?: boolean;
}

export class MeshBuilder {
  private buffer = new ArrayBuffer(VERTEX_STRIDE * 256);
  private view = new DataView(this.buffer);
  private vertexCount = 0;
  private indices: number[] = [];
  private parts: MeshPart[] = [];
  transform: Mat4 | null = null;

  get quadCount(): number {
    return this.vertexCount / 4;
  }

  beginPart(bone: BoneName, center: Vec3): void {
    this.parts.push({
      start: this.indices.length,
      count: 0,
      bone: BONE[bone],
      center,
    });
  }

  quad({ bone, corners, normal, uv, bounds, color = WHITE, flip }: Quad): void {
    if (this.parts.length === 0) this.beginPart(bone, BONE_REST[bone].pivot);

    const first = this.vertexCount;
    const [u0, v0, u1, v1] = uv;
    const texels = [u0, v0, u1, v0, u1, v1, u0, v1];

    const { transform } = this;
    const facing = transform
      ? normalize(turnDirection(transform, normal))
      : normal;

    for (let corner = 0; corner < 4; corner += 1) {
      this.vertex(
        transform
          ? transformPoint(transform, 0, corners[corner])
          : corners[corner],
        texels[corner * 2],
        texels[corner * 2 + 1],
        bounds,
        facing,
        BONE[bone],
        color,
      );
    }

    if (flip) {
      this.indices.push(
        first,
        first + 1,
        first + 2,
        first,
        first + 2,
        first + 3,
      );
    } else {
      this.indices.push(
        first,
        first + 2,
        first + 1,
        first,
        first + 3,
        first + 2,
      );
    }
    this.parts[this.parts.length - 1].count += 6;
  }

  private vertex(
    position: Vec3,
    u: number,
    v: number,
    bounds: TexelRect,
    normal: Vec3,
    bone: number,
    color: Rgba,
  ): void {
    const at = this.vertexCount * VERTEX_STRIDE;
    if (at + VERTEX_STRIDE > this.buffer.byteLength) this.grow();

    const view = this.view;
    view.setFloat32(at, position[0], true);
    view.setFloat32(at + 4, position[1], true);
    view.setFloat32(at + 8, position[2], true);
    view.setFloat32(at + 12, u, true);
    view.setFloat32(at + 16, v, true);
    view.setUint16(at + 20, bounds.x0, true);
    view.setUint16(at + 22, bounds.y0, true);
    view.setUint16(at + 24, bounds.x1, true);
    view.setUint16(at + 26, bounds.y1, true);
    view.setInt8(at + 28, Math.round(normal[0] * 127));
    view.setInt8(at + 29, Math.round(normal[1] * 127));
    view.setInt8(at + 30, Math.round(normal[2] * 127));
    view.setUint8(at + 31, bone);
    view.setUint8(at + 32, color[0]);
    view.setUint8(at + 33, color[1]);
    view.setUint8(at + 34, color[2]);
    view.setUint8(at + 35, color[3]);
    this.vertexCount += 1;
  }

  private grow(): void {
    const next = new ArrayBuffer(this.buffer.byteLength * 2);
    new Uint8Array(next).set(new Uint8Array(this.buffer));
    this.buffer = next;
    this.view = new DataView(next);
  }

  build(): Mesh | null {
    if (this.vertexCount === 0) return null;

    return {
      vertices: new Uint8Array(
        this.buffer.slice(0, this.vertexCount * VERTEX_STRIDE),
      ),
      indices: new Uint32Array(this.indices),
      parts: this.parts.filter((part) => part.count > 0),
    };
  }
}

function turnDirection(matrix: Mat4, direction: Vec3): Vec3 {
  const [x, y, z] = direction;

  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z,
    matrix[1] * x + matrix[5] * y + matrix[9] * z,
    matrix[2] * x + matrix[6] * y + matrix[10] * z,
  ];
}

export interface BoxOptions {
  scale: number;
  sides?: "outside" | "both";
  color?: Rgba;
}

function mirrorPoint(point: Vec3, shape: BoxShape): Vec3 {
  return shape.mirror
    ? [shape.center[0] * 2 - point[0], point[1], point[2]]
    : point;
}

export function addBox(
  builder: MeshBuilder,
  shape: BoxShape,
  { scale, sides = "outside", color }: BoxOptions,
): void {
  const rects = faceRects(shape);
  const passes = sides === "both" ? [true, false] : [false];

  for (const inside of passes) {
    BOX_FACES.forEach((face, index) => {
      const rect = rects[index];
      const bounds: TexelRect = {
        x0: rect.x * scale,
        y0: rect.y * scale,
        x1: (rect.x + rect.width) * scale,
        y1: (rect.y + rect.height) * scale,
      };
      const facing = inside ? -1 : 1;
      const turned = shape.mirror ? -1 : 1;

      builder.quad({
        bone: shape.bone,
        corners: [
          mirrorPoint(facePoint(shape, face, 0, 0), shape),
          mirrorPoint(facePoint(shape, face, 1, 0), shape),
          mirrorPoint(facePoint(shape, face, 1, 1), shape),
          mirrorPoint(facePoint(shape, face, 0, 1), shape),
        ],
        normal: [
          face.normal[0] * facing * turned,
          face.normal[1] * facing,
          face.normal[2] * facing,
        ],
        uv: [bounds.x0, bounds.y0, bounds.x1, bounds.y1],
        bounds,
        color,
        flip: (face.mirrored !== inside) !== Boolean(shape.mirror),
      });
    });
  }
}

export function buildInnerLayer(
  model: SkinModel,
  scale: number,
  limbs: readonly LimbName[] = LIMBS,
): Mesh | null {
  const builder = new MeshBuilder();
  for (const limb of limbs) {
    const shape = limbBox(limb, model);
    builder.beginPart(shape.bone, shape.center);
    addBox(builder, shape, { scale });
  }

  return builder.build();
}

export function buildFlatOuterLayer(
  model: SkinModel,
  scale: number,
  limbs: readonly LimbName[] = LIMBS,
): Mesh | null {
  const builder = new MeshBuilder();
  for (const limb of limbs) {
    const shape = outerBox(limb, model);
    builder.beginPart(shape.bone, shape.center);
    addBox(builder, shape, { scale, sides: "both" });
  }

  return builder.build();
}

export function buildBoxes(
  shapes: BoxShape[],
  options: BoxOptions,
): Mesh | null {
  const builder = new MeshBuilder();
  for (const shape of shapes) {
    builder.beginPart(shape.bone, shape.center);
    addBox(builder, shape, options);
  }

  return builder.build();
}
