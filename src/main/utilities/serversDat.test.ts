import fs from "fs-extra";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IServer } from "@/types/ServersList";
import { NBT_TAG } from "./nbt/tags";
import { nbt, writeNbt } from "./nbt/write";
import { ServersDatParseError, readNBT, writeNBT } from "./serversDat";

let folder: string;
let file: string;

const server = (extra: Partial<IServer> = {}): IServer => ({
  name: "A",
  ip: "h",
  icon: "",
  acceptTextures: null,
  hidden: null,
  ...extra,
});

beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-servers-"));
  file = path.join(folder, "servers.dat");
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.remove(folder);
});

describe("servers.dat", () => {
  it("keeps the exact bytes earlier launcher versions wrote", async () => {
    await writeNBT([], file);
    expect((await fs.readFile(file)).toString("hex")).toBe(
      "0a0000090007736572766572730a0000000000",
    );

    await writeNBT(
      [server({ hidden: 1 }), server({ name: "Мир €", acceptTextures: 0 })],
      file,
    );
    expect((await fs.readFile(file)).toString("hex")).toBe(
      "0a0000090007736572766572730a00000002" +
        "0800046e616d65000141080002697000016808000469636f6e0000" +
        "01000668696464656e0100" +
        "0800046e616d65000ad09cd0b8d18020e282ac" +
        "080002697000016808000469636f6e0000" +
        "01000e6163636570745465787475726573000000",
    );
  });

  it("reads back what it wrote and leaves no temporary files", async () => {
    const servers = [
      server({ name: "Сервер друзей", acceptTextures: 1 }),
      server({ hidden: 0, icon: "iVBOR" }),
    ];
    await writeNBT(servers, file);
    expect(await readNBT(file)).toEqual(servers);
    expect(await fs.readdir(folder)).toEqual(["servers.dat"]);
  });

  it("keeps a large icon and drops one the format cannot hold", async () => {
    const large = "x".repeat(65535);
    await writeNBT(
      [server({ icon: large }), server({ icon: `${large}x` })],
      file,
    );
    const icons = (await readNBT(file)).map(({ icon }) => icon?.length);
    expect(icons).toEqual([65535, 0]);
  });

  it("keeps emoji in a name", async () => {
    const servers = [server({ name: "🗡 PvP 👨‍👩‍👧" })];
    await writeNBT(servers, file);
    expect(await readNBT(file)).toEqual(servers);
  });

  it("reads an emoji name saved by the game", async () => {
    await fs.writeFile(
      file,
      writeNbt({
        servers: nbt.list(NBT_TAG.Compound, [
          nbt.compound({ name: nbt.string("🗡 PvP"), ip: nbt.string("h") }),
        ]),
      }),
    );
    expect((await readNBT(file))[0].name).toBe("🗡 PvP");
  });

  it("reports a broken file and treats a missing one as empty", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await fs.writeFile(file, Buffer.from([10, 0, 0, 9, 0]));
    await expect(readNBT(file)).rejects.toThrow(ServersDatParseError);
    expect(await readNBT(path.join(folder, "none.dat"))).toEqual([]);
  });
});
