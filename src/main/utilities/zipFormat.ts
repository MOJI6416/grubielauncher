import type { promises as fsp } from "fs";

export const LOCAL_SIGNATURE = 0x04034b50;
export const CENTRAL_SIGNATURE = 0x02014b50;
export const END_SIGNATURE = 0x06054b50;
export const ZIP64_END_SIGNATURE = 0x06064b50;
export const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;

export const LOCAL_HEADER_BYTES = 30;
export const CENTRAL_HEADER_BYTES = 46;
export const END_BYTES = 22;
export const ZIP64_END_BYTES = 56;
export const ZIP64_LOCATOR_BYTES = 20;

export const METHOD_STORED = 0;
export const METHOD_DEFLATED = 8;
export const ZIP64_EXTRA_ID = 0x0001;

export const MAX_UINT16 = 0xffff;
export const MAX_UINT32 = 0xffffffff;

export async function readFully(
  handle: fsp.FileHandle,
  target: Buffer,
  position: number,
): Promise<Buffer> {
  let filled = 0;
  while (filled < target.length) {
    const { bytesRead } = await handle.read(
      target,
      filled,
      target.length - filled,
      position + filled,
    );
    if (bytesRead === 0) break;
    filled += bytesRead;
  }
  return target.subarray(0, filled);
}

export async function writeFully(
  handle: fsp.FileHandle,
  data: Buffer,
  position: number,
): Promise<void> {
  let written = 0;
  while (written < data.length) {
    const { bytesWritten } = await handle.write(
      data,
      written,
      data.length - written,
      position + written,
    );
    if (bytesWritten === 0) throw new Error("Cannot write the file");
    written += bytesWritten;
  }
}
