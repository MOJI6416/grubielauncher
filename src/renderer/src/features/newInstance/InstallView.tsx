import { useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  AnimatePresence,
  LazyMotion,
  domAnimation,
  m,
} from "motion/react";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import { Check, Loader2, Pause, Play, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { motionTransition } from "@/lib/motion";
import { getLoaderInfo, LoaderIcon } from "@renderer/components/Loaders";
import { StatGroup } from "@renderer/components/layout/StatGroup";
import { Hint } from "@renderer/components/Hint";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { formatNumber } from "@renderer/utilities/numbers";
import {
  cancelActiveInstall,
  toggleInstallPause,
} from "@renderer/features/install/installActions";
import {
  buildDownloadStats,
  buildStageRows,
  clampPercent,
  estimateEta,
  resolveStagePlan,
  stagePlan,
  stageElapsed,
  stageLabelKey,
  stripGroupPrefix,
  type StageRow,
} from "@renderer/features/install/progressModel";
import { usePacedStageLog } from "@renderer/features/install/usePacedStageLog";
import { useInstallFormatters } from "@renderer/features/install/useInstallFormatters";
import {
  downloaderInfoAtom,
  installCancellingAtom,
  installPauseStateAtom,
  installPausedAtom,
  installProgressAtom,
  installSpeedAtom,
  installStageLogAtom,
} from "@renderer/features/install/installUi";
import type { Loader } from "@/types/Loader";

const STAGE_LOG_VISIBLE = 6;
const STAGE_ROW_HEIGHT = 28;

function StageMark({ state }: { state: StageRow["state"] }) {
  if (state === "running") {
    return <Loader2 className="size-4 shrink-0 animate-spin text-info" />;
  }

  if (state === "done") {
    return <Check className="size-4 shrink-0 text-success" />;
  }

  return (
    <span className="flex size-4 shrink-0 items-center justify-center">
      <span className="size-1.5 rounded-full bg-muted-foreground/35" />
    </span>
  );
}

export function InstallView({
  name,
  loader,
  onCancel,
}: {
  name: string;
  loader: Loader;
  onCancel: () => void;
}) {
  const progress = useAtomValue(installProgressAtom);
  const downloader = useAtomValue(downloaderInfoAtom);
  const speed = useAtomValue(installSpeedAtom);
  const isPaused = useAtomValue(installPausedAtom);
  const pauseState = useAtomValue(installPauseStateAtom);
  const isCancelling = useAtomValue(installCancellingAtom);
  const stageLog = useAtomValue(installStageLogAtom);
  const [isConfirmOpen, setConfirmOpen] = useState(false);
  const [isStopping, setStopping] = useState(false);
  const stages = usePacedStageLog(stageLog);
  const transition = motionTransition(useReducedMotionPreference());
  const format = useInstallFormatters();
  const { t } = useTranslation();

  const isStopRequested = isCancelling || isStopping;
  const isQueuedBehind = !!progress && progress.versionName !== name;
  const isPausedView = isPaused && !isQueuedBehind;
  const info = getLoaderInfo(loader);
  const percent = progress ? clampPercent(progress.progressPercent) : 0;
  const isIndeterminate =
    !progress || progress.isIndeterminate === true || isQueuedBehind;
  const stats = isQueuedBehind ? null : buildDownloadStats(downloader);
  const eta = isQueuedBehind ? null : estimateEta(downloader, speed);
  const now = Date.now();

  const details =
    isQueuedBehind || !progress
      ? ""
      : progress.detailsKey
        ? t(progress.detailsKey, {
            defaultValue: progress.details || "",
            ...(progress.detailsParams || {}),
          })
        : progress.details;

  const checking = isQueuedBehind ? undefined : downloader?.checking;
  const checkingText = checking
    ? t("installationProgress.checkingFiles", {
        done: formatNumber(checking.done),
        total: formatNumber(checking.total),
      })
    : "";
  const fileName =
    isQueuedBehind || checking
      ? undefined
      : stripGroupPrefix(downloader?.currentFileName);
  const sub = isQueuedBehind ? undefined : progress?.subProgress;
  const subDetails = sub?.detailsKey
    ? t(sub.detailsKey, {
        defaultValue: sub.details || "",
        ...(sub.detailsParams || {}),
      })
    : sub?.details;
  const showInstaller = !!sub && !fileName;
  const hasStats =
    !!stats || (!isQueuedBehind && !isPaused && !!speed && speed > 0);
  const groupLabel =
    !isQueuedBehind && downloader?.currentGroup
      ? t(`downloadProgress.groups.${downloader.currentGroup}`, {
          defaultValue: downloader.currentGroup,
        })
      : "";

  const currentStage = stages[stages.length - 1]?.stage ?? progress?.stage;
  const operation = isQueuedBehind ? undefined : progress?.operation;
  const rows = buildStageRows(
    isQueuedBehind ? [] : stages,
    progress && !isQueuedBehind
      ? resolveStagePlan(progress)
      : stagePlan("install"),
  ).slice(-STAGE_LOG_VISIBLE);

  const stageText = isQueuedBehind
    ? t("newInstance.queuedBehind", { name: progress.versionName })
    : isPausedView
      ? pauseState === "pending"
        ? t("installationProgress.pausing")
        : t("installationProgress.paused")
      : t(stageLabelKey(currentStage ?? "preparing", operation));
  const detailText = checkingText || fileName || subDetails || details || "";
  const subTitle = sub
    ? t(sub.titleKey || `installationProgress.subProgress.${sub.kind}.title`)
    : "";

  return (
    <LazyMotion features={domAnimation}>
      <div className="flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-5">
        <div className="flex min-w-0 items-center gap-2">
          <LoaderIcon loader={loader} className="size-4 shrink-0" />
          <Hint content={name} variant="text" truncatedOnly>
            <span className="min-w-0 truncate text-sm font-medium text-muted-foreground">
              {name}
            </span>
          </Hint>
          <span className="shrink-0 text-sm text-faint">{info.name}</span>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex min-w-0 items-end gap-4">
            <Hint content={stageText} variant="text" truncatedOnly>
              <span className="min-w-0 flex-1 truncate text-xl font-semibold text-foreground">
                {stageText}
              </span>
            </Hint>
            <span className="shrink-0 text-2xl font-semibold text-foreground tabular-nums">
              {isIndeterminate ? "…" : `${percent}%`}
            </span>
          </div>

          <Progress
            value={isIndeterminate ? 100 : percent}
            max={100}
            className={cn(
              "h-2",
              isIndeterminate && !isPausedView && "progress-sweep",
              isPausedView &&
                "[&_[data-slot=progress-indicator]]:animate-pulse",
            )}
          />

          <div className="flex h-5 min-w-0 items-center gap-2 text-xs text-muted-foreground">
            {isPausedView && <Pause className="size-3.5 shrink-0 text-warning" />}
            {groupLabel && <span className="shrink-0">{groupLabel}</span>}
            <Hint content={detailText} variant="text" truncatedOnly>
              <span
                className={cn(
                  "min-w-0 flex-1 truncate text-faint",
                  checkingText ? "tabular-nums" : "font-mono",
                )}
              >
                {detailText}
              </span>
            </Hint>
            {eta !== null && eta > 0 && !isPausedView && (
              <span className="shrink-0 tabular-nums">
                {t("taskCenter.remaining")} {format.seconds(eta)}
              </span>
            )}
          </div>
        </div>

        {showInstaller && sub ? (
          <div className="flex max-w-md flex-col gap-1.5">
            <div className="flex min-w-0 items-center gap-2 text-body text-muted-foreground">
              <Hint content={subTitle} variant="text" truncatedOnly>
                <span className="min-w-0 flex-1 truncate">{subTitle}</span>
              </Hint>
              {!sub.isIndeterminate && (
                <span className="shrink-0 text-foreground tabular-nums">
                  {clampPercent(sub.progressPercent)}%
                </span>
              )}
            </div>
            <Progress
              value={
                sub.isIndeterminate ? 100 : clampPercent(sub.progressPercent)
              }
              max={100}
              className={cn(
                "h-1",
                sub.isIndeterminate && !isPausedView && "progress-sweep",
              )}
            />
          </div>
        ) : hasStats ? (
          <StatGroup
            items={[
              {
                id: "files",
                label: t("taskCenter.files"),
                value: stats ? `${stats.filesDone}/${stats.filesTotal}` : "—",
              },
              {
                id: "size",
                label: t("taskCenter.size"),
                value: !stats
                  ? "—"
                  : stats.bytesTotal > 0
                    ? format.byteRange(stats.bytesDone, stats.bytesTotal)
                    : format.bytes(stats.bytesDone),
              },
              {
                id: "speed",
                label: t("taskCenter.speed"),
                value:
                  !isQueuedBehind && !isPaused && speed && speed > 0
                    ? format.speed(speed)
                    : "—",
              },
            ]}
          />
        ) : null}

        <ol
          style={{ height: STAGE_LOG_VISIBLE * STAGE_ROW_HEIGHT }}
          className="flex shrink-0 flex-col overflow-hidden"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {rows.map((row) => (
              <m.li
                key={row.key}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={transition}
                style={{ height: STAGE_ROW_HEIGHT }}
                className="flex shrink-0 items-center gap-2.5 text-body"
              >
                <StageMark state={row.state} />
                <Hint content={t(stageLabelKey(row.stage, operation))} variant="text" truncatedOnly>
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      row.state === "running"
                        ? "text-foreground"
                        : row.state === "done"
                          ? "text-muted-foreground"
                          : "text-faint",
                    )}
                  >
                    {t(stageLabelKey(row.stage, operation))}
                  </span>
                </Hint>
                <span className="shrink-0 text-xs text-faint tabular-nums">
                  {row.event
                    ? format.elapsed(stageElapsed(row.event, now))
                    : ""}
                </span>
              </m.li>
            ))}
          </AnimatePresence>
        </ol>

        <div className="mt-auto flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={isStopRequested || !progress || isQueuedBehind}
            onClick={() => void toggleInstallPause()}
          >
            {isPausedView ? <Play /> : <Pause />}
            {isPausedView
              ? t("installationProgress.resume")
              : t("installationProgress.pause")}
          </Button>

          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:text-destructive"
            disabled={isStopRequested}
            onClick={() => setConfirmOpen(true)}
          >
            {isStopRequested ? <Loader2 className="animate-spin" /> : <X />}
            {isStopRequested
              ? t("newInstance.cancellingInstall")
              : t("newInstance.cancelInstall")}
          </Button>
        </div>

        {isConfirmOpen && (
          <Confirmation
            title={t("newInstance.cancelConfirmTitle")}
            reversible={false}
            content={[{ text: t("newInstance.cancelConfirmBody") }]}
            buttons={[
              {
                text: t("newInstance.cancelConfirmKeep"),
                color: "secondary",
                onClick: () => setConfirmOpen(false),
              },
              {
                text: t("newInstance.cancelInstall"),
                color: "danger",
                onClick: async () => {
                  setConfirmOpen(false);
                  setStopping(true);
                  onCancel();
                  if (!isQueuedBehind) await cancelActiveInstall();
                },
              },
            ]}
            onClose={() => setConfirmOpen(false)}
          />
        )}
      </div>
    </LazyMotion>
  );
}
