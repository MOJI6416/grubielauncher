import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultStore } from "jotai";
import type { ILocalAccount } from "@/types/Account";
import type { TSettings } from "@/types/Settings";
import type { Version } from "@renderer/classes/Version";

vi.hoisted(() => {
  vi.stubGlobal("window", { api: {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
});

const mocks = vi.hoisted(() => ({
  repair: vi.fn(),
  checkBlocked: vi.fn(),
  failure: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@renderer/i18n", () => ({ default: { t: (key: string) => key } }));
vi.mock("@renderer/stores/atoms", async () => {
  const { atom } = await import("jotai");
  return { internetAtom: atom(true), versionsAtom: atom<unknown[]>([]) };
});
vi.mock("@renderer/features/instances/repairFiles", () => ({
  repairInstanceFiles: mocks.repair,
}));
vi.mock("@renderer/features/instances/serverConf", () => ({
  readServerConf: async () => undefined,
}));
vi.mock("@renderer/features/instances/instanceRevision", () => ({
  bumpInstanceDataRevision: () => {},
}));
vi.mock("@renderer/utilities/blockedMods", () => ({
  checkBlockedMods: mocks.checkBlocked,
  applyBlockedModFilePaths: () => false,
}));
vi.mock("@renderer/utilities/failures", () => ({
  showFailureToast: mocks.failure,
}));
vi.mock("@renderer/utilities/errorToast", () => ({
  showErrorToast: mocks.error,
}));
vi.mock("@renderer/utilities/toast", () => ({ toast: { info: () => {} } }));
vi.mock("@renderer/utilities/lazyPreload", () => ({ preload: () => {} }));
vi.mock("./lazyDialogs", () => ({ LazyBlockedMods: { preload: () => {} } }));

import { internetAtom } from "@renderer/stores/atoms";
import { blockedModsOpenAtom, blockedModsResumeAtom } from "./atoms";
import { downloadThenPlay } from "./downloadThenPlay";

const store = getDefaultStore();

function start(play: () => Promise<void>) {
  const version = {
    hasManifest: false,
    versionPath: "pack",
    version: { name: "pack", loader: { mods: [] } },
    save: async () => true,
  } as unknown as Version;
  mocks.repair.mockImplementation(async () => {
    version.hasManifest = true;
  });
  return downloadThenPlay({
    version,
    account: {} as ILocalAccount,
    settings: {} as TSettings,
    play,
  });
}

describe("downloadThenPlay", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    store.set(internetAtom, true);
    store.set(blockedModsOpenAtom, false);
    store.set(blockedModsResumeAtom, null);
    mocks.checkBlocked.mockResolvedValue({ blockedMods: [], mods: [] });
  });

  it("starts the game once the files are in place", async () => {
    const play = vi.fn(async () => {});
    await start(play);
    expect(mocks.repair).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("does not start the game after a failed download", async () => {
    const play = vi.fn(async () => {});
    const running = start(play);
    mocks.repair.mockRejectedValue(new Error("no space"));
    await running;
    expect(play).not.toHaveBeenCalled();
    expect(mocks.failure).toHaveBeenCalledTimes(1);
  });

  it("says that the internet is needed instead of downloading", async () => {
    store.set(internetAtom, false);
    const play = vi.fn(async () => {});
    await start(play);
    expect(mocks.repair).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledTimes(1);
  });

  it("waits for the files the player has to download by hand", async () => {
    mocks.checkBlocked.mockResolvedValue({ blockedMods: [{}], mods: [] });
    const play = vi.fn(async () => {});
    await start(play);
    expect(store.get(blockedModsOpenAtom)).toBe(true);
    expect(play).not.toHaveBeenCalled();

    await store.get(blockedModsResumeAtom)?.run([]);
    expect(play).toHaveBeenCalledTimes(1);
  });
});
