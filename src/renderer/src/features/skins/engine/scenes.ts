import { createPixelImage, type PixelImage } from "../skinTexture";
import type { GameAssets } from "./gameAssets";
import type { Vec3 } from "./math";
import { MeshBuilder, type Rgba } from "./mesh";
import { identityBones, type DrawItem, type Light, type Sky } from "./renderer";
import { BOX_FACES, facePoint, type BoxShape } from "./rig";
import { createTexture } from "./texture";
import type { Backdrop } from "./viewer";

export const SCENES = ["grass", "nether", "end"] as const;

export type SceneName = (typeof SCENES)[number];

export type DayTime = "day" | "night";

const BLOCK = 16;
const GROUND = -16;
const SCENE_RADIUS = 190;
const GRASS_TINT: Rgba = [145, 189, 89, 255];
const LEAF_TINT: Rgba = [90, 160, 50, 255];
const WHITE: Rgba = [255, 255, 255, 255];

type FaceTextures = { top: string; side: string; bottom: string };

interface BlockKind extends FaceTextures {
  seeThrough?: boolean;
  topTint?: Rgba;
  tint?: Rgba;
  size?: Vec3;
}

const even = (key: string): FaceTextures => ({
  top: key,
  side: key,
  bottom: key,
});

const BLOCKS = {
  grass: {
    top: "block.grass_top",
    side: "scene.grass_side",
    bottom: "block.dirt",
    topTint: GRASS_TINT,
  },
  dirt: even("block.dirt"),
  stone: even("block.stone"),
  log: {
    ...even("block.oak_log"),
    top: "block.oak_log_top",
    bottom: "block.oak_log_top",
  },
  leaves: { ...even("block.oak_leaves"), seeThrough: true, tint: LEAF_TINT },
  nylium: {
    top: "block.crimson_top",
    side: "block.crimson_side",
    bottom: "block.netherrack",
  },
  netherrack: even("block.netherrack"),
  magma: even("block.magma"),
  glowstone: even("block.glowstone"),
  soulSand: even("block.soul_sand"),
  endStone: even("block.end_stone"),
  obsidian: even("block.obsidian"),
  purpur: even("block.purpur"),
  chorus: { ...even("block.chorus_plant"), seeThrough: true, size: [8, 16, 8] },
  chorusFlower: {
    ...even("block.chorus_flower"),
    seeThrough: true,
    size: [14, 14, 14],
  },
} satisfies Record<string, BlockKind>;

type BlockName = keyof typeof BLOCKS;

interface Plant {
  texture: string;
  tint?: Rgba;
}

const PLANTS = {
  tallGrass: { texture: "block.short_grass", tint: GRASS_TINT },
  poppy: { texture: "block.poppy" },
  dandelion: { texture: "block.dandelion" },
  fungus: { texture: "block.crimson_fungus" },
  roots: { texture: "block.crimson_roots" },
  wart: { texture: "block.nether_wart" },
  endRod: { texture: "block.end_rod" },
} satisfies Record<string, Plant>;

type PlantName = keyof typeof PLANTS;

type Spot = [number, number, number];

export interface SceneLayout {
  blocks: { name: BlockName; at: Spot }[];
  plants: { name: PlantName; at: Spot }[];
}

function island(
  radius: number,
  layers: BlockName[],
  replaced: Record<string, BlockName> = {},
): SceneLayout["blocks"] {
  const blocks: SceneLayout["blocks"] = [];
  layers.forEach((name, depth) => {
    const reach = radius - depth * 0.85;
    for (let x = -radius; x <= radius; x += 1) {
      for (let z = -radius; z <= radius; z += 1) {
        if (Math.hypot(x, z) > reach + 0.35) continue;
        const at: Spot = [x, -1 - depth, z];
        blocks.push({ name: replaced[at.join()] ?? name, at });
      }
    }
  });

  return blocks;
}

function tree(x: number, z: number): SceneLayout["blocks"] {
  const blocks: SceneLayout["blocks"] = [];
  for (let y = 0; y < 5; y += 1) blocks.push({ name: "log", at: [x, y, z] });
  for (let y = 3; y < 7; y += 1) {
    const reach = y < 5 ? 2 : 1;
    for (let dx = -reach; dx <= reach; dx += 1) {
      for (let dz = -reach; dz <= reach; dz += 1) {
        const corner = Math.abs(dx) === reach && Math.abs(dz) === reach;
        if ((corner && y !== 3) || (dx === 0 && dz === 0 && y < 5)) continue;
        blocks.push({ name: "leaves", at: [x + dx, y, z + dz] });
      }
    }
  }

  return blocks;
}

function column(
  name: BlockName,
  x: number,
  z: number,
  height: number,
): SceneLayout["blocks"] {
  return Array.from({ length: height }, (_, y) => ({
    name,
    at: [x, y, z] as Spot,
  }));
}

export const SCENE_LAYOUTS: Record<SceneName, SceneLayout> = {
  grass: {
    blocks: [...island(4, ["grass", "dirt", "dirt", "stone"]), ...tree(-3, -3)],
    plants: [
      { name: "tallGrass", at: [1, 0, -1] },
      { name: "tallGrass", at: [-1, 0, 1] },
      { name: "tallGrass", at: [2, 0, 1] },
      { name: "tallGrass", at: [3, 0, -2] },
      { name: "tallGrass", at: [-3, 0, 1] },
      { name: "poppy", at: [2, 0, -1] },
      { name: "poppy", at: [-2, 0, 2] },
      { name: "dandelion", at: [1, 0, 2] },
      { name: "dandelion", at: [-1, 0, -2] },
      { name: "dandelion", at: [3, 0, 0] },
    ],
  },
  nether: {
    blocks: [
      ...island(4, ["nylium", "netherrack", "netherrack", "netherrack"], {
        "3,-1,1": "magma",
        "3,-1,2": "magma",
        "-3,-1,1": "soulSand",
        "-3,-1,2": "soulSand",
        "-2,-1,2": "soulSand",
      }),
      ...column("netherrack", -3, -2, 3),
      ...column("netherrack", -2, -3, 5),
      ...column("netherrack", -1, -3, 1),
      { name: "netherrack", at: [-3, 0, -1] },
      { name: "glowstone", at: [-2, 5, -3] },
      { name: "glowstone", at: [2, 0, -3] },
    ],
    plants: [
      { name: "fungus", at: [2, 0, -1] },
      { name: "fungus", at: [-1, 0, -2] },
      { name: "roots", at: [1, 0, 2] },
      { name: "roots", at: [3, 0, -1] },
      { name: "roots", at: [-2, 0, 0] },
      { name: "wart", at: [-3, 0, 1] },
      { name: "wart", at: [-2, 0, 2] },
    ],
  },
  end: {
    blocks: [
      ...island(4, ["endStone", "endStone", "endStone"]),
      ...column("obsidian", -3, -3, 6),
      ...column("obsidian", -2, -3, 6),
      ...column("obsidian", -3, -2, 6),
      ...column("obsidian", -2, -2, 6),
      ...column("chorus", 3, -1, 3),
      { name: "chorusFlower", at: [3, 3, -1] },
      ...column("chorus", 1, -3, 2),
      { name: "chorusFlower", at: [1, 2, -3] },
      { name: "purpur", at: [-3, 0, 1] },
    ],
    plants: [{ name: "endRod", at: [-3, 1, 1] }],
  },
};

const colour = (red: number, green: number, blue: number): Vec3 => [
  red / 255,
  green / 255,
  blue / 255,
];

const NO_DISC = {
  disc: [0, 0, 0] as Vec3,
  discDirection: [0, 1, 0] as Vec3,
  discSize: 0,
};

export function sceneSky(scene: SceneName, time: DayTime): Sky {
  if (scene === "nether") {
    return {
      zenith: colour(38, 8, 8),
      horizon: colour(96, 22, 16),
      ground: colour(58, 14, 10),
      stars: 0,
      ...NO_DISC,
    };
  }
  if (scene === "end") {
    return {
      zenith: colour(16, 10, 26),
      horizon: colour(38, 26, 52),
      ground: colour(12, 8, 18),
      stars: 0.35,
      ...NO_DISC,
    };
  }

  return time === "day"
    ? {
        zenith: colour(98, 148, 244),
        horizon: colour(186, 212, 252),
        ground: colour(150, 186, 236),
        disc: colour(255, 250, 220),
        discDirection: [-0.42, 0.42, -0.8],
        discSize: 0.075,
        stars: 0,
      }
    : {
        zenith: colour(8, 10, 24),
        horizon: colour(26, 34, 66),
        ground: colour(10, 13, 28),
        disc: colour(226, 232, 244),
        discDirection: [-0.42, 0.42, -0.8],
        discSize: 0.055,
        stars: 0.9,
      };
}

export function sceneLight(scene: SceneName, time: DayTime): Light {
  if (scene === "nether") {
    return {
      ambientUp: [0.74, 0.58, 0.54],
      ambientDown: [0.86, 0.5, 0.36],
      sun: [0.34, 0.2, 0.14],
      sunDirection: [0.5, 0.25, 0.8],
    };
  }
  if (scene === "end") {
    return {
      ambientUp: [0.72, 0.66, 0.82],
      ambientDown: [0.5, 0.46, 0.6],
      sun: [0.26, 0.22, 0.32],
      sunDirection: [-0.3, 0.7, 0.65],
    };
  }

  return time === "day"
    ? {
        ambientUp: [0.82, 0.83, 0.86],
        ambientDown: [0.58, 0.58, 0.6],
        sun: [0.34, 0.32, 0.26],
        sunDirection: [-0.45, 0.6, 0.66],
      }
    : {
        ambientUp: [0.4, 0.44, 0.62],
        ambientDown: [0.26, 0.29, 0.44],
        sun: [0.2, 0.22, 0.32],
        sunDirection: [-0.4, 0.62, 0.68],
      };
}

export function overlayTinted(
  base: PixelImage,
  overlay: PixelImage | null,
  tint: Rgba,
): PixelImage {
  const out = createPixelImage(base.width, base.height);
  out.data.set(base.data);
  if (!overlay || overlay.width !== base.width) return out;

  for (let at = 0; at < out.data.length; at += 4) {
    const alpha = (overlay.data[at + 3] ?? 0) / 255;
    if (alpha === 0) continue;
    for (let channel = 0; channel < 3; channel += 1) {
      const top = (overlay.data[at + channel] * tint[channel]) / 255;
      out.data[at + channel] =
        top * alpha + out.data[at + channel] * (1 - alpha);
    }
    out.data[at + 3] = 255;
  }

  return out;
}

class SceneBuilder {
  private readonly builders = new Map<string, MeshBuilder>();

  constructor(private readonly images: Map<string, PixelImage>) {}

  private builder(texture: string): MeshBuilder | null {
    if (!this.images.has(texture)) return null;
    let builder = this.builders.get(texture);
    if (!builder) {
      builder = new MeshBuilder();
      this.builders.set(texture, builder);
    }

    return builder;
  }

  block(kind: BlockKind, at: Spot, hidden: (direction: Vec3) => boolean): void {
    const size = kind.size ?? [BLOCK, BLOCK, BLOCK];
    const shape: BoxShape = {
      bone: "root",
      center: [
        at[0] * BLOCK,
        GROUND + at[1] * BLOCK + size[1] / 2,
        at[2] * BLOCK,
      ],
      size,
      texels: size,
      uv: [0, 0],
    };
    for (const face of BOX_FACES) {
      if (hidden(face.normal)) continue;
      const up = face.normal[1];
      const texture = up > 0 ? kind.top : up < 0 ? kind.bottom : kind.side;
      const builder = this.builder(texture);
      const image = this.images.get(texture);
      if (!builder || !image) continue;

      const across =
        up === 0 ? (face.normal[0] !== 0 ? size[2] : size[0]) : size[0];
      const downward = up === 0 ? size[1] : size[2];
      const unit = image.width / BLOCK;
      const x0 = ((BLOCK - across) / 2) * unit;
      const y0 = (BLOCK - downward) * unit * (up === 0 ? 1 : 0.5);
      const x1 = x0 + across * unit;
      const y1 = y0 + downward * unit;
      builder.quad({
        bone: "root",
        corners: [
          facePoint(shape, face, 0, 0),
          facePoint(shape, face, 1, 0),
          facePoint(shape, face, 1, 1),
          facePoint(shape, face, 0, 1),
        ],
        normal: face.normal,
        uv: [x0, y0, x1, y1],
        bounds: { x0, y0, x1, y1 },
        color: up > 0 ? (kind.topTint ?? kind.tint) : kind.tint,
        flip: face.mirrored,
      });
    }
  }

  plant({ texture, tint }: Plant, at: Spot): void {
    const builder = this.builder(texture);
    const image = this.images.get(texture);
    if (!builder || !image) return;

    const reach = BLOCK * 0.36;
    const x = at[0] * BLOCK;
    const z = at[2] * BLOCK;
    const low = GROUND + at[1] * BLOCK;
    const high = low + BLOCK;
    const bounds = { x0: 0, y0: 0, x1: image.width, y1: image.height };
    for (const [dx, dz] of [
      [1, 1],
      [-1, -1],
      [1, -1],
      [-1, 1],
    ]) {
      builder.quad({
        bone: "root",
        corners: [
          [x - reach * dx, high, z - reach * dz],
          [x + reach * dx, high, z + reach * dz],
          [x + reach * dx, low, z + reach * dz],
          [x - reach * dx, low, z - reach * dz],
        ],
        normal: [0, 1, 0],
        uv: [0, 0, image.width, image.height],
        bounds,
        color: tint ?? WHITE,
      });
    }
  }

  items(): DrawItem[] {
    const items: DrawItem[] = [];
    for (const [texture, builder] of this.builders) {
      const mesh = builder.build();
      const image = this.images.get(texture);
      if (mesh && image) items.push({ mesh, texture: createTexture(image) });
    }

    return items;
  }
}

function sceneTextures(layout: SceneLayout): string[] {
  const names = new Set<string>();
  for (const { name } of layout.blocks) {
    const { top, side, bottom } = BLOCKS[name];
    names.add(top).add(side).add(bottom);
  }
  for (const { name } of layout.plants) names.add(PLANTS[name].texture);

  return [...names];
}

const SHADOW_SIZE = 32;

export function shadowImage(): PixelImage {
  const image = createPixelImage(SHADOW_SIZE, SHADOW_SIZE);
  for (let y = 0; y < SHADOW_SIZE; y += 1) {
    for (let x = 0; x < SHADOW_SIZE; x += 1) {
      const distance =
        Math.hypot(x + 0.5 - SHADOW_SIZE / 2, y + 0.5 - SHADOW_SIZE / 2) /
        (SHADOW_SIZE / 2);
      image.data[(y * SHADOW_SIZE + x) * 4 + 3] =
        Math.max(0, 1 - distance) ** 0.8 * 130;
    }
  }

  return image;
}

function shadowItem(spots: Vec3[]): DrawItem | null {
  const builder = new MeshBuilder();
  builder.beginPart("root", [0, -SCENE_RADIUS * 4, 0]);
  const reach = 9;
  const level = GROUND + 0.06;
  for (const [x, , z] of spots) {
    builder.quad({
      bone: "root",
      corners: [
        [x - reach, level, z - reach],
        [x + reach, level, z - reach],
        [x + reach, level, z + reach],
        [x - reach, level, z + reach],
      ],
      normal: [0, 1, 0],
      uv: [0, 0, SHADOW_SIZE, SHADOW_SIZE],
      bounds: { x0: 0, y0: 0, x1: SHADOW_SIZE, y1: SHADOW_SIZE },
    });
  }
  const mesh = builder.build();

  return (
    mesh && {
      mesh,
      texture: createTexture(shadowImage(), { smooth: true }),
      blended: true,
      unlit: true,
    }
  );
}

export async function buildScene(
  assets: GameAssets,
  scene: SceneName,
  time: DayTime,
  spots: Vec3[],
): Promise<Backdrop> {
  const layout = SCENE_LAYOUTS[scene];
  const images = new Map<string, PixelImage>();
  await Promise.all(
    sceneTextures(layout).map(async (name) => {
      if (name === "scene.grass_side") {
        const side = await assets.image("block.grass_side");
        const overlay = await assets.image("block.grass_overlay");
        if (side) images.set(name, overlayTinted(side, overlay, GRASS_TINT));
        return;
      }
      const image = await assets.image(name);
      if (image) images.set(name, image);
    }),
  );

  const solid = new Map<string, BlockKind>(
    layout.blocks.map(({ name, at }) => [at.join(), BLOCKS[name]]),
  );
  const builder = new SceneBuilder(images);
  for (const { name, at } of layout.blocks) {
    builder.block(BLOCKS[name], at, (direction) => {
      const next = solid.get(
        at.map((value, axis) => value + direction[axis]).join(),
      );
      return next !== undefined && !next.seeThrough;
    });
  }
  for (const { name, at } of layout.plants) builder.plant(PLANTS[name], at);

  const shadow = shadowItem(spots);
  return {
    groups: [
      {
        bones: identityBones(),
        items: [...builder.items(), ...(shadow ? [shadow] : [])],
      },
    ],
    sky: sceneSky(scene, time),
    light: sceneLight(scene, time),
    background: null,
    ground: GROUND,
    radius: SCENE_RADIUS,
  };
}
