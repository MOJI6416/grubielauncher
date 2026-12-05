import { useTranslation } from "react-i18next";
import { Loader2 } from "@/components/icons";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { ModpackDownloadStage } from "./downloadModpack";
import { Hint } from "@renderer/components/Hint";

export function PackStageProgress({
  stage,
  progressPercent,
  extractPercent,
}: {
  stage: Exclude<ModpackDownloadStage, null>;
  progressPercent: number;
  extractPercent: number | null;
}) {
  const { t } = useTranslation();
  const label =
    stage === "extract"
      ? t("modManager.extracting")
      : t("downloadProgress.title");
  const percent = stage === "download" ? progressPercent : extractPercent;

  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-2 text-body text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        <Hint content={label} variant="text" truncatedOnly>
          <span className="min-w-0 flex-1 truncate">{label}</span>
        </Hint>
        {percent !== null && (
          <span className="text-foreground tabular-nums">{percent}%</span>
        )}
      </div>
      <Progress
        value={percent ?? 100}
        max={100}
        className={cn(
          "h-1.5",
          percent === null &&
            "[&_[data-slot=progress-indicator]]:animate-pulse",
        )}
      />
    </div>
  );
}
