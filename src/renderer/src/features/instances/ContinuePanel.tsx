import { useMemo } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Compass, History, Play, Skull } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Version } from "@renderer/classes/Version";
import { Hint } from "@renderer/components/Hint";
import { Panel } from "@renderer/components/layout/Panel";
import { accountAtom, isRunningAtom } from "@renderer/stores/atoms";
import { navigate } from "@renderer/navigation/navigate";
import type { InstanceTab } from "@renderer/navigation/routes";
import { formatRelative } from "@renderer/utilities/date";
import { formatNumber } from "@renderer/utilities/numbers";
import { resolveLocalImage } from "@renderer/utilities/localMedia";
import {
  ServerFavicon,
  StatusDot,
} from "@renderer/features/servers/ServerVisuals";
import { useServerStatuses } from "@renderer/features/servers/useServerStatuses";
import { describePingError } from "@renderer/features/servers/ping";
import type { RunGameParams } from "@renderer/features/launch/types";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { countFeature } from "@renderer/features/usage/usage";
import {
  ContinueServer,
  ContinueTab,
  ContinueTabs,
  ContinueTarget,
  continueAllTab,
  continueListTab,
} from "./continueTargets";
import { instanceKey } from "./selectors";
import { useContinueTargets } from "./useContinueTargets";

const VISIBLE_TARGETS = 3;

export function ContinuePanel({
  instance,
  runGame,
  className,
}: {
  instance: Version;
  runGame: (params: RunGameParams) => Promise<void>;
  className?: string;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const account = useAtomValue(accountAtom);
  const isLaunching = useAtomValue(isRunningAtom);
  const { status, targets, worlds, hasSaves, servers } = useContinueTargets(
    instance,
    VISIBLE_TARGETS,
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

  const openTab = (tab: InstanceTab) =>
    navigate({ name: "instance", id: instanceKey(instance), tab });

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
      openTab(destination);
      return;
    }

    countFeature("home.continue");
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
      icon={History}
      title={t("versions.overview.continue")}
      className={className}
      headerClassName="h-8"
      bodyClassName="px-2 pb-1"
      action={
        allTab ? (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            className="-mr-2 text-muted-foreground"
            onClick={() => openTab(allTab)}
          >
            {t("screenshots.feed.showAll")}
          </Button>
        ) : undefined
      }
    >
      {status === "loading" ? (
        <div className="flex flex-col gap-1 px-2">
          <Skeleton className="h-8 w-full rounded-lg" />
          <Skeleton className="h-8 w-full rounded-lg" />
        </div>
      ) : targets.length === 0 ? (
        <p className="line-clamp-2 px-2 text-body text-muted-foreground">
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
                ? target.lastPlayed > 0
                  ? formatRelative(new Date(target.lastPlayed))
                  : t("worlds.neverPlayed")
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
            const icon =
              target.kind === "world" ? resolveLocalImage(target.icon) : "";
            const reason = quick
              ? undefined
              : target.kind === "world"
                ? t("worlds.quickPlayUnsupported")
                : t("versions.overview.quickUnsupportedServer");

            return (
              <li key={target.id}>
                <Hint content={reason} side="left">
                  <button
                    type="button"
                    aria-disabled={!destination}
                    onClick={() => activate(target)}
                    className={cn(
                      "group flex h-9 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      destination
                        ? "hover:bg-row-hover"
                        : "cursor-default opacity-60",
                    )}
                  >
                    {target.kind === "world" ? (
                      <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-3">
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
                        size={28}
                        className="rounded-lg"
                      />
                    )}

                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex min-w-0 items-center gap-1.5">
                        {target.kind === "world" && target.hardcore && (
                          <Skull
                            aria-label={t("worlds.hardcore")}
                            className="size-3.5 shrink-0 text-destructive"
                          />
                        )}
                        <Hint
                          content={target.name}
                          variant="text"
                          truncatedOnly
                        >
                          <span className="truncate text-body leading-4 font-medium text-foreground">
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

                    {destination === "quick" && (
                      <Play className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                    )}
                  </button>
                </Hint>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
