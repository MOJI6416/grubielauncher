import fs from "fs-extra";
import type { VersionInstallOptions } from "@/types/InstallationProgress";
import { toSafeFileName } from "./serverScriptSafety";

export function changedFileSet(
  options: Pick<VersionInstallOptions, "changedFiles"> | undefined,
): Set<string> | null {
  if (!Array.isArray(options?.changedFiles)) return null;

  const names = new Set<string>();
  for (const name of options.changedFiles) {
    try {
      names.add(toSafeFileName(name, "changed file name"));
    } catch {}
  }
  return names;
}

export async function isSameCopy(
  source: string,
  destination: string,
): Promise<boolean> {
  const [from, to] = await Promise.all([
    fs.stat(source).catch(() => null),
    fs.stat(destination).catch(() => null),
  ]);
  return (
    !!from &&
    !!to &&
    to.isFile() &&
    to.size === from.size &&
    to.mtimeMs >= from.mtimeMs
  );
}
