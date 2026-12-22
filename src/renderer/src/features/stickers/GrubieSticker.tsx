import { useEffect, useRef } from "react";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import { cn } from "@/lib/utils";
import { useGrubieImage } from "@renderer/features/grubie/GrubieCanvas";
import { clipOf, type ClipName } from "@renderer/features/grubie/engine/clips";
import { GRUBIE_SHEET } from "@renderer/features/grubie/engine/sheet";
import {
  GrubieStage,
  VIEW,
  type View,
} from "@renderer/features/grubie/engine/stage";
import type { StickerViewProps } from "./StickerView";

const BOX = 64;
const FOOT = 2;
const PREVIEW: View = { width: 56, height: 56, ground: 54, center: 27 };
const PREVIEWS: Partial<Record<ClipName, View>> = {
  trophy: { ...PREVIEW, ground: 61, center: 20 },
};
const MIN_PLAY_SECONDS = 3;
const STICKER_PROGRESS = 0.7;

function playMs(clip: ClipName): number {
  const { length } = clipOf(clip);
  return Math.ceil(MIN_PLAY_SECONDS / length) * length * 1000;
}

function wholePixels(size: number): number {
  const ratio = window.devicePixelRatio || 1;
  return Math.max(1, Math.floor((size * ratio) / BOX)) / ratio;
}

export function GrubieSticker({
  sticker,
  clip,
  size,
  mode = "preview",
  playOnAppear = false,
  className,
}: StickerViewProps & { clip: ClipName }) {
  const rootRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<GrubieStage | null>(null);
  const hoverRef = useRef(false);
  const timerRef = useRef(0);
  const image = useGrubieImage();
  const still = useReducedMotionPreference();
  const unit = wholePixels(size);
  const view = size < BOX ? (PREVIEWS[clip] ?? PREVIEW) : VIEW;

  const play = () => {
    window.clearTimeout(timerRef.current);
    if (still) return;
    stageRef.current?.setStill(false);
    timerRef.current = window.setTimeout(() => {
      if (hoverRef.current) play();
      else stageRef.current?.setStill(true);
    }, playMs(clip));
  };
  const playRef = useRef(play);
  playRef.current = play;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;

    const stage = new GrubieStage(canvas, image, GRUBIE_SHEET, {
      mood: clip,
      view,
      scale: unit,
      still: true,
    });
    stage.setProgress(STICKER_PROGRESS);
    stageRef.current = stage;
    if (hoverRef.current) playRef.current();

    return () => {
      window.clearTimeout(timerRef.current);
      stage.destroy();
      stageRef.current = null;
    };
  }, [image, clip, unit, view]);

  useEffect(() => {
    const root = rootRef.current;
    if (mode !== "inline" || !playOnAppear || !root || !image) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        playRef.current();
      },
      { threshold: 0.6 },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [mode, playOnAppear, image]);

  return (
    <span
      ref={rootRef}
      role="img"
      aria-label={sticker.emoji}
      className={cn(
        "relative inline-flex shrink-0 items-end justify-center select-none",
        className,
      )}
      style={{ width: size, height: size }}
      onPointerEnter={() => {
        hoverRef.current = true;
        play();
      }}
      onPointerLeave={() => {
        hoverRef.current = false;
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden
        className="pointer-events-none max-w-none shrink-0"
        style={{
          marginBottom:
            view !== VIEW
              ? (size - PREVIEW.height * unit) / 2
              : (FOOT - (VIEW.height - VIEW.ground)) * unit,
        }}
      />
    </span>
  );
}
