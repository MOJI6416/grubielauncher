import { describe, expect, it } from "vitest";
import {
  EMPTY_SHELF,
  parseShelf,
  withFavourite,
  withRecent,
} from "./motionShelf";

describe("motion shelf", () => {
  it("survives anything found in storage", () => {
    for (const text of [null, "", "{", "null", "[]", "7", '{"recent":7}']) {
      expect(parseShelf(text)).toEqual(EMPTY_SHELF);
    }
    expect(
      parseShelf(
        '{"favourites":["clip:dab","clip:dab",5,"junk"],"recent":["saved:a"]}',
      ),
    ).toEqual({ favourites: ["clip:dab"], recent: ["saved:a"] });
  });

  it("keeps the latest moves first, each once and not too many", () => {
    let shelf = EMPTY_SHELF;
    for (let index = 0; index < 30; index += 1) {
      shelf = withRecent(shelf, `clip:${index}`);
    }
    expect(shelf.recent).toHaveLength(12);
    expect(shelf.recent[0]).toBe("clip:29");

    shelf = withRecent(shelf, "clip:25");
    expect(shelf.recent[0]).toBe("clip:25");
    expect(new Set(shelf.recent).size).toBe(12);
  });

  it("adds a favourite and takes it back", () => {
    const starred = withFavourite(EMPTY_SHELF, "clip:dab");
    expect(starred.favourites).toEqual(["clip:dab"]);
    expect(withFavourite(starred, "clip:dab")).toEqual(EMPTY_SHELF);
  });
});
