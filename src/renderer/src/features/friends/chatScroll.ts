export const BOTTOM_THRESHOLD = 48;

export interface ScrollMetrics {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

export function distanceToBottom(metrics: ScrollMetrics): number {
  return metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight;
}

export function nextPinned(
  pinned: boolean,
  previousTop: number,
  metrics: ScrollMetrics,
): boolean {
  if (distanceToBottom(metrics) < BOTTOM_THRESHOLD) return true;
  if (metrics.scrollTop < previousTop - 1) return false;
  return pinned;
}

export function wasClamped(
  previousTop: number,
  previousHeight: number,
  metrics: ScrollMetrics,
): boolean {
  return (
    metrics.scrollHeight < previousHeight &&
    metrics.scrollTop < previousTop &&
    distanceToBottom(metrics) <= 1
  );
}

export interface RowBox {
  top: number;
  bottom: number;
}

export function firstVisibleIndex(
  count: number,
  boxAt: (index: number) => RowBox,
  viewTop: number,
): number {
  let low = 0;
  let high = count;

  while (low < high) {
    const middle = (low + high) >> 1;
    if (boxAt(middle).bottom > viewTop) high = middle;
    else low = middle + 1;
  }

  return low < count ? low : -1;
}
