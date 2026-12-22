import {
  computeCapeScale,
  copyRegion,
  createPixelImage,
  isLegacySkinImage,
  upgradeLegacySkin,
  type PixelImage,
} from "../skinTexture";
import {
  LIMBS,
  faceRects,
  limbBox,
  outerBox,
  type FaceRect,
} from "./rig";

export interface Texture {
  width: number;
  height: number;
  pixels: Uint8Array;
  version: number;
  repeat: boolean;
  smooth: boolean;
}

export function createTexture(
  image: PixelImage,
  { repeat = false, smooth = false } = {},
): Texture {
  return {
    width: image.width,
    height: image.height,
    pixels: premultiply(image),
    version: 0,
    repeat,
    smooth,
  };
}

export function updateTexture(texture: Texture, image: PixelImage): void {
  texture.width = image.width;
  texture.height = image.height;
  texture.pixels = premultiply(image);
  texture.version += 1;
}

function premultiply({ data }: PixelImage): Uint8Array {
  const pixels = new Uint8Array(data.length);
  for (let at = 0; at < data.length; at += 4) {
    const alpha = data[at + 3];
    if (alpha === 255) {
      pixels[at] = data[at];
      pixels[at + 1] = data[at + 1];
      pixels[at + 2] = data[at + 2];
    } else {
      pixels[at] = Math.round((data[at] * alpha) / 255);
      pixels[at + 1] = Math.round((data[at + 1] * alpha) / 255);
      pixels[at + 2] = Math.round((data[at + 2] * alpha) / 255);
    }
    pixels[at + 3] = alpha;
  }

  return pixels;
}

const INNER_RECTS = LIMBS.flatMap((limb) =>
  faceRects(limbBox(limb, "classic")),
);

const OUTER_RECTS = LIMBS.flatMap((limb) =>
  faceRects(outerBox(limb, "classic")),
);

const HELM_RECTS = faceRects(outerBox("head", "classic"));

export const SKIN_BASE_SIZE = 64;

export interface PreparedSkin {
  image: PixelImage;
  scale: number;
}

export function clonePixels(image: PixelImage): PixelImage {
  return {
    width: image.width,
    height: image.height,
    data: new Uint8ClampedArray(image.data),
  };
}

function resizePixels(
  image: PixelImage,
  width: number,
  height: number,
): PixelImage {
  const out = createPixelImage(width, height);
  for (let y = 0; y < height; y += 1) {
    const sourceY = Math.floor((y * image.height) / height);
    for (let x = 0; x < width; x += 1) {
      const from =
        (sourceY * image.width + Math.floor((x * image.width) / width)) * 4;
      out.data.set(
        image.data.subarray(from, from + 4),
        (y * width + x) * 4,
      );
    }
  }

  return out;
}

function alignSkinSize(image: PixelImage): PixelImage {
  if (image.width % SKIN_BASE_SIZE === 0) return clonePixels(image);

  const width = Math.ceil(image.width / SKIN_BASE_SIZE) * SKIN_BASE_SIZE;

  return resizePixels(image, width, (width * image.height) / image.width);
}

function forRect(
  image: PixelImage,
  rect: FaceRect,
  scale: number,
  visit: (offset: number) => boolean | void,
): boolean {
  for (let y = rect.y * scale; y < (rect.y + rect.height) * scale; y += 1) {
    for (let x = rect.x * scale; x < (rect.x + rect.width) * scale; x += 1) {
      if (visit((y * image.width + x) * 4) === false) return false;
    }
  }

  return true;
}

function isOpaque(image: PixelImage, height: number): boolean {
  const end = image.width * height * 4;
  for (let at = 3; at < end; at += 4) {
    if (image.data[at] !== 255) return false;
  }

  return true;
}

export function prepareSkin(source: PixelImage): PreparedSkin | null {
  const legacy = isLegacySkinImage(source);
  if (!legacy && source.width !== source.height) return null;
  if (source.width <= 0) return null;

  const image = upgradeLegacySkin(alignSkinSize(source));
  const scale = image.width / SKIN_BASE_SIZE;

  if (isOpaque(image, legacy ? image.width / 2 : image.width)) {
    for (const rect of legacy ? HELM_RECTS : OUTER_RECTS) {
      forRect(image, rect, scale, (at) => {
        image.data.fill(0, at, at + 4);
      });
    }
  }

  for (const rect of INNER_RECTS) {
    forRect(image, rect, scale, (at) => {
      image.data[at + 3] = 255;
    });
  }

  return { image, scale };
}

export function hasTranslucentOuter({ image, scale }: PreparedSkin): boolean {
  return OUTER_RECTS.some(
    (rect) =>
      !forRect(image, rect, scale, (at) => {
        const alpha = image.data[at + 3];
        return alpha === 0 || alpha >= OPAQUE_ALPHA;
      }),
  );
}

export const OPAQUE_ALPHA = 250;

export function prepareCape(source: PixelImage): PreparedSkin | null {
  const ratio = computeCapeScale(source);
  if (ratio === null) return null;

  const scale = Math.max(1, Math.ceil(ratio));
  const aligned =
    ratio === scale
      ? source
      : resizePixels(
          source,
          Math.round((source.width * scale) / ratio),
          Math.round((source.height * scale) / ratio),
        );
  const image = createPixelImage(64 * scale, 32 * scale);
  copyRegion(aligned, image, {
    sx: 0,
    sy: 0,
    width: aligned.width,
    height: aligned.height,
    dx: 0,
    dy: 0,
  });

  return { image, scale };
}
