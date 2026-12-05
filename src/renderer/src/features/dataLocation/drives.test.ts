import { describe, expect, it } from "vitest";
import { driveOf, otherDrives, suggestedDrive } from "./drives";

const GB = 1024 ** 3;

const drives = [
  { root: "C:\\", freeBytes: 8 * GB, totalBytes: 256 * GB },
  { root: "D:\\", freeBytes: 400 * GB, totalBytes: 1000 * GB },
  { root: "E:\\", freeBytes: 60 * GB, totalBytes: 120 * GB },
  { root: "F:\\", freeBytes: 2 * GB, totalBytes: 32 * GB },
];

describe("data location drives", () => {
  it("finds the drive of a data folder", () => {
    expect(driveOf("c:\\Users\\Steve\\AppData\\Roaming\\.grubielauncher")).toBe(
      "C:\\",
    );
    expect(driveOf("/home/steve/.grubielauncher")).toBe("");
  });

  it("offers every drive except the one the data already lives on", () => {
    expect(
      otherDrives(drives, "C:\\Users\\Steve\\.grubielauncher").map(
        (d) => d.root,
      ),
    ).toEqual(["D:\\", "E:\\", "F:\\"]);
  });

  it("suggests the roomiest drive when the current one is running out", () => {
    expect(
      suggestedDrive(drives, "C:\\Users\\Steve\\.grubielauncher", 8 * GB)?.root,
    ).toBe("D:\\");
  });

  it("suggests nothing while there is room or nowhere better to go", () => {
    expect(
      suggestedDrive(drives, "C:\\Users\\Steve\\.grubielauncher", 80 * GB),
    ).toBeNull();
    expect(
      suggestedDrive(drives, "C:\\Users\\Steve\\.grubielauncher", null),
    ).toBeNull();
    expect(
      suggestedDrive(
        [drives[0], drives[3]],
        "C:\\Users\\Steve\\.grubielauncher",
        8 * GB,
      ),
    ).toBeNull();
  });
});
