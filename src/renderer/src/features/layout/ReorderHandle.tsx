import { useLayoutEffect, useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { GripVertical } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import {
  placeNextTo,
  startDrag,
  type DropEdge,
} from "@renderer/utilities/drag";
import { useDragEnd } from "@renderer/utilities/useDragEnd";
import { useDropSpot } from "@renderer/utilities/useDropSpot";
import { orderedNav, placeNav, type NavSlot } from "./layout";
import { moveNavSlot, updateLayout, useLayout } from "./useLayout";

export interface NavDragProps {
  draggable: boolean;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  "data-drop-item": NavSlot;
  "data-drop-edge": DropEdge | undefined;
  "data-dragged": true | undefined;
}

export function useNavDrag() {
  const layout = useLayout();
  const [drag, setDrag] = useState<{ slot: NavSlot } | null>(null);

  useDragEnd(drag !== null, () => setDrag(null));
  const { spot, zone } = useDropSpot({
    drag,
    axis: "y",
    accept: ({ item, edge }) =>
      drag &&
      edge &&
      placeNextTo(orderedNav(layout), drag.slot, item as NavSlot, edge)
        ? { item, edge }
        : null,
    onDrop: ({ item, edge }) => {
      setDrag(null);
      if (!drag || !edge) return;
      updateLayout((current) =>
        placeNav(current, drag.slot, item as NavSlot, edge),
      );
    },
  });

  const itemProps = (slot: NavSlot, label: string): NavDragProps => ({
    draggable: true,
    onDragStart: (event) => {
      startDrag(event, label);
      setDrag({ slot });
    },
    "data-drop-item": slot,
    "data-drop-edge": spot?.item === slot ? spot.edge : undefined,
    "data-dragged": drag?.slot === slot || undefined,
  });

  return { zone, itemProps };
}

export function ReorderHandle({
  slot,
  label,
  index,
  count,
  className,
}: {
  slot: NavSlot;
  label: string;
  index: number;
  count: number;
  className?: string;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLButtonElement>(null);
  const moved = useRef(false);
  const text = t("layout.reorder", { name: label });

  useLayoutEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    ref.current?.focus();
  }, [index]);

  return (
    <Hint content={text} side="right">
      <button
        ref={ref}
        type="button"
        aria-label={text}
        onKeyDown={(event) => {
          const delta = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
          if (!delta) return;
          event.preventDefault();
          event.stopPropagation();
          const target = index + delta;
          if (target < 0 || target >= count) return;
          moved.current = true;
          moveNavSlot(slot, delta);
        }}
        className={cn(
          "flex size-6 shrink-0 cursor-grab items-center justify-center rounded-md text-faint transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:cursor-grabbing",
          className,
        )}
      >
        <GripVertical className="size-3.5" />
      </button>
    </Hint>
  );
}
