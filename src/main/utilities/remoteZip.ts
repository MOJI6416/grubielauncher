import axios from "axios";
import {
  readPackedEntry,
  unpackEntry,
  ZIP_TAIL_BYTES,
  ZipReader,
  type ZipRecord,
} from "./zipReader";

const MAX_CENTRAL_BYTES = 16 * 1024 * 1024;
const MAX_ENTRY_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 15000;

export type RemoteZipEntry = ZipRecord;

export type RangeReader = (start: number, end: number) => Promise<Buffer>;
export type TailReader = (length: number) => Promise<{ data: Buffer; total: number }>;

export class RangeUnsupportedError extends Error {
  constructor() {
    super("RANGE_UNSUPPORTED");
  }
}

function parseTotal(contentRange: unknown): number | null {
  if (typeof contentRange !== "string") return null;
  const match = /\/(\d+)\s*$/.exec(contentRange);
  return match ? Number(match[1]) : null;
}

export function httpRangeReaders(url: string): {
  readTail: TailReader;
  readRange: RangeReader;
} {
  const get = async (range: string, maxBytes: number) => {
    const response = await axios.get<ArrayBuffer>(url, {
      responseType: "arraybuffer",
      headers: { Range: range, "Accept-Encoding": "identity" },
      timeout: TIMEOUT_MS,
      maxRedirects: 5,
      maxContentLength: maxBytes,
      validateStatus: (status) => status === 206,
    });
    return {
      data: Buffer.from(response.data),
      total: parseTotal(response.headers["content-range"]),
    };
  };

  return {
    async readTail(length) {
      try {
        const { data, total } = await get(`bytes=-${length}`, length + 1024);
        if (total === null) throw new RangeUnsupportedError();
        return { data, total };
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 200) {
          throw new RangeUnsupportedError();
        }
        throw error;
      }
    },
    async readRange(start, end) {
      const { data } = await get(`bytes=${start}-${end}`, end - start + 1024);
      return data;
    },
  };
}

export async function readRemoteZipIndex(readers: {
  readTail: TailReader;
  readRange: RangeReader;
}): Promise<RemoteZipEntry[]> {
  const { data: tail, total } = await readers.readTail(ZIP_TAIL_BYTES);
  const tailStart = total - tail.length;

  const reader = await ZipReader.open(
    {
      size: total,
      directoryChunkBytes: MAX_CENTRAL_BYTES,
      read: async (start, length) =>
        start === tailStart
          ? tail
          : readers.readRange(start, Math.min(start + length, total) - 1),
      close: async () => undefined,
    },
    { maxDirectoryBytes: MAX_CENTRAL_BYTES },
  );
  return [...reader.records];
}

export async function readRemoteZipEntry(
  readRange: RangeReader,
  entry: RemoteZipEntry,
): Promise<Buffer> {
  if (entry.size > MAX_ENTRY_BYTES || entry.compressedSize > MAX_ENTRY_BYTES) {
    throw new Error("ZIP_ENTRY_TOO_LARGE");
  }

  const read = (start: number, length: number) =>
    readRange(start, start + length - 1);
  return unpackEntry(entry, await readPackedEntry({ read }, entry));
}
