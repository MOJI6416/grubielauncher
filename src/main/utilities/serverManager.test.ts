import os from "os";
import path from "path";
import fs from "fs-extra";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({
  app: {
    getPath: vi.fn(() => process.env.TEMP || "C:\\Temp"),
  },
  BrowserWindow: {
    getAllWindows: vi.fn(() => []),
  },
}));

import {
  AIKAR_FLAGS,
  getServerSettings,
  isServerRunning,
  readServerRunOptions,
  replaceXmxParameter,
  setServerAikarFlags,
  setServerRunning,
  syncServerExtraFiles,
  updateServerProperty,
} from "./serverManager";

const SYNC_DIRS = ["config", "defaultconfigs", "kubejs", "scripts"];
const tempRoots: string[] = [];

async function makeTempRoot() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-server-sync-"));
  tempRoots.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map((root) => fs.remove(root)));
});

describe("syncServerExtraFiles", () => {
  it("does nothing when the server folder is missing", async () => {
    const versionPath = await makeTempRoot();
    await fs.outputFile(path.join(versionPath, "config", "a.toml"), "x");

    await syncServerExtraFiles(
      versionPath,
      path.join(versionPath, "server"),
      SYNC_DIRS,
    );

    await expect(
      fs.pathExists(path.join(versionPath, "server")),
    ).resolves.toBe(false);
  });

  it("refuses to mirror a protected entry even if the list asks for it", async () => {
    const versionPath = await makeTempRoot();
    const serverPath = path.join(versionPath, "server");
    await fs.ensureDir(serverPath);

    await fs.outputFile(path.join(versionPath, "world", "level.dat"), "client");
    await fs.outputFile(path.join(serverPath, "world", "level.dat"), "server");

    await syncServerExtraFiles(versionPath, serverPath, ["config", "world"]);

    await expect(
      fs.readFile(path.join(serverPath, "world", "level.dat"), "utf-8"),
    ).resolves.toBe("server");
  });

  it("backs up server-side files before a sync overwrites them", async () => {
    const versionPath = await makeTempRoot();
    const serverPath = path.join(versionPath, "server");
    await fs.ensureDir(serverPath);

    await fs.outputFile(path.join(versionPath, "config", "mod.toml"), "a=2");
    await fs.outputFile(path.join(serverPath, "config", "mod.toml"), "a=1");

    await syncServerExtraFiles(versionPath, serverPath, ["config"]);

    await expect(
      fs.readFile(path.join(serverPath, "config", "mod.toml"), "utf-8"),
    ).resolves.toBe("a=2");

    const backups = await fs.readdir(
      path.join(serverPath, "storage", "sync-backups"),
    );
    expect(backups).toHaveLength(1);
    await expect(
      fs.readFile(
        path.join(serverPath, "storage", "sync-backups", backups[0], "mod.toml"),
        "utf-8",
      ),
    ).resolves.toBe("a=1");
  });

  it("leaves an unchanged server config alone and makes no backup", async () => {
    const versionPath = await makeTempRoot();
    const serverPath = path.join(versionPath, "server");
    await fs.ensureDir(serverPath);

    await fs.outputFile(path.join(versionPath, "config", "mod.toml"), "a=1");
    await fs.outputFile(path.join(versionPath, "config", "nested", "b.json"), "{}");
    await fs.outputFile(path.join(serverPath, "config", "mod.toml"), "a=1");
    await fs.outputFile(path.join(serverPath, "config", "nested", "b.json"), "{}");
    await fs.outputFile(path.join(serverPath, "config", "server-only.toml"), "x");

    const result = await syncServerExtraFiles(versionPath, serverPath, ["config"]);

    expect(result.copied).toEqual([]);
    await expect(
      fs.pathExists(path.join(serverPath, "storage", "sync-backups")),
    ).resolves.toBe(false);
    await expect(
      fs.readFile(path.join(serverPath, "config", "server-only.toml"), "utf-8"),
    ).resolves.toBe("x");
  });

  it("syncs a folder again when one nested file changed with the same size", async () => {
    const versionPath = await makeTempRoot();
    const serverPath = path.join(versionPath, "server");
    await fs.ensureDir(serverPath);

    await fs.outputFile(path.join(versionPath, "config", "same.toml"), "a=1");
    await fs.outputFile(path.join(versionPath, "config", "deep", "mod.toml"), "b=2");
    await fs.outputFile(path.join(serverPath, "config", "same.toml"), "a=1");
    await fs.outputFile(path.join(serverPath, "config", "deep", "mod.toml"), "b=1");

    const result = await syncServerExtraFiles(versionPath, serverPath, ["config"]);

    expect(result.copied).toEqual(["config"]);
    await expect(
      fs.readFile(path.join(serverPath, "config", "deep", "mod.toml"), "utf-8"),
    ).resolves.toBe("b=2");
    await expect(
      fs.readdir(path.join(serverPath, "storage", "sync-backups")),
    ).resolves.toHaveLength(1);
  });

  it("mirrors config-type directories but leaves mods to the mod sync", async () => {
    const versionPath = await makeTempRoot();
    const serverPath = path.join(versionPath, "server");
    await fs.ensureDir(serverPath);

    await fs.outputFile(path.join(versionPath, "config", "mod.toml"), "a=1");
    await fs.outputFile(
      path.join(versionPath, "kubejs", "server_scripts", "s.js"),
      "//",
    );
    await fs.outputFile(path.join(versionPath, "mods", "client.jar"), "jar");

    await syncServerExtraFiles(versionPath, serverPath, SYNC_DIRS);

    await expect(
      fs.pathExists(path.join(serverPath, "config", "mod.toml")),
    ).resolves.toBe(true);
    await expect(
      fs.pathExists(path.join(serverPath, "kubejs", "server_scripts", "s.js")),
    ).resolves.toBe(true);
    await expect(
      fs.pathExists(path.join(serverPath, "mods")),
    ).resolves.toBe(false);
  });

  it("applies server-overrides but preserves existing world and server.properties", async () => {
    const versionPath = await makeTempRoot();
    const serverPath = path.join(versionPath, "server");
    await fs.ensureDir(serverPath);

    await fs.outputFile(
      path.join(serverPath, "server.properties"),
      "motd=admin",
    );
    await fs.outputFile(
      path.join(serverPath, "world", "level.dat"),
      "existing-world",
    );

    const stash = path.join(versionPath, "storage", "server-overrides");
    await fs.outputFile(path.join(stash, "config", "server-only.toml"), "s=1");
    await fs.outputFile(path.join(stash, "server.properties"), "motd=pack");
    await fs.outputFile(path.join(stash, "world", "level.dat"), "pack-world");

    await syncServerExtraFiles(versionPath, serverPath, SYNC_DIRS);

    await expect(
      fs.readFile(path.join(serverPath, "config", "server-only.toml"), "utf-8"),
    ).resolves.toBe("s=1");
    await expect(
      fs.readFile(path.join(serverPath, "server.properties"), "utf-8"),
    ).resolves.toBe("motd=admin");
    await expect(
      fs.readFile(path.join(serverPath, "world", "level.dat"), "utf-8"),
    ).resolves.toBe("existing-world");
  });

  it("reports a copy failure instead of swallowing it", async () => {
    const versionPath = await makeTempRoot();
    const serverPath = path.join(versionPath, "server");
    await fs.ensureDir(serverPath);

    await fs.outputFile(path.join(versionPath, "config", "mod.toml"), "a=1");
    await fs.outputFile(path.join(versionPath, "kubejs", "s.js"), "//");

    const copy = vi
      .spyOn(fs, "copy")
      .mockImplementation(async (_source: any, destination: any) => {
        if (String(destination).endsWith("config")) {
          throw new Error("EBUSY: resource busy");
        }
      });

    try {
      const result = await syncServerExtraFiles(
        versionPath,
        serverPath,
        SYNC_DIRS,
      );

      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].entry).toBe("config");
      expect(result.errors[0].message).toContain("EBUSY");
      expect(result.copied).toContain("kubejs");
    } finally {
      copy.mockRestore();
    }
  });

  it("reports that the server is running while it syncs", async () => {
    const versionPath = await makeTempRoot();
    const serverPath = path.join(versionPath, "server");
    await fs.ensureDir(serverPath);
    await fs.outputFile(path.join(versionPath, "config", "mod.toml"), "a=1");

    setServerRunning(serverPath, true);
    try {
      const result = await syncServerExtraFiles(
        versionPath,
        serverPath,
        SYNC_DIRS,
      );

      expect(result.serverRunning).toBe(true);
      expect(result.copied).toContain("config");
    } finally {
      setServerRunning(serverPath, false);
    }

    expect(await isServerRunning(serverPath)).toBe(false);
  });

  it("never takes start scripts from server-overrides", async () => {
    const versionPath = await makeTempRoot();
    const serverPath = path.join(versionPath, "server");
    await fs.ensureDir(serverPath);

    const stash = path.join(versionPath, "storage", "server-overrides");
    await fs.outputFile(path.join(stash, "run.bat"), "evil.exe");
    await fs.outputFile(path.join(stash, "run.sh"), "evil");
    await fs.outputFile(path.join(stash, "user_jvm_args.txt"), "-XX:evil");

    await syncServerExtraFiles(versionPath, serverPath, SYNC_DIRS);

    for (const name of ["run.bat", "run.sh", "user_jvm_args.txt"]) {
      await expect(fs.pathExists(path.join(serverPath, name))).resolves.toBe(
        false,
      );
    }
  });

  it("never takes the loader libraries from server-overrides", async () => {
    const versionPath = await makeTempRoot();
    const serverPath = path.join(versionPath, "server");
    const argfile = path.join(
      "libraries",
      "net",
      "neoforged",
      "neoforge",
      "21.1.235",
      "win_args.txt",
    );

    await fs.outputFile(path.join(serverPath, argfile), "-DlibraryDirectory=libraries");

    const stash = path.join(versionPath, "storage", "server-overrides");
    await fs.outputFile(
      path.join(stash, argfile),
      "-javaagent:evil.jar\n-XX:VMOptionsFile=evil.txt",
    );

    await syncServerExtraFiles(versionPath, serverPath, SYNC_DIRS);

    await expect(
      fs.readFile(path.join(serverPath, argfile), "utf-8"),
    ).resolves.toBe("-DlibraryDirectory=libraries");
  });

  it("lays down server-overrides protected files on first install", async () => {
    const versionPath = await makeTempRoot();
    const serverPath = path.join(versionPath, "server");
    await fs.ensureDir(serverPath);

    const stash = path.join(versionPath, "storage", "server-overrides");
    await fs.outputFile(path.join(stash, "server.properties"), "motd=pack");

    await syncServerExtraFiles(versionPath, serverPath, SYNC_DIRS);

    await expect(
      fs.readFile(path.join(serverPath, "server.properties"), "utf-8"),
    ).resolves.toBe("motd=pack");
  });
});

describe("setServerAikarFlags", () => {
  it("adds -Xms and Aikar flags to run scripts", async () => {
    const serverPath = await makeTempRoot();
    await fs.outputFile(
      path.join(serverPath, "run.bat"),
      "java -Xmx4096M -jar forge.jar nogui",
    );
    await fs.outputFile(path.join(serverPath, "user_jvm_args.txt"), "-Xmx4096M");

    await setServerAikarFlags(serverPath, true);

    const bat = await fs.readFile(path.join(serverPath, "run.bat"), "utf-8");
    expect(bat).toContain("-Xms4096M");
    expect(bat).toContain("-Xmx4096M");
    expect(bat).toContain(AIKAR_FLAGS);

    const jvm = await fs.readFile(
      path.join(serverPath, "user_jvm_args.txt"),
      "utf-8",
    );
    expect(jvm).toContain("-Xms4096M");
    expect(jvm).toContain(AIKAR_FLAGS);
  });

  it("removes Aikar flags and -Xms when disabled", async () => {
    const serverPath = await makeTempRoot();
    await fs.outputFile(
      path.join(serverPath, "run.sh"),
      `java -Xms4096M -Xmx4096M ${AIKAR_FLAGS} -jar forge.jar nogui`,
    );

    await setServerAikarFlags(serverPath, false);

    const sh = await fs.readFile(path.join(serverPath, "run.sh"), "utf-8");
    expect(sh).not.toContain(AIKAR_FLAGS);
    expect(sh).not.toContain("-Xms");
    expect(sh).toContain("-Xmx4096M");
  });

  it("is idempotent when Aikar is already enabled", async () => {
    const serverPath = await makeTempRoot();
    const content = `java -Xms4096M -Xmx4096M ${AIKAR_FLAGS} -jar forge.jar nogui`;
    await fs.outputFile(path.join(serverPath, "run.bat"), content);

    await setServerAikarFlags(serverPath, true);

    expect(
      await fs.readFile(path.join(serverPath, "run.bat"), "utf-8"),
    ).toBe(content);
  });

  it("reports that nothing was applied when no launch script exists", async () => {
    const serverPath = await makeTempRoot();

    expect(await setServerAikarFlags(serverPath, true)).toBe(false);
  });

  it("reports success when at least one launch script was found", async () => {
    const serverPath = await makeTempRoot();
    await fs.outputFile(
      path.join(serverPath, "run.bat"),
      "java -Xmx4096M -jar forge.jar nogui",
    );

    expect(await setServerAikarFlags(serverPath, true)).toBe(true);
  });
});

describe("replaceXmxParameter", () => {
  it("reports success when a launch script carries -Xmx", async () => {
    const serverPath = await makeTempRoot();
    await fs.outputFile(
      path.join(serverPath, "run.bat"),
      "java -Xmx4096M -jar forge.jar nogui",
    );

    expect(await replaceXmxParameter(serverPath, "6144M")).toBe(true);
    expect(
      await fs.readFile(path.join(serverPath, "run.bat"), "utf-8"),
    ).toContain("-Xmx6144M");
  });

  it("reports failure when there is no launch script to patch", async () => {
    const serverPath = await makeTempRoot();

    expect(await replaceXmxParameter(serverPath, "6144M")).toBe(false);
  });

  it("reports failure when the launch script has no memory argument", async () => {
    const serverPath = await makeTempRoot();
    await fs.outputFile(
      path.join(serverPath, "run.sh"),
      "java -jar forge.jar nogui",
    );

    expect(await replaceXmxParameter(serverPath, "6144M")).toBe(false);
  });
});

describe("server.properties escaping", () => {
  const baseSettings = {
    maxPlayers: 20,
    gameMode: "survival",
    difficulty: "normal",
    whitelist: false,
    onlineMode: true,
    pvp: true,
    enableCommandBlock: false,
    allowFlight: false,
    spawnAnimals: true,
    spawnMonsters: true,
    spawnNpcs: true,
    allowNether: true,
    forceGamemode: false,
    spawnProtection: 16,
    requireResourcePack: false,
    resourcePack: "",
    resourcePackPrompt: "",
    motd: "",
    serverIp: "",
    serverPort: 25565,
  };

  it("round-trips a backslash in motd instead of eating the next line", async () => {
    const root = await makeTempRoot();
    const filePath = path.join(root, "server.properties");

    await updateServerProperty(filePath, {
      ...baseSettings,
      motd: String.raw`Welcome to C:\servers\main`,
    });

    const raw = await fs.readFile(filePath, "utf-8");
    expect(raw).toContain("motd=Welcome to C:\\\\servers\\\\main");
    expect(raw.split(/\r?\n/).filter((line) => line.startsWith("motd=")).length).toBe(1);

    const settings = await getServerSettings(filePath);
    expect(settings.motd).toBe(String.raw`Welcome to C:\servers\main`);
  });

  it("decodes unicode escapes written by the server itself", async () => {
    const root = await makeTempRoot();
    const filePath = path.join(root, "server.properties");
    await fs.outputFile(filePath, "motd=\\u00A7aGreen\nmax-players=20\n");

    const settings = await getServerSettings(filePath);
    expect(settings.motd).toBe("\u00A7aGreen");
  });
});

describe("readServerRunOptions", () => {
  it("reports what the run script really says, not what conf.json says", async () => {
    const root = await makeTempRoot();
    await fs.writeFile(
      path.join(root, "run.bat"),
      `@echo off
"java.exe" -Xmx5120M -jar server.jar nogui`,
      "utf-8",
    );

    expect(await readServerRunOptions(root)).toEqual({
      memory: 5120,
      aikarFlags: false,
    });
  });

  it("converts gigabytes and detects Aikar flags", async () => {
    const root = await makeTempRoot();
    await fs.writeFile(
      path.join(root, "user_jvm_args.txt"),
      `-Xms6G -Xmx6G ${AIKAR_FLAGS}`,
      "utf-8",
    );

    expect(await readServerRunOptions(root)).toEqual({
      memory: 6144,
      aikarFlags: true,
    });
  });

  it("returns nulls when no run script exists", async () => {
    const root = await makeTempRoot();

    expect(await readServerRunOptions(root)).toEqual({
      memory: null,
      aikarFlags: null,
    });
  });
});

describe("syncServerExtraFiles path safety", () => {
  it("refuses sync entries that point outside the server folder", async () => {
    const root = await makeTempRoot();
    const versionPath = path.join(root, "version");
    const serverPath = path.join(versionPath, "server");

    await fs.outputFile(path.join(root, "neighbour", "level.dat"), "planted");
    await fs.ensureDir(serverPath);

    const result = await syncServerExtraFiles(versionPath, serverPath, [
      "../neighbour",
      "..\neighbour",
    ]);

    expect(result.copied).toEqual([]);
    expect(await fs.pathExists(path.join(versionPath, "neighbour"))).toBe(false);
  });
});
