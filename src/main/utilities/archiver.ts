import { promises as fsp } from "fs";
import fs from "fs-extra";
import path from "path";
import { getSafeExtractPath } from "./archivePaths";
import { detachHardLink } from "./contentStore";
import { writeFully } from "./zipFormat";
import {
  hasMismatchedSizes,
  openZipBuffer,
  openZipFile,
  type ZipReader,
  type ZipRecord,
} from "./zipReader";
import { writeZipArchive } from "./zipWriter";

export { getSafeExtractPath };

const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024;
const DIRECTORY_LIMITS = { maxEntries: 100_000 };
const MAX_ENTRY_BYTES = 256 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 4 * 1024 * 1024 * 1024;
const MAX_COMPRESSION_RATIO = 200;
const MIN_RATIO_CHECK_BYTES = 4 * 1024 * 1024;
const EXTRACT_CONCURRENCY = 8;

export interface ArchiveLimits {
  maxArchiveBytes?: number;
  maxTotalUncompressedBytes?: number;
}

export interface StreamArchiveLimits {
  maxArchiveBytes: number;
  maxTotalUncompressedBytes: number;
  isOwnArchive?: boolean;
}

export const LARGE_ARCHIVE_LIMITS: StreamArchiveLimits = {
  maxArchiveBytes: 16 * 1024 * 1024 * 1024,
  maxTotalUncompressedBytes: 64 * 1024 * 1024 * 1024,
};

export interface ZipEntryInfo {
  name: string;
  isDirectory: boolean;
  size: number;
  compressedSize: number;
}

export type ExtractProgressListener = (
  processedBytes: number,
  totalBytes: number,
) => void;

interface DirectoryLimits {
  maxEntryBytes: number;
  maxTotalUncompressedBytes: number;
  allowEncrypted?: boolean;
  allowsAnyRatio?: boolean;
}

export interface ZipArchiveEntry {
  readonly entryName: string;
  readonly isDirectory: boolean;
  readonly size: number;
  readonly compressedSize: number;
}

export interface ZipArchive {
  getEntries(): readonly ZipArchiveEntry[];
  getEntry(name: string): ZipArchiveEntry | null;
  close(): void;
}

const entrySources = new WeakMap<
  ZipArchiveEntry,
  { reader: ZipReader; record: ZipRecord }
>();

function assertEntrySizes(
  name: string,
  size: number,
  compressedSize: number,
  maxEntryBytes: number,
): void {
  if (!Number.isSafeInteger(size) || size < 0 || size > maxEntryBytes) {
    throw new Error(`Zip entry exceeds size limit: "${name}"`);
  }

  if (size > 0 && compressedSize <= 0) {
    throw new Error(`Invalid compressed zip entry: "${name}"`);
  }
}

function assertEntryRatio(
  name: string,
  size: number,
  compressedSize: number,
): void {
  if (
    size >= MIN_RATIO_CHECK_BYTES &&
    compressedSize > 0 &&
    size / compressedSize > MAX_COMPRESSION_RATIO
  ) {
    throw new Error(`Suspicious zip compression ratio: "${name}"`);
  }
}

async function assertArchiveFile(zipPath: string, maxArchiveBytes: number) {
  const stats = await fs.stat(zipPath);
  if (!stats.isFile() || stats.size > maxArchiveBytes) {
    throw new Error("Zip archive exceeds compressed size limit");
  }
}

async function openChecked(
  opening: Promise<ZipReader>,
  limits: DirectoryLimits,
): Promise<ZipReader> {
  const reader = await opening;
  try {
    assertDirectory(reader.records, limits);
    return reader;
  } catch (error) {
    await reader.close();
    throw error;
  }
}

function toArchive(reader: ZipReader): ZipArchive {
  const entries: ZipArchiveEntry[] = [];
  const byName = new Map<string, ZipArchiveEntry>();
  const bySlashedName = new Map<string, ZipArchiveEntry>();

  const createEntry = (record: ZipRecord, name: string, isDirectory: boolean) => {
    const { size, compressedSize } = record;
    const entry = { entryName: name, isDirectory, size, compressedSize };
    entrySources.set(entry, { reader, record });
    return entry;
  };

  for (const record of reader.records) {
    const entry = createEntry(record, record.name, record.isDirectory);
    entries.push(entry);
    byName.set(entry.entryName, entry);
    if (record.isDirectory && record.size > 0) {
      const name = record.name.slice(0, -1);
      bySlashedName.set(name, createEntry(record, name, false));
    }
  }

  return {
    getEntries: () => entries,
    getEntry: (name) => byName.get(name) ?? bySlashedName.get(name) ?? null,
    close: () => void reader.close().catch(() => undefined),
  };
}

function archiveLimits(limits?: ArchiveLimits): DirectoryLimits {
  return {
    maxEntryBytes: MAX_ENTRY_BYTES,
    maxTotalUncompressedBytes:
      limits?.maxTotalUncompressedBytes ?? MAX_TOTAL_UNCOMPRESSED_BYTES,
    allowEncrypted: true,
  };
}

export async function openArchive(
  zipPath: string,
  limits?: ArchiveLimits,
): Promise<ZipArchive> {
  await assertArchiveFile(zipPath, limits?.maxArchiveBytes ?? MAX_ARCHIVE_BYTES);
  const opening = openZipFile(zipPath, DIRECTORY_LIMITS);
  return toArchive(await openChecked(opening, archiveLimits(limits)));
}

export async function openArchiveBuffer(
  data: Buffer,
  limits?: ArchiveLimits,
): Promise<ZipArchive> {
  if (data.length > (limits?.maxArchiveBytes ?? MAX_ARCHIVE_BYTES)) {
    throw new Error("Zip archive exceeds compressed size limit");
  }

  const opening = openZipBuffer(data, DIRECTORY_LIMITS);
  return toArchive(await openChecked(opening, archiveLimits(limits)));
}

export async function withArchive<T>(
  zipPath: string,
  use: (archive: ZipArchive) => Promise<T> | T,
  limits?: ArchiveLimits,
): Promise<T> {
  const archive = await openArchive(zipPath, limits);
  try {
    return await use(archive);
  } finally {
    archive.close();
  }
}

export async function readEntryData(entry: ZipArchiveEntry): Promise<Buffer> {
  if (entry.isDirectory) return Buffer.alloc(0);
  assertEntrySizes(
    entry.entryName,
    entry.size,
    entry.compressedSize,
    MAX_ENTRY_BYTES,
  );
  assertEntryRatio(entry.entryName, entry.size, entry.compressedSize);

  const source = entrySources.get(entry);
  if (!source) throw new Error(`Unknown zip entry: "${entry.entryName}"`);
  return source.reader.read(source.record);
}

export async function readArchiveEntry(
  zipPath: string,
  name: string,
  limits?: ArchiveLimits,
): Promise<Buffer | null> {
  return withArchive(
    zipPath,
    (archive) => {
      const entry = archive.getEntry(name);
      return entry ? readEntryData(entry) : null;
    },
    limits,
  );
}

function streamLimits(limits: StreamArchiveLimits): DirectoryLimits {
  return {
    maxEntryBytes: limits.maxTotalUncompressedBytes,
    maxTotalUncompressedBytes: limits.maxTotalUncompressedBytes,
    allowsAnyRatio: limits.isOwnArchive,
  };
}

function assertDirectory(
  records: readonly ZipRecord[],
  limits: DirectoryLimits,
): void {
  let totalSize = 0;

  for (const record of records) {
    const { name, size, compressedSize } = record;
    if (!limits.allowEncrypted) {
      if (record.isEncrypted) {
        throw new Error("Encrypted zip entries are not supported");
      }
      if (hasMismatchedSizes(record)) {
        throw new Error(`Invalid stored zip entry size: "${name}"`);
      }
    }
    if (record.isDirectory) continue;

    assertEntrySizes(name, size, compressedSize, limits.maxEntryBytes);
    if (!limits.allowsAnyRatio) assertEntryRatio(name, size, compressedSize);
    totalSize += size;
    if (totalSize > limits.maxTotalUncompressedBytes) {
      throw new Error("Zip archive exceeds uncompressed size limit");
    }
  }
}

async function openStreamed(
  zipPath: string,
  limits: StreamArchiveLimits,
): Promise<ZipReader> {
  await assertArchiveFile(zipPath, limits.maxArchiveBytes);
  return openChecked(
    openZipFile(zipPath, limits.isOwnArchive ? {} : DIRECTORY_LIMITS),
    streamLimits(limits),
  );
}

export async function listZipEntries(
  zipPath: string,
  limits: StreamArchiveLimits,
): Promise<ZipEntryInfo[]> {
  const reader = await openStreamed(zipPath, limits);
  await reader.close();
  return reader.records.map(({ name, isDirectory, size, compressedSize }) => ({
    name,
    isDirectory,
    size,
    compressedSize,
  }));
}

async function extractRecord(
  reader: ZipReader,
  record: ZipRecord,
  target: string,
  onBytes?: (bytes: number) => void,
): Promise<void> {
  const options = { verifiesChecksum: true };

  if (reader.isWhole(record)) {
    const data = await reader.read(record, options);
    await detachHardLink(target);
    await fs.writeFile(target, data);
    onBytes?.(data.length);
    return;
  }

  await detachHardLink(target);
  const handle = await fsp.open(target, "w");
  try {
    let position = 0;
    const append = async (chunk: Buffer) => {
      await writeFully(handle, chunk, position);
      position += chunk.length;
      onBytes?.(chunk.length);
    };
    await reader.transfer(record, append, options);
  } finally {
    await handle.close();
  }
}

export async function extractZipEntries(
  zipPath: string,
  resolveTargetPath: (entryName: string) => string | null,
  limits: StreamArchiveLimits,
  onProgress?: ExtractProgressListener,
): Promise<number> {
  const reader = await openStreamed(zipPath, limits);

  try {
    const directories = new Set<string>();
    const jobs = new Map<string, ZipRecord>();
    let resolved = 0;
    let totalBytes = 0;

    for (const record of reader.records) {
      const target = resolveTargetPath(record.name);
      if (target === null) continue;

      resolved++;

      if (record.isDirectory) {
        directories.add(target);
        continue;
      }

      if (jobs.has(target)) {
        throw new Error(`Duplicate zip entry target: "${record.name}"`);
      }

      directories.add(path.dirname(target));
      jobs.set(target, record);
      totalBytes += record.size;
    }

    for (const directory of directories) {
      await fs.ensureDir(directory);
    }

    let processedBytes = 0;
    onProgress?.(0, totalBytes);
    const countBytes = onProgress
      ? (bytes: number) => {
          processedBytes += bytes;
          onProgress(processedBytes, totalBytes);
        }
      : undefined;

    const queue = jobs.entries();
    const failures: unknown[] = [];
    const worker = async () => {
      for (const [target, record] of queue) {
        if (failures.length > 0) return;
        await extractRecord(reader, record, target, countBytes).catch((error) =>
          failures.push(error),
        );
      }
    };

    await Promise.all(Array.from({ length: EXTRACT_CONCURRENCY }, worker));
    if (failures.length > 0) throw failures[0];

    return resolved;
  } finally {
    await reader.close();
  }
}

export async function readZipEntries(
  zipPath: string,
  names: ReadonlySet<string>,
  limits: StreamArchiveLimits,
): Promise<Map<string, Buffer>> {
  const reader = await openStreamed(zipPath, limits);

  try {
    const wanted = new Map<string, ZipRecord>();
    for (const record of reader.records) {
      if (!record.isDirectory && names.has(record.name)) {
        wanted.set(record.name, record);
      }
    }

    const found = new Map<string, Buffer>();
    for (const [name, record] of wanted) {
      found.set(name, await reader.read(record));
    }
    return found;
  } finally {
    await reader.close();
  }
}

export async function readJSONFromArchive<T>(
  zipPath: string,
  fileName: string,
) {
  const data = await readArchiveEntry(zipPath, fileName);
  return data ? (JSON.parse(data.toString("utf-8")) as T) : null;
}

export async function extractFileFromArchive(
  zipPath: string,
  fileName: string,
  destinationPath: string,
) {
  const data = await readArchiveEntry(zipPath, fileName);
  if (!data) return null;

  await fs.ensureDir(destinationPath);
  await fs.writeFile(
    path.join(destinationPath, path.basename(fileName)),
    data,
  );

  return path.join(destinationPath);
}

export function getArchiveEntryName(
  filePath: string,
  basePath?: string,
): string {
  if (!basePath) return path.basename(filePath);

  const relative = path.relative(basePath, filePath).replace(/\\/g, "/");
  const normalized = path.posix.normalize(relative);

  if (
    !normalized ||
    normalized === "." ||
    normalized.startsWith("..") ||
    path.isAbsolute(relative)
  ) {
    return path.basename(filePath);
  }

  return normalized;
}

export interface ArchiveExtraEntry {
  name: string;
  data: Buffer;
}

export async function createZipArchive(
  files: string[],
  outputPath: string,
  basePath?: string,
  compressionLevel = 9,
  shouldSkipEntry?: (entryName: string) => boolean,
  extraEntries?: readonly ArchiveExtraEntry[],
  onProgress?: (processedBytes: number) => void,
  entryPrefix = "",
  signal?: AbortSignal,
): Promise<void> {
  await writeZipArchive(outputPath, {
    files: files.map((file) => ({
      path: file,
      name: getArchiveEntryName(file, basePath),
    })),
    data: extraEntries,
    level: compressionLevel,
    prefix: entryPrefix,
    shouldSkip: shouldSkipEntry,
    onProgress,
    signal,
  });
}

export async function extractZip(
  zipPath: string,
  destination: string,
  limits?: Partial<StreamArchiveLimits>,
  shouldSkipEntry?: (entryName: string) => boolean,
  onProgress?: ExtractProgressListener,
): Promise<void> {
  await fs.ensureDir(destination);

  await extractZipEntries(
    zipPath,
    (entryName) =>
      shouldSkipEntry?.(entryName)
        ? null
        : getSafeExtractPath(destination, entryName),
    { ...LARGE_ARCHIVE_LIMITS, ...limits },
    onProgress,
  );
}
