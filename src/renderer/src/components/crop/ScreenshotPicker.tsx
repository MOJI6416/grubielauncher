import { type UIEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { ImageOff, Images } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverScrollArea,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Hint } from "@renderer/components/Hint";
import { screenshotLabel } from "@renderer/features/instances/instanceOverview";
import {
  type InstanceScreenshot,
  useInstanceScreenshots,
} from "@renderer/features/instances/useInstanceInsights";
import { useThumbnail } from "@renderer/features/screenshots/thumbnails";

const PAGE = 18;
const LOAD_AHEAD = 200;

function Shot({
  shot,
  onPick,
}: {
  shot: InstanceScreenshot;
  onPick: () => void;
}) {
  const { url, failed } = useThumbnail(shot.path);
  const label = screenshotLabel(shot.name);

  return (
    <Hint content={label} variant="text">
      <button
        type="button"
        aria-label={label}
        disabled={failed}
        onClick={onPick}
        className="relative aspect-video min-w-0 overflow-hidden rounded-lg bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {url ? (
          <img
            src={url}
            alt=""
            draggable={false}
            className="size-full object-cover"
          />
        ) : failed ? (
          <span className="flex size-full items-center justify-center text-faint">
            <ImageOff className="size-4" />
          </span>
        ) : (
          <Skeleton className="size-full rounded-none" />
        )}
      </button>
    </Hint>
  );
}

function ShotGrid({
  folder,
  onPick,
}: {
  folder: string;
  onPick: (path: string) => void;
}) {
  const { t } = useTranslation();
  const { screenshots } = useInstanceScreenshots(folder, Infinity);
  const [count, setCount] = useState(PAGE);

  const showMore = (event: UIEvent<HTMLDivElement>) => {
    const { scrollTop, clientHeight, scrollHeight } = event.currentTarget;
    if (scrollTop + clientHeight > scrollHeight - LOAD_AHEAD) {
      setCount((current) =>
        current < (screenshots?.length ?? 0) ? current + PAGE : current,
      );
    }
  };

  if (screenshots?.length === 0) {
    return (
      <p className="p-6 text-center text-sm text-muted-foreground">
        {t("versions.screenshots.empty")}
      </p>
    );
  }

  return (
    <PopoverScrollArea
      onScroll={showMore}
      className="grid max-h-80 grid-cols-3 content-start gap-2 p-3"
    >
      {screenshots
        ? screenshots
            .slice(0, count)
            .map((shot) => (
              <Shot
                key={shot.path}
                shot={shot}
                onPick={() => onPick(shot.path)}
              />
            ))
        : Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="aspect-video rounded-lg" />
          ))}
    </PopoverScrollArea>
  );
}

export function ScreenshotPicker({
  folder,
  disabled,
  onPick,
}: {
  folder: string;
  disabled: boolean;
  onPick: (path: string) => void;
}) {
  const { t } = useTranslation();
  const [isOpen, setOpen] = useState(false);

  return (
    <Popover modal open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" disabled={disabled}>
          <Images />
          {t("imageCropper.fromScreenshots")}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        side="top"
        aria-label={t("imageCropper.fromScreenshots")}
        className="w-[440px]"
      >
        <ShotGrid
          folder={folder}
          onPick={(path) => {
            setOpen(false);
            onPick(path);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
