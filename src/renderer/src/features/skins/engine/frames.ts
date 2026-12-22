const FOCUSED_FRAME_MS = 12;
const BACKGROUND_FRAME_MS = 30;
const TIMER_MARGIN_MS = 8;

export const STILL = Number.POSITIVE_INFINITY;

export function frameBudget(focused: boolean): number {
  return focused ? FOCUSED_FRAME_MS : BACKGROUND_FRAME_MS;
}

export function nextFrameDelay(wanted: number, focused: boolean): number | null {
  if (wanted === STILL) return null;

  const wait = Math.max(wanted, focused ? 0 : BACKGROUND_FRAME_MS);

  return wait > TIMER_MARGIN_MS * 2 ? wait - TIMER_MARGIN_MS : 0;
}

export const VISIBLE_SHIFT_PX = 0.25;
const SLOWEST_FRAME_MS = 66;

export function waitForVisibleShift(
  shift: number,
  elapsed: number,
): number {
  if (shift >= VISIBLE_SHIFT_PX || elapsed <= 0) return 0;
  if (shift <= 0) return SLOWEST_FRAME_MS / 2;

  return Math.min(
    SLOWEST_FRAME_MS,
    ((VISIBLE_SHIFT_PX - shift) * elapsed) / shift,
  );
}
