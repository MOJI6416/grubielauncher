import minecraftFontUrl from "@renderer/assets/fonts/minecraft.woff2";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import type { NameTagImage } from "./actor";

const FONT = "48px Minecraft";
const TAG_HEIGHT = 4;
const PADDING_X = 10;
const PADDING_Y = 5;

let fontLoading: Promise<void> | null = null;

export function loadMinecraftFont(): Promise<void> {
  fontLoading ??= (async () => {
    const face = new FontFace(
      "Minecraft",
      `url(${minecraftFontUrl}) format("woff2")`,
    );
    document.fonts.add(face);
    await face.load();
  })().catch(ignoreFailure);

  return fontLoading;
}

export async function drawNameTag(
  text: string,
  widest = Number.POSITIVE_INFINITY,
): Promise<NameTagImage | null> {
  await loadMinecraftFont();

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;

  context.font = FONT;
  const metrics = context.measureText(text);
  canvas.width = Math.ceil(
    metrics.actualBoundingBoxLeft +
      metrics.actualBoundingBoxRight +
      PADDING_X * 2,
  );
  canvas.height = Math.ceil(
    metrics.actualBoundingBoxAscent +
      metrics.actualBoundingBoxDescent +
      PADDING_Y * 2,
  );

  context.font = FONT;
  context.fillStyle = "rgba(0, 0, 0, 0.25)";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "white";
  context.fillText(
    text,
    PADDING_X + metrics.actualBoundingBoxLeft,
    PADDING_Y + metrics.actualBoundingBoxAscent,
  );

  const width = (canvas.width / canvas.height) * TAG_HEIGHT;
  const scale = Math.min(1, widest / width);

  return {
    image: context.getImageData(0, 0, canvas.width, canvas.height),
    width: width * scale,
    height: TAG_HEIGHT * scale,
  };
}
