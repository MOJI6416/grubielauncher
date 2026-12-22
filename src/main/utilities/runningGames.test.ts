import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs-extra";
import path from "path";

const hoisted = vi.hoisted(() => {
  const root = process.env.TEMP || process.env.TMPDIR || "/tmp";
  return { base: `${root}/grubie-running-games-${process.pid}-${Date.now()}` };
});

vi.mock("electron", () => ({ app: { getPath: () => hoisted.base } }));
vi.mock("./dataRoot", () => ({ getDataRoot: () => hoisted.base }));

import { gameRuntime } from "./runtime";
import { adoptRunningGames, forgetGame, rememberGame } from "./runningGames";

const store = path.join(hoisted.base, "running-games.json");
const realPlatform = process.platform;
const versionPath = "/home/steve/versions/Pack";
const game = {
  pid: 4242,
  versionName: "Pack",
  versionPath,
  instance: 0,
  startedAt: 100,
};

function usePlatform(value: string) {
  Object.defineProperty(process, "platform", { value });
}

beforeEach(async () => {
  usePlatform("linux");
  await fs.emptyDir(hoisted.base);
});

afterEach(() => {
  vi.useRealTimers();
  gameRuntime.processes.clear();
  usePlatform(realPlatform);
});

afterAll(async () => {
  await fs.remove(hoisted.base).catch(() => undefined);
});

describe("games that outlive the launcher", () => {
  it("counts a surviving game as running until it closes", async () => {
    await rememberGame(game);
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });

    let alive = true;
    const onClosed = vi.fn();
    const adopted = await adoptRunningGames(onClosed, {
      isAlive: () => alive,
      commandLine: async () => `java --gameDir ${versionPath}`,
    });

    expect(adopted).toHaveLength(1);
    expect(gameRuntime.isInstanceBusy("Pack", 0)).toBe(true);

    alive = false;
    vi.advanceTimersByTime(1000);

    expect(onClosed).toHaveBeenCalledOnce();
    expect(gameRuntime.isInstanceBusy("Pack", 0)).toBe(false);
  });

  it("does not take another program with the same number for the game", async () => {
    await rememberGame(game);

    const adopted = await adoptRunningGames(vi.fn(), {
      isAlive: () => true,
      commandLine: async () => "/usr/bin/firefox",
    });

    expect(adopted).toEqual([]);
    expect(gameRuntime.processes.size).toBe(0);
    expect(await fs.pathExists(store)).toBe(false);
  });

  it("forgets a game that closed while the launcher was open", async () => {
    await rememberGame(game);
    await rememberGame({ ...game, pid: 4343, instance: 1 });
    await forgetGame(4242);

    expect(await fs.readJSON(store)).toMatchObject([{ pid: 4343 }]);
  });

  it("remembers nothing on Windows, where the game closes with the launcher", async () => {
    usePlatform("win32");
    await rememberGame(game);

    expect(await fs.pathExists(store)).toBe(false);
  });
});
