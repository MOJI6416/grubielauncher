import { describe, expect, it } from "vitest";
import { type CropKey, cropKeyAction } from "./cropKeys";

const press = (key: string, code: string, extra: Partial<CropKey> = {}) =>
  cropKeyAction(
    {
      key,
      code,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      ...extra,
    },
    256,
  );

describe("crop keys", () => {
  it("moves the picture with the arrows, further with Shift", () => {
    expect(press("ArrowLeft", "ArrowLeft")).toEqual({
      type: "pan",
      shift: { x: -4, y: 0 },
    });
    expect(press("ArrowDown", "ArrowDown", { shiftKey: true })).toEqual({
      type: "pan",
      shift: { x: 0, y: 32 },
    });
  });

  it("zooms with plus and minus on the main row and the numpad", () => {
    for (const [key, code] of [
      ["=", "Equal"],
      ["+", "Equal"],
      ["+", "NumpadAdd"],
    ]) {
      expect(press(key, code)).toEqual({ type: "zoom", factor: 1.1 });
    }
    expect(press("-", "NumpadSubtract")).toEqual({
      type: "zoom",
      factor: 1 / 1.1,
    });
  });

  it("undoes and repeats on any keyboard layout", () => {
    const ctrl = { ctrlKey: true };
    expect(press("z", "KeyZ", ctrl)).toEqual({ type: "undo" });
    expect(press("я", "KeyZ", ctrl)).toEqual({ type: "undo" });
    expect(press("z", "KeyY", ctrl)).toEqual({ type: "undo" });
    expect(press("y", "KeyZ", ctrl)).toEqual({ type: "redo" });
    expect(press("н", "KeyY", ctrl)).toEqual({ type: "redo" });
    expect(press("Z", "KeyZ", { ...ctrl, shiftKey: true })).toEqual({
      type: "redo",
    });
  });

  it("leaves everything else alone", () => {
    expect(press("ArrowLeft", "ArrowLeft", { altKey: true })).toBeNull();
    expect(press("=", "Equal", { ctrlKey: true })).toBeNull();
    expect(press("z", "KeyZ")).toBeNull();
    expect(press("Enter", "Enter")).toBeNull();
  });
});
