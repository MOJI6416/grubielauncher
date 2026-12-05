import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  installPausedAtom,
  installProgressAtom,
  installSpeedAtom,
} from "./installUi";
import { clampPercent, resolveStagePlan, stageLabelKey } from "./progressModel";
import { useInstallFormatters } from "./useInstallFormatters";
import { Hint } from "@renderer/components/Hint";

export function InstallStageStrip() {
  const { t } = useTranslation();
  const format = useInstallFormatters();
  const progress = useAtomValue(installProgressAtom);
  const speed = useAtomValue(installSpeedAtom);
  const isPaused = useAtomValue(installPausedAtom);

  if (!progress) return null;

  const plan = resolveStagePlan(progress);
  const index = plan.indexOf(progress.stage);
  const percent = clampPercent(progress.progressPercent);
  const indeterminate = Boolean(progress.isIndeterminate);

  return (
    <div className="flex min-w-0 flex-col gap-1.5" role="status" aria-live="polite">
      <div className="flex min-w-0 items-baseline gap-2">
        <Hint content={isPaused ? t("installationProgress.paused") : t(stageLabelKey(progress.stage, progress.operation))} variant="text" truncatedOnly>
          <span className="min-w-0 truncate text-sm font-semibold text-foreground">
            {isPaused
              ? t("installationProgress.paused")
              : t(stageLabelKey(progress.stage, progress.operation))}
          </span>
        </Hint>
        <span className="ml-auto flex shrink-0 items-baseline gap-2 font-mono text-2xs text-faint tabular-nums">
          {index !== -1 && plan.length > 1 && (
            <span>
              {index + 1}/{plan.length}
            </span>
          )}
          {!isPaused && speed !== null && speed > 0 && (
            <span>{format.speed(speed)}</span>
          )}
          <span className="text-muted-foreground">
            {indeterminate ? "…" : `${percent}%`}
          </span>
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10" aria-hidden>
        {indeterminate ? (
          <div className="indeterminate relative size-full" />
        ) : (
          <div
            className="h-full rounded-full bg-info/80 transition-[width] duration-300 ease-swift"
            style={{ width: `${percent}%` }}
          />
        )}
      </div>
    </div>
  );
}
