import zlib from "zlib";
import { promisify } from "util";

const gunzipAsync = promisify(zlib.gunzip);
const inflateAsync = promisify(zlib.inflate);

export async function inflateNbt(
  data: Buffer,
  maxOutputLength: number,
): Promise<Buffer> {
  const options = { maxOutputLength };
  if (data.length >= 2 && data[0] === 0x1f && data[1] === 0x8b) {
    return gunzipAsync(data, options);
  }
  if (data.length >= 2 && data[0] === 0x78) {
    try {
      return await inflateAsync(data, options);
    } catch (error) {
      if (error instanceof RangeError) throw error;
    }
  }
  return data;
}
