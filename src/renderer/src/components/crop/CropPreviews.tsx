import { useLayoutEffect, useRef, useState } from "react";
import type { Loader } from "@/types/Loader";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { getLoaderInfo } from "@renderer/components/Loaders";
import { parseMotd } from "@renderer/features/servers/motd";
import { MotdText, PingBars } from "@renderer/features/servers/ServerVisuals";
import type { Size } from "./cropGeometry";
import { type CropEdit, paintCopy, renderCrop } from "./cropPaint";

export type CropPreviewSubject =
  | { kind: "instance"; name: string; loader: Loader; version?: string }
  | { kind: "server"; name: string; motd: string };

function Name({ value, className }: { value: string; className?: string }) {
  if (!value) return <span className="h-2 w-24 rounded-full bg-surface-3" />;
  return (
    <Hint content={value} variant="text" truncatedOnly>
      <span className={cn("truncate text-foreground", className)}>{value}</span>
    </Hint>
  );
}

function LoaderDot({ loader }: { loader: Loader }) {
  return (
    <span
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        getLoaderInfo(loader).dot,
      )}
    />
  );
}

function Loadout({
  loader,
  version = "",
}: {
  loader: Loader;
  version?: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
      <LoaderDot loader={loader} />
      <span className="truncate">
        {getLoaderInfo(loader).name} {version}
      </span>
    </span>
  );
}

export function CropPreviews({
  edit,
  output,
  subject,
}: {
  edit: CropEdit | null;
  output: Size;
  subject: CropPreviewSubject;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [result] = useState(() => document.createElement("canvas"));

  useLayoutEffect(() => {
    if (!edit || !rootRef.current) return;
    renderCrop(edit, output, result);
    for (const canvas of rootRef.current.querySelectorAll("canvas")) {
      paintCopy(canvas, result, canvas.dataset.pixelated !== undefined);
    }
  }, [edit, output, result, subject.kind]);

  if (subject.kind === "server") {
    return (
      <div
        ref={rootRef}
        data-crop-preview="server"
        className="flex h-20 items-center gap-2 rounded-xl bg-(--mc-ground) p-2"
      >
        <canvas data-pixelated className="size-16 shrink-0" />
        <span className="flex h-full min-w-0 flex-1 flex-col gap-0.5 text-xs">
          <span className="flex min-w-0 items-center gap-2">
            <Hint content={subject.name} variant="text" truncatedOnly>
              <span className="min-w-0 flex-1 truncate text-(--mc-f)">
                {subject.name}
              </span>
            </Hint>
            <PingBars latencyMs={20} className="shrink-0" />
          </span>
          <MotdText
            spans={parseMotd(subject.motd)}
            lines={2}
            className="text-(--mc-7)"
          />
        </span>
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      data-crop-preview="instance"
      className="flex flex-col gap-2 rounded-xl bg-background p-2"
    >
      <div className="flex h-38 flex-col overflow-hidden rounded-xl bg-surface-2">
        <span className="flex h-23 shrink-0 items-center justify-center bg-surface-3">
          <canvas className="size-14 rounded-xl" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-2.5">
          <Name value={subject.name} className="text-body font-medium" />
          <Loadout loader={subject.loader} version={subject.version} />
        </span>
      </div>

      <div className="flex h-13 items-center gap-3.5 rounded-xl bg-surface-2 pr-2 pl-2.5">
        <canvas className="size-9 shrink-0 rounded-lg bg-surface-3" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Name value={subject.name} className="text-sm font-semibold" />
          <Loadout loader={subject.loader} version={subject.version} />
        </span>
      </div>

      <div className="flex h-10 items-center gap-2.5 rounded-lg bg-sidebar pr-1 pl-2">
        <canvas className="size-7 shrink-0 rounded-lg bg-surface-3" />
        <span className="flex min-w-0 flex-1 flex-col">
          <Name
            value={subject.name}
            className="text-body leading-4 font-medium"
          />
          {subject.version && (
            <span className="flex min-w-0 items-center gap-1.5 text-xs leading-4 text-faint">
              <LoaderDot loader={subject.loader} />
              <span className="truncate">{subject.version}</span>
            </span>
          )}
        </span>
      </div>
    </div>
  );
}
