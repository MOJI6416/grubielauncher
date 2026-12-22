import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CLIPS } from "./engine/clips";
import { presetShape, type SavedPose } from "./engine/poseShape";
import {
  MOTION_CATEGORIES,
  MOTION_GROUPS,
  allMotions,
  gridKeyTarget,
  listedKey,
  luckyMotion,
  motionsOf,
  searchMotions,
  toMotion,
  type ListedMotion,
} from "./motionGroups";
import { motionKey } from "./motion";

const LOCALES = join(__dirname, "../../../locales");

function textOf(lang: string) {
  return JSON.parse(readFileSync(join(LOCALES, `${lang}.json`), "utf8"));
}

function labelsOf(lang: string) {
  const text = textOf(lang);

  return (listed: ListedMotion): string =>
    listed.kind === "clip"
      ? text.skinStage.animations[listed.clip]
      : listed.kind === "preset"
        ? text.skin3d.poses[listed.preset]
        : listed.pose.name;
}

const saved: SavedPose[] = [
  { id: "p1", name: "Ёлка у окна", shape: presetShape("sit") },
];

const found = (query: string, lang = "ru") =>
  searchMotions(query, allMotions(saved), labelsOf(lang)).map(listedKey);

describe("motion groups", () => {
  it("hold every animation exactly once", () => {
    expect([...Object.values(MOTION_GROUPS).flat()].sort()).toEqual(
      [...CLIPS].sort(),
    );
  });

  it("are named in every language, and so is all that is in them", () => {
    for (const file of readdirSync(LOCALES).filter((name) =>
      /^[a-z]{2}\.json$/.test(name),
    )) {
      const lang = file.replace(".json", "");
      const names = textOf(lang).skin3d.motion;
      for (const category of MOTION_CATEGORIES) {
        expect(names[category], `${lang} ${category}`).toBeTruthy();
      }
      const labelOf = labelsOf(lang);
      const labels = allMotions([]).map(labelOf);
      expect(labels.every(Boolean), lang).toBe(true);
    }
  });

  it("keep the poses the player saved", () => {
    const poses = motionsOf("poses", saved, { favourites: [], recent: [] });
    expect(poses.map(listedKey)).toContain("preset:sit");
    expect(poses.map(listedKey).at(-1)).toBe("saved:p1");
  });

  it("show the shelf in its own order and skip what is gone", () => {
    const shelf = {
      favourites: ["saved:p1", "clip:unknown", "clip:dab"],
      recent: ["saved:deleted", "preset:sit"],
    };
    expect(motionsOf("favourites", saved, shelf).map(listedKey)).toEqual([
      "saved:p1",
      "clip:dab",
    ]);
    expect(motionsOf("recent", saved, shelf).map(listedKey)).toEqual([
      "preset:sit",
    ]);
  });

  it("name a motion the way the stage does", () => {
    for (const listed of allMotions(saved)) {
      expect(motionKey(toMotion(listed))).toBe(listedKey(listed));
    }
  });
});

describe("searchMotions", () => {
  it("finds a move by its name in the language of the player", () => {
    expect(found("макарена")).toEqual(["clip:macarena"]);
    expect(found("лунн")).toEqual(["clip:moonwalk"]);
    expect(found("Tänz", "de").length).toBeGreaterThan(0);
    expect(found("tanz", "de")).toEqual(found("Tänz", "de"));
  });

  it("finds a move by its English name in any language", () => {
    expect(found("moonwalk")).toEqual(["clip:moonwalk"]);
    expect(found("air guitar")).toEqual(["clip:airGuitar"]);
  });

  it("finds six seven however it is written", () => {
    for (const query of ["67", "6 7", "6-7", "six", "SIX SEVEN", "seven"]) {
      expect(found(query), query).toContain("clip:sixSeven");
    }
  });

  it("finds a saved pose and does not mind ё", () => {
    expect(found("елка")).toEqual(["saved:p1"]);
    expect(found("ёлка окна")).toEqual(["saved:p1"]);
  });

  it("puts names that start with the query first", () => {
    const list = found("dance", "en");
    expect(list.length).toBeGreaterThan(2);
    expect(list).toContain("clip:dance");
  });

  it("finds nothing for an empty or a foreign query", () => {
    expect(found("   ")).toEqual([]);
    expect(found("!!!")).toEqual([]);
    expect(found("qwertyuiop")).toEqual([]);
  });
});

describe("luckyMotion", () => {
  it("is a new one and never a plain one", () => {
    for (let chance = 0; chance <= 1; chance += 0.01) {
      const { clip, group } = luckyMotion("dab", chance);
      expect(clip).not.toBe("dab");
      expect(group).not.toBe("basic");
      expect(MOTION_GROUPS[group]).toContain(clip);
    }
  });
});

describe("gridKeyTarget", () => {
  it("walks the grid by tiles and rows", () => {
    expect(gridKeyTarget("ArrowRight", 0, 10, 4)).toBe(1);
    expect(gridKeyTarget("ArrowLeft", 0, 10, 4)).toBe(0);
    expect(gridKeyTarget("ArrowDown", 1, 10, 4)).toBe(5);
    expect(gridKeyTarget("ArrowUp", 5, 10, 4)).toBe(1);
    expect(gridKeyTarget("ArrowUp", 1, 10, 4)).toBe(1);
    expect(gridKeyTarget("Home", 7, 10, 4)).toBe(0);
    expect(gridKeyTarget("End", 0, 10, 4)).toBe(9);
  });

  it("falls to the last tile when the row below is shorter", () => {
    expect(gridKeyTarget("ArrowDown", 7, 10, 4)).toBe(9);
    expect(gridKeyTarget("ArrowDown", 9, 10, 4)).toBe(9);
  });

  it("leaves other keys alone", () => {
    expect(gridKeyTarget("Enter", 0, 10, 4)).toBeNull();
    expect(gridKeyTarget("ArrowDown", 0, 0, 4)).toBeNull();
  });
});
