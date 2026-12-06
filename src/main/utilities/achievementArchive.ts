import fs from "fs-extra";
import path from "path";
import {
  EMPTY_ACHIEVEMENT_STATS,
  IAchievementStats,
} from "@/types/Achievements";
import { writeJsonAtomic } from "./atomicJson";
import { getLauncherPaths } from "./other";

const ARCHIVE_FILE = "achievement-archive.json";
const ARCHIVE_FORMAT = 1;

export interface ArchivedWorldStats {
  key: string;
  uuid: string;
  instance: string;
  world: string;
  archivedAt: number;
  stats: IAchievementStats;
}

export interface AchievementArchive {
  worlds: ArchivedWorldStats[];
  unreadable: boolean;
}

let queue: Promise<unknown> = Promise.resolve();

export function archiveFilePath(): string {
  return path.join(getLauncherPaths().launcher, ARCHIVE_FILE);
}

export function normalizePlayerUuid(value: string): string {
  return value.replace(/-/g, "").toLowerCase();
}

function finite(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

function parseStats(value: unknown): IAchievementStats | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const stats: IAchievementStats = { ...EMPTY_ACHIEVEMENT_STATS };
  for (const key of Object.keys(stats) as (keyof IAchievementStats)[]) {
    stats[key] = finite(record[key]);
  }
  return stats;
}

function parseEntry(value: unknown): ArchivedWorldStats | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (typeof record.key !== "string" || !record.key) return null;
  if (typeof record.uuid !== "string" || !record.uuid) return null;
  const stats = parseStats(record.stats);
  if (!stats) return null;
  return {
    key: record.key,
    uuid: normalizePlayerUuid(record.uuid),
    instance: typeof record.instance === "string" ? record.instance : "",
    world: typeof record.world === "string" ? record.world : "",
    archivedAt: finite(record.archivedAt),
    stats,
  };
}

function parseArchive(value: unknown): ArchivedWorldStats[] | null {
  if (!value || typeof value !== "object") return null;
  const worlds = (value as Record<string, unknown>).worlds;
  if (!Array.isArray(worlds)) return null;
  return worlds
    .map(parseEntry)
    .filter((entry): entry is ArchivedWorldStats => entry !== null);
}

async function readFromDisk(file: string): Promise<AchievementArchive> {
  let raw: unknown;
  try {
    raw = await fs.readJSON(file);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code;
    return { worlds: [], unreadable: code !== "ENOENT" };
  }
  const worlds = parseArchive(raw);
  return worlds ? { worlds, unreadable: false } : { worlds: [], unreadable: true };
}

export async function readAchievementArchive(): Promise<AchievementArchive> {
  await queue.catch(() => {});
  return await readFromDisk(archiveFilePath());
}

function entryId(entry: Pick<ArchivedWorldStats, "key" | "uuid">): string {
  return `${entry.key}\n${entry.uuid}`;
}

export function recordArchivedWorlds(
  records: ArchivedWorldStats[],
): Promise<void> {
  const task = queue
    .catch(() => {})
    .then(async () => {
      if (records.length === 0) return;
      const file = archiveFilePath();
      const current = await readFromDisk(file);
      if (current.unreadable) {
        await fs
          .move(file, `${file}.broken-${Date.now()}`, { overwrite: true })
          .catch(() => {});
      }

      const merged = new Map<string, ArchivedWorldStats>();
      for (const entry of current.worlds) merged.set(entryId(entry), entry);
      for (const record of records) {
        const entry = { ...record, uuid: normalizePlayerUuid(record.uuid) };
        merged.set(entryId(entry), entry);
      }

      await fs.ensureDir(path.dirname(file));
      await writeJsonAtomic(file, {
        format: ARCHIVE_FORMAT,
        worlds: [...merged.values()],
      });
    });
  queue = task;
  return task;
}
