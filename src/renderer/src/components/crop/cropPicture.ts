import { getLocalPathFromFileUrl } from "@renderer/utilities/exportVersion";
import {
  type Rgb,
  backdropColor,
  blurredBackdrop,
  hasTransparency,
  looksLikePixelArt,
} from "./cropBackdrop";
import type { Size } from "./cropGeometry";

const REDUCED_SIDE = 2048;
const SAMPLE_SIDE = 64;
const BLUR_RADIUS = 5;

export interface CropPicture extends Size {
  image: HTMLImageElement;
  reduced: ImageBitmap | null;
  color: Rgb;
  blurred: HTMLCanvasElement;
  isTransparent: boolean;
  isPixelArt: boolean;
}

async function toBlob(source: string): Promise<Blob | null> {
  const path = source.startsWith("file://")
    ? getLocalPathFromFileUrl(source)
    : source;
  const buffer = await window.api.fs.readFileBuffer(path);
  return buffer ? new Blob([buffer]) : null;
}

async function decode(url: string): Promise<HTMLImageElement | null> {
  const image = new Image();
  if (/^https?:/i.test(url)) image.crossOrigin = "anonymous";
  image.src = url;
  try {
    await image.decode();
  } catch {
    return null;
  }
  return image.naturalWidth > 0 && image.naturalHeight > 0 ? image : null;
}

async function reduce(image: HTMLImageElement): Promise<ImageBitmap | null> {
  const longest = Math.max(image.naturalWidth, image.naturalHeight);
  if (longest <= REDUCED_SIDE) return null;
  const ratio = REDUCED_SIDE / longest;
  return createImageBitmap(image, {
    resizeWidth: Math.max(1, Math.round(image.naturalWidth * ratio)),
    resizeHeight: Math.max(1, Math.round(image.naturalHeight * ratio)),
    resizeQuality: "high",
  });
}

function inspect(
  image: HTMLImageElement,
  reduced: ImageBitmap | null,
): Pick<CropPicture, "color" | "blurred" | "isTransparent"> {
  const { naturalWidth, naturalHeight } = image;
  const ratio = Math.min(
    1,
    SAMPLE_SIDE / Math.max(naturalWidth, naturalHeight),
  );
  const blurred = document.createElement("canvas");
  blurred.width = Math.max(1, Math.round(naturalWidth * ratio));
  blurred.height = Math.max(1, Math.round(naturalHeight * ratio));
  const { width, height } = blurred;
  const context = blurred.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("canvas_unavailable");

  context.imageSmoothingQuality = "high";
  context.drawImage(reduced ?? image, 0, 0, width, height);
  const sample = context.getImageData(0, 0, width, height);
  const color = backdropColor(sample);
  const pixels = context.createImageData(width, height);
  pixels.data.set(blurredBackdrop(sample, color, BLUR_RADIUS).data);
  context.putImageData(pixels, 0, 0);
  return { color, blurred, isTransparent: hasTransparency(sample) };
}

export async function loadPicture(
  source: string | Blob,
): Promise<CropPicture | null> {
  const isUrl =
    typeof source === "string" && /^(https?:|data:|blob:)/i.test(source);
  const blob =
    typeof source !== "string" ? source : isUrl ? null : await toBlob(source);
  if (!blob && !isUrl) return null;

  const url = blob ? URL.createObjectURL(blob) : (source as string);
  try {
    const image = await decode(url);
    if (!image) return null;
    const reduced = await reduce(image);
    const { naturalWidth: width, naturalHeight: height } = image;
    return {
      image,
      width,
      height,
      reduced,
      isPixelArt: looksLikePixelArt(width, height),
      ...inspect(image, reduced),
    };
  } finally {
    if (blob) URL.revokeObjectURL(url);
  }
}
