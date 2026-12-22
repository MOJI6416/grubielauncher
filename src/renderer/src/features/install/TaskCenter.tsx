import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { ListTodo } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { clampPercent } from "./progressModel";
import { TaskCenterPanel } from "./TaskCenterPanel";
import {
  installFailuresAtom,
  installFailuresSeenAtom,
  installPausedAtom,
  installProgressAtom,
  installQueuedAtom,
  taskCenterOpenAtom,
  taskCenterViewAtom,
  viewedFailuresAtom,
} from "./installUi";

function ProgressRing({
  percent,
  isPaused,
}: {
  percent: number | null;
  isPaused: boolean;
}) {
  const radius = 6;
  const circumference = 2 * Math.PI * radius;
  const dash = percent === null ? circumference * 0.28 : 0;

  return (
    <svg
      viewBox="0 0 16 16"
      className={cn(
        "size-3 shrink-0 -rotate-90",
        percent === null && !isPaused && "animate-spin",
      )}
      aria-hidden
    >
      <circle
        cx="8"
        cy="8"
        r={radius}
        fill="none"
        strokeWidth="2.5"
        className="stroke-muted-foreground/30"
      />
      <circle
        cx="8"
        cy="8"
        r={radius}
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        className={cn(
          "transition-[stroke-dashoffset] duration-300 ease-swift",
          isPaused ? "stroke-warning" : "stroke-info",
        )}
        strokeDasharray={
          percent === null ? `${dash} ${circumference}` : circumference
        }
        strokeDashoffset={
          percent === null ? 0 : circumference * (1 - percent / 100)
        }
      />
    </svg>
  );
}

export function TaskCenter() {
  const [isOpen, setOpen] = useAtom(taskCenterOpenAtom);
  const setView = useSetAtom(taskCenterViewAtom);
  const setViewedFailures = useSetAtom(viewedFailuresAtom);
  const progress = useAtomValue(installProgressAtom);
  const queued = useAtomValue(installQueuedAtom);
  const failures = useAtomValue(installFailuresAtom);
  const failuresSeen = useAtomValue(installFailuresSeenAtom);
  const isPaused = useAtomValue(installPausedAtom);
  const { t } = useTranslation();

  const hasUnseenFailures = Boolean(failures) && !failuresSeen;

  const percent =
    progress && !progress.isIndeterminate
      ? clampPercent(progress.progressPercent)
      : null;
  const failuresLabel = t("taskCenter.failures", {
    count: failures?.failedItems ?? 0,
  });
  const triggerLabel = progress
    ? `${t("taskCenter.open")}: ${progress.versionName} · ${
        percent === null ? "…" : `${percent}%`
      }`
    : hasUnseenFailures
      ? `${t("taskCenter.open")}: ${failuresLabel}`
      : t("taskCenter.open");

  const taskCount = progress ? queued.length + 1 : 0;
  const badge =
    hasUnseenFailures && !progress ? (failures?.failedItems ?? 0) : 0;

  return (
    <Popover
      open={isOpen}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) return;
        setViewedFailures(null);
        setView(hasUnseenFailures ? "failures" : "tasks");
      }}
    >
      <Hint content={triggerLabel} side="bottom">
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={triggerLabel}
            className={cn(
              "relative text-muted-foreground",
              (progress || badge > 0) && "text-foreground",
            )}
          >
            <ListTodo />
            {progress && (
              <span className="absolute right-1 bottom-1 flex rounded-full bg-background p-px">
                <ProgressRing percent={percent} isPaused={isPaused} />
              </span>
            )}
            {taskCount > 1 && (
              <span
                aria-hidden
                className="absolute -top-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-info px-0.5 text-2xs leading-none text-background tabular-nums"
              >
                {taskCount}
              </span>
            )}
            {badge > 0 && (
              <span
                aria-hidden
                className="absolute -top-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-destructive px-0.5 text-2xs leading-none text-background tabular-nums"
              >
                {badge}
              </span>
            )}
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent
        className="w-[27.5rem] p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <TaskCenterPanel />
      </PopoverContent>
    </Popover>
  );
}
