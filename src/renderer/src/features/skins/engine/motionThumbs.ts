import type { SkinModel } from "./rig";
import { Actor, NO_GEAR, type BackEquipment, type OuterStyle } from "./actor";
import { HALF_FOV_TANGENT, createCamera, type Camera } from "./camera";
import {
  clipMoment,
  clipSeconds,
  isMovingClip,
  writeClip,
  type ClipName,
} from "./clips";
import { STILL } from "./frames";
import { studioLight } from "./light";
import { clamp, transformPoint, type Vec3 } from "./math";
import { createPose, poseToMatrices, type Pose } from "./pose";
import { BONE, BONE_COUNT, LIMBS, outerBox } from "./rig";
import {
  fitSurface,
  joinStage,
  leaveStage,
  sharedRenderer,
  wakeStage,
  type StageView,
} from "./stage";
import type { PreparedSkin } from "./texture";

const YAW = 0.42;
const PITCH = 0.12;
const RADIUS = 60;
const MAX_PIXEL_RATIO = 2;
const TILES_PER_FRAME = 6;
const FRAMING_SAMPLES = 24;
const FEET = -16;
const CROWN = 16.5;
const MARGIN = 1.4;

const STAND = { x: 0, y: 0, z: 0, yaw: YAW };
const SIDES = [-1, 1];

const BODY = LIMBS.flatMap((limb) => {
  const { center, size } = outerBox(limb, "classic");

  return SIDES.flatMap((x) =>
    SIDES.flatMap((y) =>
      SIDES.map((z) => ({
        at: BONE[limb] * 16,
        point: [x, y, z].map(
          (side, axis) => center[axis] + (side * size[axis]) / 2,
        ) as Vec3,
      })),
    ),
  );
});

export type ThumbMotion = { clip: ClipName } | { pose: Pose };

export interface ThumbLook {
  skin: PreparedSkin;
  model: SkinModel;
  cape: PreparedSkin | null;
  outer: OuterStyle;
  back: BackEquipment;
}

export interface ThumbShot {
  distance: number;
  height: number;
}

function motionPoses(motion: ThumbMotion): Pose[] {
  if ("pose" in motion) return [motion.pose];
  const { clip } = motion;
  const seconds = clipSeconds(clip);

  return Array.from({ length: FRAMING_SAMPLES }, (_, index) => {
    const pose = createPose();
    writeClip(pose, clip, (seconds * index) / FRAMING_SAMPLES);
    return pose;
  });
}

export function thumbShot(motion: ThumbMotion, aspect: number): ThumbShot {
  const bones = new Float32Array(BONE_COUNT * 16);
  const points: Vec3[] = [];
  for (const pose of motionPoses(motion)) {
    poseToMatrices(pose, STAND, bones);
    for (const { at, point } of BODY) {
      points.push(transformPoint(bones, at, point));
    }
  }

  const low = Math.min(FEET, ...points.map(([, y]) => y)) - MARGIN;
  const high = Math.max(CROWN, ...points.map(([, y]) => y)) + MARGIN;
  const height = (low + high) / 2;
  const across = HALF_FOV_TANGENT * aspect;
  let distance = 0;
  for (const [x, y, z] of points) {
    distance = Math.max(
      distance,
      z + (Math.abs(y - height) + MARGIN) / HALF_FOV_TANGENT,
      z + (Math.abs(x) + MARGIN) / across,
    );
  }

  return { distance, height };
}

export function thumbCamera({ distance, height }: ThumbShot): Camera {
  const camera = createCamera();
  camera.pitch = PITCH;
  camera.distance = distance;
  camera.target = [0, height, 0];

  return camera;
}

interface Tile {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  motion: ThumbMotion;
  camera: Camera | null;
  isVisible: boolean;
  isStale: boolean;
}

export class MotionThumbs implements StageView {
  private readonly actor = new Actor();
  private readonly pose = createPose();
  private readonly tiles = new Map<HTMLCanvasElement, Tile>();
  private readonly observer: IntersectionObserver;
  private playing: Tile | null = null;
  private startedAt: number | null = null;
  private hasLook = false;

  constructor(private readonly onUnavailable: () => void) {
    this.actor.placement.yaw = YAW;
    this.actor.setGear(NO_GEAR);
    this.observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const tile = this.tiles.get(entry.target as HTMLCanvasElement);
        if (tile) tile.isVisible = entry.isIntersecting;
      }
      wakeStage();
    });
    joinStage(this);
  }

  setLook({ skin, model, cape, outer, back }: ThumbLook): void {
    this.actor.setSkin(skin, model);
    this.actor.setCape(cape);
    this.actor.setOuterStyle(outer);
    this.actor.setBackEquipment(back);
    this.hasLook = true;
    this.refresh();
    wakeStage();
  }

  add(canvas: HTMLCanvasElement, motion: ThumbMotion): () => void {
    const context = canvas.getContext("2d");
    if (!context) return () => undefined;

    const ratio = clamp(window.devicePixelRatio || 1, 1, MAX_PIXEL_RATIO);
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    const tile: Tile = {
      canvas,
      context,
      motion,
      camera: null,
      isVisible: false,
      isStale: true,
    };
    this.tiles.set(canvas, tile);
    this.observer.observe(canvas);

    return () => {
      this.observer.unobserve(canvas);
      this.tiles.delete(canvas);
      if (this.playing === tile) this.playing = null;
    };
  }

  play(canvas: HTMLCanvasElement | null): void {
    const next = canvas ? (this.tiles.get(canvas) ?? null) : null;
    if (next === this.playing) return;
    if (this.playing) this.playing.isStale = true;
    this.playing =
      next && "clip" in next.motion && isMovingClip(next.motion.clip)
        ? next
        : null;
    this.startedAt = null;
    wakeStage();
  }

  surfaceSize(): { width: number; height: number } {
    let width = 0;
    let height = 0;
    for (const { canvas } of this.tiles.values()) {
      width = Math.max(width, canvas.width);
      height = Math.max(height, canvas.height);
    }

    return { width, height };
  }

  refresh(): void {
    for (const tile of this.tiles.values()) tile.isStale = true;
  }

  fail(): void {
    this.onUnavailable();
  }

  step(now: number): number {
    if (!this.hasLook) return STILL;

    const { playing } = this;
    if (playing) {
      this.startedAt ??= now;
      this.draw(playing, (now - this.startedAt) / 1000);
    }

    let left = TILES_PER_FRAME;
    for (const tile of this.tiles.values()) {
      if (!tile.isStale || !tile.isVisible || tile === playing) continue;
      if (left === 0) return 0;
      left -= 1;
      this.draw(tile, 0);
      tile.isStale = false;
    }

    return playing ? 0 : STILL;
  }

  dispose(): void {
    this.observer.disconnect();
    this.tiles.clear();
    this.playing = null;
    this.actor.setSkin(null, "classic");
    this.actor.setCape(null);
    leaveStage(this);
  }

  private draw(tile: Tile, seconds: number): void {
    const renderer = sharedRenderer();
    if (renderer.lost) return;

    const { canvas, context, motion } = tile;
    const { width, height } = canvas;
    tile.camera ??= thumbCamera(thumbShot(motion, width / height));
    if ("pose" in motion) this.pose.set(motion.pose);
    else writeClip(this.pose, motion.clip, clipMoment(motion.clip) + seconds);

    const { actor } = this;
    const { camera } = tile;
    actor.animator.show(this.pose);
    actor.refreshBones();
    if (renderer.canvas.width < width || renderer.canvas.height < height) {
      fitSurface(renderer);
    }
    renderer.render(
      {
        camera,
        radius: RADIUS,
        light: studioLight(camera),
        sky: null,
        background: null,
        groups: [{ bones: actor.bones, items: actor.items() }],
      },
      width,
      height,
    );
    context.globalCompositeOperation = "copy";
    context.drawImage(
      renderer.canvas,
      0,
      renderer.canvas.height - height,
      width,
      height,
      0,
      0,
      width,
      height,
    );
  }
}
