import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { useReducedMotionPreference } from "@/lib/motionPreference";

const HOVER_DELAY_MS = 140;

export function useHoverIntent(): {
  isHovered: boolean;
  handlers: {
    onPointerEnter: (event: PointerEvent) => void;
    onPointerLeave: () => void;
  };
} {
  const [isHovered, setHovered] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const reducedMotion = useReducedMotionPreference();

  const cancel = useCallback(() => window.clearTimeout(timer.current), []);

  useEffect(() => cancel, [cancel]);

  const onPointerEnter = useCallback(
    (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      cancel();
      timer.current = window.setTimeout(() => setHovered(true), HOVER_DELAY_MS);
    },
    [cancel],
  );
  const onPointerLeave = useCallback(() => {
    cancel();
    setHovered(false);
  }, [cancel]);

  return {
    isHovered: isHovered && !reducedMotion,
    handlers: { onPointerEnter, onPointerLeave },
  };
}
