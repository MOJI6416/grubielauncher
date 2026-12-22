import { describe, expect, it } from "vitest";
import {
  findNbtChild,
  readNbtCompound,
  readNbtListLength,
  readNbtLong,
  readNbtRoot,
  readNbtString,
  writeNbtLong,
} from "./scan";
import { NBT_TAG, NbtError } from "./tags";
import { nbt, writeNbt } from "./write";

const file = writeNbt(
  {
    first: nbt.byte(1),
    pairs: nbt.list(NBT_TAG.Compound, [
      nbt.compound({ a: nbt.string("Мир 🗡") }),
      nbt.compound({}),
    ]),
    numbers: nbt.list(NBT_TAG.Double, [nbt.double(1), nbt.double(2)]),
    bytes: nbt.bytes([1, 2, 3]),
    ints: nbt.ints([1, 2]),
    longs: nbt.longs([1n]),
    time: nbt.long(9007199254740993n),
    last: nbt.string("🗡"),
  },
  "root",
);

const children = (buffer: Buffer) =>
  readNbtCompound(buffer, readNbtRoot(buffer).payloadStart);

describe("NBT scan", () => {
  it("lists the fields with their exact places", () => {
    const fields = children(file);
    expect(readNbtRoot(file)).toMatchObject({ name: "root", end: file.length });
    expect(fields.map(({ name, type }) => [name, type])).toEqual([
      ["first", NBT_TAG.Byte],
      ["pairs", NBT_TAG.List],
      ["numbers", NBT_TAG.List],
      ["bytes", NBT_TAG.ByteArray],
      ["ints", NBT_TAG.IntArray],
      ["longs", NBT_TAG.LongArray],
      ["time", NBT_TAG.Long],
      ["last", NBT_TAG.String],
    ]);
    expect(fields.at(-1)?.end).toBe(file.length - 1);
    fields.slice(1).forEach((field, index) => {
      expect(field.start).toBe(fields[index].end);
    });
  });

  it("reads values in place", () => {
    const fields = children(file);
    const at = (name: string) => findNbtChild(fields, name)!.payloadStart;
    expect(readNbtString(file, at("last"))).toBe("🗡");
    expect(readNbtListLength(file, at("pairs"))).toBe(2);
    expect(readNbtLong(file, at("time"))).toBe(Number.MAX_SAFE_INTEGER);
    expect(findNbtChild(fields, "last", NBT_TAG.Int)).toBeNull();

    const copy = Buffer.from(file);
    writeNbtLong(copy, at("time"), 42);
    expect(readNbtLong(copy, at("time"))).toBe(42);
  });

  it("rejects a file cut at any byte", () => {
    for (let length = 0; length < file.length; length += 1) {
      expect(() => readNbtRoot(file.subarray(0, length))).toThrow(NbtError);
    }
  });

  it("rejects endless nesting instead of overflowing the stack", () => {
    const deep = Buffer.concat([
      Buffer.from([10, 0, 0]),
      Buffer.alloc(4 * 100_000, Buffer.from([10, 0, 1, 0x61])),
    ]);
    expect(() => readNbtRoot(deep)).toThrow("nests too deep");
  });
});
