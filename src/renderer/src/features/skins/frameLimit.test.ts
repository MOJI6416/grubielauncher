import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SkinViewer } from "skinview3d";
import { limitFrames } from "./frameLimit";

let now = 0;
let focused = true;
let frame: (() => void) | null = null;

function makeViewer() {
  const viewer = {
    animationID: null as number | null,
    drawn: 0,
    draw() {
      this.drawn += 1;
      this.animationID = requestAnimationFrame(() => this.draw());
    },
  };
  limitFrames(viewer as unknown as SkinViewer);
  return viewer;
}

function run(viewer: { draw: () => void }, hz: number, seconds: number) {
  viewer.draw();
  for (let index = 1; index < hz * seconds; index++) {
    now += 1000 / hz;
    const next = frame;
    frame = null;
    next?.();
  }
}

beforeEach(() => {
  now = 0;
  focused = true;
  frame = null;
  vi.stubGlobal("performance", { now: () => now });
  vi.stubGlobal("document", { hasFocus: () => focused });
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) => {
    frame = callback;
    return 7;
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("limitFrames", () => {
  it("keeps every frame of a 60 Hz screen", () => {
    const viewer = makeViewer();
    run(viewer, 60, 1);
    expect(viewer.drawn).toBe(60);
  });

  it("halves the frames of a 144 Hz screen", () => {
    const viewer = makeViewer();
    run(viewer, 144, 1);
    expect(viewer.drawn).toBe(72);
  });

  it("slows down while another window is in front", () => {
    focused = false;
    const viewer = makeViewer();
    run(viewer, 144, 1);
    expect(viewer.drawn).toBeLessThanOrEqual(30);
    expect(viewer.drawn).toBeGreaterThan(20);
  });

  it("keeps the loop id so the viewer can still stop it", () => {
    const viewer = makeViewer();
    viewer.draw();
    viewer.animationID = null;
    viewer.draw();
    expect(viewer.drawn).toBe(1);
    expect(viewer.animationID).toBe(7);
  });
});
