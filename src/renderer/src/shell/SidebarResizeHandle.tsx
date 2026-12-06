import { type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { settingsAtom } from "@renderer/stores/atoms";
import { useLayoutEditing } from "@renderer/features/layout/useLayout";
import { setSidebarCollapsed } from "./sidebarCollapse";
import {
  SIDEBAR_WIDTH,
  sidebarDragAtom,
  sidebarDragTarget,
  sidebarStepTarget,
  sidebarWidthAtom,
  writeSidebarWidth,
  type SidebarDrag,
} from "./sidebarWidth";

export function SidebarResizeHandle() {
  const { t } = useTranslation();
  const settingsCollapsed = useAtomValue(settingsAtom).sidebarCollapsed;
  const editing = useLayoutEditing();
  const [width, setWidth] = useAtom(sidebarWidthAtom);
  const setDrag = useSetAtom(sidebarDragAtom);

  if (editing) return null;

  const current: SidebarDrag = { collapsed: settingsCollapsed, width };

  const commit = (target: SidebarDrag) => {
    setWidth(target.width);
    writeSidebarWidth(target.width);
    if (target.collapsed === settingsCollapsed) {
      setDrag(null);
      return;
    }
    setDrag(target);
    void setSidebarCollapsed(target.collapsed).finally(() => setDrag(null));
  };

  const startResize = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();

    const handle = event.currentTarget;
    const aside = handle.parentElement;
    const startX = event.clientX;
    const startWidth = aside?.getBoundingClientRect().width ?? width;
    let target = current;

    handle.setPointerCapture(event.pointerId);
    document.body.style.cursor = "col-resize";

    const onMove = (move: globalThis.PointerEvent) => {
      const next = sidebarDragTarget(startWidth + move.clientX - startX, width);
      const flips = next.collapsed !== target.collapsed;
      target = next;
      if (flips) setDrag(next);
      if (!next.collapsed && aside) aside.style.width = `${next.width}px`;
    };

    const onEnd = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onEnd);
      handle.removeEventListener("pointercancel", onEnd);
      document.body.style.cursor = "";
      commit(target);
    };

    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onEnd);
    handle.addEventListener("pointercancel", onEnd);
  };

  const reset = () =>
    commit({ collapsed: false, width: SIDEBAR_WIDTH.initial });

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t("shell.sidebarResize")}
      aria-valuemin={SIDEBAR_WIDTH.collapsed}
      aria-valuemax={SIDEBAR_WIDTH.max}
      aria-valuenow={settingsCollapsed ? SIDEBAR_WIDTH.collapsed : width}
      tabIndex={0}
      onPointerDown={startResize}
      onDoubleClick={reset}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") commit(sidebarStepTarget(current, -1));
        else if (event.key === "ArrowRight") {
          commit(sidebarStepTarget(current, 1));
        } else if (event.key === "Home") reset();
        else return;
        event.preventDefault();
      }}
      className="absolute inset-y-0 right-0 z-20 w-1.5 cursor-col-resize transition-colors hover:bg-primary/40 focus-visible:bg-primary/40 focus-visible:outline-none"
    />
  );
}
