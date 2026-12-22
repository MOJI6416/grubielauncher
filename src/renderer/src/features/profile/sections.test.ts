import { describe, expect, it } from "vitest";
import {
  parseProfileSection,
  profileTabs,
  resolveProfileSection,
} from "./sections";
import { isSameRoute, routeKey, screenKey } from "@renderer/navigation/routes";

describe("parseProfileSection", () => {
  it("accepts the known sections", () => {
    expect(parseProfileSection("achievements")).toBe("achievements");
    expect(parseProfileSection("leaderboard")).toBe("leaderboard");
    expect(parseProfileSection("modpacks")).toBe("modpacks");
    expect(parseProfileSection("skins")).toBe("skins");
    expect(parseProfileSection("themes")).toBe("themes");
  });

  it("treats the base profile tab and junk as no section", () => {
    expect(parseProfileSection("profile")).toBeNull();
    expect(parseProfileSection("wardrobe")).toBeNull();
    expect(parseProfileSection(undefined)).toBeNull();
    expect(parseProfileSection("../etc")).toBeNull();
  });
});

describe("resolveProfileSection", () => {
  it("leaves a stranger's profile on the overview", () => {
    expect(resolveProfileSection(null, false)).toBeNull();
    expect(resolveProfileSection("achievements", false)).toBeNull();
  });

  it("never opens an owner-only section on a stranger's profile", () => {
    expect(resolveProfileSection("leaderboard", false)).toBeNull();
  });

  it("opens everything a stranger published", () => {
    expect(resolveProfileSection("modpacks", false)).toBe("modpacks");
    expect(resolveProfileSection("skins", false)).toBe("skins");
    expect(resolveProfileSection("themes", false)).toBe("themes");
  });

  it("keeps every section for the owner", () => {
    expect(resolveProfileSection("achievements", true)).toBe("achievements");
    expect(resolveProfileSection("modpacks", true)).toBe("modpacks");
    expect(resolveProfileSection("leaderboard", true)).toBe("leaderboard");
  });
});

describe("profileTabs", () => {
  it("shows every section to the owner, overview first", () => {
    expect(profileTabs(true)).toEqual([
      null,
      "achievements",
      "leaderboard",
      "modpacks",
      "skins",
      "themes",
    ]);
  });

  it("shows a stranger the overview and what the player published", () => {
    expect(profileTabs(false)).toEqual([null, "modpacks", "skins", "themes"]);
  });

  it("only offers sections a visitor can resolve", () => {
    for (const isOwner of [true, false]) {
      for (const tab of profileTabs(isOwner)) {
        expect(resolveProfileSection(tab, isOwner)).toBe(tab);
      }
    }
  });
});

describe("profile route identity", () => {
  it("separates sections so navigating between them pushes history", () => {
    const base = { name: "profile", userId: "me" } as const;
    const board = {
      name: "profile",
      userId: "me",
      tab: "leaderboard",
    } as const;

    expect(routeKey(base)).not.toBe(routeKey(board));
    expect(isSameRoute(base, board)).toBe(false);
    expect(isSameRoute(board, { ...board })).toBe(true);
  });

  it("keeps different users apart", () => {
    expect(
      isSameRoute(
        { name: "profile", userId: "a", tab: "modpacks" },
        { name: "profile", userId: "b", tab: "modpacks" },
      ),
    ).toBe(false);
  });
});

describe("wardrobe route identity", () => {
  it("puts the catalog in the history apart from the own skins", () => {
    const mine = { name: "wardrobe" } as const;
    const catalog = { name: "wardrobe", view: "catalog" } as const;

    expect(isSameRoute(mine, catalog)).toBe(false);
    expect(screenKey(mine)).toBe(screenKey(catalog));
  });
});
