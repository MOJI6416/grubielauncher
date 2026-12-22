import { createPixelImage, type PixelImage } from "../skinTexture";

export type Paint = [number, number, number, number];

export function paintRect(
  image: PixelImage,
  x: number,
  y: number,
  width: number,
  height: number,
  color: Paint,
): void {
  for (let row = y; row < y + height; row += 1) {
    for (let column = x; column < x + width; column += 1) {
      image.data.set(color, (row * image.width + column) * 4);
    }
  }
}

export function blankSkin(scale = 1): PixelImage {
  return createPixelImage(64 * scale, 64 * scale);
}
