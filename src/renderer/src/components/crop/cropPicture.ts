import { getLocalPathFromFileUrl } from "@renderer/utilities/exportVersion";
import type { Size } from "./cropGeometry";

const REDUCED_SIDE = 2048;

export interface CropPicture extends Size {
  image: HTMLImageElement;
  reduced: ImageBitmap | null;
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
    return {
      image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      reduced: await reduce(image),
    };
  } finally {
    if (blob) URL.revokeObjectURL(url);
  }
}
