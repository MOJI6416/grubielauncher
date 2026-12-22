import { describe, expect, it } from "vitest";
import { normalizeWorldStatistics } from "./worldStatistics";

describe("normalizeWorldStatistics", () => {
  it("keeps the counters of a current world as they are", () => {
    const stats = { "minecraft:custom": { "minecraft:play_time": 1200 } };

    expect(normalizeWorldStatistics({ stats })).toEqual({ stats });
  });

  it("reads the play time of 1.13 to 1.16 worlds from its old name", () => {
    expect(
      normalizeWorldStatistics({
        stats: {
          "minecraft:custom": {
            "minecraft:play_one_minute": 72_000,
            "minecraft:deaths": 2,
          },
        },
      })?.stats["minecraft:custom"],
    ).toMatchObject({ "minecraft:play_time": 72_000, "minecraft:deaths": 2 });
  });

  it("turns the flat counters of 1.12 and older into the current ones", () => {
    const stats = normalizeWorldStatistics({
      "stat.playOneMinute": 36_000,
      "stat.mobKills": 5,
      "stat.walkOneCm": 1000,
      "stat.sleepInBed": 3,
      "stat.itemEnchanted": 1,
      "stat.mineBlock.minecraft.diamond_ore": 4,
      "stat.mineBlock.somemod.block.copper": 7,
      "stat.killEntity.EnderDragon": 1,
      "stat.killEntity.WitherBoss": 2,
      "achievement.exploreAllBiomes": { value: 0, progress: ["Plains"] },
    })?.stats;

    expect(stats?.["minecraft:custom"]).toEqual({
      "minecraft:play_one_minute": 36_000,
      "minecraft:play_time": 36_000,
      "minecraft:mob_kills": 5,
      "minecraft:walk_one_cm": 1000,
      "minecraft:sleep_in_bed": 3,
      "minecraft:enchant_item": 1,
    });
    expect(stats?.["minecraft:mined"]).toEqual({
      "minecraft:diamond_ore": 4,
      "somemod:block.copper": 7,
    });
    expect(stats?.["minecraft:killed"]).toEqual({
      "minecraft:ender_dragon": 1,
      "minecraft:wither": 2,
    });
  });

  it("refuses a file without counters", () => {
    expect(normalizeWorldStatistics({})).toBeNull();
    expect(normalizeWorldStatistics([])).toBeNull();
    expect(normalizeWorldStatistics(null)).toBeNull();
  });
});
