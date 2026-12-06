import { describe, expect, it } from "vitest";
import {
  SIDEBAR_WIDTH,
  clampSidebarWidth,
  sidebarDragTarget,
  sidebarStepTarget,
} from "./sidebarWidth";

describe("sidebar width", () => {
  it("keeps the expanded width between the limits", () => {
    expect(clampSidebarWidth(40)).toBe(SIDEBAR_WIDTH.min);
    expect(clampSidebarWidth(900)).toBe(SIDEBAR_WIDTH.max);
    expect(clampSidebarWidth(250.4)).toBe(250);
    expect(clampSidebarWidth(Number.NaN)).toBe(SIDEBAR_WIDTH.initial);
  });

  it("collapses to icons when dragged past the snap point", () => {
    expect(sidebarDragTarget(SIDEBAR_WIDTH.snap - 1, 260)).toEqual({
      collapsed: true,
      width: 260,
    });
    expect(sidebarDragTarget(SIDEBAR_WIDTH.snap, 260)).toEqual({
      collapsed: false,
      width: SIDEBAR_WIDTH.min,
    });
    expect(sidebarDragTarget(280, 220)).toEqual({
      collapsed: false,
      width: 280,
    });
  });

  it("steps with the keyboard and opens a collapsed sidebar", () => {
    expect(sidebarStepTarget({ collapsed: false, width: 220 }, 1)).toEqual({
      collapsed: false,
      width: 220 + SIDEBAR_WIDTH.step,
    });
    expect(sidebarStepTarget({ collapsed: true, width: 240 }, 1)).toEqual({
      collapsed: false,
      width: 240,
    });
    expect(sidebarStepTarget({ collapsed: true, width: 240 }, -1)).toEqual({
      collapsed: true,
      width: 240,
    });
    expect(
      sidebarStepTarget({ collapsed: false, width: SIDEBAR_WIDTH.min }, -1),
    ).toEqual({ collapsed: true, width: SIDEBAR_WIDTH.min });
    expect(sidebarStepTarget({ collapsed: false, width: 190 }, -1)).toEqual({
      collapsed: false,
      width: SIDEBAR_WIDTH.min,
    });
  });
});
