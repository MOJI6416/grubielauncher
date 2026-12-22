import { atom } from "jotai";
import type { MotionCategory } from "./motionGroups";
import { readStored, writeStored } from "./stageSettings";

const STORAGE_KEY = "skins:motions";
const MAX_RECENT = 12;
const MAX_FAVOURITES = 100;

export interface MotionShelf {
  favourites: string[];
  recent: string[];
}

export const EMPTY_SHELF: MotionShelf = { favourites: [], recent: [] };

function keysOf(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const keys = value.filter(
    (key): key is string =>
      typeof key === "string" && /^(clip|preset|saved):/.test(key),
  );

  return [...new Set(keys)].slice(0, limit);
}

export function parseShelf(text: string | null): MotionShelf {
  if (!text) return EMPTY_SHELF;

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return EMPTY_SHELF;
  }
  if (typeof raw !== "object" || raw === null) return EMPTY_SHELF;
  const { favourites, recent } = raw as Record<string, unknown>;

  return {
    favourites: keysOf(favourites, MAX_FAVOURITES),
    recent: keysOf(recent, MAX_RECENT),
  };
}

export function withRecent(shelf: MotionShelf, key: string): MotionShelf {
  return {
    ...shelf,
    recent: [key, ...shelf.recent.filter((known) => known !== key)].slice(
      0,
      MAX_RECENT,
    ),
  };
}

export function withFavourite(shelf: MotionShelf, key: string): MotionShelf {
  return {
    ...shelf,
    favourites: shelf.favourites.includes(key)
      ? shelf.favourites.filter((known) => known !== key)
      : [key, ...shelf.favourites].slice(0, MAX_FAVOURITES),
  };
}

const shelfAtom = atom(parseShelf(readStored(STORAGE_KEY)));

export const motionShelfAtom = atom((get) => get(shelfAtom));

export const rememberMotionAtom = atom(null, (get, set, key: string) => {
  const next = withRecent(get(shelfAtom), key);
  set(shelfAtom, next);
  writeStored(STORAGE_KEY, JSON.stringify(next));
});

export const toggleFavouriteAtom = atom(null, (get, set, key: string) => {
  const next = withFavourite(get(shelfAtom), key);
  set(shelfAtom, next);
  writeStored(STORAGE_KEY, JSON.stringify(next));
});

export const motionCategoryAtom = atom<MotionCategory>("memes");
