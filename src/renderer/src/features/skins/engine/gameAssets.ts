import type { PixelImage } from "../skinTexture";
import { decodeToPixels } from "../skinPixels";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";

const api = window.api;

const item = (...names: string[]) =>
  names.flatMap((name) => [`item/${name}`, `items/${name}`]);
const block = (...names: string[]) =>
  names.flatMap((name) => [`block/${name}`, `blocks/${name}`]);
const ICON_NAMES: Record<string, string> = {
  gold: "golden",
};
const wearable = (material: string) =>
  Object.fromEntries(
    ["helmet", "chestplate", "leggings", "boots"].map((piece) => [
      `icon.${material}.${piece}`,
      item(`${ICON_NAMES[material] ?? material}_${piece}`),
    ]),
  );
const armor = (material: string, overlay = "") => ({
  [`armor.${material}${overlay}.outer`]: [
    `entity/equipment/humanoid/${material}${overlay}`,
    `models/armor/${material}_layer_1${overlay}`,
  ],
  [`armor.${material}${overlay}.inner`]: [
    `entity/equipment/humanoid_leggings/${material}${overlay}`,
    `models/armor/${material}_layer_2${overlay}`,
  ],
});

export const GAME_ASSETS: Record<string, string[]> = {
  "item.netherite_sword": item("netherite_sword"),
  "item.diamond_sword": item("diamond_sword"),
  "item.netherite_axe": item("netherite_axe"),
  "item.diamond_axe": item("diamond_axe"),
  "item.diamond_pickaxe": item("diamond_pickaxe"),
  "item.bow": item("bow", "bow_standby"),
  "item.fishing_rod": item("fishing_rod", "fishing_rod_uncast"),
  "item.golden_apple": item("golden_apple", "apple_golden"),
  "item.totem": item("totem_of_undying", "totem"),
  "item.torch": block("torch", "torch_on"),
  "item.shield": [
    "entity/shield/shield_base_nopattern",
    "entity/shield_base_nopattern",
  ],
  ...armor("netherite"),
  ...armor("diamond"),
  ...armor("gold"),
  ...armor("iron"),
  ...armor("chainmail"),
  ...armor("leather"),
  ...armor("leather", "_overlay"),
  ...wearable("netherite"),
  ...wearable("diamond"),
  ...wearable("gold"),
  ...wearable("iron"),
  ...wearable("chainmail"),
  ...wearable("leather"),
  "glint.armor": [
    "misc/enchanted_glint_armor",
    "misc/enchanted_glint_entity",
    "misc/enchanted_item_glint",
  ],
  "glint.item": ["misc/enchanted_glint_item", "misc/enchanted_item_glint"],
  "block.grass_top": block("grass_block_top", "grass_top"),
  "block.grass_side": block("grass_block_side", "grass_side"),
  "block.grass_overlay": block(
    "grass_block_side_overlay",
    "grass_side_overlay",
  ),
  "block.dirt": block("dirt"),
  "block.stone": block("stone"),
  "block.short_grass": block("short_grass", "grass", "tallgrass"),
  "block.poppy": block("poppy", "flower_rose"),
  "block.dandelion": block("dandelion", "flower_dandelion"),
  "block.oak_log": block("oak_log", "log_oak"),
  "block.oak_log_top": block("oak_log_top", "log_oak_top"),
  "block.oak_leaves": block("oak_leaves", "leaves_oak"),
  "block.netherrack": block("netherrack"),
  "block.crimson_top": block("crimson_nylium"),
  "block.crimson_side": block("crimson_nylium_side"),
  "block.crimson_fungus": block("crimson_fungus"),
  "block.crimson_roots": block("crimson_roots"),
  "block.nether_wart": block("nether_wart_stage2", "nether_wart_stage_2"),
  "block.magma": block("magma", "magma_block"),
  "block.glowstone": block("glowstone"),
  "block.soul_sand": block("soul_sand"),
  "block.end_stone": block("end_stone"),
  "block.obsidian": block("obsidian"),
  "block.purpur": block("purpur_block"),
  "block.chorus_plant": block("chorus_plant"),
  "block.chorus_flower": block("chorus_flower"),
  "block.end_rod": block("end_rod"),
};

export type AssetKey = string;

const texturePath = (name: string) => `assets/minecraft/textures/${name}.png`;

export function assetRequest(): string[] {
  return [...new Set(Object.values(GAME_ASSETS).flat())].map(texturePath);
}

export function pickAssetFiles<T>(files: Record<string, T>): Map<AssetKey, T> {
  const found = new Map<AssetKey, T>();
  for (const [key, names] of Object.entries(GAME_ASSETS)) {
    const name = names.find((candidate) => files[texturePath(candidate)]);
    if (name) found.set(key, files[texturePath(name)]);
  }

  return found;
}

export class GameAssets {
  private readonly images = new Map<AssetKey, Promise<PixelImage | null>>();

  constructor(
    readonly version: string,
    private readonly files: Map<AssetKey, Uint8Array>,
  ) {}

  has(key: AssetKey): boolean {
    return this.files.has(key);
  }

  image(key: AssetKey): Promise<PixelImage | null> {
    const known = this.images.get(key);
    if (known) return known;

    const bytes = this.files.get(key);
    const loading = bytes
      ? decodeToPixels(bytes).then((image) => image && firstFrame(image, key))
      : Promise.resolve(null);
    this.images.set(key, loading);

    return loading;
  }
}

export function firstFrame(image: PixelImage, key: AssetKey): PixelImage {
  const { width, height, data } = image;
  if (key.startsWith("glint.") || height <= width || height % width !== 0) {
    return image;
  }

  return { width, height: width, data: data.slice(0, width * width * 4) };
}

let ready: GameAssets | null = null;
let loading: Promise<GameAssets | null> | null = null;

export function readyGameAssets(): GameAssets | null {
  return ready;
}

export function loadGameAssets(): Promise<GameAssets | null> {
  loading ??= (async () => {
    const result = await api.other
      .gameTextures(assetRequest())
      .catch(ignoreFailure);
    const files = result ? pickAssetFiles(result.files) : new Map();
    ready =
      result && files.size > 0 ? new GameAssets(result.version, files) : null;
    if (!ready) loading = null;

    return ready;
  })();

  return loading;
}
