import type { AppUpdater } from "electron-updater";

let loading: Promise<AppUpdater> | null = null;

export function loadAutoUpdater(): Promise<AppUpdater> {
  loading ??= import("electron-updater").then(
    (module) => module.autoUpdater ?? module.default.autoUpdater,
  );
  return loading;
}

export async function prepareAutoUpdater(): Promise<AppUpdater> {
  const autoUpdater = await loadAutoUpdater();
  autoUpdater.disableDifferentialDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  return autoUpdater;
}
