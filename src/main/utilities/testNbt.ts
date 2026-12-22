import zlib from "zlib";
import { NbtTag, writeNbt } from "./nbt/write";

export function writeTestNbt(
  root: Record<string, NbtTag>,
  rootName = "",
  compression: "gzip" | "none" = "gzip",
): Buffer {
  const raw = writeNbt(root, rootName);
  return compression === "gzip" ? zlib.gzipSync(raw) : raw;
}

export function packLitematicStates(values: number[], bits: number): bigint[] {
  const longs = new Array<bigint>(Math.ceil((values.length * bits) / 64)).fill(
    0n,
  );
  values.forEach((value, index) => {
    for (let bit = 0; bit < bits; bit += 1) {
      if (!((value >> bit) & 1)) continue;
      const position = index * bits + bit;
      longs[Math.floor(position / 64)] |= 1n << BigInt(position % 64);
    }
  });
  return longs.map((value) => BigInt.asIntN(64, value));
}

export function encodeVarints(values: number[]): number[] {
  const bytes: number[] = [];
  for (let value of values) {
    do {
      let byte = value & 0x7f;
      value >>>= 7;
      if (value !== 0) byte |= 0x80;
      bytes.push(byte);
    } while (value !== 0);
  }
  return bytes;
}
