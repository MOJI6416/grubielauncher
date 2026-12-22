import { startTransition, useEffect, useState } from "react";

const STEP = 24;

export function nextCount(shown: number, total: number): number {
  return shown + STEP >= total ? Number.POSITIVE_INFINITY : shown + STEP;
}

export function useProgressiveCount(total: number, first: number): number {
  const [shown, setShown] = useState(first);

  useEffect(() => {
    if (shown === Number.POSITIVE_INFINITY || total === 0) return;
    startTransition(() => setShown(nextCount(shown, total)));
  }, [shown, total]);

  return shown;
}
