import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  buildAiLogExcerpt,
  compactCrashReport,
  compactEmbeddedReports,
  pickLogHighlights,
} from "./aiLogExcerpt";
import { prepareLogForAnalysis } from "./logSanitizer";

// Real crash reports from public issue trackers, shortened and stripped of
// user names: see src/main/utilities/fixtures/crash.
const FIXTURES = path.join(__dirname, "..", "main", "utilities", "fixtures", "crash");
const fixture = (name: string) =>
  fs.readFileSync(path.join(FIXTURES, name), "utf8");

const MAX_CHARS = 40000;

// The fixture keeps a dozen rows of the real 419-mod table; a big modpack has
// hundreds, which is what pushed everything else out of the old window.
function withLongModList(report: string, rows: number): string {
  const lines = report.split("\n");
  const start = lines.findIndex((line) => /^\tMod List:/.test(line));
  let end = start + 1;
  while (lines[end]?.startsWith("\t\t")) end += 1;
  const sample = lines.slice(start + 1, end);
  // Distinct letters, not digits: the old compaction collapsed rows that
  // differed only by numbers, and real mod ids do not.
  const suffix = (index: number) =>
    String.fromCharCode(97 + (index % 26)) + String.fromCharCode(97 + Math.floor(index / 26) % 26);
  const extra = Array.from({ length: rows }, (_, index) => {
    const row = sample[index % sample.length];
    return row.replace(/\|([a-z_]+)(\s*)\|/, (_match, id: string, pad: string) => `|${id}${suffix(index)}${pad.slice(2) || " "}|`);
  });
  return [...lines.slice(0, end), ...extra, ...lines.slice(end)].join("\n");
}

describe("compactCrashReport", () => {
  it("keeps the description and stack and drops the mod list", () => {
    const report = withLongModList(fixture("neoforge-threading-report.txt"), 400);
    expect(report.length).toBeGreaterThan(MAX_CHARS);

    const compact = compactCrashReport(report);

    expect(compact).toContain(
      "Description: Accessing LegacyRandomSource from multiple threads",
    );
    expect(compact).toContain(
      "java.lang.IllegalStateException: Accessing LegacyRandomSource from multiple threads",
    );
    expect(compact).toContain("\tMod List:");
    expect(compact).toMatch(/\[\d+ lines omitted: the mod list is sent separately\]/);
    expect(compact).not.toMatch(/\|Applied Energistics 2\s*\|/);
    expect(compact).toContain("Crash Report UUID");
    expect(compact.length).toBeLessThan(MAX_CHARS / 2);
  });

  it("keeps the errored mod of a Forge 1.12.2 table and drops the others", () => {
    const compact = compactCrashReport(fixture("forge-1.12.2-errored-mod-report.txt"));

    expect(compact).toContain("| LCHE  | astralsorcery");
    expect(compact).toContain("| State | ID");
    expect(compact).not.toContain("| LCH   | quark");
    expect(compact).toMatch(/\[\d+ mod rows omitted/);
  });

  it("drops the Fabric mod list and keeps the mixin failure", () => {
    const compact = compactCrashReport(fixture("fabric-mixin-report.txt"));

    expect(compact).toContain("MixinApplyError: Mixin [fangsu.mixins.json:LevelRendererMixin");
    expect(compact).toContain("\tFabric Mods:");
    expect(compact).not.toContain("fabric-api-base: Fabric API Base");
  });

  it("keeps every line of a NeoForge mod loading issue", () => {
    const compact = compactCrashReport(fixture("neoforge-missing-dependency-report.txt"));

    expect(compact).toContain("-- Mod loading issue for: colorwheel --");
    expect(compact).toContain("Failure message: Mod colorwheel requires iris 1.8.0 or above");
    expect(compact).toContain("Currently, iris is not installed");
  });

  it("caps a section of thread dumps", () => {
    const lines = ["-- Thread dumps --", "Details:"];
    for (let index = 0; index < 400; index += 1) lines.push(`\tThread ${index}: WAITING`);
    const compact = compactCrashReport(["Description: x", "", ...lines].join("\n"));

    expect(compact.split("\n").length).toBeLessThan(100);
    expect(compact).toMatch(/more lines of this section omitted/);
  });
});

describe("compactEmbeddedReports", () => {
  it("compacts a crash report printed into the console", () => {
    const report = withLongModList(fixture("neoforge-threading-report.txt"), 300);
    const console = [
      "[12:00:00] [Render thread/INFO]: Loading",
      report,
      "#@!@# Game crashed! Crash report saved to: #@!@# crash-reports/crash.txt",
    ].join("\n");

    const compact = compactEmbeddedReports(console);

    expect(compact).toContain("Description: Accessing LegacyRandomSource");
    expect(compact).toContain("#@!@# Game crashed!");
    expect(compact.length).toBeLessThan(console.length / 3);
  });
});

describe("pickLogHighlights", () => {
  it("finds a loader's verdict long before the end of the log", () => {
    const highlights = pickLogHighlights(
      fixture("forge-missing-dependency-latest-log.txt"),
      4000,
    );

    expect(highlights).toContain("Missing or unsupported mandatory dependencies:");
    expect(highlights).toContain(
      "Mod ID: 'embeddium', Requested by: 'embeddiumplus', Expected range: '[0.3.17,)'",
    );
    expect(highlights).not.toContain("Datafixer optimizations");
  });
});

describe("buildAiLogExcerpt", () => {
  const bigReport = withLongModList(fixture("neoforge-threading-report.txt"), 400);
  const noise = Array.from(
    { length: 3000 },
    (_, index) => `[12:00:${String(index % 60).padStart(2, "0")}] [Render thread/INFO] [minecraft/TextureAtlas]: Created: 1024x512x0 minecraft:textures/atlas/blocks${index}.png-atlas`,
  ).join("\n");
  const latest = [fixture("forge-missing-dependency-latest-log.txt"), noise].join("\n");

  it("lost the crash under the mod list before this change", () => {
    const old = prepareLogForAnalysis([latest, bigReport].join("\n"), {
      maxChars: MAX_CHARS,
    });

    expect(old).not.toContain("Description: Accessing LegacyRandomSource");
  });

  it("keeps the crash report's head and the loader's verdict within the budget", () => {
    const excerpt = buildAiLogExcerpt(
      { latestLog: latest, crashReport: bigReport },
      { maxChars: MAX_CHARS },
    );

    expect(excerpt.length).toBeLessThanOrEqual(MAX_CHARS);
    expect(excerpt).toContain("Description: Accessing LegacyRandomSource from multiple threads");
    expect(excerpt).toContain(
      "java.lang.IllegalStateException: Accessing LegacyRandomSource from multiple threads",
    );
    expect(excerpt).toContain("Missing or unsupported mandatory dependencies:");
    expect(excerpt).toContain("=== latest.log: the end ===");
    // The report comes last: the api keeps its last crash report as the
    // authoritative one when it fingerprints the crash.
    expect(excerpt.lastIndexOf("---- Minecraft Crash Report ----")).toBeGreaterThan(
      excerpt.indexOf("=== latest.log: the end ==="),
    );
  });

  it("compacts each part on its own, so the report keeps frames the log repeats", () => {
    const frame =
      "\tat TRANSFORMER/minecraft@1.21.1/net.minecraft.util.ThreadingDetector.makeThreadingException(ThreadingDetector.java:84)";
    const repeatedInLog = Array.from({ length: 5 }, () => `[12:00:00] [Render thread/ERROR]: x\n${frame}`).join("\n");

    const excerpt = buildAiLogExcerpt(
      { latestLog: repeatedInLog, crashReport: bigReport },
      { maxChars: MAX_CHARS },
    );
    const report = excerpt.slice(excerpt.indexOf("=== Crash report"));

    expect(report).toContain("ThreadingDetector.makeThreadingException");
  });

  it("gives the console the room when there is no log on disk", () => {
    const console = [
      "Error occurred during initialization of VM",
      "Could not reserve enough space for 4194304KB object heap",
    ].join("\n");

    const excerpt = buildAiLogExcerpt({ consoleOutput: console }, { maxChars: MAX_CHARS });

    expect(excerpt).toContain("=== Launcher console");
    expect(excerpt).toContain("Could not reserve enough space for 4194304KB object heap");
  });

  it("redacts the player's name and paths in every part", () => {
    const excerpt = buildAiLogExcerpt(
      {
        latestLog: "[12:00:00] [main/INFO]: Setting user: Steve123\nC:\\Users\\steve\\AppData\\x",
        crashReport: "---- Minecraft Crash Report ----\nDescription: Steve123 crashed",
      },
      { maxChars: MAX_CHARS, nickname: "Steve123" },
    );

    expect(excerpt).not.toContain("Steve123");
    expect(excerpt).not.toContain("steve");
  });

  it("returns nothing when there is nothing to read", () => {
    expect(buildAiLogExcerpt({}, { maxChars: MAX_CHARS })).toBe("");
  });
});
