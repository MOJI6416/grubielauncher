import { afterEach, describe, expect, it } from "vitest";
import os from "os";
import path from "path";
import fs from "fs-extra";
import type { IVersionManifest } from "@/types/IVersionManifest";
import { foxLoaderRuntimeFiles } from "@/shared/foxLoader";
import {
  applyFoxLoaderLayer,
  assertFoxLoaderBuild,
  foxLoaderRuntimeDownloads,
  hasFoxLoaderLayer,
  missingFoxLoaderRuntime,
} from "./foxLoader";

const BUILD = {
  id: "2.0-alpha40",
  url: "https://github.com/Fox2Code/FoxLoader/releases/download/2.0-alpha40/foxloader-2.0-alpha40.jar",
};

function library(name: string) {
  return {
    name,
    downloads: { artifact: { path: name, url: "", sha1: "", size: 0 } },
  };
}

const BETA = {
  id: "b1.7.3",
  type: "old_beta",
  mainClass: "net.minecraft.launchwrapper.Launch",
  minecraftArguments:
    "${auth_player_name} ${auth_session} --gameDir ${game_directory} --assetsDir ${game_assets}",
  javaVersion: { component: "jre-legacy", majorVersion: 8 },
  downloads: {
    client: {
      url: "https://launcher.mojang.com/v1/objects/43db9b498cb67058d2e12d394e6507722e71bb45/client.jar",
      sha1: "43db9b498cb67058d2e12d394e6507722e71bb45",
      size: 1465375,
    },
  },
  libraries: [
    library("net.minecraft:launchwrapper:1.5"),
    library("net.sf.jopt-simple:jopt-simple:4.5"),
    library("org.ow2.asm:asm-all:4.1"),
    library("net.java.jinput:jinput:2.0.5"),
    library("org.lwjgl.lwjgl:lwjgl:2.9.0"),
  ],
} as unknown as IVersionManifest;

describe("applyFoxLoaderLayer", () => {
  it("swaps launchwrapper for FoxLoader and keeps LWJGL 2 and the game arguments", () => {
    const manifest = applyFoxLoaderLayer(BETA, BUILD);

    expect(manifest.id).toBe("2.0-alpha40");
    expect(manifest.mainClass).toBe("com.fox2code.foxloader.launcher.ClientMain");
    expect(manifest.minecraftArguments).toBe(BETA.minecraftArguments);
    expect(manifest.javaVersion.majorVersion).toBe(8);
    expect(manifest.downloads.client).toEqual({ url: BUILD.url, sha1: "", size: 0 });
    expect(manifest.libraries.map((entry) => entry.name)).toEqual([
      "net.java.jinput:jinput:2.0.5",
      "org.lwjgl.lwjgl:lwjgl:2.9.0",
    ]);
  });

  it("recognises its own layer only for the same FoxLoader build", () => {
    const manifest = applyFoxLoaderLayer(BETA, BUILD);

    expect(hasFoxLoaderLayer(manifest, "2.0-alpha40")).toBe(true);
    expect(hasFoxLoaderLayer(manifest, "2.0-alpha39")).toBe(false);
    expect(hasFoxLoaderLayer(BETA, "b1.7.3")).toBe(false);
    expect(hasFoxLoaderLayer(undefined, "2.0-alpha40")).toBe(false);
  });
});

describe("assertFoxLoaderBuild", () => {
  it("accepts a FoxLoader jar of the same version", () => {
    expect(assertFoxLoaderBuild(BUILD)).toBe(BUILD);
  });

  it("refuses a foreign jar or a jar of another version", () => {
    expect(() =>
      assertFoxLoaderBuild({ id: "2.0-alpha40", url: "https://example.com/foxloader.jar" }),
    ).toThrow(/untrusted FoxLoader/);
    expect(() =>
      assertFoxLoaderBuild({ id: "2.0-alpha39", url: BUILD.url }),
    ).toThrow(/untrusted FoxLoader/);
  });
});

const LIBRARIES = path.join(os.tmpdir(), "grubie", "minecraft", "libraries");

function foxLoaderLibrariesRoot(lwjglJar: string): string {
  const jar = lwjglJar.split(path.sep).join("/");
  return jar.substring(0, jar.indexOf("org/lwjgl/"));
}

describe("foxLoaderRuntimeDownloads", () => {
  it("puts every FoxLoader 2.0-alpha40 file under the libraries folder FoxLoader reads", () => {
    const items = foxLoaderRuntimeDownloads(
      LIBRARIES,
      foxLoaderRuntimeFiles("2.0-alpha40"),
    );

    expect(items).toHaveLength(foxLoaderRuntimeFiles("2.0-alpha40").length);
    expect(items.map((item) => item.destination)).toContain(
      path.join(LIBRARIES, "net", "silveros", "reindev-slim", "2.9_03", "reindev-slim-2.9_03.jar"),
    );
    expect(items.map((item) => item.destination)).toContain(
      path.join(
        LIBRARIES,
        "net",
        "fabricmc",
        "sponge-mixin",
        "0.17.5+mixin.0.8.7",
        "sponge-mixin-0.17.5+mixin.0.8.7.jar",
      ),
    );
    for (const item of items) {
      expect(item.destination.startsWith(LIBRARIES + path.sep)).toBe(true);
      expect(item.checksumType).toBe("sha256");
      expect(item.checksum).toMatch(/^[0-9a-f]{64}$/);
      expect(item.size).toBeGreaterThan(0);
      expect(item.group).toBe("libraries");
    }
  });

  it("uses the folder FoxLoader derives from the LWJGL jar on the class path", () => {
    const lwjgl = path.join(LIBRARIES, "org", "lwjgl", "lwjgl", "lwjgl", "2.9.0", "lwjgl-2.9.0.jar");

    expect(foxLoaderLibrariesRoot(lwjgl)).toBe(
      `${LIBRARIES.split(path.sep).join("/")}/`,
    );
  });

  it("adds nothing for a FoxLoader version without a table", () => {
    expect(foxLoaderRuntimeDownloads(LIBRARIES, foxLoaderRuntimeFiles("2.0-alpha39"))).toEqual([]);
  });
});

describe("missingFoxLoaderRuntime", () => {
  let root = "";

  afterEach(async () => {
    if (root) await fs.remove(root);
    root = "";
  });

  it("asks only for files that are absent or cut short", async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "foxloader-runtime-"));
    const libraries = path.join(root, "libraries");
    const files = [
      { name: "com.fox2code:ReBuild:1.1.0", url: "https://cdn.fox2code.com/maven/x.jar", sha256: "0".repeat(64), size: 4 },
      { name: "com.fox2code:FoxFlexVer:1.1.0", url: "https://cdn.fox2code.com/maven/y.jar", sha256: "0".repeat(64), size: 4 },
      { name: "com.fox2code.FoxEvents:core:1.3.1", url: "https://cdn.fox2code.com/maven/z.jar", sha256: "0".repeat(64), size: 4 },
    ];
    const items = foxLoaderRuntimeDownloads(libraries, files);
    await fs.outputFile(items[0].destination, "full");
    await fs.outputFile(items[1].destination, "cut");

    const missing = await missingFoxLoaderRuntime(items);

    expect(missing.map((item) => item.destination)).toEqual([
      items[1].destination,
      items[2].destination,
    ]);
  });
});
