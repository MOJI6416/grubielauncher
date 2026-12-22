import {
  useCallback,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type RefObject,
} from "react";

export interface Spot {
  layer: number;
  batch: number;
  order: number;
  visible: boolean;
}

export function pickSpot<T extends Spot>(
  spots: Iterable<T>,
  current: T | null,
): T | null {
  let best: T | null = null;
  for (const spot of spots) {
    if (!spot.visible) continue;
    if (!best || beats(spot, best, current)) best = spot;
  }
  return best;
}

function beats<T extends Spot>(spot: T, best: T, current: T | null): boolean {
  if (spot.layer !== best.layer) return spot.layer > best.layer;
  if (spot.batch !== best.batch) return spot.batch > best.batch;
  if (best === current) return false;
  return spot === current || spot.order < best.order;
}

const OVERLAY =
  "[role=dialog],[role=alertdialog],[data-radix-popper-content-wrapper]";

const spots = new Set<Spot>();
const listeners = new Set<() => void>();
let chosen: Spot | null = null;
let count = 0;
let batch = 0;
let isBatchOpen = false;

function openBatch(): number {
  if (!isBatchOpen) {
    isBatchOpen = true;
    batch += 1;
    queueMicrotask(() => {
      isBatchOpen = false;
    });
  }
  return batch;
}

function choose(): void {
  const next = pickSpot(spots, chosen);
  if (next === chosen) return;
  chosen = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function isOnScreen(element: HTMLElement): boolean {
  const { width, height, top, bottom, left, right } =
    element.getBoundingClientRect();
  return (
    width > 0 &&
    height > 0 &&
    bottom > 0 &&
    right > 0 &&
    top < window.innerHeight &&
    left < window.innerWidth
  );
}

export function useSoloSpot(ref: RefObject<HTMLElement | null>): boolean {
  const spotRef = useRef<Spot | null>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    count += 1;
    const spot: Spot = {
      layer: element.closest(OVERLAY) ? 1 : 0,
      batch: openBatch(),
      order: count,
      visible: isOnScreen(element),
    };
    spotRef.current = spot;
    spots.add(spot);
    choose();

    const observer = new IntersectionObserver((entries) => {
      spot.visible = entries[entries.length - 1].isIntersecting;
      choose();
    });
    observer.observe(element);

    return () => {
      observer.disconnect();
      spots.delete(spot);
      spotRef.current = null;
      choose();
    };
  }, [ref]);

  const isChosen = useCallback(
    () => chosen !== null && chosen === spotRef.current,
    [],
  );
  return useSyncExternalStore(subscribe, isChosen);
}
