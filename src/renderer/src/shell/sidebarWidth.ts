import { atom } from "jotai";

export const SIDEBAR_WIDTH = {
  collapsed: 64,
  min: 180,
  max: 320,
  initial: 220,
  snap: 120,
  step: 16,
} as const;

const STORAGE_KEY = "grubie:sidebarWidth";

export type SidebarDrag = { collapsed: boolean; width: number };

export function clampSidebarWidth(width: number): number {
  const value = Number.isFinite(width) ? width : SIDEBAR_WIDTH.initial;
  return Math.round(
    Math.min(Math.max(value, SIDEBAR_WIDTH.min), SIDEBAR_WIDTH.max),
  );
}

export function sidebarDragTarget(raw: number, expanded: number): SidebarDrag {
  if (raw < SIDEBAR_WIDTH.snap) {
    return { collapsed: true, width: clampSidebarWidth(expanded) };
  }
  return { collapsed: false, width: clampSidebarWidth(raw) };
}

export function sidebarStepTarget(
  current: SidebarDrag,
  direction: -1 | 1,
): SidebarDrag {
  if (current.collapsed) {
    return direction > 0 ? { ...current, collapsed: false } : current;
  }
  if (direction < 0 && current.width <= SIDEBAR_WIDTH.min) {
    return { ...current, collapsed: true };
  }
  return {
    collapsed: false,
    width: clampSidebarWidth(current.width + direction * SIDEBAR_WIDTH.step),
  };
}

export function readSidebarWidth(): number {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    return stored > 0 ? clampSidebarWidth(stored) : SIDEBAR_WIDTH.initial;
  } catch {
    return SIDEBAR_WIDTH.initial;
  }
}

export function writeSidebarWidth(width: number): void {
  try {
    if (width === SIDEBAR_WIDTH.initial) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, String(clampSidebarWidth(width)));
  } catch {}
}

export const sidebarWidthAtom = atom(readSidebarWidth());

export const sidebarDragAtom = atom<SidebarDrag | null>(null);
