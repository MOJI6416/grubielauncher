import { STILL, frameBudget, nextFrameDelay } from "./frames";
import type { Mesh } from "./mesh";
import { SkinRenderer } from "./renderer";

const IDLE_DISPOSE_MS = 15_000;
const RESTORE_TIMEOUT_MS = 4_000;
const SURFACE_STEP = 64;

export interface StageView {
  surfaceSize(): { width: number; height: number };
  step(now: number): number;
  refresh(): void;
  fail(): void;
}

const views = new Set<StageView>();

let renderer: SkinRenderer | null = null;
let detach: (() => void) | null = null;
let disposeTimer: number | undefined;
let restoreTimer: number | undefined;
let frameTimer: number | undefined;
let frameRequest: number | undefined;
let lastTick = Number.NEGATIVE_INFINITY;

function roundUp(size: number): number {
  return Math.max(SURFACE_STEP, Math.ceil(size / SURFACE_STEP) * SURFACE_STEP);
}

function openRenderer(): SkinRenderer {
  const next = new SkinRenderer();
  const { canvas } = next;

  const onLost = (event: Event) => {
    event.preventDefault();
    window.clearTimeout(restoreTimer);
    restoreTimer = window.setTimeout(replaceRenderer, RESTORE_TIMEOUT_MS);
  };
  const onRestored = () => {
    window.clearTimeout(restoreTimer);
    try {
      next.restore();
    } catch {
      replaceRenderer();
      return;
    }
    refreshAll();
  };

  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  detach = () => {
    window.clearTimeout(restoreTimer);
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
  };

  return next;
}

function closeRenderer(): void {
  detach?.();
  detach = null;
  renderer?.dispose();
  renderer = null;
}

function replaceRenderer(): void {
  closeRenderer();
  if (views.size === 0) return;

  try {
    renderer = openRenderer();
  } catch {
    for (const view of [...views]) view.fail();
    return;
  }
  refreshAll();
}

function refreshAll(): void {
  for (const view of views) view.refresh();
  wakeStage();
}

export function sharedRenderer(): SkinRenderer {
  renderer ??= openRenderer();

  return renderer;
}

export function releaseMesh(mesh: Mesh): void {
  renderer?.release(mesh);
}

export function joinStage(view: StageView): void {
  window.clearTimeout(disposeTimer);
  sharedRenderer();
  views.add(view);
  wakeStage();
}

export function leaveStage(view: StageView): void {
  views.delete(view);
  if (views.size > 0) return;

  window.clearTimeout(disposeTimer);
  disposeTimer = window.setTimeout(closeRenderer, IDLE_DISPOSE_MS);
}

export function wakeStage(): void {
  if (frameRequest !== undefined) return;
  window.clearTimeout(frameTimer);
  frameTimer = undefined;
  frameRequest = window.requestAnimationFrame(tick);
}

export function fitSurface(target: SkinRenderer): void {
  let width = 0;
  let height = 0;
  for (const view of views) {
    const size = view.surfaceSize();
    width = Math.max(width, size.width);
    height = Math.max(height, size.height);
  }
  if (width > 0 && height > 0) target.resize(roundUp(width), roundUp(height));
}

function tick(now: number): void {
  frameRequest = undefined;
  if (views.size === 0 || !renderer || renderer.lost) return;

  const focused = document.hasFocus();
  if (now - lastTick < frameBudget(focused) - 1) {
    frameRequest = window.requestAnimationFrame(tick);
    return;
  }
  lastTick = now;
  fitSurface(renderer);

  let wanted = STILL;
  for (const view of [...views]) wanted = Math.min(wanted, view.step(now));

  const delay = nextFrameDelay(wanted, focused);
  if (delay === null || frameRequest !== undefined) return;
  if (delay === 0) {
    frameRequest = window.requestAnimationFrame(tick);
    return;
  }
  frameTimer = window.setTimeout(wakeStage, delay);
}
