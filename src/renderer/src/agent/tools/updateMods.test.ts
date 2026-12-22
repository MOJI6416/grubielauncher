import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IUpdateCheckRequest } from "@/types/Updates";

const checkUpdates = vi.fn();
const files = new Set<string>();

(globalThis as unknown as { window: unknown }).window = {
  api: {
    path: { join: (...parts: string[]) => parts.join("/") },
    fs: {
      writeJSON: async () => true,
      pathExists: async () => true,
      readdir: async () => [...files],
    },
    version: { save: async () => true },
    mods: { check: async () => ({ success: true }) },
    modManager: { ptToFolder: async () => "mods" },
    backend: { checkUpdates },
  },
};

const { getDefaultStore } = await import("jotai");
const { DEFAULT_SETTINGS } = await import("@/types/Settings");
const { Version } = await import("@renderer/classes/Version");
const atoms = await import("@renderer/stores/atoms");
const { updateMods } = await import("./repair");

const store = getDefaultStore();

function mod(id: string, extra: Record<string, unknown> = {}) {
  return {
    title: id,
    id,
    provider: "modrinth",
    projectType: "mod",
    version: {
      id: "old",
      files: [{ filename: `${id}.jar` }],
      dependencies: [],
    },
    ...extra,
  };
}

function instance(mods: unknown[], extra: Record<string, unknown> = {}) {
  const version = new Version({
    name: "Pack",
    loader: { name: "quilt", version: { id: "1" }, mods },
    version: { id: "1.21.1", type: "release", url: "", serverManager: false },
    build: 1,
    downloadedVersion: false,
    lastUpdate: new Date(0),
    runArguments: { jvm: "", game: "" },
    image: "",
    ...extra,
  } as never);
  version.versionPath = "C:/instances/Pack";
  store.set(atoms.versionsAtom, [version]);
  return version;
}

beforeEach(() => {
  files.clear();
  checkUpdates.mockReset();
  checkUpdates.mockImplementation(async (request: IUpdateCheckRequest) => ({
    channel: request.channel,
    items: request.items.map((item) => ({
      provider: item.provider,
      id: item.id,
      status: "update",
      latest: {
        id: "new",
        name: "2.0",
        versionNumber: "2.0",
        releaseType: "release",
        files: [{ filename: `${item.id}-2.jar`, url: "u", size: 1 }],
      },
    })),
  }));
  store.set(atoms.settingsAtom, { ...DEFAULT_SETTINGS });
  store.set(atoms.consolesAtom, { consoles: [] });
  store.set(atoms.installActiveAtom, false);
  store.set(atoms.isRunningAtom, false);
});

describe("update_mods", () => {
  it("leaves pinned mods alone and names them", async () => {
    const version = instance([mod("a"), mod("b", { pinned: true })]);
    const result = await updateMods.run({ instance: "Pack" });

    expect(result).toMatchObject({
      ok: true,
      data: { updated: [{ title: "a" }], pinnedByUser: ["b"] },
    });
    expect(version.version.loader.mods.map((item) => item.version?.id)).toEqual(
      ["new", "old"],
    );
    expect(version.version.loader.mods[1].pinned).toBe(true);
  });

  it("asks for the channel and the loader the player uses", async () => {
    instance([mod("a"), mod("b", { loader: "fabric" })], {
      updateChannel: "beta",
    });
    await updateMods.run({ instance: "Pack" });

    expect(
      checkUpdates.mock.calls.map(([request]) => [
        request.loader,
        request.channel,
        request.items.map((item: { id: string }) => item.id),
      ]),
    ).toEqual([
      ["quilt", "beta", ["a"]],
      ["fabric", "beta", ["b"]],
    ]);
  });

  it("checks every mod of a big instance", async () => {
    instance(Array.from({ length: 150 }, (_, index) => mod(`m${index}`)));
    const result = await updateMods.run({ instance: "Pack" });

    expect(
      result.ok && (result.data as { updated: unknown[] }).updated,
    ).toHaveLength(150);
  });

  it("keeps a switched off mod off", async () => {
    files.add("a.jar.disabled");
    const version = instance([mod("a")]);
    await updateMods.run({ instance: "Pack" });

    expect(version.version.loader.mods[0].version?.files[0]).toMatchObject({
      filename: "a-2.jar",
      disabled: true,
    });
  });

  it("does not say everything is current when nothing answered", async () => {
    checkUpdates.mockResolvedValue(null);
    instance([mod("a")]);

    expect((await updateMods.run({ instance: "Pack" })).ok).toBe(false);
  });
});
