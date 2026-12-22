import { useState, type DragEvent } from "react";
import { dropEdge, type DropAxis, type DropEdge } from "./drag";

const GAP_REACH = 16;

export interface DropSpot {
  group?: string;
  item?: string;
  edge?: DropEdge;
}

function nearestItem(zone: Element, x: number, y: number): HTMLElement | null {
  let nearest: HTMLElement | null = null;
  let reach = GAP_REACH;

  for (const node of zone.querySelectorAll<HTMLElement>("[data-drop-item]")) {
    const box = node.getBoundingClientRect();
    const distance = Math.hypot(
      Math.max(box.left - x, 0, x - box.right),
      Math.max(box.top - y, 0, y - box.bottom),
    );
    if (distance >= reach) continue;
    reach = distance;
    nearest = node;
  }

  return nearest;
}

function sameSpot(a: DropSpot | null, b: DropSpot | null): boolean {
  return a?.group === b?.group && a?.item === b?.item && a?.edge === b?.edge;
}

export function useDropSpot({
  drag,
  axis,
  accept,
  onDrop,
}: {
  drag: object | null;
  axis?: DropAxis;
  accept: (spot: DropSpot) => DropSpot | null;
  onDrop: (spot: DropSpot) => void;
}) {
  const [over, setOver] = useState<{ drag: object; spot: DropSpot } | null>(
    null,
  );
  const spot = drag !== null && over?.drag === drag ? over.spot : null;

  const spotAt = (event: DragEvent<HTMLElement>): DropSpot | null => {
    const { target, currentTarget } = event;
    if (!drag || !(target instanceof Element)) return null;
    if (!currentTarget.contains(target)) return null;

    const group = target.closest<HTMLElement>("[data-drop-group]");
    if (!axis || target.closest("[data-drop-whole]")) {
      return accept({ group: group?.dataset.dropGroup });
    }

    const item =
      target.closest<HTMLElement>("[data-drop-item]") ??
      nearestItem(currentTarget, event.clientX, event.clientY);
    return accept({
      group: (group ?? item?.closest<HTMLElement>("[data-drop-group]"))?.dataset
        .dropGroup,
      item: item?.dataset.dropItem,
      edge: item
        ? dropEdge(event, item.getBoundingClientRect(), axis)
        : undefined,
    });
  };

  return {
    spot,
    zone: {
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!drag) return;
        const next = spotAt(event);
        if (!sameSpot(next, spot)) setOver(next && { drag, spot: next });
        if (!next) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null))
          return;
        setOver(null);
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        const next = spotAt(event);
        setOver(null);
        if (!next) return;
        event.preventDefault();
        event.stopPropagation();
        onDrop(next);
      },
    },
  };
}
