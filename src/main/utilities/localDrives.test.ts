import { describe, expect, it } from "vitest";
import { parseLocalDrives } from "./localDrives";

describe("parseLocalDrives", () => {
  it("reads the list PowerShell prints for several disks", () => {
    const stdout = JSON.stringify([
      { DeviceID: "D:", FreeSpace: 400e9, Size: 1000e9 },
      { DeviceID: "C:", FreeSpace: 12e9, Size: 256e9 },
    ]);

    expect(parseLocalDrives(stdout)).toEqual([
      { root: "C:\\", freeBytes: 12e9, totalBytes: 256e9 },
      { root: "D:\\", freeBytes: 400e9, totalBytes: 1000e9 },
    ]);
  });

  it("accepts the single object PowerShell prints for one disk", () => {
    expect(
      parseLocalDrives('{"DeviceID":"c:","FreeSpace":5,"Size":10}'),
    ).toEqual([{ root: "C:\\", freeBytes: 5, totalBytes: 10 }]);
  });

  it("skips disks without a letter or a size and survives broken output", () => {
    const stdout = JSON.stringify([
      { DeviceID: null, FreeSpace: 1, Size: 2 },
      { DeviceID: "E:", FreeSpace: null, Size: null },
      { DeviceID: "\\\\?\\Volume", FreeSpace: 1, Size: 2 },
    ]);

    expect(parseLocalDrives(stdout)).toEqual([]);
    expect(parseLocalDrives("")).toEqual([]);
    expect(parseLocalDrives("null")).toEqual([]);
  });
});
