import { describe, expect, it } from "vitest";
import { nextCount } from "./useProgressiveCount";

describe("nextCount", () => {
  it("adds rows in portions", () => {
    expect(nextCount(13, 66)).toBe(37);
    expect(nextCount(37, 66)).toBe(61);
  });

  it("stops counting once everything is shown", () => {
    expect(nextCount(61, 66)).toBe(Number.POSITIVE_INFINITY);
    expect(nextCount(13, 5)).toBe(Number.POSITIVE_INFINITY);
  });
});
