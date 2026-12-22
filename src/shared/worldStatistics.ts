import type { IWorldStatistics } from "@/types/World";

type Categories = Record<string, Record<string, number>>;

const LEGACY_CATEGORIES: Record<string, string> = {
  mineBlock: "minecraft:mined",
  craftItem: "minecraft:crafted",
  useItem: "minecraft:used",
  breakItem: "minecraft:broken",
  pickup: "minecraft:picked_up",
  drop: "minecraft:dropped",
  killEntity: "minecraft:killed",
  entityKilledBy: "minecraft:killed_by",
};

const LEGACY_NAMES: Record<string, string> = {
  item_enchanted: "enchant_item",
  wither_boss: "wither",
};

function snakeCase(name: string): string {
  const snake = name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_");
  return LEGACY_NAMES[snake] ?? snake;
}

function legacyId(category: string, rest: string[]): string {
  if (category === "killEntity" || category === "entityKilledBy") {
    return `minecraft:${snakeCase(rest.join("_"))}`;
  }
  return rest.length > 1
    ? `${rest[0]}:${rest.slice(1).join(".")}`
    : `minecraft:${rest[0]}`;
}

function fromLegacy(raw: Record<string, unknown>): Categories | null {
  const stats: Categories = {};

  for (const [key, value] of Object.entries(raw)) {
    if (!key.startsWith("stat.") || typeof value !== "number") continue;

    const [name, ...rest] = key.slice("stat.".length).split(".");
    const category = rest.length ? LEGACY_CATEGORIES[name] : "minecraft:custom";
    if (!category) continue;

    const id = rest.length
      ? legacyId(name, rest)
      : `minecraft:${snakeCase(name)}`;
    (stats[category] ??= {})[id] = value;
  }

  return Object.keys(stats).length ? stats : null;
}

export function normalizeWorldStatistics(raw: unknown): IWorldStatistics | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

  const record = raw as Record<string, unknown>;
  const stats =
    record.stats &&
    typeof record.stats === "object" &&
    !Array.isArray(record.stats)
      ? (record.stats as Categories)
      : fromLegacy(record);
  if (!stats) return null;

  const custom = stats["minecraft:custom"];
  const oldPlayTime = custom?.["minecraft:play_one_minute"];
  if (
    typeof oldPlayTime !== "number" ||
    custom["minecraft:play_time"] !== undefined
  ) {
    return { stats };
  }

  return {
    stats: {
      ...stats,
      "minecraft:custom": { ...custom, "minecraft:play_time": oldPlayTime },
    },
  };
}
