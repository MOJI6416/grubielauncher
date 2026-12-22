import { getDefaultStore } from "jotai";
import { pathsAtom, settingsAtom } from "@renderer/stores/atoms";
import { normalizeSettings, TSettings } from "@/types/Settings";
import { recordSettingsChange } from "@renderer/features/sync/settingsStamps";
import { readSettingsFile } from "./settingsFile";

const api = window.api;

export const settingsRecovery: { launcherPath: string | null } = {
  launcherPath: null,
};

async function recoverSettings(): Promise<void> {
  const launcherPath = settingsRecovery.launcherPath;
  if (!launcherPath) return;

  const read = await readSettingsFile(launcherPath);
  if (read.status === "broken" && !read.isSaved) {
    throw new Error("settings.json is still locked, it was not overwritten");
  }
  settingsRecovery.launcherPath = null;
  if (read.status !== "ok") return;

  const store = getDefaultStore();
  store.set(
    settingsAtom,
    normalizeSettings(read.data, store.get(settingsAtom).lang),
  );
}

let writeQueue: Promise<void> = Promise.resolve();

type SettingsPatch = Partial<TSettings> | ((current: TSettings) => Partial<TSettings>);

export async function patchSettings(
  patch: SettingsPatch,
  options: { synced?: boolean } = {},
): Promise<void> {
  const run = writeQueue.then(async () => {
    const store = getDefaultStore();
    const { launcher } = store.get(pathsAtom);

    if (!launcher) {
      throw new Error("Launcher path is not ready, settings were not saved");
    }

    await recoverSettings();
    const previous = store.get(settingsAtom);
    const changes = typeof patch === "function" ? patch(previous) : patch;
    if (typeof patch === "function" && Object.keys(changes).length === 0) return;

    const settingsPath = await api.path.join(launcher, "settings.json");
    const next = { ...previous, ...changes };

    if (!(await api.fs.writeJSON(settingsPath, next))) {
      throw new Error("settings.json was not written");
    }

    store.set(settingsAtom, next);
    if (!options.synced) recordSettingsChange(previous, next);
  });

  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );

  return run;
}
