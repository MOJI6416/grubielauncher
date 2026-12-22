import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import os from "os";
import path from "path";
import fs from "fs-extra";
import type { ChildProcessWithoutNullStreams } from "child_process";

const hoisted = vi.hoisted(() => ({
  appData: "",
  offline: false,
  downloads: [] as string[],
}));

vi.mock("electron", () => ({
  app: { getPath: () => hoisted.appData },
  shell: { trashItem: async () => undefined },
}));

vi.mock("../windows/mainWindow", () => ({
  mainWindow: {
    isDestroyed: () => false,
    webContents: { isDestroyed: () => false, send: () => undefined },
  },
  createWindow: () => null,
}));

vi.mock("../utilities/downloader", async () => {
  const { default: files } = await import("fs-extra");
  return {
    waitWhileDownloadsPaused: async () => {},
    Downloader: class {
      public versionName = "";
      public onInfo: unknown = null;
      async downloadFiles(items: { destination: string }[]) {
        for (const { destination } of items) {
          if (hoisted.offline || (await files.pathExists(destination))) continue;
          hoisted.downloads.push(destination);
          await files.outputFile(destination, "jar");
        }
        return null;
      }
      cancelDownload() {
        return undefined;
      }
    },
  };
});

import { Mods } from "./Mods";
import { gameProcesses } from "../utilities/runtime";
import { IVersionConf } from "@/types/IVersion";
import { ProjectType } from "@/types/ModManager";
import { TSettings } from "@/types/Settings";

const settings = { downloadLimit: 6, lang: "en" } as unknown as TSettings;
const GAME_KEY = "removed-by-hand-stand";

let root = "";
let versionPath = "";

function project(filename: string, projectType = ProjectType.MOD) {
  return {
    title: filename,
    id: filename,
    provider: "modrinth",
    projectType,
    version: {
      id: "1",
      dependencies: [],
      files: [
        {
          filename,
          url: `https://example.invalid/${filename}`,
          sha1: "",
          size: 0,
          isServer: true,
        },
      ],
    },
  };
}

function modsOf(...projects: unknown[]) {
  return new Mods(settings, {
    name: "HandStand",
    version: { id: "1.20.1", url: "", type: "release" },
    loader: { name: "fabric", mods: projects },
  } as unknown as IVersionConf);
}

function inFolder(name: string, folder = "mods") {
  return path.join(versionPath, folder, name);
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "gl-by-hand-"));
  hoisted.appData = root;
  hoisted.offline = false;
  hoisted.downloads.length = 0;
  versionPath = path.join(
    root,
    ".grubielauncher",
    "minecraft",
    "versions",
    "HandStand",
  );
  await fs.ensureDir(path.join(versionPath, "mods"));
});

afterEach(async () => {
  gameProcesses.delete(GAME_KEY);
  await fs.remove(root).catch(() => {});
});

describe("files the player deleted from the folder", () => {
  it("stay deleted when another mod is installed", async () => {
    await modsOf(project("a.jar")).check();
    await fs.remove(inFolder("a.jar"));

    await modsOf(project("a.jar"), project("b.jar")).check({
      changedFiles: ["b.jar"],
    });
    await modsOf(project("a.jar"), project("b.jar"), project("c.jar")).check({
      changedFiles: ["c.jar"],
    });

    expect(await fs.pathExists(inFolder("a.jar"))).toBe(false);
    expect(await fs.pathExists(inFolder("b.jar"))).toBe(true);
    expect(await fs.pathExists(inFolder("c.jar"))).toBe(true);
  });

  it("come back when the player asks for them", async () => {
    await modsOf(project("a.jar")).check();
    await fs.remove(inFolder("a.jar"));

    await modsOf(project("a.jar")).check({ changedFiles: ["a.jar"] });

    expect(await fs.pathExists(inFolder("a.jar"))).toBe(true);
  });

  it("come back on a full check of the instance", async () => {
    await modsOf(project("a.jar")).check();
    await fs.remove(inFolder("a.jar"));

    await modsOf(project("a.jar")).check({ operation: "integrity" });

    expect(await fs.pathExists(inFolder("a.jar"))).toBe(true);
  });

  it("are told apart from files that never arrived", async () => {
    hoisted.offline = true;
    await modsOf(project("a.jar")).check({ changedFiles: ["a.jar"] });
    expect(await fs.pathExists(inFolder("a.jar"))).toBe(false);

    hoisted.offline = false;
    await modsOf(project("a.jar"), project("b.jar")).check({
      changedFiles: ["b.jar"],
    });

    expect(await fs.pathExists(inFolder("a.jar"))).toBe(true);
  });

  it("leave a disabled mod disabled", async () => {
    await modsOf(project("a.jar")).check();
    await fs.move(inFolder("a.jar"), inFolder("a.jar.disabled"));
    hoisted.downloads.length = 0;

    await modsOf(project("a.jar"), project("b.jar")).check({
      changedFiles: ["b.jar"],
    });

    expect(hoisted.downloads).toEqual([inFolder("b.jar")]);
    expect(await fs.pathExists(inFolder("a.jar.disabled"))).toBe(true);
  });

  it("stay deleted while the game is running", async () => {
    const pack = project("old.zip", ProjectType.RESOURCEPACK);
    await modsOf(pack).check();
    await fs.remove(inFolder("old.zip", "resourcepacks"));
    gameProcesses.set(GAME_KEY, {
      process: { exitCode: null } as unknown as ChildProcessWithoutNullStreams,
      versionName: "HandStand",
      instance: 1,
      versionPath,
      serverPort: null,
      accessToken: "",
    });

    await modsOf(pack, project("new.zip", ProjectType.RESOURCEPACK)).check({
      changedFiles: ["new.zip"],
    });

    expect(await fs.pathExists(inFolder("old.zip", "resourcepacks"))).toBe(false);
    expect(await fs.pathExists(inFolder("new.zip", "resourcepacks"))).toBe(true);
  });
});
