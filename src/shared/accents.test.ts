import { describe, expect, it } from "vitest";
import {
  ACCENT_IDS,
  ACCENTS,
  accentVariables,
  contrastRatio,
  isAccentId,
} from "./accents";

const SURFACE = "#26272b";

describe("accent palette", () => {
  it("keeps every button label readable on its accent", () => {
    for (const id of ACCENT_IDS) {
      const { primary, foreground } = ACCENTS[id];
      expect(contrastRatio(primary, foreground), id).toBeGreaterThanOrEqual(4.2);
    }
  });

  it("keeps every accent visible as text and outline on the dark surfaces", () => {
    for (const id of ACCENT_IDS) {
      expect(contrastRatio(ACCENTS[id].primary, SURFACE), id).toBeGreaterThanOrEqual(
        3,
      );
    }
  });

  it("drives the ring, the first chart colour and the selection tint from the accent", () => {
    expect(accentVariables("cyan")).toEqual({
      "--primary": "#22b8cf",
      "--ring": "#22b8cf",
      "--primary-foreground": "#111316",
      "--chart-1": "#22b8cf",
      "--primary-soft": "color-mix(in oklab, var(--primary) 22%, var(--surface-2))",
      "--primary-soft-raised": "color-mix(in oklab, var(--primary) 22%, var(--surface-3))",
    });
  });

  it("tints the selection less with the neutral accent so secondary text stays readable", () => {
    expect(accentVariables("graphite")["--primary-soft"]).toContain(" 12%,");
  });

  it("recognises only the shipped accents", () => {
    expect(isAccentId("violet")).toBe(true);
    expect(isAccentId("orange")).toBe(false);
    expect(isAccentId(undefined)).toBe(false);
  });
});
