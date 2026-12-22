import type { TSettings } from "@/types/Settings";
import { SOUNDS, type SoundGroup, type SoundId } from "./catalog";

const DEFAULT_COOLDOWN_MS = 40;
const YIELD_AFTER_MAJOR_MS = 700;

export type SoundSettings = Pick<
  TSettings,
  | "sounds"
  | "soundVolume"
  | "soundSet"
  | "soundInterface"
  | "soundEvents"
  | "soundMessages"
  | "soundVoice"
>;

export interface SoundMoment {
  now: number;
  gameRunning: boolean;
  focused: boolean;
  urgent?: boolean;
}

const GROUP_SETTING = {
  interface: "soundInterface",
  events: "soundEvents",
  messages: "soundMessages",
  voice: "soundVoice",
} as const satisfies Record<SoundGroup, keyof SoundSettings>;

export type SoundGroupSetting = (typeof GROUP_SETTING)[SoundGroup];

export function groupSetting(group: SoundGroup): SoundGroupSetting {
  return GROUP_SETTING[group];
}

export function isGroupEnabled(
  settings: SoundSettings,
  group: SoundGroup,
): boolean {
  return (
    settings.sounds && settings.soundVolume > 0 && settings[GROUP_SETTING[group]]
  );
}

export function createSoundGate() {
  const lastPlayed = new Map<SoundId, number>();
  let lastMajorAt = -Infinity;

  return (id: SoundId, settings: SoundSettings, moment: SoundMoment) => {
    const definition = SOUNDS[id];
    if (!isGroupEnabled(settings, definition.group)) return false;
    if (moment.gameRunning && !moment.focused && !definition.overGame) {
      return false;
    }

    const cooldown = definition.cooldown ?? DEFAULT_COOLDOWN_MS;
    const last = lastPlayed.get(id) ?? -Infinity;
    if (moment.now - last < cooldown) return false;
    const minor = definition.minor && !moment.urgent;
    if (minor && !moment.focused) return false;
    if (
      minor &&
      definition.yields &&
      moment.now - lastMajorAt < YIELD_AFTER_MAJOR_MS
    ) {
      return false;
    }

    lastPlayed.set(id, moment.now);
    if (definition.group !== "interface" && !minor) {
      lastMajorAt = moment.now;
    }
    return true;
  };
}

export function nextVariant(
  count: number,
  previous: number | undefined,
  random: () => number = Math.random,
): number {
  if (count <= 1) return 0;
  if (previous === undefined || previous >= count) {
    return Math.min(count - 1, Math.floor(random() * count));
  }
  const step = 1 + Math.min(count - 2, Math.floor(random() * (count - 1)));
  return (previous + step) % count;
}

export function jitteredRate(
  jitter: number | undefined,
  random: () => number = Math.random,
): number {
  return jitter ? 1 + (random() * 2 - 1) * jitter : 1;
}
