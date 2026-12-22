import { describe, expect, it } from "vitest";
import { MAX_SAVED_POSES, presetShape, restShape } from "./engine/poseShape";
import { motionKey, withSavedPose } from "./motion";

const pose = (name: string, id = name) => ({ id, name, shape: restShape() });

describe("motionKey", () => {
  it("tells every kind of motion apart", () => {
    const shape = presetShape("bow");

    expect(motionKey({ kind: "clip", clip: "dance" })).toBe("clip:dance");
    expect(motionKey({ kind: "preset", preset: "dance", shape })).toBe(
      "preset:dance",
    );
    expect(motionKey({ kind: "saved", id: "a", shape })).toBe("saved:a");
    expect(motionKey({ kind: "own", shape })).toBe("own");
  });
});

describe("withSavedPose", () => {
  it("adds a pose under a trimmed name", () => {
    expect(withSavedPose([], pose("  Hero  ", "1"))).toEqual([
      pose("Hero", "1"),
    ]);
  });

  it("replaces a pose with the same name and keeps its id", () => {
    const next = withSavedPose([pose("Hero", "1")], {
      ...pose("hero", "2"),
      shape: presetShape("sit"),
    });

    expect(next).toEqual([
      { id: "1", name: "hero", shape: presetShape("sit") },
    ]);
  });

  it("refuses an empty name and a full list", () => {
    const full = Array.from({ length: MAX_SAVED_POSES }, (_, index) =>
      pose(`pose ${index}`),
    );

    expect(withSavedPose([], pose("   "))).toBeNull();
    expect(withSavedPose(full, pose("one more"))).toBeNull();
    expect(withSavedPose(full, pose("pose 0"))).toHaveLength(MAX_SAVED_POSES);
  });
});
