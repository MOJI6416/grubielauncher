import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import { cn } from "@/lib/utils";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { usePageVisible } from "@renderer/utilities/usePageVisible";
import { grubieAtlas, loadGrubieAtlas } from "./atlas";
import type { ClipName } from "./engine/clips";
import { GRUBIE_SHEET } from "./engine/sheet";
import { GrubieStage, pixelUnit, VIEW } from "./engine/stage";
import type { Material } from "./engine/materials";
import { countClick, pokeReaction } from "./reactions";

export const BOX = { width: 46, height: 54, foot: 2 };
const REBUILD_MS = 1500;

export interface GrubieProps {
  mood?: ClipName;
  greeting?: ClipName;
  reaction?: ClipName | null;
  size?: number;
  progress?: number;
  interactive?: boolean;
  className?: string;
}

export interface GrubieLook {
  accent: string;
  hat?: string | null;
  material?: Material;
}

export function useGrubieImage(): HTMLImageElement | null {
  const [image, setImage] = useState(grubieAtlas);

  useEffect(() => {
    if (image) return;
    let cancelled = false;
    void loadGrubieAtlas()
      .then((loaded) => {
        if (!cancelled) setImage(loaded);
      })
      .catch(ignoreFailure);
    return () => {
      cancelled = true;
    };
  }, [image]);

  return image;
}

export function usePixelUnit(size: number): number {
  const [unit, setUnit] = useState(() => pixelUnit(size));

  useEffect(() => {
    const update = () => setUnit(pixelUnit(size));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [size]);

  return unit;
}

export function GrubieCanvas({
  mood = "idle",
  greeting,
  reaction = null,
  size = 2,
  progress = 0,
  interactive = true,
  className,
  accent,
  hat = null,
  material = "stone",
  onRebuild,
}: GrubieProps & GrubieLook & { onRebuild?: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<GrubieStage | null>(null);
  const clicksRef = useRef({ clicks: 0, at: 0 });
  const rebuildRef = useRef(0);
  const image = useGrubieImage();
  const unit = usePixelUnit(size);
  const visible = usePageVisible();
  const still = useReducedMotionPreference();
  const startRef = useRef({ mood, greeting, progress, still });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;

    const start = startRef.current;
    const stage = new GrubieStage(canvas, image, GRUBIE_SHEET, {
      mood: start.mood,
      still: start.still,
      seed: Math.floor(Math.random() * 1_000_000) + 1,
    });
    stage.setProgress(start.progress);
    if (start.greeting) stage.react(start.greeting);
    stageRef.current = stage;

    return () => {
      stage.destroy();
      stageRef.current = null;
      window.clearTimeout(rebuildRef.current);
    };
  }, [image]);

  useEffect(() => {
    stageRef.current?.setScale(size);
  }, [size, unit, image]);

  useEffect(() => {
    startRef.current.mood = mood;
    stageRef.current?.setMood(mood);
  }, [mood]);

  useEffect(() => {
    if (reaction) stageRef.current?.react(reaction);
  }, [reaction]);

  useEffect(() => {
    startRef.current.progress = progress;
    stageRef.current?.setProgress(progress);
  }, [progress]);

  useEffect(() => {
    startRef.current.still = still;
    stageRef.current?.setStill(still);
  }, [still]);

  useEffect(() => {
    stageRef.current?.setPaused(!visible);
  }, [visible, image]);

  useEffect(() => {
    stageRef.current?.setPaint(material, accent);
    stageRef.current?.setOutfit(hat);
  }, [material, accent, hat, image]);

  useEffect(() => {
    if (!interactive || still) return;

    const follow = (event: PointerEvent) =>
      stageRef.current?.lookAtPoint(event.clientX, event.clientY);
    const rest = () => stageRef.current?.lookAway();

    window.addEventListener("pointermove", follow, { passive: true });
    document.documentElement.addEventListener("pointerleave", rest);
    return () => {
      window.removeEventListener("pointermove", follow);
      document.documentElement.removeEventListener("pointerleave", rest);
      rest();
    };
  }, [interactive, still]);

  const poke = () => {
    clicksRef.current = countClick(clicksRef.current, performance.now());
    const answer = pokeReaction(clicksRef.current.clicks);
    stageRef.current?.react(answer);
    if (answer !== "collapse" || still || !onRebuild) return;
    window.clearTimeout(rebuildRef.current);
    rebuildRef.current = window.setTimeout(onRebuild, REBUILD_MS);
  };

  const box: CSSProperties = {
    width: BOX.width * unit,
    height: BOX.height * unit,
  };

  return (
    <div
      aria-hidden
      data-slot="grubie"
      onClick={interactive ? poke : undefined}
      style={box}
      className={cn(
        "relative shrink-0 select-none",
        !interactive && "pointer-events-none",
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute max-w-none"
        style={{
          left: ((BOX.width - VIEW.width) / 2) * unit,
          bottom: (BOX.foot - (VIEW.height - VIEW.ground)) * unit,
        }}
      />
    </div>
  );
}
