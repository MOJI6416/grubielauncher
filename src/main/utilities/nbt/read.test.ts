import zlib from "zlib";
import { describe, expect, it } from "vitest";
import { inflateNbt } from "./inflate";
import { deserialize, readNbt, readNbtTree } from "./read";
import { NBT_TAG, NbtError } from "./tags";
import { NbtTag, nbt, writeNbt } from "./write";

const everyType: Record<string, NbtTag> = {
  byte: nbt.byte(-1),
  short: nbt.short(-32768),
  int: nbt.int(-5),
  long: nbt.long(-9007199254740993n),
  float: nbt.float(1.5),
  double: nbt.double(0.1),
  bytes: nbt.bytes([1, -1, -128]),
  text: nbt.string("Мир 🗡"),
  list: nbt.list(NBT_TAG.Int, [nbt.int(1), nbt.int(2)]),
  empty: nbt.list(NBT_TAG.Compound, []),
  nested: nbt.compound({ "": nbt.byte(1) }),
  ints: nbt.ints([-1, 2147483647]),
  longs: nbt.longs([-1n, 9223372036854775807n]),
};

function nested(depth: number): Buffer {
  let tag = nbt.compound({});
  for (let level = 1; level < depth; level += 1) {
    tag = nbt.compound({ a: tag });
  }
  return writeNbt({ a: tag });
}

function field(type: number, ...payload: number[]): Buffer {
  return Buffer.from([10, 0, 0, type, 0, 1, 0x78, ...payload, 0]);
}

describe("readNbt", () => {
  it("reads the reference file from the format description", () => {
    const file = Buffer.from(
      "0a000b68656c6c6f20776f726c640800046e616d65000942616e616e72616d6100",
      "hex",
    );
    expect(readNbt(file)).toEqual({ name: "Bananrama" });
    expect(readNbtTree(file)).toEqual({
      name: "hello world",
      value: { name: "Bananrama" },
    });
  });

  it("reads every type without losing 64-bit precision", () => {
    expect(readNbt(writeNbt(everyType))).toEqual({
      byte: -1,
      short: -32768,
      int: -5,
      long: -9007199254740993n,
      float: 1.5,
      double: 0.1,
      bytes: [1, -1, -128],
      text: "Мир 🗡",
      list: [1, 2],
      empty: [],
      nested: { "": 1 },
      ints: [-1, 2147483647],
      longs: [-1n, 9223372036854775807n],
    });
  });

  it("reads compact arrays for schematics", () => {
    const { value } = readNbtTree(writeNbt(everyType));
    expect(value.bytes).toEqual(Buffer.from([1, 255, 128]));
    expect(value.ints).toEqual(Int32Array.of(-1, 2147483647));
    expect(value.longs).toEqual({
      kind: "longs",
      length: 2,
      words: Uint32Array.of(0xffffffff, 0xffffffff, 0xffffffff, 0x7fffffff),
    });
  });

  it("reads a view that starts inside a larger buffer", () => {
    const file = writeNbt(everyType);
    const larger = Buffer.concat([
      Buffer.alloc(7, 1),
      file,
      Buffer.alloc(9, 2),
    ]);
    expect(readNbt(larger.subarray(7, 7 + file.length))).toEqual(readNbt(file));
  });

  it("keeps a field called __proto__ as plain data", () => {
    const root = readNbt<Record<string, unknown>>(
      writeNbt(
        Object.fromEntries([
          ["__proto__", nbt.compound({ polluted: nbt.byte(1) })],
        ]),
      ),
    );
    expect(root.polluted).toBeUndefined();
    expect(Object.keys(root)).toEqual(["__proto__"]);
  });

  it("rejects a file cut at any byte", () => {
    const file = writeNbt(everyType);
    for (let length = 0; length < file.length; length += 1) {
      expect(() => readNbt(file.subarray(0, length))).toThrow(NbtError);
      expect(() => readNbtTree(file.subarray(0, length))).toThrow(NbtError);
    }
  });

  it.each([
    ["a root that is not a compound", Buffer.from([8, 0, 0, 0, 0]), "root"],
    ["an unknown tag", field(13, 0, 0, 0, 0), "Unknown NBT tag 13"],
    ["a negative length", field(11, 255, 255, 255, 255), "length -1"],
    ["a length beyond the file", field(12, 127, 0, 0, 0), "ends early"],
    ["a list beyond the file", field(9, 10, 127, 0, 0, 0), "ends early"],
  ])("explains %s", (_, file, message) => {
    expect(() => readNbt(file)).toThrow(NbtError);
    expect(() => readNbt(file)).toThrow(message);
  });

  it("does not build a huge list of nothing", () => {
    expect(readNbt(field(9, 0, 127, 255, 255, 255))).toEqual({ x: [] });
  });

  it("limits nesting to what the game accepts", () => {
    expect(() => readNbt(nested(512))).not.toThrow();
    expect(() => readNbt(nested(513))).toThrow("nests too deep");
  });
});

describe("deserialize", () => {
  const plain = writeNbt({ DataVersion: nbt.int(4700) });

  it.each([
    ["plain", plain],
    ["gzip", zlib.gzipSync(plain)],
    ["zlib", zlib.deflateSync(plain)],
  ])("reads %s data", async (_, data) => {
    expect(await deserialize(new Uint8Array(data))).toEqual({
      DataVersion: 4700,
    });
  });

  it("rejects a cut archive", async () => {
    const archive = zlib.gzipSync(plain);
    await expect(deserialize(archive.subarray(0, 20))).rejects.toThrow();
  });
});

describe("inflateNbt", () => {
  it.each([zlib.gzipSync, zlib.deflateSync])(
    "stops at the size limit",
    async (compress) => {
      const bomb = compress(Buffer.alloc(100_000));
      await expect(inflateNbt(bomb, 1000)).rejects.toThrow(RangeError);
    },
  );
});
