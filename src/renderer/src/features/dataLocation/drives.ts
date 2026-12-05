import type { LocalDrive } from "@/types/DataLocation";

export const LOW_SPACE_BYTES = 20 * 1024 ** 3;

export function driveOf(root: string): string {
  const match = /^([A-Za-z]:)/.exec(root);
  return match ? `${match[1].toUpperCase()}\\` : "";
}

export function otherDrives(drives: LocalDrive[], root: string): LocalDrive[] {
  const current = driveOf(root);
  return drives.filter((drive) => drive.root !== current);
}

export function suggestedDrive(
  drives: LocalDrive[],
  root: string,
  freeBytes: number | null,
): LocalDrive | null {
  if (freeBytes === null || freeBytes >= LOW_SPACE_BYTES) return null;

  let best: LocalDrive | null = null;
  for (const drive of otherDrives(drives, root)) {
    if (drive.freeBytes < LOW_SPACE_BYTES || drive.freeBytes <= freeBytes) {
      continue;
    }
    if (!best || drive.freeBytes > best.freeBytes) best = drive;
  }
  return best;
}
