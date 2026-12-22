import type { PointerTool } from "./controls";
import { MeshBuilder } from "./mesh";
import {
  colorAt,
  dab,
  faceTexels,
  flood,
  mirrorTexel,
  type PaintHistory,
  type PaintMode,
  type Rgb,
} from "./painting";
import { pickTexel, type TexelHit } from "./picking";
import type { DrawItem } from "./renderer";
import { BOX_FACES, facePoint, inflateBox, limbBox } from "./rig";
import { createTexture, type Texture } from "./texture";
import { createPixelImage } from "../skinTexture";
import type { SkinViewer } from "./viewer";
import { layerThickness } from "./voxels";
import type { Vec3 } from "./math";

const CURSOR_LIFT = 0.04;
const CURSOR_OPACITY = 0.75;
const STROKE_STEP_PX = 3;

export interface PaintSettings {
  mode: PaintMode | "picker";
  color: Rgb;
  size: number;
  mirrored: boolean;
  outer: boolean;
}

export interface PaintToolOptions {
  viewer: SkinViewer;
  history: PaintHistory;
  settings: PaintSettings;
  onPick: (color: Rgb) => void;
  onStroke: () => void;
}

function whiteTexture(): Texture {
  const image = createPixelImage(1, 1);
  image.data.fill(255);

  return createTexture(image);
}

export class PaintTool implements PointerTool {
  settings: PaintSettings;
  private painting = false;
  private touched = false;
  private last: { x: number; y: number } | null = null;
  private hovered: TexelHit | null = null;
  private readonly white = whiteTexture();

  constructor(private readonly options: PaintToolOptions) {
    this.settings = options.settings;
  }

  apply(settings: PaintSettings): void {
    this.settings = settings;
    this.showCursor();
  }

  redraw(): void {
    const { viewer, history } = this.options;
    const { image, scale, model } = history.surface;
    viewer.actor.setSkin({ image, scale }, model);
    this.showCursor();
  }

  leave(): void {
    this.hovered = null;
    this.showCursor();
  }

  private pick(x: number, y: number): TexelHit | null {
    const { viewer, history } = this.options;
    const { model, scale } = history.surface;

    return pickTexel(
      viewer.ray(x, y),
      viewer.actor.bones,
      [{ outer: this.settings.outer }],
      {
        model,
        scale,
        outerThickness: layerThickness,
        accepts: () => true,
      },
    );
  }

  down(event: PointerEvent): boolean {
    const hit = this.pick(event.clientX, event.clientY);
    if (!hit) return false;

    const { history, onPick } = this.options;
    const { image } = history.surface;
    if (this.settings.mode === "picker" || event.altKey) {
      const color = colorAt(image, hit.x, hit.y);
      if (color) onPick(color);
      return true;
    }

    history.checkpoint();
    this.painting = true;
    this.touched = false;
    this.last = { x: event.clientX, y: event.clientY };
    this.paint(hit);

    return true;
  }

  move(event: PointerEvent): void {
    if (!this.painting || !this.last) {
      this.hovered = this.pick(event.clientX, event.clientY);
      this.showCursor();
      return;
    }

    const { x, y } = this.last;
    const dx = event.clientX - x;
    const dy = event.clientY - y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / STROKE_STEP_PX));
    if (this.settings.mode !== "fill") {
      for (let step = 1; step <= steps; step += 1) {
        const share = step / steps;
        const hit = this.pick(x + dx * share, y + dy * share);
        if (hit) this.paint(hit);
      }
    }
    this.last = { x: event.clientX, y: event.clientY };
  }

  up(): void {
    if (!this.painting) return;
    this.painting = false;
    this.last = null;
    if (!this.touched) this.options.history.dropCheckpoint();
    this.options.onStroke();
  }

  private paint(hit: TexelHit): void {
    const { surface } = this.options.history;
    const { mode, color, size, mirrored } = this.settings;
    const spots = mirrored ? [hit, mirrorTexel(surface, hit)] : [hit];
    let changed = false;
    for (const spot of spots) {
      changed =
        (mode === "fill"
          ? flood(surface, spot, color)
          : dab(surface, spot, mode === "eraser" ? null : color, size)) ||
        changed;
    }
    this.hovered = hit;
    if (!changed) return;
    this.touched = true;
    this.redraw();
  }

  private showCursor(): void {
    const { viewer } = this.options;
    const item = this.hovered && this.cursorItem(this.hovered);
    viewer.actor.setMarks(item ? [item] : []);
    viewer.invalidate();
  }

  private cursorItem(hit: TexelHit): DrawItem | null {
    const { surface } = this.options.history;
    const { mode, mirrored, color } = this.settings;
    const size = mode === "brush" || mode === "eraser" ? this.settings.size : 1;
    const builder = new MeshBuilder();
    const spots = mirrored ? [hit, mirrorTexel(surface, hit)] : [hit];
    const [red, green, blue] =
      mode === "eraser" || mode === "picker" ? [255, 255, 255] : color;

    for (const spot of spots) {
      const rect = faceTexels(surface, spot.limb, spot.face, spot.outer);
      const before = Math.floor((size - 1) / 2);
      const left = Math.max(0, spot.x - rect.x - before);
      const top = Math.max(0, spot.y - rect.y - before);
      const right = Math.min(rect.width, spot.x - rect.x - before + size);
      const bottom = Math.min(rect.height, spot.y - rect.y - before + size);
      const thickness = spot.outer ? layerThickness(spot.limb) : 0;
      const shape = inflateBox(
        limbBox(spot.limb, surface.model),
        thickness + CURSOR_LIFT,
      );
      const face = BOX_FACES[spot.face];
      const point = (column: number, row: number): Vec3 =>
        facePoint(shape, face, column / rect.width, row / rect.height);
      builder.beginPart(shape.bone, shape.center);
      builder.quad({
        bone: shape.bone,
        corners: [
          point(left, top),
          point(right, top),
          point(right, bottom),
          point(left, bottom),
        ],
        normal: face.normal,
        uv: [0, 0, 1, 1],
        bounds: { x0: 0, y0: 0, x1: 1, y1: 1 },
        color: [red, green, blue, 255],
        flip: face.mirrored,
      });
    }
    const mesh = builder.build();

    return (
      mesh && {
        mesh,
        texture: this.white,
        blended: true,
        unlit: true,
        opacity: CURSOR_OPACITY,
        raise: 2,
      }
    );
  }
}
