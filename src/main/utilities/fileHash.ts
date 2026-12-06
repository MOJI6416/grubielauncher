import crypto from "crypto";
import { promises as fsp } from "fs";
import path from "path";

export type FileHashAlgorithm = "sha1" | "sha256";

const CHUNK_BYTES = 1024 * 1024;
const MAX_POOLED_BUFFERS = 16;
const MAX_VERIFIED_FILES = 50_000;

const bufferPool: Buffer[] = [];
const verifiedFiles = new Map<string, string>();

function takeBuffer(): Buffer {
  return bufferPool.pop() ?? Buffer.allocUnsafe(CHUNK_BYTES);
}

function returnBuffer(buffer: Buffer): void {
  if (bufferPool.length < MAX_POOLED_BUFFERS) bufferPool.push(buffer);
}

export async function hashFileContents(
  filePath: string,
  algorithm: FileHashAlgorithm = "sha1",
): Promise<string> {
  const hash = crypto.createHash(algorithm);
  const handle = await fsp.open(filePath, "r");
  const buffer = takeBuffer();

  try {
    for (;;) {
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
      if (bytesRead === 0) break;
      hash.update(buffer.subarray(0, bytesRead));
    }
  } finally {
    returnBuffer(buffer);
    await handle.close().catch(() => undefined);
  }

  return hash.digest("hex");
}

export interface FileStamp {
  ino: number;
  size: number;
  mtimeMs: number;
}

function cacheKey(filePath: string): string {
  const resolved = path.resolve(filePath);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function stampValue(
  stats: FileStamp,
  checksum: string,
  algorithm: FileHashAlgorithm,
): string {
  return `${algorithm}:${checksum.toLowerCase()}|${stats.ino}|${stats.size}|${stats.mtimeMs}`;
}

export function isVerifiedFile(
  filePath: string,
  stats: FileStamp,
  checksum: string,
  algorithm: FileHashAlgorithm,
): boolean {
  if (!checksum) return false;
  return (
    verifiedFiles.get(cacheKey(filePath)) ===
    stampValue(stats, checksum, algorithm)
  );
}

export function rememberVerifiedFile(
  filePath: string,
  stats: FileStamp,
  checksum: string,
  algorithm: FileHashAlgorithm,
): void {
  if (!checksum) return;
  const key = cacheKey(filePath);
  verifiedFiles.delete(key);
  verifiedFiles.set(key, stampValue(stats, checksum, algorithm));

  while (verifiedFiles.size > MAX_VERIFIED_FILES) {
    const oldest = verifiedFiles.keys().next().value;
    if (oldest === undefined) break;
    verifiedFiles.delete(oldest);
  }
}

export function forgetVerifiedFile(filePath: string): void {
  verifiedFiles.delete(cacheKey(filePath));
}
