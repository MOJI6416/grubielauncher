import { randomBytes } from "crypto";
import { promises as fsp } from "fs";
import fs from "fs-extra";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createZipArchive,
  extractZip,
  extractZipEntries,
  getArchiveEntryName,
  listZipEntries,
  openArchive,
  readArchiveEntry,
  readEntryData,
  readZipEntries,
  type ZipArchiveEntry,
} from "./archiver";
import { extraField, rawZip, type RawEntry } from "./testRawZip";
import { readTestZip, TestZip } from "./testZip";
import { isExcludedInstancePath } from "@/shared/instancePrivacy";

describe("archiver helpers", () => {
  it("preserves relative folder structure inside archives", () => {
    const basePath = path.resolve("versions", "Pack");
    const filePath = path.join(basePath, "server", "mods", "example.jar");

    expect(getArchiveEntryName(filePath, basePath)).toBe(
      "server/mods/example.jar",
    );
  });

  it("falls back to basename for files outside the archive base path", () => {
    const basePath = path.resolve("versions", "Pack");
    const filePath = path.resolve("other", "secret.txt");

    expect(getArchiveEntryName(filePath, basePath)).toBe("secret.txt");
  });

  it("rejects entries with a suspicious compression ratio before extraction", async () => {
    const entry: ZipArchiveEntry = {
      entryName: "bomb.txt",
      isDirectory: false,
      size: 64 * 1024 * 1024,
      compressedSize: 1024,
    };

    await expect(readEntryData(entry)).rejects.toThrow(
      'Suspicious zip compression ratio: "bomb.txt"',
    );
  });

  it("accepts a header-only region file, which Minecraft writes as zeroes", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-region-"));
    try {
      const zipPath = path.join(dir, "world.zip");
      const archive = new TestZip();
      archive.addFile("world/entities/r.0.0.mca", Buffer.alloc(8192));
      archive.writeZip(zipPath);

      const opened = await openArchive(zipPath);
      try {
        const entry = opened.getEntry("world/entities/r.0.0.mca");
        expect(entry?.compressedSize).toBeLessThan(100);
        await expect(readEntryData(entry!)).resolves.toHaveLength(8192);
      } finally {
        opened.close();
      }
    } finally {
      await fs.remove(dir);
    }
  });
});

describe("streamed zip reading", () => {
  const LIMITS = {
    maxArchiveBytes: 64 * 1024 * 1024,
    maxTotalUncompressedBytes: 64 * 1024 * 1024,
  };

  let root = "";

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-zip-stream-"));
  });

  afterEach(async () => {
    await fs.remove(root);
  });

  const writeZip = (entries: Record<string, string>) => {
    const archive = new TestZip();
    for (const [name, content] of Object.entries(entries)) {
      archive.addFile(name, Buffer.from(content));
    }

    const zipPath = path.join(root, "archive.zip");
    archive.writeZip(zipPath);
    return zipPath;
  };

  it("lists entries with forward-slash names and directory flags", async () => {
    const zipPath = writeZip({ "World/": "", "World/level.dat": "nbt" });

    const entries = await listZipEntries(zipPath, LIMITS);

    expect(entries.map((entry) => [entry.name, entry.isDirectory])).toEqual([
      ["World/", true],
      ["World/level.dat", false],
    ]);
  });

  it("writes only the entries the caller maps to a target", async () => {
    const zipPath = writeZip({
      "World/level.dat": "nbt",
      "World/region/r.0.0.mca": "region",
      "readme.txt": "hi",
    });
    const destination = path.join(root, "saves", "World");

    const written = await extractZipEntries(
      zipPath,
      (name) =>
        name.startsWith("World/")
          ? path.join(destination, name.slice("World/".length))
          : null,
      LIMITS,
    );

    expect(written).toBe(2);
    expect(
      await fs.readFile(path.join(destination, "region", "r.0.0.mca"), "utf-8"),
    ).toBe("region");
    expect(await fs.pathExists(path.join(root, "saves", "readme.txt"))).toBe(
      false,
    );
  });

  it("refuses an archive over the size limit before reading it", async () => {
    const zipPath = writeZip({ "a.txt": "a".repeat(4096) });

    await expect(
      listZipEntries(zipPath, { ...LIMITS, maxArchiveBytes: 16 }),
    ).rejects.toThrow("Zip archive exceeds compressed size limit");
  });

  it("refuses duplicate targets before writing anything", async () => {
    const zipPath = writeZip({ "a.txt": "a", "b.txt": "b" });
    const target = path.join(root, "same.txt");

    await expect(
      extractZipEntries(zipPath, () => target, LIMITS),
    ).rejects.toThrow("Duplicate zip entry target");
    expect(await fs.pathExists(target)).toBe(false);
  });

  it("stops before writing when any target is unsafe", async () => {
    const zipPath = writeZip({ "ok.txt": "fine", "bad.txt": "nope" });
    const destination = path.join(root, "out");

    await expect(
      extractZipEntries(
        zipPath,
        (name) => {
          if (name === "bad.txt") throw new Error("unsafe entry");
          return path.join(destination, name);
        },
        LIMITS,
      ),
    ).rejects.toThrow("unsafe entry");
    expect(await fs.pathExists(path.join(destination, "ok.txt"))).toBe(false);
  });

  it("reports progress up to the unpacked size", async () => {
    const zipPath = writeZip({
      "a.txt": "a".repeat(1000),
      "nested/b.txt": "b".repeat(3000),
    });
    const updates: [number, number][] = [];

    await extractZip(
      zipPath,
      path.join(root, "progress"),
      undefined,
      undefined,
      (processed, total) => updates.push([processed, total]),
    );

    expect(updates[0]).toEqual([0, 4000]);
    expect(updates[updates.length - 1]).toEqual([4000, 4000]);
  });

  it("extracts many entries in parallel without mixing their contents", async () => {
    const entries: Record<string, string> = {};
    for (let index = 0; index < 120; index++) {
      entries[`group-${index % 7}/file-${index}.txt`] =
        `content ${index} `.repeat(50 + index);
    }
    const zipPath = writeZip(entries);
    const destination = path.join(root, "many");

    await extractZip(zipPath, destination);

    for (const [name, content] of Object.entries(entries)) {
      expect(await fs.readFile(path.join(destination, name), "utf-8")).toBe(
        content,
      );
    }
  });

  it("leaves out the entries the caller asks to skip", async () => {
    const zipPath = writeZip({
      "saves/Keep/level.dat": "old",
      "config/mod.toml": "a=1",
    });
    const destination = path.join(root, "instance");

    await extractZip(zipPath, destination, undefined, (name) =>
      name.startsWith("saves/Keep/"),
    );

    expect(
      await fs.pathExists(path.join(destination, "saves", "Keep", "level.dat")),
    ).toBe(false);
    expect(
      await fs.readFile(path.join(destination, "config", "mod.toml"), "utf-8"),
    ).toBe("a=1");
  });

  it("reports archiving progress while a zip is written", async () => {
    const source = path.join(root, "source.bin");
    await fs.writeFile(source, Buffer.alloc(64 * 1024, 7));
    const updates: number[] = [];

    await createZipArchive(
      [source],
      path.join(root, "packed.zip"),
      root,
      6,
      undefined,
      undefined,
      (processed) => updates.push(processed),
    );

    expect(updates[updates.length - 1]).toBe(64 * 1024);
  });
});

describe("reading unusual archives", () => {
  const LIMITS = {
    maxArchiveBytes: 64 * 1024 * 1024,
    maxTotalUncompressedBytes: 64 * 1024 * 1024,
  };

  let root = "";

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-zip-odd-"));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.remove(root);
  });

  const save = async (...args: Parameters<typeof rawZip>) => {
    const target = path.join(root, "odd.jar");
    await fs.writeFile(target, rawZip(...args));
    return target;
  };

  it("finds the same file as the game among repeated names", async () => {
    const entries: RawEntry[] = [
      { name: "fabric.mod.json", data: "first" },
      { name: "other.txt", data: "other" },
      { name: "fabric.mod.json", data: "last" },
    ];
    const target = await save(entries);

    expect(String(await readArchiveEntry(target, "fabric.mod.json"))).toBe(
      "last",
    );
    const found = await readZipEntries(
      target,
      new Set(["fabric.mod.json", "missing"]),
      LIMITS,
    );
    expect(Array.from(found, ([name, data]) => [name, String(data)])).toEqual([
      ["fabric.mod.json", "last"],
    ]);
    await expect(extractZip(target, path.join(root, "out"))).rejects.toThrow(
      'Duplicate zip entry target: "fabric.mod.json"',
    );
  });

  it("finds a file hidden behind a trailing slash", async () => {
    const target = await save([
      { name: "fabric.mod.json/", data: "hidden" },
      { name: "a.txt/", data: "slashed" },
      { name: "a.txt", data: "plain" },
      { name: "folder/" },
    ]);

    expect(String(await readArchiveEntry(target, "fabric.mod.json"))).toBe(
      "hidden",
    );
    expect(String(await readArchiveEntry(target, "a.txt"))).toBe("plain");
    expect(await readArchiveEntry(target, "folder")).toBeNull();
  });

  it("opens an archive with data around it", async () => {
    const target = await save([{ name: "a.txt", data: "text" }], {
      prefix: randomBytes(300),
      trailing: randomBytes(300),
      comment: "comment",
    });

    expect(
      (await listZipEntries(target, LIMITS)).map(({ name }) => name),
    ).toEqual(["a.txt"]);
    await extractZip(target, path.join(root, "out"));
    expect(await fs.readFile(path.join(root, "out", "a.txt"), "utf-8")).toBe(
      "text",
    );
  });

  it("refuses to unpack encrypted entries but still lists such a mod", async () => {
    const target = await save([
      { name: "secret.txt", data: "secret", flags: 0x801 },
      { name: "open.txt", data: "open" },
    ]);

    await expect(listZipEntries(target, LIMITS)).rejects.toThrow(
      "Encrypted zip entries are not supported",
    );
    await expect(extractZip(target, path.join(root, "out"))).rejects.toThrow(
      "Encrypted zip entries are not supported",
    );
    expect(await fs.pathExists(path.join(root, "out", "open.txt"))).toBe(false);
    await expect(readArchiveEntry(target, "secret.txt")).rejects.toThrow(
      "Encrypted zip entries are not supported",
    );
    expect(String(await readArchiveEntry(target, "open.txt"))).toBe("open");
  });

  it("refuses to unpack a stored entry whose sizes differ", async () => {
    const target = await save([
      { name: "ok.txt", data: "ok" },
      { name: "bad.txt", data: "12345", method: 0, size: 4 },
    ]);

    await expect(extractZip(target, path.join(root, "out"))).rejects.toThrow(
      'Invalid stored zip entry size: "bad.txt"',
    );
    expect(await fs.pathExists(path.join(root, "out", "ok.txt"))).toBe(false);
  });

  it.each([
    ["small", Buffer.from("text")],
    ["large", randomBytes(3 * 1024 * 1024)],
  ])("reports a damaged %s file while unpacking", async (_, data) => {
    const target = await save([{ name: "level.dat", data, crc: 12_345 }]);

    await expect(extractZip(target, path.join(root, "out"))).rejects.toThrow(
      'Invalid zip entry checksum: "level.dat"',
    );
  });

  it("does not leave the target folder", async () => {
    const outside = path.join(root, "evil.txt");

    for (const name of ["../evil.txt", "..\\evil.txt", "a/../../evil.txt"]) {
      const target = await save([{ name, data: "evil" }]);
      await expect(
        extractZip(target, path.join(root, "out")),
      ).rejects.toThrow();
      expect(await fs.pathExists(outside)).toBe(false);
    }
  });

  it("checks the unpacked sizes before reading", async () => {
    const target = await save([
      { name: "a.bin", data: "a", size: 40 * 1024 * 1024, compressedSize: 9e6 },
      { name: "b.bin", data: "b", size: 40 * 1024 * 1024, compressedSize: 9e6 },
    ]);

    await expect(listZipEntries(target, LIMITS)).rejects.toThrow(
      "Zip archive exceeds uncompressed size limit",
    );
    await expect(
      openArchive(target, { maxTotalUncompressedBytes: 64 * 1024 * 1024 }),
    ).rejects.toThrow("Zip archive exceeds uncompressed size limit");
  });

  it("refuses more than 100,000 entries", async () => {
    const entries = Array.from({ length: 100_001 }, (_, index) => ({
      name: String(index),
    }));
    const target = await save(entries, { zip64: { hidesPlainEnd: true } });

    await expect(openArchive(target)).rejects.toThrow(
      "Zip archive contains too many entries",
    );
  });

  it("skips the entry count and ratio limits only for our own archives", async () => {
    const own = { ...LIMITS, isOwnArchive: true };
    const zeros = Buffer.alloc(30 * 1024 * 1024);
    const crowded = await save(
      [
        { name: "zeros.bin", data: zeros },
        ...Array.from({ length: 100_001 }, (_, index) => ({
          name: String(index),
        })),
      ],
      { zip64: { hidesPlainEnd: true } },
    );
    const pick = (name: string) =>
      name === "zeros.bin" ? path.join(root, name) : null;

    expect(await listZipEntries(crowded, own)).toHaveLength(100_002);
    expect(await extractZipEntries(crowded, pick, own)).toBe(1);
    const restored = await fs.readFile(path.join(root, "zeros.bin"));
    expect(restored.equals(zeros)).toBe(true);
    await expect(extractZipEntries(crowded, pick, LIMITS)).rejects.toThrow(
      "Zip archive contains too many entries",
    );

    const packed = await save([{ name: "zeros.bin", data: zeros }]);
    await extractZip(packed, path.join(root, "own"), own);
    await expect(
      extractZip(packed, path.join(root, "foreign"), LIMITS),
    ).rejects.toThrow('Suspicious zip compression ratio: "zeros.bin"');
  });

  it("keeps the size limits for our own archives", async () => {
    const zeros = Buffer.alloc(30 * 1024 * 1024);
    const out = path.join(root, "out");
    const packed = await save([{ name: "zeros.bin", data: zeros }]);
    await expect(
      extractZip(packed, out, {
        maxTotalUncompressedBytes: 20 * 1024 * 1024,
        isOwnArchive: true,
      }),
    ).rejects.toThrow('Zip entry exceeds size limit: "zeros.bin"');

    const lying = await save([
      { name: "zeros.bin", data: zeros, size: 5 * 1024 * 1024 },
    ]);
    await expect(
      extractZip(lying, out, { ...LIMITS, isOwnArchive: true }),
    ).rejects.toThrow('Invalid decompressed zip entry size: "zeros.bin"');
  });

  it("unpacks large files whole and keeps the original of a linked copy", async () => {
    const data = Buffer.concat([
      randomBytes(3 * 1024 * 1024),
      Buffer.alloc(1024 * 1024),
    ]);
    const target = await save([
      { name: "packed.bin", data },
      {
        name: "stored.bin",
        data,
        method: 0,
        extra: extraField(0xcafe, data.subarray(0, 9)),
      },
    ]);
    const original = path.join(root, "original.bin");
    await fs.writeFile(original, "original");
    await fs.ensureDir(path.join(root, "out"));
    await fs.link(original, path.join(root, "out", "packed.bin"));
    let progress: number[] = [];

    await extractZip(
      target,
      path.join(root, "out"),
      undefined,
      undefined,
      (processed, total) => (progress = [processed, total]),
    );

    for (const name of ["packed.bin", "stored.bin"]) {
      const unpacked = await fs.readFile(path.join(root, "out", name));
      expect(unpacked.equals(data)).toBe(true);
    }
    expect(await fs.readFile(original, "utf-8")).toBe("original");
    expect(progress).toEqual([data.length * 2, data.length * 2]);
  });

  it("finishes the writes in progress before it reports a failure", async () => {
    const target = await save([
      { name: "bad.txt", data: "bad", crc: 1 },
      { name: "slow.txt", data: "slow" },
    ]);
    const write = fs.writeFile.bind(fs) as typeof fsp.writeFile;
    let isWriting = false;
    vi.spyOn(fs, "writeFile").mockImplementation((async (
      ...args: Parameters<typeof fsp.writeFile>
    ) => {
      isWriting = true;
      await new Promise((resolve) => setTimeout(resolve, 100));
      await write(...args);
      isWriting = false;
    }) as never);

    await expect(extractZip(target, path.join(root, "out"))).rejects.toThrow(
      "Invalid zip entry checksum",
    );
    expect(isWriting).toBe(false);
  });
});

describe("createZipArchive with an entry filter", () => {
  let root = "";
  let versionPath = "";

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-archive-"));
    versionPath = path.join(root, "instance");

    await fs.outputFile(path.join(versionPath, "sessions.json"), "[]");
    await fs.outputFile(path.join(versionPath, "notes.txt"), "private note");
    await fs.outputFile(path.join(versionPath, "usercache.json"), "[]");
    await fs.outputFile(path.join(versionPath, "config", "mod.toml"), "a=1");
    await fs.outputFile(
      path.join(versionPath, "config", "sessions.json"),
      "a mod config, not the launcher file",
    );
    await fs.outputFile(path.join(versionPath, "logs", "latest.log"), "log");
    await fs.outputFile(
      path.join(versionPath, "storage", "trash", "removed.jar"),
      "jar",
    );
    await fs.outputFile(
      path.join(versionPath, "storage", "server-overrides", "server.toml"),
      "b=2",
    );
    await fs.outputFile(path.join(versionPath, "servers.dat"), "nbt");
    await fs.outputFile(
      path.join(versionPath, "command_history.txt"),
      "/login",
    );
    await fs.outputFile(
      path.join(versionPath, "server", "server.properties"),
      "c=3",
    );
    await fs.outputFile(
      path.join(versionPath, "server", "usercache.json"),
      "[]",
    );
    await fs.outputFile(
      path.join(versionPath, "server", "logs", "latest.log"),
      "log",
    );
  });

  afterEach(async () => {
    await fs.remove(root);
  });

  const archiveNames = async (files: string[]) => {
    const zipPath = path.join(root, "pack.zip");
    await createZipArchive(
      files,
      zipPath,
      versionPath,
      9,
      isExcludedInstancePath,
    );

    return [...(await readTestZip(zipPath)).keys()];
  };

  it("keeps private instance files out of the archive", async () => {
    const names = await archiveNames([
      path.join(versionPath, "sessions.json"),
      path.join(versionPath, "notes.txt"),
      path.join(versionPath, "usercache.json"),
      path.join(versionPath, "config"),
    ]);

    expect(names).toContain("config/mod.toml");
    expect(names).not.toContain("sessions.json");
    expect(names).not.toContain("notes.txt");
    expect(names).not.toContain("usercache.json");
  });

  it("filters private paths nested inside a shared folder", async () => {
    const names = await archiveNames([
      path.join(versionPath, "logs"),
      path.join(versionPath, "storage"),
    ]);

    expect(names).toContain("storage/server-overrides/server.toml");
    expect(names.some((name) => name.startsWith("logs/"))).toBe(false);
    expect(names.some((name) => name.startsWith("storage/trash/"))).toBe(false);
  });

  it("matches private names only at the instance root", async () => {
    const names = await archiveNames([path.join(versionPath, "config")]);

    expect(names).toContain("config/sessions.json");
  });

  it("keeps the server list and the chat command history out", async () => {
    const names = await archiveNames([
      path.join(versionPath, "servers.dat"),
      path.join(versionPath, "command_history.txt"),
      path.join(versionPath, "config"),
    ]);

    expect(names).toContain("config/mod.toml");
    expect(names).not.toContain("servers.dat");
    expect(names).not.toContain("command_history.txt");
  });

  it("filters private paths inside an installed server", async () => {
    const names = await archiveNames([path.join(versionPath, "server")]);

    expect(names).toContain("server/server.properties");
    expect(names).not.toContain("server/usercache.json");
    expect(names.some((name) => name.startsWith("server/logs/"))).toBe(false);
  });
});

describe("createZipArchive when archiving fails", () => {
  let root = "";

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-archive-fail-"));
    await fs.outputFile(path.join(root, "world", "level.dat"), "level");
    await fs.outputFile(
      path.join(root, "world", "region", "r.0.0.mca"),
      "region",
    );
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.remove(root);
  });

  it("closes and removes the half-written archive before it rejects", async () => {
    const open = fsp.open.bind(fsp);
    const handles: fsp.FileHandle[] = [];
    vi.spyOn(fsp, "open").mockImplementation(async (file, flags, mode) => {
      const handle = await open(file, flags, mode);
      handles.push(handle);
      return handle;
    });

    const zipPath = path.join(root, "backup.zip");
    let calls = 0;
    const failing = createZipArchive(
      [
        path.join(root, "world", "level.dat"),
        path.join(root, "world", "region", "r.0.0.mca"),
      ],
      zipPath,
      path.join(root, "world"),
      9,
      () => {
        calls += 1;
        if (calls > 1) throw new Error("unreadable world file");
        return false;
      },
    );

    await expect(failing).rejects.toThrow("unreadable world file");
    expect(handles).toHaveLength(2);
    expect(handles.every((handle) => handle.fd === -1)).toBe(true);
    expect(await fs.readdir(root)).toEqual(["world"]);
  });
});
