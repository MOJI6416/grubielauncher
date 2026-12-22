export const STONE = [
  "#24232e",
  "#3b3a49",
  "#494855",
  "#585767",
  "#6e6e80",
  "#828292",
  "#9292a5",
  "#a3a3b5",
  "#bcbccc",
] as const;

export const VIOLET = [
  "#38256e",
  "#4a2fc0",
  "#6545e8",
  "#7c5cff",
  "#a48cff",
  "#d3c6ff",
] as const;

export type Material =
  | "stone"
  | "moss"
  | "copper"
  | "gold"
  | "diamond"
  | "ember"
  | "ice"
  | "obsidian";

type Ramp = readonly string[];

const RAMPS: Record<Exclude<Material, "stone">, Ramp> = {
  moss: ["#1c2a22", "#2c4434", "#38553f", "#46694b", "#5a825a", "#6d956a", "#80a77a", "#96b98c", "#b5d0a9"],
  copper: ["#3a1c17", "#5e2f25", "#7a3d2d", "#974d36", "#b96443", "#c97a55", "#d6906a", "#e3a884", "#f2c8ab"],
  gold: ["#452a0b", "#6f4612", "#8f5e18", "#b17a1f", "#d79b2c", "#e3b044", "#ecc460", "#f4d781", "#fcebb0"],
  diamond: ["#0f3440", "#185464", "#1f6d7d", "#2a8a9a", "#3fb0bd", "#5cc3cc", "#7bd4da", "#a0e4e7", "#d0f5f5"],
  ember: ["#1f1014", "#3a181b", "#4d1f1f", "#662a24", "#80382a", "#9a4a30", "#b56138", "#d17f45", "#f0ab63"],
  ice: ["#22405f", "#34608a", "#4378a5", "#5891be", "#7db2d8", "#95c3e2", "#aed3eb", "#c8e3f4", "#e8f5fc"],
  obsidian: ["#0d0a16", "#1a1429", "#231b37", "#2e2447", "#3e315d", "#4c3d70", "#5c4b85", "#715f9d", "#9584be"],
};

export const MATERIALS: readonly Material[] = [
  "stone",
  "moss",
  "copper",
  "gold",
  "diamond",
  "ember",
  "ice",
  "obsidian",
];

type Rgb = [number, number, number];

function parse(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

function mixRgb(from: Rgb, to: Rgb, t: number): Rgb {
  return [0, 1, 2].map((index) =>
    Math.round(from[index] + (to[index] - from[index]) * t),
  ) as Rgb;
}

const BLACK: Rgb = [12, 9, 24];
const WHITE: Rgb = [255, 255, 255];

function accentRamp(accent: string): Rgb[] {
  const base = parse(accent);
  return [
    mixRgb(base, BLACK, 0.66),
    mixRgb(base, BLACK, 0.42),
    mixRgb(base, BLACK, 0.18),
    base,
    mixRgb(base, WHITE, 0.32),
    mixRgb(base, WHITE, 0.68),
  ];
}

const code = ([r, g, b]: Rgb): number => (r << 16) | (g << 8) | b;

export function recolour(
  pixels: Uint8ClampedArray | Uint8Array,
  material: Material,
  accent: string | null,
): void {
  const swaps = new Map<number, Rgb>();
  if (material !== "stone") {
    STONE.forEach((tone, index) =>
      swaps.set(code(parse(tone)), parse(RAMPS[material][index])),
    );
  }
  if (accent && accent.toLowerCase() !== VIOLET[3]) {
    const ramp = accentRamp(accent);
    VIOLET.forEach((tone, index) => swaps.set(code(parse(tone)), ramp[index]));
  }
  if (swaps.size === 0) return;

  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] === 0) continue;
    const swap = swaps.get(
      (pixels[index] << 16) | (pixels[index + 1] << 8) | pixels[index + 2],
    );
    if (!swap) continue;
    pixels[index] = swap[0];
    pixels[index + 1] = swap[1];
    pixels[index + 2] = swap[2];
  }
}
