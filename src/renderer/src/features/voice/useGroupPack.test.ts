import { describe, expect, it, vi } from "vitest";
import type { IModpack } from "@/types/Backend";

vi.hoisted(() => {
  (globalThis as any).window = { api: {} };
});

import { groupPackState } from "./useGroupPack";

describe("groupPackState", () => {
  it("tells a removed build from one that did not load", () => {
    expect(groupPackState({ status: "not_found", data: null })).toEqual({
      status: "gone",
    });
    expect(groupPackState({ status: "error", data: null })).toEqual({
      status: "failed",
    });
    expect(groupPackState(undefined)).toEqual({ status: "failed" });
  });

  it("hands over a loaded build", () => {
    const manifest = { conf: { name: "Pack" } } as IModpack;
    expect(groupPackState({ status: "success", data: manifest })).toEqual({
      status: "ready",
      manifest,
    });
  });
});
