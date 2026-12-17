import { useMemo, useRef, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  FolderOpen,
  Loader2,
  Package,
  PackagePlus,
  Search,
  Trash,
} from "@/components/icons";
import { IWorld } from "@/types/World";
import { IProject, ProjectType } from "@/types/ModManager";
import { Version } from "@renderer/classes/Version";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Hint } from "@renderer/components/Hint";
import { settingsAtom } from "@renderer/stores/atoms";
import { toFileUrl } from "@renderer/utilities/exportVersion";
import { showFailureToast } from "@renderer/utilities/failures";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { toast } from "@renderer/utilities/toast";
import { DatapackOption } from "./useWorldsData";
import { splitDatapacks } from "./worldFacts";
import { removeWithUndo } from "@renderer/utilities/removeWithUndo";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import { bumpInstanceDataRevision } from "@renderer/features/instances/instanceRevision";
import { countFeature } from "@renderer/features/usage/usage";
import { displayTitle } from "@renderer/features/mods/titles";
import { supportsDatapacks } from "@renderer/features/mods/catalogAvailability";
import { WorldCatalog } from "./WorldCatalog";
import { installCatalogDatapack } from "./worldCatalogInstall";

const api = window.api;

export function WorldDatapacksTab({
  world,
  version,
  options,
  disabled,
  lockReason,
  onChange,
}: {
  world: IWorld;
  version: Version;
  options: DatapackOption[];
  disabled: boolean;
  lockReason?: string;
  onChange: (datapacks: string[]) => void;
}) {
  const { t } = useTranslation();
  const settings = useAtomValue(settingsAtom);
  const [picked, setPicked] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const [installing, setInstalling] = useState<string | null>(null);
  const [installedIds, setInstalledIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const hasCatalog = supportsDatapacks(version.version.version.id);

  const installed = useMemo(
    () =>
      splitDatapacks(
        world.datapacks,
        world.enabledDatapacks,
        world.disabledDatapacks,
      ),
    [world.datapacks, world.enabledDatapacks, world.disabledDatapacks],
  );

  const installedSet = useMemo(
    () => new Set(world.datapacks),
    [world.datapacks],
  );
  const latestDatapacks = useRef(world.datapacks);
  latestDatapacks.current = world.datapacks;

  const selected = options.find((option) => option.filename === picked);

  const titleOf = (filename: string) =>
    options.find((option) => option.filename === filename)?.mod.title ?? null;

  const add = async (option: DatapackOption) => {
    if (installedSet.has(option.filename)) return;
    countFeature("worlds.datapack");

    setBusy(option.filename);

    try {
      const targetPath = api.path.join(
        world.path,
        "datapacks",
        option.filename,
      );

      let sourcePath = option.path;

      if (!(await api.fs.pathExists(sourcePath))) {
        if (!option.file.url || option.file.url.startsWith("blocked::")) {
          toast.error(t("worlds.datapackUnavailable"));
          return;
        }

        await api.fs.ensure(api.path.join(option.path, ".."));
        await api.file.download(
          [
            {
              destination: option.path,
              group: "mods",
              url: option.file.localPath
                ? toFileUrl(option.file.localPath)
                : option.file.url,
              sha1: option.file.sha1,
              size: option.file.size,
            },
          ],
          settings.downloadLimit,
        );

        sourcePath = option.path;
      }

      if (!(await api.fs.pathExists(sourcePath))) {
        toast.error(t("worlds.datapackUnavailable"));
        return;
      }

      if (!(await api.fs.copy(sourcePath, targetPath))) {
        showFailureToast(t("worlds.datapackAddError"), undefined, {
          channels: ["fs:copy"],
        });
        return;
      }

      onChange([...world.datapacks, option.filename]);
      setPicked("");
      toast.success(t("worlds.datapackAdded"));
    } catch (error) {
      showFailureToast(t("worlds.datapackAddError"), error, {
        channels: ["fs:", "file:download"],
      });
    } finally {
      setBusy(null);
    }
  };

  const remove = async (filename: string) => {
    setBusy(filename);

    try {
      await removeWithUndo({
        target: api.path.join(world.path, "datapacks", filename),
        parkDir: api.path.join(world.path, "..", ".."),
        title: t("worlds.datapackRemoved"),
        subject: titleOf(filename) ?? filename,
        failTitle: t("worlds.datapackRemoveError"),
        onRemoved: () =>
          onChange(
            latestDatapacks.current.filter((entry) => entry !== filename),
          ),
        onRestored: () => {
          if (!latestDatapacks.current.includes(filename)) {
            onChange([...latestDatapacks.current, filename]);
          }
          bumpInstanceDataRevision();
        },
      });
    } finally {
      setBusy(null);
    }
  };

  const installFromCatalog = async (project: IProject) => {
    setInstalling(project.id);

    try {
      const outcome = await installCatalogDatapack(
        version,
        world.path,
        latestDatapacks.current,
        project,
        settings,
      );

      if (outcome.status === "installed") {
        countFeature("mods.install");
        countFeature("worlds.datapack");
        onChange([...latestDatapacks.current, outcome.name]);
        setInstalledIds((previous) => new Set([...previous, project.id]));
        toast.success(t("worlds.datapackAdded"), {
          subject: displayTitle(project.title),
        });
      } else if (outcome.status === "already") {
        setInstalledIds((previous) => new Set([...previous, project.id]));
        toast.info(t("worldCatalog.alreadyInWorld"), {
          subject: displayTitle(project.title),
        });
      } else if (outcome.status === "noVersion") {
        toast.warning(t("worldCatalog.noVersion"), {
          subject: version.version.version.id,
        });
      } else if (outcome.status === "blocked") {
        toast.warning(t("worldCatalog.blocked"), {
          subject: displayTitle(project.title),
          description: t("worldCatalog.blockedHint"),
          action: {
            label: t("worldCatalog.openPage"),
            onClick: () =>
              void api.shell.openExternal(outcome.url).catch(ignoreFailure),
          },
        });
      } else {
        showFailureToast(t("worlds.datapackAddError"), undefined, {
          channels: ["file:download", "modManager:getVersions"],
        });
      }
    } catch (error) {
      showFailureToast(t("worlds.datapackAddError"), error, {
        channels: ["file:download", "modManager:getVersions"],
      });
    } finally {
      setInstalling(null);
    }
  };

  const openFolder = async () => {
    try {
      const folder = api.path.join(world.path, "datapacks");
      await api.fs.ensure(folder);
      await api.shell.openPath(folder);
    } catch (error) {
      showFailureToast(t("worlds.openDatapacksFolderError"), error, {
        channels: ["fs:", "shell:"],
      });
    }
  };

  if (browsing) {
    return (
      <WorldCatalog
        projectType={ProjectType.DATAPACK}
        version={version}
        busyId={installing}
        installedIds={installedIds}
        blockedReason={disabled ? lockReason : undefined}
        onInstall={(project) => void installFromCatalog(project)}
        onClose={() => setBrowsing(false)}
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 items-center gap-2">
        {hasCatalog && (
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            disabled={disabled}
            onClick={() => setBrowsing(true)}
          >
            <Search />
            {t("worldCatalog.findDatapacks")}
          </Button>
        )}

        {options.length > 0 && (
          <Select
            value={picked}
            disabled={disabled}
            onValueChange={(value) => setPicked(value || "")}
          >
            <SelectTrigger size="sm" className="min-w-0 flex-1">
              <SelectValue placeholder={t("worlds.datapackPick")} />
            </SelectTrigger>
            <SelectContent position="popper">
              {options.map((option) => (
                <SelectItem
                  key={`${option.filename}:${option.mod.id}`}
                  value={option.filename}
                  disabled={installedSet.has(option.filename)}
                >
                  <span className="flex max-w-80 min-w-0 items-center gap-2">
                    <span className="flex size-5 shrink-0 items-center justify-center overflow-hidden rounded bg-surface-3 text-faint">
                      {option.mod.iconUrl ? (
                        <img
                          src={option.mod.iconUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Package className="size-3" />
                      )}
                    </span>
                    <Hint content={option.mod.title} variant="text" truncatedOnly>
                      <span className="min-w-0 truncate">{option.mod.title}</span>
                    </Hint>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {options.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            disabled={disabled || !selected || busy !== null}
            onClick={() => selected && void add(selected)}
          >
            {busy === picked && picked ? (
              <Loader2 className="animate-spin" />
            ) : (
              <PackagePlus />
            )}
            {t("worlds.datapackAdd")}
          </Button>
        )}

        <Hint content={t("worlds.openDatapacksFolder")}>
          <Button
            variant="outline"
            size="icon-sm"
            className="ml-auto shrink-0"
            aria-label={t("worlds.openDatapacksFolder")}
            onClick={() => void openFolder()}
          >
            <FolderOpen />
          </Button>
        </Hint>
      </div>

      {installed.length === 0 ? (
        <Empty className="min-h-0 flex-1">
          <EmptyHeader>
            <EmptyTitle>{t("worlds.noDatapacks")}</EmptyTitle>
            <EmptyDescription>{t("worlds.noDatapacksHint")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="-mx-2 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          <RemovalList sourceKeys={installedSet}>
            {installed.map((entry) => {
              const title = titleOf(entry.name);

              return (
                <RemovalItem key={entry.name} itemKey={entry.name}>
                  <div
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (
                        event.key !== "Delete" ||
                        disabled ||
                        busy !== null
                      ) {
                        return;
                      }
                      if (event.target !== event.currentTarget) return;
                      event.preventDefault();
                      void remove(entry.name);
                    }}
                    className="group flex h-12 min-w-0 items-center gap-3 rounded-lg px-2 transition-colors outline-none hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-faint">
                      <Package className="size-4" />
                    </span>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <Hint
                        content={title ?? entry.name}
                        variant="text"
                        truncatedOnly
                      >
                        <span
                          className={cn(
                            "truncate text-sm font-medium",
                            !title && "font-mono text-body",
                          )}
                        >
                          {title ?? entry.name}
                        </span>
                      </Hint>
                      {title && (
                        <Hint content={entry.name} variant="text" truncatedOnly>
                          <span className="truncate font-mono text-xs text-faint">
                            {entry.name}
                          </span>
                        </Hint>
                      )}
                    </div>

                    {entry.state !== "enabled" && (
                      <Hint
                        content={
                          entry.state === "unknown"
                            ? t("worlds.datapackPendingHint")
                            : undefined
                        }
                      >
                        <span
                          className={cn(
                            "shrink-0 text-xs",
                            entry.state === "unknown"
                              ? "text-warning"
                              : "text-muted-foreground",
                          )}
                        >
                          {t(`worlds.datapackState.${entry.state}`)}
                        </span>
                      </Hint>
                    )}

                    <Hint
                      content={
                        disabled || busy !== null ? undefined : t("common.delete")
                      }
                    >
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        disabled={disabled || busy !== null}
                        aria-label={t("common.delete")}
                        onClick={() => void remove(entry.name)}
                      >
                        {busy === entry.name ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <Trash />
                        )}
                      </Button>
                    </Hint>
                  </div>
                </RemovalItem>
              );
            })}
          </RemovalList>
        </div>
      )}
    </div>
  );
}
