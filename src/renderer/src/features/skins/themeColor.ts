import type { Vec3 } from "./engine/math";

export function themeColor(token: string): Vec3 {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return [255, 255, 255];

  const value = getComputedStyle(document.documentElement).getPropertyValue(
    token,
  );
  context.fillStyle = value.trim();
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;

  return [red, green, blue];
}
