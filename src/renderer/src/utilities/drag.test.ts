import { describe, expect, it } from "vitest";
import { dropEdge, landingIndex, placeNextTo } from "./drag";

const box = { left: 100, top: 100, width: 40, height: 20 };

describe("dropEdge", () => {
  it("follows the half of the target the pointer is on", () => {
    expect(dropEdge({ clientX: 110, clientY: 104 }, box, "y")).toBe("top");
    expect(dropEdge({ clientX: 110, clientY: 116 }, box, "y")).toBe("bottom");
    expect(dropEdge({ clientX: 110, clientY: 116 }, box, "x")).toBe("left");
    expect(dropEdge({ clientX: 130, clientY: 104 }, box, "x")).toBe("right");
  });
});

describe("landingIndex", () => {
  it("counts the gap the dragged row leaves behind", () => {
    expect(landingIndex(0, 2, "top")).toBe(1);
    expect(landingIndex(0, 2, "bottom")).toBe(2);
    expect(landingIndex(3, 1, "top")).toBe(1);
    expect(landingIndex(3, 1, "bottom")).toBe(2);
  });
});

describe("placeNextTo", () => {
  const list = ["a", "b", "c"];

  it("reaches both ends of the list", () => {
    expect(placeNextTo(list, "a", "c", "bottom")).toEqual(["b", "c", "a"]);
    expect(placeNextTo(list, "c", "a", "top")).toEqual(["c", "a", "b"]);
    expect(placeNextTo(list, "a", "b", "right")).toEqual(["b", "a", "c"]);
  });

  it("returns nothing when the item would stay where it is", () => {
    expect(placeNextTo(list, "a", "b", "top")).toBeNull();
    expect(placeNextTo(list, "b", "a", "bottom")).toBeNull();
    expect(placeNextTo(list, "b", "b", "top")).toBeNull();
    expect(placeNextTo(list, "b", "b", "bottom")).toBeNull();
  });

  it("returns nothing for an unknown item", () => {
    expect(placeNextTo(list, "z", "a", "top")).toBeNull();
    expect(placeNextTo(list, "a", "z", "top")).toBeNull();
  });
});
