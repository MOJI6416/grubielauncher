import path from "path";
import { beforeEach, describe, expect, it } from "vitest";
import { gameProcesses } from "./runtime";
import {
  claimWorldsForLaunch,
  isGameUsingWorlds,
  runWorldWork,
} from "./worldWork";

const versionPath = path.resolve("versions", "Pack");

function deferred() {
  let resolve = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

beforeEach(() => gameProcesses.clear());

describe("world work and game launches", () => {
  it("refuses a launch until the world work is over", async () => {
    const gate = deferred();
    const work = runWorldWork(versionPath, "refused", async () => {
      await gate.promise;
      return "done";
    });

    expect(await claimWorldsForLaunch(versionPath)).toBeNull();
    expect(
      await claimWorldsForLaunch(path.resolve("versions", "Other")),
    ).not.toBeNull();

    gate.resolve();
    expect(await work).toBe("done");

    const release = await claimWorldsForLaunch(versionPath);
    expect(release).not.toBeNull();
    release?.();
  });

  it("refuses world work while the game is starting", async () => {
    const release = await claimWorldsForLaunch(versionPath);
    expect(isGameUsingWorlds(versionPath)).toBe(true);
    expect(await runWorldWork(versionPath, "refused", async () => "done")).toBe(
      "refused",
    );

    release?.();
    release?.();
    expect(isGameUsingWorlds(versionPath)).toBe(false);
    expect(await runWorldWork(versionPath, "refused", async () => "done")).toBe(
      "done",
    );
  });

  it("refuses world work while the game is running", async () => {
    gameProcesses.set("Pack-0", {
      process: { exitCode: null } as never,
      versionName: "Pack",
      instance: 0,
      versionPath,
      serverPort: null,
      accessToken: "",
    });

    expect(await runWorldWork(versionPath, "refused", async () => "done")).toBe(
      "refused",
    );
  });

  it("stops an automatic backup for a launch and waits for it", async () => {
    const events: string[] = [];
    const work = runWorldWork(
      versionPath,
      "refused",
      (signal) =>
        new Promise<string>((resolve) => {
          signal.addEventListener("abort", () => {
            setTimeout(() => {
              events.push("stopped");
              resolve("stopped");
            }, 5);
          });
        }),
      { yieldsToLaunch: true },
    );

    const release = await claimWorldsForLaunch(versionPath);
    events.push("launch");
    release?.();

    expect(await work).toBe("stopped");
    expect(events).toEqual(["stopped", "launch"]);
  });

  it("lets go of the worlds when the work fails", async () => {
    await expect(
      runWorldWork(versionPath, "refused", async () => {
        throw new Error("disk");
      }),
    ).rejects.toThrow("disk");

    const release = await claimWorldsForLaunch(versionPath);
    expect(release).not.toBeNull();
    release?.();
  });
});
