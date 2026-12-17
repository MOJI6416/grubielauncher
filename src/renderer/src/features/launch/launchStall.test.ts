import { describe, expect, it } from "vitest";
import { launchStallToast, launchStallToastId } from "./launchStall";

describe("launchStallToast", () => {
  it("tells the player to wait instead of sending a report when memory is short", () => {
    expect(launchStallToast({ hint: "memory", outLines: 0 })).toEqual({
      descriptionKey: "launchStall.memory",
      detailsKey: "launchStall.memoryDetails",
      report: false,
    });
  });

  it("explains a FoxLoader download and keeps the report", () => {
    expect(launchStallToast({ hint: "dependencies", outLines: 14 })).toEqual({
      descriptionKey: "launchStall.dependencies",
      detailsKey: "launchStall.dependenciesDetails",
      report: true,
    });
  });

  it("points at sign-in for an authlib stall", () => {
    expect(launchStallToast({ hint: "auth", outLines: 0 })).toEqual({
      descriptionKey: "launchStall.auth",
      detailsKey: "launchStall.authDetails",
      report: true,
    });
  });

  it("falls back to silent or quiet without a hint", () => {
    expect(launchStallToast({ outLines: 0 }).descriptionKey).toBe(
      "launchStall.silent",
    );
    expect(launchStallToast({ outLines: 3 }).descriptionKey).toBe(
      "launchStall.quiet",
    );
  });
});

describe("launchStallToastId", () => {
  it("is the same for the stall and the resume of one launch", () => {
    expect(launchStallToastId("ReIndev", 1)).toBe("launch-stall-ReIndev-1");
  });
});
