import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "crypto";
import os from "os";
import path from "path";
import fs from "fs-extra";

const hoisted = vi.hoisted(() => ({ appData: "" }));

vi.mock("electron", () => ({
  app: { getPath: () => hoisted.appData },
}));

import { GAME_SOUND_NAME, readGameSounds } from "./gameSounds";

let assetsDir = "";

async function addIndex(id: string, sounds: Record<string, string>) {
  const objects: Record<string, { hash: string; size: number }> = {};
  for (const [name, content] of Object.entries(sounds)) {
    const hash = createHash("sha1").update(content).digest("hex");
    objects[`minecraft/sounds/${name}.ogg`] = {
      hash,
      size: Buffer.byteLength(content),
    };
    await fs.outputFile(
      path.join(assetsDir, "objects", hash.slice(0, 2), hash),
      content,
    );
  }
  await fs.outputJSON(path.join(assetsDir, "indexes", `${id}.json`), {
    objects,
  });
}

beforeEach(async () => {
  hoisted.appData = await fs.mkdtemp(path.join(os.tmpdir(), "grubie-sounds-"));
  assetsDir = path.join(
    hoisted.appData,
    ".grubielauncher",
    "minecraft",
    "assets",
  );
});

afterEach(async () => {
  await fs.remove(hoisted.appData);
});

describe("game sounds", () => {
  it("takes each sound from the newest version that has it", async () => {
    await addIndex("1.12", { "random/orb": "old orb", "random/drr": "drr" });
    await addIndex("5", { "random/orb": "orb 5" });
    await addIndex("34", { "random/orb": "orb 34" });

    const sounds = await readGameSounds(["random/orb", "random/drr"]);
    expect(sounds["random/orb"].toString()).toBe("orb 34");
    expect(sounds["random/drr"].toString()).toBe("drr");
  });

  it("falls back to an older version when a file is damaged", async () => {
    await addIndex("5", { "random/orb": "orb 5" });
    await addIndex("34", { "random/orb": "orb 34" });
    const hash = createHash("sha1").update("orb 34").digest("hex");
    await fs.writeFile(
      path.join(assetsDir, "objects", hash.slice(0, 2), hash),
      "",
    );

    const sounds = await readGameSounds(["random/orb"]);
    expect(sounds["random/orb"].toString()).toBe("orb 5");
  });

  it("skips unknown names, broken indexes and unsafe hashes", async () => {
    await fs.outputFile(path.join(assetsDir, "indexes", "40.json"), "{oops");
    await fs.outputJSON(path.join(assetsDir, "indexes", "39.json"), {
      objects: {
        "minecraft/sounds/random/orb.ogg": { hash: "../../secret", size: 3 },
      },
    });

    expect(await readGameSounds(["random/orb", "../secret"])).toEqual({});
  });

  it("returns nothing when no game is installed", async () => {
    expect(await readGameSounds(["random/orb"])).toEqual({});
  });

  it("accepts only plain sound paths", () => {
    expect(GAME_SOUND_NAME.test("block/chest/open")).toBe(true);
    expect(GAME_SOUND_NAME.test("click")).toBe(false);
    expect(GAME_SOUND_NAME.test("random/../orb")).toBe(false);
    expect(GAME_SOUND_NAME.test("random/orb.ogg")).toBe(false);
  });
});
