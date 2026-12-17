import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  FolderOpen,
  HardDriveDownload,
  Loader2,
  Plus,
  Trash,
  TriangleAlert,
} from "@/components/icons";
import { IWorld } from "@/types/World";
import {
  IWorldBackup,
  IWorldPreservedCopy,
  WorldBackupErrorCode,
  WorldBackupProgress,
  normalizeWorldBackupKeep,
} from "@/types/WorldBackup";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import { HelpHint } from "@renderer/components/layout/HelpHint";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { Hint } from "@renderer/components/Hint";
import { settingsAtom } from "@renderer/stores/atoms";
import { formatDate, formatRelative } from "@renderer/utilities/date";
import { formatBytes } from "@renderer/utilities/file";
import { holdBusy } from "@renderer/utilities/busy";
import { progressPercent } from "@renderer/utilities/archiveProgress";
import { showFailureToast } from "@renderer/utilities/failures";
import { splitFirstSentence, toast } from "@renderer/utilities/toast";
import { backupFreshness } from "./worldFacts";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import { formatDuration } from "@renderer/utilities/duration";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

export function WorldBackupsTab({
  world,
  isVersionRunning,
  onChanged,
}: {
  world: IWorld;
  isVersionRunning: boolean;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const settings = useAtomValue(settingsAtom);

  const [backups, setBackups] = useState<IWorldBackup[]>([]);
  const backupIds = useMemo(
    () => new Set(backups.map((backup) => backup.id)),
    [backups],
  );
  const [preserved, setPreserved] = useState<IWorldPreservedCopy[]>([]);
  const preservedPaths = useMemo(
    () => new Set(preserved.map((copy) => copy.path)),
    [preserved],
  );
  const [skipReason, setSkipReason] = useState<WorldBackupErrorCode | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [progress, setProgress] = useState<WorldBackupProgress | null>(null);
  const [pendingRestore, setPendingRestore] = useState<IWorldBackup | null>(
    null,
  );
  const [pendingDelete, setPendingDelete] = useState<IWorldBackup | null>(null);
  const [pendingPreserved, setPendingPreserved] =
    useState<IWorldPreservedCopy | null>(null);

  const keep = normalizeWorldBackupKeep(settings.worldBackupKeep);
  const isBusy = isCreating || busyId !== null;

  const creatingRef = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isBusy) {
      setProgress(null);
      return;
    }

    return api.events.onWorldBackupProgress((update) => {
      if (update.worldPath === world.path) setProgress(update);
    });
  }, [isBusy, world.path]);

  const sizeLabels = [
    t("sizes.0"),
    t("sizes.1"),
    t("sizes.2"),
    t("sizes.3"),
    t("sizes.4"),
  ];

  const load = useCallback(async () => {
    try {
      const result = await api.worlds.listBackups(world.path);
      if (!mounted.current) return;

      setBackups(result?.backups ?? []);
      setSkipReason(result?.skipReason ?? null);
      setPreserved(result?.preserved ?? []);
    } catch (error) {
      console.error(error);
      if (!mounted.current) return;

      setBackups([]);
      setSkipReason(null);
      setPreserved([]);
    } finally {
      if (mounted.current) setIsLoading(false);
    }
  }, [world.path]);

  useEffect(() => {
    setIsLoading(true);
    void load();
  }, [load]);

  const reportError = (code: WorldBackupErrorCode, title: string) => {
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
  };

  const handleCreate = async () => {
    if (creatingRef.current) return;
    countFeature("worlds.backup");

    creatingRef.current = true;
    const startedAt = Date.now();
    setIsCreating(true);

    try {
      const result = await api.worlds.createBackup(world.path, keep);

      if (result?.ok) toast.success(t("worldBackups.created"));
      else
        reportError(result?.error ?? "failed", t("worldBackups.createError"));
    } catch (error) {
      showFailureToast(t("worldBackups.createError"), error, {
        fallbackDescription: t("worldBackups.failedHint"),
      });
    } finally {
      await load();
      onChanged();
      await holdBusy(startedAt);
      creatingRef.current = false;
      if (mounted.current) setIsCreating(false);
    }
  };

  const handleRestore = async (backup: IWorldBackup) => {
    countFeature("worlds.restore");
    setBusyId(backup.id);

    try {
      const result = await api.worlds.restoreBackup(
        backup.id,
        world.path,
        keep,
      );

      if (result?.ok) {
        if (result.preservedPath) {
          const preservedPath = result.preservedPath;
          toast.warning(t("worldBackups.restoredNoSafety"), {
            description: t("worldBackups.restoredNoSafetyHint"),
            action: {
              label: t("worlds.openFolder"),
              onClick: () => void api.shell.openPath(preservedPath),
            },
          });
        } else {
          toast.success(t("worldBackups.restored"), {
            description: result.safetyBackupId
              ? t("worldBackups.restoredSafety")
              : undefined,
          });
        }

        onChanged();
      } else {
        reportError(result?.error ?? "failed", t("worldBackups.restoreError"));
      }
    } catch (error) {
      showFailureToast(t("worldBackups.restoreError"), error, {
        fallbackDescription: t("worldBackups.failedHint"),
      });
    } finally {
      await load();
      if (mounted.current) setBusyId(null);
    }
  };

  const handleDelete = async (backup: IWorldBackup) => {
    setBusyId(backup.id);

    try {
      const result = await api.worlds.deleteBackup(backup.id);

      if (result?.ok) toast.success(t("worldBackups.deleted"));
      else
        reportError(result?.error ?? "failed", t("worldBackups.deleteError"));
    } catch (error) {
      showFailureToast(t("worldBackups.deleteError"), error, {
        fallbackDescription: t("worldBackups.failedHint"),
      });
    } finally {
      await load();
      onChanged();
      if (mounted.current) setBusyId(null);
    }
  };

  const handleDeletePreserved = async (copy: IWorldPreservedCopy) => {
    setBusyId(copy.path);

    try {
      const result = await api.worlds.deletePreserved(copy.path);

      if (result?.ok) toast.success(t("worldBackups.preservedDeleted"));
      else
        reportError(result?.error ?? "failed", t("worldBackups.deleteError"));
    } catch (error) {
      showFailureToast(t("worldBackups.deleteError"), error, {
        fallbackDescription: t("worldBackups.failedHint"),
      });
    } finally {
      await load();
      if (mounted.current) setBusyId(null);
    }
  };

  const freshnessLabel = (backup: IWorldBackup) => {
    const freshness = backupFreshness(backup.createdAt, world.lastPlayed);
    if (!freshness) return null;
    if (!freshness.losesProgress) return t("worldBackups.coversLastSession");
    return t("worldBackups.behindWorld", {
      time: formatDuration(Math.floor(freshness.deltaMs / 1000), {
        withSeconds: true,
      }),
    });
  };

  const progressValue = progress
    ? progressPercent(progress.processedBytes, progress.totalBytes)
    : 0;

  const totalSize = backups.reduce((sum, entry) => sum + entry.size, 0);
  const status = [
    settings.autoWorldBackup
      ? t("worldBackups.autoOn", { keep })
      : t("worldBackups.autoOff"),
    backups.length > 0 ? formatBytes(totalSize, sizeLabels, 1) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <div className="flex h-full min-h-0 flex-col gap-3">
        <div className="flex shrink-0 items-center gap-3">
          <Hint content={status} variant="text" truncatedOnly>
            <p className="min-w-0 flex-1 truncate text-body text-muted-foreground">
              {status}
            </p>
          </Hint>

          <Hint
            content={
              isVersionRunning
                ? t("worldBackups.errors.versionRunning")
                : undefined
            }
          >
            <span className="shrink-0">
              <Button
                variant="outline"
                size="sm"
                disabled={isBusy || isVersionRunning}
                onClick={() => void handleCreate()}
              >
                {isCreating ? <Loader2 className="animate-spin" /> : <Plus />}
                {t("worldBackups.create")}
              </Button>
            </span>
          </Hint>
        </div>

        {skipReason && settings.autoWorldBackup && (
          <Alert variant="destructive" className="shrink-0">
            <TriangleAlert />
            <AlertDescription>
              {t(`worldBackups.errors.${skipReason}`)}
            </AlertDescription>
          </Alert>
        )}

        {isBusy && (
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
                  {formatBytes(progress.totalBytes, sizeLabels, 1)} ·{" "}
                  {progressValue}%
                </span>
              )}
            </div>
            {progress ? (
              <Progress value={progressValue} max={100} className="h-1" />
            ) : (
              <div className="indeterminate h-1 rounded-full bg-info/15" />
            )}
          </div>
        )}

        {isLoading ? (
          <BackupRowsSkeleton />
        ) : backups.length === 0 && preserved.length === 0 ? (
          <Empty className="min-h-0 flex-1">
            <EmptyHeader>
              <EmptyTitle>{t("worldBackups.empty")}</EmptyTitle>
              <EmptyDescription>{t("worldBackups.emptyHint")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="-mx-2 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
            <RemovalList sourceKeys={backupIds}>
              {backups.map((backup) => (
                <RemovalItem key={backup.id} itemKey={backup.id}>
                  <div
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key !== "Delete" || isBusy) return;
                      if (event.target !== event.currentTarget) return;
                      event.preventDefault();
                      setPendingDelete(backup);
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
                      disabled={isBusy || isVersionRunning}
                      onClick={() => setPendingRestore(backup)}
                    >
                      {busyId === backup.id ? (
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
                        onClick={() => setPendingDelete(backup)}
                      >
                        <Trash />
                      </Button>
                    </Hint>
                  </div>
                </RemovalItem>
              ))}
            </RemovalList>

            {preserved.length > 0 && (
              <div className="mt-2 flex flex-col gap-0.5">
                <div className="flex h-8 items-center gap-1.5 px-2">
                  <p className="text-sm font-semibold">
                    {t("worldBackups.preservedTitle")}
                  </p>
                  <HelpHint content={t("worldBackups.preservedHint")} />
                </div>

                <RemovalList sourceKeys={preservedPaths}>
                  {preserved.map((copy) => (
                    <RemovalItem key={copy.path} itemKey={copy.path}>
                      <div
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key !== "Delete" || isBusy) return;
                          if (event.target !== event.currentTarget) return;
                          event.preventDefault();
                          setPendingPreserved(copy);
                        }}
                        className="flex h-12 min-w-0 items-center gap-3 rounded-lg px-2 transition-colors outline-none hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-sm font-medium">
                            {copy.createdAt
                              ? formatDate(new Date(copy.createdAt))
                              : t("worldBackups.unknownDate")}
                          </span>
                          <span className="truncate text-xs text-muted-foreground tabular-nums">
                            {formatBytes(copy.size, sizeLabels, 1)}
                          </span>
                        </div>

                        <Button
                          variant="outline"
                          size="xs"
                          className="shrink-0"
                          disabled={isBusy}
                          onClick={() => void api.shell.openPath(copy.path)}
                        >
                          <FolderOpen />
                          {t("worlds.openFolder")}
                        </Button>

                        <Hint content={isBusy ? undefined : t("common.delete")}>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            className="shrink-0 text-muted-foreground hover:text-destructive"
                            disabled={isBusy}
                            aria-label={t("common.delete")}
                            onClick={() => setPendingPreserved(copy)}
                          >
                            {busyId === copy.path ? (
                              <Loader2 className="animate-spin" />
                            ) : (
                              <Trash />
                            )}
                          </Button>
                        </Hint>
                      </div>
                    </RemovalItem>
                  ))}
                </RemovalList>
              </div>
            )}
          </div>
        )}
      </div>

      {pendingRestore && (
        <Confirmation
          title={t("worldBackups.restoreQuestion")}
          content={[
            {
              text: t("worldBackups.restoreConfirmDated", {
                date: pendingRestore.createdAt
                  ? formatDate(new Date(pendingRestore.createdAt))
                  : t("worldBackups.unknownDate"),
              }),
              color: "warning",
            },
            ...(freshnessLabel(pendingRestore)
              ? [
                  {
                    text: freshnessLabel(pendingRestore)!,
                    color: "default" as const,
                  },
                ]
              : []),
            { text: t("worldBackups.restoreConfirmSafety"), color: "default" },
          ]}
          buttons={[
            {
              text: t("worldBackups.restore"),
              color: "danger",
              onClick: async () => {
                const target = pendingRestore;
                setPendingRestore(null);
                await handleRestore(target);
              },
            },
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setPendingRestore(null),
            },
          ]}
          onClose={() => setPendingRestore(null)}
        />
      )}

      {pendingDelete && (
        <Confirmation
          title={t("worldBackups.deleteQuestion")}
          reversible={false}
          content={[
            {
              text: t("worldBackups.deleteConfirmDated", {
                date: pendingDelete.createdAt
                  ? formatDate(new Date(pendingDelete.createdAt))
                  : t("worldBackups.unknownDate"),
              }),
            },
          ]}
          buttons={[
            {
              text: t("common.delete"),
              color: "danger",
              onClick: async () => {
                const target = pendingDelete;
                setPendingDelete(null);
                await handleDelete(target);
              },
            },
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setPendingDelete(null),
            },
          ]}
          onClose={() => setPendingDelete(null)}
        />
      )}

      {pendingPreserved && (
        <Confirmation
          title={t("worldBackups.preservedDeleteQuestion")}
          reversible={false}
          content={[{ text: t("worldBackups.preservedDeleteConfirm") }]}
          buttons={[
            {
              text: t("common.delete"),
              color: "danger",
              onClick: async () => {
                const target = pendingPreserved;
                setPendingPreserved(null);
                await handleDeletePreserved(target);
              },
            },
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setPendingPreserved(null),
            },
          ]}
          onClose={() => setPendingPreserved(null)}
        />
      )}
    </>
  );
}

const BACKUP_TITLE_WIDTHS = ["w-28", "w-24", "w-32"];

function BackupRowsSkeleton() {
  return (
    <div
      aria-busy
      className="-mx-2 flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden"
    >
      {BACKUP_TITLE_WIDTHS.map((width) => (
        <div
          key={width}
          className="flex h-12 min-w-0 shrink-0 items-center gap-3 rounded-lg px-2"
        >
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-5 items-center">
              <Skeleton className={cn("h-3 rounded", width)} />
            </div>
            <div className="flex h-4 items-center">
              <Skeleton className="h-2.5 w-36 rounded" />
            </div>
          </div>
          <Skeleton className="h-7 w-24 shrink-0 rounded-lg" />
          <div className="flex size-7 shrink-0 items-center justify-center">
            <Skeleton className="size-3.5 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}
