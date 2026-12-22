import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import os from "os";
import path from "path";
import { createHash } from "crypto";
import { Readable } from "stream";
import axios from "axios";
import fs from "fs-extra";

const hoisted = vi.hoisted(() => ({ root: "" }));

vi.mock("electron", () => ({
  app: {
    getPath: (key: string) => `${hoisted.root}/${key}`,
    getAppPath: () => `${hoisted.root}/app`,
    getVersion: () => "0.0.0",
  },
}));
vi.mock("../windows/mainWindow", () => ({ mainWindow: null }));

import { Downloader } from "./downloader";

const URL = "https://libraries.minecraft.net/a.jar";
const GOOD = "the real library";

function answer(content: string) {
  return {
    status: 200,
    headers: { "content-length": String(content.length) },
    data: Readable.from([Buffer.from(content)]),
  };
}

let destination = "";

beforeEach(async () => {
  hoisted.root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-sources-"));
  destination = path.join(
    hoisted.root,
    "appData",
    ".grubielauncher",
    "minecraft",
    "libraries",
    "a.jar",
  );
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(hoisted.root);
});

function download() {
  return new Downloader(1).downloadFiles([
    {
      url: URL,
      destination,
      group: "libraries",
      sha1: createHash("sha1").update(GOOD).digest("hex"),
      size: GOOD.length,
    },
  ]);
}

describe("Downloader sources", () => {
  it("takes the file from the next source when the first one sends a damaged file", async () => {
    const asked: string[] = [];
    vi.spyOn(axios, "get").mockImplementation(async (url) => {
      asked.push(url);
      return answer(url === URL ? "damaged library!" : GOOD);
    });

    await download();

    expect(await fs.readFile(destination, "utf-8")).toBe(GOOD);
    expect(asked).toHaveLength(2);
    expect(new Set(asked).size).toBe(2);
  });

  it("stops at once and names the reason when the disk is full", async () => {
    const get = vi
      .spyOn(axios, "get")
      .mockImplementation(async () => answer(GOOD));
    vi.spyOn(fs, "createWriteStream").mockImplementation((() => {
      const error = Object.assign(new Error("ENOSPC: no space left on device"), {
        code: "ENOSPC",
      });
      const { EventEmitter } = require("events");
      const writer = Object.assign(new EventEmitter(), {
        closed: true,
        destroy: () => {},
      });
      setImmediate(() => writer.emit("error", error));
      return writer;
    }) as unknown as typeof fs.createWriteStream);

    await expect(download()).rejects.toMatchObject({ code: "ENOSPC" });
    expect(get).not.toHaveBeenCalled();
  });
});
