import { useState, type DragEvent } from "react";
import { isFileDrag } from "./drag";
import { useDragEnd } from "./useDragEnd";

export type DropEffect = "copy" | "link" | "none";

export function useDropZone({
  accept,
  onDrop,
}: {
  accept: (event: DragEvent<HTMLElement>) => DropEffect | null;
  onDrop: (event: DragEvent<HTMLElement>) => void;
}) {
  const [over, setOver] = useState<DropEffect | null>(null);
  useDragEnd(over !== null, () => setOver(null));

  const claim = (event: DragEvent<HTMLElement>): DropEffect | null => {
    const effect = event.defaultPrevented ? null : accept(event);
    if (effect === null) return null;
    event.preventDefault();
    event.dataTransfer.dropEffect = effect;
    return effect;
  };
  const track = (event: DragEvent<HTMLElement>) => {
    const effect = claim(event);
    if (effect !== null && effect !== over) setOver(effect);
  };

  return {
    over,
    zone: {
      onDragEnter: track,
      onDragOver: track,
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null))
          return;
        setOver(null);
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        setOver(null);
        if (claim(event) !== null) onDrop(event);
      },
    },
  };
}

export function useFileDrop({
  enabled = true,
  blocked = false,
  onFiles,
}: {
  enabled?: boolean;
  blocked?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const { over, zone } = useDropZone({
    accept: (event) =>
      enabled && isFileDrag(event) ? (blocked ? "none" : "copy") : null,
    onDrop: (event) => onFiles([...event.dataTransfer.files]),
  });

  return {
    isOver: enabled && over !== null,
    zone: { ...zone, "data-file-drop-zone": enabled ? "" : undefined },
  };
}
