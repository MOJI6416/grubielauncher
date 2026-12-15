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

import { Downloader } from "../utilities/downloader";
import { blessUserSelectedPath } from "../utilities/safePath";
import { foxLoaderRuntimeDownloads } from "./foxLoader";

function sha256(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

async function servedFile(name: string, content: string, sha = sha256(content)) {
  const source = path.join(hoisted.root, "upstream", `${name.replace(/:/g, "-")}.jar`);
  await fs.outputFile(source, content);
  blessUserSelectedPath(source, "file", "read");
  return { name, url: pathToFileURL(source).href, sha256: sha, size: content.length };
}

let libraries = "";

beforeEach(async () => {
  hoisted.root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-foxloader-"));
  libraries = path.join(hoisted.root, "appdata", ".grubielauncher", "minecraft", "libraries");
  await fs.ensureDir(libraries);
});

afterEach(async () => {
  await fs.remove(hoisted.root);
});

describe("installing the FoxLoader runtime", () => {
  it("leaves each file where FoxLoader's DependencyHelper looks before it goes online", async () => {
    const files = [
      await servedFile("com.fox2code:ReBuild:1.1.0", "rebuild-bytes"),
      await servedFile("net.silveros:reindev-slim:2.9_03", "reindev-bytes"),
    ];

    await new Downloader(2).downloadFiles(foxLoaderRuntimeDownloads(libraries, files));

    const rebuild = path.join(libraries, "com", "fox2code", "ReBuild", "1.1.0", "ReBuild-1.1.0.jar");
    const reindev = path.join(
      libraries,
      "net",
      "silveros",
      "reindev-slim",
      "2.9_03",
      "reindev-slim-2.9_03.jar",
    );
    expect(await fs.readFile(rebuild, "utf-8")).toBe("rebuild-bytes");
    expect(await fs.readFile(reindev, "utf-8")).toBe("reindev-bytes");
  });

  it("refuses a file whose sha256 FoxLoader would reject, instead of leaving it in place", async () => {
    const files = [await servedFile("com.fox2code:FoxFlexVer:1.1.0", "tampered", sha256("original"))];

    const failures = await new Downloader(2).downloadFiles(
      foxLoaderRuntimeDownloads(libraries, files),
      undefined,
      { throwOnFailure: false },
    );

    expect(failures?.failures[0]?.error).toContain("Checksum mismatch");

    expect(
      await fs.pathExists(
        path.join(libraries, "com", "fox2code", "FoxFlexVer", "1.1.0", "FoxFlexVer-1.1.0.jar"),
      ),
    ).toBe(false);
  });
});
