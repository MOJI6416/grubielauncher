import type { Point } from "./cropGeometry";

export type CropKeyAction =
  | { type: "pan"; shift: Point }
  | { type: "zoom"; factor: number }
  | { type: "undo" }
  | { type: "redo" };

export interface CropKey {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

const ZOOM_STEP = 1.1;
const FINE_STEP = 1 / 64;
const COARSE_STEP = 1 / 8;

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

function letterOf({ key, code }: CropKey): string {
  return /^[a-z]$/i.test(key)
    ? key.toLowerCase()
    : code.replace(/^Key/, "").toLowerCase();
}

export function cropKeyAction(
  event: CropKey,
  frameSide: number,
): CropKeyAction | null {
  if (event.altKey) return null;

  if (event.ctrlKey || event.metaKey) {
    const letter = letterOf(event);
    if (letter === "y" && !event.shiftKey) return { type: "redo" };
    if (letter !== "z") return null;
    return { type: event.shiftKey ? "redo" : "undo" };
  }

  const direction = ARROWS[event.key];
  if (direction) {
    const step = frameSide * (event.shiftKey ? COARSE_STEP : FINE_STEP);
    return {
      type: "pan",
      shift: { x: direction.x * step, y: direction.y * step },
    };
  }

  if (event.key === "+" || event.key === "=") {
    return { type: "zoom", factor: ZOOM_STEP };
  }
  if (event.key === "-" || event.key === "_") {
    return { type: "zoom", factor: 1 / ZOOM_STEP };
  }
  return null;
}
