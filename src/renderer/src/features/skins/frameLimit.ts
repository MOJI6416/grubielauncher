import type { SkinViewer } from "skinview3d";

const FOCUSED_FRAME_MS = 12;
const BACKGROUND_FRAME_MS = 30;

type DrawLoop = {
  draw?: () => void;
  animationID: number | null;
};

export function frameBudget(focused: boolean): number {
  return focused ? FOCUSED_FRAME_MS : BACKGROUND_FRAME_MS;
}

export function limitFrames(viewer: SkinViewer): void {
  const loop = viewer as unknown as DrawLoop;
  const draw = loop.draw;
  if (typeof draw !== "function") return;

  let drawnAt = Number.NEGATIVE_INFINITY;

  loop.draw = () => {
    const now = performance.now();
    if (now - drawnAt < frameBudget(document.hasFocus())) {
      loop.animationID = requestAnimationFrame(() => loop.draw?.());
      return;
    }

    drawnAt = now;
    draw.call(viewer);
  };
}
