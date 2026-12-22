import { type DragEvent, memo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Ban,
  CircleAlert,
  CircleArrowUp,
  CloudOff,
  Copy,
  CopyX,
  Download,
  Ellipsis,
  Loader2,
  PackageCheck,
  Pin,
  Plus,
  ShieldQuestion,
  Trash2,
  Undo2,
} from "@/components/icons";
import { Provider } from "@/types/ModManager";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Hint } from "@renderer/components/Hint";
import { formatBytes } from "@renderer/utilities/file";
import { formatRelative } from "@renderer/utilities/date";
import { getLoaderInfo } from "@renderer/components/Loaders";
import {
  type SelectionGesture,
  hasSelectionModifier,
  preventShiftTextSelection,
  readSelectionGesture,
} from "@renderer/utilities/rangeSelection";
import { formatCompactNumber } from "@renderer/utilities/numbers";
import { ContentEntry } from "./entries";
import { ProjectIcon } from "./ProjectIcon";
import {
  displayTitle,
  installedVersionLabel,
  versionChange,
} from "./titles";
import {
  type ContentAction,
  type ContentActionSections,
  ContentMenuItems,
} from "./contentActions";

export const ROW_HEIGHT = 56;

export interface ContentRowActions {
  onOpen: (entry: ContentEntry) => void;
  onSelect: (entry: ContentEntry, gesture: SelectionGesture) => void;
  onInstall: (entry: ContentEntry) => void;
  onFetch: (entry: ContentEntry) => void;
  onDelete: (entry: ContentEntry) => void;
  onUpdate: (entry: ContentEntry) => void;
  onRestore: (entry: ContentEntry) => void;
  onToggleEnabled: (entry: ContentEntry, enabled: boolean) => void;
  onAuthor: (entry: ContentEntry) => void;
  menuFor: (entry: ContentEntry) => ContentActionSections;
  onMenuAction: (action: ContentAction) => void;
  onDragStart?: (entry: ContentEntry, event: DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
}

const PROVIDER_NAMES: Partial<Record<Provider, string>> = {
  [Provider.CURSEFORGE]: "CurseForge",
  [Provider.MODRINTH]: "Modrinth",
};

function Mark({
  hint,
  className,
  children,
}: {
  hint: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Hint content={hint} className="max-w-64">
      <span
        aria-label={hint}
        className={cn(
          "flex size-4 shrink-0 items-center justify-center [&_svg]:size-3.5",
          className,
        )}
      >
        {children}
      </span>
    </Hint>
  );
}

export const ContentRow = memo(function ContentRow({
  entry,
  lang,
  sizeUnits,
  isLibrary,
  isActive,
  isSelected,
  isDetailOpen,
  isSelectable,
  selectionActive = false,
  isEnabled,
  canEdit,
  canToggle,
  fileMissing,
  isInstalling = false,
  hasUpdate,
  latestVersion,
  isUnavailable,
  isUnchecked,
  notInCatalog = false,
  duplicate,
  gameVersion,
  heldVersion,
  foreignLoader,
  metric,
  changedAt,
  isBusy,
  lockedHint,
  isWorking = false,
  isDraggable = false,
  isDragged = false,
  actions,
}: {
  entry: ContentEntry;
  lang: string;
  sizeUnits: string[];
  isLibrary: boolean;
  isActive: boolean;
  isSelected: boolean;
  isDetailOpen: boolean;
  isSelectable: boolean;
  selectionActive?: boolean;
  isEnabled: boolean;
  canEdit: boolean;
  canToggle: boolean;
  fileMissing: boolean;
  isInstalling?: boolean;
  hasUpdate: boolean;
  latestVersion?: string;
  isUnavailable: boolean;
  isUnchecked: boolean;
  notInCatalog?: boolean;
  duplicate?: "extra" | "review" | "versions";
  gameVersion?: string;
  heldVersion?: string;
  foreignLoader?: string;
  metric?: "size" | "changed";
  changedAt?: number;
  isBusy: boolean;
  lockedHint?: string;
  isWorking?: boolean;
  isDraggable?: boolean;
  isDragged?: boolean;
  actions: ContentRowActions;
}) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);

  const installed = entry.installed;
  const title = displayTitle(entry.title);
  const versionLabel =
    isLibrary && installed ? installedVersionLabel(installed, gameVersion) : null;
  const isPinned = isLibrary && installed?.pinned === true;
  const downloads = formatCompactNumber(entry.stats?.downloads, lang);
  const author = isLibrary ? undefined : entry.project?.author;
  const locked = Boolean(lockedHint);
  const isOff = isLibrary && !isEnabled && !entry.pendingRemoved;
  const sections = menuOpen || contextOpen ? actions.menuFor(entry) : [];

  const isDownloading = fileMissing && isInstalling;
  const isAbsent = fileMissing && !isDownloading && !entry.pendingRemoved;
  const subline = entry.pendingRemoved
    ? t("modManager.deleted")
    : isLibrary && isDownloading
      ? t("modManager.installing")
      : isLibrary && isAbsent
        ? t("modManager.notDownloaded")
        : isOff
          ? t("modManager.disabledState")
          : entry.description || entry.fileName;

  const change =
    latestVersion && installed
      ? versionChange(installed, latestVersion, gameVersion)
      : null;
  const updateLabel = latestVersion
    ? t("modManager.updateTo", { version: latestVersion })
    : t("common.update");
  const updateChip = change
    ? change.from
      ? `${change.from} → ${change.to}`
      : change.to
    : t("common.update");

  const fetchButton = (
    <Hint content={lockedHint}>
      <Button
        size="xs"
        variant="outline"
        disabled={isBusy || locked}
        onClick={() => actions.onFetch(entry)}
      >
        <Plus />
        {t("modManager.install")}
      </Button>
    </Hint>
  );

  return (
    <ContextMenu onOpenChange={setContextOpen}>
      <ContextMenuTrigger asChild>
        <div
          role="option"
          aria-selected={isSelected}
          tabIndex={-1}
          data-active={isActive || undefined}
          data-open={isDetailOpen || undefined}
          data-dragged={isDragged || undefined}
          draggable={isDraggable || undefined}
          onDragStart={
            isDraggable
              ? (event) => actions.onDragStart?.(entry, event)
              : undefined
          }
          onDragEnd={isDraggable ? actions.onDragEnd : undefined}
          onMouseDown={isSelectable ? preventShiftTextSelection : undefined}
          onClick={(event) => {
            if (isSelectable && hasSelectionModifier(event)) {
              actions.onSelect(entry, readSelectionGesture(event));
              return;
            }
            actions.onOpen(entry);
          }}
          className="group flex h-13 min-w-0 cursor-pointer items-center gap-3 rounded-xl bg-surface-2 pr-2 pl-2.5 transition-colors hover:bg-surface-3 data-[active]:bg-surface-3 data-[dragged]:opacity-50 aria-selected:bg-row-selected data-[open]:bg-row-selected"
        >
          <div className="group/cover relative size-9 shrink-0">
            <div
              className={cn(
                "flex size-full items-center justify-center overflow-hidden rounded-lg bg-surface-3 text-faint",
                isOff && "opacity-50",
              )}
            >
              <ProjectIcon src={entry.iconUrl} size={36} />
            </div>
            {isSelectable && (
              <div
                className={cn(
                  "absolute inset-0 flex items-center justify-center rounded-lg bg-surface-3/90 transition-opacity has-[:focus-visible]:opacity-100",
                  isSelected || selectionActive
                    ? "opacity-100"
                    : "opacity-0 group-hover/cover:opacity-100",
                )}
                onClick={(event) => {
                  event.stopPropagation();
                  actions.onSelect(entry, readSelectionGesture(event, true));
                }}
              >
                <Checkbox checked={isSelected} aria-label={entry.title} />
              </div>
            )}
          </div>

          <div
            className={cn(
              "flex min-w-0 flex-1 flex-col gap-0.5",
              isOff && "opacity-60",
            )}
          >
            <div className="flex min-w-0 items-baseline gap-1.5">
              <Hint
                content={entry.title}
                variant="text"
                truncatedOnly={title === entry.title}
              >
                <span
                  className={cn(
                    "min-w-0 truncate text-sm font-semibold text-foreground",
                    entry.pendingRemoved && "text-muted-foreground line-through",
                  )}
                >
                  {title}
                </span>
              </Hint>
              {versionLabel && (
                <Hint content={versionLabel} variant="text" truncatedOnly>
                  <span className="max-w-24 shrink-0 truncate text-xs text-faint">
                    {versionLabel}
                  </span>
                </Hint>
              )}
              {author && (
                <Hint
                  content={t("modManager.authorProjects", { name: author.name })}
                  className="max-w-64"
                >
                  <button
                    type="button"
                    className="max-w-32 min-w-0 shrink-0 truncate text-xs text-faint transition-colors hover:text-foreground"
                    onClick={(event) => {
                      event.stopPropagation();
                      actions.onAuthor(entry);
                    }}
                  >
                    {author.name}
                  </button>
                </Hint>
              )}
            </div>
            <Hint content={subline} variant="text" truncatedOnly>
              <span
                className={cn(
                  "flex min-w-0 items-center gap-1 text-xs",
                  isLibrary && isAbsent
                    ? "text-warning"
                    : "text-muted-foreground",
                )}
              >
                {isLibrary && isDownloading && (
                  <Loader2 className="size-3 shrink-0 animate-spin" />
                )}
                <span className="min-w-0 truncate">{subline}</span>
              </span>
            </Hint>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 text-faint">
            {!isLibrary && downloads && (
              <Hint content={t("modManager.facts.downloads")} variant="text">
                <span className="flex min-w-16 shrink-0 items-center justify-end gap-1 text-xs whitespace-nowrap tabular-nums">
                  <Download className="size-3.5 shrink-0" />
                  {downloads}
                </span>
              </Hint>
            )}
            {isPinned && (
              <Mark
                hint={
                  heldVersion
                    ? t("modManager.pinnedWithUpdate", { version: heldVersion })
                    : t("modManager.pinned")
                }
                className="text-info"
              >
                <Pin />
              </Mark>
            )}
            {isUnavailable && (
              <Mark
                hint={
                  gameVersion && PROVIDER_NAMES[entry.provider]
                    ? t("modManager.incompatibleOn", {
                        provider: PROVIDER_NAMES[entry.provider],
                        version: gameVersion,
                      })
                    : t("modManager.incompatible")
                }
                className="text-destructive"
              >
                <Ban />
              </Mark>
            )}
            {isUnchecked && (
              <Mark hint={t("modManager.notChecked")}>
                <CloudOff />
              </Mark>
            )}
            {notInCatalog && (
              <Mark hint={t("modManager.notInCatalog")} className="text-warning">
                <ShieldQuestion />
              </Mark>
            )}
            {foreignLoader && (
              <span className="shrink-0 text-xs text-muted-foreground">
                {getLoaderInfo(foreignLoader).name}
              </span>
            )}
            {duplicate === "versions" && (
              <Mark
                hint={t("modManager.conflict.rowHint")}
                className="text-warning"
              >
                <CopyX />
              </Mark>
            )}
            {duplicate && duplicate !== "versions" && (
              <Mark
                hint={t(
                  duplicate === "extra"
                    ? "modManager.duplicateHint"
                    : "modManager.duplicateReviewHint",
                )}
                className="text-warning"
              >
                <Copy />
              </Mark>
            )}
            {!isLibrary &&
              installed &&
              (isAbsent ? (
                <span className="ml-1.5 flex shrink-0 items-center gap-1 text-xs text-warning">
                  <CircleAlert className="size-3.5" />
                  {t("modManager.notDownloaded")}
                </span>
              ) : isDownloading ? (
                <span className="ml-1.5 flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" />
                  {t("modManager.installing")}
                </span>
              ) : (
                <span className="ml-1.5 flex shrink-0 items-center gap-1 text-xs text-success">
                  <PackageCheck className="size-3.5" />
                  {t("modManager.installed")}
                </span>
              ))}
            {metric === "size" && entry.size > 0 && (
              <span className="w-16 shrink-0 text-right text-xs whitespace-nowrap tabular-nums">
                {formatBytes(entry.size, sizeUnits, 1)}
              </span>
            )}
            {metric === "changed" && changedAt ? (
              <span className="w-24 shrink-0 text-right text-xs whitespace-nowrap tabular-nums">
                {formatRelative(new Date(changedAt))}
              </span>
            ) : null}
          </div>

          <div
            className="flex shrink-0 items-center gap-1"
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
          >
            {entry.pendingRemoved ? (
              canEdit && (
                <Hint content={lockedHint}>
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={isBusy || locked}
                    onClick={() => actions.onRestore(entry)}
                  >
                    <Undo2 />
                    {t("modManager.restore")}
                  </Button>
                </Hint>
              )
            ) : isLibrary ? (
              <>
                {isAbsent && canEdit && fetchButton}
                {hasUpdate && canEdit && (
                  <Hint content={lockedHint ?? updateLabel}>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="text-success tabular-nums hover:bg-success/15 hover:text-success"
                      disabled={isBusy || locked}
                      aria-label={updateLabel}
                      onClick={() => actions.onUpdate(entry)}
                    >
                      <CircleArrowUp />
                      <span className="max-w-36 truncate">{updateChip}</span>
                    </Button>
                  </Hint>
                )}
                {canToggle && (
                  <Hint
                    content={
                      lockedHint ??
                      t(isEnabled ? "modManager.disable" : "modManager.enable")
                    }
                  >
                    <span className="inline-flex">
                      <Switch
                        checked={isEnabled}
                        disabled={isBusy || fileMissing || locked}
                        aria-label={entry.title}
                        className="mx-1"
                        onCheckedChange={(next) =>
                          actions.onToggleEnabled(entry, next)
                        }
                      />
                    </span>
                  </Hint>
                )}
              </>
            ) : canEdit && installed ? (
              <>
                {isAbsent && fetchButton}
                <Hint content={lockedHint ?? t("common.delete")}>
                  <Button
                    size="icon-xs"
                    variant="outline"
                    className="hover:text-destructive"
                    disabled={isBusy || isDownloading || locked}
                    aria-label={`${t("common.delete")} — ${title}`}
                    onClick={() => actions.onDelete(entry)}
                  >
                    <Trash2 />
                  </Button>
                </Hint>
              </>
            ) : canEdit ? (
              <Button
                size="xs"
                variant="outline"
                disabled={isBusy}
                aria-busy={isWorking}
                onClick={() => actions.onInstall(entry)}
              >
                {isWorking ? <Loader2 className="animate-spin" /> : <Plus />}
                {t(isWorking ? "modManager.installing" : "modManager.install")}
              </Button>
            ) : null}

            <DropdownMenu onOpenChange={setMenuOpen}>
              <Hint content={t("common.more")}>
                <DropdownMenuTrigger asChild>
                  <Button
                    size={isLibrary ? "icon-sm" : "icon-xs"}
                    variant={isLibrary ? "ghost" : "outline"}
                    aria-label={`${t("common.more")} — ${title}`}
                    className={cn(
                      "opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100",
                      isLibrary && "text-muted-foreground",
                      (menuOpen || isDetailOpen) && "opacity-100",
                    )}
                  >
                    <Ellipsis />
                  </Button>
                </DropdownMenuTrigger>
              </Hint>
              <DropdownMenuContent align="end" className="min-w-52">
                <ContentMenuItems
                  menu="dropdown"
                  sections={sections}
                  onAction={actions.onMenuAction}
                />
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-52">
        <ContentMenuItems
          menu="context"
          sections={sections}
          onAction={actions.onMenuAction}
        />
      </ContextMenuContent>
    </ContextMenu>
  );
});
