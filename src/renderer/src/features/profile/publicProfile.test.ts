import { describe, expect, it } from "vitest";
import type { IPublicProfile } from "@/types/Profile";
import {
  isSameProfile,
  knowsThemes,
  profileModpacks,
  profileRank,
  profileSkins,
  profileThemes,
} from "./publicProfile";

function profile(overrides: Partial<IPublicProfile> = {}): IPublicProfile {
  return {
    generatedAt: "",
    id: "aaa",
    nickname: "Player",
    headUrl: "",
    image: "",
    isDonor: false,
    donorSince: null,
    createdAt: null,
    playTimeHours: 0,
    points: 0,
    level: 1,
    achievements: [],
    rank: 7,
    socials: {},
    modpacks: [],
    skins: [],
    ...overrides,
  };
}

describe("isSameProfile", () => {
  it("matches only the account the profile screen is showing", () => {
    expect(isSameProfile(profile(), "aaa")).toBe(true);
    expect(isSameProfile(profile(), "bbb")).toBe(false);
  });

  it("refuses to match on missing data", () => {
    expect(isSameProfile(null, "aaa")).toBe(false);
    expect(isSameProfile(profile(), undefined)).toBe(false);
  });
});

describe("profileModpacks", () => {
  const card = { id: "pack-1" } as IPublicProfile["modpacks"][number];

  it("returns the packs of the matching account", () => {
    expect(profileModpacks(profile({ modpacks: [card] }), "aaa")).toEqual([
      card,
    ]);
  });

  it("returns nothing when the nickname resolved to another account", () => {
    expect(profileModpacks(profile({ modpacks: [card] }), "bbb")).toEqual([]);
  });

  it("survives a broken payload", () => {
    expect(
      profileModpacks(profile({ modpacks: undefined as unknown as [] }), "aaa"),
    ).toEqual([]);
  });
});

describe("profileRank", () => {
  it("reads the rank of the matching account", () => {
    expect(profileRank(profile(), "aaa")).toBe(7);
  });

  it("is null when the player is not ranked or is another account", () => {
    expect(profileRank(profile({ rank: null }), "aaa")).toBeNull();
    expect(profileRank(profile(), "bbb")).toBeNull();
  });
});

describe("profileSkins", () => {
  it("lists what the profile's owner published", () => {
    const skins = [{ id: "a" }, { id: "" }, { id: "b" }];

    expect(
      profileSkins({ id: "me", skins } as never, "me").map((skin) => skin.id),
    ).toEqual(["a", "b"]);
  });

  it("never shows another player's skins", () => {
    expect(
      profileSkins({ id: "other", skins: [{ id: "a" }] } as never, "me"),
    ).toEqual([]);
  });
});

describe("profileThemes", () => {
  const theme = {
    id: "64f0000000000000000000aa",
    name: "Dusk",
    mode: "dark",
    colors: {
      background: "#140d12",
      surface: "#22161e",
      foreground: "#f6eef2",
      accent: null,
    },
    downloads: 3,
  };

  it("keeps readable themes and drops broken ones", () => {
    const themes = [theme, { id: "x" }, null];

    expect(
      profileThemes({ id: "me", themes } as never, "me").map(
        (item) => item.name,
      ),
    ).toEqual(["Dusk"]);
  });

  it("tells a server without themes from a player without themes", () => {
    expect(knowsThemes(null)).toBe(true);
    expect(knowsThemes({ id: "me", themes: [] } as never)).toBe(true);
    expect(knowsThemes({ id: "me" } as never)).toBe(false);
    expect(profileThemes({ id: "me" } as never, "me")).toEqual([]);
  });
});
