import { beforeEach, describe, expect, it, vi } from "vitest";

vi.stubGlobal("window", { api: {} });

const { forgetUpdateCache, needsCheck, rememberState } =
  await import("./useUpdateCheck");

describe("update check cache", () => {
  beforeEach(() => forgetUpdateCache());

  it("asks again about mods that could not be checked", () => {
    rememberState("a", { status: "unknown", latest: null }, 0);

    expect(needsCheck("a", 1_000)).toBe(false);
    expect(needsCheck("a", 60_000)).toBe(true);
  });

  it("keeps a real answer", () => {
    expect(needsCheck("a", 0)).toBe(true);
    rememberState("a", { status: "current", latest: null }, 0);
    expect(needsCheck("a", 3_600_000)).toBe(false);
  });
});
