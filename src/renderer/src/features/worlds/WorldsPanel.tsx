import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { getDefaultStore, useAtomValue } from "jotai";
import { historyAtom } from "@renderer/navigation/store";
import { forwardRoute } from "@renderer/navigation/history";
import { instanceKey } from "@renderer/features/instances/selectors";
import { useTranslation } from "react-i18next";
import {
  Blocks,
  FolderOpen,
  Import,
  Loader2,
  Skull,
} from "@/components/icons";
import { IWorld } from "@/types/World";
import { ILocalProject, IProject, ProjectType } from "@/types/ModManager";
import { ISchematicFile } from "@/types/Schematic";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { SortMenu } from "@renderer/components/SortMenu";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import { useEntranceWave } from "@renderer/utilities/useEntranceWave";
import { cn } from "@/lib/utils";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import type { RunGameParams } from "@renderer/features/launch/types";
import { bumpInstanceDataRevision } from "@renderer/features/instances/instanceRevision";
import {
  consolesAtom,
  isOwnInstanceAtom,
  selectedVersionAtom,
  settingsAtom,
} from "@renderer/stores/atoms";
import { formatBytes } from "@renderer/utilities/file";
import { formatRelative } from "@renderer/utilities/date";
import { showFailureToast } from "@renderer/utilities/failures";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { worldDisplayStats } from "@renderer/utilities/worldStats";
import { toast } from "@renderer/utilities/toast";
import { displayTitle } from "@renderer/features/mods/titles";
import {
  availableWorldFilters,
  buildWorldList,
  countWorldFilters,
  duplicateWorldNames,
  matchesWorldQuery,
  pickSelectedFolder,
  WORLD_SORTS,
  WorldFilter,
  WorldSort,
} from "./worldsList";
import { useDatapackOptions, useWorldsData } from "./useWorldsData";
import { WorldDetail } from "./WorldDetail";
import { LostWorldDetail } from "./LostWorldDetail";
import { WorldIcon } from "./WorldIcon";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import { useWorldActions, WorldMenuItems } from "./worldActions";
import { countFeature } from "@renderer/features/usage/usage";
import { WorldCatalog } from "./WorldCatalog";
import { installCatalogWorld } from "./worldCatalogInstall";
import { SchematicsView, useSchematics } from "./SchematicsView";
import { adoptCatalogWorlds } from "./catalogWorlds";
import { SearchField } from "@renderer/components/SearchField";
import { WorldsSkeleton } from "./WorldsSkeleton";
import { WorldDropZone } from "./WorldDropZone";

type PanelView = "worlds" | "schematics";

const api = window.api;

export function Worlds({
  onClose,
  runGame,
  mods,
}: {
  onClose: (isFull?: boolean) => void;
  runGame: (params: RunGameParams) => Promise<void>;
  mods?: ILocalProject[];
}) {
  const version = useAtomValue(selectedVersionAtom);
  const isOwner = useAtomValue(isOwnInstanceAtom);
  const consoles = useAtomValue(consolesAtom);
  const settings = useAtomValue(settingsAtom);
  const { t, i18n } = useTranslation();
  const [view, setView] = useState<PanelView>("worlds");
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogBusy, setCatalogBusy] = useState<string | null>(null);
  const schematics = useSchematics(version);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<WorldFilter>("all");
  const [sort, setSort] = useState<WorldSort>("recent");
  const [chunksReturn] = useState(() => {
    const next = forwardRoute(getDefaultStore().get(historyAtom));
    return next?.name === "chunks" &&
      version &&
      next.id === instanceKey(version)
      ? next.world
      : null;
  });
  const [selected, setSelected] = useState<string | null>(chunksReturn);
  const [selectedLost, setSelectedLost] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [renameRequest, setRenameRequest] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const keepFocusRef = useRef(false);
  const adoptedRef = useRef<string | null>(null);

  const {
    worlds,
    setWorlds,
    status,
    sizes,
    backups,
    lost,
    reload,
    reloadCounters,
    refreshWorld,
  } = useWorldsData(version);
  const datapackOptions = useDatapackOptions(version, mods);

  const sizeLabels = [
    t("sizes.0"),
    t("sizes.1"),
    t("sizes.2"),
    t("sizes.3"),
    t("sizes.4"),
  ];

  const playTime = useMemo(() => {
    const map: Record<string, number> = {};
    for (const world of worlds) {
      map[world.folderName] = worldDisplayStats(world.statistics).playTimeTicks;
    }
    return map;
  }, [worlds]);

  const items = useMemo(
    () =>
      buildWorldList({
        worlds,
        sizes,
        backups,
        playTime,
        query,
        filter,
        sort,
      }),
    [worlds, sizes, backups, playTime, query, filter, sort],
  );

  const searched = useMemo(
    () => worlds.filter((world) => matchesWorldQuery(world, query)),
    [worlds, query],
  );
  const filters = useMemo(() => availableWorldFilters(worlds), [worlds]);
  const filterCounts = useMemo(() => countWorldFilters(searched), [searched]);
  const ambiguousNames = useMemo(() => duplicateWorldNames(worlds), [worlds]);
  const worldPaths = useMemo(
    () => new Set(worlds.map((world) => world.path)),
    [worlds],
  );

  const revealWorld = useCallback((folderName: string) => {
    setQuery("");
    setFilter("all");
    setCatalogOpen(false);
    setSelectedLost(null);
    setSelected(folderName);
  }, []);

  const lostWorld = lost.find((entry) => entry.key === selectedLost) ?? null;
  const needle = query.trim().toLowerCase();
  const visibleLost =
    filter === "all"
      ? lost.filter((entry) => entry.name.toLowerCase().includes(needle))
      : [];
  const selectedFolder = pickSelectedFolder(items, selected);
  const selectedWorld =
    worlds.find((world) => world.folderName === selectedFolder) ?? null;

  const isVersionRunning = consoles.consoles.some(
    (gameConsole) =>
      gameConsole.versionName === version?.version.name &&
      gameConsole.status === "running",
  );

  const onWorldRemoved = useCallback(
    (world: IWorld) => {
      setWorlds((previous) =>
        previous.filter((entry) => entry.path !== world.path),
      );
      setSelected(null);
      void reloadCounters();
      bumpInstanceDataRevision();
    },
    [reloadCounters, setWorlds],
  );

  useEffect(() => {
    if (!version || !isOwner || isVersionRunning || status !== "ready") return;
    if (adoptedRef.current === version.versionPath) return;
    const hasEntries = (version.version.loader.mods ?? []).some(
      (mod) => mod.projectType === ProjectType.WORLD,
    );
    if (!hasEntries && !worlds.some((world) => world.isDownloaded)) return;
    adoptedRef.current = version.versionPath;
    void adoptCatalogWorlds(version).catch(ignoreFailure);
  }, [isOwner, isVersionRunning, status, version, worlds]);

  const actions = useWorldActions({
    version,
    isOwner,
    isVersionRunning,
    takenNames: worlds.map((entry) => entry.name),
    onRemoved: onWorldRemoved,
    onRestored: (world) => {
      revealWorld(world.folderName);
      bumpInstanceDataRevision();
    },
    onDuplicated: (folderName) => {
      revealWorld(folderName);
      bumpInstanceDataRevision();
    },
    onPatched: (world, patch) =>
      setWorlds((previous) =>
        previous.map((entry) =>
          entry.path === world.path ? { ...entry, ...patch } : entry,
        ),
      ),
  });

  const requestRename = useCallback((world: IWorld) => {
    keepFocusRef.current = true;
    setSelected(world.folderName);
    setRenameRequest(world.path);
  }, []);
  const onRenameHandled = useCallback(() => setRenameRequest(null), []);

  const isResultWave = useEntranceWave(status === "loading");

  const importBlockedReason = isVersionRunning
    ? t("worlds.disabledWhileRunning")
    : !isOwner
      ? t("worlds.notOwnerHint")
      : undefined;

  const importArchives = useCallback(
    async (archives: string[]) => {
      if (!version) return;
      countFeature("worlds.import");

      setIsImporting(true);

      try {
        for (const archive of archives) {
          const result = await api.worlds.import(archive, version.versionPath);

          if (result?.ok) {
            toast.success(t("worlds.imported"), { subject: result.name });
            revealWorld(api.path.basename(result.path));
            bumpInstanceDataRevision();
          } else {
            showFailureToast(t("worlds.importError"), undefined, {
              subject:
                archives.length > 1 ? api.path.basename(archive) : undefined,
              channels: ["worlds:import"],
              fallbackDescription: t(
                `worlds.transferErrors.${result?.error ?? "failed"}`,
              ),
            });
          }
        }
      } catch (error) {
        showFailureToast(t("worlds.importError"), error);
      } finally {
        setIsImporting(false);
      }
    },
    [revealWorld, t, version],
  );

  const importQueue = useRef(Promise.resolve());
  const queueArchives = useCallback(
    (archives: string[]) => {
      importQueue.current = importQueue.current.then(() =>
        importArchives(archives),
      );
    },
    [importArchives],
  );

  const handleImport = useCallback(async () => {
    const picked = await api.other.openFileDialog(false, [
      { name: "Minecraft world", extensions: ["zip"] },
    ]);
    if (picked?.length) queueArchives(picked);
  }, [queueArchives]);

  const installWorld = useCallback(
    async (project: IProject) => {
      if (!version) return;
      setCatalogBusy(project.id);

      try {
        const outcome = await installCatalogWorld(version, project, settings);

        if (outcome.status === "installed") {
          countFeature("mods.install");
          toast.success(t("worlds.imported"), { subject: outcome.name });
          revealWorld(api.path.basename(outcome.path));
          bumpInstanceDataRevision();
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
          showFailureToast(t("worlds.importError"), undefined, {
            channels: ["file:download", "worlds:import"],
            fallbackDescription:
              outcome.status === "failed" && outcome.reason
                ? t(`worlds.transferErrors.${outcome.reason}`)
                : t("worldCatalog.downloadFailed"),
          });
        }
      } catch (error) {
        showFailureToast(t("worlds.importError"), error, {
          channels: [
            "file:download",
            "worlds:import",
            "modManager:getVersions",
          ],
        });
      } finally {
        setCatalogBusy(null);
      }
    },
    [revealWorld, settings, t, version],
  );

  const onSchematicRemoved = useCallback(
    (file: ISchematicFile) =>
      schematics.setFiles((previous) =>
        previous.filter((entry) => entry.path !== file.path),
      ),
    [schematics],
  );

  const handleKeyNav = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === "Delete") {
        if (!selectedWorld || actions.isLocked(selectedWorld)) return;
        event.preventDefault();
        void actions.remove(selectedWorld);
        return;
      }

      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;

      event.preventDefault();
      const index = items.findIndex(
        (item) => item.world.folderName === selectedFolder,
      );
      const next = event.key === "ArrowDown" ? index + 1 : index - 1;
      const target = items[Math.max(0, Math.min(items.length - 1, next))];

      if (target) setSelected(target.world.folderName);
    },
    [actions, items, selectedFolder, selectedWorld],
  );

  const openSaves = async () => {
    if (!version) return;

    try {
      const savesPath = api.path.join(version.versionPath, "saves");
      await api.fs.ensure(savesPath);
      await api.shell.openPath(savesPath);
    } catch (error) {
      showFailureToast(t("worlds.openSavesError"), error, {
        channels: ["fs:ensure", "shell:openPath"],
      });
    }
  };

  if (!version) return null;

  if (status === "loading") {
    return <WorldsSkeleton />;
  }

  if (status === "error") {
    return (
      <Empty className="h-full rounded-xl bg-surface-2">
        <EmptyHeader>
          <EmptyTitle>{t("worlds.loadError")}</EmptyTitle>
          <EmptyDescription>{t("worlds.loadErrorHint")}</EmptyDescription>
        </EmptyHeader>
        <Button variant="outline" size="sm" onClick={() => void reload()}>
          {t("common.retry")}
        </Button>
      </Empty>
    );
  }

  const hasSchematics = schematics.files.length > 0;
  const catalogNode = (
    <WorldCatalog
      projectType={ProjectType.WORLD}
      version={version}
      busyId={catalogBusy}
      blockedReason={importBlockedReason}
      onInstall={(project) => void installWorld(project)}
      onClose={() => setCatalogOpen(false)}
    />
  );
  const viewSwitch = (
    <SegmentedControl
      value={view}
      stretch
      ariaLabel={t("worlds.viewLabel")}
      options={[
        { value: "worlds", label: t("worlds.title"), count: worlds.length },
        {
          value: "schematics",
          label: t("schematics.title"),
          count: schematics.files.length,
        },
      ]}
      onChange={(next) => {
        if (next === "schematics") countFeature("schematics.view");
        setView(next);
      }}
    />
  );

  if (view === "schematics") {
    return (
      <SchematicsView
        version={version}
        files={schematics.files}
        status={schematics.status}
        header={viewSwitch}
        onRemoved={onSchematicRemoved}
        onRestored={() => void schematics.reload()}
      />
    );
  }

  const framed = (content: ReactNode) => (
    <WorldDropZone
      blockedReason={importBlockedReason}
      onArchives={queueArchives}
    >
      {content}
    </WorldDropZone>
  );

  if (!worlds.length && !lost.length && !hasSchematics && catalogOpen) {
    return framed(
      <div className="surface-lit h-full min-h-0 rounded-xl bg-surface-2 p-3">
        {catalogNode}
      </div>,
    );
  }

  if (!worlds.length && !lost.length && !hasSchematics) {
    return framed(
      <Empty className="h-full rounded-xl bg-surface-2">
        <div className="w-64">{viewSwitch}</div>
        <EmptyHeader>
          <EmptyTitle>{t("worlds.noWorlds")}</EmptyTitle>
          <EmptyDescription>{t("worlds.noWorldsHint")}</EmptyDescription>
        </EmptyHeader>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={isImporting || Boolean(importBlockedReason)}
            onClick={() => void handleImport()}
          >
            {isImporting ? <Loader2 className="animate-spin" /> : <Import />}
            {t("worlds.import")}
          </Button>

          <Button
            variant="outline"
            size="sm"
            disabled={Boolean(importBlockedReason)}
            onClick={() => setCatalogOpen(true)}
          >
            <Blocks />
            {t("worldCatalog.openWorlds")}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => void openSaves()}
          >
            <FolderOpen />
            {t("worlds.openSaves")}
          </Button>
        </div>

        {importBlockedReason && (
          <p className="text-xs text-faint">{importBlockedReason}</p>
        )}
      </Empty>,
    );
  }

  return framed(
    <div className="grid h-full min-h-0 grid-cols-[17rem_minmax(0,1fr)] gap-3">
      <div className="surface-lit flex min-h-0 flex-col gap-2 rounded-xl bg-surface-2 p-2">
        {viewSwitch}

        <div className="flex items-center gap-1.5">
          <SearchField
            className="flex-1"
            inputClassName="text-body"
            value={query}
            placeholder={t("worlds.search")}
            aria-label={t("worlds.search")}
            onValueChange={setQuery}
          />

          <SortMenu
            value={sort}
            className={cn(filter !== "all" && "text-info")}
            options={WORLD_SORTS.map((option) => ({
              value: option,
              label: t(`worlds.sortBy.${option}`),
            }))}
            onChange={setSort}
          >
            {filters.length > 1 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs text-faint">
                  {t("worlds.filterLabel")}
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={filter}
                  onValueChange={(next) => setFilter(next as WorldFilter)}
                >
                  {filters.map((option) => (
                    <DropdownMenuRadioItem key={option} value={option}>
                      <span className="flex-1">
                        {t(`worlds.filters.${option}`)}
                      </span>
                      <span className="text-xs text-faint tabular-nums">
                        {filterCounts[option]}
                      </span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </>
            )}
          </SortMenu>
        </div>

        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
          <div
            ref={listRef}
            tabIndex={0}
            role="listbox"
            aria-label={t("worlds.title")}
            onKeyDown={handleKeyNav}
            className={cn(
              "flex flex-col gap-0.5 pr-1 outline-none",
              isResultWave && "result-wave",
            )}
          >
            {items.length === 0 && !worlds.length && (
              <p className="px-2 py-3 text-body text-muted-foreground">
                {t("worlds.noWorlds")}
              </p>
            )}

            {items.length === 0 && worlds.length > 0 && !visibleLost.length && (
              <Empty className="gap-3 p-4">
                <EmptyHeader>
                  <EmptyTitle>{t("worlds.notFound")}</EmptyTitle>
                </EmptyHeader>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  {t("worlds.resetFilters")}
                </Button>
              </Empty>
            )}

            <RemovalList sourceKeys={worldPaths}>
              {items.map((item, index) => {
                const world = item.world;
                const isActive =
                  !lostWorld && world.folderName === selectedFolder;

                return (
                  <RemovalItem key={world.path} itemKey={world.path}>
                    <ContextMenu>
                      <ContextMenuTrigger asChild>
                        <button
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          data-wave-row
                          style={{ "--wave-index": index } as CSSProperties}
                          onClick={() => {
                            setCatalogOpen(false);
                            setSelectedLost(null);
                            setSelected(world.folderName);
                          }}
                          onContextMenu={() => {
                            setSelectedLost(null);
                            setSelected(world.folderName);
                          }}
                          className="flex h-13 w-full min-w-0 shrink-0 items-center gap-3 rounded-lg px-2 text-left transition-colors hover:bg-row-hover aria-selected:bg-row-selected"
                        >
                          <WorldIcon
                            icon={world.icon}
                            size={36}
                            className="size-9 rounded-md"
                            iconClassName="size-4"
                          />

                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="flex min-w-0 items-center gap-1">
                              {world.hardcore && (
                                <Skull className="size-3.5 shrink-0 text-destructive" />
                              )}
                              <Hint
                                content={world.name}
                                variant="text"
                                truncatedOnly
                              >
                                <span className="truncate text-body font-medium">
                                  {world.name}
                                </span>
                              </Hint>
                              {ambiguousNames.has(world.name) &&
                                world.name !== world.folderName && (
                                  <Hint
                                    content={world.folderName}
                                    variant="text"
                                    truncatedOnly
                                  >
                                    <span className="max-w-20 shrink-0 truncate font-mono text-xs text-faint">
                                      {world.folderName}
                                    </span>
                                  </Hint>
                                )}
                            </span>

                            <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                              <Hint
                                content={
                                  world.lastPlayed
                                    ? formatRelative(new Date(world.lastPlayed))
                                    : t("worlds.neverPlayed")
                                }
                                variant="text"
                                truncatedOnly
                              >
                                <span className="min-w-0 truncate">
                                  {world.lastPlayed
                                    ? formatRelative(new Date(world.lastPlayed))
                                    : t("worlds.neverPlayed")}
                                </span>
                              </Hint>
                              {item.sizeBytes !== null && (
                                <>
                                  <span aria-hidden>·</span>
                                  <span className="shrink-0 tabular-nums">
                                    {formatBytes(item.sizeBytes, sizeLabels, 1)}
                                  </span>
                                </>
                              )}
                            </span>
                          </span>
                        </button>
                      </ContextMenuTrigger>
                      <ContextMenuContent
                        className="min-w-56"
                        onCloseAutoFocus={(event) => {
                          if (!keepFocusRef.current) return;
                          keepFocusRef.current = false;
                          event.preventDefault();
                        }}
                      >
                        <WorldMenuItems
                          menu="context"
                          world={world}
                          version={version}
                          isOwner={isOwner}
                          isVersionRunning={isVersionRunning}
                          actions={actions}
                          onRename={() => requestRename(world)}
                        />
                      </ContextMenuContent>
                    </ContextMenu>
                  </RemovalItem>
                );
              })}
            </RemovalList>
          </div>

          {visibleLost.length > 0 && (
            <div className="mt-2 flex flex-col gap-0.5 pr-1">
              <p className="px-2 py-1 text-xs text-faint">
                {t("worldBackups.lostTitle")}
              </p>
              {visibleLost.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  aria-pressed={entry.key === lostWorld?.key}
                  onClick={() => {
                    setCatalogOpen(false);
                    setSelectedLost(entry.key);
                  }}
                  className="flex h-13 w-full min-w-0 shrink-0 items-center gap-3 rounded-lg px-2 text-left transition-colors hover:bg-row-hover aria-pressed:bg-row-selected"
                >
                  <WorldIcon
                    icon={undefined}
                    size={36}
                    className="size-9 rounded-md opacity-60"
                    iconClassName="size-4"
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <Hint content={entry.name} variant="text" truncatedOnly>
                      <span className="truncate text-body font-medium text-muted-foreground">
                        {entry.name}
                      </span>
                    </Hint>
                    <span className="truncate text-xs text-faint">
                      {t("worldBackups.lostCount", {
                        count: entry.backups.length,
                      })}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {importBlockedReason && (
          <Hint content={importBlockedReason} variant="text" truncatedOnly>
            <p className="shrink-0 truncate px-2 text-xs text-faint">
              {importBlockedReason}
            </p>
          </Hint>
        )}

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="min-w-0 flex-auto justify-start px-2 text-muted-foreground"
            disabled={isImporting || Boolean(importBlockedReason)}
            onClick={() => void handleImport()}
          >
            {isImporting ? <Loader2 className="animate-spin" /> : <Import />}
            <Hint content={t("worlds.import")} variant="text" truncatedOnly>
              <span className="truncate">{t("worlds.import")}</span>
            </Hint>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "min-w-0 flex-auto justify-start px-2 text-muted-foreground",
              catalogOpen && "bg-row-selected text-foreground",
            )}
            disabled={Boolean(importBlockedReason)}
            onClick={() => setCatalogOpen((open) => !open)}
          >
            <Blocks />
            <Hint
              content={t("worldCatalog.openWorlds")}
              variant="text"
              truncatedOnly
            >
              <span className="truncate">{t("worldCatalog.openWorlds")}</span>
            </Hint>
          </Button>

          <Hint content={t("worlds.openSaves")}>
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0 text-muted-foreground"
              aria-label={t("worlds.openSaves")}
              onClick={() => void openSaves()}
            >
              <FolderOpen />
            </Button>
          </Hint>
        </div>
      </div>

      {catalogOpen ? (
        <div className="surface-lit min-h-0 rounded-xl bg-surface-2 p-3">{catalogNode}</div>
      ) : lostWorld ? (
        <LostWorldDetail
          key={lostWorld.key}
          lost={lostWorld}
          versionPath={version.versionPath}
          isVersionRunning={isVersionRunning}
          onChanged={() => void reloadCounters()}
          onRestored={(worldPath) => {
            revealWorld(api.path.basename(worldPath));
            bumpInstanceDataRevision();
          }}
        />
      ) : selectedWorld ? (
        <WorldDetail
          key={selectedWorld.path}
          world={selectedWorld}
          version={version}
          isOwner={isOwner}
          isVersionRunning={isVersionRunning}
          sizeBytes={
            typeof sizes[selectedWorld.folderName] === "number"
              ? sizes[selectedWorld.folderName]
              : null
          }
          backupCount={backups[selectedWorld.folderName] ?? 0}
          takenNames={worlds.map((entry) => entry.name)}
          datapackOptions={datapackOptions}
          mods={mods}
          locale={i18n.resolvedLanguage || i18n.language}
          actions={actions}
          renameRequested={renameRequest === selectedWorld.path}
          initialTab={
            selectedWorld.folderName === chunksReturn ? "chunks" : undefined
          }
          onRenameHandled={onRenameHandled}
          onPlay={() => {
            countFeature("launch.world");
            void runGame({
              version,
              quick: { single: selectedWorld.folderName },
            });
            onClose(true);
          }}
          onRenamed={(nextPath) => {
            revealWorld(api.path.basename(nextPath));
            bumpInstanceDataRevision();
          }}
          onRefresh={() => {
            void refreshWorld(selectedWorld.path);
            void reloadCounters();
            bumpInstanceDataRevision();
          }}
          onWorldPatched={(patch) =>
            setWorlds((previous) =>
              previous.map((entry) =>
                entry.path === selectedWorld.path
                  ? { ...entry, ...patch }
                  : entry,
              ),
            )
          }
        />
      ) : !worlds.length ? (
        <Empty className="h-full rounded-xl bg-surface-2">
          <EmptyHeader>
            <EmptyTitle>{t("worlds.noWorlds")}</EmptyTitle>
            <EmptyDescription>{t("worlds.noWorldsHint")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="surface-lit flex items-center justify-center rounded-xl bg-surface-2 text-body text-muted-foreground">
          {t("worlds.selectWorld")}
        </div>
      )}
    </div>,
  );
}
