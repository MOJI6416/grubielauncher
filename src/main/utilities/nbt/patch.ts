import { NBT_TAG } from "./tags";
import { decodeNbtText, encodeNbtText, fitsNbtText } from "./text";

interface TextRange {
  start: number;
  end: number;
}

function sized(text: Buffer): Buffer {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(text.length);
  return Buffer.concat([length, text]);
}

function findText(buffer: Buffer, tagName: string): TextRange | null {
  const header = Buffer.concat([
    Buffer.from([NBT_TAG.String]),
    sized(encodeNbtText(tagName)),
  ]);

  const found = buffer.indexOf(header);
  if (found === -1 || buffer.indexOf(header, found + 1) !== -1) return null;

  const start = found + header.length;
  if (start + 2 > buffer.length) return null;
  const end = start + 2 + buffer.readUInt16BE(start);
  return end <= buffer.length ? { start, end } : null;
}

export function readNbtString(
  buffer: Buffer,
  tagName: string,
): string | null {
  const range = findText(buffer, tagName);
  return range && decodeNbtText(buffer, range.start + 2, range.end);
}

export function patchNbtString(
  buffer: Buffer,
  tagName: string,
  value: string,
): Buffer | null {
  const range = findText(buffer, tagName);
  if (!range || !fitsNbtText(value)) return null;

  return Buffer.concat([
    buffer.subarray(0, range.start),
    sized(encodeNbtText(value)),
    buffer.subarray(range.end),
  ]);
}
