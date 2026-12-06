import os from "os";
import path from "path";
import fs from "fs-extra";
import { TestZip } from "./testZip";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HashAlgo } from "@/types/CurseForge";
import { ProjectType, Provider } from "@/types/ModManager";

vi.mock("electron", () => ({
  app: {
    getPath: vi.fn(() => process.env.TEMP || "C:\\Temp"),
  },
}));

vi.mock("../services/CurseForge", () => ({
  CurseForge: {
    getMods: vi.fn(),
    getFiles: vi.fn(),
    getFile: vi.fn(),
  },
}));

vi.mock("../services/Modrinth", () => ({
  Modrinth: {
    getProjects: vi.fn(),
  },
}));

import { CurseForge } from "../services/CurseForge";
import { Modrinth } from "../services/Modrinth";
import { VersionsService } from "../services/Versions";
import {
  buildForgeCdnUrls,
  cacheModIcon,
  migrateInlineModIcons,
  cfModToProject,
  cfModpackToModpack,
  checkLocalMod,
  checkModpack,
  classIdToProjectType,
  compareMods,
  computeServerModExclusions,
  getModDescriptor,
  getModEnvironment,
  modrinthRunsOnClient,
  mrProjectToProject,
  mrVersionToVersion,
  sortVersionsByDate,
} from "./modManager";

describe("buildForgeCdnUrls", () => {
  it("splits the file id into the forgecdn path segments", () => {
    expect(buildForgeCdnUrls(8273779, "mod.jar")).toEqual([
      "https://edge.forgecdn.net/files/8273/779/mod.jar",
      "https://mediafilez.forgecdn.net/files/8273/779/mod.jar",
    ]);
  });

  it("does not zero-pad the sub-directory", () => {
    expect(buildForgeCdnUrls(3000005, "a.jar")[0]).toBe(
      "https://edge.forgecdn.net/files/3000/5/a.jar",
    );
  });

  it("encodes spaces in the file name", () => {
    expect(buildForgeCdnUrls(5118388, "my mod.jar")[0]).toBe(
      "https://edge.forgecdn.net/files/5118/388/my%20mod.jar",
    );
  });

  it("returns nothing for an invalid file id", () => {
    expect(buildForgeCdnUrls(0, "mod.jar")).toEqual([]);
    expect(buildForgeCdnUrls(NaN, "mod.jar")).toEqual([]);
  });

  it("encodes characters that would otherwise truncate the url", () => {
    expect(buildForgeCdnUrls(5118388, "mod#1?beta.jar")[0]).toBe(
      "https://edge.forgecdn.net/files/5118/388/mod%231%3Fbeta.jar",
    );
    expect(buildForgeCdnUrls(5118388, "mod+extra.jar")[0]).toBe(
      "https://edge.forgecdn.net/files/5118/388/mod%2Bextra.jar",
    );
  });
});

const mockedCurseForge = vi.mocked(CurseForge);
const mockedModrinth = vi.mocked(Modrinth);
const tempRoots: string[] = [];

async function makeTempRoot() {
  const tempRoot = await fs.mkdtemp(
    path.join(os.tmpdir(), "grubie-modpack-test-"),
  );
  tempRoots.push(tempRoot);
  return tempRoot;
}

function writeJar(dir: string, name: string, entries: Record<string, string>) {
  const archive = new TestZip();
  for (const [entryName, content] of Object.entries(entries)) {
    archive.addFile(entryName, Buffer.from(content));
  }
  const jarPath = path.join(dir, name);
  archive.writeZip(jarPath);
  return jarPath;
}

afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map((tempRoot) => fs.remove(tempRoot)));
});

function createManifest(overrides: Record<string, unknown> = {}) {
  return {
    minecraft: {
      version: "1.20.1",
      modLoaders: [{ id: "forge-47.2.20", primary: true }],
    },
    manifestType: "minecraftModpack",
    manifestVersion: 1,
    name: "CurseForge pack",
    version: "1.0.0",
    author: "Tester",
    files: [{ projectID: 100, fileID: 200, required: true }],
    ...overrides,
  } as any;
}

function createMod(overrides: Record<string, unknown> = {}) {
  return {
    id: 100,
    name: "Required mod",
    summary: "Required mod summary",
    classId: 6,
    links: {
      websiteUrl: "https://www.curseforge.com/minecraft/mc-mods/required-mod",
    },
    logo: { url: "https://cdn.example/icon.png" },
    screenshots: [],
    latestFilesIndexes: [
      {
        gameVersion: "1.20.1",
        fileId: 999,
        filename: "latest-compatible.jar",
        modLoader: 1,
      },
    ],
    ...overrides,
  } as any;
}

function createFile(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    fileName: `file-${id}.jar`,
    fileLength: 1234,
    downloadUrl: `https://cdn.example/file-${id}.jar`,
    hashes: [{ algo: HashAlgo.Sha1, value: `sha1-${id}` }],
    isServerPack: false,
    ...overrides,
  } as any;
}

describe("modrinthRunsOnClient", () => {
  it("keeps server_only world generation on the client for singleplayer", () => {
    expect(
      modrinthRunsOnClient({
        client_side: "unsupported",
        environment: ["server_only"],
      }),
    ).toBe(true);
  });

  it("leaves only dedicated-server mods off the client", () => {
    expect(
      modrinthRunsOnClient({
        client_side: "unsupported",
        environment: ["dedicated_server_only"],
      }),
    ).toBe(false);
    expect(
      modrinthRunsOnClient({
        client_side: "unsupported",
        environment: "dedicated_server_only",
      }),
    ).toBe(false);
  });

  it("falls back to client_side when Modrinth sends no environment", () => {
    expect(modrinthRunsOnClient({ client_side: "unsupported" })).toBe(false);
    expect(modrinthRunsOnClient({ client_side: "optional" })).toBe(true);
    expect(modrinthRunsOnClient(undefined)).toBe(true);
  });
});

describe("sortVersionsByDate", () => {
  const version = (id: string, datePublished?: string) =>
    ({
      id,
      name: id,
      dependencies: [],
      downloads: 0,
      files: [],
      datePublished,
    }) as any;

  it("puts the newest published version first", () => {
    const sorted = sortVersionsByDate([
      version("old", "2024-01-01T00:00:00Z"),
      version("new", "2025-06-01T00:00:00Z"),
      version("middle", "2024-09-01T00:00:00Z"),
    ]);

    expect(sorted.map((v) => v.id)).toEqual(["new", "middle", "old"]);
  });

  it("keeps the provider order for versions without a date", () => {
    const sorted = sortVersionsByDate([
      version("a"),
      version("b"),
      version("c"),
    ]);

    expect(sorted.map((v) => v.id)).toEqual(["a", "b", "c"]);
  });

  it("keeps dated versions ahead of undated ones", () => {
    const sorted = sortVersionsByDate([
      version("undated"),
      version("dated", "2024-01-01T00:00:00Z"),
    ]);

    expect(sorted.map((v) => v.id)).toEqual(["dated", "undated"]);
  });
});

describe("mrVersionToVersion", () => {
  it("keeps only the primary jar of a Fugue release", () => {
    const file = (filename: string, primary: boolean) => ({
      filename,
      primary,
      size: 1,
      url: `https://cdn.modrinth.com/data/vylTACsh/versions/x/${encodeURIComponent(filename)}`,
      hashes: { sha1: `sha-${filename}` },
    });

    const version = mrVersionToVersion(
      {
        id: "x",
        version_number: "0.25.5",
        name: "0.25.5",
        dependencies: [],
        downloads: 0,
        version_type: "release",
        date_published: "2026-10-16T22:11:56Z",
        game_versions: ["1.12.2"],
        loaders: ["forge"],
        files: [
          file("+Fugue-0.25.5.jar", true),
          file("+Fugue-0.25.5-dev.jar", false),
          file("+Fugue-0.25.5-sources.jar", false),
        ],
      } as any,
      true,
      ProjectType.MOD,
    );

    expect(version.files.map((item) => item.filename)).toEqual([
      "+Fugue-0.25.5.jar",
    ]);
    expect(version.files[0].sha1).toBe("sha-+Fugue-0.25.5.jar");
  });
});

describe("cfModpackToModpack", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedCurseForge.getMods.mockResolvedValue([createMod()]);
    mockedCurseForge.getFiles.mockResolvedValue([createFile(200)]);
    mockedCurseForge.getFile.mockResolvedValue(null as any);
  });

  it("keeps CurseForge loader version from the manifest", async () => {
    const result = await cfModpackToModpack(createManifest());

    expect(result.loader).toBe("forge");
    expect(result.loaderVersion).toBe("47.2.20");
  });

  it("uses exact manifest fileID from bulk CurseForge response", async () => {
    mockedCurseForge.getFiles.mockResolvedValue([
      createFile(999, { fileName: "latest-compatible.jar" }),
      createFile(200, { fileName: "manifest-file.jar" }),
    ]);

    const result = await cfModpackToModpack(createManifest());

    expect(result.mods).toHaveLength(1);
    expect(result.mods[0]).toMatchObject({
      provider: Provider.CURSEFORGE,
      projectType: ProjectType.MOD,
      version: {
        id: "200",
        files: [
          expect.objectContaining({
            filename: "manifest-file.jar",
            url: "https://cdn.example/file-200.jar",
            sha1: "sha1-200",
          }),
        ],
      },
    });
  });

  it("fetches exact manifest fileID when the bulk response does not include it", async () => {
    mockedCurseForge.getFiles.mockResolvedValue([]);
    mockedCurseForge.getFile.mockResolvedValue(
      createFile(200, { fileName: "fetched-exact.jar" }),
    );

    const result = await cfModpackToModpack(createManifest());

    expect(mockedCurseForge.getFile).toHaveBeenCalledWith(100, 200);
    expect(result.mods[0].version?.id).toBe("200");
    expect(result.mods[0].version?.files[0].filename).toBe("fetched-exact.jar");
  });

  it("does not fallback to latest compatible file when exact fileID is unavailable", async () => {
    mockedCurseForge.getFiles.mockResolvedValue([]);
    mockedCurseForge.getFile.mockResolvedValue(null as any);

    await expect(cfModpackToModpack(createManifest())).rejects.toThrow(
      "CurseForge file 200 for project 100 was not found.",
    );
  });

  it("installs optional CurseForge files turned off instead of skipping them", async () => {
    mockedCurseForge.getMods.mockResolvedValue([
      createMod({ id: 100, name: "Optional mod" }),
      createMod({ id: 101, name: "Required mod" }),
    ]);
    mockedCurseForge.getFiles.mockResolvedValue([
      createFile(200, { fileName: "optional.jar" }),
      createFile(201, { fileName: "required.jar" }),
    ]);

    const result = await cfModpackToModpack(
      createManifest({
        files: [
          { projectID: 100, fileID: 200, required: false },
          { projectID: 101, fileID: 201, required: true },
        ],
      }),
    );

    expect(mockedCurseForge.getMods).toHaveBeenCalledWith([100, 101]);
    expect(result.mods.map((mod) => mod.id)).toEqual(["100", "101"]);
    expect(result.mods[0].version?.files[0].disabled).toBe(true);
    expect(result.mods[1].version?.files[0].disabled).toBeUndefined();
    expect(result.optional).toEqual(["curseforge:100"]);
  });
});

describe("compareMods", () => {
  it("ignores plugins because plugins are not published with modpacks", () => {
    const sharedMod = {
      id: "mod-a",
      title: "Mod A",
      provider: Provider.MODRINTH,
      projectType: ProjectType.MOD,
      version: {
        id: "version-a",
        dependencies: [],
        files: [{ filename: "mod-a.jar", sha1: "sha1-a", size: 100 }],
      },
    } as any;
    const localPlugin = {
      id: "plugin-a",
      title: "Plugin A",
      provider: Provider.LOCAL,
      projectType: ProjectType.PLUGIN,
      version: {
        id: "local",
        dependencies: [],
        files: [{ filename: "plugin-a.jar", sha1: "sha1-plugin", size: 10 }],
      },
    } as any;

    expect(compareMods([sharedMod, localPlugin], [sharedMod])).toBe(true);
  });

  it("treats turning a mod off as a change worth saving", () => {
    const enabled = {
      id: "mod-a",
      title: "Mod A",
      provider: Provider.MODRINTH,
      projectType: ProjectType.MOD,
      version: {
        id: "version-a",
        dependencies: [],
        files: [{ filename: "mod-a.jar", sha1: "sha1-a", size: 100 }],
      },
    } as any;
    const disabled = {
      ...enabled,
      version: {
        ...enabled.version,
        files: [
          { filename: "mod-a.jar", sha1: "sha1-a", size: 100, disabled: true },
        ],
      },
    } as any;

    expect(compareMods([enabled], [disabled])).toBe(false);
    expect(compareMods([disabled], [disabled])).toBe(true);
  });

  it("treats pinning a version as a change worth saving", () => {
    const mod = {
      id: "mod-a",
      title: "Mod A",
      provider: Provider.MODRINTH,
      projectType: ProjectType.MOD,
      version: {
        id: "version-a",
        dependencies: [],
        files: [{ filename: "mod-a.jar", sha1: "sha1-a", size: 100 }],
      },
    } as any;

    expect(compareMods([mod], [{ ...mod, pinned: true }])).toBe(false);
    expect(compareMods([{ ...mod, pinned: true }], [{ ...mod, pinned: true }])).toBe(
      true,
    );
  });
});

describe("checkModpack Prism/MultiMC imports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedCurseForge.getMods.mockResolvedValue([]);
    mockedCurseForge.getFiles.mockResolvedValue([]);
    mockedCurseForge.getFile.mockResolvedValue(null as any);
    mockedModrinth.getProjects.mockResolvedValue([]);
  });

  async function createPrismInstance(
    instanceRoot: string,
    name = "Prism Pack",
  ) {
    await fs.outputJSON(path.join(instanceRoot, "mmc-pack.json"), {
      components: [
        { uid: "net.minecraft", version: "1.20.1" },
        { uid: "net.minecraftforge", version: "47.2.20" },
      ],
    });
    await fs.writeFile(
      path.join(instanceRoot, "instance.cfg"),
      `name=${name}\n`,
    );
    await fs.outputFile(
      path.join(instanceRoot, ".minecraft", "mods", "example.jar"),
      "local mod",
    );
    await fs.outputFile(
      path.join(instanceRoot, ".minecraft", "config", "example.toml"),
      "enabled=true",
    );
  }

  it("imports Prism/MultiMC metadata and local files", async () => {
    const instanceRoot = await makeTempRoot();
    await createPrismInstance(instanceRoot);

    const result = await checkModpack(instanceRoot);

    expect(result).toMatchObject({
      name: "Prism Pack",
      version: "1.20.1",
      loader: "forge",
      loaderVersion: "47.2.20",
      folderPath: instanceRoot,
    });
    expect(result?.mods).toHaveLength(1);
    expect(result?.mods[0]).toMatchObject({
      provider: Provider.LOCAL,
      projectType: ProjectType.MOD,
      title: "example.jar",
      version: {
        id: "local",
        files: [
          expect.objectContaining({
            filename: "example.jar",
            localPath: path.join(
              instanceRoot,
              "overrides",
              "mods",
              "example.jar",
            ),
          }),
        ],
      },
    });
    await expect(
      fs.pathExists(
        path.join(instanceRoot, "overrides", "config", "example.toml"),
      ),
    ).resolves.toBe(true);
  });

  it("keeps mod data folders from .minecraft and drops logs and launcher files", async () => {
    const instanceRoot = await makeTempRoot();
    await createPrismInstance(instanceRoot);
    const gameRoot = path.join(instanceRoot, ".minecraft");
    await fs.outputFile(path.join(gameRoot, "millenaire", "parchments", "parchment_1.txt"), "text");
    await fs.outputFile(path.join(gameRoot, "resources", "mod", "streaming", "song.ogg"), "ogg");
    await fs.outputFile(path.join(gameRoot, "airship.properties"), "speed=1");
    await fs.outputFile(path.join(gameRoot, "servers.dat"), "servers");
    await fs.outputFile(path.join(gameRoot, "logs", "latest.log"), "log");
    await fs.outputFile(path.join(gameRoot, "screenshots", "shot.png"), "png");
    await fs.outputFile(path.join(gameRoot, "version.json"), "{}");
    await fs.outputFile(path.join(gameRoot, "natives", "lwjgl.dll"), "dll");

    await checkModpack(instanceRoot);

    const overrides = path.join(instanceRoot, "overrides");
    for (const kept of [
      "millenaire/parchments/parchment_1.txt",
      "resources/mod/streaming/song.ogg",
      "airship.properties",
      "servers.dat",
      "config/example.toml",
    ]) {
      await expect(fs.pathExists(path.join(overrides, kept))).resolves.toBe(true);
    }
    for (const dropped of ["logs", "screenshots", "version.json", "natives"]) {
      await expect(fs.pathExists(path.join(overrides, dropped))).resolves.toBe(false);
    }
  });

  it("copies only game folders when the export has no .minecraft", async () => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(path.join(instanceRoot, "mmc-pack.json"), {
      components: [{ uid: "net.minecraft", version: "1.20.1" }],
    });
    await fs.outputFile(path.join(instanceRoot, "mods", "example.jar"), "local mod");
    await fs.outputFile(path.join(instanceRoot, "patches", "custom.json"), "{}");

    await checkModpack(instanceRoot);

    const overrides = path.join(instanceRoot, "overrides");
    await expect(fs.pathExists(path.join(overrides, "mods", "example.jar"))).resolves.toBe(true);
    await expect(fs.pathExists(path.join(overrides, "patches"))).resolves.toBe(false);
    await expect(fs.pathExists(path.join(overrides, "mmc-pack.json"))).resolves.toBe(false);
  });

  it.each([
    ["net.ornithemc:calamus-intermediary:1.12.2", "0.19.5+gen1"],
    ["net.ornithemc:calamus-intermediary-gen2:1.12.2", "0.19.5"],
  ])("keeps the Ornithe generation from %s", async (library, loaderVersion) => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(path.join(instanceRoot, "mmc-pack.json"), {
      components: [
        { uid: "net.minecraft", version: "1.12.2" },
        { uid: "net.fabricmc.intermediary", version: "1.12.2" },
        { uid: "net.fabricmc.fabric-loader", version: "0.19.5" },
      ],
    });
    await fs.outputJSON(
      path.join(instanceRoot, "patches", "net.fabricmc.intermediary.json"),
      {
        formatVersion: 1,
        libraries: [{ name: library, url: "https://maven.ornithemc.net/releases" }],
        uid: "net.fabricmc.intermediary",
        version: "1.12.2",
      },
    );
    await fs.writeFile(path.join(instanceRoot, "instance.cfg"), "name=Ornithe\n");

    const result = await checkModpack(instanceRoot);

    expect(result).toMatchObject({
      version: "1.12.2",
      loader: "ornithe",
      loaderVersion,
    });
  });

  it("turns the BTA updater instance into BTA with the newest release", async () => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(path.join(instanceRoot, "mmc-pack.json"), {
      components: [
        { uid: "net.minecraft", version: "b1.7.3" },
        { uid: "org.multimc.jarmod.updater" },
      ],
    });
    await fs.outputJSON(
      path.join(instanceRoot, "patches", "org.multimc.jarmod.updater.json"),
      { jarMods: [{ "MMC-filename": "updater.jar", name: "org.multimc.jarmods:updater:1" }] },
    );
    const installer = new TestZip();
    installer.addFile("b100/installer/Main.class", Buffer.from("x"));
    await fs.ensureDir(path.join(instanceRoot, "jarmods"));
    installer.writeZip(path.join(instanceRoot, "jarmods", "updater.jar"));
    await fs.writeFile(path.join(instanceRoot, "instance.cfg"), "name=bta.updater\n");
    const versions = vi
      .spyOn(VersionsService, "getLoaderVersions")
      .mockResolvedValue([
        { id: "v8.0.1", url: "" },
        { id: "v8.0", url: "" },
      ]);

    const result = await checkModpack(instanceRoot);
    versions.mockRestore();

    expect(result).toMatchObject({
      version: "b1.7.3",
      loader: "bta-babric",
      loaderVersion: "v8.0.1",
    });
    expect(result?.jarMods).toBeUndefined();
  });

  it("imports the official FoxLoader instance as ReIndev on FoxLoader", async () => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(path.join(instanceRoot, "mmc-pack.json"), {
      components: [
        { uid: "org.lwjgl", version: "2.9.4-nightly-20150209", dependencyOnly: true },
        {
          uid: "com.fox2code.foxloader",
          version: "ReIndev-2.9_03-FoxLoader-2.0-alpha40",
          important: true,
        },
        { uid: "net.minecraft", version: "no-op", disabled: true },
        { uid: "net.minecraftforge", version: "no-op", disabled: true },
      ],
      formatVersion: 1,
    });
    await fs.outputJSON(
      path.join(instanceRoot, "patches", "com.fox2code.foxloader.json"),
      {
        mainJar: {
          "MMC-displayname": "foxloader-2.0-alpha40",
          "MMC-hint": "local",
          name: "custom:foxloader:2.0-alpha40",
        },
        mainClass: "com.fox2code.foxloader.launcher.ClientMain",
        type: "old_beta",
        uid: "com.fox2code.foxloader",
      },
    );
    await fs.outputJSON(path.join(instanceRoot, "patches", "net.minecraft.json"), {
      type: "old_beta",
      uid: "net.minecraft",
      version: "no-op",
    });
    await fs.outputFile(
      path.join(instanceRoot, "libraries", "foxloader-2.0-alpha40.jar"),
      "fox",
    );
    await fs.writeFile(
      path.join(instanceRoot, "instance.cfg"),
      "[General]\nInstanceType=OneSix\niconKey=fox\nname=FoxLoader 2.0-alpha40\nJvmArgs=#jvm_args#\n",
    );

    const result = await checkModpack(instanceRoot);

    expect(result).toMatchObject({
      name: "FoxLoader 2.0-alpha40",
      version: "b1.7.3",
      loader: "foxloader",
      loaderVersion: "2.0-alpha40",
    });
    expect(result?.mainJar).toBeUndefined();
    expect(result?.jarMods).toBeUndefined();
    expect(result?.launchOverride).toBeUndefined();
  });

  it("imports the jar mod and launch target an NSSS instance keeps in its Minecraft patch", async () => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(path.join(instanceRoot, "mmc-pack.json"), {
      components: [{ uid: "net.minecraft", version: "a1.1.2_01" }],
    });
    await fs.outputJSON(path.join(instanceRoot, "patches", "net.minecraft.json"), {
      type: "old_alpha",
      mainClass: "com.mojang.minecraft.client.Minecraft",
      minecraftArguments: "${auth_player_name} ${auth_session}",
      jarMods: [{ "MMC-filename": "a1.1.12.jar", "MMC-displayname": "a1.1.12" }],
    });
    await fs.outputFile(path.join(instanceRoot, "jarmods", "a1.1.12.jar"), "nsss");
    await fs.writeFile(path.join(instanceRoot, "instance.cfg"), "name=NSSS\n");

    const result = await checkModpack(instanceRoot);

    expect(result).toMatchObject({
      version: "a1.1.2_01",
      loader: "vanilla",
      launchOverride: {
        mainClass: "com.mojang.minecraft.client.Minecraft",
        minecraftArguments: "${auth_player_name} ${auth_session}",
      },
    });
    expect(result?.jarMods?.map((mod) => mod.name)).toEqual(["a1.1.12"]);
  });

  it("finds Prism/MultiMC exports inside one top-level folder", async () => {
    const tempRoot = await makeTempRoot();
    const nestedRoot = path.join(tempRoot, "Exported Instance");
    await createPrismInstance(nestedRoot, "Nested Prism Pack");

    const result = await checkModpack(tempRoot);

    expect(result?.name).toBe("Nested Prism Pack");
    expect(result?.folderPath).toBe(nestedRoot);
    expect(result?.mods[0].version?.files[0].localPath).toBe(
      path.join(nestedRoot, "overrides", "mods", "example.jar"),
    );
  });

  it("keeps Prism context when a Modrinth manifest is nested in the export", async () => {
    const instanceRoot = await makeTempRoot();
    await createPrismInstance(instanceRoot, "Fabulously Optimized");
    await fs.outputFile(
      path.join(instanceRoot, ".minecraft", "icon.png"),
      "icon",
    );
    await fs.outputJSON(
      path.join(instanceRoot, "mrpack", "modrinth.index.json"),
      {
        formatVersion: 1,
        game: "minecraft",
        versionId: "13.2.0",
        name: "Internal Modrinth Name",
        files: [
          {
            path: "mods/example.jar",
            hashes: { sha1: "sha1-example" },
            env: { client: "required", server: "required" },
            downloads: [
              "https://cdn.modrinth.com/data/project123/versions/version456/example.jar",
            ],
            fileSize: 123,
          },
        ],
        dependencies: {
          minecraft: "1.20.1",
          "fabric-loader": "0.15.11",
        },
      },
    );

    const result = await checkModpack(instanceRoot);

    expect(result).toMatchObject({
      name: "Fabulously Optimized",
      version: "1.20.1",
      loader: "forge",
      loaderVersion: "47.2.20",
      folderPath: instanceRoot,
    });
    expect(result?.image).toContain("minecraft/icon.png");
    expect(result?.mods).toHaveLength(1);
    expect(result?.mods[0]).toMatchObject({
      provider: Provider.MODRINTH,
      projectType: ProjectType.MOD,
      id: "project123",
      version: {
        id: "version456",
        files: [
          expect.objectContaining({
            filename: "example.jar",
            url: "https://cdn.modrinth.com/data/project123/versions/version456/example.jar",
            sha1: "sha1-example",
          }),
        ],
      },
    });
    expect(result?.mods[0].version?.files[0].localPath).toBeUndefined();
    await expect(
      fs.pathExists(
        path.join(instanceRoot, "overrides", "mods", "example.jar"),
      ),
    ).resolves.toBe(true);
  });

  it("uses Prism .index metadata to keep Modrinth provider links", async () => {
    const instanceRoot = await makeTempRoot();
    await createPrismInstance(instanceRoot, "Indexed Modrinth Pack");
    await fs.outputFile(
      path.join(instanceRoot, ".minecraft", "mods", "indexed.jar"),
      "indexed mod",
    );
    await fs.outputFile(
      path.join(
        instanceRoot,
        ".minecraft",
        "mods",
        ".index",
        "indexed.pw.toml",
      ),
      [
        "filename = 'indexed.jar'",
        "name = 'Indexed Mod'",
        "side = 'client'",
        "x-prismlauncher-version-number = '1.0.0'",
        "",
        "[download]",
        "hash = 'sha1-indexed'",
        "hash-format = 'sha1'",
        "mode = 'url'",
        "url = 'https://cdn.modrinth.com/data/project123/versions/version456/indexed.jar'",
        "",
        "[update.modrinth]",
        "mod-id = 'project123'",
        "version = 'version456'",
      ].join("\n"),
    );

    const result = await checkModpack(instanceRoot);

    const indexedMod = result?.mods.find((mod) => mod.id === "project123");

    expect(result?.mods).toHaveLength(2);
    expect(indexedMod).toMatchObject({
      provider: Provider.MODRINTH,
      id: "project123",
      title: "Indexed Mod",
      version: {
        id: "version456",
        files: [
          expect.objectContaining({
            filename: "indexed.jar",
            url: "https://cdn.modrinth.com/data/project123/versions/version456/indexed.jar",
            localPath: path.join(
              instanceRoot,
              "overrides",
              "mods",
              "indexed.jar",
            ),
            sha1: "sha1-indexed",
            isServer: false,
          }),
        ],
      },
    });
  });

  it("enriches Prism Modrinth .index mods with project metadata", async () => {
    const instanceRoot = await makeTempRoot();
    await createPrismInstance(instanceRoot, "Enriched Modrinth Pack");
    await fs.outputFile(
      path.join(instanceRoot, ".minecraft", "mods", "indexed.jar"),
      "indexed mod",
    );
    await fs.outputFile(
      path.join(
        instanceRoot,
        ".minecraft",
        "mods",
        ".index",
        "indexed.pw.toml",
      ),
      [
        "filename = 'indexed.jar'",
        "name = 'Indexed Mod'",
        "side = 'client'",
        "",
        "[download]",
        "hash = 'sha1-indexed'",
        "hash-format = 'sha1'",
        "mode = 'url'",
        "url = 'https://cdn.modrinth.com/data/project123/versions/version456/indexed.jar'",
        "",
        "[update.modrinth]",
        "mod-id = 'project123'",
        "version = 'version456'",
      ].join("\n"),
    );
    mockedModrinth.getProjects.mockResolvedValue([
      {
        id: "project123",
        slug: "enriched-mod",
        title: "Enriched Mod",
        description: "Enriched summary",
        icon_url: "https://cdn.modrinth.com/icon.png",
        project_type: "mod",
        body: "Full body",
        gallery: [],
      } as any,
    ]);

    const result = await checkModpack(instanceRoot);
    const indexedMod = result?.mods.find((mod) => mod.id === "project123");

    expect(mockedModrinth.getProjects).toHaveBeenCalledWith(["project123"]);
    expect(indexedMod).toMatchObject({
      title: "Enriched Mod",
      description: "Enriched summary",
      iconUrl: "https://cdn.modrinth.com/icon.png",
      url: "https://modrinth.com/mod/enriched-mod",
      projectType: ProjectType.MOD,
      provider: Provider.MODRINTH,
    });
    expect(indexedMod?.version?.files[0]).toMatchObject({
      filename: "indexed.jar",
      localPath: path.join(instanceRoot, "overrides", "mods", "indexed.jar"),
    });
  });

  it("uses Prism .index metadata to keep CurseForge provider links", async () => {
    const instanceRoot = await makeTempRoot();
    await createPrismInstance(instanceRoot, "Indexed CurseForge Pack");
    await fs.outputFile(
      path.join(instanceRoot, ".minecraft", "mods", "curse.jar"),
      "curse mod",
    );
    await fs.outputFile(
      path.join(instanceRoot, ".minecraft", "mods", ".index", "curse.pw.toml"),
      [
        "filename = 'curse.jar'",
        "name = 'Curse Mod'",
        "side = 'server'",
        "x-prismlauncher-version-number = '2.0.0'",
        "",
        "[download]",
        "hash = 'sha1-curse'",
        "hash-format = 'sha1'",
        "mode = 'metadata:curseforge'",
        "url = ''",
        "",
        "[update.curseforge]",
        "project-id = 100",
        "file-id = 200",
      ].join("\n"),
    );

    const result = await checkModpack(instanceRoot);

    const indexedMod = result?.mods.find((mod) => mod.id === "100");

    expect(result?.mods).toHaveLength(2);
    expect(indexedMod).toMatchObject({
      provider: Provider.CURSEFORGE,
      id: "100",
      title: "Curse Mod",
      version: {
        id: "200",
        files: [
          expect.objectContaining({
            filename: "curse.jar",
            localPath: path.join(
              instanceRoot,
              "overrides",
              "mods",
              "curse.jar",
            ),
            sha1: "sha1-curse",
            isServer: true,
          }),
        ],
      },
    });
  });

  it("enriches Prism CurseForge .index mods with project metadata", async () => {
    const instanceRoot = await makeTempRoot();
    await createPrismInstance(instanceRoot, "Enriched CurseForge Pack");
    await fs.outputFile(
      path.join(instanceRoot, ".minecraft", "mods", "curse.jar"),
      "curse mod",
    );
    await fs.outputFile(
      path.join(instanceRoot, ".minecraft", "mods", ".index", "curse.pw.toml"),
      [
        "filename = 'curse.jar'",
        "name = 'Curse Mod'",
        "side = 'server'",
        "",
        "[download]",
        "hash = 'sha1-curse'",
        "hash-format = 'sha1'",
        "mode = 'metadata:curseforge'",
        "url = ''",
        "",
        "[update.curseforge]",
        "project-id = 100",
        "file-id = 200",
      ].join("\n"),
    );
    mockedCurseForge.getMods.mockResolvedValue([
      createMod({
        name: "Enriched Curse Mod",
        summary: "Curse summary",
        logo: { url: "https://cdn.curseforge.com/icon.png" },
        links: {
          websiteUrl:
            "https://www.curseforge.com/minecraft/mc-mods/enriched-curse-mod",
        },
      }),
    ]);

    const result = await checkModpack(instanceRoot);
    const indexedMod = result?.mods.find((mod) => mod.id === "100");

    expect(mockedCurseForge.getMods).toHaveBeenCalledWith([100]);
    expect(indexedMod).toMatchObject({
      title: "Enriched Curse Mod",
      description: "Curse summary",
      iconUrl: "https://cdn.curseforge.com/icon.png",
      url: "https://www.curseforge.com/minecraft/mc-mods/enriched-curse-mod",
      projectType: ProjectType.MOD,
      provider: Provider.CURSEFORGE,
    });
    expect(indexedMod?.version?.files[0]).toMatchObject({
      filename: "curse.jar",
      localPath: path.join(instanceRoot, "overrides", "mods", "curse.jar"),
    });
  });

  it("keeps Prism instance name and icon when a CurseForge manifest is nested", async () => {
    const instanceRoot = await makeTempRoot();
    await createPrismInstance(instanceRoot, "SRP: Quarantine Zone");
    await fs.outputFile(path.join(instanceRoot, "curseforge_icon.png"), "icon");
    await fs.writeFile(
      path.join(instanceRoot, "instance.cfg"),
      "name=SRP: Quarantine Zone\niconKey=curseforge_icon\n",
    );
    await fs.outputJSON(
      path.join(instanceRoot, "flame", "manifest.json"),
      createManifest({
        name: "SRPQZ",
        files: [{ projectID: 100, fileID: 200, required: true }],
      }),
    );
    await fs.outputFile(
      path.join(instanceRoot, ".minecraft", "mods", "file-200.jar"),
      "remote mod already exported",
    );
    mockedCurseForge.getMods.mockResolvedValue([createMod()]);
    mockedCurseForge.getFiles.mockResolvedValue([createFile(200)]);
    mockedCurseForge.getFile.mockResolvedValue(null as any);

    const result = await checkModpack(instanceRoot);

    expect(result?.name).toBe("SRP: Quarantine Zone");
    expect(result?.image).toContain("curseforge_icon.png");
    expect(result?.mods).toHaveLength(2);
    expect(result?.mods[0]).toMatchObject({
      provider: Provider.CURSEFORGE,
      version: {
        id: "200",
        files: [expect.objectContaining({ filename: "file-200.jar" })],
      },
    });
    expect(
      result?.mods.filter(
        (mod) => mod.version?.files[0]?.filename === "file-200.jar",
      ),
    ).toHaveLength(1);
    await expect(
      fs.pathExists(
        path.join(instanceRoot, "overrides", "mods", "file-200.jar"),
      ),
    ).resolves.toBe(true);
  });

  it("marks client-only override mods as client-side", async () => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(
      path.join(instanceRoot, "manifest.json"),
      createManifest({ files: [] }),
    );
    mockedCurseForge.getMods.mockResolvedValue([]);
    mockedCurseForge.getFiles.mockResolvedValue([]);

    const modsDir = path.join(instanceRoot, "overrides", "mods");
    await fs.ensureDir(modsDir);
    writeJar(modsDir, "client-only.jar", {
      "fabric.mod.json": JSON.stringify({
        id: "client",
        environment: "client",
      }),
    });
    writeJar(modsDir, "universal.jar", {
      "fabric.mod.json": JSON.stringify({ id: "universal", environment: "*" }),
    });

    const result = await checkModpack(instanceRoot);

    const clientMod = result?.mods.find(
      (mod) => mod.version?.files[0]?.filename === "client-only.jar",
    );
    const universalMod = result?.mods.find(
      (mod) => mod.version?.files[0]?.filename === "universal.jar",
    );

    expect(clientMod?.version?.files[0].isServer).toBe(false);
    expect(universalMod?.version?.files[0].isServer).toBe(true);
  });

  it("marks server-only override mods as server-side", async () => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(
      path.join(instanceRoot, "manifest.json"),
      createManifest({ files: [] }),
    );
    mockedCurseForge.getMods.mockResolvedValue([]);
    mockedCurseForge.getFiles.mockResolvedValue([]);

    const modsDir = path.join(instanceRoot, "overrides", "mods");
    await fs.ensureDir(modsDir);
    writeJar(modsDir, "server-only.jar", {
      "fabric.mod.json": JSON.stringify({ id: "so", environment: "server" }),
    });

    const result = await checkModpack(instanceRoot);
    const mod = result?.mods.find(
      (m) => m.version?.files[0]?.filename === "server-only.jar",
    );

    expect(mod?.version?.files[0].isServer).toBe(true);
    expect(mod?.version?.files[0].isClient).toBe(false);
  });

  it("tracks client-overrides mods as client-only", async () => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(
      path.join(instanceRoot, "manifest.json"),
      createManifest({ files: [] }),
    );
    mockedCurseForge.getMods.mockResolvedValue([]);
    mockedCurseForge.getFiles.mockResolvedValue([]);

    const coDir = path.join(instanceRoot, "client-overrides", "mods");
    await fs.ensureDir(coDir);
    writeJar(coDir, "client-mod.jar", {
      "fabric.mod.json": JSON.stringify({ id: "cm", environment: "*" }),
    });

    const result = await checkModpack(instanceRoot);
    const mod = result?.mods.find(
      (m) => m.version?.files[0]?.filename === "client-mod.jar",
    );

    expect(mod).toBeDefined();
    expect(mod?.version?.files[0].isServer).toBe(false);
    expect(mod?.version?.files[0].localPath).toBe(
      path.join(instanceRoot, "client-overrides", "mods", "client-mod.jar"),
    );
  });

  it("collects non-project Modrinth index files as extra files", async () => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(path.join(instanceRoot, "modrinth.index.json"), {
      formatVersion: 1,
      game: "minecraft",
      versionId: "1.0.0",
      name: "MR Pack",
      files: [
        {
          path: "config/foo.json",
          hashes: { sha1: "sha1-config" },
          env: { client: "required", server: "required" },
          downloads: ["https://example/config/foo.json"],
          fileSize: 10,
        },
        {
          path: "mods/mod.jar",
          hashes: { sha1: "sha1-mod" },
          env: { client: "required", server: "unsupported" },
          downloads: ["https://cdn.modrinth.com/data/p1/versions/v1/mod.jar"],
          fileSize: 20,
        },
      ],
      dependencies: { minecraft: "1.20.1", "fabric-loader": "0.15.0" },
    });

    const result = await checkModpack(instanceRoot, { id: "p" } as any);

    expect(result?.extraFiles).toEqual([
      expect.objectContaining({
        path: "config/foo.json",
        isClient: true,
        isServer: true,
      }),
    ]);

    const mod = result?.mods.find(
      (m) => m.version?.files[0]?.filename === "mod.jar",
    );
    expect(mod?.version?.files[0].isServer).toBe(false);
    expect(mod?.version?.files[0].isClient).toBe(true);
  });
});

describe("getModEnvironment", () => {
  it("detects fabric client-only mods", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "client.jar", {
      "fabric.mod.json": JSON.stringify({ id: "m", environment: "client" }),
    });
    expect(await getModEnvironment(jar)).toBe("client");
  });

  it("treats '*' and missing environment as both sides", async () => {
    const root = await makeTempRoot();
    const star = writeJar(root, "star.jar", {
      "fabric.mod.json": JSON.stringify({ id: "m", environment: "*" }),
    });
    const missing = writeJar(root, "missing.jar", {
      "fabric.mod.json": JSON.stringify({ id: "m" }),
    });
    expect(await getModEnvironment(star)).toBe("both");
    expect(await getModEnvironment(missing)).toBe("both");
  });

  it("detects server-only mods", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "server.jar", {
      "fabric.mod.json": JSON.stringify({ id: "m", environment: "server" }),
    });
    expect(await getModEnvironment(jar)).toBe("server");
  });

  it("returns null when no known manifest is present", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "empty.jar", {
      "README.txt": "no manifest here",
    });
    expect(await getModEnvironment(jar)).toBeNull();
  });

  it("detects Forge client-only mods via mods.toml dependency side", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "etf.jar", {
      "META-INF/mods.toml": [
        'modLoader="javafml"',
        'loaderVersion="[1,)"',
        "[[mods]]",
        'modId="etf"',
        "[[dependencies.etf]]",
        'modId="minecraft"',
        'side="CLIENT"',
      ].join("\n"),
    });
    expect(await getModEnvironment(jar)).toBe("client");
  });

  it("detects Forge client-only mods via clientSideOnly flag", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "skin.jar", {
      "META-INF/mods.toml": [
        'modLoader="javafml"',
        "clientSideOnly=true",
        "[[mods]]",
        'modId="skin"',
        "[[dependencies.skin]]",
        'modId="minecraft"',
        'side="BOTH"',
      ].join("\n"),
    });
    expect(await getModEnvironment(jar)).toBe("client");
  });

  it("treats Forge both-side mods.toml as both", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "lib.jar", {
      "META-INF/mods.toml": [
        'modLoader="javafml"',
        "[[mods]]",
        'modId="lib"',
        "[[dependencies.lib]]",
        'modId="minecraft"',
        'side="BOTH"',
      ].join("\n"),
    });
    expect(await getModEnvironment(jar)).toBe("both");
  });
});

describe("getModDescriptor", () => {
  it("reads fabric id, environment and hard deps", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "fcs.jar", {
      "fabric.mod.json": JSON.stringify({
        id: "forgeconfigscreens",
        environment: "*",
        depends: { minecraft: "*", modmenu: "*", "fabric-api": "*" },
      }),
    });

    const descriptor = await getModDescriptor(jar);
    expect(descriptor.environment).toBe("both");
    expect(descriptor.modId).toBe("forgeconfigscreens");
    expect(descriptor.hardDeps).toContain("modmenu");
    expect(descriptor.hardDeps).toContain("fabric-api");
    expect(descriptor.hardDeps).not.toContain("minecraft");
  });

  it("reads Forge mods.toml id and mandatory deps", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "cull.jar", {
      "META-INF/mods.toml": [
        'modLoader="javafml"',
        "[[mods]]",
        'modId="cullleaves"',
        "[[dependencies.cullleaves]]",
        'modId="minecraft"',
        'side="BOTH"',
        "[[dependencies.cullleaves]]",
        'modId="sodium"',
        "mandatory=true",
        'side="BOTH"',
      ].join("\n"),
    });

    const descriptor = await getModDescriptor(jar);
    expect(descriptor.modId).toBe("cullleaves");
    expect(descriptor.hardDeps).toContain("sodium");
    expect(descriptor.hardDeps).not.toContain("minecraft");
  });

  it("skips NeoForge optional and incompatible dependency types", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "mek.jar", {
      "META-INF/neoforge.mods.toml": [
        'modLoader="javafml"',
        "[[mods]]",
        'modId="mekanism"',
        "[[dependencies.mekanism]]",
        'modId="minecraft"',
        'type="required"',
        'side="BOTH"',
        "[[dependencies.mekanism]]",
        'modId="jei"',
        'type="optional"',
        'side="BOTH"',
        "[[dependencies.mekanism]]",
        'modId="laserio"',
        'type="incompatible"',
        'side="BOTH"',
        "[[dependencies.mekanism]]",
        'modId="somelib"',
        'type="required"',
        'side="BOTH"',
      ].join("\n"),
    });

    const descriptor = await getModDescriptor(jar);
    expect(descriptor.modId).toBe("mekanism");
    expect(descriptor.hardDeps).toContain("somelib");
    expect(descriptor.hardDeps).not.toContain("jei");
    expect(descriptor.hardDeps).not.toContain("laserio");
    expect(descriptor.hardDeps).not.toContain("minecraft");
  });

  it("reads a fabric manifest saved with a byte order mark", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "bom.jar", {
      "fabric.mod.json": `\uFEFF${JSON.stringify({ id: "bommod", environment: "client" })}`,
    });

    const descriptor = await getModDescriptor(jar);
    expect(descriptor.modId).toBe("bommod");
    expect(descriptor.environment).toBe("client");
  });

  it("prefers the fabric manifest when a jar carries several", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "multi.jar", {
      "META-INF/mods.toml": ['modLoader="javafml"', "[[mods]]", 'modId="forgeside"'].join("\n"),
      "fabric.mod.json": JSON.stringify({ id: "fabricside" }),
    });

    const descriptor = await getModDescriptor(jar);
    expect(descriptor.modId).toBe("fabricside");
  });

  it("falls back to mods.toml when the fabric manifest is broken", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "broken.jar", {
      "fabric.mod.json": "{ not json",
      "META-INF/mods.toml": ['modLoader="javafml"', "[[mods]]", 'modId="tomlside"'].join("\n"),
    });

    const descriptor = await getModDescriptor(jar);
    expect(descriptor.modId).toBe("tomlside");
  });

  it("returns an empty descriptor for a file that is not a jar", async () => {
    const root = await makeTempRoot();
    const file = path.join(root, "fake.jar");
    fs.writeFileSync(file, "not a zip");

    const descriptor = await getModDescriptor(file);
    expect(descriptor).toEqual({
      environment: null,
      modId: null,
      name: null,
      hardDeps: [],
      loaderRequirements: [],
    });
  });
});

describe("checkLocalMod", () => {
  it("reads fabric metadata from the jar", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "sodium.jar", {
      "fabric.mod.json": JSON.stringify({
        id: "sodium",
        version: "0.5.3",
        name: "Sodium",
        description: "Rendering engine",
      }),
    });

    const info = await checkLocalMod(jar);

    expect(info).toMatchObject({
      id: "sodium",
      name: "Sodium",
      version: "0.5.3",
      filename: "sodium.jar",
      path: jar,
      icon: null,
    });
  });

  it("keeps a library jar with a pack.mcmeta out of resource packs", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(
      root,
      "ScalableCatsForce-NeoForge-3.7.1-build-11-with-library.jar",
      {
        "META-INF/MANIFEST.MF": "Manifest-Version: 1.0\nFMLModType: LIBRARY\n",
        "pack.mcmeta": JSON.stringify({
          pack: { description: "a scala language loader", pack_format: 6 },
        }),
        "scala/Predef.class": "cafebabe",
      },
    );

    const info = await checkLocalMod(jar);

    expect(info?.kind).toBeNull();
  });

  it("still reads a zipped resource pack as a pack", async () => {
    const root = await makeTempRoot();
    const zip = writeJar(root, "faithful.zip", {
      "pack.mcmeta": JSON.stringify({
        pack: { description: "x", pack_format: 34 },
      }),
      "assets/minecraft/textures/block/stone.png": "png",
    });

    const info = await checkLocalMod(zip);

    expect(info?.kind).toBe(ProjectType.RESOURCEPACK);
  });

  it("reuses the cached metadata for an unchanged file", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "cached.jar", {
      "fabric.mod.json": JSON.stringify({ id: "cached", name: "Cached" }),
    });

    const first = await checkLocalMod(jar);
    const second = await checkLocalMod(jar);

    expect(first).not.toBeNull();
    expect(second).toBe(first);
  });

  it("returns null for a file that is not an archive", async () => {
    const root = await makeTempRoot();
    const notJar = path.join(root, "broken.jar");
    await fs.writeFile(notJar, "definitely not a zip");

    expect(await checkLocalMod(notJar)).toBeNull();
  });

  it("falls back to the file name for an archive without a manifest", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "plain.zip", { "readme.txt": "hello" });

    const info = await checkLocalMod(jar);

    expect(info).toMatchObject({
      id: "plain.zip",
      name: "plain.zip",
      description: "",
      version: null,
      kind: null,
    });
  });

  it("reports a mod jar as a mod", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "kind-mod.jar", {
      "fabric.mod.json": JSON.stringify({ id: "kindmod", name: "Kind Mod" }),
    });

    expect((await checkLocalMod(jar))?.kind).toBe(ProjectType.MOD);
  });

  it("reports a pack with assets as a resource pack", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "kind-resource.zip", {
      "pack.mcmeta": JSON.stringify({ pack: { pack_format: 15, description: "" } }),
      "assets/minecraft/textures/block/stone.png": "x",
    });

    expect((await checkLocalMod(jar))?.kind).toBe(ProjectType.RESOURCEPACK);
  });

  it("reports a pack with shaders as a shader pack", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "kind-shader.zip", {
      "pack.mcmeta": JSON.stringify({ pack: { pack_format: 15, description: "" } }),
      "shaders/world0/gbuffers_basic.vsh": "x",
    });

    expect((await checkLocalMod(jar))?.kind).toBe(ProjectType.SHADER);
  });

  it("reports a pack with only data as a datapack", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "kind-data.zip", {
      "pack.mcmeta": JSON.stringify({ pack: { pack_format: 15, description: "" } }),
      "data/example/function/tick.mcfunction": "say hi",
    });

    expect((await checkLocalMod(jar))?.kind).toBe(ProjectType.DATAPACK);
  });

  it("reports an archive with a root level.dat as a world", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "kind-world-root.zip", {
      "level.dat": "x",
      "region/r.0.0.mca": "x",
    });

    expect((await checkLocalMod(jar))?.kind).toBe(ProjectType.WORLD);
  });

  it("reports an archive with a world folder as a world", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "kind-world-folder.zip", {
      "Explorers Base/level.dat": "x",
      "Explorers Base/region/r.0.0.mca": "x",
    });

    expect((await checkLocalMod(jar))?.kind).toBe(ProjectType.WORLD);
  });

  it("keeps a mod jar a mod even when it ships a nested level.dat", async () => {
    const root = await makeTempRoot();
    const jar = writeJar(root, "kind-mod-with-level.jar", {
      "fabric.mod.json": JSON.stringify({ id: "kindmod", name: "Kind Mod" }),
      "data/kindmod/structures/level.dat": "x",
    });

    expect((await checkLocalMod(jar))?.kind).toBe(ProjectType.MOD);
  });
});

describe("computeServerModExclusions", () => {
  it("excludes a server mod whose hard dependency is client-only", () => {
    const excluded = computeServerModExclusions([
      { key: "modmenu.jar", modId: "modmenu", hardDeps: [], onServer: false },
      {
        key: "fcs.jar",
        modId: "forgeconfigscreens",
        hardDeps: ["modmenu"],
        onServer: true,
      },
    ]);

    expect([...excluded]).toEqual(["fcs.jar"]);
  });

  it("excludes dependents transitively", () => {
    const excluded = computeServerModExclusions([
      { key: "sodium.jar", modId: "sodium", hardDeps: [], onServer: false },
      { key: "a.jar", modId: "a", hardDeps: ["sodium"], onServer: true },
      { key: "b.jar", modId: "b", hardDeps: ["a"], onServer: true },
    ]);

    expect(excluded.has("a.jar")).toBe(true);
    expect(excluded.has("b.jar")).toBe(true);
  });

  it("keeps mods whose hard deps are all on the server", () => {
    const excluded = computeServerModExclusions([
      { key: "lib.jar", modId: "lib", hardDeps: [], onServer: true },
      { key: "mod.jar", modId: "mod", hardDeps: ["lib"], onServer: true },
    ]);

    expect(excluded.size).toBe(0);
  });

  it("matches dependency ids case-insensitively", () => {
    const excluded = computeServerModExclusions([
      { key: "mm.jar", modId: "ModMenu", hardDeps: [], onServer: false },
      { key: "fcs.jar", modId: "fcs", hardDeps: ["modmenu"], onServer: true },
    ]);

    expect(excluded.has("fcs.jar")).toBe(true);
  });

  it("excludes a mod that hard-requires a denylisted client mod", () => {
    const excluded = computeServerModExclusions([
      { key: "oculus.jar", modId: "oculus", hardDeps: [], onServer: false },
      {
        key: "createbetterfps.jar",
        modId: "createbetterfps",
        hardDeps: ["oculus"],
        onServer: true,
      },
    ]);

    expect(excluded.has("createbetterfps.jar")).toBe(true);
  });
});

describe("project authors", () => {
  it("takes the first named CurseForge author with its numeric id", () => {
    const project = cfModToProject({
      id: 238222,
      name: "JEI",
      summary: "",
      classId: 6,
      authors: [
        { id: 0, name: "", url: "" },
        { id: 17072, name: "mezz", url: "https://www.curseforge.com/members/mezz" },
      ],
    } as never);

    expect(project.author).toEqual({ id: "17072", name: "mezz" });
  });

  it("leaves the author out when CurseForge sends none", () => {
    const project = cfModToProject({
      id: 1,
      name: "x",
      summary: "",
      classId: 6,
    } as never);

    expect("author" in project).toBe(false);
  });

  it("uses the Modrinth search username as both id and name", () => {
    const hit = mrProjectToProject(
      { project_id: "AANobbMI", slug: "sodium", author: "jellysquid3" } as never,
      ProjectType.MOD,
    );
    const full = mrProjectToProject(
      { id: "AANobbMI", slug: "sodium", team: "t" } as never,
      ProjectType.MOD,
    );

    expect(hit.author).toEqual({ id: "jellysquid3", name: "jellysquid3" });
    expect("author" in full).toBe(false);
  });
});

describe("project loaders", () => {
  it("reads CurseForge loaders from the compact list or the file indexes", () => {
    const compact = cfModToProject({
      id: 1,
      name: "x",
      summary: "",
      classId: 6,
      loaders: [6, 4, 2],
    } as never);
    const full = cfModToProject({
      id: 1,
      name: "x",
      summary: "",
      classId: 6,
      latestFilesIndexes: [{ modLoader: 4 }, { modLoader: 4 }, { modLoader: 1 }],
    } as never);

    expect(compact.loaders).toEqual(["neoforge", "fabric"]);
    expect(full.loaders).toEqual(["fabric", "forge"]);
  });

  it("keeps only loader tags from a Modrinth hit", () => {
    const hit = mrProjectToProject(
      {
        project_id: "AANobbMI",
        slug: "sodium",
        categories: ["optimization", "fabric", "neoforge", "quilt"],
      } as never,
      ProjectType.MOD,
    );

    expect(hit.loaders).toEqual(["fabric", "neoforge", "quilt"]);
  });
});

describe("classIdToProjectType", () => {
  it("maps known CurseForge class ids to project types", () => {
    expect(classIdToProjectType(6)).toBe(ProjectType.MOD);
    expect(classIdToProjectType(12)).toBe(ProjectType.RESOURCEPACK);
    expect(classIdToProjectType(6552)).toBe(ProjectType.SHADER);
    expect(classIdToProjectType(4471)).toBe(ProjectType.MODPACK);
    expect(classIdToProjectType(5)).toBe(ProjectType.PLUGIN);
    expect(classIdToProjectType(17)).toBe(ProjectType.WORLD);
    expect(classIdToProjectType(6945)).toBe(ProjectType.DATAPACK);
  });

  it("returns null for unknown or missing class ids", () => {
    expect(classIdToProjectType(4546)).toBeNull();
    expect(classIdToProjectType(undefined)).toBeNull();
    expect(classIdToProjectType(null)).toBeNull();
  });
});

describe("mod icon storage", () => {
  const pngBytes = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489",
    "hex",
  );

  it("stores an icon on disk and returns a media url instead of a data uri", async () => {
    const url = await cacheModIcon(pngBytes, ".png");

    expect(url).toMatch(/^app:\/\/media\/\?p=/);
    expect(url).not.toContain("base64");

    const stored = decodeURIComponent((url as string).split("p=")[1]);
    expect(await fs.pathExists(stored)).toBe(true);
    expect(await fs.readFile(stored)).toEqual(pngBytes);
  });

  it("reuses the same file for identical icons", async () => {
    const first = await cacheModIcon(pngBytes, ".png");
    const second = await cacheModIcon(pngBytes, ".png");

    expect(second).toBe(first);
  });

  it("converts inline base64 icons of existing configs", async () => {
    const mods = [
      {
        id: "a",
        title: "Inline",
        iconUrl: `data:image/png;base64,${pngBytes.toString("base64")}`,
      },
      { id: "b", title: "Already a url", iconUrl: "app://media/?p=x" },
      { id: "c", title: "No icon", iconUrl: "" },
    ] as any;

    const changed = await migrateInlineModIcons(mods);

    expect(changed).toBe(true);
    expect(mods[0].iconUrl).toMatch(/^app:\/\/media\/\?p=/);
    expect(mods[1].iconUrl).toBe("app://media/?p=x");
    expect(mods[2].iconUrl).toBe("");
  });

  it("does not rewrite a config that has no inline icons", async () => {
    const mods = [{ id: "a", title: "x", iconUrl: "app://media/?p=y" }] as any;

    expect(await migrateInlineModIcons(mods)).toBe(false);
  });
});

describe("modpack optional files", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedCurseForge.getFile.mockResolvedValue(null as any);
    mockedModrinth.getProjects.mockResolvedValue([]);
  });

  it("keeps CurseForge files the author marked as not required, turned off", async () => {
    mockedCurseForge.getMods.mockResolvedValue([
      createMod(),
      createMod({ id: 101, name: "Optional mod" }),
    ]);
    mockedCurseForge.getFiles.mockResolvedValue([createFile(200), createFile(201)]);

    const result = await cfModpackToModpack(
      createManifest({
        files: [
          { projectID: 100, fileID: 200, required: true },
          { projectID: 101, fileID: 201, required: false },
        ],
      }),
    );

    expect(result.mods.map((mod) => mod.id)).toEqual(["100", "101"]);
    expect(result.mods[0].version?.files[0].disabled).toBeUndefined();
    expect(result.mods[1].version?.files[0].disabled).toBe(true);
    expect(result.optional).toEqual(["curseforge:101"]);
    expect(result.versionLabel).toBe("1.0.0");
  });

  it("skips an optional CurseForge file that is gone instead of failing the pack", async () => {
    mockedCurseForge.getMods.mockResolvedValue([createMod()]);
    mockedCurseForge.getFiles.mockResolvedValue([createFile(200)]);

    const result = await cfModpackToModpack(
      createManifest({
        files: [
          { projectID: 100, fileID: 200, required: true },
          { projectID: 404, fileID: 405, required: false },
        ],
      }),
    );

    expect(result.mods.map((mod) => mod.id)).toEqual(["100"]);
    expect(result.optional).toBeUndefined();
  });

  it("marks mrpack files with an optional client side and leaves them on", async () => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(path.join(instanceRoot, "modrinth.index.json"), {
      formatVersion: 1,
      game: "minecraft",
      versionId: "2.4.0",
      name: "MR Pack",
      files: [
        {
          path: "mods/core.jar",
          hashes: { sha1: "sha1-core" },
          env: { client: "required", server: "required" },
          downloads: ["https://cdn.modrinth.com/data/core/versions/v1/core.jar"],
          fileSize: 20,
        },
        {
          path: "mods/minimap.jar",
          hashes: { sha1: "sha1-minimap" },
          env: { client: "optional", server: "unsupported" },
          downloads: ["https://cdn.modrinth.com/data/mini/versions/v2/minimap.jar"],
          fileSize: 30,
        },
      ],
      dependencies: { minecraft: "1.20.1", "fabric-loader": "0.15.0" },
    });

    const result = await checkModpack(instanceRoot, { id: "p" } as any);

    expect(result?.optional).toEqual(["modrinth:mini"]);
    expect(result?.versionLabel).toBe("2.4.0");
    const minimap = result?.mods.find((mod) => mod.id === "mini");
    expect(minimap?.version?.files[0].disabled).toBeUndefined();
  });
});

describe("checkModpack Cleanroom from Prism", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedCurseForge.getMods.mockResolvedValue([]);
    mockedModrinth.getProjects.mockResolvedValue([]);
  });

  it("imports the official Cleanroom MMC pack as Cleanroom, not Forge", async () => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(path.join(instanceRoot, "mmc-pack.json"), {
      components: [
        { uid: "net.minecraft", version: "1.12.2", important: true },
        { uid: "org.lwjgl", version: "3.4.3" },
        { uid: "net.minecraftforge", version: "0.7.14-alpha" },
      ],
    });
    await fs.outputJSON(path.join(instanceRoot, "patches", "net.minecraftforge.json"), {
      name: "Cleanroom",
      mainClass: "top.outlands.foundation.boot.Foundation",
    });
    await fs.writeFile(path.join(instanceRoot, "instance.cfg"), "name=Cleanroom 0.7.14-alpha\n");

    const result = await checkModpack(instanceRoot);

    expect(result).toMatchObject({
      version: "1.12.2",
      loader: "cleanroom",
      loaderVersion: "0.7.14-alpha",
    });
  });

  it("keeps a real Forge 1.12.2 instance on Forge", async () => {
    const instanceRoot = await makeTempRoot();
    await fs.outputJSON(path.join(instanceRoot, "mmc-pack.json"), {
      components: [
        { uid: "net.minecraft", version: "1.12.2" },
        { uid: "net.minecraftforge", version: "14.23.5.2860" },
      ],
    });

    const result = await checkModpack(instanceRoot);

    expect(result).toMatchObject({ loader: "forge", loaderVersion: "14.23.5.2860" });
  });
});
