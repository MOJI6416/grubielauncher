import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { HardDriveDownload, Loader2, Trash } from "@/components/icons";
import {
  IWorldBackup,
  WorldBackupErrorCode,
  WorldBackupProgress,
} from "@/types/WorldBackup";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { Hint } from "@renderer/components/Hint";
import { formatDate, formatRelative } from "@renderer/utilities/date";
import { formatBytes } from "@renderer/utilities/file";
import { progressPercent } from "@renderer/utilities/archiveProgress";
import { showFailureToast } from "@renderer/utilities/failures";
import { splitFirstSentence } from "@renderer/utilities/toast";

export function useSizeLabels(): string[] {
  const { t } = useTranslation();
  return [t("sizes.0"), t("sizes.1"), t("sizes.2"), t("sizes.3"), t("sizes.4")];
}

export function reportBackupError(
  t: TFunction,
  code: WorldBackupErrorCode,
  title: string,
) {
  const { head, tail } = splitFirstSentence(
    code === "failed"
      ? t("worldBackups.failedHint")
      : t(`worldBackups.errors.${code}`),
  );
  showFailureToast(title, undefined, {
    channels: ["worlds:"],
    fallbackDescription: head,
    details: tail,
  });
}

export function BackupProgressBar({
  progress,
}: {
  progress: WorldBackupProgress | null;
}) {
  const { t } = useTranslation();
  const sizeLabels = useSizeLabels();
  const value = progress
    ? progressPercent(progress.processedBytes, progress.totalBytes)
    : 0;

  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <div className="flex min-w-0 items-center gap-2 text-body">
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {progress
            ? t(`worldBackups.progress.${progress.phase}`)
            : t("worldBackups.longOperation")}
        </span>
        {progress && progress.totalBytes > 0 && (
          <span className="shrink-0 text-xs whitespace-nowrap text-faint tabular-nums">
            {formatBytes(progress.processedBytes, sizeLabels, 1)} /{" "}
            {formatBytes(progress.totalBytes, sizeLabels, 1)} · {value}%
          </span>
        )}
      </div>
      {progress ? (
        <Progress value={value} max={100} className="h-1" />
      ) : (
        <div className="indeterminate h-1 rounded-full bg-info/15" />
      )}
    </div>
  );
}

export function BackupRow({
  backup,
  isWorking,
  isBusy,
  canRestore,
  onRestore,
  onDelete,
}: {
  backup: IWorldBackup;
  isWorking: boolean;
  isBusy: boolean;
  canRestore: boolean;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const sizeLabels = useSizeLabels();

  return (
    <div
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key !== "Delete" || isBusy) return;
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onDelete();
      }}
      className="flex h-12 min-w-0 items-center gap-3 rounded-lg px-2 transition-colors outline-none hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <Hint
          variant="text"
          content={
            backup.createdAt
              ? formatDate(new Date(backup.createdAt))
              : undefined
          }
        >
          <span className="truncate text-sm font-medium">
            {backup.createdAt
              ? formatRelative(new Date(backup.createdAt))
              : t("worldBackups.unknownDate")}
          </span>
        </Hint>
        <span className="truncate text-xs text-muted-foreground">
          <span
            className={cn(
              (backup.trigger === "preRestore" ||
                backup.trigger === "preEdit") &&
                "text-warning",
            )}
          >
            {t(`worldBackups.triggers.${backup.trigger}`)}
          </span>
          {" · "}
          <span className="tabular-nums">
            {formatBytes(backup.size, sizeLabels, 1)}
          </span>
        </span>
      </div>

      <Button
        variant="outline"
        size="xs"
        className="shrink-0"
        disabled={isBusy || !canRestore}
        onClick={onRestore}
      >
        {isWorking ? (
          <Loader2 className="animate-spin" />
        ) : (
          <HardDriveDownload />
        )}
        {t("worldBackups.restore")}
      </Button>

      <Hint content={isBusy ? undefined : t("common.delete")}>
        <Button
          variant="ghost"
          size="icon-xs"
          className="shrink-0 text-muted-foreground hover:text-destructive"
          disabled={isBusy}
          aria-label={t("common.delete")}
          onClick={onDelete}
        >
          <Trash />
        </Button>
      </Hint>
    </div>
  );
}

export function DeleteBackupDialog({
  backup,
  onConfirm,
  onClose,
}: {
  backup: IWorldBackup;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  return (
    <Confirmation
      title={t("worldBackups.deleteQuestion")}
      reversible={false}
      content={[
        {
          text: t("worldBackups.deleteConfirmDated", {
            date: backup.createdAt
              ? formatDate(new Date(backup.createdAt))
              : t("worldBackups.unknownDate"),
          }),
        },
      ]}
      buttons={[
        {
          text: t("common.delete"),
          color: "danger",
          onClick: async () => {
            onClose();
            await onConfirm();
          },
        },
        {
          text: t("common.cancel"),
          color: "secondary",
          onClick: onClose,
        },
      ]}
      onClose={onClose}
    />
  );
}
