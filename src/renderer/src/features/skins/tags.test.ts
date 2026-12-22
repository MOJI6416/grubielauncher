import { describe, expect, it } from "vitest";
import {
  canAddTag,
  filterSuggestions,
  isReservedTag,
  normalizeTag,
} from "./tags";

describe("normalizeTag", () => {
  it("lowercases, drops punctuation and collapses spaces", () => {
    expect(normalizeTag("  Soft   Pastel!!  ")).toBe("soft pastel");
  });

  it("keeps digits and hyphens", () => {
    expect(normalizeTag("Y2K-core 90")).toBe("y2k-core 90");
  });

  it("drops non-latin letters instead of keeping them", () => {
    expect(normalizeTag("нежный soft")).toBe("soft");
  });

  it("cuts to 24 characters", () => {
    expect(normalizeTag("a".repeat(40))).toHaveLength(24);
  });

  it("returns an empty string when nothing survives", () => {
    expect(normalizeTag("!!! ???")).toBe("");
  });
});

describe("canAddTag", () => {
  it("refuses an empty tag", () => {
    expect(canAddTag("  ", [], 8)).toBe(false);
  });

  it("refuses a reserved tag", () => {
    expect(canAddTag("Official", [], 8)).toBe(false);
    expect(canAddTag("NameMC", [], 8)).toBe(false);
  });

  it("refuses a duplicate after normalization", () => {
    expect(canAddTag("  SOFT ", ["soft"], 8)).toBe(false);
  });

  it("refuses once the limit is reached", () => {
    expect(canAddTag("new", ["a", "b"], 2)).toBe(false);
  });

  it("accepts a fresh tag below the limit", () => {
    expect(canAddTag("Soft", ["cute"], 8)).toBe(true);
  });
});

describe("isReservedTag", () => {
  it("sees through case, spaces and hyphens", () => {
    for (const tag of ["namemc", "NameMC", "name-mc", "Name MC", "name_mc"]) {
      expect(isReservedTag(tag)).toBe(true);
    }
  });

  it("leaves tags that only resemble a reserved one", () => {
    expect(isReservedTag("name")).toBe(false);
    expect(isReservedTag("namemc style")).toBe(false);
  });
});

describe("filterSuggestions", () => {
  it("hides already selected and reserved tags and honours the limit", () => {
    expect(
      filterSuggestions(
        ["soft", "official", "namemc", "cute", "y2k"],
        ["soft"],
        2,
      ),
    ).toEqual(["cute", "y2k"]);
  });
});
