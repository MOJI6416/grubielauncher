import { useEffect, useState } from "react";
import {
  pictureCheck,
  type PictureCheck,
  type PictureSample,
  type ThemeBackdrop,
  type ThemeDefinition,
} from "@/shared/themes";
import { backdropUrl } from "./themesStore";

const WIDTH = 128;
const HEIGHT = 72;
const SCALE = WIDTH / 1280;
const FILL_BLUR = 40;
const EDGE = 0.02;

const samples = new Map<string, Promise<PictureSample | null>>();

function hex(data: Uint8ClampedArray, index: number): string {
  return `#${[0, 1, 2].map((offset) => data[index + offset].toString(16).padStart(2, "0")).join("")}`;
}

function draw(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  backdrop: ThemeBackdrop,
): void {
  const { naturalWidth: width, naturalHeight: height } = image;
  const cover = Math.max(WIDTH / width, HEIGHT / height);

  if (backdrop.fit === "contain") {
    context.filter = `blur(${FILL_BLUR * SCALE}px)`;
    context.drawImage(image, (WIDTH - width * cover) / 2, (HEIGHT - height * cover) / 2, width * cover, height * cover);
  }

  context.filter = backdrop.blur ? `blur(${backdrop.blur * SCALE}px)` : "none";
  if (backdrop.fit === "stretch") {
    context.drawImage(image, 0, 0, WIDTH, HEIGHT);
    return;
  }
  const scale = backdrop.fit === "contain" ? Math.min(WIDTH / width, HEIGHT / height) : cover;
  const drawnWidth = width * scale;
  const drawnHeight = height * scale;
  const x = backdrop.fit === "cover" ? ((WIDTH - drawnWidth) * backdrop.focusX) / 100 : (WIDTH - drawnWidth) / 2;
  const y = backdrop.fit === "cover" ? ((HEIGHT - drawnHeight) * backdrop.focusY) / 100 : (HEIGHT - drawnHeight) / 2;
  context.drawImage(image, x, y, drawnWidth, drawnHeight);
}

function measure(url: string, backdrop: ThemeBackdrop): Promise<PictureSample | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = WIDTH;
        canvas.height = HEIGHT;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return resolve(null);
        draw(context, image, backdrop);
        const { data } = context.getImageData(0, 0, WIDTH, HEIGHT);
        const pixels: { index: number; light: number }[] = [];
        for (let index = 0; index < data.length; index += 4) {
          pixels.push({ index, light: 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2] });
        }
        pixels.sort((a, b) => a.light - b.light);
        const edge = Math.floor(pixels.length * EDGE);
        resolve({
          darkest: hex(data, pixels[edge].index),
          brightest: hex(data, pixels[pixels.length - 1 - edge].index),
        });
      } catch {
        resolve(null);
      }
    };
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

export function samplePicture(url: string, backdrop: ThemeBackdrop): Promise<PictureSample | null> {
  const key = [url, backdrop.fit, backdrop.focusX, backdrop.focusY, backdrop.blur].join("|");
  let sample = samples.get(key);
  if (!sample) {
    sample = measure(url, backdrop);
    samples.set(key, sample);
  }
  return sample;
}

export function usePictureSample(backdrop: ThemeBackdrop | null, imageUrl?: string): PictureSample | null {
  const url = backdrop ? (imageUrl ?? (backdrop.path ? backdropUrl(backdrop.path) : "")) : "";
  const fit = backdrop?.fit;
  const focusX = backdrop?.focusX;
  const focusY = backdrop?.focusY;
  const blur = backdrop?.blur;
  const [sample, setSample] = useState<{ key: string; value: PictureSample | null } | null>(null);
  const key = [url, fit, focusX, focusY, blur].join("|");

  useEffect(() => {
    if (!url || !fit) return;
    let cancelled = false;
    void samplePicture(url, { path: "", dim: 0, panelOpacity: 100, fit, focusX: focusX ?? 50, focusY: focusY ?? 50, blur: blur ?? 0 }).then(
      (value) => {
        if (!cancelled) setSample({ key, value });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [url, fit, focusX, focusY, blur, key]);

  return sample?.key === key ? sample.value : null;
}

export function usePictureCheck(
  theme: ThemeDefinition,
  accent: string,
  imageUrl?: string,
): PictureCheck | null {
  const sample = usePictureSample(theme.backdrop, imageUrl);
  return sample ? pictureCheck(theme, accent, sample) : null;
}
