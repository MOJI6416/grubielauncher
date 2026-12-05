import { Suspense, useEffect, useState } from "react";
import type { SkinViewer } from "skinview3d";
import { cn } from "@/lib/utils";
import { Version } from "@renderer/classes/Version";
import { useInstanceScreenshots } from "@renderer/features/instances/useInstanceScreenshots";
import { useOwnSkin } from "@renderer/features/skins/useOwnSkin";
import { lazyWithPreload } from "@renderer/utilities/lazyPreload";
import { resolveLocalImage } from "@renderer/utilities/localMedia";
import { usePageVisible } from "@renderer/utilities/usePageVisible";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { Hint } from "@renderer/components/Hint";
import { LocalErrorBoundary } from "@renderer/components/LocalErrorBoundary";

const LazySkinCanvas = lazyWithPreload(
  () => import("@renderer/features/skins/SkinCanvas"),
);

const SLIDE_MS = 5000;
const RUNNER_TURN = 0.6;

function poseRunner({ viewer }: { viewer: SkinViewer }) {
  viewer.controls.enabled = false;
  viewer.playerWrapper.rotation.y = RUNNER_TURN;
}

function preloadTexture(url: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve();
    image.onerror = () => resolve();
    image.src = resolveLocalImage(url);
  });
}

function useRunnerReady(skinUrl?: string, capeUrl?: string): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
    if (!skinUrl) return;

    let cancelled = false;
    void Promise.all([
      LazySkinCanvas.preload(),
      preloadTexture(skinUrl),
      capeUrl ? preloadTexture(capeUrl) : null,
    ])
      .catch(ignoreFailure)
      .then(() => {
        if (!cancelled) setReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [skinUrl, capeUrl]);

  return ready;
}

export function LaunchCompanion({
  instance,
  caption,
}: {
  instance: Version;
  caption?: string;
}) {
  const visible = usePageVisible();
  const screenshots = useInstanceScreenshots(instance.versionPath, true);
  const skin = useOwnSkin(true);
  const runnerReady = useRunnerReady(skin?.skin, skin?.cape);
  const [slides, setSlides] = useState({ current: 0, previous: -1 });

  useEffect(() => {
    if (screenshots.length < 2 || !visible) return;

    const timer = window.setInterval(() => {
      setSlides((state) => ({
        current: (state.current + 1) % screenshots.length,
        previous: state.current,
      }));
    }, SLIDE_MS);

    return () => window.clearInterval(timer);
  }, [screenshots.length, visible]);

  return (
    <div className="relative h-full overflow-hidden bg-surface-3">
      {screenshots.map((url, index) => (
        <img
          key={url}
          src={url}
          alt=""
          aria-hidden
          draggable={false}
          decoding="async"
          className={cn(
            "pointer-events-none absolute inset-0 size-full object-cover transition-opacity duration-1000 select-none",
            index === slides.current ? "opacity-50" : "opacity-0",
          )}
        />
      ))}

      {skin?.skin && runnerReady && (
        <div className="pointer-events-none absolute inset-x-0 top-3 bottom-6 animate-in duration-500 fade-in">
          <LocalErrorBoundary fallback={null}>
            <Suspense fallback={null}>
              <LazySkinCanvas
                skinUrl={skin.skin}
                capeUrl={skin.cape}
                animation="run"
                width={240}
                height={150}
                fillContainer
                paused={!visible}
                onReady={poseRunner}
                fallback={null}
              />
            </Suspense>
          </LocalErrorBoundary>
        </div>
      )}

      {caption && (
        <Hint content={caption} variant="text" truncatedOnly>
          <p className="absolute inset-x-0 bottom-0 truncate bg-surface-3/85 px-2 py-1 text-center text-xs text-muted-foreground">
            {caption}
          </p>
        </Hint>
      )}
    </div>
  );
}
