import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const axios = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("axios", () => ({ default: axios }));

import { getMojangReachable, setMojangReachable } from "./mirrorState";

const RECHECK_MS = 2 * 60 * 1000;

describe("getMojangReachable", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    axios.get.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("notices that Mojang answers again", async () => {
    setMojangReachable(false);
    axios.get.mockResolvedValue({ data: null });

    expect(getMojangReachable()).toBe(false);
    expect(axios.get).not.toHaveBeenCalled();

    vi.advanceTimersByTime(RECHECK_MS);
    expect(getMojangReachable()).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(getMojangReachable()).toBe(true);
  });

  it("asks once for many downloads and again only after a pause", async () => {
    setMojangReachable(false);
    axios.get.mockRejectedValue(new Error("timeout"));
    vi.advanceTimersByTime(RECHECK_MS);

    for (let index = 0; index < 50; index += 1) getMojangReachable();
    await vi.advanceTimersByTimeAsync(0);
    expect(getMojangReachable()).toBe(false);
    expect(axios.get).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(RECHECK_MS);
    getMojangReachable();
    expect(axios.get).toHaveBeenCalledTimes(2);
  });

  it("leaves a reachable Mojang alone", () => {
    setMojangReachable(true);
    vi.advanceTimersByTime(RECHECK_MS * 10);

    expect(getMojangReachable()).toBe(true);
    expect(axios.get).not.toHaveBeenCalled();
  });
});
