import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import os from "os";
import path from "path";
import { createHash } from "crypto";
import { pathToFileURL } from "url";
import fs from "fs-extra";

const hoisted = vi.hoisted(() => ({ root: "" }));

vi.mock("electron", () => ({
  app: {
    getPath: (key: string) => {
      const paths: Record<string, string> = {
        appData: "appdata",
        userData: "userdata",
        temp: "temp",
        home: "home",
        downloads: path.join("home", "Downloads"),
      };
      return path.join(hoisted.root, paths[key] ?? "other");
    },
    getAppPath: () => path.join(hoisted.root, "app"),
  },
}));

vi.mock("../windows/mainWindow", () => ({ mainWindow: null }));

import { Downloader } from "./downloader";
import { OPTIONAL_PROJECT_DOWNLOAD_OPTIONS } from "./downloaderPure";
import type { DownloadItem } from "@/types/Downloader";

function sha1(content: string): string {
  return createHash("sha1").update(content).digest("hex");
}

let dataRoot = "";
let modsPath = "";

beforeEach(async () => {
  hoisted.root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-presence-"));
  dataRoot = path.join(hoisted.root, "appdata", ".grubielauncher");
  modsPath = path.join(dataRoot, "minecraft", "versions", "Pack", "mods");
  await fs.ensureDir(modsPath);
});

afterEach(async () => {
  await fs.remove(hoisted.root);
});

async function localSource(name: string, content: string) {
  const source = path.join(dataRoot, "incoming", name);
  await fs.outputFile(source, content);
  return pathToFileURL(source).href;
}

async function item(
  name: string,
  content: string,
  options?: DownloadItem["options"],
): Promise<DownloadItem> {
  return {
    url: await localSource(name, content),
    destination: path.join(modsPath, name),
    group: "mods",
    sha1: sha1(content),
    size: content.length,
    ...(options ? { options } : {}),
  };
}

describe("Downloader presence check", () => {
  it("leaves an unchanged file of the expected size alone when it is trusted", async () => {
    const destination = path.join(modsPath, "kept.jar");
    await fs.writeFile(destination, "aaaa");

    await new Downloader(2).downloadFiles(
      [await item("kept.jar", "bbbb", { trustSize: true })],
      undefined,
      OPTIONAL_PROJECT_DOWNLOAD_OPTIONS,
    );

    await expect(fs.readFile(destination, "utf-8")).resolves.toBe("aaaa");
  });

  it("still restores a trusted file that went missing or changed size", async () => {
    const missing = path.join(modsPath, "missing.jar");
    const resized = path.join(modsPath, "resized.jar");
    await fs.writeFile(resized, "aa");

    await new Downloader(2).downloadFiles(
      [
        await item("missing.jar", "mmmm", { trustSize: true }),
        await item("resized.jar", "rrrr", { trustSize: true }),
      ],
      undefined,
      OPTIONAL_PROJECT_DOWNLOAD_OPTIONS,
    );

    await expect(fs.readFile(missing, "utf-8")).resolves.toBe("mmmm");
    await expect(fs.readFile(resized, "utf-8")).resolves.toBe("rrrr");
  });

  it("replaces a damaged file that is not trusted", async () => {
    const destination = path.join(modsPath, "checked.jar");
    await fs.writeFile(destination, "aaaa");

    await new Downloader(2).downloadFiles(
      [await item("checked.jar", "bbbb")],
      undefined,
      OPTIONAL_PROJECT_DOWNLOAD_OPTIONS,
    );

    await expect(fs.readFile(destination, "utf-8")).resolves.toBe("bbbb");
  });

  it("hashes trusted files anyway during an integrity check", async () => {
    const destination = path.join(modsPath, "integrity.jar");
    await fs.writeFile(destination, "aaaa");

    await new Downloader(2).downloadFiles(
      [await item("integrity.jar", "bbbb", { trustSize: true })],
      undefined,
      { ...OPTIONAL_PROJECT_DOWNLOAD_OPTIONS, verifyChecksums: true },
    );

    await expect(fs.readFile(destination, "utf-8")).resolves.toBe("bbbb");
  });

  it("notices a verified file that was later overwritten in place", async () => {
    const destination = path.join(modsPath, "edited.jar");
    const good = await item("edited.jar", "good");
    const downloader = new Downloader(2);

    await downloader.downloadFiles([good], undefined, OPTIONAL_PROJECT_DOWNLOAD_OPTIONS);
    await expect(fs.readFile(destination, "utf-8")).resolves.toBe("good");

    await fs.remove(destination);
    await fs.writeFile(destination, "evil");
    const future = new Date(Date.now() + 60_000);
    await fs.utimes(destination, future, future);

    await downloader.downloadFiles([good], undefined, OPTIONAL_PROJECT_DOWNLOAD_OPTIONS);

    await expect(fs.readFile(destination, "utf-8")).resolves.toBe("good");
  });

  it("reports an item outside the launcher folders once", async () => {
    const outside = path.join(hoisted.root, "outside", "mod.jar");

    const failures = await new Downloader(2).downloadFiles(
      [
        {
          url: await localSource("mod.jar", "data"),
          destination: outside,
          group: "mods",
          sha1: sha1("data"),
          size: 4,
        },
      ],
      undefined,
      OPTIONAL_PROJECT_DOWNLOAD_OPTIONS,
    );

    expect(failures?.failedItems).toBe(1);
    expect(failures?.failures.map((failure) => failure.error)).toEqual([
      "Invalid download item.",
    ]);
    await expect(fs.pathExists(outside)).resolves.toBe(false);
  });
});
