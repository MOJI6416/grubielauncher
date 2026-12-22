import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const electron = vi.hoisted(() => ({ openPath: vi.fn() }));
const journal = vi.hoisted(() => ({ warn: vi.fn(), failure: vi.fn() }));

vi.mock("electron", () => ({ shell: electron }));
vi.mock("../journal/journal", () => ({ journal }));

import { openPath } from "./openPath";

describe("openPath", () => {
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
  const setPlatform = (value: string) =>
    Object.defineProperty(process, "platform", { value });

  beforeEach(() => {
    vi.useFakeTimers();
    electron.openPath.mockReset();
    journal.warn.mockReset();
    setPlatform("linux");
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(process, "platform", platform);
  });

  it("does not wait on Linux until the opened program is closed", async () => {
    let close = (_answer: string) => {};
    electron.openPath.mockReturnValue(
      new Promise<string>((resolve) => {
        close = resolve;
      }),
    );

    const opened = openPath("/home/player/saves");
    await vi.advanceTimersByTimeAsync(2000);
    await expect(opened).resolves.toBe("");

    close("Failed to open path");
    await vi.advanceTimersByTimeAsync(0);
    expect(journal.warn).toHaveBeenCalledTimes(1);
  });

  it("reports a quick failure on Linux", async () => {
    electron.openPath.mockResolvedValue("Failed to open path");

    await expect(openPath("/home/player/saves")).resolves.toBe(
      "Failed to open path",
    );
    expect(vi.getTimerCount()).toBe(0);
  });

  it("waits for the answer on other systems", async () => {
    setPlatform("win32");
    electron.openPath.mockResolvedValue("");

    await expect(openPath("C:\\saves")).resolves.toBe("");
    expect(vi.getTimerCount()).toBe(0);
  });
});
