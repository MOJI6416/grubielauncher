import os from "os";
import path from "path";
import fs from "fs-extra";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createZipArchive } from "../../utilities/archiver";

const fake = vi.hoisted(() => ({ cache: "", submits: 0 }));

vi.mock("../../windows/mainWindow", () => ({ mainWindow: null }));
vi.mock("../../utilities/worldBackups", () => ({ isVersionRunning: () => false }));
vi.mock("../../utilities/other", () => ({ getLauncherPaths: () => ({ cache: fake.cache }) }));
vi.mock("../../utilities/downloader", () => ({ Downloader: class {} }));
vi.mock("../../journal/journal", () => ({
  journal: { warn: () => undefined, error: () => undefined, info: () => undefined },
}));
vi.mock("./translationApi", () => ({
  UNSUPPORTED_REASON: "unsupported",
  TranslationApiUnavailable: class extends Error {},
  isUnauthorized: () => false,
  TranslationApi: class {
    hasToken() {
      return true;
    }
    async matchPacks() {
      return [];
    }
    async lookup(_lang: string, hashes: string[]) {
      return hashes.map((hash) => ({ hash, status: "missing" }));
    }
    async submit(_lang: string, units: Array<{ hash: string }>) {
      fake.submits++;
      return { accepted: units.map((unit) => unit.hash), queued: units.length, rejected: [] };
    }
  },
}));

import { getModTranslationStatus, runSync } from "./sync";

let root: string;
let instance: string;
const stateFile = () => path.join(instance, "storage", "mod-translations", "state.json");

beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-i18n-retry-"));
  fake.cache = path.join(root, "cache");
  instance = path.join(root, "ATM9");
  await fs.outputFile(
    path.join(instance, "version.json"),
    JSON.stringify({ version: { id: "1.20.1" }, loader: { mods: [] } }),
  );
  await fs.outputFile(path.join(instance, "options.txt"), "lang:ru_ru\n");
  await createZipArchive([], path.join(instance, "mods", "quests.jar"), undefined, 6, undefined, [
    { name: "fabric.mod.json", data: Buffer.from('{"id":"quests","name":"Quests"}') },
    { name: "assets/quests/lang/en_us.json", data: Buffer.from('{"atm9.quest.1.title":"Collect the ore"}') },
  ]);
  await fs.outputJSON(stateFile(), { enabled: true });
  await getModTranslationStatus(instance, { launcherLang: "ru", token: "t" });
});

afterAll(async () => {
  await fs.remove(root);
});

describe("retrying after the daily limit", () => {
  it("waits for the stored reset on its own, and tries again when the player asks", async () => {
    const state = await fs.readJSON(stateFile());
    await fs.outputJSON(stateFile(), {
      ...state,
      enabled: true,
      error: "quota",
      quotaUntil: Date.now() + 60 * 60 * 1000,
    });

    await runSync(instance, "refresh");
    expect(fake.submits).toBe(0);
    expect((await fs.readJSON(stateFile())).error).toBe("quota");

    await runSync(instance, "retry");
    expect(fake.submits).toBe(1);
    const after = await fs.readJSON(stateFile());
    expect(after.error).toBeNull();
    expect(after.quotaUntil).toBeNull();
  });
});
