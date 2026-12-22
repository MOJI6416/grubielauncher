import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ILostWorld,
  IWorldBackup,
  WorldBackupProgress,
} from "@/types/WorldBackup";
import { Hint } from "@renderer/components/Hint";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import { countFeature } from "@renderer/features/usage/usage";
import { showFailureToast } from "@renderer/utilities/failures";
import { toast } from "@renderer/utilities/toast";
import {
  BackupProgressBar,
  BackupRow,
  DeleteBackupDialog,
  reportBackupError,
} from "./BackupParts";
import { WorldIcon } from "./WorldIcon";

const api = window.api;

export function LostWorldDetail({
  lost,
  versionPath,
  isVersionRunning,
  onChanged,
  onRestored,
}: {
  lost: ILostWorld;
  versionPath: string;
  isVersionRunning: boolean;
  onChanged: () => void;
  onRestored: (worldPath: string) => void;
}) {
  const { t } = useTranslation();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [progress, setProgress] = useState<WorldBackupProgress | null>(null);
  const [pendingDelete, setPendingDelete] = useState<IWorldBackup | null>(null);
  const backupIds = useMemo(
    () => new Set(lost.backups.map((backup) => backup.id)),
    [lost.backups],
  );

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isRestoring) {
      setProgress(null);
      return;
    }

    return api.events.onWorldBackupProgress((update) => {
      if (update.worldPath === versionPath) setProgress(update);
    });
  }, [isRestoring, versionPath]);

  const handleRestore = async (backup: IWorldBackup) => {
    countFeature("worlds.restore");
    setBusyId(backup.id);
    setIsRestoring(true);

    try {
      const result = await api.worlds.restoreLost(backup.id, versionPath);

      if (result?.ok) {
        toast.success(t("worldBackups.restored"), { subject: lost.name });
        onRestored(result.path);
      } else {
        reportBackupError(
          t,
          result?.error ?? "failed",
          t("worldBackups.restoreError"),
        );
        onChanged();
      }
    } catch (error) {
      showFailureToast(t("worldBackups.restoreError"), error, {
        fallbackDescription: t("worldBackups.failedHint"),
      });
    } finally {
      if (mounted.current) {
        setBusyId(null);
        setIsRestoring(false);
      }
    }
  };

  const handleDelete = async (backup: IWorldBackup) => {
    setBusyId(backup.id);

    try {
      const result = await api.worlds.deleteBackup(backup.id);

      if (result?.ok) toast.success(t("worldBackups.deleted"));
      else
        reportBackupError(
          t,
          result?.error ?? "failed",
          t("worldBackups.deleteError"),
        );
    } catch (error) {
      showFailureToast(t("worldBackups.deleteError"), error, {
        fallbackDescription: t("worldBackups.failedHint"),
      });
    } finally {
      onChanged();
      if (mounted.current) setBusyId(null);
    }
  };

  return (
    <div className="surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2">
      <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 pt-3 pb-3">
        <WorldIcon
          icon={undefined}
          size={44}
          className="size-11 rounded-lg"
          iconClassName="size-5"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Hint content={lost.name} variant="text" truncatedOnly>
            <p className="truncate text-base font-semibold">{lost.name}</p>
          </Hint>
          <Hint
            content={t("worldBackups.lostHint")}
            variant="text"
            truncatedOnly
          >
            <p className="truncate text-body text-muted-foreground">
              {t("worldBackups.lostHint")}
            </p>
          </Hint>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
        {isRestoring && <BackupProgressBar progress={progress} />}

        <div className="-mx-2 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          <RemovalList sourceKeys={backupIds}>
            {lost.backups.map((backup) => (
              <RemovalItem key={backup.id} itemKey={backup.id}>
                <BackupRow
                  backup={backup}
                  isWorking={busyId === backup.id}
                  isBusy={busyId !== null}
                  canRestore={!isVersionRunning}
                  onRestore={() => void handleRestore(backup)}
                  onDelete={() => setPendingDelete(backup)}
                />
              </RemovalItem>
            ))}
          </RemovalList>
        </div>
      </div>

      {pendingDelete && (
        <DeleteBackupDialog
          backup={pendingDelete}
          onConfirm={() => handleDelete(pendingDelete)}
          onClose={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}
