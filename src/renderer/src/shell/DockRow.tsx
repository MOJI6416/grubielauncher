import { memo } from "react";
import { getDefaultStore, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { Ellipsis, EyeOff, Pin } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { getLoaderInfo } from "@renderer/components/Loaders";
import {
  accountAtom,
  installActiveAtom,
  isRunningAtom,
} from "@renderer/stores/atoms";
import type { Version } from "@renderer/classes/Version";
import type { RunGameParams } from "@renderer/features/launch/types";
import {
  buildInstanceActions,
  type InstanceAction,
} from "@renderer/features/instances/instanceActions";
import { InstanceCover } from "@renderer/features/instances/InstanceCover";
import { duplicateInstance } from "@renderer/features/instances/duplicateInstance";
import { requestInstanceDelete } from "@renderer/features/instances/deleteStore";
import { selectInstance } from "@renderer/features/instances/selectInstance";
import { openPortDialog } from "@renderer/features/port/portStore";
import { countFeature } from "@renderer/features/usage/usage";
import { setDockVisible } from "@renderer/features/layout/useLayout";
import { currentRouteAtom } from "@renderer/navigation/store";
import { navigate } from "@renderer/navigation/navigate";

const ROW_CLASS =
  "group relative flex h-10 w-full items-center rounded-lg transition-colors not-data-[indicator-active=true]:hover:bg-row-hover";

function isHomeOpen(): boolean {
  return getDefaultStore().get(currentRouteAtom).name === "home";
}

function activate(instance: Version, itemKey: string): void {
  countFeature("sidebar.instance");
  if (isHomeOpen()) {
    void selectInstance(instance, getDefaultStore().get(accountAtom));
    return;
  }
  navigate({ name: "instance", id: itemKey });
}

function openFromHome(itemKey: string): void {
  if (isHomeOpen()) navigate({ name: "instance", id: itemKey });
}

function DockMenu({
  kind,
  instance,
  itemKey,
  isRunning,
  runGame,
}: {
  kind: "context" | "dropdown";
  instance: Version;
  itemKey: string;
  isRunning: boolean;
  runGame: (params: RunGameParams) => Promise<void>;
}) {
  const { t } = useTranslation();
  const account = useAtomValue(accountAtom);
  const isLaunching = useAtomValue(isRunningAtom);
  const isInstallActive = useAtomValue(installActiveAtom);

  const Item = kind === "context" ? ContextMenuItem : DropdownMenuItem;
  const Separator =
    kind === "context" ? ContextMenuSeparator : DropdownMenuSeparator;

  const hide: InstanceAction = {
    id: "dock-hide",
    label: t("layout.hideFromSidebar"),
    icon: EyeOff,
    onSelect: () => setDockVisible(itemKey, instance.version.name, false),
  };
  const groups = buildInstanceActions({
    instance,
    t,
    canPlay: !!account && !isLaunching,
    isRunningInstance: isRunning,
    onPlay: () => void runGame({ version: instance }),
    onPlayAnother: () => void runGame({ version: instance }),
    onDuplicate: () => void duplicateInstance(instance),
    onPort: () => openPortDialog(instance),
    onDelete: () => requestInstanceDelete(instance),
    account,
    isBusy: isLaunching || isInstallActive,
  }).map((group) =>
    group.some((action) => action.id === "pin") ? [...group, hide] : group,
  );

  return groups.map((group, index) => (
    <div key={group[0]?.id ?? index}>
      {index > 0 && <Separator />}
      {group.map((action) => (
        <Item
          key={action.id}
          variant={action.destructive ? "destructive" : "default"}
          disabled={action.disabled}
          onSelect={action.onSelect}
        >
          <action.icon />
          <span>{action.label}</span>
        </Item>
      ))}
    </div>
  ));
}

export interface DockRowProps {
  instance: Version;
  itemKey: string;
  name: string;
  image?: string;
  folder: string;
  loader: string;
  gameVersion: string;
  current?: "page" | "true";
  isPinned: boolean;
  isRunning: boolean;
  collapsed: boolean;
  t: TFunction;
  runGame: (params: RunGameParams) => Promise<void>;
}

export const DockRow = memo(function DockRow({
  instance,
  itemKey,
  name,
  image,
  folder,
  loader,
  gameVersion,
  current,
  isPinned,
  isRunning,
  collapsed,
  t,
  runGame,
}: DockRowProps) {
  const menu = { instance, itemKey, isRunning, runGame };

  const cover = (
    <span className="relative shrink-0">
      <InstanceCover
        image={image}
        folder={folder}
        loader={loader}
        className={collapsed ? "size-8 rounded-lg" : "size-7 rounded-lg"}
      />
      {collapsed && isRunning && (
        <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-success ring-2 ring-sidebar" />
      )}
    </span>
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          data-indicator-active={current !== undefined}
          className={cn(ROW_CLASS, "shrink-0")}
        >
          {collapsed ? (
            <Hint content={name} side="right">
              <button
                type="button"
                aria-label={name}
                aria-current={current}
                onClick={() => activate(instance, itemKey)}
                onDoubleClick={() => openFromHome(itemKey)}
                className="flex size-full items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {cover}
              </button>
            </Hint>
          ) : (
            <>
              <button
                type="button"
                aria-current={current}
                onClick={() => activate(instance, itemKey)}
                onDoubleClick={() => openFromHome(itemKey)}
                className="flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-lg pr-1 pl-2 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {cover}
                <span className="flex min-w-0 flex-1 flex-col">
                  <Hint
                    content={name}
                    variant="text"
                    side="right"
                    truncatedOnly
                  >
                    <span className="truncate text-body leading-4 font-medium text-foreground">
                      {name}
                    </span>
                  </Hint>
                  <span className="flex min-w-0 items-center gap-1.5 text-xs leading-4 text-faint">
                    <span
                      aria-hidden
                      className={`size-1.5 shrink-0 rounded-full ${getLoaderInfo(loader).dot}`}
                    />
                    <span className="truncate">{gameVersion}</span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 group-focus-within:hidden group-hover:hidden group-has-aria-expanded:hidden">
                  {isPinned && (
                    <Pin
                      aria-label={t("layout.pin")}
                      className="size-3 text-faint"
                    />
                  )}
                  {isRunning && (
                    <span className="size-1.5 rounded-full bg-success" />
                  )}
                </span>
              </button>
              <DropdownMenu>
                <Hint content={t("common.more")}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={`${t("common.more")} — ${name}`}
                      className="mr-1 hidden shrink-0 group-focus-within:flex group-hover:flex aria-expanded:flex"
                    >
                      <Ellipsis />
                    </Button>
                  </DropdownMenuTrigger>
                </Hint>
                <DropdownMenuContent
                  side="right"
                  align="start"
                  className="min-w-56"
                >
                  <DockMenu kind="dropdown" {...menu} />
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-56">
        <DockMenu kind="context" {...menu} />
      </ContextMenuContent>
    </ContextMenu>
  );
});
