import { Dispatch, SetStateAction } from "react";
import {
  CheckCheck,
  ChevronDown,
  CircleArrowUp,
  CloudOff,
  Copy,
  CopyX,
  FolderInput,
  FolderPlus,
  FolderTree,
  Layers,
  ListFilter,
  ListRestart,
  Pin,
  PinOff,
  Plug,
  PowerOff,
  SquareSplitHorizontal,
  Trash2,
  X,
} from "@/components/icons";
import { ProjectType } from "@/types/ModManager";
import { Loader } from "@/types/Loader";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import { Hint } from "@renderer/components/Hint";
import { getLoaderInfo } from "@renderer/components/Loaders";
import { ContentEntry, canToggleType } from "./entries";
import { LibraryFacet } from "./filters";
import type { TFunction } from "i18next";
import type { UpdateCheckResult } from "./useUpdateCheck";
import type { UpdateChannel } from "@/shared/updateChannel";
import { UpdateChannelItems } from "./UpdateChannelMenu";

import type { CatalogFilterChip, DuplicateMarks } from "./filters";
import { type ModGroup, UNGROUPED_ID } from "./modGroups";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface ContentStatusBarProps {
  addForeignFiles: () => Promise<void>;
  applyUpdateFor: (keys: string[]) => void;
  bar:
    | "selection"
    | "foreign"
    | "bisect"
    | "conflicts"
    | "duplicates"
    | "updates"
    | "unchecked"
    | "connector"
    | null;
  clearFilterChips: () => void;
  duplicates: DuplicateMarks;
  conflicts: number;
  onKeepOneVersion: () => void;
  onFindCulprit?: (entries: ContentEntry[]) => void;
  onOpenBisect: () => void;
  filterChips: { key: LibraryFacet; label: string }[] | CatalogFilterChip[];
  foreignFiles: string[];
  isBusy: boolean;
  lockedHint?: string;
  libraryEntries: ContentEntry[];
  libraryFacets: LibraryFacet[];
  loader: Loader | undefined;
  projectType: ProjectType;
  removeDuplicateRecords: (targets: ContentEntry[]) => void;
  removeEntries: (targets: ContentEntry[]) => Promise<void>;
  removeFilterChip: (key: string) => void;
  saveToSet: (entries: ContentEntry[]) => void;
  canGroup: boolean;
  groups: ModGroup[];
  moveToGroup: (entries: ContentEntry[], groupId: string) => void;
  createGroupFor: (entries: ContentEntry[]) => void;
  selectedCheckable: ContentEntry[];
  selectedEntries: ContentEntry[];
  selection: Set<string>;
  selectionAllPinned: boolean;
  setCatalogLoader: Dispatch<SetStateAction<Loader | null>>;
  setEnabledFor: (entries: ContentEntry[], enabled: boolean) => Promise<void>;
  setLibraryFacets: Dispatch<SetStateAction<LibraryFacet[]>>;
  setPinnedFor: (targets: ContentEntry[], pinned: boolean) => void;
  setQuery: Dispatch<SetStateAction<string>>;
  setRawQuery: Dispatch<SetStateAction<string>>;
  setSelection: Dispatch<SetStateAction<Set<string>>>;
  t: TFunction<"translation", undefined>;
  trashForeignFiles: () => Promise<void>;
  uncheckedCount: number;
  updatableCount: number;
  updateCheck: UpdateCheckResult;
  updateChannel: {
    instance: UpdateChannel | null;
    inherited: UpdateChannel;
    effective: UpdateChannel;
    onChange: (channel: UpdateChannel | null) => void;
  };
}

export function ContentStatusBar({
  addForeignFiles,
  applyUpdateFor,
  bar,
  saveToSet,
  canGroup,
  groups,
  moveToGroup,
  createGroupFor,
  clearFilterChips,
  duplicates,
  conflicts,
  onKeepOneVersion,
  onFindCulprit,
  onOpenBisect,
  filterChips,
  foreignFiles,
  isBusy,
  lockedHint,
  libraryEntries,
  libraryFacets,
  loader,
  projectType,
  removeDuplicateRecords,
  removeEntries,
  removeFilterChip,
  selectedCheckable,
  selectedEntries,
  selection,
  selectionAllPinned,
  setCatalogLoader,
  setEnabledFor,
  setLibraryFacets,
  setPinnedFor,
  setQuery,
  setRawQuery,
  setSelection,
  t,
  trashForeignFiles,
  uncheckedCount,
  updatableCount,
  updateCheck,
  updateChannel,
}: ContentStatusBarProps) {
  const locked = Boolean(lockedHint);

  return (
    <>
      <Collapse show={filterChips.length > 0}>
        {filterChips.length > 0 ? (
          <div className="mb-2 flex h-7 items-center gap-1.5 overflow-x-auto">
            {filterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                className="flex h-6 shrink-0 items-center gap-1 rounded-md bg-surface-2 px-2 text-xs text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground"
                onClick={() => removeFilterChip(chip.key)}
              >
                {chip.label}
                <X className="size-3" />
              </button>
            ))}
            <button
              type="button"
              className="flex h-6 shrink-0 items-center gap-1 rounded-md px-2 text-xs text-faint transition-colors hover:text-foreground"
              onClick={clearFilterChips}
            >
              <ListRestart className="size-3" />
              {t("modManager.resetFilters")}
            </button>
          </div>
        ) : null}
      </Collapse>

      <Collapse show={bar !== null}>
        {bar === "selection" ? (
          <div className="mb-2.5 flex h-9 items-center gap-2 rounded-lg border border-primary/40 bg-primary-soft px-2.5">
            <span className="text-xs font-medium text-foreground">
              {t("modManager.selectedCount", { count: selection.size })}
            </span>

            <div className="ml-auto flex items-center gap-1">
              <Hint content={lockedHint}>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  disabled={isBusy || locked}
                  onClick={() =>
                    applyUpdateFor(selectedEntries.map((item) => item.key))
                  }
                >
                  <CircleArrowUp className="size-3.5" />
                  {t("common.update")}
                </Button>
              </Hint>

              {canGroup && (
                <DropdownMenu>
                  <Hint content={t("modGroups.explain")} className="max-w-64">
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-xs"
                        disabled={isBusy}
                      >
                        <FolderTree className="size-3.5" />
                        {t("modGroups.toGroup")}
                      </Button>
                    </DropdownMenuTrigger>
                  </Hint>
                  <DropdownMenuContent align="end" className="max-h-72">
                    {groups.map((group) => (
                      <DropdownMenuItem
                        key={group.id}
                        onSelect={() => moveToGroup(selectedEntries, group.id)}
                      >
                        <FolderTree />
                        <Hint content={group.name} variant="text" truncatedOnly>
                          <span className="min-w-0 truncate">{group.name}</span>
                        </Hint>
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuItem
                      onSelect={() => createGroupFor(selectedEntries)}
                    >
                      <FolderPlus />
                      {t("modGroups.newGroup")}
                    </DropdownMenuItem>
                    {groups.length > 0 && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() =>
                            moveToGroup(selectedEntries, UNGROUPED_ID)
                          }
                        >
                          <X />
                          {t("modGroups.ungroup")}
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {selectedCheckable.length > 0 && (
                <Hint content={t("modSets.explain")} className="max-w-64">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    disabled={isBusy}
                    onClick={() => saveToSet(selectedCheckable)}
                  >
                    <Layers className="size-3.5" />
                    {t("modSets.toSet")}
                  </Button>
                </Hint>
              )}

              {selectedCheckable.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  disabled={isBusy}
                  onClick={() =>
                    setPinnedFor(selectedCheckable, !selectionAllPinned)
                  }
                >
                  {selectionAllPinned ? (
                    <PinOff className="size-3.5" />
                  ) : (
                    <Pin className="size-3.5" />
                  )}
                  {t(
                    selectionAllPinned ? "modManager.unpin" : "modManager.pin",
                  )}
                </Button>
              )}

              {canToggleType(projectType) && (
                <>
                  <Hint content={lockedHint}>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      disabled={isBusy || locked}
                      onClick={() => void setEnabledFor(selectedEntries, true)}
                    >
                      <CheckCheck className="size-3.5" />
                      {t("modManager.enable")}
                    </Button>
                  </Hint>

                  <Hint content={lockedHint}>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      disabled={isBusy || locked}
                      onClick={() => void setEnabledFor(selectedEntries, false)}
                    >
                      <PowerOff className="size-3.5" />
                      {t("modManager.disable")}
                    </Button>
                  </Hint>
                </>
              )}

              {onFindCulprit &&
                projectType === ProjectType.MOD &&
                selectedEntries.length >= 2 && (
                  <Hint content={t("bisect.entry.selectionHint")} className="max-w-64">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      disabled={isBusy}
                      onClick={() => onFindCulprit(selectedEntries)}
                    >
                      <SquareSplitHorizontal className="size-3.5" />
                      {t("bisect.entry.selection")}
                    </Button>
                  </Hint>
                )}

              <Hint content={lockedHint}>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-destructive hover:bg-destructive/15 hover:text-destructive"
                  disabled={isBusy || locked}
                  onClick={() => {
                    removeEntries(selectedEntries);
                    setSelection(new Set());
                  }}
                >
                  <Trash2 className="size-3.5" />
                  {t("common.delete")}
                </Button>
              </Hint>

              <Hint content={t("common.cancel")}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="size-7"
                  aria-label={t("common.cancel")}
                  onClick={() => setSelection(new Set())}
                >
                  <X className="size-3.5" />
                </Button>
              </Hint>
            </div>
          </div>
        ) : bar === "foreign" ? (
          <div className="mb-2.5 flex h-9 items-center gap-2 rounded-lg border border-border bg-surface-2 px-2.5">
            <FolderInput className="size-4 shrink-0 text-faint" />
            <Hint content={t("modManager.foreignHint")}>
              <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                {t("modManager.foreignFiles", {
                  count: foreignFiles.length,
                })}
              </span>
            </Hint>
            <Hint content={lockedHint}>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 shrink-0 px-2.5 text-xs"
                disabled={isBusy || locked}
                onClick={() => void trashForeignFiles()}
              >
                {t("modManager.foreignTrash")}
              </Button>
            </Hint>
            <Hint content={lockedHint}>
              <Button
                size="sm"
                variant="secondary"
                className="h-7 shrink-0 px-2.5 text-xs"
                disabled={isBusy || locked}
                onClick={() => void addForeignFiles()}
              >
                {t("modManager.foreignAdd")}
              </Button>
            </Hint>
          </div>
        ) : bar === "updates" ? (
          <div className="mb-2.5 flex h-9 items-center gap-2 rounded-lg border border-warning/40 bg-surface-2 px-2.5">
            <CircleArrowUp className="size-4 shrink-0 text-warning" />
            <Hint
              content={t("modManager.availableUpdates", {
                count: updatableCount,
              })}
              variant="text"
              truncatedOnly
            >
              <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                {t("modManager.availableUpdates", { count: updatableCount })}
              </span>
            </Hint>
            <DropdownMenu>
              <DropdownMenuTrigger asChild disabled={isBusy}>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 shrink-0 gap-1 px-2 text-xs text-muted-foreground"
                  aria-label={t("modManager.updateChannel.title")}
                >
                  {t(`modManager.updateChannel.short.${updateChannel.effective}`)}
                  <ChevronDown className="size-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <UpdateChannelItems
                  instanceChannel={updateChannel.instance}
                  inheritedChannel={updateChannel.inherited}
                  onChange={updateChannel.onChange}
                />
              </DropdownMenuContent>
            </DropdownMenu>
            {!libraryFacets.includes("update") && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 shrink-0 px-2.5 text-xs"
                onClick={() => setLibraryFacets(["update"])}
              >
                <ListFilter className="size-3.5" />
                {t("modManager.updatesShow")}
              </Button>
            )}
            <Hint content={lockedHint}>
              <Button
                size="sm"
                variant="secondary"
                className="h-7 shrink-0 px-2.5 text-xs"
                disabled={isBusy || locked}
                onClick={() => applyUpdateFor([...updateCheck.updatable])}
              >
                {t("modManager.updateAll")}
              </Button>
            </Hint>
          </div>
        ) : bar === "unchecked" ? (
          <div className="mb-2.5 flex h-9 items-center gap-2 rounded-lg border border-border bg-surface-2 px-2.5">
            <CloudOff className="size-4 shrink-0 text-faint" />
            <Hint
              content={t("modManager.uncheckedUpdates", {
                count: uncheckedCount,
              })}
              variant="text"
              truncatedOnly
            >
              <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                {t("modManager.uncheckedUpdates", { count: uncheckedCount })}
              </span>
            </Hint>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 shrink-0 px-2.5 text-xs"
              disabled={isBusy || updateCheck.isChecking}
              onClick={() => updateCheck.check(true)}
            >
              {t("modManager.retryCheck")}
            </Button>
          </div>
        ) : bar === "connector" ? (
          <div className="mb-2.5 flex h-9 items-center gap-2 rounded-lg border border-border bg-surface-2 px-2.5">
            <Plug className="size-4 shrink-0 text-faint" />
            <Hint
              content={t("modManager.connectorHint", {
                loader: getLoaderInfo(loader).name,
              })}
              variant="text"
              truncatedOnly
            >
              <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                {t("modManager.connectorHint", {
                  loader: getLoaderInfo(loader).name,
                })}
              </span>
            </Hint>
            <Button
              size="sm"
              variant="secondary"
              className="h-7 shrink-0 px-2.5 text-xs"
              onClick={() => {
                setCatalogLoader(null);
                setRawQuery("Sinytra Connector");
                setQuery("Sinytra Connector");
              }}
            >
              {t("modManager.connectorFind")}
            </Button>
          </div>
        ) : bar === "bisect" ? (
          <div className="mb-2.5 flex h-9 items-center gap-2 rounded-lg border border-info/40 bg-surface-2 px-2.5">
            <SquareSplitHorizontal className="size-4 shrink-0 text-info" />
            <Hint content={t("bisect.locked")} variant="text" truncatedOnly>
              <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                {t("bisect.locked")}
              </span>
            </Hint>
            <Button
              size="sm"
              variant="secondary"
              className="h-7 shrink-0 px-2.5 text-xs"
              onClick={onOpenBisect}
            >
              {t("bisect.continue")}
            </Button>
          </div>
        ) : bar === "conflicts" ? (
          <div className="mb-2.5 flex h-9 items-center gap-2 rounded-lg border border-warning/40 bg-surface-2 px-2.5">
            <CopyX className="size-4 shrink-0 text-warning" />
            <Hint content={t("modManager.conflict.barHint")} className="max-w-72">
              <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                {t("modManager.conflict.bar", { count: conflicts })}
              </span>
            </Hint>
            {!libraryFacets.includes("duplicate") && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 shrink-0 px-2.5 text-xs"
                onClick={() => setLibraryFacets(["duplicate"])}
              >
                {t("modManager.duplicatesShow")}
              </Button>
            )}
            <Hint content={lockedHint}>
              <Button
                size="sm"
                variant="secondary"
                className="h-7 shrink-0 px-2.5 text-xs"
                disabled={isBusy || locked}
                onClick={onKeepOneVersion}
              >
                {t("modManager.conflict.keepOne")}
              </Button>
            </Hint>
          </div>
        ) : bar === "duplicates" ? (
          <div className="mb-2.5 flex h-9 items-center gap-2 rounded-lg border border-warning/40 bg-surface-2 px-2.5">
            <Copy className="size-4 shrink-0 text-warning" />
            <Hint content={t("modManager.duplicatesHint")}>
              <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                {t("modManager.duplicatesFound", {
                  count: duplicates.groups,
                })}
              </span>
            </Hint>
            {!libraryFacets.includes("duplicate") && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 shrink-0 px-2.5 text-xs"
                onClick={() => setLibraryFacets(["duplicate"])}
              >
                {t("modManager.duplicatesShow")}
              </Button>
            )}
            {duplicates.extra.size > 0 && (
              <Hint content={lockedHint}>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 shrink-0 px-2.5 text-xs"
                  disabled={isBusy || locked}
                  onClick={() => {
                    removeDuplicateRecords(
                      libraryEntries.filter((entry) =>
                        duplicates.extra.has(entry.key),
                      ),
                    );
                    if (duplicates.extra.size === duplicates.all.size) {
                      setLibraryFacets((prev) =>
                        prev.filter((facet) => facet !== "duplicate"),
                      );
                    }
                  }}
                >
                  {t("modManager.duplicatesRemove")}
                </Button>
              </Hint>
            )}
          </div>
        ) : null}
      </Collapse>
    </>
  );
}
