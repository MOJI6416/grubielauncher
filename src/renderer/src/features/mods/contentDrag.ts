import type { DragEvent } from "react";

export function isLinkDrag(event: DragEvent): boolean {
  const types = event.dataTransfer.types;
  return types.includes("text/uri-list") && !types.includes("Files");
}

export function readDraggedLink(event: DragEvent): string | null {
  const list = event.dataTransfer.getData("text/uri-list");
  const first = list
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith("#"));
  return first || event.dataTransfer.getData("text/plain").trim() || null;
}
