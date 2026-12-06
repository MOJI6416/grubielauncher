import os from "os";
import path from "path";
import { createHash, randomBytes } from "crypto";
import fs from "fs-extra";
import { afterEach, describe, expect, it } from "vitest";
import {
  forgetVerifiedFile,
  hashFileContents,
  isVerifiedFile,
  rememberVerifiedFile,
} from "./fileHash";

const roots: string[] = [];

async function makeRoot() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-hash-"));
  roots.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.remove(root)));
});

describe("hashFileContents", () => {
  it("matches a plain digest for files larger than one read", async () => {
    const root = await makeRoot();
    const data = randomBytes(2_500_000);
    const file = path.join(root, "big.jar");
    await fs.writeFile(file, data);

    await expect(hashFileContents(file)).resolves.toBe(
      createHash("sha1").update(data).digest("hex"),
    );
    await expect(hashFileContents(file, "sha256")).resolves.toBe(
      createHash("sha256").update(data).digest("hex"),
    );
  });

  it("hashes an empty file", async () => {
    const root = await makeRoot();
    const file = path.join(root, "empty.jar");
    await fs.writeFile(file, "");

    await expect(hashFileContents(file)).resolves.toBe(
      createHash("sha1").digest("hex"),
    );
  });

  it("keeps parallel hashes apart while they share pooled buffers", async () => {
    const root = await makeRoot();
    const files = await Promise.all(
      Array.from({ length: 20 }, async (_, index) => {
        const data = randomBytes(300_000 + index * 70_000);
        const file = path.join(root, `mod-${index}.jar`);
        await fs.writeFile(file, data);
        return { file, sha1: createHash("sha1").update(data).digest("hex") };
      }),
    );

    const hashes = await Promise.all(files.map(({ file }) => hashFileContents(file)));
    expect(hashes).toEqual(files.map(({ sha1 }) => sha1));
  });

  it("fails for a missing file", async () => {
    const root = await makeRoot();
    await expect(hashFileContents(path.join(root, "missing.jar"))).rejects.toThrow();
  });
});

describe("verified files", () => {
  const stamp = { ino: 7, size: 1200, mtimeMs: 1_700_000_000_000 };
  const file = path.join(os.tmpdir(), "grubie-verified", "mod.jar");

  afterEach(() => forgetVerifiedFile(file));

  it("knows a file only after it was verified with the same stamp", () => {
    expect(isVerifiedFile(file, stamp, "abc", "sha1")).toBe(false);

    rememberVerifiedFile(file, stamp, "ABC", "sha1");

    expect(isVerifiedFile(file, stamp, "abc", "sha1")).toBe(true);
  });

  it("forgets the verdict once the file changes on disk", () => {
    rememberVerifiedFile(file, stamp, "abc", "sha1");

    expect(isVerifiedFile(file, { ...stamp, mtimeMs: stamp.mtimeMs + 1 }, "abc", "sha1")).toBe(false);
    expect(isVerifiedFile(file, { ...stamp, size: stamp.size + 1 }, "abc", "sha1")).toBe(false);
    expect(isVerifiedFile(file, { ...stamp, ino: 8 }, "abc", "sha1")).toBe(false);
  });

  it("does not vouch for another checksum or algorithm", () => {
    rememberVerifiedFile(file, stamp, "abc", "sha1");

    expect(isVerifiedFile(file, stamp, "abd", "sha1")).toBe(false);
    expect(isVerifiedFile(file, stamp, "abc", "sha256")).toBe(false);
    expect(isVerifiedFile(file, stamp, "", "sha1")).toBe(false);
  });

  it("drops a verdict on request", () => {
    rememberVerifiedFile(file, stamp, "abc", "sha1");
    forgetVerifiedFile(file);

    expect(isVerifiedFile(file, stamp, "abc", "sha1")).toBe(false);
  });
});
