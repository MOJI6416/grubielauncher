import { randomUUID } from "crypto";
import { promises as fsp, type Dirent, type Stats } from "fs";
import path from "path";
import { pipeline } from "stream/promises";
import { setTimeout as delay } from "timers/promises";
import { promisify } from "util";
import { crc32, createDeflateRaw, deflateRaw, type ZlibOptions } from "zlib";

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;
const ZIP64_END_SIGNATURE = 0x06064b50;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;

const LOCAL_HEADER_BYTES = 30;
const CENTRAL_HEADER_BYTES = 46;
const END_BYTES = 22;
const ZIP64_END_BYTES = 56;
const ZIP64_LOCATOR_BYTES = 20;

const VERSION_BASIC = 20;
const VERSION_ZIP64 = 45;
const MADE_BY_UNIX = (3 << 8) | VERSION_ZIP64;
const UTF8_NAMES = 0x0800;
const METHOD_STORED = 0;
const METHOD_DEFLATED = 8;
const ZIP64_EXTRA_ID = 0x0001;
const TIMESTAMP_EXTRA_ID = 0x5455;
const HAS_MODIFIED_TIME = 1;

const MAX_UINT16 = 0xffff;
const MAX_UINT32 = 0xffffffff;
const MAX_INT32 = 0x7fffffff;
const LARGE_ENTRY_BYTES = 0xf0000000;

const DOS_DIRECTORY = 0x10;
const DOS_ARCHIVE = 0x20;
const DOS_EPOCH = 0x00210000;
const DOS_MIN_YEAR = 1980;
const DOS_MAX_YEAR = 2107;

const MODE_FILE = 0o100000;
const MODE_DIRECTORY = 0o040000;
const MODE_LINK = 0o120000;
const isWindows = process.platform === "win32";
const PERMISSIONS = isWindows ? 0o777 : 0o7777;
const LINK_PERMISSIONS = 0o777;
const DEFAULT_FILE_PERMISSIONS = 0o644;
const DEFAULT_DIRECTORY_PERMISSIONS = 0o755;

const CHUNK_BYTES = 512 * 1024;
const OUTPUT_BUFFER_BYTES = 1024 * 1024;
const DEFLATE_OUTPUT_BYTES = 128 * 1024;
const MIN_DEFLATE_OUTPUT_BYTES = 64;

const SCAN_CONCURRENCY = 32;
const SOURCE_RETRY_DELAYS_MS = [100, 400];
const RENAME_RETRY_DELAYS_MS = [50, 100, 200, 400, 800, 1600];
const BUSY_CODES = new Set(["EBUSY", "EPERM", "EACCES"]);
const MISSING_CODES = new Set(["ENOENT", "ENOTDIR"]);
const UNSAVED_CODES = new Set(["EIO", "ENOSPC", "EDQUOT"]);

const TEMPORARY_PATTERN = /^\.grubie-zip-[0-9a-f-]{36}\.tmp$/;
const ABANDONED_AGE_MS = 60 * 60 * 1000;

const EMPTY = Buffer.alloc(0);
const deflateRawAsync = promisify<Buffer, ZlibOptions, Buffer>(deflateRaw);
const sweptDirectories = new Set<string>();

export interface ZipFileSource {
  path: string;
  name: string;
}

export interface ZipDataSource {
  name: string;
  data: Buffer;
}

export interface ZipWriteOptions {
  files: readonly ZipFileSource[];
  data?: readonly ZipDataSource[];
  level: number;
  prefix?: string;
  shouldSkip?: (name: string) => boolean;
  onProgress?: (processedBytes: number) => void;
  signal?: AbortSignal;
}

type ItemKind = "file" | "directory" | "link" | "other";

interface SourceItem extends ZipFileSource {
  kind: ItemKind;
  root: string;
}

type ContentReader = (target: Buffer, position: number) => Promise<Buffer>;

interface ZipEntry {
  name: Buffer;
  mode: number;
  modifiedAt: Date;
  isLarge: boolean;
  isDeflated: boolean;
  offset: number;
  crc: number;
  size: number;
  compressedSize: number;
}

function hasCode(error: unknown, codes: ReadonlySet<string>): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return typeof code === "string" && codes.has(code);
}

function kindOf(stats: Stats | Dirent): ItemKind {
  if (stats.isFile()) return "file";
  if (stats.isDirectory()) return "directory";
  return stats.isSymbolicLink() ? "link" : "other";
}

function createEntry(name: string, mode: number, modifiedAt: Date): ZipEntry {
  const normalized = name
    .replace(/[\\/]+/g, "/")
    .replace(/^[A-Za-z]:(?=\/)/, "")
    .replace(/^(?:\.\.\/|\/)+/, "");
  const encoded = Buffer.from(normalized, "utf8");

  if (encoded.length === 0 || encoded.length > MAX_UINT16) {
    throw new Error(`Invalid zip entry name: "${name}"`);
  }

  return {
    name: encoded,
    mode,
    modifiedAt,
    isLarge: false,
    isDeflated: false,
    offset: 0,
    crc: 0,
    size: 0,
    compressedSize: 0,
  };
}

function dosDateTime(date: Date): number {
  const year = date.getFullYear();
  if (!(year >= DOS_MIN_YEAR)) return DOS_EPOCH;

  const day =
    ((Math.min(year, DOS_MAX_YEAR) - DOS_MIN_YEAR) << 9) |
    ((date.getMonth() + 1) << 5) |
    date.getDate();
  const time =
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    (date.getSeconds() >> 1);

  return ((day << 16) | time) >>> 0;
}

function timestampExtra(date: Date): Buffer {
  const seconds = Math.floor(date.getTime() / 1000);
  if (!(Math.abs(seconds) <= MAX_INT32)) return EMPTY;

  const extra = Buffer.alloc(9);
  extra.writeUInt16LE(TIMESTAMP_EXTRA_ID, 0);
  extra.writeUInt16LE(extra.length - 4, 2);
  extra.writeUInt8(HAS_MODIFIED_TIME, 4);
  extra.writeInt32LE(seconds, 5);
  return extra;
}

function zip64Extra(values: number[]): Buffer {
  if (values.length === 0) return EMPTY;

  const extra = Buffer.alloc(4 + values.length * 8);
  extra.writeUInt16LE(ZIP64_EXTRA_ID, 0);
  extra.writeUInt16LE(extra.length - 4, 2);
  values.forEach((value, index) =>
    extra.writeBigUInt64LE(BigInt(value), 4 + index * 8),
  );
  return extra;
}

function writeSharedFields(
  header: Buffer,
  start: number,
  entry: ZipEntry,
  isZip64: boolean,
  hidesSizes: boolean,
  extraLength: number,
): void {
  const clamp = (size: number) =>
    hidesSizes ? MAX_UINT32 : Math.min(size, MAX_UINT32);

  header.writeUInt16LE(isZip64 ? VERSION_ZIP64 : VERSION_BASIC, start);
  header.writeUInt16LE(UTF8_NAMES, start + 2);
  header.writeUInt16LE(
    entry.isDeflated ? METHOD_DEFLATED : METHOD_STORED,
    start + 4,
  );
  header.writeUInt32LE(dosDateTime(entry.modifiedAt), start + 6);
  header.writeUInt32LE(entry.crc, start + 10);
  header.writeUInt32LE(clamp(entry.compressedSize), start + 14);
  header.writeUInt32LE(clamp(entry.size), start + 18);
  header.writeUInt16LE(entry.name.length, start + 22);
  header.writeUInt16LE(extraLength, start + 24);
}

function localHeader(entry: ZipEntry): Buffer {
  const extra = Buffer.concat([
    zip64Extra(entry.isLarge ? [entry.size, entry.compressedSize] : []),
    timestampExtra(entry.modifiedAt),
  ]);

  const header = Buffer.alloc(LOCAL_HEADER_BYTES);
  header.writeUInt32LE(LOCAL_SIGNATURE, 0);
  writeSharedFields(
    header,
    4,
    entry,
    entry.isLarge,
    entry.isLarge,
    extra.length,
  );
  return Buffer.concat([header, entry.name, extra]);
}

function centralHeader(entry: ZipEntry): Buffer {
  const wideValues = [entry.size, entry.compressedSize, entry.offset].filter(
    (value) => value >= MAX_UINT32,
  );
  const extra = Buffer.concat([
    zip64Extra(wideValues),
    timestampExtra(entry.modifiedAt),
  ]);
  const isDirectory = (entry.mode & MODE_DIRECTORY) === MODE_DIRECTORY;

  const header = Buffer.alloc(CENTRAL_HEADER_BYTES);
  header.writeUInt32LE(CENTRAL_SIGNATURE, 0);
  header.writeUInt16LE(MADE_BY_UNIX, 4);
  writeSharedFields(
    header,
    6,
    entry,
    entry.isLarge || wideValues.length > 0,
    false,
    extra.length,
  );
  header.writeUInt32LE(
    ((entry.mode << 16) | (isDirectory ? DOS_DIRECTORY : DOS_ARCHIVE)) >>> 0,
    38,
  );
  header.writeUInt32LE(Math.min(entry.offset, MAX_UINT32), 42);
  return Buffer.concat([header, entry.name, extra]);
}

function endRecords(count: number, offset: number, size: number): Buffer {
  const end = Buffer.alloc(END_BYTES);
  end.writeUInt32LE(END_SIGNATURE, 0);
  end.writeUInt16LE(Math.min(count, MAX_UINT16), 8);
  end.writeUInt16LE(Math.min(count, MAX_UINT16), 10);
  end.writeUInt32LE(Math.min(size, MAX_UINT32), 12);
  end.writeUInt32LE(Math.min(offset, MAX_UINT32), 16);

  const isSmall =
    count < MAX_UINT16 && offset < MAX_UINT32 && size < MAX_UINT32;
  if (isSmall) return end;

  const wide = Buffer.alloc(ZIP64_END_BYTES);
  wide.writeUInt32LE(ZIP64_END_SIGNATURE, 0);
  wide.writeBigUInt64LE(BigInt(ZIP64_END_BYTES - 12), 4);
  wide.writeUInt16LE(MADE_BY_UNIX, 12);
  wide.writeUInt16LE(VERSION_ZIP64, 14);
  wide.writeBigUInt64LE(BigInt(count), 24);
  wide.writeBigUInt64LE(BigInt(count), 32);
  wide.writeBigUInt64LE(BigInt(size), 40);
  wide.writeBigUInt64LE(BigInt(offset), 48);

  const locator = Buffer.alloc(ZIP64_LOCATOR_BYTES);
  locator.writeUInt32LE(ZIP64_LOCATOR_SIGNATURE, 0);
  locator.writeBigUInt64LE(BigInt(offset + size), 8);
  locator.writeUInt32LE(1, 16);

  return Buffer.concat([wide, locator, end]);
}

async function writeFully(
  handle: fsp.FileHandle,
  data: Buffer,
  position: number,
): Promise<void> {
  let written = 0;
  while (written < data.length) {
    const { bytesWritten } = await handle.write(
      data,
      written,
      data.length - written,
      position + written,
    );
    if (bytesWritten === 0) throw new Error("Cannot write the zip archive");
    written += bytesWritten;
  }
}

async function readFully(
  handle: fsp.FileHandle,
  target: Buffer,
  position: number,
): Promise<Buffer> {
  let filled = 0;
  while (filled < target.length) {
    const { bytesRead } = await handle.read(
      target,
      filled,
      target.length - filled,
      position + filled,
    );
    if (bytesRead === 0) break;
    filled += bytesRead;
  }
  return target.subarray(0, filled);
}

class ZipOutput {
  private readonly buffer = Buffer.allocUnsafe(OUTPUT_BUFFER_BYTES);
  private buffered = 0;
  private flushed = 0;
  private written = 0;

  constructor(private readonly handle: fsp.FileHandle) {}

  get position(): number {
    return this.flushed + this.buffered;
  }

  async append(data: Buffer): Promise<void> {
    let taken = 0;
    while (taken < data.length) {
      const copied = data.copy(this.buffer, this.buffered, taken);
      taken += copied;
      this.buffered += copied;
      if (this.buffered === this.buffer.length) await this.flush();
    }
  }

  async patch(position: number, data: Buffer): Promise<void> {
    const onDisk = Math.min(Math.max(this.flushed - position, 0), data.length);
    const stored = data.subarray(0, onDisk);
    const pending = data.subarray(onDisk);

    if (stored.length > 0) await writeFully(this.handle, stored, position);
    if (pending.length > 0) {
      pending.copy(this.buffer, position + onDisk - this.flushed);
    }
  }

  rewind(position: number): void {
    this.buffered = Math.max(position - this.flushed, 0);
    this.flushed = Math.min(position, this.flushed);
  }

  async finish(): Promise<void> {
    await this.flush();
    if (this.written > this.position) {
      await this.handle.truncate(this.position);
    }
    await this.handle.sync().catch((error) => {
      if (hasCode(error, UNSAVED_CODES)) throw error;
    });
  }

  private async flush(): Promise<void> {
    await writeFully(
      this.handle,
      this.buffer.subarray(0, this.buffered),
      this.flushed,
    );
    this.flushed += this.buffered;
    this.written = Math.max(this.written, this.flushed);
    this.buffered = 0;
  }
}

async function probeKind(target: string): Promise<ItemKind | null> {
  try {
    return kindOf(await fsp.lstat(target));
  } catch (error) {
    if (hasCode(error, MISSING_CODES)) return null;
    throw error;
  }
}

async function scanFiles(
  files: readonly ZipFileSource[],
  signal?: AbortSignal,
): Promise<SourceItem[]> {
  const items: SourceItem[] = [];

  for (let start = 0; start < files.length; start += SCAN_CONCURRENCY) {
    signal?.throwIfAborted();
    const batch = files.slice(start, start + SCAN_CONCURRENCY);
    const kinds = await Promise.all(batch.map((file) => probeKind(file.path)));

    batch.forEach((file, index) => {
      const kind = kinds[index];
      if (kind === null) return;
      const root = kind === "directory" ? file.path : path.dirname(file.path);
      items.push({ ...file, kind, root });
    });
  }

  return items;
}

async function listChildren(parent: SourceItem): Promise<SourceItem[]> {
  const children: SourceItem[] = [];

  const dirents = await fsp.readdir(parent.path, { withFileTypes: true });
  for (const dirent of dirents) {
    const childPath = path.join(parent.path, dirent.name);
    const isPlain = dirent.isFile() || dirent.isDirectory();
    const kind = isPlain ? kindOf(dirent) : await probeKind(childPath);
    if (kind === null) continue;

    children.push({
      path: childPath,
      name: `${parent.name}/${dirent.name}`,
      kind,
      root: parent.root,
    });
  }

  return children;
}

class ZipBuilder {
  private readonly scratch = Buffer.allocUnsafe(CHUNK_BYTES);
  private readonly directory: Buffer[] = [];
  private readonly prefix: string;
  private missing: SourceItem[] = [];
  private processedBytes = 0;

  constructor(
    private readonly output: ZipOutput,
    private readonly outputName: string,
    private readonly options: ZipWriteOptions,
  ) {
    this.prefix = options.prefix ?? "";
  }

  async build(items: readonly SourceItem[]): Promise<void> {
    for (const item of items) {
      if (item.kind !== "directory") {
        await this.addItem(item);
      } else if (!this.isSkipped(item)) {
        await this.addItems(await listChildren(item));
      }
    }
    await this.retryMissing();

    for (const source of this.options.data ?? []) {
      this.options.signal?.throwIfAborted();
      await this.addData(source);
    }

    const offset = this.output.position;
    for (const header of this.directory) await this.output.append(header);
    const size = this.output.position - offset;
    await this.output.append(endRecords(this.directory.length, offset, size));
    await this.output.finish();
  }

  private async addItems(items: readonly SourceItem[]): Promise<void> {
    for (const item of items) await this.addItem(item);
  }

  private async addItem(item: SourceItem): Promise<void> {
    this.options.signal?.throwIfAborted();
    if (path.basename(item.path) === this.outputName) return;

    try {
      if (item.kind === "directory") await this.addDirectory(item);
      else if (this.isSkipped(item)) return;
      else if (item.kind === "file") await this.addFile(item);
      else if (item.kind === "link") await this.addLink(item);
    } catch (error) {
      if (!hasCode(error, MISSING_CODES)) throw error;
      this.missing.push(item);
    }
  }

  private async retryMissing(): Promise<void> {
    for (const item of this.missing) {
      this.missing = [];
      await this.addItem(item);
      if (this.missing.length > 0) await fsp.access(item.root);
    }
  }

  private isSkipped(item: SourceItem): boolean {
    return this.options.shouldSkip?.(item.name) ?? false;
  }

  private async addDirectory(item: SourceItem): Promise<void> {
    const stats = await fsp.lstat(item.path);
    const children = await listChildren(item);

    if (!this.isSkipped(item)) {
      const permissions = isWindows
        ? DEFAULT_DIRECTORY_PERMISSIONS
        : stats.mode & PERMISSIONS;
      const entry = createEntry(
        `${this.prefix}${item.name}/`,
        MODE_DIRECTORY | permissions,
        stats.mtime,
      );
      await this.writeWhole(entry, EMPTY);
      this.commit(entry);
    }

    await this.addItems(children);
  }

  private async addLink(item: SourceItem): Promise<void> {
    const directory = path.dirname(item.path);
    const stats = await fsp.lstat(item.path);
    const target = path.resolve(directory, await fsp.readlink(item.path));
    const relative = path.relative(directory, target).replace(/\\/g, "/");

    const entry = createEntry(
      `${this.prefix}${item.name}`,
      MODE_LINK | LINK_PERMISSIONS,
      stats.mtime,
    );
    await this.writeWhole(entry, Buffer.from(relative, "utf8"));
    this.commit(entry);
  }

  private async addData(source: ZipDataSource): Promise<void> {
    const { name, data } = source;
    const mode = /[\\/]$/.test(name)
      ? MODE_DIRECTORY | DEFAULT_DIRECTORY_PERMISSIONS
      : MODE_FILE | DEFAULT_FILE_PERMISSIONS;
    const entry = createEntry(name, mode, new Date());

    if (data.length > CHUNK_BYTES) {
      await this.writeStreamed(entry, data.length, async (target, position) =>
        data.subarray(position, position + target.length),
      );
    } else {
      await this.writeWhole(entry, data);
    }
    this.commit(entry);
  }

  private async addFile(item: SourceItem): Promise<void> {
    for (const delayMs of SOURCE_RETRY_DELAYS_MS) {
      if (await this.tryFile(item, false)) return;
      await delay(delayMs, undefined, { signal: this.options.signal });
    }
    await this.tryFile(item, true);
  }

  private async tryFile(item: SourceItem, isFinal: boolean): Promise<boolean> {
    const start = this.output.position;
    const processedBefore = this.processedBytes;
    let failure: unknown = null;

    try {
      const { entry, isUnchanged } = await this.copyFile(item);
      if (isUnchanged || isFinal) {
        this.commit(entry);
        return true;
      }
    } catch (error) {
      failure = error;
    }

    this.output.rewind(start);
    this.processedBytes = processedBefore;
    if (failure && (isFinal || !hasCode(failure, BUSY_CODES))) throw failure;
    return false;
  }

  private async copyFile(
    item: SourceItem,
  ): Promise<{ entry: ZipEntry; isUnchanged: boolean }> {
    const handle = await fsp.open(item.path, "r");

    try {
      const before = await handle.stat();
      const entry = createEntry(
        `${this.prefix}${item.name}`,
        MODE_FILE | (before.mode & PERMISSIONS),
        before.mtime,
      );

      const read: ContentReader = async (target, position) => {
        const data = await readFully(handle, target, position);
        this.reportProgress(data.length);
        return data;
      };

      if (before.size > CHUNK_BYTES) {
        await this.writeStreamed(entry, before.size, read);
      } else {
        const target = this.scratch.subarray(0, before.size);
        await this.writeWhole(entry, await read(target, 0));
      }

      const after = await handle.stat();
      const isUnchanged =
        after.size === before.size && after.mtimeMs === before.mtimeMs;
      return { entry, isUnchanged };
    } finally {
      await handle.close().catch(() => undefined);
    }
  }

  private async writeWhole(entry: ZipEntry, data: Buffer): Promise<void> {
    const packed =
      data.length > 0
        ? await deflateRawAsync(data, {
            level: this.options.level,
            chunkSize: Math.max(data.length, MIN_DEFLATE_OUTPUT_BYTES),
          })
        : data;

    entry.isDeflated = packed.length < data.length;
    const body = entry.isDeflated ? packed : data;
    entry.crc = crc32(data);
    entry.size = data.length;
    entry.compressedSize = body.length;
    entry.offset = this.output.position;

    await this.output.append(localHeader(entry));
    await this.output.append(body);
  }

  private async writeStreamed(
    entry: ZipEntry,
    maxSize: number,
    read: ContentReader,
  ): Promise<void> {
    const { output, scratch } = this;
    const deflate = createDeflateRaw({
      level: this.options.level,
      chunkSize: DEFLATE_OUTPUT_BYTES,
    });

    entry.isDeflated = true;
    entry.isLarge = maxSize >= LARGE_ENTRY_BYTES;
    entry.offset = output.position;
    await output.append(localHeader(entry));
    const bodyStart = output.position;

    await pipeline(
      async function* () {
        while (entry.size < maxSize) {
          const isScratchFree = deflate.writableLength === 0;
          const target = isScratchFree
            ? scratch
            : Buffer.allocUnsafe(CHUNK_BYTES);
          const wanted = target.subarray(0, maxSize - entry.size);
          const chunk = await read(wanted, entry.size);
          if (chunk.length === 0) return;
          entry.crc = crc32(chunk, entry.crc);
          entry.size += chunk.length;
          yield chunk;
        }
      },
      deflate,
      async (packed: AsyncIterable<Buffer>) => {
        for await (const chunk of packed) await output.append(chunk);
      },
      { signal: this.options.signal },
    );

    entry.compressedSize = output.position - bodyStart;
    await output.patch(entry.offset, localHeader(entry));
  }

  private commit(entry: ZipEntry): void {
    this.directory.push(centralHeader(entry));
  }

  private reportProgress(bytes: number): void {
    this.processedBytes += bytes;
    this.options.onProgress?.(this.processedBytes);
  }
}

async function removeAbandonedArchives(directory: string): Promise<void> {
  if (sweptDirectories.has(directory)) return;
  sweptDirectories.add(directory);

  const names = await fsp.readdir(directory).catch(() => []);
  for (const name of names) {
    if (!TEMPORARY_PATTERN.test(name)) continue;
    const target = path.join(directory, name);
    const stats = await fsp.stat(target).catch(() => null);
    if (!stats || Date.now() - stats.mtimeMs < ABANDONED_AGE_MS) continue;
    await fsp.rm(target, { force: true }).catch(() => undefined);
  }
}

async function moveIntoPlace(
  source: string,
  target: string,
  signal?: AbortSignal,
): Promise<void> {
  for (const delayMs of RENAME_RETRY_DELAYS_MS) {
    signal?.throwIfAborted();
    try {
      await fsp.rename(source, target);
      return;
    } catch (error) {
      if (!hasCode(error, BUSY_CODES)) throw error;
    }
    await delay(delayMs, undefined, { signal });
  }
  await fsp.rename(source, target);
}

export async function writeZipArchive(
  outputPath: string,
  options: ZipWriteOptions,
): Promise<void> {
  const { files, signal } = options;
  signal?.throwIfAborted();

  const directory = path.dirname(path.resolve(outputPath));
  await fsp.mkdir(directory, { recursive: true });
  await removeAbandonedArchives(directory);
  const temporaryName = `.grubie-zip-${randomUUID()}.tmp`;
  const temporaryPath = path.join(directory, temporaryName);

  try {
    const items = await scanFiles(files, signal);
    const handle = await fsp.open(temporaryPath, "wx");
    try {
      const output = new ZipOutput(handle);
      await new ZipBuilder(output, temporaryName, options).build(items);
    } finally {
      await handle.close();
    }
    await moveIntoPlace(temporaryPath, outputPath, signal);
  } catch (error) {
    await fsp.rm(temporaryPath, { force: true }).catch(() => undefined);
    throw signal?.aborted ? signal.reason : error;
  }
}
