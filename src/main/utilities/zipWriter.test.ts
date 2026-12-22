import { randomBytes, randomUUID } from "crypto";
import { promises as fsp } from "fs";
import fs from "fs-extra";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crc32 } from "zlib";
import {
  createZipArchive,
  extractZip,
  LARGE_ARCHIVE_LIMITS,
  listZipEntries,
} from "./archiver";
import { openZipFile } from "./zipReader";
import { writeZipArchive } from "./zipWriter";

const CHUNK_BYTES = 512 * 1024;
const runsLargeFiles = process.env.GRUBIE_LARGE_ZIP === "1";

interface CentralEntry {
  name: string;
  attributes: number;
  dosDate: Date;
  modifiedAt: Date | null;
  crc: number;
  compressedSize: number;
  size: number;
  offset: number;
}

interface ArchivedFile {
  entry: CentralEntry;
  data: Buffer;
}

function parseCentralEntry(record: Buffer): CentralEntry {
  const nameEnd = 46 + record.readUInt16LE(28);
  const extra = record.subarray(nameEnd, nameEnd + record.readUInt16LE(30));
  const fields = new Map<number, Buffer>();
  for (let at = 0; at < extra.length; ) {
    const end = at + 4 + extra.readUInt16LE(at + 2);
    fields.set(extra.readUInt16LE(at), extra.subarray(at + 4, end));
    at = end;
  }

  let wideAt = 0;
  const number = (at: number) => {
    const value = record.readUInt32LE(at);
    if (value !== 0xffffffff) return value;
    wideAt += 8;
    return Number(fields.get(0x0001)!.readBigUInt64LE(wideAt - 8));
  };
  const size = number(24);
  const compressedSize = number(20);
  const time = record.readUInt16LE(12);
  const date = record.readUInt16LE(14);
  const stamp = fields.get(0x5455);

  return {
    name: record.toString("utf8", 46, nameEnd),
    attributes: record.readUInt32LE(38),
    dosDate: new Date(
      1980 + (date >>> 9),
      ((date >>> 5) & 15) - 1,
      date & 31,
      time >>> 11,
      (time >>> 5) & 63,
      (time & 31) * 2,
    ),
    modifiedAt: stamp ? new Date(stamp.readInt32LE(1) * 1000) : null,
    crc: record.readUInt32LE(16),
    compressedSize,
    size,
    offset: number(42),
  };
}

async function readCentralEntries(zipPath: string): Promise<CentralEntry[]> {
  const handle = await fsp.open(zipPath, "r");
  try {
    const { size: fileSize } = await handle.stat();
    const read = async (start: number, length: number) =>
      (await handle.read(Buffer.alloc(length), 0, length, start)).buffer;

    let endAt = fileSize - 22;
    const end = await read(endAt, 22);
    expect(end.readUInt32LE(0)).toBe(0x06054b50);
    expect(end.readUInt16LE(20)).toBe(0);
    let count = end.readUInt16LE(10);
    let size = end.readUInt32LE(12);
    let start = end.readUInt32LE(16);
    if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) {
      const locator = await read(endAt - 20, 20);
      expect(locator.readUInt32LE(0)).toBe(0x07064b50);
      endAt = Number(locator.readBigUInt64LE(8));
      const wideEnd = await read(endAt, 56);
      expect(wideEnd.readUInt32LE(0)).toBe(0x06064b50);
      count = Number(wideEnd.readBigUInt64LE(32));
      size = Number(wideEnd.readBigUInt64LE(40));
      start = Number(wideEnd.readBigUInt64LE(48));
    }
    expect(start + size).toBe(endAt);

    const directory = await read(start, size);
    const entries: CentralEntry[] = [];
    let at = 0;
    while (at < size) {
      if (directory.readUInt32LE(at) !== 0x02014b50) {
        throw new Error(`broken directory record at ${at}`);
      }
      const next =
        at +
        46 +
        directory.readUInt16LE(at + 28) +
        directory.readUInt16LE(at + 30) +
        directory.readUInt16LE(at + 32);
      entries.push(parseCentralEntry(directory.subarray(at, next)));
      at = next;
    }
    expect(at).toBe(size);
    expect(entries).toHaveLength(count);
    return entries;
  } finally {
    await handle.close();
  }
}

async function inspect(
  zipPath: string,
  onData?: (entry: CentralEntry, chunk: Buffer) => void,
): Promise<Map<string, ArchivedFile>> {
  const entries = await readCentralEntries(zipPath);
  const reader = await openZipFile(zipPath);
  try {
    const files = new Map<string, ArchivedFile>();
    expect(reader.records).toHaveLength(entries.length);

    for (const [index, entry] of entries.entries()) {
      const record = reader.records[index];
      const { name, size, compressedSize } = record;
      if (name !== entry.name || files.has(name)) {
        throw new Error(`unexpected entry ${name}`);
      }
      if (size !== entry.size || compressedSize !== entry.compressedSize) {
        throw new Error(`wrong sizes of ${name}`);
      }

      const chunks: Buffer[] = [];
      let crc = 0;
      await reader.transfer(record, (chunk) => {
        crc = crc32(chunk, crc);
        if (onData) onData(entry, chunk);
        else chunks.push(Buffer.from(chunk));
      });
      if (crc !== entry.crc) throw new Error(`broken checksum of ${name}`);
      files.set(name, { entry, data: Buffer.concat(chunks) });
    }
    return files;
  } finally {
    await reader.close();
  }
}

function unixMode(entry: CentralEntry): number {
  return entry.attributes >>> 16;
}

function failure(code: string): NodeJS.ErrnoException {
  return Object.assign(new Error(`${code}: test failure`), { code });
}

describe("zip writer", () => {
  let root = "";
  let source = "";
  let target = "";

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-zip-writer-"));
    source = path.join(root, "World");
    target = path.join(root, "out", "world.zip");
    await fs.ensureDir(source);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.remove(root);
  });

  const put = (name: string, data: string | Buffer) =>
    fs.outputFile(path.join(source, ...name.split("/")), data);

  const archiveWorld = (
    options: {
      level?: number;
      signal?: AbortSignal;
      onProgress?: (bytes: number) => void;
    } = {},
  ) =>
    createZipArchive(
      [source],
      target,
      root,
      options.level ?? 6,
      undefined,
      undefined,
      options.onProgress,
      "",
      options.signal,
    );

  const leftovers = () => fs.readdir(path.dirname(target)).catch(() => []);

  const watchHandles = (
    prepare?: (file: string, handle: fsp.FileHandle) => void,
  ) => {
    const open = fsp.open.bind(fsp);
    const handles: fsp.FileHandle[] = [];
    vi.spyOn(fsp, "open").mockImplementation(async (file, flags, mode) => {
      const handle = await open(file, flags, mode);
      handles.push(handle);
      prepare?.(String(file), handle);
      return handle;
    });
    return () => handles.every((handle) => handle.fd === -1);
  };

  const isTemporary = (file: string) =>
    path.basename(file).startsWith(".grubie-zip-");

  it("stores a world so that every file comes back the same", async () => {
    const region = Buffer.concat([
      randomBytes(3 * CHUNK_BYTES + 17),
      Buffer.alloc(2 * CHUNK_BYTES),
    ]);
    const files: Record<string, Buffer> = {
      "level.dat": randomBytes(900),
      "region/r.0.0.mca": region,
      "region/r.0.1.mca": Buffer.alloc(8192),
      "data/exact.bin": randomBytes(CHUNK_BYTES),
      "data/over.bin": randomBytes(CHUNK_BYTES + 1),
      "data/empty.dat": Buffer.alloc(0),
      "advancements/a.json": Buffer.from("{}\n".repeat(5000)),
    };
    for (const [name, data] of Object.entries(files)) await put(name, data);

    await archiveWorld();

    const archived = await inspect(target);
    const names = [...archived.keys()].filter((name) => !name.endsWith("/"));
    expect(names.sort()).toEqual(
      Object.keys(files)
        .map((name) => `World/${name}`)
        .sort(),
    );
    for (const [name, data] of Object.entries(files)) {
      expect(archived.get(`World/${name}`)!.data.equals(data)).toBe(true);
    }

    const restored = path.join(root, "restored");
    await extractZip(target, restored);
    for (const [name, data] of Object.entries(files)) {
      const copy = await fs.readFile(path.join(restored, "World", name));
      expect(copy.equals(data)).toBe(true);
    }
    expect(await leftovers()).toEqual(["world.zip"]);
  });

  it("keeps Russian and long names, empty folders and modification times", async () => {
    const deep = Array.from(
      { length: 6 },
      (_, index) => `очень длинная папка с русским названием ${index}`,
    ).join("/");
    const modifiedAt = new Date(2021, 4, 9, 13, 37, 42);
    await put("Привет, мир — ёжик 🎮.txt", "привет");
    await put(`${deep}/файл.json`, "{}");
    await put(`${"d".repeat(200)}.txt`, "long");
    await fs.ensureDir(path.join(source, "пустая папка"));
    await fs.utimes(
      path.join(source, "Привет, мир — ёжик 🎮.txt"),
      modifiedAt,
      modifiedAt,
    );

    await archiveWorld();

    const archived = await inspect(target);
    const greeting = archived.get("World/Привет, мир — ёжик 🎮.txt")!;
    expect(greeting.data.toString()).toBe("привет");
    expect(greeting.entry.modifiedAt).toEqual(modifiedAt);
    expect(greeting.entry.dosDate).toEqual(modifiedAt);
    expect(unixMode(greeting.entry) & 0o170000).toBe(0o100000);
    expect(archived.get(`World/${deep}/файл.json`)!.data.toString()).toBe("{}");
    expect(archived.has(`World/${"d".repeat(200)}.txt`)).toBe(true);

    const empty = archived.get("World/пустая папка/")!;
    expect(empty.entry.attributes & 0x10).toBe(0x10);
    expect(unixMode(empty.entry) & 0o170000).toBe(0o040000);
  });

  it("clamps dates the format cannot hold", async () => {
    await put("ancient.txt", "a");
    await put("future.txt", "b");
    const dates: Record<string, Date> = {
      "ancient.txt": new Date(Date.UTC(1975, 0, 1)),
      "future.txt": new Date(Date.UTC(2150, 0, 1)),
    };
    watchHandles((file, handle) => {
      const mtime = dates[path.basename(file)];
      if (!mtime) return;
      const stat = handle.stat.bind(handle) as () => Promise<fs.Stats>;
      handle.stat = (async () =>
        Object.assign(await stat(), { mtime })) as typeof handle.stat;
    });

    await archiveWorld();

    const archived = await inspect(target);
    const dosYear = (name: string) =>
      archived.get(name)!.entry.dosDate.getFullYear();
    expect(dosYear("World/ancient.txt")).toBe(1980);
    expect(dosYear("World/future.txt")).toBe(2107);
  });

  it("writes sizes into the local headers", async () => {
    await put("big.txt", "0123456789".repeat(CHUNK_BYTES / 4));
    await put("small.txt", "small ".repeat(100));

    await archiveWorld();

    const raw = await fs.readFile(target);
    for (const { entry } of (await inspect(target)).values()) {
      const start = entry.offset;
      expect(raw.readUInt32LE(start)).toBe(0x04034b50);
      expect(raw.readUInt16LE(start + 6) & 0x8).toBe(0);
      expect(raw.readUInt32LE(start + 14)).toBe(entry.crc);
      expect(raw.readUInt32LE(start + 18)).toBe(entry.compressedSize);
      expect(raw.readUInt32LE(start + 22)).toBe(entry.size);
    }
  });

  it("applies the prefix, the filter and the entries from memory", async () => {
    await put("keep/a.txt", "a");
    await put("logs/latest.log", "secret");
    await put("logs/keep/b.txt", "b");
    const large = randomBytes(CHUNK_BYTES * 2 + 5);

    await createZipArchive(
      [source, path.join(root, "missing.txt")],
      target,
      root,
      9,
      (name) =>
        name === "World/logs" ||
        (name.startsWith("World/logs/") && !name.includes("keep")),
      [
        { name: "index.json", data: Buffer.from("{}") },
        { name: "nested\\large.bin", data: large },
        { name: "folder/", data: Buffer.alloc(0) },
      ],
      undefined,
      "overrides/",
    );

    const archived = await inspect(target);
    expect([...archived.keys()].sort()).toEqual([
      "folder/",
      "index.json",
      "nested/large.bin",
      "overrides/World/keep/",
      "overrides/World/keep/a.txt",
      "overrides/World/logs/keep/",
      "overrides/World/logs/keep/b.txt",
    ]);
    expect(archived.get("nested/large.bin")!.data.equals(large)).toBe(true);
  });

  it("reports progress up to the full size", async () => {
    await put("region/r.0.0.mca", randomBytes(CHUNK_BYTES * 3));
    await put("level.dat", randomBytes(1000));
    const seen: number[] = [];

    await archiveWorld({ onProgress: (bytes) => seen.push(bytes) });

    expect(seen.length).toBeGreaterThan(3);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(seen.at(-1)).toBe(CHUNK_BYTES * 3 + 1000);
  });

  it("needs ZIP64 for more than 65,535 entries", async () => {
    const data = Array.from({ length: 70_000 }, (_, index) => ({
      name: `d${index % 100}/${index}.txt`,
      data: Buffer.alloc(0),
    }));

    await writeZipArchive(target, { files: [], data, level: 6 });

    const entries = await listZipEntries(target, LARGE_ARCHIVE_LIMITS);
    expect(entries).toHaveLength(70_000);
    expect(entries.at(-1)!.name).toBe("d99/69999.txt");
    const raw = await fs.readFile(target);
    expect(raw.readUInt32LE(raw.length - 22 - 20)).toBe(0x07064b50);
    expect(raw.readUInt16LE(raw.length - 22 + 10)).toBe(0xffff);
  });

  it("keeps the plain ending for exactly 65,534 entries", async () => {
    const data = Array.from({ length: 65_534 }, (_, index) => ({
      name: `${index}`,
      data: Buffer.alloc(0),
    }));

    await writeZipArchive(target, { files: [], data, level: 6 });

    const raw = await fs.readFile(target);
    expect(raw.readUInt16LE(raw.length - 22 + 10)).toBe(65_534);
    expect(raw.readUInt32LE(raw.length - 22 - 20)).not.toBe(0x07064b50);
    expect(await listZipEntries(target, LARGE_ARCHIVE_LIMITS)).toHaveLength(
      65_534,
    );
  });

  it("refuses an entry without a name", async () => {
    const data = [{ name: "../", data: Buffer.from("x") }];

    await expect(
      writeZipArchive(target, { files: [], data, level: 6 }),
    ).rejects.toThrow("Invalid zip entry name");
    expect(await leftovers()).toEqual([]);
  });

  it("stores a link as a link and does not follow it", async () => {
    const outside = path.join(root, "outside");
    await fs.outputFile(path.join(outside, "secret.txt"), "secret");
    await put("level.dat", "level");
    await fs.symlink(outside, path.join(source, "linked"), "junction");

    await archiveWorld();

    const archived = await inspect(target);
    expect([...archived.keys()].sort()).toEqual([
      "World/level.dat",
      "World/linked",
    ]);
    const link = archived.get("World/linked")!;
    expect(unixMode(link.entry) & 0o170000).toBe(0o120000);
    expect(link.data.toString()).toBe("../outside");
  });

  it("does not put the archive into itself", async () => {
    await put("level.dat", "level");
    target = path.join(source, "exports", "world.zip");

    await archiveWorld();

    expect([...(await inspect(target)).keys()].sort()).toEqual([
      "World/exports/",
      "World/level.dat",
    ]);
  });

  describe("when a file changes during the copy", () => {
    const changeOnce = (name: string, change: (file: string) => unknown) => {
      let isChanged = false;
      watchHandles((file, handle) => {
        if (path.basename(file) !== name || isChanged) return;
        const read = handle.read.bind(handle) as (
          ...args: unknown[]
        ) => Promise<unknown>;
        handle.read = (async (...args: unknown[]) => {
          const result = await read(...args);
          if (!isChanged) {
            isChanged = true;
            await change(file);
          }
          return result;
        }) as typeof handle.read;
      });
    };

    it.each([
      ["small", 1000],
      ["large", CHUNK_BYTES * 3],
    ])("copies a %s file again after it has grown", async (_, size) => {
      const before = randomBytes(size);
      const added = randomBytes(5000);
      await put("a.mca", before);
      await put("z.txt", "after");
      changeOnce("a.mca", (file) => fs.appendFile(file, added));
      const seen: number[] = [];

      await archiveWorld({ onProgress: (bytes) => seen.push(bytes) });

      const archived = await inspect(target);
      expect(
        archived
          .get("World/a.mca")!
          .data.equals(Buffer.concat([before, added])),
      ).toBe(true);
      expect(archived.get("World/z.txt")!.data.toString()).toBe("after");
      expect(seen.at(-1)).toBe(size + 5000 + 5);
    });

    it("copies a file again after it has shrunk", async () => {
      const before = randomBytes(CHUNK_BYTES * 4);
      await put("a.mca", before);
      await put("z.txt", "after");
      changeOnce("a.mca", (file) => fs.truncate(file, CHUNK_BYTES + 100));

      await archiveWorld();

      const archived = await inspect(target);
      expect(
        archived
          .get("World/a.mca")!
          .data.equals(before.subarray(0, CHUNK_BYTES + 100)),
      ).toBe(true);
      expect(archived.get("World/z.txt")!.data.toString()).toBe("after");
    });

    it("finishes with a readable entry when a log never stops growing", async () => {
      await put("latest.log", "line\n".repeat(200_000));
      watchHandles((file, handle) => {
        if (path.basename(file) !== "latest.log") return;
        const stat = handle.stat.bind(handle) as () => Promise<fs.Stats>;
        handle.stat = (async () => {
          const stats = await stat();
          await fs.appendFile(file, "more\n");
          return stats;
        }) as typeof handle.stat;
      });

      await archiveWorld();

      const log = (await inspect(target)).get("World/latest.log")!;
      expect(log.data.length).toBeGreaterThanOrEqual(1_000_000);
      expect(log.data.length % 5).toBe(0);
    });
  });

  describe("when a file is missing or busy", () => {
    const failOpening = (name: string, code: string, times: number) => {
      const open = fsp.open.bind(fsp);
      let calls = 0;
      vi.spyOn(fsp, "open").mockImplementation(async (file, flags, mode) => {
        if (path.basename(String(file)) === name && calls < times) {
          calls++;
          throw failure(code);
        }
        return open(file, flags, mode);
      });
    };

    it("skips a file that disappeared after the listing", async () => {
      await put("level.dat", "level");
      await put("gone.tmp", "gone");
      failOpening("gone.tmp", "ENOENT", Infinity);

      await archiveWorld();

      expect([...(await inspect(target)).keys()]).toEqual(["World/level.dat"]);
    });

    it("picks up a file that was replaced at that moment", async () => {
      await put("level.dat", "level");
      await put("other.dat", "other");
      failOpening("level.dat", "ENOENT", 1);

      await archiveWorld();

      const archived = await inspect(target);
      expect(archived.get("World/level.dat")!.data.toString()).toBe("level");
      expect(archived.size).toBe(2);
    });

    it("fails when the whole world disappears", async () => {
      await put("a.dat", "a");
      await put("b.dat", "b");
      const files = ["a.dat", "b.dat"].map((name) => path.join(source, name));
      watchHandles((file) => {
        if (path.basename(file) === "a.dat") fs.removeSync(source);
      });

      await expect(
        createZipArchive(files, target, root, 6),
      ).rejects.toMatchObject({ code: "ENOENT" });
      expect(await leftovers()).toEqual([]);
    });

    it("waits for a file another program holds for a moment", async () => {
      await put("level.dat", "level");
      failOpening("level.dat", "EBUSY", 2);

      await archiveWorld();

      const archived = await inspect(target);
      expect(archived.get("World/level.dat")!.data.toString()).toBe("level");
    });

    it("fails instead of leaving out a file that stays busy", async () => {
      await put("level.dat", "level");
      await put("region.mca", "region");
      failOpening("region.mca", "EBUSY", Infinity);

      await expect(archiveWorld()).rejects.toMatchObject({ code: "EBUSY" });
      expect(await leftovers()).toEqual([]);
    });

    it("fails when a read breaks off", async () => {
      await put("region.mca", randomBytes(CHUNK_BYTES * 3));
      const isClosed = watchHandles((file, handle) => {
        if (path.basename(file) !== "region.mca") return;
        const read = handle.read.bind(handle) as (
          ...args: unknown[]
        ) => Promise<unknown>;
        let calls = 0;
        handle.read = (async (...args: unknown[]) => {
          calls++;
          if (calls > 1) throw failure("EIO");
          return read(...args);
        }) as typeof handle.read;
      });

      await expect(archiveWorld()).rejects.toMatchObject({ code: "EIO" });
      expect(isClosed()).toBe(true);
      expect(await leftovers()).toEqual([]);
    });
  });

  describe("when the archive cannot be finished", () => {
    const limitDisk = (freeBytes: number) =>
      watchHandles((file, handle) => {
        if (!isTemporary(file)) return;
        const write = handle.write.bind(handle) as (
          ...args: unknown[]
        ) => Promise<{ bytesWritten: number }>;
        let left = freeBytes;
        handle.write = (async (
          data: Buffer,
          offset: number,
          length: number,
          position: number,
        ) => {
          if (left === 0) throw failure("ENOSPC");
          const allowed = Math.min(left, length);
          left -= allowed;
          return write(data, offset, allowed, position);
        }) as typeof handle.write;
      });

    it("reports a full disk and keeps the previous archive", async () => {
      await put("region.mca", randomBytes(CHUNK_BYTES * 8));
      await fs.outputFile(target, "previous archive");
      const isClosed = limitDisk(CHUNK_BYTES * 3 + 11);

      await expect(archiveWorld()).rejects.toMatchObject({ code: "ENOSPC" });

      expect(isClosed()).toBe(true);
      expect(await leftovers()).toEqual(["world.zip"]);
      expect(await fs.readFile(target, "utf8")).toBe("previous archive");
    });

    it("finishes when the disk takes the data in small pieces", async () => {
      const region = randomBytes(CHUNK_BYTES * 5);
      await put("region.mca", region);
      watchHandles((file, handle) => {
        if (!isTemporary(file)) return;
        const write = handle.write.bind(handle) as (
          ...args: unknown[]
        ) => Promise<unknown>;
        handle.write = ((
          data: Buffer,
          offset: number,
          length: number,
          position: number,
        ) =>
          write(
            data,
            offset,
            Math.min(length, 100_003),
            position,
          )) as typeof handle.write;
      });

      await archiveWorld();

      const archived = await inspect(target);
      expect(archived.get("World/region.mca")!.data.equals(region)).toBe(true);
    });

    it("reports a disk that fills up on the last flush", async () => {
      await put("level.dat", "level");
      watchHandles((file, handle) => {
        if (isTemporary(file))
          handle.sync = async () => {
            throw failure("ENOSPC");
          };
      });

      await expect(archiveWorld()).rejects.toMatchObject({ code: "ENOSPC" });
      expect(await leftovers()).toEqual([]);
    });

    it("accepts a drive that has no flush", async () => {
      await put("level.dat", "level");
      watchHandles((file, handle) => {
        if (isTemporary(file))
          handle.sync = async () => {
            throw failure("EINVAL");
          };
      });

      await archiveWorld();
      expect((await inspect(target)).has("World/level.dat")).toBe(true);
    });

    it("waits until the finished archive can be moved into place", async () => {
      await put("level.dat", "level");
      const rename = fsp.rename.bind(fsp);
      let calls = 0;
      vi.spyOn(fsp, "rename").mockImplementation(async (from, to) => {
        calls++;
        if (calls < 3) throw failure("EPERM");
        await rename(from, to);
      });

      await archiveWorld();

      expect(calls).toBe(3);
      expect(await leftovers()).toEqual(["world.zip"]);
    });
  });

  describe("when it is cancelled", () => {
    const reason = new Error("the game is starting");

    it("does not start with an aborted signal", async () => {
      await put("level.dat", "level");

      await expect(
        archiveWorld({ signal: AbortSignal.abort(reason) }),
      ).rejects.toBe(reason);
      expect(await fs.pathExists(path.dirname(target))).toBe(false);
    });

    it("stops in the middle of a file and closes everything", async () => {
      await put("region.mca", randomBytes(CHUNK_BYTES * 20));
      const controller = new AbortController();
      const isClosed = watchHandles();
      let processed = 0;

      await expect(
        archiveWorld({
          signal: controller.signal,
          onProgress: (bytes) => {
            processed = bytes;
            if (bytes > CHUNK_BYTES * 4) controller.abort(reason);
          },
        }),
      ).rejects.toBe(reason);

      expect(processed).toBeLessThan(CHUNK_BYTES * 20);
      expect(isClosed()).toBe(true);
      expect(await leftovers()).toEqual([]);
    });

    it.each([1, 2, 3])(
      "leaves no archive when cancelled on the last byte, file %i",
      async (count) => {
        for (let index = 0; index < count; index++) {
          await put(`${index}.dat`, randomBytes(CHUNK_BYTES + index));
        }
        const total = count * CHUNK_BYTES + (count * (count - 1)) / 2;
        const controller = new AbortController();
        const isClosed = watchHandles();

        await expect(
          archiveWorld({
            signal: controller.signal,
            onProgress: (bytes) => {
              if (bytes === total) controller.abort(reason);
            },
          }),
        ).rejects.toBe(reason);

        expect(isClosed()).toBe(true);
        expect(await leftovers()).toEqual([]);
      },
    );

    it("leaves no archive when cancelled during the final flush", async () => {
      await put("level.dat", "level");
      const controller = new AbortController();
      const isClosed = watchHandles((file, handle) => {
        if (!isTemporary(file)) return;
        const sync = handle.sync.bind(handle);
        handle.sync = async () => {
          await sync();
          controller.abort(reason);
        };
      });

      await expect(archiveWorld({ signal: controller.signal })).rejects.toBe(
        reason,
      );
      expect(isClosed()).toBe(true);
      expect(await leftovers()).toEqual([]);
    });

    it("stops waiting for a busy file", async () => {
      await put("level.dat", "level");
      const controller = new AbortController();
      const open = fsp.open.bind(fsp);
      vi.spyOn(fsp, "open").mockImplementation(async (file, flags, mode) => {
        if (path.basename(String(file)) !== "level.dat") {
          return open(file, flags, mode);
        }
        controller.abort(reason);
        throw failure("EBUSY");
      });

      await expect(archiveWorld({ signal: controller.signal })).rejects.toBe(
        reason,
      );
      expect(await leftovers()).toEqual([]);
    });
  });

  it("sweeps unfinished archives left by a crash", async () => {
    await put("level.dat", "level");
    const directory = path.dirname(target);
    const old = path.join(directory, `.grubie-zip-${randomUUID()}.tmp`);
    const fresh = path.join(directory, `.grubie-zip-${randomUUID()}.tmp`);
    const foreign = path.join(directory, "notes.tmp");
    const longAgo = new Date(Date.now() - 3 * 60 * 60 * 1000);
    for (const file of [old, fresh, foreign]) await fs.outputFile(file, "x");
    await fs.utimes(old, longAgo, longAgo);
    await fs.utimes(foreign, longAgo, longAgo);

    await archiveWorld();

    expect((await leftovers()).sort()).toEqual(
      [path.basename(fresh), "notes.tmp", "world.zip"].sort(),
    );
  });

  describe.runIf(runsLargeFiles)("with files over 4 GB", () => {
    it(
      "stores and returns every byte",
      async () => {
        const block = Buffer.concat([
          randomBytes(60 * 1024 * 1024),
          Buffer.alloc(4 * 1024 * 1024, "grubie "),
        ]);
        const blocks = 72;
        const huge = path.join(source, "huge.mca");
        const handle = await fsp.open(huge, "w");
        let expected = 0;
        for (let index = 0; index < blocks; index++) {
          block.writeUInt32LE(index, 0);
          expected = crc32(block, expected);
          await handle.write(block);
        }
        await handle.close();
        await put("z-last.txt", "after the big one");

        await archiveWorld({ level: 1 });

        let received = 0;
        let last = "";
        const archived = await inspect(target, (entry, chunk) => {
          if (entry.name === "World/huge.mca") received += chunk.length;
          else last += chunk.toString();
        });
        const entry = archived.get("World/huge.mca")!.entry;
        expect(entry.compressedSize).toBeGreaterThan(0xffffffff);
        expect(received).toBe(block.length * blocks);
        expect(entry.size).toBe(block.length * blocks);
        expect(entry.crc).toBe(expected);
        expect(last).toBe("after the big one");
      },
      30 * 60 * 1000,
    );
  });
});
