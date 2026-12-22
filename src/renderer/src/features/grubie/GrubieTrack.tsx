import { useAtomValue } from "jotai";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { ClipName } from "./engine/clips";
import { Grubie } from "./Grubie";
import { BOX, usePixelUnit } from "./GrubieCanvas";
import { mascotEnabledAtom } from "./look";

export function GrubieTrack({
  percent,
  mood,
  reaction,
  className,
}: {
  percent: number | null;
  mood: ClipName;
  reaction?: ClipName | null;
  className?: string;
}) {
  const enabled = useAtomValue(mascotEnabledAtom);
  const unit = usePixelUnit(1);

  if (!enabled) return null;

  const width = BOX.width * unit;
  const travelled = `${percent ?? 50}%`;
  const place: CSSProperties = {
    left: `clamp(0px, calc(${travelled} - ${width / 2}px), calc(100% - ${width}px))`,
  };

  return (
    <div
      className={cn("relative", className)}
      style={{ height: BOX.height * unit }}
    >
      <div
        className="absolute bottom-0 transition-[left] duration-700 ease-linear"
        style={place}
      >
        <Grubie
          size={1}
          mood={mood}
          reaction={reaction}
          progress={(percent ?? 0) / 100}
        />
      </div>
    </div>
  );
}
