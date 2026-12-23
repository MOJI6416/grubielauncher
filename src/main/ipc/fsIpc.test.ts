import fs from "fs-extra";
import os from "os";
import path from "path";
import zlib from "zlib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

type InvokeHandler = (event: unknown, ...args: unknown[]) => unknown;

const state = vi.hoisted(() => ({
  root: "",
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => unknown>(),
}));

vi.mock("electron", () => ({
  app: {
    getPath: () => state.root,
    getAppPath: () => `${state.root}/app`,
  },
  ipcMain: {
    on: () => undefined,
    removeAllListeners: () => undefined,
    removeHandler: (channel: string) => state.handlers.delete(channel),
    handle: (channel: string, handler: InvokeHandler) =>
      state.handlers.set(channel, handler),
  },
}));
vi.mock("../utilities/dataRoot", () => ({ getDataRoot: () => state.root }));

import { deserialize } from "../utilities/nbt/read";
import { nbt, writeNbt, type NbtTag } from "../utilities/nbt/write";
import { readTestZip } from "../utilities/testZip";
import { registerFsIpc } from "./fsIpc";

const PLAYER_UUID = "30d67d36-f877-40b1-920b-7179839b9f60";
const OLD_WORLD = "Мир 1.21";
const NEW_WORLD = "Мир 26.4";

const OLD_PLAYER_FILES = [
  `playerdata/${PLAYER_UUID}.dat`,
  `playerdata/${PLAYER_UUID}.dat_old`,
  `stats/${PLAYER_UUID}.json`,
  `advancements/${PLAYER_UUID}.json`,
];
const NEW_PLAYER_FILES = [
  `players/data/${PLAYER_UUID}.dat`,
  `players/data/${PLAYER_UUID}.dat_old`,
  `players/stats/${PLAYER_UUID}.json`,
  `players/advancements/${PLAYER_UUID}.json`,
];
const OLD_WORLD_FILES = ["region/r.0.0.mca", "data/scoreboard.dat"];
const NEW_WORLD_FILES = [
  "dimensions/minecraft/overworld/region/r.0.0.mca",
  "data/minecraft/scoreboard.dat",
  "datapacks/arena/data/arena/function/players/join.mcfunction",
];

let instancePath = "";

function levelDat(name: string, player: Record<string, NbtTag>): Buffer {
  return zlib.gzipSync(
    writeNbt({
      Data: nbt.compound({
        LevelName: nbt.string(name),
        ...player,
        DataVersion: nbt.int(4903),
      }),
    }),
  );
}

async function writeWorld(name: string, files: string[], level: Buffer) {
  const worldPath = path.join(instancePath, "saves", name);
  for (const file of files) {
    await fs.outputFile(path.join(worldPath, file), `bytes of ${file}`);
  }
  await fs.outputFile(path.join(worldPath, "session.lock"), "lock");
  await fs.outputFile(path.join(worldPath, "level.dat"), level);
  await fs.outputFile(path.join(worldPath, "level.dat_old"), level);
}

async function archive(channel: string, sources: string[]) {
  const zipPath = path.join(state.root, `${channel.replace(":", "-")}.zip`);
  const handler = state.handlers.get(channel);
  const result = await handler?.(
    {},
    sources.map((source) => path.join(instancePath, source)),
    zipPath,
    instancePath,
  );
  expect(result).toBe(true);
  return readTestZip(zipPath);
}

async function levelData(zip: Map<string, Buffer>, entry: string) {
  const raw = zip.get(entry);
  if (!raw) throw new Error(`missing archive entry ${entry}`);
  const level = await deserialize<{ Data: Record<string, unknown> }>(
    new Uint8Array(zlib.gunzipSync(raw)),
  );
  return level.Data;
}

const inWorld = (world: string, files: string[]) =>
  files.map((file) => `saves/${world}/${file}`);

beforeAll(async () => {
  state.root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-fs-ipc-"));
  instancePath = path.join(state.root, "instance");

  await writeWorld(
    OLD_WORLD,
    [...OLD_WORLD_FILES, ...OLD_PLAYER_FILES],
    levelDat(OLD_WORLD, {
      Player: nbt.compound({ XpLevel: nbt.int(42) }),
    }),
  );
  await writeWorld(
    NEW_WORLD,
    [...NEW_WORLD_FILES, ...NEW_PLAYER_FILES],
    levelDat(NEW_WORLD, {
      singleplayer_uuid: nbt.ints([
        -616751661, 1180840486, -1799367252, -2146612723,
      ]),
    }),
  );

  registerFsIpc();
});

afterAll(async () => {
  await fs.remove(state.root);
});

describe("file:archiveForPublish", () => {
  it.each([
    ["the whole saves folder", ["saves"]],
    ["worlds picked one by one", [`saves/${OLD_WORLD}`, `saves/${NEW_WORLD}`]],
  ])("leaves the player out of old and new worlds: %s", async (_, sources) => {
    const zip = await archive("file:archiveForPublish", sources);
    const files = [...zip.keys()].filter((name) => !name.endsWith("/"));

    expect(files.sort()).toEqual(
      [
        ...inWorld(OLD_WORLD, OLD_WORLD_FILES),
        ...inWorld(NEW_WORLD, NEW_WORLD_FILES),
        ...inWorld(OLD_WORLD, ["level.dat", "level.dat_old"]),
        ...inWorld(NEW_WORLD, ["level.dat", "level.dat_old"]),
      ].sort(),
    );
    expect([...zip.keys()].filter((name) => name.includes(PLAYER_UUID))).toEqual(
      [],
    );

    for (const world of [OLD_WORLD, NEW_WORLD]) {
      for (const file of ["level.dat", "level.dat_old"]) {
        expect(await levelData(zip, `saves/${world}/${file}`)).toEqual({
          LevelName: world,
          DataVersion: 4903,
        });
      }
    }
  });
});

describe("file:archiveFiles", () => {
  it("keeps exporting worlds of both layouts with their players", async () => {
    const zip = await archive("file:archiveFiles", ["saves"]);

    expect([...zip.keys()]).toEqual(
      expect.arrayContaining([
        ...inWorld(OLD_WORLD, OLD_PLAYER_FILES),
        ...inWorld(NEW_WORLD, NEW_PLAYER_FILES),
      ]),
    );
    expect(await levelData(zip, `saves/${NEW_WORLD}/level.dat`)).toHaveProperty(
      "singleplayer_uuid",
    );
  });
});
