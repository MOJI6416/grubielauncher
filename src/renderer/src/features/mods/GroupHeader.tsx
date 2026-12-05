import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronRight,
  Ellipsis,
  FolderPen,
  Power,
  PowerOff,
  Trash2,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { ContentEntry } from "./entries";
import { UNGROUPED_ID } from "./modGroups";

export const GROUP_HEADER_HEIGHT = 36;

export interface GroupHeaderActions {
  onToggleCollapsed: (groupId: string) => void;
  onSetEnabled: (entries: ContentEntry[], enabled: boolean) => void;
  onRename: (groupId: string, name: string) => void;
  onDelete: (groupId: string, name: string) => void;
  onDrop: (groupId: string) => void;
}

export function GroupHeader({
  groupId,
  name,
  count,
  collapsed,
  entries,
  allDisabled,
  canToggle,
  isBusy,
  lockedHint,
  canDrop = false,
  actions,
}: {
  groupId: string;
  name: string;
  count: number;
  collapsed: boolean;
  entries: ContentEntry[];
  allDisabled: boolean;
  canToggle: boolean;
  isBusy: boolean;
  lockedHint?: string;
  canDrop?: boolean;
  actions: GroupHeaderActions;
}) {
  const { t } = useTranslation();
  const isUngrouped = groupId === UNGROUPED_ID;
  const title = isUngrouped ? t("modGroups.ungrouped") : name;
  const toggleLabel = t(allDisabled ? "modGroups.enableAll" : "modGroups.disableAll");
  const [isOver, setIsOver] = useState(false);

  return (
    <ContextMenu>
    <ContextMenuTrigger asChild disabled={isUngrouped}>
    <div
      data-drop-target={canDrop || undefined}
      data-drop-over={(canDrop && isOver) || undefined}
      onDragOver={
        canDrop
          ? (event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              setIsOver(true);
            }
          : undefined
      }
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node)) return;
        setIsOver(false);
      }}
      onDrop={
        canDrop
          ? (event) => {
              event.preventDefault();
              event.stopPropagation();
              setIsOver(false);
              actions.onDrop(groupId);
            }
          : undefined
      }
      className="flex h-9 min-w-0 items-center gap-1 rounded-md border-b border-border/60 px-1 transition-colors data-[drop-over]:bg-primary-soft data-[drop-target]:outline-1 data-[drop-target]:-outline-offset-1 data-[drop-target]:outline-primary/30 data-[drop-target]:outline-dashed data-[drop-over]:outline-primary"
    >
      <button
        type="button"
        disabled={isUngrouped}
        aria-expanded={isUngrouped ? undefined : !collapsed}
        aria-label={
          isUngrouped
            ? undefined
            : t(collapsed ? "modGroups.expand" : "modGroups.collapse")
        }
        onClick={() => actions.onToggleCollapsed(groupId)}
        className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 text-left transition-colors enabled:hover:bg-row-hover"
      >
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 text-faint transition-transform",
            !collapsed && "rotate-90",
            isUngrouped && "invisible",
          )}
        />
        <Hint content={title} variant="text" truncatedOnly>
          <span
            className={cn(
              "min-w-0 truncate text-2xs font-semibold tracking-[0.06em] uppercase",
              allDisabled ? "text-faint line-through" : "text-muted-foreground",
            )}
          >
            {title}
          </span>
        </Hint>
        <span className="shrink-0 font-mono text-3xs text-faint tabular-nums">
          {count}
        </span>
      </button>

      {canToggle && (
        <Hint content={lockedHint ?? toggleLabel}>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={toggleLabel}
            disabled={isBusy || Boolean(lockedHint)}
            className={
              allDisabled
                ? "text-warning hover:bg-warning/15 hover:text-warning"
                : "text-faint hover:text-foreground"
            }
            onClick={() => actions.onSetEnabled(entries, allDisabled)}
          >
            {allDisabled ? (
              <PowerOff className="size-4" />
            ) : (
              <Power className="size-4" />
            )}
          </Button>
        </Hint>
      )}

      {!isUngrouped && (
        <DropdownMenu>
          <Hint content={t("modGroups.menu")}>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-sm"
                variant="ghost"
                className="text-faint hover:text-foreground"
                aria-label={t("modGroups.menu")}
              >
                <Ellipsis className="size-4" />
              </Button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => actions.onRename(groupId, name)}>
              <FolderPen />
              {t("modGroups.rename")}
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => actions.onDelete(groupId, name)}
            >
              <Trash2 />
              {t("modGroups.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
    </ContextMenuTrigger>
    <ContextMenuContent>
      <ContextMenuItem onSelect={() => actions.onRename(groupId, name)}>
        <FolderPen />
        {t("modGroups.rename")}
      </ContextMenuItem>
      <ContextMenuItem
        variant="destructive"
        onSelect={() => actions.onDelete(groupId, name)}
      >
        <Trash2 />
        {t("modGroups.delete")}
      </ContextMenuItem>
    </ContextMenuContent>
    </ContextMenu>
  );
}
