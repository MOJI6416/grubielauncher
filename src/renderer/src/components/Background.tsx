import type { ReactNode } from "react";
import {
  backdropUrl,
  useActiveTheme,
} from "@renderer/features/theme/themesStore";
import { BackdropPicture } from "./BackdropPicture";

export function Background({ children }: { children: ReactNode }) {
  const backdrop = useActiveTheme().backdrop;

  return (
    <div className="relative flex h-screen w-full flex-col overflow-hidden bg-background">
      {backdrop && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
        >
          <BackdropPicture
            url={backdropUrl(backdrop.path)}
            frame={backdrop}
            blur={backdrop.blur}
          />
          <div
            className="absolute inset-0"
            style={{
              background: `color-mix(in oklab, var(--background) ${backdrop.dim}%, transparent)`,
            }}
          />
        </div>
      )}

      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {children}
      </div>
    </div>
  );
}
