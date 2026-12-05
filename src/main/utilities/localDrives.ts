import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import type { LocalDrive } from "@/types/DataLocation";

const LIST_LOCAL_DISKS =
  "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Select-Object DeviceID,FreeSpace,Size | ConvertTo-Json -Compress";

export function parseLocalDrives(stdout: string): LocalDrive[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return [];
  }

  const entries = Array.isArray(parsed) ? parsed : [parsed];
  const drives: LocalDrive[] = [];

  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const { DeviceID, FreeSpace, Size } = entry as Record<string, unknown>;
    if (typeof DeviceID !== "string" || !/^[A-Za-z]:$/.test(DeviceID)) continue;
    if (typeof FreeSpace !== "number" || typeof Size !== "number") continue;
    if (!(Size > 0) || FreeSpace < 0) continue;

    drives.push({
      root: `${DeviceID.toUpperCase()}\\`,
      freeBytes: FreeSpace,
      totalBytes: Size,
    });
  }

  return drives.sort((a, b) => a.root.localeCompare(b.root));
}

export async function listLocalDrives(): Promise<LocalDrive[]> {
  if (process.platform !== "win32") return [];

  try {
    const powershell = path.win32.join(
      process.env.SystemRoot || "C:\\Windows",
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    );
    const { stdout } = await promisify(execFile)(
      powershell,
      ["-NoProfile", "-NonInteractive", "-Command", LIST_LOCAL_DISKS],
      { windowsHide: true, timeout: 5000, encoding: "utf8" },
    );
    return parseLocalDrives(stdout);
  } catch {
    return [];
  }
}
