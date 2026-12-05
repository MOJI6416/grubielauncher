import { type DragEvent, memo } from "react";
import { useTranslation } from "react-i18next";
import {
  Ban,
  Boxes,
  CircleArrowUp,
  CloudOff,
  Copy,
  CopyX,
  Download,
  Heart,
  Monitor,
  MonitorCog,
  PackageCheck,
  Pin,
  Plus,
  Power,
  PowerOff,
  Server,
  ShieldQuestion,
  Trash2,
  Undo2,
  UserPlus,
  UserRound,
  Loader2,
} from "@/components/icons";
import { Provider } from "@/types/ModManager";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Hint } from "@renderer/components/Hint";
import { formatBytes } from "@renderer/utilities/file";
import { formatRelative } from "@renderer/utilities/date";
import { LoaderLabel } from "@renderer/components/Loaders";
import {
  type SelectionGesture,
  hasSelectionModifier,
  preventShiftTextSelection,
  readSelectionGesture,
} from "@renderer/utilities/rangeSelection";
import { ContentEntry } from "./entries";
import type { ContentOrigin } from "./filters";
import { formatCompactNumber } from "@renderer/utilities/numbers";
import { ProjectIcon } from "./ProjectIcon";
import { displayTitle, installedVersionLabel } from "./titles";
import { ContentProviderIcon } from "@renderer/components/ContentProviderIcon";

export const ROW_HEIGHT = 56;

export interface ContentRowActions {
  onOpen: (entry: ContentEntry) => void;
  onSelect: (entry: ContentEntry, gesture: SelectionGesture) => void;
  onInstall: (entry: ContentEntry) => void;
  onUpdate: (entry: ContentEntry) => void;
  onDelete: (entry: ContentEntry) => void;
  onRestore: (entry: ContentEntry) => void;
  onToggleEnabled: (entry: ContentEntry, enabled: boolean) => void;
  onAuthor: (entry: ContentEntry) => void;
  onDragStart?: (entry: ContentEntry, event: DragEvent<HTMLDivElement>) => void;
  onDragEnd?: () => void;
}

const PROVIDER_NAMES: Partial<Record<Provider, string>> = {
  [Provider.CURSEFORGE]: "CurseForge",
  [Provider.MODRINTH]: "Modrinth",
};

function SideMark({ side }: { side: ContentEntry["side"] }) {
  if (side === "client") return <Monitor className="size-3 shrink-0" />;
  if (side === "server") return <Server className="size-3 shrink-0" />;
  return <MonitorCog className="size-3 shrink-0" />;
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
  isEnabled,
  canEdit,
  canToggle,
  fileMissing,
  hasUpdate,
  isUnavailable,
  isUnchecked,
  notInCatalog = false,
  duplicate,
  gameVersion,
  heldVersion,
  foreignLoader,
  changedAt,
  origin,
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
  isEnabled: boolean;
  canEdit: boolean;
  canToggle: boolean;
  fileMissing: boolean;
  hasUpdate: boolean;
  isUnavailable: boolean;
  isUnchecked: boolean;
  notInCatalog?: boolean;
  duplicate?: "extra" | "review" | "versions";
  gameVersion?: string;
  heldVersion?: string;
  foreignLoader?: string;
  changedAt?: number;
  origin?: ContentOrigin;
  isBusy: boolean;
  lockedHint?: string;
  isWorking?: boolean;
  isDraggable?: boolean;
  isDragged?: boolean;
  actions: ContentRowActions;
}) {
  const { t } = useTranslation();

  const installed = entry.installed;
  const title = displayTitle(entry.title);
  const versionLabel =
    isLibrary && installed ? installedVersionLabel(installed, gameVersion) : null;
  const isPinned = isLibrary && installed?.pinned === true;
  const downloads = formatCompactNumber(entry.stats?.downloads, lang);
  const follows =
    entry.provider === Provider.MODRINTH
      ? formatCompactNumber(entry.stats?.follows, lang)
      : null;
  const author = isLibrary ? undefined : entry.project?.author;
  const locked = Boolean(lockedHint);

  return (
    <div
      role="option"
      aria-selected={isSelected}
      tabIndex={-1}
      data-active={isActive || undefined}
      data-open={isDetailOpen || undefined}
      data-dragged={isDragged || undefined}
      draggable={isDraggable || undefined}
      onDragStart={
        isDraggable ? (event) => actions.onDragStart?.(entry, event) : undefined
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
      className="group flex h-14 min-w-0 cursor-pointer items-center gap-2.5 rounded-lg px-2 transition-colors hover:bg-row-hover data-[active]:bg-row-hover data-[dragged]:opacity-50 aria-selected:bg-row-selected data-[open]:bg-row-selected"
    >
      {isSelectable ? (
        <div
          className="flex size-5 shrink-0 items-center justify-center"
          onClick={(event) => {
            event.stopPropagation();
            actions.onSelect(entry, readSelectionGesture(event, true));
          }}
        >
          <Checkbox
            checked={isSelected}
            aria-label={entry.title}
            className={
              isSelected
                ? ""
                : "opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
            }
          />
        </div>
      ) : null}

      <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-surface-1 text-faint">
        <ProjectIcon src={entry.iconUrl} size={36} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
        <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
          <Hint
            content={entry.title}
            variant="text"
            truncatedOnly={title === entry.title}
          >
            <span
              className={`min-w-16 truncate text-sm leading-4 ${
                entry.pendingRemoved || !isEnabled
                  ? "text-muted-foreground line-through"
                  : "text-foreground"
              }`}
            >
              {title}
            </span>
          </Hint>

          {versionLabel && (
            <Hint content={versionLabel} variant="text" truncatedOnly>
              <span className="max-w-24 min-w-0 truncate font-mono text-2xs leading-4 text-faint">
                {versionLabel}
              </span>
            </Hint>
          )}

          {isPinned && (
            <Hint
              content={
                heldVersion
                  ? t("modManager.pinnedWithUpdate", { version: heldVersion })
                  : t("modManager.pinned")
              }
              className="max-w-64"
            >
              <span className="flex size-4 shrink-0 items-center justify-center text-info">
                <Pin className="size-3" />
              </span>
            </Hint>
          )}

          {hasUpdate && (
            <span className="shrink-0 rounded-sm bg-warning/15 px-1.5 py-0.5 text-3xs leading-3 font-medium text-warning">
              {t("modManager.availableUpdate")}
            </span>
          )}

          {isUnavailable && (
            <Hint
              content={
                gameVersion && PROVIDER_NAMES[entry.provider]
                  ? t("modManager.incompatibleOn", {
                      provider: PROVIDER_NAMES[entry.provider],
                      version: gameVersion,
                    })
                  : t("modManager.incompatible")
              }
            >
              <span className="flex size-4 shrink-0 items-center justify-center rounded-sm text-destructive">
                <Ban className="size-3.5" />
              </span>
            </Hint>
          )}

          {isUnchecked && (
            <Hint content={t("modManager.notChecked")}>
              <span className="flex size-4 shrink-0 items-center justify-center rounded-sm text-faint">
                <CloudOff className="size-3.5" />
              </span>
            </Hint>
          )}

          {notInCatalog && (
            <Hint content={t("modManager.notInCatalog")} className="max-w-64">
              <span className="flex size-4 shrink-0 items-center justify-center rounded-sm text-warning">
                <ShieldQuestion className="size-3.5" />
              </span>
            </Hint>
          )}

          {foreignLoader && (
            <LoaderLabel
              loader={foreignLoader}
              className="shrink-0 rounded-sm bg-surface-3 px-1.5 py-0.5 text-3xs leading-3 font-medium text-muted-foreground"
            />
          )}

          {duplicate === "versions" && (
            <Hint content={t("modManager.conflict.rowHint")} className="max-w-64">
              <span className="flex shrink-0 items-center gap-1 rounded-sm bg-warning/15 px-1.5 py-0.5 text-3xs leading-3 font-medium text-warning">
                <CopyX className="size-2.5" />
                {t("modManager.conflict.badge")}
              </span>
            </Hint>
          )}

          {duplicate && duplicate !== "versions" && (
            <Hint
              content={t(
                duplicate === "extra"
                  ? "modManager.duplicateHint"
                  : "modManager.duplicateReviewHint",
              )}
              className="max-w-64"
            >
              <span className="flex shrink-0 items-center gap-1 rounded-sm bg-warning/15 px-1.5 py-0.5 text-3xs leading-3 font-medium text-warning">
                <Copy className="size-2.5" />
                {t("modManager.duplicateBadge")}
              </span>
            </Hint>
          )}

          {!isLibrary && installed && (
            <span className="flex shrink-0 items-center gap-1 rounded-sm bg-success/15 px-1.5 py-0.5 text-3xs leading-3 font-medium text-success">
              <PackageCheck className="size-2.5" />
              {t("modManager.installed")}
            </span>
          )}

          {entry.pendingRemoved && (
            <span className="shrink-0 rounded-sm bg-destructive/15 px-1.5 py-0.5 text-3xs leading-3 font-medium text-destructive">
              {t("modManager.deleted")}
            </span>
          )}
        </div>

        <div className="flex min-w-0 items-center gap-2 text-xs leading-4 text-faint">
          <span className="flex shrink-0 items-center gap-1">
            <ContentProviderIcon provider={entry.provider} className="size-3" />
          </span>

          {isLibrary ? (
            <>
              <span className="flex shrink-0 items-center gap-1">
                <SideMark side={entry.side} />
                {t(`modManager.sides.${entry.side}`)}
              </span>
              {origin && (
                <Hint
                  content={t(`modManager.origin.${origin}Hint`)}
                  className="max-w-64"
                >
                  <span className="flex shrink-0 items-center gap-1">
                    {origin === "pack" ? (
                      <Boxes className="size-3" />
                    ) : (
                      <UserPlus className="size-3" />
                    )}
                    {t(`modManager.origin.${origin}`)}
                  </span>
                </Hint>
              )}
              {changedAt ? (
                <span className="shrink-0 tabular-nums">
                  {formatRelative(new Date(changedAt))}
                </span>
              ) : null}
              <Hint content={entry.fileName} variant="text" truncatedOnly>
                <span className="min-w-0 truncate">
                  {fileMissing && !entry.pendingRemoved
                    ? t("modManager.notDownloaded")
                    : entry.fileName || entry.description}
                </span>
              </Hint>
            </>
          ) : (
            <>
              {author && (
                <Hint
                  content={t("modManager.authorProjects", { name: author.name })}
                  className="max-w-64"
                >
                  <button
                    type="button"
                    className="flex max-w-32 min-w-0 shrink-0 items-center gap-1 rounded-sm transition-colors hover:text-foreground"
                    onClick={(event) => {
                      event.stopPropagation();
                      actions.onAuthor(entry);
                    }}
                  >
                    <UserRound className="size-3 shrink-0" />
                    <span className="truncate">{author.name}</span>
                  </button>
                </Hint>
              )}
              {downloads && (
                <span className="flex shrink-0 items-center gap-1 tabular-nums">
                  <Download className="size-3 shrink-0" />
                  {downloads}
                </span>
              )}
              {follows && (
                <span className="flex shrink-0 items-center gap-1 tabular-nums">
                  <Heart className="size-3 shrink-0" />
                  {follows}
                </span>
              )}
              <Hint content={entry.description} variant="text" truncatedOnly>
                <span className="min-w-0 truncate">{entry.description}</span>
              </Hint>
            </>
          )}
        </div>
      </div>

      {isLibrary && entry.size > 0 && (
        <span className="shrink-0 font-mono text-xs tabular-nums text-faint">
          {formatBytes(entry.size, sizeUnits, 1)}
        </span>
      )}

      <div
        className="flex shrink-0 items-center gap-1"
        onClick={(event) => event.stopPropagation()}
      >
        {entry.pendingRemoved ? (
          <Hint content={lockedHint ?? t("modManager.restore")}>
            <Button
              size="icon-sm"
              variant="secondary"
              disabled={isBusy || locked}
              aria-label={t("modManager.restore")}
              onClick={() => actions.onRestore(entry)}
            >
              <Undo2 className="size-4" />
            </Button>
          </Hint>
        ) : isLibrary ? (
          <>
            {hasUpdate && canEdit && (
              <Hint content={lockedHint ?? t("common.update")}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="text-warning hover:bg-warning/15 hover:text-warning"
                  disabled={isBusy || locked}
                  aria-label={t("common.update")}
                  onClick={() => actions.onUpdate(entry)}
                >
                  <CircleArrowUp className="size-4" />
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
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className={
                    isEnabled
                      ? "text-faint hover:text-foreground"
                      : "text-warning hover:bg-warning/15 hover:text-warning"
                  }
                  disabled={isBusy || fileMissing || locked}
                  aria-label={t(
                    isEnabled ? "modManager.disable" : "modManager.enable",
                  )}
                  onClick={() => actions.onToggleEnabled(entry, !isEnabled)}
                >
                  {isEnabled ? (
                    <Power className="size-4" />
                  ) : (
                    <PowerOff className="size-4" />
                  )}
                </Button>
              </Hint>
            )}

            {canEdit && (
              <Hint content={lockedHint ?? t("common.delete")}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="text-faint hover:bg-destructive/15 hover:text-destructive"
                  disabled={isBusy || locked}
                  aria-label={t("common.delete")}
                  onClick={() => actions.onDelete(entry)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </Hint>
            )}
          </>
        ) : canEdit && !installed ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2.5"
            disabled={isBusy}
            aria-busy={isWorking}
            onClick={() => actions.onInstall(entry)}
          >
            {isWorking ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Plus className="size-3.5" />
            )}
            {t(isWorking ? "modManager.installing" : "modManager.install")}
          </Button>
        ) : null}
      </div>
    </div>
  );
});
