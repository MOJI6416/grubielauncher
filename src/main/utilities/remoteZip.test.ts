import { describe, expect, it } from "vitest";
import { rawZip } from "./testRawZip";
import { TestZip } from "./testZip";
import {
  readRemoteZipEntry,
  readRemoteZipIndex,
  type RangeReader,
  type TailReader,
} from "./remoteZip";

function rangeReaders(archive: Buffer) {
  const requests: string[] = [];
  const readTail: TailReader = async (length) => {
    requests.push(`tail:${length}`);
    return { data: archive.subarray(Math.max(0, archive.length - length)), total: archive.length };
  };
  const readRange: RangeReader = async (start, end) => {
    requests.push(`${start}-${end}`);
    return archive.subarray(start, Math.min(archive.length, end + 1));
  };
  return { readTail, readRange, requests };
}

function packArchive(manifest: unknown, overrides: number) {
  const zip = new TestZip();
  zip.addFile("manifest.json", Buffer.from(JSON.stringify(manifest)));
  zip.addFile("modlist.html", Buffer.from("<ul></ul>"));
  for (let index = 0; index < overrides; index++) {
    zip.addFile(
      `overrides/config/file-${index}.toml`,
      Buffer.from(`value=${index}\n`.repeat(200)),
    );
  }
  return zip.toBuffer();
}

describe("readRemoteZipIndex", () => {
  it("lists entries from the tail of a small archive in one request", async () => {
    const archive = packArchive({ files: [] }, 3);
    const readers = rangeReaders(archive);

    const entries = await readRemoteZipIndex(readers);

    expect(entries.map((entry) => entry.name)).toEqual([
      "manifest.json",
      "modlist.html",
      "overrides/config/file-0.toml",
      "overrides/config/file-1.toml",
      "overrides/config/file-2.toml",
    ]);
    expect(readers.requests).toHaveLength(1);
  });

  it("asks for the central directory separately when it is far from the end", async () => {
    const zip = new TestZip();
    zip.addFile("manifest.json", Buffer.from("{}"));
    for (let index = 0; index < 1200; index++) {
      zip.addFile(`overrides/config/a-very-long-folder-name/${index}.json`, Buffer.from("{}"));
    }
    const archive = zip.toBuffer();
    const readers = rangeReaders(archive);

    const entries = await readRemoteZipIndex(readers);

    expect(entries).toHaveLength(1201);
    expect(readers.requests.length).toBe(2);
  });
});

describe("unusual remote archives", () => {
  it("finds a ZIP64 directory with a long comment behind it", async () => {
    const entries = Array.from({ length: 1500 }, (_, index) => ({
      name: `overrides/a-very-long-folder-name/${index}.json`,
      data: String(index),
      isZip64: true,
    }));
    const readers = rangeReaders(
      rawZip(entries, {
        zip64: { hidesPlainEnd: true },
        comment: "x".repeat(65_535),
      }),
    );

    const index = await readRemoteZipIndex(readers);

    expect(index).toHaveLength(1500);
    expect(readers.requests).toHaveLength(3);
    expect(String(await readRemoteZipEntry(readers.readRange, index[7]))).toBe(
      "7",
    );
  });

  it("reads entries of an archive with data before it", async () => {
    const readers = rangeReaders(
      rawZip([{ name: "manifest.json", data: "{}" }], {
        prefix: Buffer.alloc(100_000, 1),
      }),
    );

    const [entry] = await readRemoteZipIndex(readers);

    expect(String(await readRemoteZipEntry(readers.readRange, entry))).toBe("{}");
  });

  it("does not download an oversized directory", async () => {
    const readers = rangeReaders(
      rawZip([{ name: "a" }], {
        prefix: Buffer.alloc(17 * 1024 * 1024),
        end: { offset: 0 },
      }),
    );

    await expect(readRemoteZipIndex(readers)).rejects.toThrow(
      "Zip directory is too large",
    );
    expect(readers.requests).toHaveLength(1);
  });

  it("refuses an oversized entry without a request", async () => {
    const readers = rangeReaders(
      rawZip([{ name: "manifest.json", data: "{}", size: 9 * 1024 * 1024 }]),
    );
    const [entry] = await readRemoteZipIndex(readers);

    await expect(readRemoteZipEntry(readers.readRange, entry)).rejects.toThrow(
      "ZIP_ENTRY_TOO_LARGE",
    );
    expect(readers.requests).toHaveLength(1);
  });
});

describe("readRemoteZipEntry", () => {
  it("inflates one entry without reading the rest of the archive", async () => {
    const manifest = { files: [{ projectID: 1, fileID: 2, required: false }] };
    const archive = packArchive(manifest, 40);
    const readers = rangeReaders(archive);
    const entries = await readRemoteZipIndex(readers);
    const entry = entries.find((item) => item.name === "manifest.json")!;

    const data = await readRemoteZipEntry(readers.readRange, entry);

    expect(JSON.parse(data.toString("utf8"))).toEqual(manifest);
    const read = readers.requests
      .filter((request) => !request.startsWith("tail"))
      .map((request) => request.split("-").map(Number))
      .reduce((sum, [start, end]) => sum + end - start + 1, 0);
    expect(read).toBeLessThan(archive.length / 4);
  });
});
