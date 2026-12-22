import type { ClipName } from "./engine/clips";
import {
  POSE_PRESETS,
  presetShape,
  type PosePreset,
  type SavedPose,
} from "./engine/poseShape";
import type { Motion } from "./motion";

export const MOTION_GROUPS = {
  memes: [
    "sixSeven",
    "jawline",
    "boatDance",
    "dab",
    "floss",
    "heelTap",
    "goal",
    "ninjaRun",
    "tPose",
    "whirl",
    "airGuitar",
    "chicken",
  ],
  dances: [
    "dance",
    "macarena",
    "robot",
    "disco",
    "twist",
    "shuffle",
    "lasso",
    "squatDance",
    "highKicks",
    "sprinkler",
    "zombieDance",
    "rave",
    "ballet",
    "moonwalk",
  ],
  emotions: [
    "applause",
    "cheer",
    "airKiss",
    "takeBow",
    "shrug",
    "facepalm",
    "think",
    "cry",
    "tantrum",
    "chill",
    "meditate",
    "doze",
  ],
  tricks: [
    "backflip",
    "cartwheel",
    "handstand",
    "headspin",
    "spinKick",
    "boxing",
    "pushUps",
    "starJumps",
  ],
  basic: [
    "idle",
    "walk",
    "run",
    "wave",
    "crouch",
    "sneaks",
    "fly",
    "mining",
    "swordStrike",
    "none",
  ],
} as const satisfies Record<string, readonly ClipName[]>;

export type MotionGroup = keyof typeof MOTION_GROUPS;
export type MotionCategory = "favourites" | "recent" | MotionGroup | "poses";

export const MOTION_CATEGORIES: MotionCategory[] = [
  "favourites",
  "recent",
  "memes",
  "dances",
  "emotions",
  "tricks",
  "basic",
  "poses",
];

const LUCKY_GROUPS = ["memes", "dances", "emotions", "tricks"] as const;

const ALIASES: Partial<Record<ClipName, string>> = {
  sixSeven: "6 7 67 6-7",
  jawline: "aura аура",
  boatDance: "aura аура",
};

export type ListedMotion =
  | { kind: "clip"; clip: ClipName }
  | { kind: "preset"; preset: PosePreset }
  | { kind: "saved"; pose: SavedPose };

export function listedKey(listed: ListedMotion): string {
  switch (listed.kind) {
    case "clip":
      return `clip:${listed.clip}`;
    case "preset":
      return `preset:${listed.preset}`;
    default:
      return `saved:${listed.pose.id}`;
  }
}

export function toMotion(listed: ListedMotion): Motion {
  switch (listed.kind) {
    case "clip":
      return { kind: "clip", clip: listed.clip };
    case "preset":
      return {
        kind: "preset",
        preset: listed.preset,
        shape: presetShape(listed.preset),
      };
    default:
      return { kind: "saved", id: listed.pose.id, shape: listed.pose.shape };
  }
}

export function allMotions(saved: SavedPose[]): ListedMotion[] {
  return [
    ...(Object.keys(MOTION_GROUPS) as MotionGroup[])
      .flatMap(clipsOf)
      .map((clip): ListedMotion => ({ kind: "clip", clip })),
    ...posesOf(saved),
  ];
}

function clipsOf(group: MotionGroup): readonly ClipName[] {
  return MOTION_GROUPS[group];
}

function posesOf(saved: SavedPose[]): ListedMotion[] {
  return [
    ...POSE_PRESETS.map((preset): ListedMotion => ({ kind: "preset", preset })),
    ...saved.map((pose): ListedMotion => ({ kind: "saved", pose })),
  ];
}

export function motionsOf(
  category: MotionCategory,
  saved: SavedPose[],
  shelf: { favourites: string[]; recent: string[] },
): ListedMotion[] {
  if (category === "poses") return posesOf(saved);
  if (category === "favourites" || category === "recent") {
    const known = new Map(
      allMotions(saved).map((listed) => [listedKey(listed), listed]),
    );
    return shelf[category].flatMap((key) => known.get(key) ?? []);
  }

  return clipsOf(category).map((clip) => ({ kind: "clip", clip }));
}

function plain(text: string): string {
  return text
    .toLowerCase()
    .replaceAll("ё", "е")
    .replaceAll("ı", "i")
    .replaceAll("ł", "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function wordsOf(listed: ListedMotion, label: string): string {
  const id =
    listed.kind === "clip"
      ? listed.clip
      : listed.kind === "preset"
        ? listed.preset
        : "";
  const alias = listed.kind === "clip" ? (ALIASES[listed.clip] ?? "") : "";

  return ` ${plain(`${label} ${id.replace(/([A-Z])/g, " $1")} ${id} ${alias}`)}`;
}

export function searchMotions(
  query: string,
  motions: ListedMotion[],
  labelOf: (listed: ListedMotion) => string,
): ListedMotion[] {
  const words = plain(query).split(" ").filter(Boolean);
  if (words.length === 0) return [];

  return motions
    .map((listed) => ({ listed, text: wordsOf(listed, labelOf(listed)) }))
    .filter(({ text }) => words.every((word) => text.includes(word)))
    .map(({ listed, text }) => ({
      listed,
      starts: words.every((word) => text.includes(` ${word}`)),
    }))
    .sort((a, b) => Number(b.starts) - Number(a.starts))
    .map(({ listed }) => listed);
}

export function luckyMotion(
  current: ClipName | null,
  chance = Math.random(),
): { clip: ClipName; group: MotionGroup } {
  const pool = LUCKY_GROUPS.flatMap((group) =>
    clipsOf(group).map((clip) => ({ clip, group })),
  ).filter(({ clip }) => clip !== current);

  return pool[Math.min(pool.length - 1, Math.floor(chance * pool.length))];
}

export function gridKeyTarget(
  key: string,
  index: number,
  count: number,
  columns: number,
): number | null {
  if (count === 0) return null;
  const to = {
    ArrowRight: index + 1,
    ArrowLeft: index - 1,
    ArrowDown: index + columns,
    ArrowUp: index - columns,
    Home: 0,
    End: count - 1,
  }[key];
  if (to === undefined) return null;
  if (key === "ArrowDown" && to >= count) {
    const lastRow = Math.floor((count - 1) / columns);
    return Math.floor(index / columns) < lastRow ? count - 1 : index;
  }

  return to < 0 || to >= count ? index : to;
}
