import type { PixelImage } from "../skinTexture";
import type { TexelHit } from "./picking";
import {
  LIMBS,
  faceRects,
  limbBox,
  outerBox,
  type FaceRect,
  type LimbName,
  type SkinModel,
} from "./rig";
import { clonePixels, type PreparedSkin } from "./texture";

export type Rgb = [number, number, number];

export type PaintMode = "brush" | "eraser" | "fill";

export interface PaintSurface {
  image: PixelImage;
  model: SkinModel;
  scale: number;
}

const OPPOSITE_LIMB: Record<LimbName, LimbName> = {
  head: "head",
  body: "body",
  rightArm: "leftArm",
  leftArm: "rightArm",
  rightLeg: "leftLeg",
  leftLeg: "rightLeg",
};

const OPPOSITE_FACE = [1, 0, 2, 3, 4, 5];

const FILL_TOLERANCE = 24;
const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const HISTORY_BYTES = 48 * 1024 * 1024;
const HISTORY_STEPS = 80;

export function faceTexels(
  { model, scale }: PaintSurface,
  limb: LimbName,
  face: number,
  outer: boolean,
): FaceRect {
  const shape = outer ? outerBox(limb, model) : limbBox(limb, model);
  const rect = faceRects(shape)[face];

  return {
    x: rect.x * scale,
    y: rect.y * scale,
    width: rect.width * scale,
    height: rect.height * scale,
  };
}

export function mirrorTexel(surface: PaintSurface, hit: TexelHit): TexelHit {
  const from = faceTexels(surface, hit.limb, hit.face, hit.outer);
  const limb = OPPOSITE_LIMB[hit.limb];
  const face = OPPOSITE_FACE[hit.face];
  const to = faceTexels(surface, limb, face, hit.outer);

  return {
    limb,
    face,
    outer: hit.outer,
    x: to.x + (from.width - 1 - (hit.x - from.x)),
    y: to.y + (hit.y - from.y),
  };
}

function writeTexel(
  image: PixelImage,
  x: number,
  y: number,
  color: Rgb | null,
): boolean {
  const at = (y * image.width + x) * 4;
  const { data } = image;
  if (!color) {
    if (data[at + 3] === 0) return false;
    data.fill(0, at, at + 4);
    return true;
  }
  if (
    data[at] === color[0] &&
    data[at + 1] === color[1] &&
    data[at + 2] === color[2] &&
    data[at + 3] === 255
  ) {
    return false;
  }
  data[at] = color[0];
  data[at + 1] = color[1];
  data[at + 2] = color[2];
  data[at + 3] = 255;

  return true;
}

export function dab(
  surface: PaintSurface,
  hit: TexelHit,
  color: Rgb | null,
  size: number,
): boolean {
  if (!color && !hit.outer) return false;

  const rect = faceTexels(surface, hit.limb, hit.face, hit.outer);
  const before = Math.floor((size - 1) / 2);
  let changed = false;
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const x = hit.x - before + column;
      const y = hit.y - before + row;
      if (
        x < rect.x ||
        y < rect.y ||
        x >= rect.x + rect.width ||
        y >= rect.y + rect.height
      ) {
        continue;
      }
      changed = writeTexel(surface.image, x, y, color) || changed;
    }
  }

  return changed;
}

export function flood(
  surface: PaintSurface,
  hit: TexelHit,
  color: Rgb,
): boolean {
  const { image } = surface;
  const rect = faceTexels(surface, hit.limb, hit.face, hit.outer);
  const wanted = colorAt(image, hit.x, hit.y);
  const isAlike = (x: number, y: number) => {
    const found = colorAt(image, x, y);
    if (!found || !wanted) return found === wanted;

    return found.every(
      (part, channel) => Math.abs(part - wanted[channel]) <= FILL_TOLERANCE,
    );
  };

  const queue: [number, number][] = [[hit.x, hit.y]];
  const reached = new Set([hit.y * image.width + hit.x]);
  for (let index = 0; index < queue.length; index += 1) {
    const [fromX, fromY] = queue[index];
    for (const [dx, dy] of NEIGHBOURS) {
      const x = fromX + dx;
      const y = fromY + dy;
      const key = y * image.width + x;
      if (
        x < rect.x ||
        y < rect.y ||
        x >= rect.x + rect.width ||
        y >= rect.y + rect.height ||
        reached.has(key) ||
        !isAlike(x, y)
      ) {
        continue;
      }
      reached.add(key);
      queue.push([x, y]);
    }
  }

  let changed = false;
  for (const [x, y] of queue) {
    changed = writeTexel(image, x, y, color) || changed;
  }

  return changed;
}

export function colorAt(image: PixelImage, x: number, y: number): Rgb | null {
  const at = (y * image.width + x) * 4;

  return image.data[at + 3] === 0
    ? null
    : [image.data[at], image.data[at + 1], image.data[at + 2]];
}

export function rgbToHex([red, green, blue]: Rgb): string {
  return `#${[red, green, blue]
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")}`;
}

export function hexToRgb(hex: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = Number.parseInt(match[1], 16);

  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function mainColors(surface: PaintSurface, limit: number): string[] {
  const { image } = surface;
  const counts = new Map<number, number>();
  for (const limb of LIMBS) {
    for (const outer of [false, true]) {
      for (let face = 0; face < 6; face += 1) {
        const rect = faceTexels(surface, limb, face, outer);
        for (let y = rect.y; y < rect.y + rect.height; y += 1) {
          for (let x = rect.x; x < rect.x + rect.width; x += 1) {
            const color = colorAt(image, x, y);
            if (!color) continue;
            const key = (color[0] << 16) | (color[1] << 8) | color[2];
            counts.set(key, (counts.get(key) ?? 0) + 1);
          }
        }
      }
    }
  }

  const picked: Rgb[] = [];
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  for (const distance of [40, 0]) {
    for (const [key] of ranked) {
      if (picked.length === limit) break;
      const color: Rgb = [(key >> 16) & 255, (key >> 8) & 255, key & 255];
      const close = picked.some(
        (other) =>
          Math.abs(other[0] - color[0]) +
            Math.abs(other[1] - color[1]) +
            Math.abs(other[2] - color[2]) <=
          distance,
      );
      if (!close) picked.push(color);
    }
  }

  return picked.map(rgbToHex);
}

export class PaintHistory {
  private readonly past: Uint8ClampedArray[] = [];
  private future: Uint8ClampedArray[] = [];
  private saved: Uint8ClampedArray;
  readonly surface: PaintSurface;

  constructor({ image, scale }: PreparedSkin, model: SkinModel) {
    this.surface = { image: clonePixels(image), model, scale };
    this.saved = new Uint8ClampedArray(image.data);
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get changed(): boolean {
    const { data } = this.surface.image;

    return this.saved.some((value, index) => value !== data[index]);
  }

  checkpoint(): void {
    const { data } = this.surface.image;
    this.past.push(new Uint8ClampedArray(data));
    this.future = [];
    const limit = Math.max(
      5,
      Math.min(HISTORY_STEPS, Math.floor(HISTORY_BYTES / data.length)),
    );
    if (this.past.length > limit) this.past.shift();
  }

  dropCheckpoint(): void {
    this.past.pop();
  }

  undo(): boolean {
    return this.travel(this.past, this.future);
  }

  redo(): boolean {
    return this.travel(this.future, this.past);
  }

  markSaved(): void {
    this.saved = new Uint8ClampedArray(this.surface.image.data);
  }

  private travel(from: Uint8ClampedArray[], to: Uint8ClampedArray[]): boolean {
    const next = from.pop();
    if (!next) return false;
    const { data } = this.surface.image;
    to.push(new Uint8ClampedArray(data));
    data.set(next);

    return true;
  }
}
