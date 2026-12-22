import {
  NBT_MAX_DEPTH,
  NBT_TAG,
  NbtError,
  hasFixedPayload,
  smallestPayload,
} from "./tags";
import { decodeNbtText } from "./text";

export interface NbtTagRef {
  name: string;
  type: number;
  start: number;
  payloadStart: number;
  end: number;
}

function assertNbt(
  condition: boolean,
  message = "Malformed NBT payload",
): void {
  if (!condition) throw new NbtError(message);
}

function readUShort(buffer: Buffer, offset: number): number {
  assertNbt(offset + 2 <= buffer.length);
  return buffer.readUInt16BE(offset);
}

export function readNbtInt(buffer: Buffer, offset: number): number {
  assertNbt(offset + 4 <= buffer.length);
  return buffer.readInt32BE(offset);
}

export function readNbtLong(buffer: Buffer, offset: number): number {
  assertNbt(offset + 8 <= buffer.length);
  const value = Number(buffer.readBigInt64BE(offset));
  return Math.min(
    Number.MAX_SAFE_INTEGER,
    Math.max(Number.MIN_SAFE_INTEGER, value),
  );
}

export function writeNbtLong(
  buffer: Buffer,
  offset: number,
  value: number,
): void {
  assertNbt(offset + 8 <= buffer.length);
  buffer.writeBigInt64BE(BigInt(Math.trunc(value)), offset);
}

export function readNbtString(buffer: Buffer, offset: number): string {
  const start = offset + 2;
  const end = start + readUShort(buffer, offset);
  assertNbt(end <= buffer.length);
  return decodeNbtText(buffer, start, end);
}

function skipBytes(buffer: Buffer, offset: number, size: number): number {
  const end = offset + size;
  assertNbt(size >= 0 && end <= buffer.length);
  return end;
}

function skipList(buffer: Buffer, offset: number, depth: number): number {
  const count = readNbtInt(buffer, offset + 1);
  const itemType = buffer[offset];
  const start = offset + 5;
  assertNbt(count >= 0);

  if (itemType === NBT_TAG.End) {
    assertNbt(count === 0);
    return start;
  }
  if (hasFixedPayload(itemType)) {
    return skipBytes(buffer, start, count * smallestPayload(itemType));
  }

  let cursor = start;
  for (let index = 0; index < count; index += 1) {
    cursor = skipPayload(buffer, itemType, cursor, depth);
  }
  return cursor;
}

function skipCompound(buffer: Buffer, offset: number, depth: number): number {
  let cursor = offset;
  for (;;) {
    assertNbt(cursor < buffer.length);
    const type = buffer[cursor];
    if (type === NBT_TAG.End) return cursor + 1;
    const payloadStart = cursor + 3 + readUShort(buffer, cursor + 1);
    cursor = skipPayload(buffer, type, payloadStart, depth);
  }
}

function deeper(depth: number): number {
  assertNbt(depth < NBT_MAX_DEPTH, "NBT nests too deep");
  return depth + 1;
}

function skipPayload(
  buffer: Buffer,
  type: number,
  offset: number,
  depth: number,
): number {
  switch (type) {
    case NBT_TAG.Byte:
      return skipBytes(buffer, offset, 1);
    case NBT_TAG.Short:
      return skipBytes(buffer, offset, 2);
    case NBT_TAG.Int:
    case NBT_TAG.Float:
      return skipBytes(buffer, offset, 4);
    case NBT_TAG.Long:
    case NBT_TAG.Double:
      return skipBytes(buffer, offset, 8);
    case NBT_TAG.String:
      return skipBytes(buffer, offset + 2, readUShort(buffer, offset));
    case NBT_TAG.ByteArray:
      return skipBytes(buffer, offset + 4, readNbtInt(buffer, offset));
    case NBT_TAG.IntArray:
      return skipBytes(buffer, offset + 4, readNbtInt(buffer, offset) * 4);
    case NBT_TAG.LongArray:
      return skipBytes(buffer, offset + 4, readNbtInt(buffer, offset) * 8);
    case NBT_TAG.List:
      return skipList(buffer, offset, deeper(depth));
    case NBT_TAG.Compound:
      return skipCompound(buffer, offset, deeper(depth));
    default:
      throw new NbtError(`Unknown NBT tag ${type}`);
  }
}

export function readNbtCompound(buffer: Buffer, offset: number): NbtTagRef[] {
  const children: NbtTagRef[] = [];
  let start = offset;

  for (;;) {
    assertNbt(start < buffer.length);
    const type = buffer[start];
    if (type === NBT_TAG.End) return children;

    const nameStart = start + 3;
    const payloadStart = nameStart + readUShort(buffer, start + 1);
    const end = skipPayload(buffer, type, payloadStart, 0);
    const name = decodeNbtText(buffer, nameStart, payloadStart);

    children.push({ name, type, start, payloadStart, end });
    start = end;
  }
}

export function readNbtRoot(buffer: Buffer): NbtTagRef {
  assertNbt(buffer.length >= 3, "NBT payload is too short");
  const type = buffer[0];
  assertNbt(type === NBT_TAG.Compound, "NBT root is not a compound");

  const name = readNbtString(buffer, 1);
  const payloadStart = 3 + readUShort(buffer, 1);
  const end = skipCompound(buffer, payloadStart, 0);

  return { name, type, start: 0, payloadStart, end };
}

export function findNbtChild(
  children: NbtTagRef[],
  name: string,
  type?: number,
): NbtTagRef | null {
  for (const child of children) {
    if (child.name !== name) continue;
    if (type !== undefined && child.type !== type) continue;
    return child;
  }
  return null;
}

export function readNbtListLength(buffer: Buffer, offset: number): number {
  return readNbtInt(buffer, offset + 1);
}
