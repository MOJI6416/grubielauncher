import { describe, expect, it } from "vitest";
import { NBT_TAG, NbtError } from "./tags";
import { nbt, writeNbt } from "./write";

const hex = (...args: Parameters<typeof writeNbt>) =>
  writeNbt(...args).toString("hex");

describe("writeNbt", () => {
  it("writes the reference file from the format description", () => {
    expect(hex({ name: nbt.string("Bananrama") }, "hello world")).toBe(
      "0a000b68656c6c6f20776f726c640800046e616d65000942616e616e72616d6100",
    );
  });

  it("writes numbers and arrays big-endian", () => {
    expect(hex({ a: nbt.short(-2) })).toBe("0a0000020001" + "61fffe00");
    expect(hex({ a: nbt.long(-2n) })).toBe(
      "0a0000040001" + "61fffffffffffffffe00",
    );
    expect(hex({ a: nbt.float(1.5) })).toBe("0a0000050001" + "613fc0000000");
    expect(hex({ a: nbt.ints([1, -1]) })).toBe(
      "0a00000b0001" + "6100000002" + "00000001ffffffff00",
    );
    expect(hex({ a: nbt.longs([1n]) })).toBe(
      "0a00000c0001" + "6100000001" + "000000000000000100",
    );
  });

  it("refuses data the format cannot hold", () => {
    expect(() => writeNbt({ a: nbt.list(NBT_TAG.Int, [nbt.byte(1)]) })).toThrow(
      NbtError,
    );
    expect(() => writeNbt({ a: nbt.string("x".repeat(65536)) })).toThrow(
      NbtError,
    );
  });
});
