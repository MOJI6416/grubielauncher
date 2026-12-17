import { useMemo, useState, type ReactNode } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  ArrowUp,
  BarChart3,
  Camera,
  Compass,
  History,
  ImageOff,
  Info,
  Loader2,
  NotebookPen,
  Skull,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Version } from "@renderer/classes/Version";
import { Hint } from "@renderer/components/Hint";
import { Panel } from "@renderer/components/layout/Panel";
import {
  KeyValue,
  type KeyValueItem,
} from "@renderer/components/layout/KeyValue";
import { StatGroup } from "@renderer/components/layout/StatGroup";
import { accountAtom, isRunningAtom } from "@renderer/stores/atoms";
import type { InstanceTab } from "@renderer/navigation/routes";
import { navigate } from "@renderer/navigation/navigate";
import { formatDay, formatRelative } from "@renderer/utilities/date";
import { formatDuration } from "@renderer/utilities/duration";
import { formatNumber } from "@renderer/utilities/numbers";
import { resolveLocalImage } from "@renderer/utilities/localMedia";
import type { RunGameParams } from "@renderer/features/launch/types";
import { countFeature } from "@renderer/features/usage/usage";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { useThumbnail } from "@renderer/features/screenshots/thumbnails";
import {
  ServerFavicon,
  StatusDot,
} from "@renderer/features/servers/ServerVisuals";
import { useServerStatuses } from "@renderer/features/servers/useServerStatuses";
import { describePingError } from "@renderer/features/servers/ping";
import { javaLabel } from "@renderer/features/java/javaChoices";
import { getLoaderInfo } from "@renderer/components/Loaders";
import { formatGigabytes } from "@renderer/features/settings/memory";
import { isModdedLoader } from "@/shared/loaderCompat";
import type { InstanceAction } from "./instanceActions";
import {
  ContinueServer,
  ContinueTab,
  ContinueTabs,
  ContinueTarget,
  continueAllTab,
  continueListTab,
} from "./continueTargets";
import { useContinueTargets } from "./useContinueTargets";
import { InstanceNotes } from "./InstanceNotes";
import { ScreenshotViewer } from "./ScreenshotViewer";
import { activityWindow, screenshotLabel } from "./instanceOverview";
import {
  InstanceScreenshot,
  useInstanceScreenshots,
  useInstanceSessions,
} from "./useInstanceInsights";
import { instanceKey } from "./selectors";
import {
  ACTIVITY_DAYS,
  ActivityBodySkeleton,
  ContinueRowsSkeleton,
  ScreenshotThumbsSkeleton,
} from "./InstanceOverviewSkeleton";

function ContinuePanel({
  instance,
  runGame,
  onOpenTab,
  className,
}: {
  instance: Version;
  runGame: (params: RunGameParams) => Promise<void>;
  onOpenTab: (tab: InstanceTab) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const account = useAtomValue(accountAtom);
  const isLaunching = useAtomValue(isRunningAtom);
  const { status, targets, worlds, hasSaves, servers } = useContinueTargets(
    instance,
    3,
  );

  const addresses = useMemo(
    () =>
      targets
        .filter((target): target is ContinueServer => target.kind === "server")
        .map((target) => target.address),
    [targets],
  );
  const serverStatuses = useServerStatuses(addresses, status === "ready");

  const tabs: ContinueTabs = {
    worlds: hasSaves,
    servers: !!instance.version.version.serverManager,
  };
  const allTab = continueAllTab({ worlds, servers }, tabs);

  const canQuick = (target: ContinueTarget) =>
    target.kind === "world"
      ? instance.isQuickPlaySingleplayer
      : instance.isQuickPlayMultiplayer;

  const destinationOf = (
    target: ContinueTarget,
  ): ContinueTab | "quick" | null =>
    canQuick(target) && account && !isLaunching
      ? "quick"
      : continueListTab(target.kind, tabs);

  const activate = (target: ContinueTarget) => {
    const destination = destinationOf(target);
    if (!destination) return;

    if (destination !== "quick") {
      onOpenTab(destination);
      return;
    }

    countFeature("instance.continue");
    countFeature(target.kind === "world" ? "launch.world" : "launch.server");
    void runGame({
      version: instance,
      quick:
        target.kind === "world"
          ? { single: target.folderName }
          : { multiplayer: target.address },
    });
  };

  return (
    <Panel
      title={t("versions.overview.continue")}
      icon={History}
      className={className}
      bodyClassName="px-4 pb-2"
      action={
        allTab ? (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => onOpenTab(allTab)}
          >
            {t("screenshots.feed.showAll")}
          </Button>
        ) : undefined
      }
    >
      {status === "loading" ? (
        <ContinueRowsSkeleton />
      ) : targets.length === 0 ? (
        <p className="flex h-11 items-center text-body text-muted-foreground">
          {t("versions.overview.continueEmpty")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {targets.map((target) => {
            const quick = canQuick(target);
            const destination = destinationOf(target);
            const ping =
              target.kind === "server"
                ? serverStatuses[target.address]
                : undefined;
            const subtitle =
              target.kind === "world"
                ? [
                    target.gameMode
                      ? t(`worlds.gameModes.${target.gameMode}`, {
                          defaultValue: "",
                        })
                      : "",
                    target.lastPlayed > 0
                      ? formatRelative(new Date(target.lastPlayed))
                      : t("worlds.neverPlayed"),
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : redact.value(target.address);
            const players =
              ping?.state === "online" && ping.players
                ? t("versions.overview.online", {
                    players: formatNumber(ping.players.online),
                  })
                : "";
            const notFound =
              ping?.state === "offline" &&
              describePingError(ping.result?.error) === "dns";
            const icon = target.kind === "world" ? resolveLocalImage(target.icon) : "";

            return (
              <li
                key={target.id}
                className="flex h-11 min-w-0 items-center gap-3"
              >
                {target.kind === "world" ? (
                  <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-3">
                    {icon ? (
                      <img
                        src={icon}
                        alt=""
                        draggable={false}
                        loading="lazy"
                        className="size-full object-cover [image-rendering:pixelated]"
                      />
                    ) : (
                      <Compass className="size-4 text-faint" />
                    )}
                  </span>
                ) : (
                  <ServerFavicon
                    icon={ping?.result?.favicon ?? target.icon}
                    size={36}
                    className="rounded-lg"
                  />
                )}

                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex min-w-0 items-center gap-1.5">
                    {target.kind === "world" && target.hardcore && (
                      <Hint content={t("worlds.hardcore")}>
                        <Skull className="size-3.5 shrink-0 text-destructive" />
                      </Hint>
                    )}
                    <Hint content={target.name} variant="text" truncatedOnly>
                      <span className="truncate text-sm font-medium text-foreground">
                        {target.name}
                      </span>
                    </Hint>
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    {target.kind === "server" && (
                      <StatusDot state={ping?.state ?? "pending"} />
                    )}
                    <span className="min-w-0 truncate">
                      {players ? `${players} · ${subtitle}` : subtitle}
                    </span>
                    {notFound && (
                      <span className="shrink-0">
                        {t("servers.statusNotFound")}
                      </span>
                    )}
                  </span>
                </span>

                <Hint
                  content={
                    quick
                      ? undefined
                      : target.kind === "world"
                        ? t("worlds.quickPlayUnsupported")
                        : t("versions.overview.quickUnsupportedServer")
                  }
                >
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-disabled={!destination}
                    disabled={!destination}
                    onClick={() => activate(target)}
                  >
                    {destination === "quick"
                      ? t("versions.overview.join")
                      : t("versions.overview.open")}
                  </Button>
                </Hint>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function ActivityPanel({
  instance,
  hasStatistics,
  onOpenTab,
  className,
}: {
  instance: Version;
  hasStatistics: boolean;
  onOpenTab: (tab: InstanceTab) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const sessions = useInstanceSessions(instance.versionPath);
  const activity = useMemo(
    () => activityWindow(sessions ?? [], ACTIVITY_DAYS),
    [sessions],
  );
  const peak = Math.max(1, ...activity.days.map((day) => day.seconds));
  const todayKey = activity.days.at(-1)?.day;

  return (
    <Panel
      title={t("versions.overview.activity", { days: ACTIVITY_DAYS })}
      icon={BarChart3}
      className={className}
      bodyClassName="flex min-h-0 flex-col gap-3 px-4 pb-4"
      action={
        hasStatistics ? (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => onOpenTab("statistics")}
          >
            {t("versions.overview.allStatistics")}
          </Button>
        ) : undefined
      }
    >
      {sessions === null ? (
        <ActivityBodySkeleton />
      ) : (
        <>
          <StatGroup
            items={[
              {
                id: "time",
                label: t("versionStatistics.playTime"),
                value:
                  activity.seconds > 0 ? formatDuration(activity.seconds) : "0",
              },
              {
                id: "launches",
                label: t("home.stats.launches"),
                value: formatNumber(activity.launches),
              },
              {
                id: "average",
                label: t("versionStatistics.averageSession"),
                value:
                  activity.average > 0 ? formatDuration(activity.average) : "—",
              },
              {
                id: "crashes",
                label: t("versionStatistics.crashes"),
                value: formatNumber(activity.crashes),
              },
            ]}
          />
          <div
            aria-hidden
            className="grid min-h-10 flex-1 grid-cols-[repeat(30,minmax(0,1fr))] items-end gap-1"
          >
            {activity.days.map((day) => (
              <Hint
                key={day.day}
                content={`${formatDay(new Date(`${day.day}T00:00:00`))} · ${
                  day.seconds > 0 ? formatDuration(day.seconds) : "0"
                }`}
              >
                <span
                  className={cn(
                    "block min-h-1 rounded-sm",
                    day.seconds === 0
                      ? "bg-surface-3"
                      : day.day === todayKey
                        ? "bg-chart-2"
                        : "bg-chart-2/75",
                  )}
                  style={{
                    height: `${Math.max(4, (day.seconds / peak) * 100)}%`,
                  }}
                />
              </Hint>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}

function ShotThumb({
  shot,
  onOpen,
}: {
  shot: InstanceScreenshot;
  onOpen: () => void;
}) {
  const { url, failed } = useThumbnail(shot.path);
  const label = screenshotLabel(shot.name);

  return (
    <Hint content={label} variant="text">
      <button
        type="button"
        aria-label={label}
        onClick={onOpen}
        className="relative aspect-video min-w-0 overflow-hidden rounded-lg bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {url ? (
          <img
            src={url}
            alt=""
            draggable={false}
            className="size-full object-cover"
          />
        ) : failed ? (
          <span className="flex size-full items-center justify-center text-faint">
            <ImageOff className="size-4" />
          </span>
        ) : (
          <Skeleton className="size-full rounded-none" />
        )}
      </button>
    </Hint>
  );
}

function ScreenshotStrip({
  instance,
  onUseAsCover,
}: {
  instance: Version;
  onUseAsCover?: (file: string) => void;
}) {
  const { t } = useTranslation();
  const { screenshots, folder } = useInstanceScreenshots(
    instance.versionPath,
    3,
  );
  const [viewing, setViewing] = useState<string | null>(null);

  if (screenshots !== null && screenshots.length === 0) return null;

  return (
    <Panel
      title={t("versions.screenshots.title")}
      icon={Camera}
      className="shrink-0"
      bodyClassName="grid grid-cols-3 gap-2 px-4 pb-4"
      action={
        <Button
          type="button"
          size="xs"
          variant="ghost"
          className="text-muted-foreground"
          onClick={() =>
            navigate({ name: "screenshots", instance: instanceKey(instance) })
          }
        >
          {t("screenshots.feed.showAll")}
        </Button>
      }
    >
      {screenshots === null ? (
        <ScreenshotThumbsSkeleton />
      ) : (
        screenshots.map((shot) => (
          <ShotThumb
            key={shot.path}
            shot={shot}
            onOpen={() => {
              countFeature("screenshots.view");
              setViewing(shot.path);
            }}
          />
        ))
      )}
      {viewing && (
        <ScreenshotViewer
          folder={folder}
          initialPath={viewing}
          onClose={() => setViewing(null)}
          onUseAsCover={onUseAsCover}
        />
      )}
    </Panel>
  );
}

function ActionTile({ action }: { action: InstanceAction }) {
  const Icon = action.icon;
  const reason =
    action.disabled && !action.busy ? action.blockedReason : undefined;

  return (
    <Hint content={reason ?? action.hint} variant="text">
      <button
        type="button"
        disabled={action.disabled}
        aria-busy={action.busy || undefined}
        onClick={action.onSelect}
        className="surface-lit flex h-11 min-w-0 items-center gap-2.5 rounded-xl bg-surface-2 px-4 text-left text-sm font-medium text-foreground transition-colors enabled:hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:text-muted-foreground"
      >
        {action.busy ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
        ) : (
          <Icon className="size-4 shrink-0 text-muted-foreground" />
        )}
        <Hint content={action.label} variant="text" truncatedOnly>
          <span className="min-w-0 truncate">{action.label}</span>
        </Hint>
      </button>
    </Hint>
  );
}

export interface OverviewFacts {
  memoryMb: number;
  argumentCount: number;
  loaderUpdate?: string;
  onOpenLoader: () => void;
}

function FactsPanel({
  instance,
  facts,
  onOpenTab,
  className,
}: {
  instance: Version;
  facts: OverviewFacts;
  onOpenTab: (tab: InstanceTab) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const conf = instance.version;
  const java = instance.java
    ? javaLabel(instance.java)
    : instance.javaMajorVersion
      ? String(instance.javaMajorVersion)
      : "—";
  const javaMajor = instance.java?.major ?? instance.javaMajorVersion ?? "—";
  const javaProblem = instance.java?.problem;
  const items: KeyValueItem[] = [];

  if (isModdedLoader(conf.loader.name)) {
    const current = conf.loader.version?.id ?? "—";
    items.push({
      id: "loader",
      label: t("versions.loader"),
      value: (
        <span className="flex min-w-0 items-center justify-end gap-1.5">
          <span className="truncate text-body tabular-nums">
            {getLoaderInfo(conf.loader.name).name} {current}
          </span>
          {facts.loaderUpdate && (
            <span className="flex shrink-0 items-center gap-0.5 text-body text-warning tabular-nums">
              <ArrowUp className="size-3.5" />
              {facts.loaderUpdate}
            </span>
          )}
        </span>
      ),
      hint: facts.loaderUpdate
        ? t("loaderUpdate.available", { version: facts.loaderUpdate })
        : `${getLoaderInfo(conf.loader.name).name} ${current}`,
      onSelect: facts.onOpenLoader,
    });
  }

  items.push(
    {
      id: "java",
      label: t("versions.facts.java"),
      value: (
        <span className="flex min-w-0 items-center justify-end gap-1.5">
          <span
            className={cn(
              "tabular-nums",
              javaProblem ? "shrink-0" : "truncate",
            )}
          >
            {javaProblem ? javaMajor : java}
          </span>
          {javaProblem && (
            <span
              className={cn(
                "truncate",
                javaProblem === "not_installed"
                  ? "text-warning"
                  : "text-destructive",
              )}
            >
              {t(`versions.facts.javaProblem.${javaProblem}`)}
            </span>
          )}
        </span>
      ),
      hint:
        javaProblem === "not_installed"
          ? t("versions.facts.javaNotInstalled", {
              major: instance.java?.major ?? instance.javaMajorVersion,
            })
          : javaProblem
            ? t(`java.launch.${javaProblem}`)
            : `Java ${java}`,
      onSelect: () => onOpenTab("settings"),
    },
    {
      id: "memory",
      label: t("versions.facts.memory"),
      value: `${formatGigabytes(facts.memoryMb)} ${t("settings.game.gb")}`,
      onSelect: () => onOpenTab("settings"),
    },
    {
      id: "arguments",
      label: t("shell.tabs.arguments"),
      value:
        facts.argumentCount > 0 ? formatNumber(facts.argumentCount) : "—",
      onSelect: () => onOpenTab("arguments"),
    },
  );

  return (
    <Panel
      title={t("versions.facts.title")}
      icon={Info}
      className={className}
      bodyClassName="px-4 pb-2"
    >
      <KeyValue items={items} />
    </Panel>
  );
}

export function InstanceOverviewTab({
  instance,
  runGame,
  hasStatistics,
  actions,
  facts,
  attention,
  channel,
  updateDetails,
  onOpenTab,
  onUseScreenshotAsCover,
}: {
  instance: Version;
  runGame: (params: RunGameParams) => Promise<void>;
  hasStatistics: boolean;
  actions: InstanceAction[];
  facts: OverviewFacts;
  attention?: ReactNode;
  channel?: ReactNode;
  updateDetails?: ReactNode;
  onOpenTab: (tab: InstanceTab) => void;
  onUseScreenshotAsCover?: (file: string) => void;
}) {
  const { t } = useTranslation();

  if (updateDetails) {
    return <div className="h-full min-h-0">{updateDetails}</div>;
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {actions.length > 0 && (
        <div
          className="grid shrink-0 gap-3"
          style={{
            gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))`,
          }}
        >
          {actions.map((action) => (
            <ActionTile key={action.id} action={action} />
          ))}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_304px_320px] grid-rows-[auto_minmax(0,1fr)] gap-3">
        <ContinuePanel
          instance={instance}
          runGame={runGame}
          onOpenTab={onOpenTab}
          className="col-start-1 row-start-1"
        />
        <FactsPanel
          instance={instance}
          facts={facts}
          onOpenTab={onOpenTab}
          className="col-start-2 row-start-1"
        />
        <ActivityPanel
          instance={instance}
          hasStatistics={hasStatistics}
          onOpenTab={onOpenTab}
          className="col-span-2 col-start-1 row-start-2 min-h-0"
        />

        <div className="col-start-3 row-span-2 row-start-1 flex min-h-0 flex-col gap-3">
          {attention}
          {channel}
          <Panel
            title={t("versions.notes.title")}
            icon={NotebookPen}
            className="min-h-24 flex-1"
            bodyClassName="flex min-h-0 flex-col"
          >
            <InstanceNotes versionPath={instance.versionPath} />
          </Panel>
          <ScreenshotStrip
            instance={instance}
            onUseAsCover={onUseScreenshotAsCover}
          />
        </div>
      </div>
    </div>
  );
}
