import type { PixelImage } from "../skinTexture";
import type { Gear } from "./actor";
import { eachRectangle, eachRun } from "./cells";
import type { GameAssets } from "./gameAssets";
import {
  chain,
  rotation,
  scaling,
  translation,
  type Mat4,
  type Vec3,
} from "./math";
import { MeshBuilder, addBox, type Mesh, type Rgba } from "./mesh";
import type { DrawItem } from "./renderer";
import { inflateBox, limbBox, type BoxShape, type LimbName } from "./rig";
import { createTexture, type Texture } from "./texture";

export const HAND_ITEMS = [
  "netherite_sword",
  "diamond_sword",
  "netherite_axe",
  "diamond_axe",
  "diamond_pickaxe",
  "bow",
  "fishing_rod",
  "torch",
  "shield",
  "golden_apple",
  "totem",
] as const;

export type HandItem = (typeof HAND_ITEMS)[number];

export const ARMOR_MATERIALS = [
  "netherite",
  "diamond",
  "gold",
  "iron",
  "chainmail",
  "leather",
] as const;

export type ArmorMaterial = (typeof ARMOR_MATERIALS)[number];

export const ARMOR_PIECES = ["helmet", "chest", "legs", "boots"] as const;

export type ArmorPiece = (typeof ARMOR_PIECES)[number];

export interface Outfit {
  right: HandItem | null;
  left: HandItem | null;
  armor: ArmorMaterial | null;
  pieces: ArmorPiece[];
  enchanted: boolean;
}

export const EMPTY_OUTFIT: Outfit = {
  right: null,
  left: null,
  armor: null,
  pieces: [...ARMOR_PIECES],
  enchanted: false,
};

export type Hand = "right" | "left";

const DEGREES = Math.PI / 180;
const ALPHA_CUTOFF = 128;
const ARMOR_INFLATE = 1;
const LEGGINGS_INFLATE = 0.5;
const HAT_EXTRA = 0.5;
const LEG_SHRINK = 0.1;
const ITEM_HALF_WIDTH = 13.5;
const SHIELD_HALF_WIDTH = 15.5;
export const LEATHER_TINT: Rgba = [160, 101, 64, 255];

interface Display {
  rotate: Vec3;
  move: Vec3;
  scale: number;
}

const HANDHELD: Display = {
  rotate: [0, -90, 55],
  move: [0, 4, 0.5],
  scale: 0.85,
};
const HANDHELD_ROD: Display = {
  rotate: [0, 90, 55],
  move: [0, 4, 2.5],
  scale: 0.85,
};
const UPRIGHT: Display = {
  rotate: [90, 0, 0],
  move: [0, 1.5, 2.5],
  scale: 0.6,
};
const TORCH: Display = { rotate: [40, 0, 0], move: [0, 5, 4.5], scale: 0.85 };

const DISPLAYS: Record<HandItem, Record<Hand, Display>> = {
  netherite_sword: { right: HANDHELD, left: HANDHELD },
  diamond_sword: { right: HANDHELD, left: HANDHELD },
  netherite_axe: { right: HANDHELD, left: HANDHELD },
  diamond_axe: { right: HANDHELD, left: HANDHELD },
  diamond_pickaxe: { right: HANDHELD, left: HANDHELD },
  fishing_rod: { right: HANDHELD_ROD, left: HANDHELD_ROD },
  bow: {
    right: { rotate: [-80, 260, -40], move: [-1, -2, 2.5], scale: 0.9 },
    left: { rotate: [-80, 280, -40], move: [1, -2, 2.5], scale: 0.9 },
  },
  shield: {
    right: { rotate: [0, 90, 0], move: [10, 6, -4], scale: 1 },
    left: { rotate: [0, -90, 0], move: [-10, 6, 12], scale: 1 },
  },
  torch: { right: TORCH, left: TORCH },
  golden_apple: { right: UPRIGHT, left: UPRIGHT },
  totem: { right: UPRIGHT, left: UPRIGHT },
};

export function handTransform(item: HandItem, hand: Hand): Mat4 {
  const { rotate, move, scale } = DISPLAYS[item][hand];
  const side = hand === "right" ? 1 : -1;

  return chain(
    scaling(16, -16, -16),
    rotation(-Math.PI / 2, 0, 0),
    rotation(0, Math.PI, 0),
    translation(side / 16, 0.125, -0.625),
    translation(move[0] / 16, move[1] / 16, move[2] / 16),
    rotation(rotate[0] * DEGREES, rotate[1] * DEGREES, rotate[2] * DEGREES),
    scaling(scale, scale, scale),
    translation(-0.5, -0.5, -0.5),
    scaling(1 / 16, 1 / 16, 1 / 16),
  );
}

export function buildSprite(
  image: PixelImage,
  hand: Hand,
  transform: Mat4,
): Mesh | null {
  const { width: columns, height: rows, data } = image;
  const builder = new MeshBuilder();
  const bone = hand === "right" ? "rightArm" : "leftArm";
  const unit = 16 / columns;
  const solid = (column: number, row: number) =>
    column >= 0 &&
    row >= 0 &&
    column < columns &&
    row < rows &&
    data[(row * columns + column) * 4 + 3] >= ALPHA_CUTOFF;
  const point = (column: number, row: number, front: boolean): Vec3 => [
    column * unit,
    16 - row * unit,
    front ? 8.5 : 7.5,
  ];

  builder.transform = transform;
  eachRectangle(columns, rows, solid, (column, row, width, height) => {
    const right = column + width;
    const bottom = row + height;
    const bounds = { x0: column, y0: row, x1: right, y1: bottom };
    builder.quad({
      bone,
      corners: [
        point(column, row, true),
        point(right, row, true),
        point(right, bottom, true),
        point(column, bottom, true),
      ],
      normal: [0, 0, 1],
      uv: [column, row, right, bottom],
      bounds,
    });
    builder.quad({
      bone,
      corners: [
        point(right, row, false),
        point(column, row, false),
        point(column, bottom, false),
        point(right, bottom, false),
      ],
      normal: [0, 0, -1],
      uv: [right, row, column, bottom],
      bounds,
    });
  });

  for (let row = 0; row < rows; row += 1) {
    for (const up of [true, false]) {
      eachRun(
        columns,
        (column) =>
          solid(column, row) && !solid(column, up ? row - 1 : row + 1),
        (from, to) => {
          const edge = up ? row : row + 1;
          builder.quad({
            bone,
            corners: [
              point(from, edge, !up),
              point(to, edge, !up),
              point(to, edge, up),
              point(from, edge, up),
            ],
            normal: [0, up ? 1 : -1, 0],
            uv: [from, row + 0.5, to, row + 0.5],
            bounds: { x0: from, y0: row, x1: to, y1: row + 1 },
          });
        },
      );
    }
  }
  for (let column = 0; column < columns; column += 1) {
    for (const toRight of [true, false]) {
      eachRun(
        rows,
        (row) =>
          solid(column, row) && !solid(toRight ? column + 1 : column - 1, row),
        (from, to) => {
          const edge = toRight ? column + 1 : column;
          builder.quad({
            bone,
            corners: [
              point(edge, from, toRight),
              point(edge, from, !toRight),
              point(edge, to, !toRight),
              point(edge, to, toRight),
            ],
            normal: [toRight ? 1 : -1, 0, 0],
            uv: [column + 0.5, from, column + 0.5, to],
            bounds: { x0: column, y0: from, x1: column + 1, y1: to },
          });
        },
      );
    }
  }

  return builder.build();
}

const SHIELD_BOXES: Omit<BoxShape, "bone">[] = [
  { center: [0, 0, 1.5], size: [12, 22, 1], texels: [12, 22, 1], uv: [0, 0] },
  { center: [0, 0, -2], size: [2, 6, 6], texels: [2, 6, 6], uv: [26, 0] },
];

function buildShield(image: PixelImage, hand: Hand): Mesh | null {
  const builder = new MeshBuilder();
  const bone = hand === "right" ? "rightArm" : "leftArm";
  builder.transform = handTransform("shield", hand);
  for (const shape of SHIELD_BOXES) {
    addBox(builder, { ...shape, bone }, { scale: image.width / 64 });
  }

  return builder.build();
}

const PIECE_LIMBS: Record<ArmorPiece, LimbName[]> = {
  helmet: ["head"],
  chest: ["body", "rightArm", "leftArm"],
  legs: ["body", "rightLeg", "leftLeg"],
  boots: ["rightLeg", "leftLeg"],
};

const LEFT_SOURCES: Partial<Record<LimbName, LimbName>> = {
  leftArm: "rightArm",
  leftLeg: "rightLeg",
};

export function armorBoxes(piece: ArmorPiece): BoxShape[] {
  const inflate = piece === "legs" ? LEGGINGS_INFLATE : ARMOR_INFLATE;
  const boxes = PIECE_LIMBS[piece].map((limb): BoxShape => {
    const source = LEFT_SOURCES[limb];
    const shape = limbBox(limb, "classic");
    const amount = limb.endsWith("Leg") ? inflate - LEG_SHRINK : inflate;

    return {
      ...inflateBox(shape, amount),
      uv: limbBox(source ?? limb, "classic").uv,
      mirror: source !== undefined,
    };
  });
  if (piece !== "helmet") return boxes;

  return [
    ...boxes,
    {
      ...inflateBox(limbBox("head", "classic"), ARMOR_INFLATE + HAT_EXTRA),
      uv: [32, 0],
    },
  ];
}

export function buildArmor(
  pieces: ArmorPiece[],
  scale: number,
  color?: Rgba,
): Mesh | null {
  const builder = new MeshBuilder();
  for (const piece of pieces) {
    for (const shape of armorBoxes(piece)) {
      addBox(builder, shape, { scale, sides: "both", color });
    }
  }

  return builder.build();
}

interface GlintTextures {
  armor: Texture | null;
  item: Texture | null;
}

const GLINT_ARMOR_SCALE = 0.16 / 64;
const GLINT_ITEM_SCALE = 0.125 / 16;
const GLINT_ARMOR_STRENGTH = 0.9;
const GLINT_ITEM_STRENGTH = 0.6;

function shine(
  texture: Texture | null,
  scale: number,
  strength: number,
): Pick<DrawItem, "glint"> {
  return texture ? { glint: { texture, scale, shift: [0, 0], strength } } : {};
}

async function handItems(
  assets: GameAssets,
  outfit: Outfit,
  glint: GlintTextures,
): Promise<DrawItem[]> {
  const items: DrawItem[] = [];
  for (const hand of ["right", "left"] as const) {
    const item = outfit[hand];
    const image = item && (await assets.image(`item.${item}`));
    if (!item || !image) continue;

    const mesh =
      item === "shield"
        ? buildShield(image, hand)
        : buildSprite(image, hand, handTransform(item, hand));
    if (!mesh) continue;
    items.push({
      mesh,
      texture: createTexture(image),
      ...shine(
        item === "torch" ? null : glint.item,
        (GLINT_ITEM_SCALE * 16) / image.width,
        GLINT_ITEM_STRENGTH,
      ),
    });
  }

  return items;
}

async function armorItems(
  assets: GameAssets,
  outfit: Outfit,
  glint: GlintTextures,
): Promise<DrawItem[]> {
  const { armor, pieces } = outfit;
  if (!armor) return [];

  const items: DrawItem[] = [];
  const parts: ["outer" | "inner", ArmorPiece[]][] = [
    ["inner", pieces.filter((piece) => piece === "legs")],
    ["outer", pieces.filter((piece) => piece !== "legs")],
  ];
  for (const [layer, worn] of parts) {
    if (worn.length === 0) continue;
    const sheets: [string, Rgba | undefined][] =
      armor === "leather"
        ? [
            ["leather", LEATHER_TINT],
            ["leather_overlay", undefined],
          ]
        : [[armor, undefined]];
    for (const [index, [sheet, tint]] of sheets.entries()) {
      const image = await assets.image(`armor.${sheet}.${layer}`);
      if (!image) continue;

      const mesh = buildArmor(worn, image.width / 64, tint);
      if (!mesh) continue;
      items.push({
        mesh,
        texture: createTexture(image),
        raise: index * 0.5,
        ...shine(
          index === 0 ? glint.armor : null,
          (GLINT_ARMOR_SCALE * 64) / image.width,
          GLINT_ARMOR_STRENGTH,
        ),
      });
    }
  }

  return items;
}

export function isBareOutfit(outfit: Outfit): boolean {
  return !outfit.right && !outfit.left && !outfit.armor;
}

function outfitHalfWidth({ right, left }: Outfit): number {
  if (right === "shield" || left === "shield") return SHIELD_HALF_WIDTH;

  return right || left ? ITEM_HALF_WIDTH : 0;
}

export async function buildGear(
  assets: GameAssets,
  outfit: Outfit,
): Promise<Gear> {
  const read = async (key: string) => {
    const image = outfit.enchanted ? await assets.image(key) : null;
    return image && createTexture(image, { repeat: true, smooth: true });
  };
  const glint = {
    armor: await read("glint.armor"),
    item: await read("glint.item"),
  };

  return {
    items: [
      ...(await armorItems(assets, outfit, glint)),
      ...(await handItems(assets, outfit, glint)),
    ],
    halfWidth: outfitHalfWidth(outfit),
    load: {
      right: outfit.right !== null,
      left: outfit.left !== null,
      chestplate: outfit.armor !== null && outfit.pieces.includes("chest"),
    },
  };
}

export function hasArmorTexture(
  assets: GameAssets,
  material: ArmorMaterial,
): boolean {
  return assets.has(`armor.${material}.outer`);
}

export function hasItemTexture(assets: GameAssets, item: HandItem): boolean {
  return assets.has(`item.${item}`);
}
