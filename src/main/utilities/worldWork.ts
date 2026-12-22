import path from "path";
import { gameProcesses } from "./runtime";

interface WorldWork {
  yieldToLaunch: (() => void) | null;
  settled: Promise<void>;
}

const activeWork = new Map<string, Set<WorldWork>>();
const launches = new Map<string, number>();

export function isVersionRunning(versionPath: string): boolean {
  const target = path.resolve(versionPath);

  for (const record of gameProcesses.values()) {
    if (record.process.exitCode !== null) continue;
    if (path.resolve(record.versionPath) === target) return true;
  }

  return false;
}

export function isGameUsingWorlds(versionPath: string): boolean {
  return (
    launches.has(path.resolve(versionPath)) || isVersionRunning(versionPath)
  );
}

export async function runWorldWork<T>(
  versionPath: string,
  refusal: T,
  work: (signal: AbortSignal) => Promise<T>,
  options: { yieldsToLaunch?: boolean } = {},
): Promise<T> {
  if (isGameUsingWorlds(versionPath)) return refusal;

  const key = path.resolve(versionPath);
  const controller = new AbortController();
  let markSettled = () => {};
  const entry: WorldWork = {
    yieldToLaunch: options.yieldsToLaunch ? () => controller.abort() : null,
    settled: new Promise((resolve) => {
      markSettled = resolve;
    }),
  };

  const entries = activeWork.get(key) ?? new Set<WorldWork>();
  entries.add(entry);
  activeWork.set(key, entries);

  try {
    return await work(controller.signal);
  } finally {
    entries.delete(entry);
    if (entries.size === 0) activeWork.delete(key);
    markSettled();
  }
}

export async function claimWorldsForLaunch(
  versionPath: string,
): Promise<(() => void) | null> {
  const key = path.resolve(versionPath);
  const entries = [...(activeWork.get(key) ?? [])];
  if (entries.some((entry) => !entry.yieldToLaunch)) return null;

  launches.set(key, (launches.get(key) ?? 0) + 1);

  for (const entry of entries) entry.yieldToLaunch?.();
  await Promise.all(entries.map((entry) => entry.settled));

  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (launches.get(key) ?? 1) - 1;
    if (left > 0) launches.set(key, left);
    else launches.delete(key);
  };
}
