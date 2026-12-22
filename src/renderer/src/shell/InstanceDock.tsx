import { useMemo } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { ChevronRight, Pin, Plus } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { SlidingIndicator } from "@renderer/components/SlidingIndicator";
import {
  isRunningAtom,
  selectedVersionAtom,
  versionsAtom,
} from "@renderer/stores/atoms";
import type { RunGameParams } from "@renderer/features/launch/types";
import { InstanceCover } from "@renderer/features/instances/InstanceCover";
import { instancePinnedAtom } from "@renderer/features/instances/instancesStore";
import { runningSessionsAtom } from "@renderer/features/instances/instanceStats";
import { openNewInstance } from "@renderer/features/instances/newInstance";
import {
  activityTime,
  instanceKey,
} from "@renderer/features/instances/selectors";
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
import { DockRow } from "./DockRow";
import { useSidebarCollapsed } from "./sidebarCollapse";

export function InstanceDock({
  runGame,
}: {
  runGame: (params: RunGameParams) => Promise<void>;
}) {
  const versions = useAtomValue(versionsAtom);
  const sessions = useAtomValue(runningSessionsAtom);
  const isLaunching = useAtomValue(isRunningAtom);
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

          return (
            <DockRow
              key={key}
              instance={instance}
              itemKey={key}
              name={instance.version.name}
              image={instance.version.image}
              folder={instance.versionPath}
              loader={instance.version.loader.name}
              gameVersion={instance.version.version.id}
              current={
                key === activeKey ? (isHome ? "true" : "page") : undefined
              }
              isPinned={pinned.includes(key)}
              isRunning={running.has(instance.version.name)}
              collapsed={collapsed}
              t={t}
              runGame={runGame}
            />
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
