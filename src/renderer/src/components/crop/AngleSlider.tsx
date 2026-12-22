import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Slider } from "@/components/ui/slider";
import { normalizeAngle, snapAngle } from "./cropGeometry";
import { type Gesture, continueGesture } from "./cropHistory";

export function AngleSlider({
  angle,
  disabled,
  onChange,
}: {
  angle: number;
  disabled: boolean;
  onChange: (angle: number, gesture: string) => void;
}) {
  const { t } = useTranslation();
  const isPointerRef = useRef(false);
  const gestureRef = useRef<Gesture | null>(null);
  const [picked, setPicked] = useState(0);
  const value = normalizeAngle(picked) === angle ? picked : angle;

  const change = (next: number) => {
    const turned = isPointerRef.current ? snapAngle(next) : next;
    if (!isPointerRef.current || !gestureRef.current) {
      gestureRef.current = continueGesture(
        gestureRef.current,
        "angle",
        performance.now(),
      );
    }
    setPicked(turned);
    onChange(turned, gestureRef.current.id);
  };

  return (
    <>
      <span className="shrink-0 text-xs text-muted-foreground">
        {t("imageCropper.angle")}
      </span>
      <Slider
        aria-label={t("imageCropper.angle")}
        min={-180}
        max={180}
        step={1}
        value={[value]}
        disabled={disabled}
        onPointerDownCapture={() => {
          isPointerRef.current = true;
          gestureRef.current = null;
        }}
        onKeyDownCapture={() => {
          isPointerRef.current = false;
        }}
        onValueChange={([next]) => change(next)}
      />
      <span className="w-10 shrink-0 text-right text-xs text-faint tabular-nums">
        {Math.round(value)}°
      </span>
    </>
  );
}
