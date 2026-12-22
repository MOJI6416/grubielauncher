import { inflateNbt } from "./inflate";
import {
  NBT_MAX_DEPTH,
  NBT_TAG,
  NbtError,
  smallestPayload,
} from "./tags";
import { decodeNbtText } from "./text";

const MAX_INFLATED_BYTES = 256 * 1024 * 1024;

export interface NbtLongArray {
  kind: "longs";
  length: number;
  words: Uint32Array;
}

export type NbtValue =
  | number
  | string
  | Uint8Array
  | Int32Array
  | NbtLongArray
  | NbtValue[]
  | NbtCompound;

export interface NbtCompound {
  [key: string]: NbtValue;
}

function setField(
  target: Record<string, unknown>,
  name: string,
  value: unknown,
): void {
  if (name !== "__proto__") {
    target[name] = value;
    return;
  }
  Object.defineProperty(target, name, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

abstract class NbtReader {
  protected offset = 0;
  protected readonly view: DataView;

  constructor(protected readonly bytes: Buffer) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  protected abstract readLong(): unknown;
  protected abstract readByteArray(count: number): unknown;
  protected abstract readIntArray(count: number): unknown;
  protected abstract readLongArray(count: number): unknown;

  readRoot(): { name: string; value: Record<string, unknown> } {
    if (this.bytes[this.take(1)] !== NBT_TAG.Compound) {
      throw new NbtError("NBT root is not a compound");
    }
    return { name: this.readText(), value: this.readCompound(0) };
  }

  protected take(size: number): number {
    const start = this.offset;
    this.need(size);
    this.offset = start + size;
    return start;
  }

  private need(size: number): void {
    if (size > this.bytes.length - this.offset) {
      throw new NbtError(`NBT ends early at byte ${this.bytes.length}`);
    }
  }

  private readText(): string {
    const length = this.view.getUint16(this.take(2));
    const start = this.take(length);
    return decodeNbtText(this.bytes, start, start + length);
  }

  private readCount(): number {
    const count = this.view.getInt32(this.take(4));
    if (count < 0) throw new NbtError(`NBT array has length ${count}`);
    return count;
  }

  private readList(depth: number): unknown[] {
    const itemType = this.bytes[this.take(1)];
    const count = this.readCount();
    const items: unknown[] = [];
    if (count === 0 || itemType === NBT_TAG.End) return items;
    this.need(count * smallestPayload(itemType));
    for (let index = 0; index < count; index += 1) {
      items.push(this.readPayload(itemType, depth));
    }
    return items;
  }

  private readCompound(depth: number): Record<string, unknown> {
    const fields: Record<string, unknown> = {};
    for (;;) {
      const type = this.bytes[this.take(1)];
      if (type === NBT_TAG.End) return fields;
      const name = this.readText();
      setField(fields, name, this.readPayload(type, depth));
    }
  }

  private readPayload(type: number, parentDepth: number): unknown {
    switch (type) {
      case NBT_TAG.Byte:
        return this.view.getInt8(this.take(1));
      case NBT_TAG.Short:
        return this.view.getInt16(this.take(2));
      case NBT_TAG.Int:
        return this.view.getInt32(this.take(4));
      case NBT_TAG.Long:
        return this.readLong();
      case NBT_TAG.Float:
        return this.view.getFloat32(this.take(4));
      case NBT_TAG.Double:
        return this.view.getFloat64(this.take(8));
      case NBT_TAG.ByteArray:
        return this.readByteArray(this.readCount());
      case NBT_TAG.String:
        return this.readText();
      case NBT_TAG.List:
        return this.readList(this.deeper(parentDepth));
      case NBT_TAG.Compound:
        return this.readCompound(this.deeper(parentDepth));
      case NBT_TAG.IntArray:
        return this.readIntArray(this.readCount());
      case NBT_TAG.LongArray:
        return this.readLongArray(this.readCount());
      default:
        throw new NbtError(`Unknown NBT tag ${type}`);
    }
  }

  private deeper(depth: number): number {
    if (depth >= NBT_MAX_DEPTH) throw new NbtError("NBT nests too deep");
    return depth + 1;
  }
}

class PlainReader extends NbtReader {
  protected readLong(): bigint {
    return this.view.getBigInt64(this.take(8));
  }

  protected readByteArray(count: number): number[] {
    const start = this.take(count);
    const items: number[] = [];
    for (let index = 0; index < count; index += 1) {
      items.push(this.view.getInt8(start + index));
    }
    return items;
  }

  protected readIntArray(count: number): number[] {
    const start = this.take(count * 4);
    const items: number[] = [];
    for (let index = 0; index < count; index += 1) {
      items.push(this.view.getInt32(start + index * 4));
    }
    return items;
  }

  protected readLongArray(count: number): bigint[] {
    const start = this.take(count * 8);
    const items: bigint[] = [];
    for (let index = 0; index < count; index += 1) {
      items.push(this.view.getBigInt64(start + index * 8));
    }
    return items;
  }
}

class CompactReader extends NbtReader {
  protected readLong(): number {
    return Number(this.view.getBigInt64(this.take(8)));
  }

  protected readByteArray(count: number): Uint8Array {
    const start = this.take(count);
    return this.bytes.subarray(start, start + count);
  }

  protected readIntArray(count: number): Int32Array {
    const start = this.take(count * 4);
    const items = new Int32Array(count);
    for (let index = 0; index < count; index += 1) {
      items[index] = this.view.getInt32(start + index * 4);
    }
    return items;
  }

  protected readLongArray(count: number): NbtLongArray {
    const start = this.take(count * 8);
    const words = new Uint32Array(count * 2);
    for (let index = 0; index < count; index += 1) {
      words[index * 2 + 1] = this.view.getUint32(start + index * 8);
      words[index * 2] = this.view.getUint32(start + index * 8 + 4);
    }
    return { kind: "longs", length: count, words };
  }
}

function asBuffer(data: Uint8Array): Buffer {
  return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
}

export function readNbt<T = unknown>(data: Uint8Array): T {
  return new PlainReader(asBuffer(data)).readRoot().value as T;
}

export async function deserialize<T = unknown>(data: Uint8Array): Promise<T> {
  return readNbt<T>(await inflateNbt(asBuffer(data), MAX_INFLATED_BYTES));
}

export function readNbtTree(buffer: Buffer): {
  name: string;
  value: NbtCompound;
} {
  const { name, value } = new CompactReader(buffer).readRoot();
  return { name, value: value as NbtCompound };
}

export function isNbtCompound(value: unknown): value is NbtCompound {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !ArrayBuffer.isView(value) &&
    (value as { kind?: unknown }).kind !== "longs"
  );
}

export function isNbtLongArray(value: unknown): value is NbtLongArray {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { kind?: unknown }).kind === "longs"
  );
}

export function nbtNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function nbtString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}
