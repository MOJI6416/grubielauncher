import { describe, expect, it } from "vitest";
import { isRowFocused } from "./rowFocus";

function element(role: string | null, children: unknown[] = []) {
  const self = {
    getAttribute: () => role,
    contains: (other: unknown) => other === self || children.includes(other),
  };
  return self as unknown as Element;
}

describe("isRowFocused", () => {
  const row = element("option");
  const button = element(null);
  const list = element("listbox", [row, button]);

  it("deletes by key only from the list or a row", () => {
    expect(isRowFocused(list, list)).toBe(true);
    expect(isRowFocused(list, row)).toBe(true);
    expect(isRowFocused(list, button)).toBe(false);
    expect(isRowFocused(list, element("option"))).toBe(false);
    expect(isRowFocused(list, null)).toBe(false);
  });
});
