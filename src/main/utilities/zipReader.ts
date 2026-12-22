import { isUtf8 } from "buffer";
import { promises as fsp } from "fs";
import { pipeline } from "stream";
import { promisify } from "util";
import {
  crc32,
  createInflateRaw,
  inflateRaw,
  inflateRawSync,
  type ZlibOptions,
} from "zlib";
import {
  CENTRAL_HEADER_BYTES,
  CENTRAL_SIGNATURE,
  END_BYTES,
  END_SIGNATURE,
  LOCAL_HEADER_BYTES,
  LOCAL_SIGNATURE,
  MAX_UINT16,
  MAX_UINT32,
  METHOD_DEFLATED,
  METHOD_STORED,
  readFully,
  ZIP64_END_BYTES,
  ZIP64_END_SIGNATURE,
  ZIP64_EXTRA_ID,
  ZIP64_LOCATOR_BYTES,
  ZIP64_LOCATOR_SIGNATURE,
} from "./zipFormat";

const ENCRYPTED_FLAG = 0x01;
const ENCRYPTION_HEADER_BYTES = 12;
const UNICODE_PATH_EXTRA_ID = 0x7075;
const UNICODE_PATH_HEADER_BYTES = 5;
const SLASH = 47;
const BACKSLASH = 92;
const CP437_HIGH =
  "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐" +
  "└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0";

export const ZIP_TAIL_BYTES = ZIP64_LOCATOR_BYTES + END_BYTES + MAX_UINT16;

const MAX_END_CANDIDATES = 32;
const DIRECTORY_CHUNK_BYTES = 1024 * 1024;
const LOCAL_EXTRA_GUESS_BYTES = 1024;
const WHOLE_ENTRY_BYTES = 1024 * 1024;
const SYNC_INFLATE_BYTES = 64 * 1024;
const MIN_INFLATE_OUTPUT_BYTES = 64;
const CHUNK_BYTES = 512 * 1024;
const INFLATE_OUTPUT_BYTES = 16 * 1024;

const END_MARK = Buffer.alloc(4);
END_MARK.writeUInt32LE(END_SIGNATURE, 0);
const EMPTY = Buffer.alloc(0);
const inflateRawAsync = promisify<Buffer, ZlibOptions, Buffer>(inflateRaw);

export interface ZipSource {
  readonly size: number;
  readonly directoryChunkBytes: number;
  read(start: number, length: number, scratch?: Buffer): Promise<Buffer>;
  close(): Promise<void>;
}

export interface ZipRecord {
  readonly name: string;
  readonly nameBytes: number;
  readonly isDirectory: boolean;
  readonly isEncrypted: boolean;
  readonly method: number;
  readonly crc: number;
  readonly size: number;
  readonly compressedSize: number;
  readonly localOffset: number;
}

export interface ZipDirectoryLimits {
  maxEntries?: number;
  maxDirectoryBytes?: number;
}

export interface ZipReadOptions {
  verifiesChecksum?: boolean;
}

type ZipRead = ZipSource["read"];

interface DirectoryEnd {
  position: number;
  count: number;
  size: number;
  offset: number;
}

interface DirectoryLayout {
  start: number;
  end: number;
  count: number;
  shift: number;
}

async function openFileSource(filePath: string): Promise<ZipSource> {
  const handle = await fsp.open(filePath, "r");
  try {
    const { size } = await handle.stat();
    return {
      size,
      directoryChunkBytes: DIRECTORY_CHUNK_BYTES,
      read: async (start, length, scratch = Buffer.allocUnsafe(0)) => {
        const available = Math.max(Math.min(length, size - start), 0);
        const target =
          scratch.length < available
            ? Buffer.allocUnsafe(available)
            : scratch.subarray(0, available);
        return readFully(handle, target, start);
      },
      close: () => handle.close(),
    };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

function createBufferSource(data: Buffer): ZipSource {
  return {
    size: data.length,
    directoryChunkBytes: data.length,
    read: async (start, length) => data.subarray(start, start + length),
    close: async () => undefined,
  };
}

function readUInt64(buffer: Buffer, offset: number): number {
  return Number(buffer.readBigUInt64LE(offset));
}

function* extraFields(extra: Buffer): Generator<{ id: number; data: Buffer }> {
  let at = 0;
  while (at + 4 <= extra.length) {
    const end = at + 4 + extra.readUInt16LE(at + 2);
    if (end > extra.length) return;
    yield { id: extra.readUInt16LE(at), data: extra.subarray(at + 4, end) };
    at = end;
  }
}

function decodeName(raw: Buffer, extra: Buffer): string {
  const name = raw.toString("utf8");
  if (!name.includes("\ufffd") || isUtf8(raw)) return name;

  for (const { id, data } of extraFields(extra)) {
    if (id !== UNICODE_PATH_EXTRA_ID) continue;
    if (data.length <= UNICODE_PATH_HEADER_BYTES) continue;
    if (data.readUInt32LE(1) !== crc32(raw)) continue;
    return data.toString("utf8", UNICODE_PATH_HEADER_BYTES);
  }

  return Array.from(raw, (byte) =>
    byte < 128 ? String.fromCharCode(byte) : CP437_HIGH[byte - 128],
  ).join("");
}

function parseRecord(
  header: Buffer,
  raw: Buffer,
  extra: Buffer,
  shift: number,
): ZipRecord {
  let compressedSize = header.readUInt32LE(20);
  let size = header.readUInt32LE(24);
  let offset = header.readUInt32LE(42);

  if (
    size === MAX_UINT32 ||
    compressedSize === MAX_UINT32 ||
    offset === MAX_UINT32
  ) {
    for (const { id, data } of extraFields(extra)) {
      if (id !== ZIP64_EXTRA_ID) continue;
      let at = 0;
      const widen = (value: number): number => {
        if (value !== MAX_UINT32 || at + 8 > data.length) return value;
        at += 8;
        return readUInt64(data, at - 8);
      };
      size = widen(size);
      compressedSize = widen(compressedSize);
      offset = widen(offset);
      break;
    }
  }

  const lastByte = raw[raw.length - 1];
  return {
    name: decodeName(raw, extra).replaceAll("\\", "/"),
    nameBytes: raw.length,
    isDirectory: lastByte === SLASH || lastByte === BACKSLASH,
    isEncrypted: (header.readUInt16LE(8) & ENCRYPTED_FLAG) !== 0,
    method: header.readUInt16LE(10),
    crc: header.readUInt32LE(16),
    size,
    compressedSize,
    localOffset: offset + shift,
  };
}

async function readZip64End(
  read: ZipRead,
  tail: Buffer,
  tailStart: number,
  endAt: number,
): Promise<DirectoryEnd | null> {
  const locatorAt = endAt - ZIP64_LOCATOR_BYTES;
  if (locatorAt < 0) return null;
  if (tail.readUInt32LE(locatorAt) !== ZIP64_LOCATOR_SIGNATURE) return null;

  const declared = readUInt64(tail, locatorAt + 8);
  const adjacent = tailStart + locatorAt - ZIP64_END_BYTES;
  for (const position of new Set([declared, adjacent])) {
    if (position < 0 || position > adjacent) continue;
    const record = await read(position, ZIP64_END_BYTES);
    if (record.length < ZIP64_END_BYTES) continue;
    if (record.readUInt32LE(0) !== ZIP64_END_SIGNATURE) continue;
    return {
      position,
      count: readUInt64(record, 32),
      size: readUInt64(record, 40),
      offset: readUInt64(record, 48),
    };
  }
  return null;
}

function directoryLayouts(end: DirectoryEnd): DirectoryLayout[] {
  const { position, count, size, offset } = end;
  const declared = { start: offset, end: position, count, shift: 0 };
  const start = position - size;
  const shift = start - offset;
  if (shift <= 0) return [declared];
  return [declared, { start, end: position, count, shift }];
}

async function readRecords(
  read: ZipRead,
  chunkBytes: number,
  layout: DirectoryLayout,
  maxEntries: number,
): Promise<ZipRecord[] | null> {
  const records: ZipRecord[] = [];
  let chunk: Buffer = EMPTY;
  let chunkStart = layout.start;
  let at = 0;

  const fill = async (length: number): Promise<boolean> => {
    if (chunk.length - at >= length) return true;
    chunkStart += at;
    at = 0;
    const ahead = Math.min(layout.end - chunkStart, chunkBytes);
    chunk = await read(chunkStart, Math.max(length, ahead));
    return chunk.length >= length;
  };

  for (;;) {
    const isDeclared = records.length < layout.count;
    const isAtEnd = chunkStart + at === layout.end;
    if (isAtEnd || (!isDeclared && chunkStart + at > layout.end)) {
      return records;
    }
    const partial = isDeclared ? null : records;

    if (chunk.length - at < CENTRAL_HEADER_BYTES) {
      if (!(await fill(CENTRAL_HEADER_BYTES))) return partial;
    }
    if (chunk.readUInt32LE(at) !== CENTRAL_SIGNATURE) return partial;

    const nameLength = chunk.readUInt16LE(at + 28);
    const extraLength = chunk.readUInt16LE(at + 30);
    const commentLength = chunk.readUInt16LE(at + 32);
    const length =
      CENTRAL_HEADER_BYTES + nameLength + extraLength + commentLength;
    if (chunk.length - at < length && !(await fill(length))) return partial;

    if (records.length >= maxEntries) {
      throw new Error("Zip archive contains too many entries");
    }
    const nameAt = at + CENTRAL_HEADER_BYTES;
    const extraAt = nameAt + nameLength;
    records.push(
      parseRecord(
        chunk.subarray(at, nameAt),
        chunk.subarray(nameAt, extraAt),
        chunk.subarray(extraAt, extraAt + extraLength),
        layout.shift,
      ),
    );
    at += length;
  }
}

async function readDirectory(
  source: ZipSource,
  limits: ZipDirectoryLimits,
): Promise<ZipRecord[]> {
  const { maxEntries = Infinity, maxDirectoryBytes = Infinity } = limits;
  const tailStart = Math.max(source.size - ZIP_TAIL_BYTES, 0);
  const tail = await source.read(tailStart, source.size - tailStart);
  const read: ZipRead = async (start, length) =>
    start < tailStart
      ? source.read(start, length)
      : tail.subarray(start - tailStart, start - tailStart + length);

  let endAt = tail.length - END_BYTES;
  let attempts = 0;
  while (endAt >= 0 && attempts++ < MAX_END_CANDIDATES) {
    endAt = tail.lastIndexOf(END_MARK, endAt);
    if (endAt < 0) break;

    const isExact =
      endAt + END_BYTES + tail.readUInt16LE(endAt + 20) === tail.length;
    const plainEnd: DirectoryEnd = {
      position: tailStart + endAt,
      count: tail.readUInt16LE(endAt + 10),
      size: tail.readUInt32LE(endAt + 12),
      offset: tail.readUInt32LE(endAt + 16),
    };
    const wideEnd = await readZip64End(read, tail, tailStart, endAt);

    for (const end of wideEnd ? [wideEnd, plainEnd] : [plainEnd]) {
      for (const layout of directoryLayouts(end)) {
        if (layout.end - layout.start > maxDirectoryBytes) {
          throw new Error("Zip directory is too large");
        }
        const records = await readRecords(
          read,
          source.directoryChunkBytes,
          layout,
          maxEntries,
        );
        if (records && (isExact || records.length > 0)) return records;
      }
    }

    if (isExact) break;
    endAt--;
  }

  throw new Error("Invalid zip archive");
}

function sizeError(record: ZipRecord): Error {
  return new Error(`Invalid decompressed zip entry size: "${record.name}"`);
}

async function* inflateChunks(
  packed: AsyncIterable<Buffer>,
  size: number,
): AsyncGenerator<Buffer> {
  const inflater = createInflateRaw({ chunkSize: INFLATE_OUTPUT_BYTES });
  pipeline(packed, inflater, () => undefined);

  const block = Buffer.allocUnsafe(Math.min(size + 1, CHUNK_BYTES));
  let filled = 0;
  for await (const piece of inflater as AsyncIterable<Buffer>) {
    for (let at = 0; at < piece.length; ) {
      const copied = piece.copy(block, filled, at);
      at += copied;
      filled += copied;
      if (filled < block.length) continue;
      yield block;
      filled = 0;
    }
  }
  if (filled > 0) yield block.subarray(0, filled);
}

export function hasMismatchedSizes(record: ZipRecord): boolean {
  if (record.method !== METHOD_STORED) return false;
  const encryption = record.isEncrypted ? ENCRYPTION_HEADER_BYTES : 0;
  return record.compressedSize !== record.size + encryption;
}

export class ZipReader {
  private constructor(
    private readonly source: ZipSource,
    readonly records: readonly ZipRecord[],
  ) {}

  static async open(
    source: ZipSource,
    limits: ZipDirectoryLimits = {},
  ): Promise<ZipReader> {
    try {
      return new ZipReader(source, await readDirectory(source, limits));
    } catch (error) {
      await source.close();
      throw error;
    }
  }

  close(): Promise<void> {
    return this.source.close();
  }

  isWhole(record: ZipRecord): boolean {
    return (
      record.size <= WHOLE_ENTRY_BYTES &&
      record.compressedSize <= WHOLE_ENTRY_BYTES
    );
  }

  async read(record: ZipRecord, options?: ZipReadOptions): Promise<Buffer> {
    if (record.method !== METHOD_STORED && !this.isWhole(record)) {
      const data = Buffer.allocUnsafe(record.size);
      let filled = 0;
      const append = (chunk: Buffer) => {
        filled += chunk.copy(data, filled);
      };
      await this.transfer(record, append, options);
      return data;
    }

    const packed = await readPackedEntry(this.source, record);
    const data = await unpackEntry(record, packed);
    if (options?.verifiesChecksum) assertChecksum(record, crc32(data));
    return data;
  }

  async transfer(
    record: ZipRecord,
    write: (chunk: Buffer) => void | Promise<void>,
    options?: ZipReadOptions,
  ): Promise<void> {
    assertReadable(record);
    const packed = this.packedChunks(record);
    const chunks =
      record.method === METHOD_DEFLATED
        ? inflateChunks(packed, record.size)
        : packed;
    let size = 0;
    let crc = 0;

    for await (const chunk of chunks) {
      size += chunk.length;
      if (size > record.size) throw sizeError(record);
      if (options?.verifiesChecksum) crc = crc32(chunk, crc);
      await write(chunk);
    }

    if (size !== record.size) throw sizeError(record);
    if (options?.verifiesChecksum) assertChecksum(record, crc);
  }

  private async *packedChunks(record: ZipRecord): AsyncGenerator<Buffer> {
    const { localOffset, compressedSize } = record;
    const header = await this.source.read(localOffset, LOCAL_HEADER_BYTES);
    let position = localOffset + packedStart(record, header);
    const end = position + compressedSize;
    if (end > this.source.size) throw truncatedError(record);

    const scratch = Buffer.allocUnsafe(Math.min(CHUNK_BYTES, compressedSize));
    while (position < end) {
      const length = Math.min(CHUNK_BYTES, end - position);
      const chunk = await this.source.read(position, length, scratch);
      if (chunk.length < length) throw truncatedError(record);
      position += length;
      yield chunk;
    }
  }
}

function truncatedError(record: ZipRecord): Error {
  return new Error(`Zip entry goes past the end of the file: "${record.name}"`);
}

function assertReadable(record: ZipRecord): void {
  if (record.isEncrypted) {
    throw new Error("Encrypted zip entries are not supported");
  }
  if (record.method !== METHOD_STORED && record.method !== METHOD_DEFLATED) {
    throw new Error(`Unsupported zip compression method: ${record.method}`);
  }
  if (hasMismatchedSizes(record)) throw sizeError(record);
}

function assertChecksum(record: ZipRecord, crc: number): void {
  if (record.crc !== 0 && record.crc !== crc) {
    throw new Error(`Invalid zip entry checksum: "${record.name}"`);
  }
}

function packedStart(record: ZipRecord, header: Buffer): number {
  if (
    header.length < LOCAL_HEADER_BYTES ||
    header.readUInt32LE(0) !== LOCAL_SIGNATURE
  ) {
    throw new Error(`Invalid zip entry header: "${record.name}"`);
  }
  return LOCAL_HEADER_BYTES + header.readUInt16LE(26) + header.readUInt16LE(28);
}

export async function readPackedEntry(
  source: Pick<ZipSource, "read">,
  record: ZipRecord,
): Promise<Buffer> {
  assertReadable(record);
  const { localOffset, compressedSize, nameBytes } = record;
  const guess = LOCAL_HEADER_BYTES + nameBytes + LOCAL_EXTRA_GUESS_BYTES;
  let chunk = await source.read(localOffset, guess + compressedSize);

  const start = packedStart(record, chunk);
  const end = start + compressedSize;
  if (chunk.length < end) chunk = await source.read(localOffset, end);
  if (chunk.length < end) throw truncatedError(record);
  return chunk.subarray(start, end);
}

export async function unpackEntry(
  record: ZipRecord,
  packed: Buffer,
): Promise<Buffer> {
  if (record.method === METHOD_STORED) return packed;

  const options: ZlibOptions = {
    chunkSize: Math.max(record.size + 1, MIN_INFLATE_OUTPUT_BYTES),
    maxOutputLength: Math.max(record.size, 1),
  };
  try {
    const data =
      record.size <= SYNC_INFLATE_BYTES
        ? inflateRawSync(packed, options)
        : await inflateRawAsync(packed, options);
    if (data.length === record.size) return data;
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code !== "ERR_BUFFER_TOO_LARGE") throw error;
  }
  throw sizeError(record);
}

export async function openZipFile(
  filePath: string,
  limits?: ZipDirectoryLimits,
): Promise<ZipReader> {
  return ZipReader.open(await openFileSource(filePath), limits);
}

export function openZipBuffer(
  data: Buffer,
  limits?: ZipDirectoryLimits,
): Promise<ZipReader> {
  return ZipReader.open(createBufferSource(data), limits);
}
