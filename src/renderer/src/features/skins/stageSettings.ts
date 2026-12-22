import { atom } from "jotai";
import type { OuterStyle } from "./engine/actor";
import { EMPTY_OUTFIT, type Outfit } from "./engine/gear";
import { SCENES, type DayTime, type SceneName } from "./engine/scenes";

const STORAGE_KEY = "skins:stage";

export type SceneChoice = SceneName | "none";

export interface StageSettings {
  outer: OuterStyle;
  scene: SceneChoice;
  time: DayTime;
}

export const OUTER_STYLES: OuterStyle[] = ["volume", "flat", "hidden"];
export const SCENE_CHOICES: SceneChoice[] = ["none", ...SCENES];
export const DAY_TIMES: DayTime[] = ["day", "night"];

export const DEFAULT_STAGE: StageSettings = {
  outer: "volume",
  scene: "none",
  time: "day",
};

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.find((option) => option === value) ?? fallback;
}

export function parseStageSettings(text: string | null): StageSettings {
  if (!text) return DEFAULT_STAGE;

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return DEFAULT_STAGE;
  }
  if (typeof raw !== "object" || raw === null) return DEFAULT_STAGE;
  const { outer, scene, time } = raw as Record<string, unknown>;

  return {
    outer: oneOf(outer, OUTER_STYLES, DEFAULT_STAGE.outer),
    scene: oneOf(scene, SCENE_CHOICES, DEFAULT_STAGE.scene),
    time: oneOf(time, DAY_TIMES, DEFAULT_STAGE.time),
  };
}

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

const settingsAtom = atom(parseStageSettings(readStored(STORAGE_KEY)));

export const stageSettingsAtom = atom(
  (get) => get(settingsAtom),
  (get, set, patch: Partial<StageSettings>) => {
    const next = { ...get(settingsAtom), ...patch };
    set(settingsAtom, next);
    writeStored(STORAGE_KEY, JSON.stringify(next));
  },
);

export const outfitAtom = atom<Outfit>(EMPTY_OUTFIT);
