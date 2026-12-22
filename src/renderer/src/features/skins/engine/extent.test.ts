import { describe, expect, it } from "vitest";
import { poseExtent } from "./extent";
import { POSE_PRESETS, presetShape, restShape, shapeToPose } from "./poseShape";

describe("poseExtent", () => {
  it("covers a standing player", () => {
    const { halfWidth, halfHeight } = poseExtent(shapeToPose(restShape()));

    expect(halfHeight).toBeGreaterThan(16);
    expect(halfHeight).toBeLessThan(18);
    expect(halfWidth).toBeGreaterThan(8);
    expect(halfWidth).toBeLessThan(10);
  });

  it("reaches higher for raised arms", () => {
    const resting = poseExtent(shapeToPose(restShape()));
    const raised = poseExtent(shapeToPose(presetShape("victory")));

    expect(raised.halfHeight).toBeGreaterThan(resting.halfHeight);
    expect(raised.halfWidth).toBeGreaterThan(resting.halfWidth);
  });

  it("stays finite for every preset", () => {
    for (const preset of POSE_PRESETS) {
      const { halfWidth, halfHeight } = poseExtent(
        shapeToPose(presetShape(preset)),
      );

      expect(halfWidth).toBeLessThan(30);
      expect(halfHeight).toBeLessThan(30);
    }
  });
});
