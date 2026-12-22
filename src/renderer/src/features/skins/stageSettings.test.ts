import { describe, expect, it } from "vitest";
import { DEFAULT_STAGE, parseStageSettings } from "./stageSettings";

describe("parseStageSettings", () => {
  it("reads what was stored", () => {
    const stored = { outer: "flat", scene: "end", time: "night" };

    expect(parseStageSettings(JSON.stringify(stored))).toEqual(stored);
  });

  it("falls back for anything unknown", () => {
    expect(parseStageSettings(null)).toEqual(DEFAULT_STAGE);
    expect(parseStageSettings("{broken")).toEqual(DEFAULT_STAGE);
    expect(parseStageSettings("null")).toEqual(DEFAULT_STAGE);
    expect(
      parseStageSettings('{"outer":"glass","scene":"nether","time":5}'),
    ).toEqual({ ...DEFAULT_STAGE, scene: "nether" });
  });
});
