import { NBT_TAG, NbtError } from "./tags";
import { encodeNbtText } from "./text";

export type NbtTag =
  | { type: 1 | 2 | 3 | 5 | 6; value: number }
  | { type: 4; value: bigint }
  | { type: 7; value: ArrayLike<number> }
  | { type: 8; value: string }
  | { type: 9; itemType: number; value: NbtTag[] }
  | { type: 10; value: Record<string, NbtTag> }
  | { type: 11; value: ArrayLike<number> }
  | { type: 12; value: ArrayLike<bigint> };

export const nbt = {
  byte: (value: number): NbtTag => ({ type: NBT_TAG.Byte, value }),
  short: (value: number): NbtTag => ({ type: NBT_TAG.Short, value }),
  int: (value: number): NbtTag => ({ type: NBT_TAG.Int, value }),
  long: (value: bigint | number): NbtTag => ({
    type: NBT_TAG.Long,
    value: BigInt(value),
  }),
  float: (value: number): NbtTag => ({ type: NBT_TAG.Float, value }),
  double: (value: number): NbtTag => ({ type: NBT_TAG.Double, value }),
  string: (value: string): NbtTag => ({ type: NBT_TAG.String, value }),
  bytes: (value: ArrayLike<number>): NbtTag => ({
    type: NBT_TAG.ByteArray,
    value,
  }),
  ints: (value: ArrayLike<number>): NbtTag => ({
    type: NBT_TAG.IntArray,
    value,
  }),
  longs: (value: ArrayLike<bigint>): NbtTag => ({
    type: NBT_TAG.LongArray,
    value,
  }),
  list: (itemType: number, value: NbtTag[]): NbtTag => ({
    type: NBT_TAG.List,
    itemType,
    value,
  }),
  compound: (value: Record<string, NbtTag>): NbtTag => ({
    type: NBT_TAG.Compound,
    value,
  }),
};

class NbtWriter {
  private readonly parts: Buffer[] = [];

  finish(): Buffer {
    return Buffer.concat(this.parts);
  }

  named(type: number, name: string): void {
    this.parts.push(Buffer.from([type]));
    this.text(name);
  }

  payload(tag: NbtTag): void {
    switch (tag.type) {
      case NBT_TAG.Byte:
        return this.numbers(1, (view) => view.setInt8(0, tag.value));
      case NBT_TAG.Short:
        return this.numbers(2, (view) => view.setInt16(0, tag.value));
      case NBT_TAG.Int:
        return this.numbers(4, (view) => view.setInt32(0, tag.value));
      case NBT_TAG.Long:
        return this.numbers(8, (view) => view.setBigInt64(0, tag.value));
      case NBT_TAG.Float:
        return this.numbers(4, (view) => view.setFloat32(0, tag.value));
      case NBT_TAG.Double:
        return this.numbers(8, (view) => view.setFloat64(0, tag.value));
      case NBT_TAG.ByteArray:
        return this.array(tag.value, 1, (view, at, item) =>
          view.setInt8(at, item),
        );
      case NBT_TAG.String:
        return this.text(tag.value);
      case NBT_TAG.List:
        return this.list(tag.itemType, tag.value);
      case NBT_TAG.Compound:
        return this.compound(tag.value);
      case NBT_TAG.IntArray:
        return this.array(tag.value, 4, (view, at, item) =>
          view.setInt32(at, item),
        );
      case NBT_TAG.LongArray:
        return this.array(tag.value, 8, (view, at, item) =>
          view.setBigInt64(at, item),
        );
    }
  }

  private numbers(size: number, fill: (view: DataView) => void): void {
    const part = Buffer.alloc(size);
    fill(new DataView(part.buffer, part.byteOffset, size));
    this.parts.push(part);
  }

  private count(value: number): void {
    this.numbers(4, (view) => view.setInt32(0, value));
  }

  private array<Item>(
    items: ArrayLike<Item>,
    itemBytes: number,
    set: (view: DataView, at: number, item: Item) => void,
  ): void {
    this.count(items.length);
    this.numbers(items.length * itemBytes, (view) => {
      for (let index = 0; index < items.length; index += 1) {
        set(view, index * itemBytes, items[index]);
      }
    });
  }

  private text(value: string): void {
    const bytes = encodeNbtText(value);
    this.numbers(2, (view) => view.setUint16(0, bytes.length));
    this.parts.push(bytes);
  }

  private list(itemType: number, items: NbtTag[]): void {
    this.parts.push(Buffer.from([itemType]));
    this.count(items.length);
    for (const item of items) {
      if (item.type !== itemType) {
        throw new NbtError(
          `NBT list of tag ${itemType} holds a tag ${item.type}`,
        );
      }
      this.payload(item);
    }
  }

  private compound(fields: Record<string, NbtTag>): void {
    for (const [name, field] of Object.entries(fields)) {
      this.named(field.type, name);
      this.payload(field);
    }
    this.parts.push(Buffer.from([NBT_TAG.End]));
  }
}

export function writeNbt(
  root: Record<string, NbtTag>,
  rootName = "",
): Buffer {
  const writer = new NbtWriter();
  writer.named(NBT_TAG.Compound, rootName);
  writer.payload(nbt.compound(root));
  return writer.finish();
}
