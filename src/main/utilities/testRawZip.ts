import { crc32, deflateRawSync } from "zlib";

const UTF8_NAMES = 0x0800;
const HAS_DESCRIPTOR = 0x0008;
const DOS_DATE_1980 = 0x21;
const MAX_UINT16 = 0xffff;
const MAX_UINT32 = 0xffffffff;

export interface RawEntry {
  name: string | Buffer;
  data?: string | Buffer;
  method?: number;
  flags?: number;
  crc?: number;
  size?: number;
  compressedSize?: number;
  packedTail?: Buffer;
  descriptor?: "signed" | "plain";
  local?: {
    signature?: number;
    name?: string;
    extra?: Buffer;
    method?: number;
    crc?: number;
    size?: number;
    compressedSize?: number;
  };
  extra?: Buffer;
  comment?: string;
  disk?: number;
  isZip64?: boolean;
}

export interface RawZipOptions {
  prefix?: Buffer;
  countsPrefix?: boolean;
  gap?: Buffer;
  afterDirectory?: Buffer;
  zip64?: { hidesPlainEnd: boolean; locator?: number };
  end?: { count?: number; size?: number; offset?: number; disk?: number };
  comment?: string | Buffer;
  commentLength?: number;
  trailing?: Buffer;
}

function numbers(...fields: [bytes: 2 | 4 | 8, value: number][]): Buffer {
  const buffer = Buffer.alloc(fields.reduce((sum, [bytes]) => sum + bytes, 0));
  let at = 0;
  for (const [bytes, value] of fields) {
    if (bytes === 8) buffer.writeBigUInt64LE(BigInt(value), at);
    else buffer.writeUIntLE(value, at, bytes);
    at += bytes;
  }
  return buffer;
}

export function extraField(id: number, data: Buffer): Buffer {
  return Buffer.concat([numbers([2, id], [2, data.length]), data]);
}

export function endRecord(options: {
  count: number;
  size: number;
  offset: number;
  disk?: number;
  commentLength?: number;
}): Buffer {
  const { count, size, offset, disk = 0, commentLength = 0 } = options;
  return numbers(
    [4, 0x06054b50],
    [2, disk],
    [2, disk],
    [2, count],
    [2, count],
    [4, size],
    [4, offset],
    [2, commentLength],
  );
}

export function rawZip(
  entries: readonly RawEntry[],
  options: RawZipOptions = {},
): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let position = 0;
  const push = (...buffers: Buffer[]) => {
    parts.push(...buffers);
    position += buffers.reduce((sum, buffer) => sum + buffer.length, 0);
  };

  const prefix = options.prefix ?? Buffer.alloc(0);
  const base = options.countsPrefix ? 0 : prefix.length;
  push(prefix);

  for (const entry of entries) {
    const { local = {}, descriptor, isZip64 = false } = entry;
    const name = Buffer.from(entry.name as string);
    const data = Buffer.from((entry.data ?? "") as string);
    const method = entry.method ?? (data.length > 0 ? 8 : 0);
    const packed = Buffer.concat([
      method === 8 ? deflateRawSync(data) : data,
      entry.packedTail ?? Buffer.alloc(0),
    ]);
    const crc = entry.crc ?? crc32(data);
    const size = entry.size ?? data.length;
    const compressedSize = entry.compressedSize ?? packed.length;
    const flags =
      (entry.flags ?? UTF8_NAMES) | (descriptor ? HAS_DESCRIPTOR : 0);
    const offset = position - base;

    const localName = Buffer.from(local.name ?? name);
    const localExtra = local.extra ?? Buffer.alloc(0);
    push(
      numbers(
        [4, local.signature ?? 0x04034b50],
        [2, 20],
        [2, flags],
        [2, local.method ?? method],
        [2, 0],
        [2, DOS_DATE_1980],
        [4, descriptor ? 0 : (local.crc ?? crc)],
        [4, descriptor ? 0 : (local.compressedSize ?? compressedSize)],
        [4, descriptor ? 0 : (local.size ?? size)],
        [2, localName.length],
        [2, localExtra.length],
      ),
      localName,
      localExtra,
      packed,
    );
    if (descriptor === "signed") push(numbers([4, 0x08074b50]));
    if (descriptor) push(numbers([4, crc], [4, compressedSize], [4, size]));

    const wide = numbers([8, size], [8, compressedSize], [8, offset]);
    const extra = Buffer.concat([
      isZip64 ? extraField(0x0001, wide) : Buffer.alloc(0),
      entry.extra ?? Buffer.alloc(0),
    ]);
    const comment = Buffer.from(entry.comment ?? "");
    central.push(
      numbers(
        [4, 0x02014b50],
        [2, 20],
        [2, 20],
        [2, flags],
        [2, method],
        [2, 0],
        [2, DOS_DATE_1980],
        [4, crc],
        [4, isZip64 ? MAX_UINT32 : compressedSize],
        [4, isZip64 ? MAX_UINT32 : size],
        [2, name.length],
        [2, extra.length],
        [2, comment.length],
        [2, entry.disk ?? 0],
        [2, 0],
        [4, 0],
        [4, isZip64 ? MAX_UINT32 : offset],
      ),
      name,
      extra,
      comment,
    );
  }

  if (options.gap) push(options.gap);
  const directoryAt = position - base;
  const directory = Buffer.concat(central);
  push(directory);
  if (options.afterDirectory) push(options.afterDirectory);

  if (options.zip64) {
    const endAt = position - base;
    push(
      numbers(
        [4, 0x06064b50],
        [8, 44],
        [2, 45],
        [2, 45],
        [4, 0],
        [4, 0],
        [8, entries.length],
        [8, entries.length],
        [8, directory.length],
        [8, directoryAt],
      ),
      numbers(
        [4, 0x07064b50],
        [4, 0],
        [8, options.zip64.locator ?? endAt],
        [4, 1],
      ),
    );
  }

  const { end = {}, trailing = Buffer.alloc(0) } = options;
  const isHidden = options.zip64?.hidesPlainEnd ?? false;
  const comment = Buffer.from((options.comment ?? "") as string);
  push(
    endRecord({
      count: isHidden
        ? MAX_UINT16
        : (end.count ?? entries.length % (MAX_UINT16 + 1)),
      size: isHidden ? MAX_UINT32 : (end.size ?? directory.length),
      offset: isHidden ? MAX_UINT32 : (end.offset ?? directoryAt),
      disk: end.disk,
      commentLength: options.commentLength ?? comment.length,
    }),
    comment,
    trailing,
  );
  return Buffer.concat(parts);
}
