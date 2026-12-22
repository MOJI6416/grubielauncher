import { describe, expect, it } from "vitest";
import {
  fitBox,
  groupPlaces,
  groupSpread,
  MAX_PEOPLE,
  photoSize,
} from "./studioPeople";

describe("groupPlaces", () => {
  it("keeps one person in the middle", () => {
    expect(groupPlaces(1)).toEqual([{ x: 0, z: -0 }]);
    expect(groupSpread(1)).toBe(0);
  });

  it("spreads people evenly around the middle", () => {
    for (let count = 2; count <= MAX_PEOPLE; count += 1) {
      const places = groupPlaces(count);
      const sum = places.reduce((total, { x }) => total + x, 0);

      expect(places).toHaveLength(count);
      expect(sum).toBeCloseTo(0);
      expect(places[count - 1].x).toBe(groupSpread(count));
      expect(places[1].x - places[0].x).toBeGreaterThan(16);
    }
  });
});

describe("photoSize", () => {
  it("counts the long edge up to 4K", () => {
    expect(photoSize("square", 1080)).toEqual({ width: 1080, height: 1080 });
    expect(photoSize("wide", 3840)).toEqual({ width: 3840, height: 2160 });
    expect(photoSize("tall", 3840)).toEqual({ width: 2880, height: 3840 });
  });

  it("keeps both edges even", () => {
    for (const edge of [480, 720, 1080, 2160]) {
      const { width, height } = photoSize("wide", edge);

      expect(width % 2).toBe(0);
      expect(height % 2).toBe(0);
    }
  });
});

describe("fitBox", () => {
  it("fits the frame into the free space", () => {
    expect(fitBox("wide", 640, 440)).toEqual({ width: 640, height: 360 });
    expect(fitBox("tall", 640, 440)).toEqual({ width: 330, height: 440 });
    expect(fitBox("square", 0, 0)).toEqual({ width: 1, height: 1 });
  });
});
