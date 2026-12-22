import { Suspense, useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LocalErrorBoundary } from "@renderer/components/LocalErrorBoundary";
import { lazyWithPreload } from "@renderer/utilities/lazyPreload";

const LazySkinCanvas = lazyWithPreload(() => import("./SkinCanvas"));

const SPIN_SPEED = 1.7;

export function LiveSkin({
  active,
  skinUrl,
  capeUrl,
  model = "auto",
  headOnly = false,
  className,
  children,
}: {
  active: boolean;
  skinUrl?: string | null;
  capeUrl?: string | null;
  model?: "classic" | "slim" | "auto";
  headOnly?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const isLive = active && Boolean(skinUrl);

  useEffect(() => {
    if (!isLive) setShown(false);
  }, [isLive]);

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
                autoRotate
                autoRotateSpeed={SPIN_SPEED}
                interactive={false}
                width={48}
                height={24}
                fillContainer
                fallback={null}
                onSkinShown={() => setShown(true)}
              />
            </Suspense>
          </LocalErrorBoundary>
        </span>
      ) : null}
    </span>
  );
}
