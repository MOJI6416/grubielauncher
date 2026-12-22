import { Actor } from "./actor";
import type { Gaze } from "./animator";
import {
  MAX_DISTANCE,
  MIN_DISTANCE,
  createCamera,
  distanceForHalfHeight,
  distanceForZoom,
  pixelsPerUnit,
  projectPoint,
  screenRay,
  viewMatrix,
  type Camera,
  type Ray,
} from "./camera";
import { OrbitControls, type PointerTool } from "./controls";
import { STILL, VISIBLE_SHIFT_PX, waitForVisibleShift } from "./frames";
import { studioLight } from "./light";
import { approach, clamp, wrapAngle, type Vec3 } from "./math";
import type { DrawGroup, Frame, Light, Sky } from "./renderer";
import { BONE } from "./rig";
import {
  joinStage,
  leaveStage,
  sharedRenderer,
  fitSurface,
  wakeStage,
  type StageView,
} from "./stage";

const MAX_PIXEL_RATIO = 2;
const LONGEST_STEP_SECONDS = 0.1;
const GAZE_PLANE = 34;
const DEFAULT_RADIUS = 60;
const TURN_RATE = 10;
const SHIMMER_FRAME_MS = 40;
const GROUND_PITCH = 0.2;
const EYE_CLEARANCE = 3;

export interface Backdrop {
  groups: DrawGroup[];
  sky: Sky | null;
  light: Light | null;
  background: Vec3 | null;
  ground: number | null;
  radius: number;
}

const EMPTY_BACKDROP: Backdrop = {
  groups: [],
  sky: null,
  light: null,
  background: null,
  ground: null,
  radius: DEFAULT_RADIUS,
};

export interface ViewerOptions {
  canvas: HTMLCanvasElement;
  interactive?: boolean;
  onUnavailable?: () => void;
}

export class SkinViewer implements StageView {
  readonly canvas: HTMLCanvasElement;
  readonly camera: Camera = createCamera();
  readonly actors: Actor[] = [new Actor()];
  readonly controls: OrbitControls;
  minDistance = MIN_DISTANCE;
  maxDistance = MAX_DISTANCE;
  interactive: boolean;
  tool: PointerTool | null = null;
  turntable = false;
  turnSpeed = 0;
  onFrame: ((seconds: number) => void) | null = null;
  private readonly context: CanvasRenderingContext2D;
  private readonly onUnavailable: (() => void) | undefined;
  private width = 0;
  private height = 0;
  private ratio = 1;
  private paused = false;
  private disposed = false;
  private dirty = true;
  private steppedAt: number | null = null;
  private drawnAt = 0;
  private lastCameraYaw = 0;
  private lastTurn = 0;
  private turned = 0;
  private restingDistance = distanceForZoom(1);
  private restingPitch = 0;
  private restingTarget: Vec3 = [0, 0, 0];
  private turnTarget: number | null = null;
  private pointer: { x: number; y: number } | null = null;
  private watchingPointer = false;
  private backdrop: Backdrop = EMPTY_BACKDROP;
  private drawnCallbacks: (() => void)[] = [];

  constructor({ canvas, interactive = true, onUnavailable }: ViewerOptions) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available");

    this.canvas = canvas;
    this.context = context;
    this.interactive = interactive;
    this.onUnavailable = onUnavailable;
    joinStage(this);
    this.controls = new OrbitControls(canvas, this);
  }

  get actor(): Actor {
    return this.actors[0];
  }

  addActor(): Actor {
    const actor = new Actor();
    actor.animator.lively = this.actor.animator.lively;
    actor.placement.yaw = this.actor.placement.yaw - this.actor.facing;
    this.actors.push(actor);
    this.invalidate();

    return actor;
  }

  removeActor(actor: Actor): void {
    const index = this.actors.indexOf(actor);
    if (index <= 0) return;
    this.actors.splice(index, 1);
    this.invalidate();
  }

  placeActor(actor: Actor, x: number, z = 0): void {
    if (actor.placement.x === x && actor.placement.z === z) return;
    actor.placement.x = x;
    actor.placement.z = z;
    actor.refreshBones();
    this.invalidate();
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  get aspect(): number {
    return this.width / Math.max(1, this.height);
  }

  viewHeight(): number {
    return this.height;
  }

  surfaceSize(): { width: number; height: number } {
    if (this.paused) return { width: 0, height: 0 };

    return { width: this.canvas.width, height: this.canvas.height };
  }

  moved(): void {
    this.stayAboveGround();
    this.invalidate();
  }

  private stayAboveGround(): void {
    const { camera, backdrop } = this;
    if (backdrop.ground === null) return;
    const drop = backdrop.ground + EYE_CLEARANCE - camera.target[1];
    const lowest = Math.asin(clamp(drop / camera.distance, -1, 1));
    camera.pitch = Math.max(camera.pitch, lowest);
  }

  invalidate(): void {
    if (this.disposed) return;
    this.dirty = true;
    if (!this.paused) wakeStage();
  }

  refresh(): void {
    this.dirty = true;
  }

  whenDrawn(callback: () => void): void {
    this.drawnCallbacks.push(callback);
    this.invalidate();
  }

  fail(): void {
    this.onUnavailable?.();
  }

  setSize(width: number, height: number): void {
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const pixelWidth = Math.max(1, Math.round(width * ratio));
    const pixelHeight = Math.max(1, Math.round(height * ratio));
    this.width = width;
    this.height = height;
    this.ratio = ratio;
    if (
      this.canvas.width === pixelWidth &&
      this.canvas.height === pixelHeight
    ) {
      return;
    }

    this.canvas.width = pixelWidth;
    this.canvas.height = pixelHeight;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    if (this.steppedAt !== null) this.draw();
    this.invalidate();
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.steppedAt = null;
    if (!paused) this.invalidate();
  }

  setLively(lively: boolean): void {
    for (const actor of this.actors) actor.animator.lively = lively;
  }

  setBackdrop(backdrop: Partial<Backdrop> | null): void {
    const { camera } = this;
    const hadGround = this.backdrop.ground !== null;
    this.backdrop = { ...EMPTY_BACKDROP, ...backdrop };
    const hasGround = this.backdrop.ground !== null;
    if (hadGround !== hasGround && camera.pitch === this.restingPitch) {
      camera.pitch = hasGround ? GROUND_PITCH : 0;
    }
    this.restingPitch = hasGround ? GROUND_PITCH : 0;
    this.moved();
  }

  setFollowPointer(follow: boolean): void {
    if (this.watchingPointer === follow) return;
    this.watchingPointer = follow;
    this.pointer = null;
    if (follow) {
      window.addEventListener("pointermove", this.onPointer, { passive: true });
      document.addEventListener("pointerleave", this.onPointerGone);
    } else {
      window.removeEventListener("pointermove", this.onPointer);
      document.removeEventListener("pointerleave", this.onPointerGone);
    }
    this.invalidate();
  }

  private readonly onPointer = (event: PointerEvent): void => {
    this.pointer = { x: event.clientX, y: event.clientY };
    if (!this.paused) wakeStage();
  };

  private readonly onPointerGone = (): void => {
    this.pointer = null;
    if (!this.paused) wakeStage();
  };

  setZoom(zoom: number, halfHeight: number): void {
    this.minDistance = distanceForHalfHeight(halfHeight * 0.4);
    this.restingDistance = distanceForZoom(zoom);
    this.camera.distance = this.restingDistance;
    this.invalidate();
  }

  resetCamera(): void {
    this.camera.yaw = 0;
    this.camera.pitch = this.restingPitch;
    this.camera.distance = this.restingDistance;
    this.camera.target = [...this.restingTarget];
    this.turnTarget = null;
    for (const actor of this.actors) actor.placement.yaw = actor.facing;
    this.invalidate();
  }

  setFacing(yaw: number, actor: Actor = this.actor): void {
    actor.facing = yaw;
    actor.placement.yaw = yaw;
    this.invalidate();
  }

  setTurntable(turntable: boolean): void {
    this.turntable = turntable;
    if (!turntable || this.camera.yaw === 0) return;
    this.turnActors(-this.camera.yaw);
    this.camera.yaw = 0;
    this.invalidate();
  }

  turnActors(angle: number): void {
    for (const actor of this.actors) actor.placement.yaw += angle;
    this.turned += angle;
  }

  setCenter(target: Vec3): void {
    this.restingTarget = target;
    this.camera.target = [...target];
    this.invalidate();
  }

  turnTo(yaw: number | null): void {
    this.turnTarget = yaw;
    this.invalidate();
  }

  ray(clientX: number, clientY: number): Ray {
    const box = this.canvas.getBoundingClientRect();

    return screenRay(
      this.camera,
      this.aspect,
      (clientX - box.left) / Math.max(1, box.width),
      (clientY - box.top) / Math.max(1, box.height),
    );
  }

  private gazeOf(actor: Actor, box: DOMRect | null): Gaze | null {
    if (!this.pointer || !box) return null;

    const head = BONE.head * 16;
    const at: Vec3 = [
      actor.bones[head + 12],
      actor.bones[head + 13] + 4,
      actor.bones[head + 14],
    ];
    const place = projectPoint(this.camera, this.aspect, at);
    const unit = pixelsPerUnit(this.camera, Math.max(1, this.height));
    const right = (this.pointer.x - box.left - place.x * box.width) / unit;
    const up = (box.top + place.y * box.height - this.pointer.y) / unit;
    const view = viewMatrix(this.camera);
    const [x, y, z] = [0, 1, 2].map(
      (axis) =>
        view[axis * 4] * right +
        view[axis * 4 + 1] * up +
        view[axis * 4 + 2] * GAZE_PLANE,
    );

    return {
      yaw: wrapAngle(Math.atan2(x, z) - actor.placement.yaw),
      pitch: -Math.atan2(y, Math.hypot(x, z)),
    };
  }

  private turn(seconds: number): number {
    if (this.turnTarget !== null) {
      const left = wrapAngle(this.turnTarget - this.actor.placement.yaw);
      const step = left * approach(TURN_RATE, seconds);
      const done = Math.abs(left) < 0.002;
      this.turnActors(done ? left : step);
      if (done) this.turnTarget = null;
    } else if (this.turnSpeed !== 0 && !this.controls.dragging) {
      this.turnActors(this.turnSpeed * seconds);
    }

    const { turned } = this;
    this.turned = 0;

    return turned;
  }

  step(now: number): number {
    if (this.paused || this.width <= 0 || this.height <= 0) return STILL;
    if (
      Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO) !== this.ratio
    ) {
      this.setSize(this.width, this.height);
    }

    const seconds =
      this.steppedAt === null
        ? 0
        : Math.min((now - this.steppedAt) / 1000, LONGEST_STEP_SECONDS);
    this.steppedAt = now;
    this.onFrame?.(seconds);

    const turned = this.turn(seconds);
    const swung = this.camera.yaw - this.lastCameraYaw;
    this.lastCameraYaw = this.camera.yaw;
    this.lastTurn = seconds > 0 ? (turned - swung) / seconds : 0;

    const box =
      this.pointer && this.watchingPointer
        ? this.canvas.getBoundingClientRect()
        : null;
    let active = this.turnTarget !== null || this.turnSpeed !== 0;
    let shift = 0;
    let changed = this.dirty;
    let shimmers = false;
    for (const actor of this.actors) {
      actor.update(seconds, this.lastTurn, this.gazeOf(actor, box));
      active ||= actor.animator.active;
      changed ||= actor.changed;
      if (actor.shimmers && actor.animator.lively) {
        shimmers = true;
        changed ||= now - this.drawnAt >= SHIMMER_FRAME_MS;
      }
      shift = Math.max(shift, actor.shiftSinceDrawn());
    }

    const elapsed = now - this.drawnAt;
    const pixels =
      shift * pixelsPerUnit(this.camera, Math.max(1, this.canvas.height));
    const drawing = changed || pixels >= VISIBLE_SHIFT_PX;
    if (drawing) {
      this.draw();
      this.drawnAt = now;
    }

    const shimmerWait = shimmers ? SHIMMER_FRAME_MS / 2 : STILL;
    if (!active) return shimmerWait;

    return Math.min(
      shimmerWait,
      drawing ? 0 : waitForVisibleShift(pixels, elapsed),
    );
  }

  frame(): Frame {
    const view = viewMatrix(this.camera);
    const { backdrop } = this;
    const now = performance.now();
    for (const actor of this.actors) {
      actor.faceNameTag(view);
      if (actor.shimmers) actor.scrollGlint(now);
    }

    return {
      camera: this.camera,
      radius: backdrop.radius,
      light: backdrop.light ?? studioLight(this.camera),
      sky: backdrop.sky,
      background: backdrop.background,
      groups: [
        ...backdrop.groups,
        ...this.actors.map((actor) => ({
          bones: actor.bones,
          items: actor.items(),
        })),
      ],
    };
  }

  private draw(): void {
    const renderer = sharedRenderer();
    if (renderer.lost) return;

    const { width, height } = this.canvas;
    fitSurface(renderer);
    if (renderer.canvas.width < width || renderer.canvas.height < height) {
      renderer.resize(
        Math.max(renderer.canvas.width, width),
        Math.max(renderer.canvas.height, height),
      );
    }
    renderer.render(this.frame(), width, height);
    this.context.globalCompositeOperation = "copy";
    this.context.drawImage(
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
    for (const actor of this.actors) actor.markDrawn();
    this.dirty = false;

    if (this.drawnCallbacks.length === 0) return;
    const callbacks = this.drawnCallbacks;
    this.drawnCallbacks = [];
    for (const callback of callbacks) callback();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.drawnCallbacks = [];
    this.setFollowPointer(false);
    this.controls.dispose();
    leaveStage(this);
  }
}
