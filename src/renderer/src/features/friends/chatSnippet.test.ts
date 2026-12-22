import { describe, expect, it } from "vitest";
import { searchSnippet } from "./chatSnippet";

const joined = (value: string, query: string) =>
  searchSnippet(value, query)
    .map((part) => (part.hit ? `[${part.text}]` : part.text))
    .join("");

describe("searchSnippet", () => {
  it("marks every match without touching its case", () => {
    expect(joined("Крипер у дома, крипер!", "крипер")).toBe(
      "[Крипер] у дома, [крипер]!",
    );
  });

  it("brings a distant match closer to the start", () => {
    const text = `${"слово ".repeat(30)}алмазы тут`;
    const snippet = joined(text, "алмазы");

    expect(snippet.startsWith("…")).toBe(true);
    expect(snippet.length).toBeLessThan(70);
    expect(snippet.endsWith("[алмазы] тут")).toBe(true);
  });

  it("matches across line breaks", () => {
    expect(joined("го\nв майн", "го в")).toBe("[го в] майн");
  });

  it("returns the text as it is without a match", () => {
    expect(searchSnippet("привет", "алмаз")).toEqual([
      { text: "привет", hit: false },
    ]);
  });
});
