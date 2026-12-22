export const NBT_TAG = {
  End: 0,
  Byte: 1,
  Short: 2,
  Int: 3,
  Long: 4,
  Float: 5,
  Double: 6,
  ByteArray: 7,
  String: 8,
  List: 9,
  Compound: 10,
  IntArray: 11,
  LongArray: 12,
} as const;

export const NBT_MAX_DEPTH = 512;

const SMALLEST_PAYLOAD = [0, 1, 2, 4, 8, 4, 8, 4, 2, 5, 1, 4, 4];

export class NbtError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NbtError";
  }
}

export function smallestPayload(type: number): number {
  const size = SMALLEST_PAYLOAD[type];
  if (size === undefined) throw new NbtError(`Unknown NBT tag ${type}`);
  return size;
}

export function hasFixedPayload(type: number): boolean {
  return type >= NBT_TAG.Byte && type <= NBT_TAG.Double;
}
