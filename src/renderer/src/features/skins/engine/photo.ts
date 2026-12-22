import { clipSeconds, writeClip, type ClipName } from "./clips";
import { GifWriter, PaletteBuilder, type GifFrame } from "./gif";
import { TAU, smoothstep } from "./math";
import { blendPoses, createPose, type Pose } from "./pose";
import { sharedRenderer, wakeStage } from "./stage";
import type { SkinViewer } from "./viewer";

const TILE = 1024;

const SHORTEST_LOOP = 2.4;
const TURN_SECONDS = 3;
const FLY_SETTLED = 6;
const SEAM_SHARE = 0.2;

export function loopSeconds(clip: ClipName): number {
  const period = clipSeconds(clip);

  return period * Math.max(1, Math.ceil(SHORTEST_LOOP / period - 1e-6));
}

const seam = createPose();

export function writeLoop(
  pose: Pose,
  clip: ClipName,
  share: number,
  seconds: number,
): void {
  const period = clipSeconds(clip);
  const length = period * Math.max(1, Math.round(seconds / period));
  const at = (clip === "fly" ? FLY_SETTLED : 0) + share * length;
  writeClip(pose, clip, at);
  if (share <= 1 - SEAM_SHARE) return;
  writeClip(seam, clip, at - length);
  blendPoses(pose, pose, seam, smoothstep(1 - (1 - share) / SEAM_SHARE));
}

export interface PhotoTile {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function photoTiles(
  width: number,
  height: number,
  size = TILE,
): PhotoTile[] {
  const tiles: PhotoTile[] = [];
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      tiles.push({
        x,
        y,
        width: Math.min(size, width - x),
        height: Math.min(size, height - y),
      });
    }
  }

  return tiles;
}

export function drawPhoto(
  viewer: SkinViewer,
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const renderer = sharedRenderer();
  if (renderer.lost) throw new Error("The graphics context is lost");

  const tiles = photoTiles(width, height, Math.min(TILE, renderer.maxSize));
  renderer.resize(
    Math.max(...tiles.map((tile) => tile.width)),
    Math.max(...tiles.map((tile) => tile.height)),
  );
  const frame = viewer.frame();
  context.clearRect(0, 0, width, height);
  for (const tile of tiles) {
    renderer.render(frame, tile.width, tile.height, {
      x0: tile.x / width,
      y0: tile.y / height,
      x1: (tile.x + tile.width) / width,
      y1: (tile.y + tile.height) / height,
    });
    context.drawImage(
      renderer.canvas,
      0,
      renderer.canvas.height - tile.height,
      tile.width,
      tile.height,
      tile.x,
      tile.y,
      tile.width,
      tile.height,
    );
  }
  viewer.invalidate();
  wakeStage();
}

function openCanvas(
  width: number,
  height: number,
  reads: boolean,
): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: reads });
  if (!context) throw new Error("Canvas is not available");

  return { canvas, context };
}

export async function takePhoto(
  viewer: SkinViewer,
  width: number,
  height: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const { canvas, context } = openCanvas(width, height, false);
  drawPhoto(viewer, context, width, height);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("The photo could not be encoded");

  return new Uint8Array(await blob.arrayBuffer());
}

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export interface LoopOptions {
  width: number;
  height: number;
  transparent: boolean;
  turning: boolean;
  framesPerSecond: number;
  onProgress?: (done: number) => void;
  isCancelled?: () => boolean;
}

export async function takeLoop(
  viewer: SkinViewer,
  {
    width,
    height,
    transparent,
    turning,
    framesPerSecond,
    onProgress,
    isCancelled,
  }: LoopOptions,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const { actors } = viewer;
  const longest = actors.reduce(
    (seconds, actor) => {
      const { clipName, holding } = actor.animator;
      return Math.max(seconds, holding ? 0 : loopSeconds(clipName));
    },
    turning ? TURN_SECONDS : 0,
  );
  const count = Math.max(2, Math.round(longest * framesPerSecond));
  const { context } = openCanvas(width, height, true);
  const kept = actors.map((actor) => ({
    pose: Float32Array.from(actor.animator.pose),
    yaw: actor.placement.yaw,
  }));
  const scratch = createPose();
  const frames: GifFrame[] = [];
  const palette = new PaletteBuilder();

  viewer.setPaused(true);
  try {
    for (let index = 0; index < count; index += 1) {
      if (isCancelled?.()) return null;
      const share = index / count;
      actors.forEach((actor, order) => {
        const { animator, placement } = actor;
        if (!animator.holding) {
          writeLoop(scratch, animator.clipName, share, longest);
          animator.show(scratch);
        }
        placement.yaw = kept[order].yaw + (turning ? share * TAU : 0);
        actor.refreshBones();
      });
      drawPhoto(viewer, context, width, height);
      const frame = { data: context.getImageData(0, 0, width, height).data };
      palette.add(frame, 3);
      frames.push(frame);
      onProgress?.((index + 1) / (count * 2));
      await breathe();
    }

    const writer = new GifWriter(width, height, palette.build(), transparent);
    const delay = Math.max(2, Math.round((longest * 100) / count));
    for (const [index, frame] of frames.entries()) {
      if (isCancelled?.()) return null;
      writer.frame(frame, delay);
      onProgress?.((count + index + 1) / (count * 2));
      await breathe();
    }

    return writer.finish();
  } finally {
    actors.forEach((actor, order) => {
      actor.animator.pose.set(kept[order].pose);
      actor.placement.yaw = kept[order].yaw;
      actor.refreshBones();
    });
    viewer.setPaused(false);
  }
}
