import { Fragment } from "react";
import type { TFunction } from "i18next";
import {
  CircleArrowUp,
  CopyPlus,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  FolderTree,
  Layers,
  Pin,
  PinOff,
  Plus,
  Power,
  PowerOff,
  SquareSplitHorizontal,
  Star,
  Trash2,
  Undo2,
  X,
} from "@/components/icons";
import { ProjectType } from "@/types/ModManager";
import {
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { Hint } from "@renderer/components/Hint";
import { ContentEntry, installedEntry } from "./entries";
import { isCheckableProject } from "./updates";
import { type ModGroup, UNGROUPED_ID } from "./modGroups";

type Icon = typeof Plus;

export type ContentActionId =
  | "install"
  | "update"
  | "enable"
  | "disable"
  | "restore"
  | "pin"
  | "unpin"
  | "group"
  | "set"
  | "culprit"
  | "favorite"
  | "unfavorite"
  | "elsewhere"
  | "page"
  | "file"
  | "delete";

export const CONTENT_ACTION_ICONS: Record<ContentActionId, Icon> = {
  install: Plus,
  update: CircleArrowUp,
  enable: Power,
  disable: PowerOff,
  restore: Undo2,
  pin: Pin,
  unpin: PinOff,
  group: FolderTree,
  set: Layers,
  culprit: SquareSplitHorizontal,
  favorite: Star,
  unfavorite: Star,
  elsewhere: CopyPlus,
  page: ExternalLink,
  file: FolderOpen,
  delete: Trash2,
};

const LABEL_KEYS: Record<ContentActionId, string> = {
  install: "modManager.install",
  update: "common.update",
  enable: "modManager.enable",
  disable: "modManager.disable",
  restore: "modManager.restore",
  pin: "modManager.pin",
  unpin: "modManager.unpin",
  group: "modGroups.toGroup",
  set: "modSets.toSet",
  culprit: "modManager.findCulprit",
  favorite: "modManager.favoriteAdd",
  unfavorite: "modManager.favoriteRemove",
  elsewhere: "modManager.installElsewhere",
  page: "modManager.goToWebsite",
  file: "modManager.showFile",
  delete: "common.delete",
};

export function contentActionLabel(t: TFunction, id: ContentActionId): string {
  return t(LABEL_KEYS[id]);
}

export interface ContentAction {
  id: ContentActionId | string;
  label: string;
  icon?: Icon;
  disabled?: boolean;
  hint?: string;
  destructive?: boolean;
  onSelect?: () => void;
  items?: ContentAction[];
}

export type ContentActionSections = ContentAction[][];

export interface ContentActionContext {
  t: TFunction;
  canEdit: boolean;
  isBusy: boolean;
  lockedHint?: string;
  isEnabled: (entry: ContentEntry) => boolean;
  canToggle: (entry: ContentEntry) => boolean;
  hasUpdate: (entry: ContentEntry) => boolean;
  hasFile: (entry: ContentEntry) => boolean;
  isFileMissing: (entry: ContentEntry) => boolean;
  groups: ModGroup[] | null;
  canFindCulprit: boolean;
  onUpdate: (entries: ContentEntry[]) => void;
  onSetEnabled: (entries: ContentEntry[], enabled: boolean) => void;
  onSetPinned: (entries: ContentEntry[], pinned: boolean) => void;
  onMoveToGroup: (entries: ContentEntry[], groupId: string) => void;
  onCreateGroup: (entries: ContentEntry[]) => void;
  onSaveToSet: (entries: ContentEntry[]) => void;
  onFindCulprit: (entries: ContentEntry[]) => void;
  onDelete: (entries: ContentEntry[]) => void;
  onRestore: (entry: ContentEntry) => void;
  onInstall: (entry: ContentEntry) => void;
  onFetch: (entries: ContentEntry[]) => void;
  onOpenPage: (entry: ContentEntry) => void;
  onShowFile: (entry: ContentEntry) => void;
  onInstallElsewhere?: (entry: ContentEntry) => void;
}

function action(
  t: TFunction,
  id: ContentActionId,
  onSelect: () => void,
  extra: Partial<ContentAction> = {},
): ContentAction {
  return {
    id,
    label: contentActionLabel(t, id),
    icon: CONTENT_ACTION_ICONS[id],
    onSelect,
    ...extra,
  };
}

export function installedContentActions(
  context: ContentActionContext,
  targets: ContentEntry[],
): {
  main: ContentAction[];
  more: ContentActionSections;
  remove: ContentAction | null;
} {
  const { t } = context;
  const installed = targets.filter(
    (entry) => entry.installed && !entry.pendingRemoved,
  );
  const single = installed.length === 1 ? installed[0] : null;
  const open: ContentAction[] = [];
  if (single?.url)
    open.push(action(t, "page", () => context.onOpenPage(single)));
  if (single && context.hasFile(single))
    open.push(action(t, "file", () => context.onShowFile(single)));

  if (installed.length === 0 || !context.canEdit)
    return { main: [], more: open.length > 0 ? [open] : [], remove: null };

  const locked = Boolean(context.lockedHint);
  const blocked = context.isBusy || locked;
  const lockedExtra = { disabled: blocked, hint: context.lockedHint };

  const main: ContentAction[] = [];
  const missing = installed.filter(context.isFileMissing);
  if (missing.length > 0)
    main.push(
      action(t, "install", () => context.onFetch(missing), lockedExtra),
    );

  const withUpdate = installed.filter(context.hasUpdate);
  if (withUpdate.length > 0)
    main.push(
      action(t, "update", () => context.onUpdate(withUpdate), lockedExtra),
    );

  const toggleable = installed.filter(context.canToggle);
  if (toggleable.length > 0) {
    const anyOff = toggleable.some((entry) => !context.isEnabled(entry));
    const anyOn = toggleable.some((entry) => context.isEnabled(entry));
    if (anyOff)
      main.push(
        action(
          t,
          "enable",
          () => context.onSetEnabled(toggleable, true),
          lockedExtra,
        ),
      );
    if (anyOn)
      main.push(
        action(
          t,
          "disable",
          () => context.onSetEnabled(toggleable, false),
          lockedExtra,
        ),
      );
  }

  const organize: ContentAction[] = [];
  const checkable = installed.filter(
    (entry) => entry.installed && isCheckableProject(entry.installed),
  );
  if (checkable.length > 0) {
    const allPinned = checkable.every(
      (entry) => entry.installed?.pinned === true,
    );
    organize.push(
      action(
        t,
        allPinned ? "unpin" : "pin",
        () => context.onSetPinned(checkable, !allPinned),
        { disabled: context.isBusy },
      ),
    );
  }

  if (context.groups) {
    const groups = context.groups;
    organize.push({
      id: "group",
      label: contentActionLabel(t, "group"),
      icon: CONTENT_ACTION_ICONS.group,
      disabled: context.isBusy,
      items: [
        ...groups.map((group) => ({
          id: `group:${group.id}`,
          label: group.name,
          icon: FolderTree,
          onSelect: () => context.onMoveToGroup(installed, group.id),
        })),
        {
          id: "group:new",
          label: t("modGroups.newGroup"),
          icon: FolderPlus,
          onSelect: () => context.onCreateGroup(installed),
        },
        ...(groups.length > 0
          ? [
              {
                id: "group:none",
                label: t("modGroups.ungroup"),
                icon: X,
                onSelect: () => context.onMoveToGroup(installed, UNGROUPED_ID),
              },
            ]
          : []),
      ],
    });
  }

  if (checkable.length > 0)
    organize.push(
      action(t, "set", () => context.onSaveToSet(checkable), {
        disabled: context.isBusy,
      }),
    );

  const mods = installed.filter(
    (entry) => entry.projectType === ProjectType.MOD,
  );
  if (context.canFindCulprit && mods.length >= 2)
    organize.push(
      action(t, "culprit", () => context.onFindCulprit(mods), {
        disabled: context.isBusy,
      }),
    );

  const remove = action(t, "delete", () => context.onDelete(installed), {
    ...lockedExtra,
    destructive: true,
  });

  return {
    main,
    more: [organize, open].filter((section) => section.length > 0),
    remove,
  };
}

export function rowContentActions(
  context: ContentActionContext,
  entry: ContentEntry,
  targets: ContentEntry[],
  isLibrary: boolean,
): ContentActionSections {
  const { t } = context;

  if (entry.pendingRemoved)
    return context.canEdit
      ? [
          [
            action(t, "restore", () => context.onRestore(entry), {
              disabled: context.isBusy || Boolean(context.lockedHint),
              hint: context.lockedHint,
            }),
          ],
        ]
      : [];

  if (isLibrary) {
    const { main, more, remove } = installedContentActions(context, targets);
    return [main, ...more, remove ? [remove] : []].filter(
      (section) => section.length > 0,
    );
  }

  const elsewhere = context.onInstallElsewhere
    ? [action(t, "elsewhere", () => context.onInstallElsewhere?.(entry))]
    : [];

  if (context.canEdit && entry.installed) {
    const { main, more, remove } = installedContentActions(context, [
      installedEntry(entry),
    ]);
    return [main, ...more, elsewhere, remove ? [remove] : []].filter(
      (section) => section.length > 0,
    );
  }

  const first: ContentAction[] = [];
  if (context.canEdit)
    first.push(
      action(t, "install", () => context.onInstall(entry), {
        disabled: context.isBusy,
      }),
    );
  const open: ContentAction[] = [];
  if (entry.url) open.push(action(t, "page", () => context.onOpenPage(entry)));
  open.push(...elsewhere);
  return [first, open].filter((section) => section.length > 0);
}

export function detailContentActions(
  context: ContentActionContext,
  entry: ContentEntry,
  extra: {
    isFavorite: boolean;
    onToggleFavorite?: () => void;
    onInstallElsewhere?: () => void;
  },
): ContentActionSections {
  const { t } = context;
  const sections: ContentActionSections = [];

  if (entry.installed && !entry.pendingRemoved) {
    sections.push(
      ...installedContentActions(context, [installedEntry(entry)]).more,
    );
  } else if (entry.url) {
    sections.push([action(t, "page", () => context.onOpenPage(entry))]);
  }

  const keep: ContentAction[] = [];
  if (extra.onToggleFavorite)
    keep.push(
      action(
        t,
        extra.isFavorite ? "unfavorite" : "favorite",
        extra.onToggleFavorite,
      ),
    );
  if (extra.onInstallElsewhere)
    keep.push(action(t, "elsewhere", extra.onInstallElsewhere));
  if (keep.length > 0) sections.push(keep);

  return sections;
}

export function ContentMenuItems({
  menu,
  sections,
  onAction,
}: {
  menu: "dropdown" | "context";
  sections: ContentActionSections;
  onAction?: (action: ContentAction) => void;
}) {
  const Item = menu === "context" ? ContextMenuItem : DropdownMenuItem;
  const Separator =
    menu === "context" ? ContextMenuSeparator : DropdownMenuSeparator;
  const Sub = menu === "context" ? ContextMenuSub : DropdownMenuSub;
  const SubTrigger =
    menu === "context" ? ContextMenuSubTrigger : DropdownMenuSubTrigger;
  const SubContent =
    menu === "context" ? ContextMenuSubContent : DropdownMenuSubContent;

  const renderItem = (item: ContentAction) => {
    if (item.items) {
      return (
        <Sub key={item.id}>
          <SubTrigger disabled={item.disabled}>
            {item.icon && <item.icon />}
            {item.label}
          </SubTrigger>
          <SubContent className="max-h-72 min-w-44">
            {item.items.map(renderItem)}
          </SubContent>
        </Sub>
      );
    }

    const node = (
      <Item
        key={item.id}
        disabled={item.disabled}
        variant={item.destructive ? "destructive" : "default"}
        onSelect={() => {
          onAction?.(item);
          item.onSelect?.();
        }}
      >
        {item.icon && <item.icon />}
        {item.id.startsWith("group:") ? (
          <Hint content={item.label} variant="text" truncatedOnly>
            <span className="max-w-56 min-w-0 truncate">{item.label}</span>
          </Hint>
        ) : (
          item.label
        )}
      </Item>
    );

    return item.hint && item.disabled ? (
      <Hint key={item.id} content={item.hint} side="left" wrapperClassName="grid">
        {node}
      </Hint>
    ) : (
      node
    );
  };

  return (
    <>
      {sections.map((section, index) => (
        <Fragment key={section[0]?.id ?? index}>
          {index > 0 && <Separator />}
          {section.map(renderItem)}
        </Fragment>
      ))}
    </>
  );
}
