export interface ImageSize {
  width: number;
  height: number;
}

export const CHAT_IMAGE_MAX_HEIGHT = 224;
export const CHAT_IMAGE_FALLBACK: ImageSize = { width: 224, height: 224 };

const SIZE_PATTERN = /#(?:.*&)?size=(\d{1,5})x(\d{1,5})(?:&|$)/;
const STORAGE_KEY = "chat.imageSizes";
const REMEMBERED_LIMIT = 400;
const SAVE_DELAY_MS = 500;

let remembered: Map<string, ImageSize> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function isValid(size: ImageSize | null | undefined): size is ImageSize {
  return Boolean(
    size &&
      Number.isFinite(size.width) &&
      Number.isFinite(size.height) &&
      size.width >= 1 &&
      size.height >= 1,
  );
}

function plainUrl(url: string): string {
  const hash = url.indexOf("#");
  return hash === -1 ? url : url.slice(0, hash);
}

function loadRemembered(): Map<string, ImageSize> {
  if (remembered) return remembered;
  remembered = new Map();

  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (Array.isArray(stored)) {
      for (const [url, width, height] of stored) {
        const size = { width: Number(width), height: Number(height) };
        if (typeof url === "string" && isValid(size)) remembered.set(url, size);
      }
    }
  } catch {
    return remembered;
  }

  return remembered;
}

function saveRemembered() {
  saveTimer = null;
  if (!remembered) return;

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        [...remembered].map(([url, size]) => [url, size.width, size.height]),
      ),
    );
  } catch {
    return;
  }
}

export function withImageSize(url: string, size: ImageSize | null): string {
  if (!isValid(size) || url.includes("#")) return url;
  return `${url}#size=${Math.round(size.width)}x${Math.round(size.height)}`;
}

export function imageSizeFromUrl(url: string): ImageSize | null {
  const match = SIZE_PATTERN.exec(url);
  if (!match) return null;
  const size = { width: Number(match[1]), height: Number(match[2]) };
  return isValid(size) ? size : null;
}

export function knownImageSize(url: string): ImageSize | null {
  return imageSizeFromUrl(url) ?? loadRemembered().get(plainUrl(url)) ?? null;
}

export function rememberImageSize(url: string, size: ImageSize): void {
  if (!isValid(size)) return;

  const sizes = loadRemembered();
  const key = plainUrl(url);
  const known = sizes.get(key);
  if (known?.width === size.width && known.height === size.height) return;

  sizes.delete(key);
  sizes.set(key, size);
  while (sizes.size > REMEMBERED_LIMIT) {
    const oldest = sizes.keys().next().value;
    if (oldest === undefined) break;
    sizes.delete(oldest);
  }

  saveTimer ??= setTimeout(saveRemembered, SAVE_DELAY_MS);
}

export function fitChatImage(size: ImageSize): ImageSize {
  const scale = Math.min(1, CHAT_IMAGE_MAX_HEIGHT / size.height);
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}

export async function readImageFileSize(file: Blob): Promise<ImageSize | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return isValid(size) ? size : null;
  } catch {
    return null;
  }
}
