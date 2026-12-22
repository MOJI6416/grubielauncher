import { useLayoutEffect, useRef, useState } from "react";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import { type CropView, type Size, blendViews } from "./cropGeometry";
import type { CropEdit } from "./cropPaint";

const ANIMATION_MS = 180;

export function useShownEdit(
  edit: CropEdit | null,
  output: Size,
  isAnimated: boolean,
): CropEdit | null {
  const isMotionReduced = useReducedMotionPreference();
  const lastRef = useRef<CropEdit | null>(null);
  const [step, setStep] = useState<{ edit: CropEdit; view: CropView } | null>(
    null,
  );
  const shown =
    edit && step?.edit === edit ? { ...edit, view: step.view } : edit;

  useLayoutEffect(() => {
    const last = lastRef.current;
    if (!edit || !isAnimated || isMotionReduced) return;
    if (!last || last.picture !== edit.picture) return;

    const startedAt = performance.now();
    let request = 0;
    const advance = () => {
      const progress = Math.min(
        1,
        (performance.now() - startedAt) / ANIMATION_MS,
      );
      const eased = 1 - Math.pow(1 - progress, 3);
      setStep({
        edit,
        view: blendViews(last.view, edit.view, edit.picture, output, eased),
      });
      if (progress < 1) request = requestAnimationFrame(advance);
    };
    advance();
    return () => cancelAnimationFrame(request);
  }, [edit, isAnimated, isMotionReduced, output]);

  useLayoutEffect(() => {
    lastRef.current = shown;
  });

  return shown;
}
