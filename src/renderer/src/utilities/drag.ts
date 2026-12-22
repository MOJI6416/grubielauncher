import type { DragEvent } from "react";

export const DRAG_TYPE = "application/x-grubie-drag";
export const NEW_GROUP_ID = ":new";

export type DropAxis = "x" | "y";
export type DropEdge = "top" | "bottom" | "left" | "right";

type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;

export function isFileDrag(event: DragEvent): boolean {
  return event.dataTransfer.types.includes("Files");
}

export function dropEdge(
  point: { clientX: number; clientY: number },
  box: Box,
  axis: DropAxis,
): DropEdge {
  return axis === "y"
    ? point.clientY < box.top + box.height / 2
      ? "top"
      : "bottom"
    : point.clientX < box.left + box.width / 2
      ? "left"
      : "right";
}

export function landingIndex(
  from: number,
  over: number,
  edge: DropEdge,
): number {
  const slot = edge === "bottom" || edge === "right" ? over + 1 : over;
  return from < slot ? slot - 1 : slot;
}

export function placeNextTo<T>(
  list: T[],
  item: T,
  target: T,
  edge: DropEdge,
): T[] | null {
  const from = list.indexOf(item);
  const over = list.indexOf(target);
  if (from === -1 || over === -1) return null;

  const to = landingIndex(from, over, edge);
  if (to === from) return null;

  const next = [...list];
  next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function startDrag(
  event: DragEvent<HTMLElement>,
  label: string,
  count = 1,
) {
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData(DRAG_TYPE, label);

  const ghost = document.createElement("div");
  ghost.className =
    "fixed -top-96 left-0 flex max-w-72 items-center gap-2 rounded-lg bg-primary px-3 py-1.5 text-body font-semibold text-primary-foreground";

  const title = document.createElement("span");
  title.className = "min-w-0 truncate";
  title.textContent = label;
  ghost.append(title);

  if (count > 1) {
    const badge = document.createElement("span");
    badge.className =
      "shrink-0 rounded-full bg-primary-foreground px-1.5 text-xs text-primary tabular-nums";
    badge.textContent = String(count);
    ghost.append(badge);
  }

  document.body.append(ghost);
  event.dataTransfer.setDragImage(ghost, 14, 14);
  requestAnimationFrame(() => ghost.remove());
}
