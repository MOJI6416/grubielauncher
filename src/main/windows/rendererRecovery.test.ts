import { describe, expect, it } from "vitest";
import { createRendererRecovery } from "./rendererRecovery";

describe("createRendererRecovery", () => {
  it("brings the interface back after a crash", () => {
    expect(createRendererRecovery().shouldReload("crashed", 0)).toBe(true);
  });

  it("gives up when the interface keeps crashing, and tries again later", () => {
    const recovery = createRendererRecovery();

    expect(recovery.shouldReload("crashed", 0)).toBe(true);
    expect(recovery.shouldReload("oom", 5_000)).toBe(true);
    expect(recovery.shouldReload("crashed", 10_000)).toBe(false);
    expect(recovery.shouldReload("crashed", 120_000)).toBe(true);
  });

  it("leaves an ordinary exit alone", () => {
    expect(createRendererRecovery().shouldReload("clean-exit", 0)).toBe(false);
  });
});
