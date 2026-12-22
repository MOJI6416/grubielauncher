import { createHash, randomBytes } from "crypto";
import fs from "fs-extra";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { crc32 } from "zlib";
import { readRemoteZipEntry, readRemoteZipIndex } from "./remoteZip";
import {
  endRecord,
  extraField,
  rawZip,
  type RawEntry,
  type RawZipOptions,
} from "./testRawZip";
import {
  openZipBuffer,
  openZipFile,
  ZipReader,
  type ZipReadOptions,
} from "./zipReader";

const MOD = '{"id":"test"}';
const junk = randomBytes(777);
const picture = randomBytes(5000);
const large = Buffer.concat([randomBytes(3_000_000), Buffer.alloc(200_000)]);

const modEntries = (change: Partial<RawEntry> = {}): RawEntry[] => [
  { name: "META-INF/" },
  { name: "fabric.mod.json", data: MOD, ...change },
  { name: "assets/test/lang/en_us.json", data: '{"a":"b"}' },
  { name: "data.bin", data: large },
  { name: "icon.png", data: picture, method: 0 },
];

const everyEntry = (change: Partial<RawEntry>): RawEntry[] =>
  modEntries().map((entry) => ({ ...entry, ...change }));

const modFiles = new Map<string, Buffer>([
  ["META-INF/", Buffer.alloc(0)],
  ["fabric.mod.json", Buffer.from(MOD)],
  ["assets/test/lang/en_us.json", Buffer.from('{"a":"b"}')],
  ["data.bin", large],
  ["icon.png", picture],
]);

const digest = (files: ReadonlyMap<string, Buffer>) =>
  Array.from(files, ([name, data]) => [
    name,
    data.length,
    createHash("sha1").update(data).digest("hex"),
  ]);

async function readAll(
  opening: Promise<ZipReader>,
  options?: ZipReadOptions,
): Promise<Map<string, Buffer>> {
  const reader = await opening;
  try {
    const files = new Map<string, Buffer>();
    for (const record of reader.records) {
      files.set(record.name, await reader.read(record, options));
    }
    return files;
  } finally {
    await reader.close();
  }
}

async function readRemotely(archive: Buffer): Promise<Map<string, Buffer>> {
  const readRange = async (start: number, end: number) =>
    archive.subarray(start, end + 1);
  const records = await readRemoteZipIndex({
    readTail: async (length) => ({
      data: archive.subarray(Math.max(archive.length - length, 0)),
      total: archive.length,
    }),
    readRange,
  });
  const files = new Map<string, Buffer>();
  for (const record of records) {
    files.set(record.name, await readRemoteZipEntry(readRange, record));
  }
  return files;
}

async function namesOf(archive: Buffer): Promise<string[]> {
  const reader = await openZipBuffer(archive);
  return reader.records.map((record) => record.name);
}

describe("zip reader", () => {
  let root = "";

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-zip-reader-"));
  });

  afterEach(async () => {
    await fs.remove(root);
  });

  const save = async (archive: Buffer) => {
    const target = path.join(root, "archive.jar");
    await fs.writeFile(target, archive);
    return target;
  };

  const unusual: [string, RawEntry[], RawZipOptions?][] = [
    ["an ordinary archive", modEntries()],
    ["data before the archive", modEntries(), { prefix: junk }],
    [
      "data before the archive counted in the offsets",
      modEntries(),
      { prefix: junk, countsPrefix: true },
    ],
    ["junk after the archive", modEntries(), { trailing: junk }],
    [
      "a line break after the archive",
      modEntries(),
      { trailing: Buffer.from("\n") },
    ],
    ["junk on both sides", modEntries(), { prefix: junk, trailing: junk }],
    ["a comment", modEntries(), { comment: "made by someone" }],
    ["the longest comment", modEntries(), { comment: "x".repeat(65_535) }],
    [
      "an end mark inside the comment",
      modEntries(),
      {
        comment: Buffer.concat([
          Buffer.from("note"),
          endRecord({ count: 3, size: 500, offset: 9, commentLength: 77 }),
          Buffer.alloc(40, 1),
        ]),
      },
    ],
    ["a comment length that is too big", modEntries(), { commentLength: 500 }],
    [
      "a comment length that is too small",
      modEntries(),
      { comment: "hello", commentLength: 1 },
    ],
    ["data descriptors", everyEntry({ descriptor: "signed" })],
    ["data descriptors without a mark", everyEntry({ descriptor: "plain" })],
    [
      "zero sizes in the local headers",
      everyEntry({ local: { crc: 0, size: 0, compressedSize: 0 } }),
    ],
    [
      "nonsense in the local headers",
      everyEntry({
        local: { crc: 1, size: 7, compressedSize: 123_456_789, method: 99 },
      }),
    ],
    [
      "another name in the local header",
      modEntries({ local: { name: "somewhere/else entirely.txt" } }),
    ],
    [
      "a long local extra field",
      modEntries({ local: { extra: Buffer.alloc(3000, 7) } }),
    ],
    ["entry comments", everyEntry({ comment: "note" })],
    ["unknown extra fields", everyEntry({ extra: extraField(0xcafe, junk) })],
    [
      "an extra field longer than its space",
      modEntries({ extra: extraField(0x9999, junk).subarray(0, 8) }),
    ],
    ["a cut extra field", modEntries({ extra: Buffer.from([1, 2]) })],
    [
      "ZIP64 everywhere",
      everyEntry({ isZip64: true }),
      { zip64: { hidesPlainEnd: true } },
    ],
    [
      "ZIP64 with data before the archive",
      everyEntry({ isZip64: true }),
      { zip64: { hidesPlainEnd: true }, prefix: junk },
    ],
    [
      "a ZIP64 record nobody needs",
      modEntries(),
      { zip64: { hidesPlainEnd: false } },
    ],
    [
      "a ZIP64 locator pointing nowhere",
      modEntries(),
      { zip64: { hidesPlainEnd: false, locator: 2 ** 45 } },
    ],
    ["an entry count of zero", modEntries(), { end: { count: 0 } }],
    ["an entry count that is too small", modEntries(), { end: { count: 2 } }],
    ["an entry count that is too big", modEntries(), { end: { count: 50 } }],
    ["a disk number", everyEntry({ disk: 9 }), { end: { disk: 7 } }],
    ["a wrong directory size", modEntries(), { end: { size: 3 } }],
    ["a gap before the directory", modEntries(), { gap: junk }],
    [
      "a record after the directory",
      modEntries(),
      { afterDirectory: Buffer.from([0x50, 0x4b, 5, 5, 2, 0, 1, 2]) },
    ],
    ["the strong encryption flag", modEntries({ flags: 0x840 })],
    ["junk after the packed data", modEntries({ packedTail: junk })],
  ];

  it.each(unusual)("reads %s", async (_, entries, options) => {
    const archive = rawZip(entries, options);
    const checked = { verifiesChecksum: true };
    const expected = digest(modFiles);
    const target = await save(archive);

    expect(digest(await readAll(openZipFile(target), checked))).toEqual(
      expected,
    );
    expect(digest(await readAll(openZipBuffer(archive), checked))).toEqual(
      expected,
    );
    expect(digest(await readRemotely(archive))).toEqual(expected);
  });

  it("reads more than 65,535 entries without ZIP64", async () => {
    const entries = Array.from({ length: 70_000 }, (_, index) => ({
      name: `f/${index}`,
    }));

    const names = await namesOf(rawZip(entries));

    expect(names).toHaveLength(70_000);
    expect(names.at(-1)).toBe("f/69999");
  });

  it("reads an empty archive", async () => {
    expect(await namesOf(rawZip([]))).toEqual([]);
  });

  describe("names", () => {
    it("turns backslashes into slashes", async () => {
      const reader = await openZipBuffer(
        rawZip([
          { name: "META-INF\\mods.toml", data: "x" },
          { name: "folder\\" },
        ]),
      );

      expect(
        reader.records.map((record) => [record.name, record.isDirectory]),
      ).toEqual([
        ["META-INF/mods.toml", false],
        ["folder/", true],
      ]);
    });

    it("keeps UTF-8 names without the UTF-8 flag", async () => {
      const archive = rawZip([
        { name: "мод/файл 🎮.txt", data: "1", flags: 0 },
      ]);

      expect(await namesOf(archive)).toEqual(["мод/файл 🎮.txt"]);
    });

    it("keeps names in an old encoding readable and apart", async () => {
      const archive = rawZip([
        {
          name: Buffer.from([0x8c, 0xa8, 0xe0, 0x2f, 0x61]),
          data: "1",
          flags: 0,
        },
        {
          name: Buffer.from([0x8d, 0xa8, 0xe0, 0x2f, 0x61]),
          data: "2",
          flags: 0,
        },
      ]);

      expect(await namesOf(archive)).toEqual(["î¿α/a", "ì¿α/a"]);
      expect(
        [...(await readAll(openZipBuffer(archive))).values()].map(String),
      ).toEqual(["1", "2"]);
    });

    it("takes the Unicode name from the extra field when it matches", async () => {
      const raw = Buffer.from([0x8c, 0xa8, 0xe0]);
      const unicodePath = (checksum: number) => {
        const data = Buffer.concat([Buffer.alloc(5, 1), Buffer.from("Мир")]);
        data.writeUInt32LE(checksum, 1);
        return extraField(0x7075, data);
      };

      expect(
        await namesOf(
          rawZip([
            { name: raw, data: "1", flags: 0, extra: unicodePath(crc32(raw)) },
            { name: raw, data: "2", flags: 0, extra: unicodePath(1) },
          ]),
        ),
      ).toEqual(["Мир", "î¿α"]);
    });

    it("keeps every entry with a repeated name, in order", async () => {
      const reader = await openZipBuffer(
        rawZip([
          { name: "a.txt", data: "1" },
          { name: "a.txt", data: "22" },
          { name: "a.txt", data: "333" },
        ]),
      );

      expect(
        await Promise.all(
          reader.records.map(async (record) =>
            String(await reader.read(record)),
          ),
        ),
      ).toEqual(["1", "22", "333"]);
    });

    it("reads data stored under a name that ends with a slash", async () => {
      const files = await readAll(
        openZipBuffer(rawZip([{ name: "fabric.mod.json/", data: MOD }])),
      );

      expect(String(files.get("fabric.mod.json/"))).toBe(MOD);
    });
  });

  describe("broken entries", () => {
    const broken: [string, Partial<RawEntry>, string][] = [
      ["an encrypted entry", { flags: 0x801 }, "Encrypted zip entries"],
      ["an unknown method", { method: 99 }, "Unsupported zip compression"],
      ["a size that is too small", { size: 3 }, "Invalid decompressed"],
      ["a size that is too big", { size: 9999 }, "Invalid decompressed"],
      [
        "a stored entry with different sizes",
        { method: 0, size: 5 },
        "Invalid decompressed",
      ],
      [
        "a wrong local header",
        { local: { signature: 0x11111111 } },
        "Invalid zip entry header",
      ],
      [
        "packed data past the end of the file",
        { compressedSize: 90_000_000 },
        "past the end of the file",
      ],
    ];

    it.each(broken)(
      "reports %s only when it is read",
      async (_, change, text) => {
        const reader = await openZipFile(
          await save(rawZip(modEntries(change))),
        );
        try {
          const [, entry, language] = reader.records;

          await expect(reader.read(entry)).rejects.toThrow(text);
          expect(String(await reader.read(language))).toBe('{"a":"b"}');
        } finally {
          await reader.close();
        }
      },
    );

    it.each([
      ["small", Buffer.from(MOD)],
      ["large", large],
    ])("checks the checksum of a %s entry when asked", async (_, data) => {
      const archive = (crc: number) => rawZip([{ name: "a", data, crc }]);
      const checked = { verifiesChecksum: true };

      const plain = await readAll(openZipBuffer(archive(12_345)));
      expect(plain.get("a")!.equals(data)).toBe(true);
      await expect(
        readAll(openZipBuffer(archive(12_345)), checked),
      ).rejects.toThrow('Invalid zip entry checksum: "a"');
      const unset = await readAll(openZipBuffer(archive(0)), checked);
      expect(unset.get("a")!.equals(data)).toBe(true);
    });

    it("reports damaged data in a large entry", async () => {
      const archive = rawZip([{ name: "a", data: large }]);
      archive.fill(0xff, 1_000_000, 1_000_500);

      await expect(
        readAll(openZipBuffer(archive), { verifiesChecksum: true }),
      ).rejects.toThrow();
    });
  });

  describe("limits", () => {
    it("stops at the entry limit", async () => {
      const archive = rawZip([{ name: "a" }, { name: "b" }, { name: "c" }]);

      await expect(openZipBuffer(archive, { maxEntries: 2 })).rejects.toThrow(
        "Zip archive contains too many entries",
      );
      const reader = await openZipBuffer(archive, { maxEntries: 3 });
      expect(reader.records).toHaveLength(3);
    });

    it("counts real entries, not the declared number", async () => {
      const archive = rawZip([{ name: "a" }, { name: "b" }, { name: "c" }], {
        end: { count: 1 },
      });

      await expect(openZipBuffer(archive, { maxEntries: 2 })).rejects.toThrow(
        "Zip archive contains too many entries",
      );
    });

    it("stops at the directory size limit", async () => {
      await expect(
        openZipBuffer(rawZip([{ name: "a".repeat(500) }]), {
          maxDirectoryBytes: 400,
        }),
      ).rejects.toThrow("Zip directory is too large");
    });

    it("gives up on a file full of end marks", async () => {
      const body = rawZip([{ name: "a" }, { name: "b" }]);
      const marks = Array.from({ length: 2900 }, () =>
        endRecord({ count: 9, size: 9, offset: 0, commentLength: 1 }),
      );
      let reads = 0;
      const data = Buffer.concat([Buffer.alloc(70_000), body, ...marks]);

      await expect(
        ZipReader.open({
          size: data.length,
          directoryChunkBytes: 1024,
          read: async (start, length) => {
            reads++;
            return data.subarray(start, start + length);
          },
          close: async () => undefined,
        }),
      ).rejects.toThrow("Invalid zip archive");
      expect(reads).toBeLessThan(100);
    });

    it.each([
      ["an empty file", Buffer.alloc(0)],
      ["something else", junk],
      ["a cut archive", rawZip(modEntries()).subarray(0, 2000)],
      ["a cut end", rawZip(modEntries()).subarray(0, -2)],
    ])("rejects %s and closes the file", async (_, data) => {
      const target = await save(data);

      await expect(openZipFile(target)).rejects.toThrow("Invalid zip archive");
      await fs.rename(target, `${target}.moved`);
      await fs.remove(`${target}.moved`);
    });
  });

  describe("reading in parts", () => {
    const counted = (data: Buffer) => {
      const lengths: number[] = [];
      let isClosed = false;
      const opening = ZipReader.open({
        size: data.length,
        directoryChunkBytes: 1024 * 1024,
        read: async (start, length) => {
          lengths.push(length);
          return data.subarray(start, start + length);
        },
        close: async () => {
          isClosed = true;
        },
      });
      return { lengths, opening, isClosed: () => isClosed };
    };

    it("does not read the archive to get one small file", async () => {
      const { lengths, opening } = counted(
        rawZip([
          { name: "big.bin", data: randomBytes(8_000_000), method: 0 },
          { name: "small.txt", data: "small" },
        ]),
      );

      const reader = await opening;
      expect(String(await reader.read(reader.records[1]))).toBe("small");

      expect(lengths.reduce((sum, length) => sum + length, 0)).toBeLessThan(
        70_000,
      );
    });

    it.each([
      ["packed", 8],
      ["stored", 0],
    ])("hands out a large %s file piece by piece", async (_, method) => {
      const data = Buffer.concat([
        randomBytes(3_000_000),
        Buffer.alloc(3_000_000, "grubie "),
      ]);
      const target = await save(rawZip([{ name: "big.bin", data, method }]));
      const received = Buffer.alloc(data.length);
      let position = 0;

      const reader = await openZipFile(target);
      try {
        await reader.transfer(
          reader.records[0],
          async (chunk) => {
            expect(chunk.length).toBeLessThanOrEqual(512 * 1024);
            await new Promise((resolve) => setTimeout(resolve, 5));
            position += chunk.copy(received, position);
          },
          { verifiesChecksum: true },
        );
      } finally {
        await reader.close();
      }

      expect(received.equals(data)).toBe(true);
    });

    it("reads a large file with junk after the packed data", async () => {
      const archive = rawZip([
        { name: "big.bin", data: large, packedTail: randomBytes(2_000_000) },
      ]);

      const files = await readAll(openZipFile(await save(archive)), {
        verifiesChecksum: true,
      });

      expect(files.get("big.bin")!.equals(large)).toBe(true);
    });

    it.each([0, 1_000, 3_199_999, 3_200_001])(
      "reports a large file with a declared size of %i",
      async (size) => {
        const archive = rawZip([{ name: "big.bin", data: large, size }]);

        await expect(readAll(openZipFile(await save(archive)))).rejects.toThrow(
          'Invalid decompressed zip entry size: "big.bin"',
        );
      },
    );

    it("stops reading when the data cannot be written", async () => {
      const { lengths, opening, isClosed } = counted(
        rawZip([{ name: "big.bin", data: randomBytes(8_000_000) }]),
      );

      const reader = await opening;
      await expect(
        reader.transfer(reader.records[0], () => {
          throw new Error("disk is full");
        }),
      ).rejects.toThrow("disk is full");

      expect(lengths.length).toBeLessThan(8);
      await reader.close();
      expect(isClosed()).toBe(true);
    });
  });
});
