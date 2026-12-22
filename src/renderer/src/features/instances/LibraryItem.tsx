import { memo, type DragEvent, type RefObject } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Ellipsis, FolderPlus } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { assignToGroup } from "@/shared/instancesFile";
import type { InstancesView } from "@/types/Settings";
import type { Version } from "@renderer/classes/Version";
import { Hint } from "@renderer/components/Hint";
import {
  accountAtom,
  installActiveAtom,
  isRunningAtom,
} from "@renderer/stores/atoms";
import { openPortDialog } from "@renderer/features/port/portStore";
import { requestInstanceDelete } from "./deleteStore";
import { duplicateInstance } from "./duplicateInstance";
import { buildInstanceActions } from "./instanceActions";
import {
  InstanceRow,
  InstanceTile,
  type InstanceCardFacts,
} from "./InstanceCard";
import { instanceGroupsAtom, updateInstancesFile } from "./instancesStore";

export interface LibraryItemActions {
  select: (instance: Version) => void;
  open: (instance: Version) => void;
  play: (instance: Version) => void;
  manageTags: (itemKey: string, name: string) => void;
  createGroup: () => void;
  startDrag: (itemKey: string, event: DragEvent<HTMLElement>) => void;
  endDrag: () => void;
  allowDrop: (event: DragEvent<HTMLElement>) => void;
  drop: (itemKey: string, event: DragEvent<HTMLElement>) => void;
}

type LibraryMenuProps = {
  instance: Version;
  itemKey: string;
  isRunning: boolean;
  actions: RefObject<LibraryItemActions>;
};

function useLibraryMenu({
  instance,
  itemKey,
  isRunning,
  actions,
}: LibraryMenuProps) {
  const { t } = useTranslation();
  const account = useAtomValue(accountAtom);
  const isLaunching = useAtomValue(isRunningAtom);
  const isInstallActive = useAtomValue(installActiveAtom);

  return buildInstanceActions({
    instance,
    t,
    canPlay: !!account && !isLaunching,
    isRunningInstance: isRunning,
    onPlay: () => actions.current.play(instance),
    onPlayAnother: () => actions.current.play(instance),
    onManageTags: () =>
      actions.current.manageTags(itemKey, instance.version.name),
    onDuplicate: () => void duplicateInstance(instance),
    onPort: () => openPortDialog(instance),
    onDelete: () => requestInstanceDelete(instance),
    account,
    isBusy: isLaunching || isInstallActive,
    deleteShortcut: "Del",
  });
}

function MoreMenu(props: LibraryMenuProps) {
  return useLibraryMenu(props)
    .slice(1)
    .map((group, index) => (
      <div key={group[0]?.id ?? index}>
        {index > 0 && <DropdownMenuSeparator />}
        {group.map((action) => (
          <DropdownMenuItem
            key={action.id}
            variant={action.destructive ? "destructive" : "default"}
            disabled={action.disabled}
            onSelect={action.onSelect}
          >
            <action.icon />
            <span>{action.label}</span>
            {action.shortcut && (
              <DropdownMenuShortcut>{action.shortcut}</DropdownMenuShortcut>
            )}
          </DropdownMenuItem>
        ))}
      </div>
    ));
}

function GroupItems({
  itemKey,
  onCreate,
}: {
  itemKey: string;
  onCreate: () => void;
}) {
  const { t } = useTranslation();
  const groups = useAtomValue(instanceGroupsAtom);

  return (
    <>
      <ContextMenuItem
        onSelect={() =>
          updateInstancesFile((file) => assignToGroup(file, itemKey, null))
        }
      >
        {t("versions.groups.none")}
      </ContextMenuItem>
      {groups.map((group) => (
        <ContextMenuItem
          key={group.id}
          onSelect={() =>
            updateInstancesFile((file) =>
              assignToGroup(file, itemKey, group.id),
            )
          }
        >
          {group.name}
        </ContextMenuItem>
      ))}
      <ContextMenuSeparator />
      <ContextMenuItem onSelect={onCreate}>
        <FolderPlus />
        <span>{t("versions.groups.create")}</span>
      </ContextMenuItem>
    </>
  );
}

function RowMenu(props: LibraryMenuProps) {
  const { t } = useTranslation();

  return useLibraryMenu(props).map((group, index) => (
    <div key={group[0]?.id ?? index}>
      {index > 0 && <ContextMenuSeparator />}
      {group.map((action) => (
        <ContextMenuItem
          key={action.id}
          variant={action.destructive ? "destructive" : "default"}
          disabled={action.disabled}
          onSelect={action.onSelect}
        >
          <action.icon />
          <span>{action.label}</span>
          {action.shortcut && (
            <ContextMenuShortcut>{action.shortcut}</ContextMenuShortcut>
          )}
        </ContextMenuItem>
      ))}
      {index === 2 && (
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <FolderPlus />
            <span>{t("versions.groups.addTo")}</span>
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <GroupItems
              itemKey={props.itemKey}
              onCreate={() => props.actions.current.createGroup()}
            />
          </ContextMenuSubContent>
        </ContextMenuSub>
      )}
    </div>
  ));
}

export interface LibraryItemProps extends InstanceCardFacts {
  instance: Version;
  view: InstancesView;
  canDelete: boolean;
  actions: RefObject<LibraryItemActions>;
}

export const LibraryItem = memo(function LibraryItem({
  instance,
  view,
  canDelete,
  actions,
  ...facts
}: LibraryItemProps) {
  const { t } = useTranslation();
  const { itemKey, name } = facts;
  const menuProps: LibraryMenuProps = {
    instance,
    itemKey,
    isRunning: facts.status === "running",
    actions,
  };

  const card = {
    ...facts,
    menu: (
      <DropdownMenu>
        <Hint content={t("common.more")}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${t("common.more")} — ${name}`}
              onClick={(event) => event.stopPropagation()}
            >
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
        </Hint>
        <DropdownMenuContent
          align="end"
          className="min-w-56"
          onClick={(event) => event.stopPropagation()}
        >
          <MoreMenu {...menuProps} />
        </DropdownMenuContent>
      </DropdownMenu>
    ),
    onSelect: () => actions.current.select(instance),
    onOpen: () => actions.current.open(instance),
    onPlay: () => actions.current.play(instance),
    onDelete: canDelete ? () => requestInstanceDelete(instance) : undefined,
    dragProps: {
      draggable: true,
      onDragStart: (event: DragEvent<HTMLElement>) =>
        actions.current.startDrag(itemKey, event),
      onDragEnd: () => actions.current.endDrag(),
      onDragOver: (event: DragEvent<HTMLElement>) =>
        actions.current.allowDrop(event),
      onDrop: (event: DragEvent<HTMLElement>) =>
        actions.current.drop(itemKey, event),
    },
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger className="contents">
        {view === "grid" ? (
          <InstanceTile {...card} />
        ) : (
          <InstanceRow {...card} compact={view === "compact"} />
        )}
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-56">
        <RowMenu {...menuProps} />
      </ContextMenuContent>
    </ContextMenu>
  );
});
