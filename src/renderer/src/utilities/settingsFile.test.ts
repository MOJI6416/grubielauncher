import { beforeEach, describe, expect, it, vi } from "vitest";

const disk = vi.hoisted(() => ({
  exists: true,
  reads: [] as unknown[],
  copied: [] as string[],
  canCopy: true,
}));

vi.hoisted(() => {
  vi.stubGlobal("window", {
    api: {
      path: { join: async (...parts: string[]) => parts.join("/") },
      fs: {
        pathExists: async () => disk.exists,
        readJSON: async () => disk.reads.shift() ?? null,
        copy: async (_from: string, to: string) => {
          if (disk.canCopy) disk.copied.push(to);
          return disk.canCopy;
        },
      },
    },
  });
});

import { readSettingsFile } from "./settingsFile";

describe("readSettingsFile", () => {
  beforeEach(() => {
    disk.exists = true;
    disk.reads = [];
    disk.copied = [];
    disk.canCopy = true;
  });

  it("tells a first start from a file that cannot be read", async () => {
    disk.exists = false;
    expect(await readSettingsFile("root")).toEqual({ status: "missing" });
  });

  it("tries again when the file is busy for a moment", async () => {
    disk.reads = [null, { lang: "ru" }];
    expect(await readSettingsFile("root")).toEqual({
      status: "ok",
      data: { lang: "ru" },
    });
    expect(disk.copied).toEqual([]);
  });

  it("saves a copy of a broken file", async () => {
    expect(await readSettingsFile("root")).toEqual({
      status: "broken",
      isSaved: true,
    });
    expect(disk.copied).toEqual(["root/settings.broken.json"]);
  });

  it("says when even a copy could not be made", async () => {
    disk.canCopy = false;
    expect(await readSettingsFile("root")).toEqual({
      status: "broken",
      isSaved: false,
    });
  });
});
