import { useMemo } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { ChevronRight, Ellipsis, EyeOff, Pin, Plus } from "@/components/icons";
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
import { SlidingIndicator } from "@renderer/components/SlidingIndicator";
import {
  accountAtom,
  installActiveAtom,
  isRunningAtom,
  selectedVersionAtom,
  versionsAtom,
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
import { instancePinnedAtom } from "@renderer/features/instances/instancesStore";
import { runningSessionsAtom } from "@renderer/features/instances/instanceStats";
import { openNewInstance } from "@renderer/features/instances/newInstance";
import {
  activityTime,
  instanceKey,
} from "@renderer/features/instances/selectors";
import { selectInstance } from "@renderer/features/instances/selectInstance";
import { openPortDialog } from "@renderer/features/port/portStore";
import { countFeature } from "@renderer/features/usage/usage";
import {
  dockEntries,
  isSlotHidden,
  slotId,
} from "@renderer/features/layout/layout";
import {
  dockHiddenAtom,
  setDockVisible,
  setPinned,
  setSlotVisible,
  useLayout,
  useLayoutEditing,
} from "@renderer/features/layout/useLayout";
import { SlotToggle } from "@renderer/features/layout/SlotToggle";
import { currentRouteAtom } from "@renderer/navigation/store";
import { navigate } from "@renderer/navigation/navigate";
import { useSlidingIndicator } from "@renderer/utilities/useSlidingIndicator";
import { useSidebarCollapsed } from "./sidebarCollapse";

const ROW_CLASS =
  "group relative flex h-10 w-full items-center rounded-lg transition-colors not-data-[indicator-active=true]:hover:bg-row-hover";

function MenuItems({
  groups,
  kind,
}: {
  groups: InstanceAction[][];
  kind: "context" | "dropdown";
}) {
  const Item = kind === "context" ? ContextMenuItem : DropdownMenuItem;
  const Separator =
    kind === "context" ? ContextMenuSeparator : DropdownMenuSeparator;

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

export function InstanceDock({
  runGame,
}: {
  runGame: (params: RunGameParams) => Promise<void>;
}) {
  const versions = useAtomValue(versionsAtom);
  const sessions = useAtomValue(runningSessionsAtom);
  const isLaunching = useAtomValue(isRunningAtom);
  const account = useAtomValue(accountAtom);
  const isInstallActive = useAtomValue(installActiveAtom);
  const route = useAtomValue(currentRouteAtom);
  const selected = useAtomValue(selectedVersionAtom);
  const pinned = useAtomValue(instancePinnedAtom);
  const dockHidden = useAtomValue(dockHiddenAtom);
  const collapsed = useSidebarCollapsed();
  const layout = useLayout();
  const editing = useLayoutEditing();
  const isSectionHidden = isSlotHidden(layout, slotId.section("dock"));
  const indicator = useSlidingIndicator<HTMLDivElement>();
  const { t } = useTranslation();
  const title = t("shell.nav.instances");

  const byActivity = useMemo(
    () => [...versions].sort((a, b) => activityTime(b) - activityTime(a)),
    [versions],
  );

  const ordered = useMemo(
    () =>
      dockEntries(byActivity, {
        key: instanceKey,
        pinned,
        hidden: editing ? [] : dockHidden,
        limit: editing ? 0 : layout.dockLimit,
      }),
    [byActivity, pinned, dockHidden, editing, layout.dockLimit],
  );

  const running = useMemo(
    () => new Set(sessions.map((session) => session.versionName)),
    [sessions],
  );

  const missing = versions.length - ordered.length;
  const isHome = route.name === "home";
  const activeKey =
    route.name === "instance" || route.name === "chunks"
      ? route.id
      : isHome && selected
        ? instanceKey(selected)
        : null;

  const activate = (instance: Version, key: string) => {
    countFeature("sidebar.instance");
    if (isHome) {
      void selectInstance(instance, account);
      return;
    }
    navigate({ name: "instance", id: key });
  };

  const actionsFor = (instance: Version, key: string): InstanceAction[][] => {
    const groups = buildInstanceActions({
      instance,
      t,
      canPlay: !!account && !isLaunching,
      isRunningInstance: running.has(instance.version.name),
      onPlay: () => void runGame({ version: instance }),
      onPlayAnother: () => void runGame({ version: instance }),
      onDuplicate: () => void duplicateInstance(instance),
      onPort: () => openPortDialog(instance),
      onDelete: () => requestInstanceDelete(instance),
      account,
      isBusy: isLaunching || isInstallActive,
    });
    const hide: InstanceAction = {
      id: "dock-hide",
      label: t("layout.hideFromSidebar"),
      icon: EyeOff,
      onSelect: () => setDockVisible(key, instance.version.name, false),
    };

    return groups.map((group) =>
      group.some((action) => action.id === "pin") ? [...group, hide] : group,
    );
  };

  if (editing) {
    return (
      <div className="mt-4 flex min-h-0 shrink-0 flex-col">
        <div className="flex h-6 shrink-0 items-center gap-1.5 pr-1 pl-3">
          <span
            className={cn(
              "text-xs font-medium text-muted-foreground",
              isSectionHidden && "opacity-45",
            )}
          >
            {title}
          </span>
          <SlotToggle
            hidden={isSectionHidden}
            label={title}
            onToggle={() =>
              setSlotVisible(slotId.section("dock"), title, isSectionHidden)
            }
            className="ml-auto"
          />
        </div>
        {!isSectionHidden && (
          <div className="flex flex-col gap-0.5">
            {ordered.map((instance) => {
              const key = instanceKey(instance);
              const name = instance.version.name;
              const isPinned = pinned.includes(key);
              const isHiddenHere = dockHidden.includes(key);
              const pinLabel = isPinned ? t("layout.unpin") : t("layout.pin");

              return (
                <div
                  key={key}
                  className={cn(
                    "flex h-10 w-full items-center gap-2 rounded-lg pr-1 pl-2",
                    isHiddenHere && "opacity-45",
                  )}
                >
                  <InstanceCover
                    image={instance.version.image}
                    folder={instance.versionPath}
                    loader={instance.version.loader.name}
                    className="size-6 rounded-md"
                  />
                  <Hint
                    content={name}
                    variant="text"
                    side="right"
                    truncatedOnly
                  >
                    <span className="min-w-0 flex-1 truncate text-body text-foreground">
                      {name}
                    </span>
                  </Hint>
                  <span className="flex shrink-0 items-center gap-0.5">
                    <Hint content={pinLabel} side="right">
                      <button
                        type="button"
                        aria-pressed={isPinned}
                        aria-label={pinLabel}
                        onClick={() => setPinned(key, !isPinned)}
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          isPinned
                            ? "text-foreground"
                            : "text-faint hover:text-foreground",
                        )}
                      >
                        <Pin className="size-3.5" />
                      </button>
                    </Hint>
                    <SlotToggle
                      hidden={isHiddenHere}
                      label={name}
                      onToggle={() => setDockVisible(key, name, isHiddenHere)}
                    />
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (ordered.length === 0) return null;

  return (
    <div className="mt-4 flex min-h-24 flex-1 flex-col">
      {collapsed ? (
        <div className="mx-auto mb-1 h-px w-6 shrink-0 bg-border" />
      ) : (
        <div className="flex h-6 shrink-0 items-center gap-1.5 pr-1 pl-3">
          <span className="min-w-0 truncate text-xs font-medium text-muted-foreground">
            {title}
          </span>
          <span className="text-xs text-faint tabular-nums">
            {versions.length}
          </span>
          <Hint content={isLaunching ? undefined : t("shell.nav.newInstance")}>
            <button
              type="button"
              disabled={isLaunching}
              aria-label={t("shell.nav.newInstance")}
              onClick={() => {
                countFeature("sidebar.newInstance");
                openNewInstance();
              }}
              className="ml-auto flex size-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-row-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
            >
              <Plus className="size-3.5" />
            </button>
          </Hint>
        </div>
      )}

      <div
        ref={indicator.containerRef}
        className="relative mt-0.5 flex min-h-0 flex-1 flex-col gap-0.5 overflow-x-hidden overflow-y-auto [scrollbar-width:none]"
      >
        <SlidingIndicator
          indicator={indicator}
          variant="fill"
          className="rounded-lg bg-row-selected"
        />
        {ordered.map((instance) => {
          const key = instanceKey(instance);
          const name = instance.version.name;
          const loader = getLoaderInfo(instance.version.loader.name);
          const isActive = key === activeKey;
          const isPinned = pinned.includes(key);
          const isRunning = running.has(name);
          const groups = actionsFor(instance, key);

          const cover = (
            <span className="relative shrink-0">
              <InstanceCover
                image={instance.version.image}
                folder={instance.versionPath}
                loader={instance.version.loader.name}
                className={
                  collapsed ? "size-8 rounded-lg" : "size-7 rounded-lg"
                }
              />
              {collapsed && isRunning && (
                <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-success ring-2 ring-sidebar" />
              )}
            </span>
          );

          return (
            <ContextMenu key={key}>
              <ContextMenuTrigger asChild>
                <div
                  data-indicator-active={isActive}
                  className={cn(ROW_CLASS, "shrink-0")}
                >
                  {collapsed ? (
                    <Hint content={name} side="right">
                      <button
                        type="button"
                        aria-label={name}
                        aria-current={
                          isActive ? (isHome ? "true" : "page") : undefined
                        }
                        onClick={() => activate(instance, key)}
                        onDoubleClick={() =>
                          isHome && navigate({ name: "instance", id: key })
                        }
                        className="flex size-full items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        {cover}
                      </button>
                    </Hint>
                  ) : (
                    <>
                      <button
                        type="button"
                        aria-current={
                          isActive ? (isHome ? "true" : "page") : undefined
                        }
                        onClick={() => activate(instance, key)}
                        onDoubleClick={() =>
                          isHome && navigate({ name: "instance", id: key })
                        }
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
                              className={`size-1.5 shrink-0 rounded-full ${loader.dot}`}
                            />
                            <span className="truncate">
                              {instance.version.version.id}
                            </span>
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
                          <MenuItems groups={groups} kind="dropdown" />
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </>
                  )}
                </div>
              </ContextMenuTrigger>
              <ContextMenuContent className="min-w-56">
                <MenuItems groups={groups} kind="context" />
              </ContextMenuContent>
            </ContextMenu>
          );
        })}

        {missing > 0 && (
          <Hint
            content={
              collapsed ? t("layout.dockMore", { count: missing }) : undefined
            }
            side="right"
          >
            <button
              type="button"
              onClick={() => navigate({ name: "home" })}
              aria-label={t("layout.dockMore", { count: missing })}
              className={cn(
                "flex h-8 w-full shrink-0 items-center gap-1.5 rounded-lg text-xs text-muted-foreground transition-colors hover:bg-row-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                collapsed ? "justify-center" : "px-3",
              )}
            >
              {collapsed ? (
                <span className="tabular-nums">+{missing}</span>
              ) : (
                <>
                  <span>{t("layout.dockMore", { count: missing })}</span>
                  <ChevronRight className="size-3.5" />
                </>
              )}
            </button>
          </Hint>
        )}
      </div>
    </div>
  );
}
