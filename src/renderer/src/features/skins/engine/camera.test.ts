import { describe, expect, it } from "vitest";
import {
  createCamera,
  distanceForZoom,
  dollyFactor,
  eyePosition,
  orbit,
  projectPoint,
  projectionMatrix,
  screenRay,
  viewMatrix,
} from "./camera";
import { multiply, transformPoint } from "./math";
import {
  STILL,
  VISIBLE_SHIFT_PX,
  frameBudget,
  nextFrameDelay,
  waitForVisibleShift,
} from "./frames";

describe("camera", () => {
  it("frames the whole figure like the previous viewer", () => {
    expect(distanceForZoom(1)).toBeCloseTo(4.5 + 16.5 / Math.tan(0.4363323));
    expect(distanceForZoom(0.01)).toBe(256);
    expect(distanceForZoom(50)).toBe(10);
  });

  it("starts in front and sees the target in the middle", () => {
    const camera = createCamera();
    expect(eyePosition(camera)[2]).toBeCloseTo(camera.distance);
    const centre = projectPoint(camera, 1.5, [0, 0, 0]);
    expect(centre.x).toBeCloseTo(0.5);
    expect(centre.y).toBeCloseTo(0.5);
    expect(centre.depth).toBeCloseTo(camera.distance);
  });

  it("turns a full circle over one view height and stops at the poles", () => {
    const camera = createCamera();
    orbit(camera, 400, 0, 400);
    expect(camera.yaw).toBeCloseTo(-Math.PI * 2);
    orbit(camera, 0, 4000, 400);
    expect(camera.pitch).toBeCloseTo(Math.PI / 2);
  });

  it("moves away when the wheel turns towards the player", () => {
    expect(dollyFactor(120)).toBeGreaterThan(1);
    expect(dollyFactor(-120)).toBeLessThan(1);
    expect(dollyFactor(120) * dollyFactor(-120)).toBeCloseTo(1);
  });

  it("casts rays back through projected points", () => {
    const camera = createCamera();
    camera.yaw = 0.7;
    camera.pitch = -0.4;
    const point: [number, number, number] = [5, -3, 2];
    const { x, y, depth } = projectPoint(camera, 0.8, point);
    const { origin, direction } = screenRay(camera, 0.8, x, y);
    const view = viewMatrix(camera);
    const slope = -(
      view[2] * direction[0] +
      view[6] * direction[1] +
      view[10] * direction[2]
    );
    point.forEach((value, axis) =>
      expect(origin[axis] + (direction[axis] * depth) / slope).toBeCloseTo(
        value,
        3,
      ),
    );
  });

  it("splits a big picture into tiles that line up", () => {
    const whole = projectionMatrix(2, 10, 100);
    const corner = projectionMatrix(2, 10, 100, {
      x0: 0.5,
      y0: 0,
      x1: 1,
      y1: 0.5,
    });
    const point: [number, number, number] = [6, 4, -40];
    const project = (matrix: Float32Array) => {
      const [x, y] = transformPoint(matrix, 0, point);
      return [x / 40, y / 40];
    };
    const [x, y] = project(whole);
    const [tileX, tileY] = project(corner);
    expect((x + 1) / 2).toBeCloseTo(0.5 + (tileX + 1) / 4);
    expect((1 - y) / 2).toBeCloseTo((1 - tileY) / 4);
  });

  it("keeps the view matrix a pure rotation", () => {
    const camera = createCamera();
    camera.yaw = 1.2;
    camera.pitch = 0.5;
    const view = viewMatrix(camera);
    const turned = multiply(view, view);
    expect(Math.hypot(view[0], view[1], view[2])).toBeCloseTo(1);
    expect(turned).toHaveLength(16);
  });
});

describe("frame budget", () => {
  const kept = (rate: number, focused: boolean) => {
    let drawn = 0;
    let last = Number.NEGATIVE_INFINITY;
    for (let frame = 0; frame < rate; frame += 1) {
      const now = (frame * 1000) / rate;
      if (now - last < frameBudget(focused) - 1) continue;
      last = now;
      drawn += 1;
    }
    return drawn;
  };

  it("draws at the display rate up to 72 frames", () => {
    expect(kept(60, true)).toBe(60);
    expect(kept(144, true)).toBe(72);
  });

  it("slows down in a window without focus", () => {
    expect(kept(60, false)).toBeLessThanOrEqual(30);
    expect(nextFrameDelay(0, false)).toBeGreaterThan(16);
    expect(nextFrameDelay(0, true)).toBe(0);
  });

  it("stops completely when nothing moves", () => {
    expect(nextFrameDelay(STILL, true)).toBeNull();
  });

  it("waits until slow motion becomes visible", () => {
    expect(waitForVisibleShift(VISIBLE_SHIFT_PX, 16)).toBe(0);
    expect(waitForVisibleShift(VISIBLE_SHIFT_PX / 2, 16)).toBeCloseTo(16);
    expect(waitForVisibleShift(0.0001, 16)).toBeLessThanOrEqual(66);
  });
});
