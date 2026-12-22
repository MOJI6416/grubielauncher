import { beforeEach, describe, expect, it, vi } from "vitest";

const rimraf = vi.hoisted(() => vi.fn(async (_path: string) => true));

vi.hoisted(() => {
  vi.stubGlobal("window", {
    api: {
      path: { join: async (...parts: string[]) => parts.join("/") },
      fs: { rimraf },
    },
  });
});

import { clearLauncherTemp, withLauncherTemp } from "./launcherTemp";

describe("launcher temp folder", () => {
  beforeEach(() => rimraf.mockClear());

  it("is cleared at once when nobody uses it", async () => {
    await clearLauncherTemp("root");
    expect(rimraf).toHaveBeenCalledWith("root/temp");
  });

  it("stays until the last install that reads it ends", async () => {
    let finishFirst = () => {};
    let finishSecond = () => {};
    const first = withLauncherTemp(
      () => new Promise<void>((resolve) => (finishFirst = resolve)),
    );
    const second = withLauncherTemp(
      () => new Promise<void>((resolve) => (finishSecond = resolve)),
    );

    await clearLauncherTemp("root");
    expect(rimraf).not.toHaveBeenCalled();

    finishFirst();
    await first;
    expect(rimraf).not.toHaveBeenCalled();

    await clearLauncherTemp("root");
    expect(rimraf).not.toHaveBeenCalled();

    finishSecond();
    await second;
    await clearLauncherTemp("root");
    expect(rimraf).toHaveBeenCalledTimes(1);
  });

  it("is free again after a failed install", async () => {
    await expect(
      withLauncherTemp(async () => {
        throw new Error("failed");
      }),
    ).rejects.toThrow("failed");
    await clearLauncherTemp("root");
    expect(rimraf).toHaveBeenCalledTimes(1);
  });
});
