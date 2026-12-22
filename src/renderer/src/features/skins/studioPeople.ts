export const MAX_PEOPLE = 5;

const SPACING = 17;
const DEPTH_STEP = 4;
const TAG_GAP = 1.5;

export interface Place {
  x: number;
  z: number;
}

export function groupPlaces(count: number): Place[] {
  const middle = (count - 1) / 2;

  return Array.from({ length: count }, (_, index) => {
    const from = index - middle;

    return { x: from * SPACING, z: -Math.abs(from) * DEPTH_STEP };
  });
}

export function groupTagWidth(count: number): number | undefined {
  return count > 1 ? SPACING - TAG_GAP : undefined;
}

export function groupSpread(count: number): number {
  return ((count - 1) / 2) * SPACING;
}

export const PHOTO_FORMATS = ["square", "tall", "wide"] as const;

export type PhotoFormat = (typeof PHOTO_FORMATS)[number];

const ASPECTS: Record<PhotoFormat, number> = {
  square: 1,
  tall: 3 / 4,
  wide: 16 / 9,
};

export const PHOTO_SIZES = [1080, 2160, 3840] as const;
export const CLIP_SIZES = [480, 720] as const;

export function photoSize(
  format: PhotoFormat,
  longEdge: number,
): { width: number; height: number } {
  const aspect = ASPECTS[format];
  const even = (value: number) => Math.round(value / 2) * 2;

  return aspect >= 1
    ? { width: longEdge, height: even(longEdge / aspect) }
    : { width: even(longEdge * aspect), height: longEdge };
}

export function fitBox(
  format: PhotoFormat,
  width: number,
  height: number,
): { width: number; height: number } {
  const aspect = ASPECTS[format];
  const fitted = Math.min(width, height * aspect);

  return {
    width: Math.max(1, Math.floor(fitted)),
    height: Math.max(1, Math.floor(fitted / aspect)),
  };
}
