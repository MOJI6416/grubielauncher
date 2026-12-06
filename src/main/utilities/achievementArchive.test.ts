import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs-extra";
import path from "path";

const hoisted = vi.hoisted(() => {
  const root = process.env.TEMP || process.env.TMPDIR || "/tmp";
  return { base: `${root}/grubie-ach-archive-${process.pid}-${Date.now()}` };
});

vi.mock("electron", () => ({
  app: { getPath: () => hoisted.base },
  shell: { trashItem: async () => undefined },
}));

import {
  archiveWorldStatsBeforeRemoval,
  loadGlobalAchievementStats,
} from "./worlds";
import { archiveFilePath } from "./achievementArchive";
import { generateCanonicalOfflineUUID, toUUID } from "./other";
import type { ILocalAccount } from "@/types/Account";

const account = {
  nickname: "StandProfile",
  type: "plain",
} as unknown as ILocalAccount;
const uuid = toUUID(generateCanonicalOfflineUUID(account.nickname));
const otherUuid = toUUID(generateCanonicalOfflineUUID("SomeoneElse"));

const launcher = path.join(hoisted.base, ".grubielauncher");
const versions = path.join(launcher, "minecraft", "versions");
const bin = path.join(hoisted.base, "bin");

async function writeWorld(
  worldPath: string,
  kills: number,
  player = uuid,
): Promise<void> {
  await fs.outputFile(path.join(worldPath, "level.dat"), "");
  await fs.outputJSON(path.join(worldPath, "stats", `${player}.json`), {
    stats: { "minecraft:custom": { "minecraft:mob_kills": kills } },
  });
}

async function kills(): Promise<number> {
  return (await loadGlobalAchievementStats(account)).stats.mobKills;
}

beforeEach(async () => {
  await fs.remove(hoisted.base);
});

afterAll(async () => {
  await fs.remove(hoisted.base).catch(() => undefined);
});

describe("archiveWorldStatsBeforeRemoval", () => {
  it("keeps the progress of a deleted instance", async () => {
    await writeWorld(path.join(versions, "Pack", "saves", "First"), 7);
    await writeWorld(path.join(versions, "Pack", "saves", "Second"), 5);
    await writeWorld(path.join(versions, "Other", "saves", "World"), 3);
    expect(await kills()).toBe(15);

    await archiveWorldStatsBeforeRemoval(path.join(versions, "Pack"));
    await fs.remove(path.join(versions, "Pack"));

    const result = await loadGlobalAchievementStats(account);
    expect(result.stats.mobKills).toBe(15);
    expect(result.stats.worlds).toBe(3);
    expect(result.partial).toBe(false);
  });

  it("keeps the progress of a world deleted with undo", async () => {
    const world = path.join(versions, "Pack", "saves", "World");
    const parked = path.join(versions, "Pack", "World.1765000000000.deleting");
    await writeWorld(world, 9);
    await fs.move(world, parked);

    expect(await archiveWorldStatsBeforeRemoval(parked)).toBe(1);
    await fs.remove(parked);

    expect(await kills()).toBe(9);
  });

  it("does not count a world twice once it comes back from the bin", async () => {
    const pack = path.join(versions, "Pack");
    await writeWorld(path.join(pack, "saves", "World"), 7);

    await archiveWorldStatsBeforeRemoval(pack);
    await fs.move(pack, path.join(bin, "Pack"));
    expect(await kills()).toBe(7);

    await fs.move(path.join(bin, "Pack"), pack);
    expect(await kills()).toBe(7);

    await archiveWorldStatsBeforeRemoval(pack);
    await fs.remove(pack);
    expect(await kills()).toBe(7);
  });

  it("takes the latest progress when a restored world is deleted again", async () => {
    const pack = path.join(versions, "Pack");
    const world = path.join(pack, "saves", "World");
    await writeWorld(world, 7);
    await archiveWorldStatsBeforeRemoval(pack);

    await writeWorld(world, 12);
    await archiveWorldStatsBeforeRemoval(pack);
    await fs.remove(pack);

    expect(await kills()).toBe(12);
  });

  it("counts only the player's own stats from an archived world", async () => {
    const world = path.join(versions, "Pack", "saves", "Shared");
    await writeWorld(world, 4);
    await writeWorld(world, 40, otherUuid);

    expect(await archiveWorldStatsBeforeRemoval(world)).toBe(2);
    await fs.remove(world);

    expect(await kills()).toBe(4);
  });

  it("ignores folders that never counted towards achievements", async () => {
    const outside = path.join(launcher, "servers", "Survival", "world");
    await writeWorld(outside, 50);
    const nested = path.join(versions, "Pack", "saves", "World", "datapacks");
    await writeWorld(nested, 50);

    expect(await archiveWorldStatsBeforeRemoval(outside)).toBe(0);
    expect(await archiveWorldStatsBeforeRemoval(nested)).toBe(0);
    expect(await fs.pathExists(archiveFilePath())).toBe(false);
  });

  it("admits the numbers are incomplete when the archive is damaged", async () => {
    await writeWorld(path.join(versions, "Pack", "saves", "World"), 7);
    await fs.outputFile(archiveFilePath(), "{ not json");

    const result = await loadGlobalAchievementStats(account);
    expect(result.stats.mobKills).toBe(7);
    expect(result.partial).toBe(true);

    await writeWorld(path.join(versions, "Old", "saves", "World"), 2);
    await archiveWorldStatsBeforeRemoval(path.join(versions, "Old"));
    await fs.remove(path.join(versions, "Old"));

    const after = await loadGlobalAchievementStats(account);
    expect(after.stats.mobKills).toBe(9);
    expect(after.partial).toBe(false);
    const kept = (await fs.readdir(launcher)).filter((name) =>
      name.startsWith("achievement-archive.json.broken-"),
    );
    expect(kept).toHaveLength(1);
  });
});
