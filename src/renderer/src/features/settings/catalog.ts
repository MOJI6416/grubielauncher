import { DEFAULT_SETTINGS, type TSettings } from "@/types/Settings";

export type SettingsSectionId =
  | "game"
  | "downloads"
  | "appearance"
  | "voice"
  | "privacy"
  | "storage"
  | "launcher";

export type SettingsEntryId =
  | "memory"
  | "optimizedJvm"
  | "highPriority"
  | "gpuPreference"
  | "linuxTools"
  | "wrapperCommand"
  | "launchEnv"
  | "launchHooks"
  | "java"
  | "downloadLimit"
  | "downloadSource"
  | "mirrorRouting"
  | "modUpdateChannel"
  | "catalogLinks"
  | "language"
  | "theme"
  | "uiScale"
  | "logFontSize"
  | "accent"
  | "highContrast"
  | "gamepad"
  | "bigMode"
  | "motion"
  | "ambientTint"
  | "backgroundGrain"
  | "seasonalDecor"
  | "mascot"
  | "sidebarCollapsed"
  | "layoutPresets"
  | "layoutCustomize"
  | "layoutSidebar"
  | "layoutDock"
  | "layoutDockLimit"
  | "layoutHome"
  | "layoutInstanceTab"
  | "layoutTabs"
  | "layoutOverview"
  | "startScreen"
  | "gameWindow"
  | "closeToTray"
  | "launchAtLogin"
  | "sounds"
  | "shortcuts"
  | "voiceDevices"
  | "voicePtt"
  | "voiceHotkeys"
  | "voiceNoiseSuppression"
  | "voiceAutoGain"
  | "voiceEchoCancellation"
  | "voiceGate"
  | "voiceOverlay"
  | "overlayToasts"
  | "autoWorldBackup"
  | "worldBackupKeep"
  | "sharedGameSettings"
  | "streamerMode"
  | "streamerModeAuto"
  | "discordActivity"
  | "hideServerInRpc"
  | "directConnect"
  | "crashTelemetry"
  | "usageStats"
  | "packAnalytics"
  | "agentProviders"
  | "aiLogAnalysis"
  | "agentChatSync"
  | "accountSync"
  | "devMode"
  | "blockedPlayers"
  | "allowedPaths"
  | "storageUsage"
  | "dataLocation"
  | "storageCleanup"
  | "folders"
  | "errorLog"
  | "connectivityCheck"
  | "supportReport"
  | "verboseJournal"
  | "links"
  | "releaseHistory";

export type SettingsKey = keyof TSettings;

export type SettingsEntryLink = "agent";

export interface SettingsEntryDef {
  id: SettingsEntryId;
  section: SettingsSectionId;
  keys: SettingsKey[];
  neutral?: boolean;
  platforms?: string[];
  link?: SettingsEntryLink;
}

export const SETTINGS_SECTIONS: SettingsSectionId[] = [
  "game",
  "downloads",
  "appearance",
  "voice",
  "privacy",
  "storage",
  "launcher",
];

const SECTION_ALIASES: Record<string, SettingsSectionId> = {
  interface: "appearance",
  themes: "appearance",
  layout: "appearance",
  system: "launcher",
  support: "launcher",
  about: "launcher",
  assistant: "privacy",
};

export const SCREEN_STATE_KEYS: SettingsKey[] = ["instancesView", "instancesSort"];

export const SETTINGS_ENTRIES: SettingsEntryDef[] = [
  { id: "memory", section: "game", keys: ["xmx"] },
  { id: "optimizedJvm", section: "game", keys: ["optimizedJvm"] },
  {
    id: "highPriority",
    section: "game",
    keys: ["highPriority"],
    platforms: ["win32"],
  },
  {
    id: "gpuPreference",
    section: "game",
    keys: ["gpuPreference"],
    platforms: ["win32", "linux"],
  },
  {
    id: "linuxTools",
    section: "game",
    keys: ["gameMode", "mangoHud"],
    platforms: ["linux"],
  },
  {
    id: "wrapperCommand",
    section: "game",
    keys: ["wrapperCommand"],
    platforms: ["linux"],
  },
  {
    id: "launchEnv",
    section: "game",
    keys: ["launchEnv"],
    platforms: ["linux"],
  },
  {
    id: "launchHooks",
    section: "game",
    keys: ["preLaunchCommand", "postExitCommand"],
    platforms: ["linux"],
  },
  {
    id: "gameWindow",
    section: "game",
    keys: ["gameWindow", "restoreAfterGame"],
  },
  { id: "java", section: "game", keys: [] },
  { id: "autoWorldBackup", section: "game", keys: ["autoWorldBackup"] },
  { id: "worldBackupKeep", section: "game", keys: ["worldBackupKeep"] },
  { id: "sharedGameSettings", section: "game", keys: [] },
  { id: "downloadSource", section: "downloads", keys: ["downloadSource"] },
  { id: "downloadLimit", section: "downloads", keys: ["downloadLimit"] },
  { id: "connectivityCheck", section: "downloads", keys: [] },
  { id: "modUpdateChannel", section: "downloads", keys: ["modUpdateChannel"] },
  { id: "catalogLinks", section: "downloads", keys: ["catalogLinks"] },
  { id: "mirrorRouting", section: "downloads", keys: [] },
  { id: "theme", section: "appearance", keys: ["themeId"] },
  { id: "accent", section: "appearance", keys: ["accent", "accentOverride"] },
  { id: "language", section: "appearance", keys: ["lang"], neutral: true },
  { id: "uiScale", section: "appearance", keys: ["uiScale"] },
  { id: "highContrast", section: "appearance", keys: ["highContrast"] },
  { id: "motion", section: "appearance", keys: ["motion"] },
  { id: "ambientTint", section: "appearance", keys: ["ambientTint"] },
  { id: "backgroundGrain", section: "appearance", keys: ["backgroundGrain"] },
  { id: "seasonalDecor", section: "appearance", keys: ["seasonalDecor"] },
  { id: "mascot", section: "appearance", keys: ["mascot"] },
  {
    id: "sounds",
    section: "appearance",
    keys: [
      "sounds",
      "soundVolume",
      "soundSet",
      "soundInterface",
      "soundEvents",
      "soundMessages",
      "soundVoice",
    ],
  },
  { id: "logFontSize", section: "appearance", keys: ["logFontSize"] },
  { id: "gamepad", section: "appearance", keys: ["gamepad"] },
  { id: "bigMode", section: "appearance", keys: ["bigModeOnStart"] },
  { id: "layoutPresets", section: "appearance", keys: [] },
  { id: "layoutCustomize", section: "appearance", keys: ["interface"] },
  { id: "sidebarCollapsed", section: "appearance", keys: ["sidebarCollapsed"] },
  { id: "layoutSidebar", section: "appearance", keys: [] },
  { id: "layoutDock", section: "appearance", keys: [] },
  { id: "layoutDockLimit", section: "appearance", keys: [] },
  { id: "layoutHome", section: "appearance", keys: [] },
  { id: "layoutInstanceTab", section: "appearance", keys: [] },
  { id: "layoutTabs", section: "appearance", keys: [] },
  { id: "layoutOverview", section: "appearance", keys: [] },
  { id: "shortcuts", section: "appearance", keys: [] },
  { id: "voiceDevices", section: "voice", keys: [] },
  { id: "voicePtt", section: "voice", keys: ["voicePtt", "voicePttBind"] },
  {
    id: "voiceHotkeys",
    section: "voice",
    keys: ["voiceMuteBind", "voiceDeafenBind"],
  },
  {
    id: "voiceNoiseSuppression",
    section: "voice",
    keys: ["voiceNoiseSuppression"],
  },
  { id: "voiceAutoGain", section: "voice", keys: ["voiceAutoGain"] },
  {
    id: "voiceEchoCancellation",
    section: "voice",
    keys: ["voiceEchoCancellation"],
  },
  {
    id: "voiceGate",
    section: "voice",
    keys: ["voiceGate", "voiceGateThreshold"],
  },
  {
    id: "voiceOverlay",
    section: "voice",
    keys: ["voiceOverlay", "voiceOverlayCorner", "voiceOverlayDisplay"],
  },
  {
    id: "overlayToasts",
    section: "voice",
    keys: ["overlayToasts", "overlayAcceptBind"],
  },
  { id: "streamerMode", section: "privacy", keys: ["streamerMode"] },
  { id: "streamerModeAuto", section: "privacy", keys: ["streamerModeAuto"] },
  { id: "discordActivity", section: "privacy", keys: ["discordActivity"] },
  { id: "hideServerInRpc", section: "privacy", keys: ["hideServerInRpc"] },
  { id: "directConnect", section: "privacy", keys: ["directConnect"] },
  { id: "crashTelemetry", section: "privacy", keys: ["crashTelemetry"] },
  { id: "usageStats", section: "privacy", keys: ["usageStats"] },
  { id: "packAnalytics", section: "privacy", keys: ["packAnalytics"] },
  { id: "accountSync", section: "privacy", keys: ["accountSync"] },
  { id: "agentChatSync", section: "privacy", keys: ["agentChatSync"] },
  { id: "aiLogAnalysis", section: "privacy", keys: ["aiLogAnalysis"] },
  { id: "agentProviders", section: "privacy", keys: [], link: "agent" },
  { id: "blockedPlayers", section: "privacy", keys: [] },
  { id: "allowedPaths", section: "privacy", keys: [] },
  { id: "storageUsage", section: "storage", keys: [] },
  { id: "dataLocation", section: "storage", keys: [] },
  { id: "storageCleanup", section: "storage", keys: [] },
  { id: "folders", section: "storage", keys: [] },
  { id: "closeToTray", section: "launcher", keys: ["closeToTray"] },
  { id: "launchAtLogin", section: "launcher", keys: [] },
  { id: "startScreen", section: "launcher", keys: ["startScreen"] },
  { id: "supportReport", section: "launcher", keys: [] },
  { id: "errorLog", section: "launcher", keys: [] },
  { id: "verboseJournal", section: "launcher", keys: [] },
  { id: "devMode", section: "launcher", keys: ["devMode"] },
  { id: "links", section: "launcher", keys: [] },
  { id: "releaseHistory", section: "launcher", keys: [] },
];

const ENTRY_BY_ID = new Map(SETTINGS_ENTRIES.map((entry) => [entry.id, entry]));

export function entrySection(id: SettingsEntryId): SettingsSectionId {
  return ENTRY_BY_ID.get(id)?.section ?? "game";
}

export function entryDef(id: SettingsEntryId): SettingsEntryDef | undefined {
  return ENTRY_BY_ID.get(id);
}

export function isSettingsSection(
  value: string | undefined,
): value is SettingsSectionId {
  return (
    typeof value === "string" &&
    (SETTINGS_SECTIONS as string[]).includes(value)
  );
}

export function resolveSettingsSection(
  value: string | undefined,
): SettingsSectionId | null {
  if (isSettingsSection(value)) return value;
  return value ? (SECTION_ALIASES[value] ?? null) : null;
}

function isEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (typeof a !== "object" || typeof b !== "object") return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

export function isKeyChanged(
  settings: TSettings,
  key: SettingsKey,
  defaults: TSettings = DEFAULT_SETTINGS,
): boolean {
  return !isEqual(settings[key], defaults[key]);
}

export function changedEntryIds(
  settings: TSettings,
  defaults: TSettings = DEFAULT_SETTINGS,
): SettingsEntryId[] {
  return SETTINGS_ENTRIES.filter(
    (entry) =>
      !entry.neutral &&
      entry.keys.some((key) => isKeyChanged(settings, key, defaults)),
  ).map((entry) => entry.id);
}

export function changedCountBySection(
  settings: TSettings,
  defaults: TSettings = DEFAULT_SETTINGS,
): Record<SettingsSectionId, number> {
  const counts = Object.fromEntries(
    SETTINGS_SECTIONS.map((section) => [section, 0]),
  ) as Record<SettingsSectionId, number>;

  for (const id of changedEntryIds(settings, defaults)) {
    counts[entrySection(id)] += 1;
  }

  return counts;
}

export function defaultsPatch(
  settings: TSettings,
  ids: SettingsEntryId[],
  defaults: TSettings = DEFAULT_SETTINGS,
): Partial<TSettings> {
  const patch: Partial<TSettings> = {};

  for (const id of ids) {
    const entry = ENTRY_BY_ID.get(id);
    if (!entry || entry.neutral) continue;

    for (const key of entry.keys) {
      if (!isKeyChanged(settings, key, defaults)) continue;
      Object.assign(patch, { [key]: defaults[key] });
    }
  }

  return patch;
}

export function isEntryAvailable(
  entry: SettingsEntryDef,
  platform: string,
): boolean {
  return !entry.platforms || entry.platforms.includes(platform);
}

export function sectionEntryIds(
  section: SettingsSectionId,
): SettingsEntryId[] {
  return SETTINGS_ENTRIES.filter(
    (entry) => entry.section === section && !entry.link,
  ).map((entry) => entry.id);
}
