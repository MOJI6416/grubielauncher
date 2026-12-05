import { describe, expect, it } from "vitest";
import { IVersionSession } from "@/types/VersionStatistics";
import {
  InstanceChangeInput,
  activityWindow,
  collectChangeKinds,
  collectInstanceChanges,
  dailyPlaytime,
  isScreenshotFile,
  recentSessions,
  sameChangeKinds,
  sameOverrides,
  screenshotLabel,
  shortenPath,
  sortScreenshots,
} from "./instanceOverview";

function session(
  startedAt: string,
  durationSec = 60,
): IVersionSession {
  return {
    id: startedAt,
    startedAt,
    endedAt: startedAt,
    durationSec,
    exitCode: 0,
    crashed: false,
  };
}

describe("collectChangeKinds", () => {
  it("returns kinds in a stable display order", () => {
    expect(
      collectChangeKinds({
        settings: true,
        logo: true,
        arguments: true,
      }),
    ).toEqual(["arguments", "logo", "settings"]);
  });

  it("ignores false and missing flags", () => {
    expect(collectChangeKinds({ logo: false })).toEqual([]);
    expect(collectChangeKinds({})).toEqual([]);
  });
});

describe("sameChangeKinds", () => {
  it("compares by content, not by identity", () => {
    expect(sameChangeKinds(["logo"], ["logo"])).toBe(true);
    expect(sameChangeKinds([], [])).toBe(true);
  });

  it("detects added, removed and reordered kinds", () => {
    expect(sameChangeKinds(["logo"], ["logo", "settings"])).toBe(false);
    expect(sameChangeKinds(["logo", "settings"], ["logo"])).toBe(false);
    expect(sameChangeKinds(["logo", "settings"], ["settings", "logo"])).toBe(
      false,
    );
  });
});

describe("collectInstanceChanges", () => {
  const unchanged: InstanceChangeInput = {
    draftArguments: { game: "", jvm: "" },
    currentArguments: undefined,
    draftOverrides: undefined,
    currentOverrides: undefined,
    isLogoChanged: false,
  };

  it("reports nothing when the draft matches the instance", () => {
    expect(collectInstanceChanges(unchanged)).toEqual([]);
  });

  it("treats missing arguments as empty strings", () => {
    expect(
      collectInstanceChanges({
        ...unchanged,
        draftArguments: { game: "", jvm: "" },
        currentArguments: undefined,
      }),
    ).toEqual([]);

    expect(
      collectInstanceChanges({
        ...unchanged,
        draftArguments: { game: "", jvm: "-Xmx4G" },
        currentArguments: undefined,
      }),
    ).toEqual(["arguments"]);

    expect(
      collectInstanceChanges({
        ...unchanged,
        draftArguments: { game: "--demo", jvm: "" },
        currentArguments: { game: "", jvm: "" },
      }),
    ).toEqual(["arguments"]);
  });

  it("forgets an override that was switched on and back off", () => {
    expect(
      collectInstanceChanges({
        ...unchanged,
        draftOverrides: undefined,
        currentOverrides: undefined,
      }),
    ).toEqual([]);

    expect(
      collectInstanceChanges({
        ...unchanged,
        draftOverrides: { optimizedJvm: true },
        currentOverrides: undefined,
      }),
    ).toEqual(["settings"]);

    expect(
      collectInstanceChanges({
        ...unchanged,
        draftOverrides: { xmx: 4096 },
        currentOverrides: { xmx: 4096 },
      }),
    ).toEqual([]);
  });

  it("keeps the display order when everything changed", () => {
    expect(
      collectInstanceChanges({
        draftArguments: { game: "--demo", jvm: "-Xmx4G" },
        currentArguments: { game: "", jvm: "" },
        draftOverrides: { xmx: 8192 },
        currentOverrides: undefined,
        isLogoChanged: true,
      }),
    ).toEqual(["arguments", "logo", "settings"]);
  });
});

describe("sortScreenshots", () => {
  it("keeps only images and sorts newest first", () => {
    expect(
      sortScreenshots([
        "2026-08-01_10.00.00.png",
        "notes.txt",
        "2026-08-03_09.00.00.png",
        "2026-08-02_23.59.59.jpg",
      ]),
    ).toEqual([
      "2026-08-03_09.00.00.png",
      "2026-08-02_23.59.59.jpg",
      "2026-08-01_10.00.00.png",
    ]);
  });

  it("recognizes image extensions case-insensitively", () => {
    expect(isScreenshotFile("a.PNG")).toBe(true);
    expect(isScreenshotFile("a.webp")).toBe(true);
    expect(isScreenshotFile("a.zip")).toBe(false);
    expect(isScreenshotFile("png")).toBe(false);
  });
});

describe("screenshotLabel", () => {
  it("formats a minecraft screenshot name", () => {
    expect(screenshotLabel("2026-08-16_21.05.44.png")).toBe(
      "16.08.2026 21:05",
    );
  });

  it("falls back to the raw name", () => {
    expect(screenshotLabel("cover.png")).toBe("cover.png");
  });
});

describe("dailyPlaytime", () => {
  it("buckets sessions into the requested window", () => {
    const now = new Date(2026, 7, 16, 12, 0, 0);
    const buckets = dailyPlaytime(
      [
        session(new Date(2026, 7, 16, 8, 0, 0).toISOString(), 120),
        session(new Date(2026, 7, 16, 9, 0, 0).toISOString(), 60),
        session(new Date(2026, 7, 14, 9, 0, 0).toISOString(), 30),
        session(new Date(2026, 6, 1, 9, 0, 0).toISOString(), 999),
      ],
      3,
      now,
    );

    expect(buckets).toEqual([
      { day: "2026-08-14", seconds: 30 },
      { day: "2026-08-15", seconds: 0 },
      { day: "2026-08-16", seconds: 180 },
    ]);
  });

  it("ignores invalid dates and negative durations", () => {
    const now = new Date(2026, 7, 16, 12, 0, 0);
    const buckets = dailyPlaytime(
      [
        session("not-a-date", 100),
        session(new Date(2026, 7, 16, 1, 0, 0).toISOString(), -5),
      ],
      1,
      now,
    );

    expect(buckets).toEqual([{ day: "2026-08-16", seconds: 0 }]);
  });
});

describe("recentSessions", () => {
  it("sorts newest first and limits", () => {
    const list = recentSessions(
      [
        session("2026-08-01T10:00:00.000Z"),
        session("bad"),
        session("2026-08-03T10:00:00.000Z"),
        session("2026-08-02T10:00:00.000Z"),
      ],
      2,
    );

    expect(list.map((entry) => entry.startedAt)).toEqual([
      "2026-08-03T10:00:00.000Z",
      "2026-08-02T10:00:00.000Z",
    ]);
  });
});

describe("path helpers", () => {
  it("shortens long paths to the last segments", () => {
    expect(shortenPath("C:\\a\\b\\c\\d\\e", 3)).toBe("…\\c\\d\\e");
    expect(shortenPath("C:\\a\\b", 3)).toBe("C:\\a\\b");
  });

  it("keeps the separator the path itself uses", () => {
    expect(shortenPath("/home/user/.grubielauncher/versions/Pack", 3)).toBe(
      "…/.grubielauncher/versions/Pack",
    );
  });
});

describe("sameOverrides", () => {
  it("treats an absent override and an explicit undefined as equal", () => {
    expect(sameOverrides(undefined, {})).toBe(true);
    expect(sameOverrides({ xmx: undefined }, undefined)).toBe(true);
  });

  it("sees a real difference", () => {
    expect(sameOverrides({ xmx: 4096 }, { xmx: 8192 })).toBe(false);
    expect(sameOverrides({ highPriority: false }, undefined)).toBe(false);
    expect(sameOverrides({ java: { major: 17 } }, { java: { major: 17 } })).toBe(true);
    expect(sameOverrides({ java: { major: 17 } }, { java: { major: 21 } })).toBe(false);
    expect(sameOverrides({ java: { home: "/opt/jdk" } }, undefined)).toBe(false);
  });
});

describe("activityWindow", () => {
  it("counts playtime, launches, average and crashes inside the window", () => {
    const now = new Date(2026, 7, 16, 12, 0, 0);
    const crashed = {
      ...session(new Date(2026, 7, 15, 9, 0, 0).toISOString(), 600),
      crashed: true,
    };
    const result = activityWindow(
      [
        session(new Date(2026, 7, 16, 8, 0, 0).toISOString(), 1200),
        crashed,
        session(new Date(2026, 6, 1, 9, 0, 0).toISOString(), 9999),
        session("not-a-date", 50),
      ],
      30,
      now,
    );

    expect(result.seconds).toBe(1800);
    expect(result.launches).toBe(2);
    expect(result.average).toBe(900);
    expect(result.crashes).toBe(1);
    expect(result.days).toHaveLength(30);
  });

  it("keeps the average at zero without sessions", () => {
    const result = activityWindow([], 30, new Date(2026, 7, 16));
    expect(result).toMatchObject({ seconds: 0, launches: 0, average: 0 });
  });
});
