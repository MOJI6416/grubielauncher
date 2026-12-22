import { NbtError } from "./tags";

const NBT_MAX_TEXT_BYTES = 0xffff;

const SHORT_TEXT_BYTES = 8;
const REPLACEMENT = "\ufffd";

function isSurrogate(unit: number): boolean {
  return (unit & 0xf800) === 0xd800;
}

function hasJavaSequence(bytes: Buffer, start: number, end: number): boolean {
  for (let at = start; at + 1 < end; at += 1) {
    const lead = bytes[at];
    if (lead === 0xc0 && bytes[at + 1] === 0x80) return true;
    if (lead === 0xed && bytes[at + 1] >= 0xa0) return true;
  }
  return false;
}

function sequenceLength(lead: number): number {
  if (lead < 0x80) return 1;
  if (lead >> 5 === 0b110) return 2;
  if (lead >> 4 === 0b1110) return 3;
  if (lead >> 3 === 0b11110) return 4;
  return 0;
}

function decodeSequence(
  bytes: Buffer,
  at: number,
  length: number,
): number | null {
  if (length === 1) return bytes[at];
  let code = bytes[at] & (0x7f >> length);
  for (let step = 1; step < length; step += 1) {
    const next = bytes[at + step];
    if ((next & 0xc0) !== 0x80) return null;
    code = (code << 6) | (next & 0x3f);
  }
  return code <= 0x10ffff ? code : null;
}

function decodeJavaText(bytes: Buffer, start: number, end: number): string {
  let text = "";
  let at = start;
  while (at < end) {
    const length = sequenceLength(bytes[at]);
    const code =
      length > 0 && at + length <= end
        ? decodeSequence(bytes, at, length)
        : null;
    text += code === null ? REPLACEMENT : String.fromCodePoint(code);
    at += code === null ? 1 : length;
  }
  return text;
}

function decodeShortAscii(
  bytes: Buffer,
  start: number,
  end: number,
): string | null {
  let text = "";
  for (let at = start; at < end; at += 1) {
    const byte = bytes[at];
    if (byte >= 0x80) return null;
    text += String.fromCharCode(byte);
  }
  return text;
}

export function decodeNbtText(
  bytes: Buffer,
  start: number,
  end: number,
): string {
  if (end - start <= SHORT_TEXT_BYTES) {
    const ascii = decodeShortAscii(bytes, start, end);
    if (ascii !== null) return ascii;
  }
  const text = bytes.toString("utf8", start, end);
  return text.includes(REPLACEMENT) && hasJavaSequence(bytes, start, end)
    ? decodeJavaText(bytes, start, end)
    : text;
}

function encodeJavaText(value: string): Buffer {
  const bytes: number[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index);
    if (unit !== 0 && unit < 0x80) {
      bytes.push(unit);
    } else if (unit < 0x800) {
      bytes.push(0xc0 | (unit >> 6), 0x80 | (unit & 0x3f));
    } else {
      bytes.push(
        0xe0 | (unit >> 12),
        0x80 | ((unit >> 6) & 0x3f),
        0x80 | (unit & 0x3f),
      );
    }
  }
  return Buffer.from(bytes);
}

function needsJavaForm(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index);
    if (unit === 0 || isSurrogate(unit)) return true;
  }
  return false;
}

function toBytes(value: string): Buffer {
  return needsJavaForm(value)
    ? encodeJavaText(value)
    : Buffer.from(value, "utf8");
}

export function fitsNbtText(value: string): boolean {
  return toBytes(value).length <= NBT_MAX_TEXT_BYTES;
}

export function encodeNbtText(value: string): Buffer {
  const bytes = toBytes(value);
  if (bytes.length > NBT_MAX_TEXT_BYTES) {
    throw new NbtError(`NBT text is too long: ${bytes.length} bytes`);
  }
  return bytes;
}
