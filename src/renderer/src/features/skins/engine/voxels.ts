import type { PixelImage } from "../skinTexture";
import { eachRectangle, eachRun } from "./cells";
import { MeshBuilder, type Mesh } from "./mesh";
import { clamp, dot, type Vec3 } from "./math";
import {
  BOX_FACES,
  LIMBS,
  OUTER_UV,
  axisOf,
  faceRects,
  limbBox,
  type BoxFace,
  type BoxShape,
  type LimbName,
  type SkinModel,
} from "./rig";
import { OPAQUE_ALPHA } from "./texture";

const EMPTY = 0;
const TRANSLUCENT = 1;
const OPAQUE = 2;

const HEAD_THICKNESS = 0.55;
const LIMB_THICKNESS = 0.35;

export function layerThickness(limb: LimbName): number {
  return limb === "head" ? HEAD_THICKNESS : LIMB_THICKNESS;
}

interface FaceGrid {
  face: BoxFace;
  columns: number;
  rows: number;
  texelX: number;
  texelY: number;
  cells: Uint8Array;
}

type Side = "left" | "right" | "top" | "bottom";

const SIDES: Side[] = ["left", "right", "top", "bottom"];

const negate = (v: Vec3): Vec3 => [-v[0], -v[1], -v[2]];

function sideDirection(face: BoxFace, side: Side): Vec3 {
  switch (side) {
    case "left":
      return negate(face.right);
    case "right":
      return face.right;
    case "top":
      return negate(face.down);
    default:
      return face.down;
  }
}

function readGrids(
  image: PixelImage,
  shape: BoxShape,
  scale: number,
): FaceGrid[] {
  const rects = faceRects(shape);

  return BOX_FACES.map((face, index) => {
    const rect = rects[index];
    const columns = rect.width * scale;
    const rows = rect.height * scale;
    const texelX = rect.x * scale;
    const texelY = rect.y * scale;
    const cells = new Uint8Array(columns * rows);

    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const alpha =
          image.data[((texelY + row) * image.width + texelX + column) * 4 + 3];
        cells[row * columns + column] =
          alpha === 0 ? EMPTY : alpha < OPAQUE_ALPHA ? TRANSLUCENT : OPAQUE;
      }
    }

    return { face, columns, rows, texelX, texelY, cells };
  });
}

function neighbourAcross(
  grids: FaceGrid[],
  grid: FaceGrid,
  side: Side,
  along: number,
): number {
  const direction = sideDirection(grid.face, side);
  const other = grids.find(
    (candidate) => dot(candidate.face.normal, direction) === 1,
  );
  if (!other) return EMPTY;

  const horizontal = side === "top" || side === "bottom";
  const axis = horizontal ? grid.face.right : grid.face.down;
  const count = horizontal ? grid.columns : grid.rows;
  const position = ((along + 0.5) / count) * 2 - 1;
  const point: Vec3 = [0, 1, 2].map(
    (index) =>
      grid.face.normal[index] + direction[index] + axis[index] * position,
  ) as Vec3;

  const column = clamp(
    Math.floor(((dot(point, other.face.right) + 1) / 2) * other.columns),
    0,
    other.columns - 1,
  );
  const row = clamp(
    Math.floor(((dot(point, other.face.down) + 1) / 2) * other.rows),
    0,
    other.rows - 1,
  );

  return other.cells[row * other.columns + column];
}

type EdgeCells = Record<Side, Uint8Array>;

function readEdges(grids: FaceGrid[], grid: FaceGrid): EdgeCells {
  const read = (side: Side, count: number) =>
    Uint8Array.from({ length: count }, (_, along) =>
      neighbourAcross(grids, grid, side, along),
    );

  return {
    left: read("left", grid.rows),
    right: read("right", grid.rows),
    top: read("top", grid.columns),
    bottom: read("bottom", grid.columns),
  };
}

class FaceWriter {
  private readonly half: Vec3;
  private readonly outerHalf: Vec3;
  private readonly normalAxis: number;

  constructor(
    private readonly builder: MeshBuilder,
    private readonly shape: BoxShape,
    private readonly grid: FaceGrid,
    private readonly thickness: number,
  ) {
    this.half = shape.size.map((side) => side / 2) as Vec3;
    this.outerHalf = this.half.map((side) => side + thickness) as Vec3;
    this.normalAxis = axisOf(grid.face.normal);
  }

  private point(across: number, downward: number, raised: boolean): Vec3 {
    const { face } = this.grid;
    const point: Vec3 = [...this.shape.center];
    const level = (raised ? this.outerHalf : this.half)[this.normalAxis];

    for (let axis = 0; axis < 3; axis += 1) {
      point[axis] +=
        face.normal[axis] * level +
        this.outerHalf[axis] *
          (face.right[axis] * (across * 2 - 1) +
            face.down[axis] * (downward * 2 - 1));
    }

    return point;
  }

  private inset(axisDirection: Vec3): number {
    return this.thickness / (this.outerHalf[axisOf(axisDirection)] * 2);
  }

  top(column: number, row: number, width: number, height: number): void {
    const { grid } = this;
    const a0 = column / grid.columns;
    const a1 = (column + width) / grid.columns;
    const d0 = row / grid.rows;
    const d1 = (row + height) / grid.rows;
    const bounds = {
      x0: grid.texelX + column,
      y0: grid.texelY + row,
      x1: grid.texelX + column + width,
      y1: grid.texelY + row + height,
    };

    this.builder.quad({
      bone: this.shape.bone,
      corners: [
        this.point(a0, d0, true),
        this.point(a1, d0, true),
        this.point(a1, d1, true),
        this.point(a0, d1, true),
      ],
      normal: grid.face.normal,
      uv: [bounds.x0, bounds.y0, bounds.x1, bounds.y1],
      bounds,
      flip: grid.face.mirrored,
    });
  }

  wall(
    side: Side,
    line: number,
    from: number,
    to: number,
    trimStart: boolean,
    trimEnd: boolean,
  ): void {
    const { grid } = this;
    const { face } = grid;
    const vertical = side === "left" || side === "right";
    const lineCount = vertical ? grid.columns : grid.rows;
    const alongCount = vertical ? grid.rows : grid.columns;
    const inset = this.inset(vertical ? face.down : face.right);
    const start = trimStart ? inset : from / alongCount;
    const end = trimEnd ? 1 - inset : to / alongCount;
    const at = line / lineCount;
    const texel = side === "left" || side === "top" ? line : line - 1;
    const bounds = vertical
      ? {
          x0: grid.texelX + texel,
          y0: grid.texelY + from,
          x1: grid.texelX + texel + 1,
          y1: grid.texelY + to,
        }
      : {
          x0: grid.texelX + from,
          y0: grid.texelY + texel,
          x1: grid.texelX + to,
          y1: grid.texelY + texel + 1,
        };
    const place = (along: number, raised: boolean) =>
      vertical ? this.point(at, along, raised) : this.point(along, at, raised);
    const middleX = (bounds.x0 + bounds.x1) / 2;
    const middleY = (bounds.y0 + bounds.y1) / 2;

    const raisedFirst = side === "right" || side === "bottom";
    const corners: [Vec3, Vec3, Vec3, Vec3] = vertical
      ? [
          place(start, raisedFirst),
          place(start, !raisedFirst),
          place(end, !raisedFirst),
          place(end, raisedFirst),
        ]
      : [
          place(start, raisedFirst),
          place(end, raisedFirst),
          place(end, !raisedFirst),
          place(start, !raisedFirst),
        ];

    this.builder.quad({
      bone: this.shape.bone,
      corners,
      normal: sideDirection(face, side),
      uv: vertical
        ? [middleX, bounds.y0, middleX, bounds.y1]
        : [bounds.x0, middleY, bounds.x1, middleY],
      bounds,
      flip: face.mirrored,
    });
  }

  underside(side: Side, from: number, to: number): void {
    const { grid } = this;
    const { face } = grid;
    const vertical = side === "left" || side === "right";
    const alongCount = vertical ? grid.rows : grid.columns;
    const lineCount = vertical ? grid.columns : grid.rows;
    const inset = this.inset(vertical ? face.right : face.down);
    const near = side === "left" || side === "top";
    const inner = near ? inset : 1 - inset;
    const outer = near ? 0 : 1;
    const low = Math.min(inner, outer);
    const high = Math.max(inner, outer);
    const texel = near ? 0 : lineCount - 1;
    const start = from / alongCount;
    const end = to / alongCount;

    const [a0, a1, d0, d1] = vertical
      ? [low, high, start, end]
      : [start, end, low, high];
    const bounds = vertical
      ? {
          x0: grid.texelX + texel,
          y0: grid.texelY + from,
          x1: grid.texelX + texel + 1,
          y1: grid.texelY + to,
        }
      : {
          x0: grid.texelX + from,
          y0: grid.texelY + texel,
          x1: grid.texelX + to,
          y1: grid.texelY + texel + 1,
        };

    this.builder.quad({
      bone: this.shape.bone,
      corners: [
        this.point(a1, d0, false),
        this.point(a0, d0, false),
        this.point(a0, d1, false),
        this.point(a1, d1, false),
      ],
      normal: negate(face.normal),
      uv: [bounds.x1, bounds.y0, bounds.x0, bounds.y1],
      bounds,
      flip: face.mirrored,
    });
  }
}

function writeTops(grid: FaceGrid, kind: number, writer: FaceWriter): void {
  const { columns, rows, cells } = grid;
  eachRectangle(
    columns,
    rows,
    (column, row) => cells[row * columns + column] === kind,
    (column, row, width, height) => writer.top(column, row, width, height),
  );
}

function writeWalls(
  grid: FaceGrid,
  edges: EdgeCells,
  kind: number,
  writer: FaceWriter,
): void {
  const { columns, rows, cells, face } = grid;

  for (const side of SIDES) {
    const vertical = side === "left" || side === "right";
    const lines = vertical ? columns : rows;
    const count = vertical ? rows : columns;
    const step = side === "left" || side === "top" ? -1 : 1;
    const startSide: Side = vertical ? "top" : "left";
    const endSide: Side = vertical ? "bottom" : "right";
    const cellAt = (line: number, along: number) =>
      vertical ? cells[along * columns + line] : cells[line * columns + along];
    const ownsCorner = (edge: Side) =>
      axisOf(face.normal) > axisOf(sideDirection(face, edge));

    for (let line = 0; line < lines; line += 1) {
      const next = line + step;
      const onEdge = next < 0 || next >= lines;
      const beyond = (along: number) =>
        onEdge ? edges[side][along] : cellAt(next, along);
      const boundary = step > 0 ? line + 1 : line;

      eachRun(
        count,
        (along) => cellAt(line, along) === kind && beyond(along) < kind,
        (from, to) => {
          writer.wall(
            side,
            boundary,
            from,
            to,
            from === 0 &&
              !ownsCorner(startSide) &&
              edges[startSide][line] > EMPTY,
            to === count &&
              !ownsCorner(endSide) &&
              edges[endSide][line] > EMPTY,
          );
          if (onEdge) writer.underside(side, from, to);
        },
      );
    }
  }
}

export interface VoxelLayer {
  opaque: Mesh | null;
  translucent: Mesh | null;
}

export function buildVoxelLayer(
  image: PixelImage,
  model: SkinModel,
  scale: number,
  limbs: readonly LimbName[] = LIMBS,
): VoxelLayer {
  const opaque = new MeshBuilder();
  const translucent = new MeshBuilder();

  for (const limb of limbs) {
    const shape: BoxShape = { ...limbBox(limb, model), uv: OUTER_UV[limb] };
    const grids = readGrids(image, shape, scale);
    const thickness = layerThickness(limb);

    for (const [kind, builder] of [
      [OPAQUE, opaque],
      [TRANSLUCENT, translucent],
    ] as const) {
      builder.beginPart(shape.bone, shape.center);
      for (const grid of grids) {
        const writer = new FaceWriter(builder, shape, grid, thickness);
        writeTops(grid, kind, writer);
        writeWalls(grid, readEdges(grids, grid), kind, writer);
      }
    }
  }

  return { opaque: opaque.build(), translucent: translucent.build() };
}
