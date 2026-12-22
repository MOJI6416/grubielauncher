import { recolour, type Material } from "./materials";
import { FRAME, Puppet, type PuppetOptions } from "./puppet";
import type { Sheet, Sprite } from "./rig";
import type { ClipName } from "./clips";

export interface View {
  width: number;
  height: number;
  ground: number;
  center: number;
}

export const VIEW: View = { width: 96, height: 80, ground: 74, center: 48 };

export function pixelUnit(scale: number): number {
  const ratio = window.devicePixelRatio || 1;
  return Math.max(1, Math.round(scale * ratio)) / ratio;
}

export interface StageOptions extends PuppetOptions {
  view?: View;
  scale?: number;
  material?: Material;
  accent?: string | null;
  still?: boolean;
}

const MAX_STEPS = 4;
const MIN_LOOK_DISTANCE = 26;

const stages = new Set<GrubieStage>();
let frameId = 0;
let last = 0;

function tick(now: number): void {
  const delta = Math.min(0.25, (now - last) / 1000);
  last = now;
  for (const stage of stages) stage.advance(delta);
  frameId = stages.size > 0 ? requestAnimationFrame(tick) : 0;
}

function run(stage: GrubieStage): void {
  stages.add(stage);
  if (frameId) return;
  last = performance.now();
  frameId = requestAnimationFrame(tick);
}

const paints = new Map<string, HTMLCanvasElement>();

function paintedAtlas(
  image: HTMLImageElement,
  material: Material,
  accent: string | null,
): HTMLCanvasElement {
  const key = `${material}:${accent ?? ""}`;
  const ready = paints.get(key);
  if (ready) return ready;

  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context) {
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, canvas.width, canvas.height);
    recolour(data.data, material, accent);
    context.putImageData(data, 0, 0);
  }
  paints.set(key, canvas);
  return canvas;
}

export class GrubieStage {
  readonly puppet: Puppet;

  private readonly view: View;
  private readonly context: CanvasRenderingContext2D | null;
  private readonly observer: IntersectionObserver | null;
  private scale: number;
  private pixel = 0;
  private atlas: HTMLCanvasElement;
  private pending = 0;
  private signature = "";
  private still: boolean;
  private seen = true;
  private paused = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly image: HTMLImageElement,
    private readonly sheet: Sheet,
    options: StageOptions = {},
  ) {
    this.view = options.view ?? VIEW;
    this.scale = options.scale ?? 2;
    this.still = options.still ?? false;
    this.puppet = new Puppet(sheet, options);
    this.context = canvas.getContext("2d");
    this.atlas = paintedAtlas(
      image,
      options.material ?? "stone",
      options.accent ?? null,
    );
    this.observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            this.seen = entry.isIntersecting;
            this.schedule();
          });
    this.observer?.observe(canvas);
    this.puppet.settle();
    this.puppet.step();
    this.render();
    this.schedule();
  }

  setMood(mood: ClipName): void {
    this.puppet.setMood(mood);
    this.refreshStill();
  }

  react(name: ClipName, repeats?: number): void {
    if (this.still) return;
    this.puppet.react(name, repeats);
  }

  setProgress(progress: number): void {
    this.puppet.progress = progress;
    this.refreshStill();
  }

  setOutfit(hat: string | null): void {
    this.puppet.outfit = { ...this.puppet.outfit, hat };
    this.signature = "";
    this.render();
  }

  setPaint(material: Material, accent: string | null): void {
    this.atlas = paintedAtlas(this.image, material, accent);
    this.signature = "";
    this.render();
  }

  setStill(still: boolean): void {
    if (still === this.still) return;
    this.still = still;
    this.refreshStill();
    this.schedule();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.schedule();
  }

  setScale(scale: number): void {
    this.scale = scale;
    this.signature = "";
    this.render();
  }

  lookAtPoint(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const unit = rect.width / this.view.width;
    const dx = clientX - (rect.left + this.view.center * unit);
    const dy = clientY - (rect.top + (this.view.ground - 38) * unit);
    const distance = Math.hypot(dx, dy);
    if (distance < MIN_LOOK_DISTANCE) this.puppet.lookAt([0, 0]);
    else this.puppet.lookAt([dx / distance, (dy / distance) * 0.9]);
  }

  lookAway(): void {
    this.puppet.lookAt(null);
  }

  advance(delta: number): void {
    this.pending += delta;
    const steps = Math.min(MAX_STEPS, Math.floor(this.pending / FRAME));
    if (steps === 0) return;
    this.pending = steps === MAX_STEPS ? 0 : this.pending - steps * FRAME;
    for (let index = 0; index < steps; index += 1) this.puppet.step();
    this.render();
  }

  destroy(): void {
    stages.delete(this);
    this.observer?.disconnect();
  }

  private refreshStill(): void {
    if (!this.still) return;
    this.puppet.settle();
    this.puppet.step();
    this.render();
  }

  private schedule(): void {
    if (this.seen && !this.still && !this.paused) run(this);
    else stages.delete(this);
  }

  private fit(): void {
    const unit = pixelUnit(this.scale);
    const pixel = Math.round(unit * (window.devicePixelRatio || 1));
    if (pixel === this.pixel) return;
    this.pixel = pixel;
    this.signature = "";
    this.canvas.width = this.view.width * pixel;
    this.canvas.height = this.view.height * pixel;
    this.canvas.style.width = `${this.view.width * unit}px`;
    this.canvas.style.height = `${this.view.height * unit}px`;
  }

  private render(): void {
    const { context } = this;
    if (!context) return;
    this.fit();

    const sprites = this.puppet.draw();
    const signature = sprites
      .map((sprite) => `${sprite.part}${sprite.x},${sprite.y}`)
      .join();
    if (signature === this.signature) return;
    this.signature = signature;

    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.imageSmoothingEnabled = false;
    for (const sprite of sprites) this.blit(context, sprite);
  }

  private blit(context: CanvasRenderingContext2D, sprite: Sprite): void {
    const part = this.sheet.parts[sprite.part];
    context.drawImage(
      this.atlas,
      part.x,
      part.y,
      part.w,
      part.h,
      (sprite.x + this.view.center) * this.pixel,
      (sprite.y + this.view.ground) * this.pixel,
      part.w * this.pixel,
      part.h * this.pixel,
    );
  }
}
