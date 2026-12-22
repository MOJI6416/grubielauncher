import { describe, expect, it } from "vitest";
import { cutNbtText, toNbtSafeText } from "./nbtText";

describe("toNbtSafeText", () => {
  it.each(["FunnyMC [1.8-26.2+]", "Сервер друзей", "🗡 FunnyMC 👨‍👩‍👧", ""])(
    "keeps %j untouched",
    (text) => {
      expect(toNbtSafeText(text)).toBe(text);
    },
  );

  it("drops only the half of an emoji left over by a naive slice", () => {
    expect(toNbtSafeText("🗡 FunnyMC \uD83D")).toBe("🗡 FunnyMC ");
    expect(toNbtSafeText("\uDDE1 FunnyMC 🗡")).toBe(" FunnyMC 🗡");
  });
});

describe("cutNbtText", () => {
  it("trims and cuts to the limit", () => {
    expect(cutNbtText("  🗡 FunnyMC  ", 64)).toBe("🗡 FunnyMC");
    expect(cutNbtText("abcd efgh", 5)).toBe("abcd");
  });

  it("never leaves half an emoji at the cut", () => {
    expect(cutNbtText("aaa🗡b", 4)).toBe("aaa");
    expect(cutNbtText("aaa🗡b", 5)).toBe("aaa🗡");
  });
});
