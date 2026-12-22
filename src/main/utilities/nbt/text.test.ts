import { describe, expect, it } from "vitest";
import { NbtError } from "./tags";
import { decodeNbtText, encodeNbtText, fitsNbtText } from "./text";

const decode = (bytes: Buffer | number[]) => {
  const buffer = Buffer.from(bytes);
  return decodeNbtText(buffer, 0, buffer.length);
};

describe("NBT text", () => {
  it.each([
    "",
    "Name",
    "minecraft:grass_block",
    "Мир друзей",
    "日本語 €",
    "\ufeffBOM",
  ])("stores %j as ordinary UTF-8", (text) => {
    expect(encodeNbtText(text)).toEqual(Buffer.from(text, "utf8"));
    expect(decode(Buffer.from(text, "utf8"))).toBe(text);
  });

  it("stores emoji as a surrogate pair of three bytes each, like Java", () => {
    const bytes = [0xed, 0xa0, 0xbd, 0xed, 0xb7, 0xa1];
    expect([...encodeNbtText("🗡")]).toEqual(bytes);
    expect(decode(bytes)).toBe("🗡");
    expect(decode([...Buffer.from("Мир "), ...bytes, 0x21])).toBe("Мир 🗡!");
  });

  it("stores the null character as two bytes, like Java", () => {
    expect([...encodeNbtText("a\0b")]).toEqual([0x61, 0xc0, 0x80, 0x62]);
    expect(decode([0x61, 0xc0, 0x80, 0x62])).toBe("a\0b");
    expect(decode([0x61, 0x00, 0x62])).toBe("a\0b");
  });

  it("keeps a lone surrogate", () => {
    expect(decode(encodeNbtText("x\ud83d"))).toBe("x\ud83d");
  });

  it("reads four-byte emoji written by other tools", () => {
    expect(decode(Buffer.from("Мир 🗡", "utf8"))).toBe("Мир 🗡");
    expect(decode([0xc0, 0x80, ...Buffer.from("🗡", "utf8")])).toBe("\0🗡");
  });

  it("marks broken bytes instead of failing", () => {
    expect(decode([0x61, 0xff, 0x62])).toBe("a\ufffdb");
    expect(decode([0xc0, 0x80, 0xff, 0x62, 0xe0])).toBe("\0\ufffdb\ufffd");
  });

  it("knows the two-byte length limit", () => {
    expect(fitsNbtText("x".repeat(65535))).toBe(true);
    expect(fitsNbtText("x".repeat(65536))).toBe(false);
    expect(fitsNbtText("ж".repeat(32768))).toBe(false);
    expect(() => encodeNbtText("x".repeat(65536))).toThrow(NbtError);
  });
});
