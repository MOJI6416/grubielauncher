import { useMemo, useState, type ReactNode } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Compass, ImageOff, Skull } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Version } from "@renderer/classes/Version";
import { Hint } from "@renderer/components/Hint";
import { Panel } from "@renderer/components/layout/Panel";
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

const ACTIVITY_DAYS = 30;

function ContinuePanel({
  instance,
  runGame,
  onOpenTab,
}: {
  instance: Version;
  runGame: (params: RunGameParams) => Promise<void>;
  onOpenTab: (tab: InstanceTab) => void;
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
      className="shrink-0"
      bodyClassName="px-4 pb-3"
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
        <div className="flex flex-col gap-2">
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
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
                className="flex h-12 min-w-0 items-center gap-3"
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
    () => activityWindow(sessions, ACTIVITY_DAYS),
    [sessions],
  );
  const peak = Math.max(1, ...activity.days.map((day) => day.seconds));
  const todayKey = activity.days.at(-1)?.day;

  return (
    <Panel
      title={t("versions.overview.activity", { days: ACTIVITY_DAYS })}
      className={className}
      bodyClassName="flex min-h-0 flex-col gap-4 px-4 pb-4"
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
      <StatGroup
        items={[
          {
            id: "time",
            label: t("versionStatistics.playTime"),
            value: activity.seconds > 0 ? formatDuration(activity.seconds) : "0",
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
        className="grid min-h-12 flex-1 grid-cols-[repeat(30,minmax(0,1fr))] items-end gap-1"
      >
        {activity.days.map((day) => (
          <Hint
            key={day.day}
            content={`${formatDay(new Date(`${day.day}T00:00:00`))} — ${
              day.seconds > 0 ? formatDuration(day.seconds) : "0"
            }`}
          >
            <span
              className={cn(
                "block min-h-1 rounded-sm",
                day.seconds === 0
                  ? "bg-surface-3"
                  : day.day === todayKey
                    ? "bg-muted-foreground"
                    : "bg-chart-2/70",
              )}
              style={{
                height: `${Math.max(4, (day.seconds / peak) * 100)}%`,
              }}
            />
          </Hint>
        ))}
      </div>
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
        className="relative aspect-video min-w-0 flex-1 overflow-hidden rounded-lg bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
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
      className="shrink-0"
      bodyClassName="flex gap-2 px-4 pb-4"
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
      {screenshots === null
        ? [0, 1, 2].map((index) => (
            <Skeleton
              key={index}
              className="aspect-video min-w-0 flex-1 rounded-lg"
            />
          ))
        : screenshots.map((shot) => (
            <ShotThumb
              key={shot.path}
              shot={shot}
              onOpen={() => {
                countFeature("screenshots.view");
                setViewing(shot.path);
              }}
            />
          ))}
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

export function InstanceOverviewTab({
  instance,
  runGame,
  hasStatistics,
  attention,
  channel,
  updateDetails,
  onOpenTab,
  onUseScreenshotAsCover,
}: {
  instance: Version;
  runGame: (params: RunGameParams) => Promise<void>;
  hasStatistics: boolean;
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
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_320px] grid-rows-[minmax(0,1fr)] gap-3">
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <ContinuePanel
          instance={instance}
          runGame={runGame}
          onOpenTab={onOpenTab}
        />
        <ActivityPanel
          instance={instance}
          hasStatistics={hasStatistics}
          onOpenTab={onOpenTab}
          className="min-h-0 flex-1"
        />
      </div>

      <div className="flex min-h-0 flex-col gap-3">
        {attention}
        {channel}
        <Panel
          title={t("versions.notes.title")}
          className="min-h-28 flex-1"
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
  );
}
