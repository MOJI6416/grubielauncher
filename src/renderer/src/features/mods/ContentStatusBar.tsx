import { Dispatch, SetStateAction } from "react";
import {
  CircleArrowUp,
  CloudOff,
  Copy,
  CopyX,
  Ellipsis,
  FolderInput,
  ListRestart,
  Plug,
  SquareSplitHorizontal,
  X,
} from "@/components/icons";
import { Loader } from "@/types/Loader";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Hint } from "@renderer/components/Hint";
import { getLoaderInfo } from "@renderer/components/Loaders";
import type { TFunction } from "i18next";
import { ContentEntry } from "./entries";
import type { CatalogFilterChip, DuplicateMarks, LibraryFacet } from "./filters";
import type { UpdateCheckResult } from "./useUpdateCheck";
import { StatusLine } from "./StatusLine";
import type { CatalogLoaderChoice } from "./catalogLoader";
import {
  ContentMenuItems,
  type ContentAction,
  type installedContentActions,
} from "./contentActions";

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
  onOpenBisect: () => void;
  filterChips: { key: LibraryFacet; label: string }[] | CatalogFilterChip[];
  foreignFiles: string[];
  isBusy: boolean;
  lockedHint?: string;
  libraryEntries: ContentEntry[];
  libraryFacets: LibraryFacet[];
  loader: Loader | undefined;
  removeDuplicateRecords: (targets: ContentEntry[]) => void;
  removeFilterChip: (key: string) => void;
  selection: Set<string>;
  selectionActions: ReturnType<typeof installedContentActions>;
  onMenuAction: (action: ContentAction) => void;
  setCatalogLoader: Dispatch<SetStateAction<CatalogLoaderChoice | null>>;
  setLibraryFacets: Dispatch<SetStateAction<LibraryFacet[]>>;
  setQuery: Dispatch<SetStateAction<string>>;
  setRawQuery: Dispatch<SetStateAction<string>>;
  setSelection: Dispatch<SetStateAction<Set<string>>>;
  t: TFunction<"translation", undefined>;
  trashForeignFiles: () => Promise<void>;
  uncheckedCount: number;
  updatableCount: number;
  updateCheck: UpdateCheckResult;
  showUpdatesBelow: boolean;
}

function ActionButton({
  action,
  onAction,
}: {
  action: ContentAction;
  onAction: (action: ContentAction) => void;
}) {
  const Icon = action.icon;
  return (
    <Hint content={action.disabled ? action.hint : undefined}>
      <Button
        size="xs"
        variant="ghost"
        className={
          action.destructive
            ? "text-destructive hover:bg-destructive/15 hover:text-destructive"
            : undefined
        }
        disabled={action.disabled}
        onClick={() => {
          onAction(action);
          action.onSelect?.();
        }}
      >
        {Icon && <Icon />}
        {action.label}
      </Button>
    </Hint>
  );
}

export function ContentStatusBar({
  addForeignFiles,
  applyUpdateFor,
  bar,
  clearFilterChips,
  duplicates,
  conflicts,
  onKeepOneVersion,
  onOpenBisect,
  filterChips,
  foreignFiles,
  isBusy,
  lockedHint,
  libraryEntries,
  libraryFacets,
  loader,
  removeDuplicateRecords,
  removeFilterChip,
  selection,
  selectionActions,
  onMenuAction,
  setCatalogLoader,
  setLibraryFacets,
  setQuery,
  setRawQuery,
  setSelection,
  t,
  trashForeignFiles,
  uncheckedCount,
  updatableCount,
  updateCheck,
  showUpdatesBelow,
}: ContentStatusBarProps) {
  const locked = Boolean(lockedHint);
  const runSelection = (action: ContentAction) => {
    onMenuAction(action);
  };
  const updatesLine = (
    <StatusLine
      icon={<CircleArrowUp className="text-success" />}
      text={t("modManager.availableUpdates", { count: updatableCount })}
    >
      {!libraryFacets.includes("update") && (
        <Button
          size="xs"
          variant="ghost"
          onClick={() => setLibraryFacets(["update"])}
        >
          {t("modManager.updatesShow")}
        </Button>
      )}
      <Hint content={lockedHint}>
        <Button
          size="xs"
          variant="outline"
          disabled={isBusy || locked}
          onClick={() => applyUpdateFor([...updateCheck.updatable])}
        >
          {t("modManager.updateAll")}
        </Button>
      </Hint>
    </StatusLine>
  );

  return (
    <>
      <Collapse show={filterChips.length > 0}>
        {filterChips.length > 0 ? (
          <div className="mb-2 flex h-7 min-w-0 items-center gap-1.5 overflow-x-auto">
            {filterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                className="flex h-7 max-w-48 shrink-0 items-center gap-1 rounded-lg bg-surface-2 pr-1.5 pl-2.5 text-xs text-foreground transition-colors hover:bg-surface-3"
                onClick={() => removeFilterChip(chip.key)}
              >
                <Hint content={chip.label} variant="text" truncatedOnly>
                  <span className="min-w-0 truncate">{chip.label}</span>
                </Hint>
                <X className="size-3 shrink-0 text-faint" />
              </button>
            ))}
            <Button
              size="xs"
              variant="ghost"
              className="shrink-0 text-muted-foreground"
              onClick={clearFilterChips}
            >
              <ListRestart />
              {t("modManager.resetFilters")}
            </Button>
          </div>
        ) : null}
      </Collapse>

      <Collapse show={bar !== null}>
        <div className="pb-2">
          {bar === "selection" ? (
            <StatusLine
              className="bg-row-selected"
              text={t("modManager.selectedCount", { count: selection.size })}
            >
              {selectionActions.main.map((action) => (
                <ActionButton
                  key={action.id}
                  action={action}
                  onAction={runSelection}
                />
              ))}
              {selectionActions.more.length > 0 && (
                <DropdownMenu>
                  <Hint content={t("common.more")}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={t("common.more")}
                      >
                        <Ellipsis />
                      </Button>
                    </DropdownMenuTrigger>
                  </Hint>
                  <DropdownMenuContent align="end" className="min-w-52">
                    <ContentMenuItems
                      menu="dropdown"
                      sections={selectionActions.more}
                      onAction={runSelection}
                    />
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {selectionActions.remove && (
                <ActionButton
                  action={selectionActions.remove}
                  onAction={runSelection}
                />
              )}
              <Hint content={t("modManager.clearSelection")}>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t("modManager.clearSelection")}
                  onClick={() => setSelection(new Set())}
                >
                  <X />
                </Button>
              </Hint>
            </StatusLine>
          ) : bar === "foreign" ? (
            <StatusLine
              icon={<FolderInput />}
              text={t("modManager.foreignFiles", { count: foreignFiles.length })}
              hint={t("modManager.foreignHint")}
            >
              <Hint content={lockedHint}>
                <Button
                  size="xs"
                  variant="ghost"
                  disabled={isBusy || locked}
                  onClick={() => void trashForeignFiles()}
                >
                  {t("modManager.foreignTrash")}
                </Button>
              </Hint>
              <Hint content={lockedHint}>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={isBusy || locked}
                  onClick={() => void addForeignFiles()}
                >
                  {t("modManager.foreignAdd")}
                </Button>
              </Hint>
            </StatusLine>
          ) : bar === "updates" ? (
            updatesLine
          ) : bar === "unchecked" ? (
            <StatusLine
              icon={<CloudOff />}
              text={t("modManager.uncheckedUpdates", { count: uncheckedCount })}
            />
          ) : bar === "connector" ? (
            <StatusLine
              icon={<Plug />}
              text={t("modManager.connectorHint", {
                loader: getLoaderInfo(loader).name,
              })}
            >
              <Button
                size="xs"
                variant="outline"
                onClick={() => {
                  setCatalogLoader(null);
                  setRawQuery("Sinytra Connector");
                  setQuery("Sinytra Connector");
                }}
              >
                {t("modManager.connectorFind")}
              </Button>
            </StatusLine>
          ) : bar === "bisect" ? (
            <StatusLine
              icon={<SquareSplitHorizontal className="text-info" />}
              text={t("bisect.locked")}
            >
              <Button size="xs" variant="outline" onClick={onOpenBisect}>
                {t("bisect.continue")}
              </Button>
            </StatusLine>
          ) : bar === "conflicts" ? (
            <StatusLine
              icon={<CopyX className="text-warning" />}
              text={t("modManager.conflict.bar", { count: conflicts })}
              hint={t("modManager.conflict.barHint")}
            >
              {!libraryFacets.includes("duplicate") && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setLibraryFacets(["duplicate"])}
                >
                  {t("modManager.duplicatesShow")}
                </Button>
              )}
              <Hint content={lockedHint}>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={isBusy || locked}
                  onClick={onKeepOneVersion}
                >
                  {t("modManager.conflict.keepOne")}
                </Button>
              </Hint>
            </StatusLine>
          ) : bar === "duplicates" ? (
            <StatusLine
              icon={<Copy className="text-warning" />}
              text={t("modManager.duplicatesFound", { count: duplicates.groups })}
              hint={t("modManager.duplicatesHint")}
            >
              {!libraryFacets.includes("duplicate") && (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setLibraryFacets(["duplicate"])}
                >
                  {t("modManager.duplicatesShow")}
                </Button>
              )}
              {duplicates.extra.size > 0 && (
                <Hint content={lockedHint}>
                  <Button
                    size="xs"
                    variant="outline"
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
            </StatusLine>
          ) : null}
        </div>
      </Collapse>

      <Collapse show={showUpdatesBelow}>
        <div className="pb-2">{updatesLine}</div>
      </Collapse>
    </>
  );
}
