import os from "os";
import path from "path";
import fs from "fs-extra";
import { afterEach, describe, expect, it } from "vitest";
import { changedFileSet, isSameCopy } from "./contentDelta";

const roots: string[] = [];

async function makeRoot() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-delta-"));
  roots.push(root);
  return root;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => fs.remove(root)));
});

describe("changedFileSet", () => {
  it("means a full check when the commit names no files", () => {
    expect(changedFileSet(undefined)).toBeNull();
    expect(changedFileSet({})).toBeNull();
  });

  it("keeps an empty set for a commit that only removed content", () => {
    expect(changedFileSet({ changedFiles: [] })?.size).toBe(0);
  });

  it("reduces names to the file name the check writes and drops unsafe ones", () => {
    const names = changedFileSet({
      changedFiles: ["sodium-0.5.jar", "nested/lithium.jar", "..", "C:evil.jar"],
    });
    expect([...(names ?? [])].sort()).toEqual(["lithium.jar", "sodium-0.5.jar"]);
  });
});

describe("isSameCopy", () => {
  it("treats a server copy made after the client file as the same file", async () => {
    const root = await makeRoot();
    const source = path.join(root, "client.jar");
    const destination = path.join(root, "server.jar");
    await fs.writeFile(source, "jar-bytes");
    await fs.copy(source, destination);
    const past = new Date(Date.now() - 60_000);
    await fs.utimes(source, past, past);

    await expect(isSameCopy(source, destination)).resolves.toBe(true);
  });

  it("copies again when the client file is newer or a different size", async () => {
    const root = await makeRoot();
    const source = path.join(root, "client.jar");
    const destination = path.join(root, "server.jar");
    await fs.writeFile(destination, "jar-bytes");
    await fs.writeFile(source, "jar-bytes");
    const past = new Date(Date.now() - 60_000);
    await fs.utimes(destination, past, past);

    await expect(isSameCopy(source, destination)).resolves.toBe(false);

    await fs.writeFile(destination, "other-size-bytes");
    await expect(isSameCopy(source, destination)).resolves.toBe(false);
  });

  it("copies when the server copy is missing", async () => {
    const root = await makeRoot();
    const source = path.join(root, "client.jar");
    await fs.writeFile(source, "jar-bytes");

    await expect(isSameCopy(source, path.join(root, "missing.jar"))).resolves.toBe(false);
  });
});
