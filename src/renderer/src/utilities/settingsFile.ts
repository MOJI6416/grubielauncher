import type { TSettings } from "@/types/Settings";
import { ignoreFailure } from "./ignoreFailure";

const api = window.api;

const READ_ATTEMPTS = 3;
const RETRY_DELAY_MS = 250;

export const BROKEN_SETTINGS_FILE = "settings.broken.json";

export type SettingsRead =
  | { status: "ok"; data: Partial<TSettings> }
  | { status: "missing" }
  | { status: "broken"; isSaved: boolean };

function isSettings(value: unknown): value is Partial<TSettings> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export async function readSettingsFile(
  launcherPath: string,
): Promise<SettingsRead> {
  const filePath = await api.path.join(launcherPath, "settings.json");
  if (!(await api.fs.pathExists(filePath))) return { status: "missing" };

  for (let attempt = 1; attempt <= READ_ATTEMPTS; attempt += 1) {
    const data = await api.fs
      .readJSON<unknown>(filePath, "utf-8")
      .catch(ignoreFailure);
    if (isSettings(data)) return { status: "ok", data };
    if (attempt < READ_ATTEMPTS) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }

  const saved = await api.fs
    .copy(filePath, await api.path.join(launcherPath, BROKEN_SETTINGS_FILE))
    .catch(ignoreFailure);
  return { status: "broken", isSaved: saved === true };
}
