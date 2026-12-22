import { Suspense, type ComponentProps } from "react";
import { lazyWithPreload } from "@renderer/utilities/lazyPreload";

const LazyPhotoStudio = lazyWithPreload(() => import("./PhotoStudio"));
const LazySkinPainter = lazyWithPreload(() => import("./SkinPainter"));

export function PhotoStudio(props: ComponentProps<typeof LazyPhotoStudio>) {
  return (
    <Suspense fallback={null}>
      <LazyPhotoStudio {...props} />
    </Suspense>
  );
}

export function SkinPainter(props: ComponentProps<typeof LazySkinPainter>) {
  return (
    <Suspense fallback={null}>
      <LazySkinPainter {...props} />
    </Suspense>
  );
}
