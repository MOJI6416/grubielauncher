import { IArguments } from "@/types/IArguments";
import { IVersionSession } from "@/types/VersionStatistics";
import {
  InstanceSettingsOverrides,
  OVERRIDABLE_KEYS,
} from "@/shared/instanceSettings";
import { sameJavaOverride } from "@/shared/javaRuntime";

export type InstanceChangeKind = "arguments" | "logo" | "settings";

const CHANGE_ORDER: InstanceChangeKind[] = ["arguments", "logo", "settings"];

export function collectChangeKinds(
  flags: Partial<Record<InstanceChangeKind, boolean>>,
): InstanceChangeKind[] {
  return CHANGE_ORDER.filter((kind) => flags[kind] === true);
}

export function sameChangeKinds(
  left: InstanceChangeKind[],
  right: InstanceChangeKind[],
): boolean {
  return (
    left.length === right.length &&
    left.every((kind, index) => kind === right[index])
  );
}

export function sameOverrides(
  left: InstanceSettingsOverrides | undefined,
  right: InstanceSettingsOverrides | undefined,
): boolean {
  return OVERRIDABLE_KEYS.every((key) =>
    key === "java"
      ? sameJavaOverride(left?.java, right?.java)
      : (left?.[key] ?? null) === (right?.[key] ?? null),
  );
}

export interface InstanceChangeInput {
  draftArguments: IArguments;
  currentArguments: IArguments | undefined;
  draftOverrides: InstanceSettingsOverrides | undefined;
  currentOverrides: InstanceSettingsOverrides | undefined;
  isLogoChanged: boolean;
}

export function collectInstanceChanges(
  input: InstanceChangeInput,
): InstanceChangeKind[] {
  return collectChangeKinds({
    arguments:
      input.draftArguments.game !== (input.currentArguments?.game ?? "") ||
      input.draftArguments.jvm !== (input.currentArguments?.jvm ?? ""),
    logo: input.isLogoChanged,
    settings: !sameOverrides(input.draftOverrides, input.currentOverrides),
  });
}

const SCREENSHOT_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp"]);

export function isScreenshotFile(name: string): boolean {
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return false;
  return SCREENSHOT_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
}

export function sortScreenshots(names: string[]): string[] {
  return names
    .filter(isScreenshotFile)
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
}

export function screenshotLabel(name: string): string {
  const match = name.match(
    /^(\d{4})-(\d{2})-(\d{2})_(\d{2})[.:-](\d{2})[.:-](\d{2})/,
  );
  if (!match) return name;

  const [, year, month, day, hour, minute] = match;
  return `${day}.${month}.${year} ${hour}:${minute}`;
}

export interface DayBucket {
  day: string;
  seconds: number;
}

function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function dailyPlaytime(
  sessions: IVersionSession[],
  days: number,
  now = new Date(),
): DayBucket[] {
  const totals = new Map<string, number>();

  for (const session of sessions) {
    const started = new Date(session.startedAt);
    if (Number.isNaN(started.getTime())) continue;

    const duration =
      Number.isFinite(session.durationSec) && session.durationSec > 0
        ? session.durationSec
        : 0;

    const key = dayKey(started);
    totals.set(key, (totals.get(key) ?? 0) + duration);
  }

  const buckets: DayBucket[] = [];
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);
  cursor.setDate(cursor.getDate() - (days - 1));

  for (let index = 0; index < days; index++) {
    const key = dayKey(cursor);
    buckets.push({ day: key, seconds: totals.get(key) ?? 0 });
    cursor.setDate(cursor.getDate() + 1);
  }

  return buckets;
}

export function recentSessions(
  sessions: IVersionSession[],
  limit: number,
): IVersionSession[] {
  return [...sessions]
    .filter((session) => !Number.isNaN(new Date(session.startedAt).getTime()))
    .sort(
      (a, b) =>
        new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
    )
    .slice(0, limit);
}

export function shortenPath(versionPath: string, segments = 3): string {
  const parts = versionPath.split(/[\\/]+/).filter(Boolean);
  if (parts.length <= segments) return versionPath;

  const separator = versionPath.includes("\\") ? "\\" : "/";

  return `…${separator}${parts.slice(-segments).join(separator)}`;
}

export interface ActivityWindow {
  seconds: number;
  launches: number;
  average: number;
  crashes: number;
  days: DayBucket[];
}

export function activityWindow(
  sessions: IVersionSession[],
  days: number,
  now = new Date(),
): ActivityWindow {
  const buckets = dailyPlaytime(sessions, days, now);
  const from = new Date(`${buckets[0]?.day ?? ""}T00:00:00`).getTime();
  let seconds = 0;
  let launches = 0;
  let crashes = 0;

  for (const session of sessions) {
    const started = new Date(session.startedAt).getTime();
    if (Number.isNaN(started) || started < from || started > now.getTime()) {
      continue;
    }
    launches += 1;
    if (session.crashed) crashes += 1;
    if (Number.isFinite(session.durationSec) && session.durationSec > 0) {
      seconds += session.durationSec;
    }
  }

  return {
    seconds,
    launches,
    average: launches > 0 ? Math.round(seconds / launches) : 0,
    crashes,
    days: buckets,
  };
}
