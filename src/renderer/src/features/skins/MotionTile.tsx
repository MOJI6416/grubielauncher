import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Star } from "@/components/icons";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import type { MotionThumbs, ThumbMotion } from "./engine/motionThumbs";

export function MotionTile({
  label,
  thumb,
  thumbs,
  isSelected,
  isFavourite,
  isReachable,
  onSelect,
  onFocus,
  onToggleFavourite,
}: {
  label: string;
  thumb: ThumbMotion;
  thumbs: MotionThumbs | null;
  isSelected: boolean;
  isFavourite: boolean;
  isReachable: boolean;
  onSelect: () => void;
  onFocus: () => void;
  onToggleFavourite: () => void;
}) {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotionPreference();
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const thumbRef = useRef(thumb);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!thumbs || !canvas) return;

    return thumbs.add(canvas, thumbRef.current);
  }, [thumbs]);

  useEffect(() => {
    if (isSelected) buttonRef.current?.scrollIntoView({ block: "nearest" });
  }, [isSelected]);

  const play = (isOn: boolean) => {
    if (!reducedMotion) thumbs?.play(isOn ? canvasRef.current : null);
  };
  const starLabel = t(
    isFavourite ? "manageSkins.favoriteOff" : "manageSkins.favoriteOn",
  );

  return (
    <div
      className="group/tile relative"
      onPointerEnter={() => play(true)}
      onPointerLeave={() => play(false)}
    >
      <button
        ref={buttonRef}
        type="button"
        role="radio"
        aria-checked={isSelected}
        tabIndex={isReachable ? 0 : -1}
        onClick={onSelect}
        onFocus={() => {
          onFocus();
          play(true);
        }}
        onBlur={() => play(false)}
        className={cn(
          "flex h-full w-full flex-col rounded-lg px-1 pt-1 pb-1.5 text-center transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          isSelected
            ? "bg-row-selected text-foreground"
            : "text-muted-foreground hover:bg-float-hover hover:text-foreground",
        )}
      >
        {thumbs ? (
          <canvas ref={canvasRef} aria-hidden className="h-18 w-full" />
        ) : null}
        <span
          className={cn(
            "flex w-full flex-1 items-center justify-center text-xs leading-tight",
            thumbs ? "min-h-7.5" : "min-h-12",
          )}
        >
          <span className="line-clamp-2 min-w-0 break-words">{label}</span>
        </span>
      </button>
      <Hint content={starLabel}>
        <button
          type="button"
          aria-pressed={isFavourite}
          aria-label={`${starLabel}: ${label}`}
          tabIndex={isReachable ? 0 : -1}
          onClick={onToggleFavourite}
          className={cn(
            "absolute top-0.5 right-0.5 flex size-6 items-center justify-center rounded-md text-faint transition-opacity outline-none hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50",
            !isFavourite &&
              "opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100",
          )}
        >
          <Star
            className={cn(
              "size-3.5",
              isFavourite && "fill-warning text-warning",
            )}
          />
        </button>
      </Hint>
    </div>
  );
}
