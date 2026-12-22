import { Suspense, useEffect, useState } from "react";
import { useAtomValue } from "jotai";
import { cn } from "@/lib/utils";
import { Version } from "@renderer/classes/Version";
import { useInstanceScreenshots } from "@renderer/features/instances/useInstanceScreenshots";
import { Grubie } from "@renderer/features/grubie/Grubie";
import {
  installPausedAtom,
  installProgressAtom,
} from "@renderer/features/install/installUi";
import { clampPercent } from "@renderer/features/install/progressModel";
import { useOwnSkin } from "@renderer/features/skins/useOwnSkin";
import { lazyWithPreload } from "@renderer/utilities/lazyPreload";
import { resolveLocalImage } from "@renderer/utilities/localMedia";
import { usePageVisible } from "@renderer/utilities/usePageVisible";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { Hint } from "@renderer/components/Hint";
import { LocalErrorBoundary } from "@renderer/components/LocalErrorBoundary";
import { launchProgressAtom } from "./launchProgress";

const LazySkinCanvas = lazyWithPreload(
  () => import("@renderer/features/skins/SkinCanvas"),
);

const SLIDE_MS = 5000;
const RUNNER_TURN = 0.6;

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

function GrubieHelper({ alone }: { alone: boolean }) {
  const launch = useAtomValue(launchProgressAtom);
  const install = useAtomValue(installProgressAtom);
  const isPaused = useAtomValue(installPausedAtom);
  const progress = install ? clampPercent(install.progressPercent) / 100 : 0;
  const mood = launch ? "walk" : isPaused ? "sit" : "carry";

  return (
    <div
      className={cn(
        "absolute bottom-7 flex animate-in justify-center duration-500 fade-in",
        alone ? "inset-x-0" : "left-6",
      )}
    >
      <Grubie size={alone ? 2 : 1} mood={mood} progress={progress} />
    </div>
  );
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
                height={100}
                fillContainer
                paused={!visible}
                interactive={false}
                facing={RUNNER_TURN}
                fallback={null}
              />
            </Suspense>
          </LocalErrorBoundary>
        </div>
      )}

      <GrubieHelper alone={!skin?.skin} />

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
