import fs from "fs-extra";
import path from "path";
import { getDataRoot } from "./dataRoot";
import { compareGameVersions } from "./gameTextures";

export const GAME_SOUND_NAME = /^[a-z0-9_]+(\/[a-z0-9_]+)+$/;

const OBJECT_HASH = /^[0-9a-f]{40}$/;
const MAX_SOUND_BYTES = 4 * 1024 * 1024;
const SOUND_PREFIX = "minecraft/sounds/";
const INDEX_EXTENSION = ".json";

interface AssetObject {
  hash?: unknown;
  size?: unknown;
}

export type GameSounds = Record<string, Buffer>;

async function indexFiles(assetsDir: string): Promise<string[]> {
  const folder = path.join(assetsDir, "indexes");
  const names = await fs.readdir(folder).catch(() => [] as string[]);
  return names
    .filter((name) => name.endsWith(INDEX_EXTENSION))
    .sort((a, b) =>
      compareGameVersions(
        b.slice(0, -INDEX_EXTENSION.length),
        a.slice(0, -INDEX_EXTENSION.length),
      ),
    )
    .map((name) => path.join(folder, name));
}

async function readObject(
  assetsDir: string,
  object: AssetObject | undefined,
): Promise<Buffer | null> {
  const { hash, size } = object ?? {};
  if (typeof hash !== "string" || !OBJECT_HASH.test(hash)) return null;
  if (typeof size !== "number" || size <= 0 || size > MAX_SOUND_BYTES)
    return null;

  const data = await fs
    .readFile(path.join(assetsDir, "objects", hash.slice(0, 2), hash))
    .catch(() => null);
  return data?.byteLength === size ? data : null;
}

export async function readGameSounds(
  names: readonly string[],
): Promise<GameSounds> {
  const assetsDir = path.join(getDataRoot(), "minecraft", "assets");
  const missing = new Set(names.filter((name) => GAME_SOUND_NAME.test(name)));
  const found: GameSounds = {};

  for (const file of await indexFiles(assetsDir)) {
    if (missing.size === 0) break;
    const index = await fs.readJSON(file).catch(() => null);
    const objects = index?.objects as Record<string, AssetObject> | undefined;
    if (!objects || typeof objects !== "object") continue;

    for (const name of [...missing]) {
      const data = await readObject(
        assetsDir,
        objects[`${SOUND_PREFIX}${name}.ogg`],
      );
      if (!data) continue;
      found[name] = data;
      missing.delete(name);
    }
  }

  return found;
}
