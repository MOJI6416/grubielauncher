import {
  type CSSProperties,
  type DragEvent,
  Dispatch,
  type ReactNode,
  SetStateAction,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { showFailureToast } from "@renderer/utilities/failures";
import { useModSets, toggleFavorite } from "@renderer/features/modSets/modSetsStore";
import { isFavorite, type IModSetItem } from "@renderer/features/modSets/modSets";
import { openCatalogInstall } from "@renderer/features/catalogInstall/catalogInstallStore";
import {
  INSTALLABLE_TYPES,
  isCatalogProvider,
} from "@renderer/features/catalogInstall/installToInstance";
import { cn } from "@/lib/utils";
import {
  CircleAlert,
  Ellipsis,
  EyeOff,
  Folder,
  FolderOpen,
  FolderPlus,
  ListRestart,
  Loader2,
  Package,
  PackageOpen,
  Search,
  SunMoon,
  Trash2,
  Undo2,
  X,
} from "@/components/icons";
import {
  ILocalProject,
  IProjectAuthor,
  IVersion as ModVersion,
  ProjectType,
  Provider,
} from "@/types/ModManager";
import { IVersion } from "@/types/IVersion";
import { Loader } from "@/types/Loader";
import type { ShaderSupport } from "./shaderSupport";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { Hint } from "@renderer/components/Hint";
import { MatchableProject } from "@renderer/utilities/mod";
import {
  ContentEntry,
  entryKey,
  fromCatalogProject,
  canToggleType,
} from "./entries";
import { TRASH_MAX_AGE_DAYS, TrashEntry } from "./trash";
import { ContentRow, type ContentRowActions } from "./ContentRow";
import type { ContentActionSections } from "./contentActions";
import { GroupHeader, type GroupHeaderActions } from "./GroupHeader";
import { type DisplayItem, type ModGroup, UNGROUPED_ID } from "./modGroups";
import { useDragAutoScroll } from "@renderer/utilities/useDragAutoScroll";
import { ContentDetails, DetailProgress } from "./ContentDetails";
import { ImportMode } from "./ImportLocalDialog";
import { ListSkeleton } from "@renderer/components/ListSkeleton";
import { type DetailState, type Scope } from "./contentManagerParts";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { RefObject } from "react";
import type { TFunction } from "i18next";
import type { UpdateCheckResult } from "./useUpdateCheck";
import {
  type DuplicateMarks,
  type LibrarySort,
  contentOrigin,
} from "./filters";
import type { ModRelations } from "./modRelations";

import type { ILocalAccount } from "@/types/Account";
import type { CatalogState } from "./useCatalogSearch";
import type { DeletionPlan } from "@renderer/utilities/mod";
import type { ModFileStates } from "./useModFileStates";
import { useCatalogPresence } from "./useCatalogPresence";
import type { ReactVirtualizer, VirtualItem } from "@tanstack/react-virtual";
import { countFeature } from "@renderer/features/usage/usage";

function catalogSourceName(scope: Scope): string {
  return scope === Provider.CURSEFORGE ? "CurseForge" : "Modrinth";
}

export interface ContentListPaneProps {
  account: ILocalAccount | undefined;
  activeIndex: number;
  busyKey: string | null;
  canBrowse: boolean;
  canEdit: boolean;
  canFilterByAuthor: (provider: Provider) => boolean;
  canSelectRows: boolean;
  catalog: CatalogState & {
    reload: () => void;
    loadMore: (force?: boolean) => void;
  };
  changedAt: Map<string, number>;
  closeDetail: () => void;
  deletionPlan: DeletionPlan;
  detail: DetailState | null;
  detailEntry: ContentEntry | null;
  detailSelectedVersion: ModVersion | null;
  detailStack: ContentEntry[];
  displayItems: DisplayItem[];
  detailWidth: {
    width: number;
    isDefault: boolean;
    clamp: (width: number) => number;
    commit: (width: number) => void;
    reset: () => void;
  };
  duplicates: DuplicateMarks;
  conflictKeys?: ReadonlySet<string>;
  fileStates: ModFileStates;
  filterByAuthor: (provider: Provider, author: IProjectAuthor) => void;
  findInstalled: (project: MatchableProject) => ILocalProject | undefined;
  groupActions: GroupHeaderActions;
  canDragRows: boolean;
  dragState: {
    keys: ReadonlySet<string>;
    hasGrouped: boolean;
    groups: ModGroup[];
  } | null;
  dropToNewGroup: () => void;
  handleKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
  hasActiveFilters: boolean;
  hideTrashBar: () => void;
  importMode: ImportMode;
  importProgress: number;
  installModpack: (
    entry: ContentEntry,
    modVersion: ModVersion,
  ) => Promise<void>;
  installProject: (entry: ContentEntry, explicit?: ModVersion) => Promise<void>;
  instancePath: string | undefined;
  isBusy: boolean;
  lockedHint?: string;
  detailLockedHint?: string;
  isEmptyLibrary: boolean;
  isModpacks: boolean;
  isResultWave: boolean;
  isTranslating: boolean;
  lang: string;
  listBusy: boolean;
  loadDetail: (entry: ContentEntry, keepStack: boolean) => Promise<void>;
  loader: Loader | undefined;
  modpackProgress: DetailProgress | null;
  needsFileTimes: boolean;
  openTrashFolder: () => Promise<void>;
  projectType: ProjectType;
  removeEntries: (targets: ContentEntry[]) => Promise<void>;
  resetFilters: () => void;
  restorableTrash: TrashEntry[];
  restoreTrash: () => Promise<void>;
  rowActions: ContentRowActions;
  detailActions: (
    entry: ContentEntry,
    extra: {
      isFavorite: boolean;
      onToggleFavorite?: () => void;
      onInstallElsewhere?: () => void;
    },
  ) => ContentActionSections;
  librarySort: LibrarySort;
  rows: ContentEntry[];
  rowVirtualizer: ReactVirtualizer<HTMLDivElement, Element>;
  scope: Scope;
  browseScope: Scope;
  selectDetailVersion: (next: ModVersion) => Promise<void>;
  selection: Set<string>;
  setDetailStack: Dispatch<SetStateAction<ContentEntry[]>>;
  setIsClearTrashOpen: Dispatch<SetStateAction<boolean>>;
  listElement: HTMLDivElement | null;
  setListElement: Dispatch<SetStateAction<HTMLDivElement | null>>;
  libraryPackKeys: ReadonlySet<string> | null;
  detailRelations: ModRelations | null;
  relationsScanning: boolean;
  loadRelations: () => void;
  openInstalled: (mod: ILocalProject) => void;
  setScope: (scope: Scope) => void;
  showTrashBar: boolean;
  sizeUnits: string[];
  splitRef: RefObject<HTMLDivElement | null>;
  t: TFunction<"translation", undefined>;
  translateDetail: () => Promise<void>;
  openProjectLink: (href: string) => Promise<boolean>;
  updateCheck: UpdateCheckResult;
  version: IVersion | undefined;
  virtualItems: VirtualItem[];
  shaderSupport: ShaderSupport | null;
  onOpenShaderLoader: (slug: string) => void;
  canInstallShaderLoader: boolean;
}

export function ContentListPane({
  account,
  activeIndex,
  busyKey,
  canBrowse,
  canEdit,
  canFilterByAuthor,
  canSelectRows,
  catalog,
  changedAt,
  closeDetail,
  deletionPlan,
  detail,
  detailEntry,
  detailSelectedVersion,
  detailStack,
  detailWidth,
  displayItems,
  duplicates,
  conflictKeys,
  fileStates,
  filterByAuthor,
  findInstalled,
  groupActions,
  canDragRows,
  dragState,
  dropToNewGroup,
  handleKeyDown,
  hasActiveFilters,
  hideTrashBar,
  importMode,
  importProgress,
  installModpack,
  installProject,
  instancePath,
  isBusy,
  lockedHint,
  detailLockedHint,
  isEmptyLibrary,
  isModpacks,
  isResultWave,
  isTranslating,
  lang,
  listBusy,
  loadDetail,
  loader,
  modpackProgress,
  needsFileTimes,
  openTrashFolder,
  projectType,
  removeEntries,
  resetFilters,
  restorableTrash,
  restoreTrash,
  rowActions,
  detailActions,
  librarySort,
  rows,
  rowVirtualizer,
  scope,
  selectDetailVersion,
  selection,
  setDetailStack,
  setIsClearTrashOpen,
  listElement,
  setListElement,
  libraryPackKeys,
  detailRelations,
  relationsScanning,
  loadRelations,
  openInstalled,
  setScope,
  browseScope,
  showTrashBar,
  sizeUnits,
  splitRef,
  t,
  translateDetail,
  openProjectLink,
  updateCheck,
  version,
  virtualItems,
  shaderSupport,
  onOpenShaderLoader,
  canInstallShaderLoader,
}: ContentListPaneProps) {
  const modSets = useModSets();
  const notInCatalog = useCatalogPresence(
    scope === "library" ? instancePath : undefined,
    projectType,
    rows,
    fileStates,
  );
  const favoriteItem =
    detailEntry &&
    isCatalogProvider(detailEntry.provider) &&
    INSTALLABLE_TYPES.has(detailEntry.projectType)
      ? {
          provider: detailEntry.provider,
          id: detailEntry.id,
          projectType: detailEntry.projectType,
          title: detailEntry.title,
          iconUrl: detailEntry.iconUrl ?? null,
          url: detailEntry.url ?? "",
        }
      : null;
  const flipFavorite = async (item: IModSetItem) => {
    const favorite = await toggleFavorite(item);
    if (favorite) countFeature("mods.favorite");
    if (favorite === null) {
      showFailureToast(t("modSets.saveFailed"), undefined, {
        channels: ["fs:writeJSON"],
      });
      return;
    }
    toast.success(
      t(favorite ? "modManager.favoriteAdded" : "modManager.favoriteRemoved", {
        title: item.title,
      }),
    );
  };
  const dropPanelRef = useRef<HTMLDivElement | null>(null);
  useDragAutoScroll(
    dragState !== null,
    () => listElement,
    () => dropPanelRef.current,
  );

  const metric =
    scope !== "library"
      ? undefined
      : librarySort === "size"
        ? ("size" as const)
        : needsFileTimes
          ? ("changed" as const)
          : undefined;

  return (
    <div ref={splitRef} className="flex min-h-0 min-w-0 flex-1 gap-4">
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        {shaderSupport && shaderSupport.state !== "ready" && (
          <StatusLine icon={<SunMoon className="text-warning" />}>
            <span className="min-w-0 flex-1 truncate text-body text-foreground">
              {shaderSupport.state === "missing"
                ? t("modManager.shaderLoader.missing", {
                    loader: shaderSupport.title,
                  })
                : t("modManager.shaderLoader.unsupported")}
            </span>
            {shaderSupport.state === "missing" && canInstallShaderLoader && (
              <Button
                size="xs"
                variant="outline"
                className="shrink-0"
                onClick={() => onOpenShaderLoader(shaderSupport.slug)}
              >
                {t("modManager.shaderLoader.install", {
                  loader: shaderSupport.title,
                })}
              </Button>
            )}
          </StatusLine>
        )}

        <div
          ref={setListElement}
          tabIndex={0}
          role="listbox"
          aria-label={t("modManager.title")}
          aria-multiselectable={canSelectRows || undefined}
          onKeyDown={handleKeyDown}
          className="min-h-0 flex-1 overflow-y-auto rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {rows.length > 0 ? (
            <div
              className={cn("relative w-full", isResultWave && "result-wave")}
              style={{
                height: `${rowVirtualizer.getTotalSize()}px`,
              }}
            >
              {virtualItems.map((virtualRow) => {
                const item = displayItems[virtualRow.index];
                if (!item) return null;

                if (item.kind === "header") {
                  return (
                    <div
                      key={`group:${item.groupId}`}
                      role="presentation"
                      className="absolute top-0 left-0 w-full"
                      style={{
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                    >
                      <GroupHeader
                        groupId={item.groupId}
                        name={item.name}
                        count={item.count}
                        collapsed={item.collapsed}
                        entries={item.entries}
                        allDisabled={item.entries.every((member) =>
                          fileStates.ready
                            ? fileStates.disabled.has(member.key)
                            : member.markedDisabled,
                        )}
                        canToggle={
                          canEdit &&
                          canToggleType(projectType) &&
                          Boolean(instancePath) &&
                          item.entries.some((member) =>
                            fileStates.present.has(member.key),
                          )
                        }
                        isBusy={isBusy}
                        lockedHint={lockedHint}
                        canDrop={dragState !== null}
                        actions={groupActions}
                      />
                    </div>
                  );
                }

                const entry = item.entry;
                const latest = updateCheck.latest.get(entry.key);

                return (
                  <div
                    key={entry.key}
                    role="presentation"
                    data-wave-row
                    className="absolute top-0 left-0 w-full"
                    style={
                      {
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                        "--wave-index": virtualRow.index,
                      } as CSSProperties
                    }
                  >
                    <ContentRow
                      entry={entry}
                      lang={lang}
                      sizeUnits={sizeUnits}
                      isLibrary={scope === "library"}
                      isActive={item.rowIndex === activeIndex}
                      isSelected={selection.has(entry.key)}
                      selectionActive={selection.size > 0}
                      isDetailOpen={detail?.entry.key === entry.key}
                      isSelectable={canSelectRows}
                      isEnabled={
                        fileStates.ready
                          ? !fileStates.disabled.has(entry.key)
                          : !entry.markedDisabled
                      }
                      canEdit={canEdit && !isModpacks}
                      canToggle={
                        canEdit &&
                        canToggleType(projectType) &&
                        Boolean(instancePath) &&
                        fileStates.present.has(entry.key)
                      }
                      fileMissing={
                        fileStates.ready && !fileStates.present.has(entry.key)
                      }
                      hasUpdate={updateCheck.updatable.has(entry.key)}
                      latestVersion={
                        updateCheck.updatable.has(entry.key) && latest
                          ? latest.versionNumber || latest.name
                          : undefined
                      }
                      isUnavailable={updateCheck.unavailable.has(entry.key)}
                      gameVersion={version?.id}
                      heldVersion={
                        updateCheck.held.get(entry.key)?.versionNumber ||
                        updateCheck.held.get(entry.key)?.name
                      }
                      isUnchecked={updateCheck.unchecked.has(entry.key)}
                      notInCatalog={notInCatalog.has(entry.key)}
                      duplicate={
                        scope !== "library"
                          ? undefined
                          : conflictKeys?.has(entry.key)
                            ? "versions"
                            : duplicates.extra.has(entry.key)
                              ? "extra"
                              : duplicates.all.has(entry.key)
                                ? "review"
                                : undefined
                      }
                      foreignLoader={
                        entry.installed?.loader &&
                        entry.installed.loader !== loader
                          ? entry.installed.loader
                          : undefined
                      }
                      metric={metric}
                      changedAt={
                        needsFileTimes ? changedAt.get(entry.key) : undefined
                      }
                      isBusy={busyKey === entry.key || isBusy}
                      lockedHint={lockedHint}
                      isWorking={busyKey === entry.key}
                      isDraggable={canDragRows}
                      isDragged={dragState?.keys.has(entry.key) ?? false}
                      actions={rowActions}
                    />
                  </div>
                );
              })}
            </div>
          ) : listBusy ? (
            <ListSkeleton rows={10} />
          ) : catalog.error && scope !== "library" ? (
            <Empty className="h-full rounded-xl bg-surface-2">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CircleAlert className="text-destructive" />
                </EmptyMedia>
                <EmptyTitle>
                  {t("modManager.searchFailedSource", {
                    source: catalogSourceName(scope),
                  })}
                </EmptyTitle>
                <EmptyDescription>
                  {t("modManager.searchFailedSourceHint")}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline" onClick={catalog.reload}>
                  {t("common.retry")}
                </Button>
              </EmptyContent>
            </Empty>
          ) : isEmptyLibrary ? (
            <Empty className="h-full rounded-xl bg-surface-2">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Package />
                </EmptyMedia>
                <EmptyTitle>
                  {t("modManager.emptyInstalled")}
                </EmptyTitle>
                <EmptyDescription>
                  {t("modManager.emptyInstalledHint")}
                </EmptyDescription>
              </EmptyHeader>
              {canBrowse && (
                <EmptyContent>
                  <Button
                    variant="outline"
                    onClick={() => setScope(browseScope)}
                  >
                    <PackageOpen />
                    {t("modManager.browseCatalog")}
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <Empty className="h-full rounded-xl bg-surface-2">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search />
                </EmptyMedia>
                <EmptyTitle>{t("common.notFound")}</EmptyTitle>
                <EmptyDescription>{t("modManager.notFoundHint")}</EmptyDescription>
              </EmptyHeader>
              {hasActiveFilters && (
                <EmptyContent>
                  <Button variant="outline" onClick={resetFilters}>
                    <ListRestart />
                    {t("modManager.resetFilters")}
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          )}
        </div>

        <Collapse show={catalog.isLoadingMore}>
          <div className="flex h-8 items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            {t("common.searching")}
          </div>
        </Collapse>

        {scope !== "library" &&
          catalog.error &&
          !catalog.isLoadingMore &&
          rows.length > 0 && (
            <StatusLine icon={<CircleAlert className="text-destructive" />}>
              <Hint
                content={t("modManager.searchFailedSource", {
                  source: catalogSourceName(scope),
                })}
                variant="text"
                truncatedOnly
              >
                <span className="min-w-0 flex-1 truncate text-body text-foreground">
                  {t("modManager.searchFailedSource", {
                    source: catalogSourceName(scope),
                  })}
                </span>
              </Hint>
              <Button
                size="xs"
                variant="outline"
                className="shrink-0"
                onClick={() => catalog.loadMore(true)}
              >
                {t("common.retry")}
              </Button>
            </StatusLine>
          )}

        {showTrashBar && (
          <StatusLine icon={<Undo2 />}>
            <Hint
              content={t("modManager.trashHint", { days: TRASH_MAX_AGE_DAYS })}
              className="max-w-64"
            >
              <span className="min-w-0 flex-1 truncate text-body text-foreground">
                {t("modManager.trashCount", {
                  count: restorableTrash.length,
                })}
              </span>
            </Hint>
            <Hint content={lockedHint}>
              <Button
                size="xs"
                variant="outline"
                className="shrink-0"
                disabled={isBusy || Boolean(lockedHint)}
                onClick={() => void restoreTrash()}
              >
                {t("modManager.trashRestore")}
              </Button>
            </Hint>
            <DropdownMenu>
              <Hint content={t("common.more")}>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    className="shrink-0"
                    aria-label={t("common.more")}
                  >
                    <Ellipsis />
                  </Button>
                </DropdownMenuTrigger>
              </Hint>
              <DropdownMenuContent align="end" className="min-w-48">
                <DropdownMenuItem onSelect={() => void openTrashFolder()}>
                  <FolderOpen />
                  {t("modManager.trashOpen")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={hideTrashBar}>
                  <EyeOff />
                  {t("modManager.trashHide")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={isBusy}
                  onSelect={() => setIsClearTrashOpen(true)}
                >
                  <Trash2 />
                  {t("modManager.trashClear")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </StatusLine>
        )}

        {dragState && (
          <div
            ref={dropPanelRef}
            className="absolute right-3 bottom-3 left-3 z-10 flex max-h-[45%] flex-col gap-2 overflow-y-auto rounded-xl p-2 surface-glass"
          >
            {dragState.groups.length > 0 && (
              <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2">
                {dragState.groups.map((group) => (
                  <GroupDropZone
                    key={group.id}
                    icon={<Folder className="size-4" />}
                    label={group.name}
                    onDrop={() => groupActions.onDrop(group.id)}
                  />
                ))}
              </div>
            )}
            <div className="flex shrink-0 gap-2">
              <GroupDropZone
                icon={<FolderPlus className="size-4" />}
                label={t("modGroups.newGroup")}
                onDrop={dropToNewGroup}
              />
              {dragState.hasGrouped && (
                <GroupDropZone
                  icon={<X className="size-4" />}
                  label={t("modGroups.ungroup")}
                  onDrop={() => groupActions.onDrop(UNGROUPED_ID)}
                />
              )}
            </div>
          </div>
        )}

        {importProgress > 0 && (
          <div className="absolute right-3 bottom-3 left-3 z-10 flex flex-col gap-2 rounded-xl p-3 surface-glass">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="min-w-0 truncate">
                {t(
                  importMode === "restore"
                    ? "modManager.restoreTitle"
                    : "modManager.addingProjects",
                )}
              </span>
              <span className="shrink-0 tabular-nums">
                {Math.round(importProgress)}%
              </span>
            </div>
            <Progress value={importProgress} max={100} />
          </div>
        )}
      </div>

      {detailEntry && (
        <ContentDetails
          entry={detailEntry}
          project={detail?.project ?? null}
          versions={detail?.versions ?? []}
          selectedVersion={detailSelectedVersion}
          installedVersionId={detailEntry.installed?.version?.id ?? null}
          isLoading={detail?.isLoading ?? false}
          isBusy={isBusy}
          lockedHint={detailLockedHint}
          error={detail?.error ?? false}
          depsError={detail?.depsError ?? false}
          canEdit={canEdit || isModpacks}
          canGoBack={detailStack.length > 0}
          isModpacks={isModpacks}
          lang={lang}
          sizeUnits={sizeUnits}
          gameVersion={version?.id}
          progress={modpackProgress}
          canTranslate={lang !== "en" && account?.type !== "plain"}
          isTranslating={isTranslating}
          deletionBlockers={deletionPlan.blockers}
          alsoRemoves={deletionPlan.remove.filter(
            (item) => entryKey(item.provider, item.id) !== detailEntry.key,
          )}
          origin={
            scope === "library"
              ? contentOrigin(detailEntry, libraryPackKeys)
              : undefined
          }
          dependentCount={detailRelations?.requiredBy.length}
          latestVersion={
            updateCheck.updatable.has(detailEntry.key)
              ? (updateCheck.latest.get(detailEntry.key) ?? null)
              : null
          }
          isEnabled={
            fileStates.ready
              ? !fileStates.disabled.has(detailEntry.key)
              : !detailEntry.markedDisabled
          }
          canToggle={
            canEdit &&
            !isModpacks &&
            Boolean(detailEntry.installed) &&
            !detailEntry.pendingRemoved &&
            canToggleType(detailEntry.projectType) &&
            Boolean(instancePath) &&
            fileStates.present.has(detailEntry.key)
          }
          onToggleEnabled={(enabled) =>
            rowActions.onToggleEnabled(detailEntry, enabled)
          }
          onUpdate={() => rowActions.onUpdate(detailEntry)}
          moreActions={detailActions(detailEntry, {
            isFavorite: isFavorite(modSets, detailEntry),
            onToggleFavorite: favoriteItem
              ? () => void flipFavorite(favoriteItem)
              : undefined,
            onInstallElsewhere:
              favoriteItem && (detail?.project ?? detailEntry.project)
                ? () =>
                    openCatalogInstall({
                      kind: "project",
                      project: (detail?.project ?? detailEntry.project)!,
                    })
                : undefined,
          })}
          onMenuAction={rowActions.onMenuAction}
          findInstalled={(project) => findInstalled(project)}
          onBack={() => {
            const previous = detailStack[detailStack.length - 1];
            if (!previous) return;
            setDetailStack((prev) => prev.slice(0, -1));
            void loadDetail(previous, true);
          }}
          onClose={closeDetail}
          onSelectVersion={(next) => void selectDetailVersion(next)}
          onInstall={(next) => {
            if (isModpacks) void installModpack(detailEntry, next);
            else void installProject(detailEntry, next);
          }}
          onDelete={() => removeEntries([detailEntry])}
          onOpenDependency={(project) => {
            setDetailStack((prev) => [...prev, detailEntry]);
            void loadDetail(
              fromCatalogProject(project, findInstalled(project) ?? null),
              true,
            );
          }}
          onAuthor={
            canFilterByAuthor(detailEntry.provider)
              ? (author) => filterByAuthor(detailEntry.provider, author)
              : undefined
          }
          onOpenLink={openProjectLink}
          onTranslate={() => void translateDetail()}
          onRetry={() => void loadDetail(detailEntry, true)}
          width={detailWidth.width}
          clampWidth={detailWidth.clamp}
          onResizeEnd={detailWidth.commit}
          onResetWidth={detailWidth.reset}
          relations={detailRelations}
          relationsScanning={relationsScanning}
          onLoadRelations={loadRelations}
          onOpenInstalled={openInstalled}
        />
      )}
    </div>
  );
}

function StatusLine({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-surface-2 pr-2 pl-3 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg:not([class*='text-'])]:text-faint">
      {icon}
      {children}
    </div>
  );
}

function GroupDropZone({
  icon,
  label,
  onDrop,
}: {
  icon: ReactNode;
  label: string;
  onDrop: () => void;
}) {
  const [isOver, setIsOver] = useState(false);

  return (
    <div
      data-over={isOver || undefined}
      onDragOver={(event: DragEvent) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setIsOver(true);
      }}
      onDragLeave={(event: DragEvent) => {
        if (event.currentTarget.contains(event.relatedTarget as Node)) return;
        setIsOver(false);
      }}
      onDrop={(event: DragEvent) => {
        event.preventDefault();
        event.stopPropagation();
        setIsOver(false);
        onDrop();
      }}
      className="flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg bg-float-hover px-3 text-body font-medium text-muted-foreground transition-colors data-[over]:bg-row-selected data-[over]:text-foreground data-[over]:ring-2 data-[over]:ring-primary [&>svg]:shrink-0"
    >
      {icon}
      <Hint content={label} variant="text" truncatedOnly>
        <span className="min-w-0 truncate">{label}</span>
      </Hint>
    </div>
  );
}
