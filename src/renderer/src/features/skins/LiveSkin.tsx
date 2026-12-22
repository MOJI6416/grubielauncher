import { Suspense, useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LocalErrorBoundary } from "@renderer/components/LocalErrorBoundary";
import { lazyWithPreload } from "@renderer/utilities/lazyPreload";
import type { SkinViewer } from "./engine/viewer";

const LazySkinCanvas = lazyWithPreload(() => import("./SkinCanvas"));

const SPIN_SPEED = 1.7;

export function LiveSkin({
  active,
  skinUrl,
  capeUrl,
  model = "auto",
  headOnly = false,
  spin = true,
  facing = 0,
  className,
  children,
}: {
  active: boolean;
  skinUrl?: string | null;
  capeUrl?: string | null;
  model?: "classic" | "slim" | "auto";
  headOnly?: boolean;
  spin?: boolean;
  facing?: number;
  className?: string;
  children: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const [viewer, setViewer] = useState<SkinViewer | null>(null);
  const isLive = active && Boolean(skinUrl);

  useEffect(() => {
    if (!isLive) setShown(false);
  }, [isLive]);

  useEffect(() => {
    if (viewer && !viewer.isDisposed) viewer.turnTo(spin ? null : facing);
  }, [viewer, spin, facing]);

  return (
    <span className={cn("relative flex", className)}>
      <span
        className={cn(
          "flex size-full items-center justify-center",
          shown && "invisible",
        )}
      >
        {children}
      </span>
      {isLive && skinUrl ? (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0",
            !shown && "invisible",
          )}
        >
          <LocalErrorBoundary fallback={null}>
            <Suspense fallback={null}>
              <LazySkinCanvas
                skinUrl={skinUrl}
                capeUrl={capeUrl ?? undefined}
                model={model}
                headOnly={headOnly}
                animation={headOnly ? "none" : "idle"}
                autoRotate={spin}
                autoRotateSpeed={SPIN_SPEED}
                facing={facing}
                interactive={false}
                width={48}
                height={24}
                fillContainer
                fallback={null}
                onReady={setViewer}
                onSkinShown={() => setShown(true)}
              />
            </Suspense>
          </LocalErrorBoundary>
        </span>
      ) : null}
    </span>
  );
}
