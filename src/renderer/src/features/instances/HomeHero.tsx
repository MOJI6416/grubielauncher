import { useEffect, useMemo, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  Ellipsis,
  Folder,
  Loader2,
  LogIn,
  Play,
  SlidersHorizontal,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Version } from "@renderer/classes/Version";
import { Hint } from "@renderer/components/Hint";
import {
  StatGroup,
  type StatItem,
} from "@renderer/components/layout/StatGroup";
import { getLoaderInfo } from "@renderer/components/Loaders";
import {
  accountAtom,
  accountsAtom,
  installActiveAtom,
  isRunningAtom,
  networkAtom,
} from "@renderer/stores/atoms";
import { navigate } from "@renderer/navigation/navigate";
import { openAddAccount } from "@renderer/features/accounts/addAccountRequest";
import { formatRelative } from "@renderer/utilities/date";
import { formatNumber } from "@renderer/utilities/numbers";
import type { RunGameParams } from "@renderer/features/launch/types";
import { InstallStageStrip } from "@renderer/features/install/InstallStageStrip";
import { installingVersionAtom } from "@renderer/features/install/installUi";
import { LaunchCompanion } from "@renderer/features/launch/LaunchCompanion";
import { LaunchGlow } from "@renderer/features/launch/LaunchGlow";
import { LaunchStageStrip } from "@renderer/features/launch/LaunchStageStrip";
import { launchProgressAtom } from "@renderer/features/launch/launchProgress";
import { countFeature } from "@renderer/features/usage/usage";
import { ContinuePanel } from "./ContinuePanel";
import { InstanceCover } from "./InstanceCover";
import { InstanceStatusChip } from "./InstanceStatusChip";
import { OwnerMark } from "./InstanceCard";
import { resolveOwnerMark } from "./ownerMark";
import { InstanceUpdateBadge } from "./InstanceUpdateBadge";
import { countMods, instanceLastLaunch } from "./contentCounts";
import { duplicateInstance } from "./duplicateInstance";
import { openPortDialog } from "@renderer/features/port/portStore";
import { buildInstanceActions } from "./instanceActions";
import { requestInstanceDelete } from "./deleteStore";
import { instanceStatsAtom, runningSessionsAtom } from "./instanceStats";
import { instanceTagsAtom } from "./instancesStore";
import { instanceUpdatesAtom } from "./updateCheck";
import { modpackUpdatesAtom } from "@renderer/features/modpack/modpackCatalog";
import { resolveInstanceStatuses } from "./instanceStatus";
import { openInstanceScreen } from "./openInstanceScreen";
import { instanceKey } from "./selectors";
import { isSlotHidden, slotId } from "@renderer/features/layout/layout";
import { useLayout } from "@renderer/features/layout/useLayout";
import { formatClock, formatDuration } from "@renderer/utilities/duration";

const HERO_MENU_HIDDEN = new Set(["folder"]);

function MetaDot() {
  return (
    <span aria-hidden className="shrink-0 text-faint">
      ·
    </span>
  );
}

export function HomeHero({
  instance,
  runGame,
  onManageTags,
}: {
  instance: Version;
  runGame: (params: RunGameParams) => Promise<void>;
  onManageTags: (key: string, name: string) => void;
}) {
  const account = useAtomValue(accountAtom);
  const accounts = useAtomValue(accountsAtom);
  const isLaunching = useAtomValue(isRunningAtom);
  const isInstallActive = useAtomValue(installActiveAtom);
  const isBackendOnline = useAtomValue(networkAtom);
  const sessions = useAtomValue(runningSessionsAtom);
  const stats = useAtomValue(instanceStatsAtom);
  const updates = useAtomValue(instanceUpdatesAtom);
  const modpackUpdates = useAtomValue(modpackUpdatesAtom);
  const tags = useAtomValue(instanceTagsAtom);
  const launch = useAtomValue(launchProgressAtom);
  const installingVersion = useAtomValue(installingVersionAtom);
  const [now, setNow] = useState(() => Date.now());
  const { t } = useTranslation();
  const layout = useLayout();
  const showStats = !isSlotHidden(layout, slotId.home("stats"));
  const showContinue = !isSlotHidden(layout, slotId.home("continue"));

  const key = instanceKey(instance);
  const session = useMemo(
    () =>
      sessions
        .filter((entry) => entry.versionName === instance.version.name)
        .sort((a, b) => a.startTime - b.startTime)[0],
    [sessions, instance.version.name],
  );

  useEffect(() => {
    if (!session) return;

    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session]);

  const ownerMark = resolveOwnerMark(instance, account, accounts);
  const modsCount = countMods(instance.version.loader.mods);
  const instanceTags = tags[key] ?? [];
  const tagLine = instanceTags.map((tag) => `#${tag}`).join(" ");
  const loader = getLoaderInfo(instance.version.loader.name);
  const canPlay = !!account && !isLaunching;
  const isRunningInstance = !!session && !isLaunching;
  const launchHere =
    launch?.versionName === instance.version.name ? launch : null;
  const installingHere = installingVersion === instance.version.name;
  const waiting = !!launchHere || installingHere;
  const statistics = stats[key];
  const lastLaunchedAt = instanceLastLaunch(
    instance.version.lastLaunch,
    statistics,
  );

  const figures: StatItem[] = [
    {
      id: "playtime",
      label: t("versionStatistics.playTime"),
      value: formatDuration(statistics?.playTime),
    },
    {
      id: "launches",
      label: t("home.stats.launches"),
      value: statistics?.launches ? formatNumber(statistics.launches) : "—",
    },
    {
      id: "last",
      label: t("versionStatistics.lastLaunch"),
      value: lastLaunchedAt
        ? formatRelative(lastLaunchedAt)
        : t("versions.never"),
    },
    {
      id: "longest",
      label: t("home.stats.longestSession"),
      value: formatDuration(statistics?.longestSessionSec),
    },
  ];

  const statuses = resolveInstanceStatuses({
    running: !!session,
    installed: instance.hasManifest,
    update: updates[key] ?? (modpackUpdates[key] ? "behind" : undefined),
  });

  const actions = buildInstanceActions({
    instance,
    t,
    canPlay,
    isRunningInstance,
    onPlay: () => void runGame({ version: instance }),
    onPlayAnother: () => void runGame({ version: instance }),
    onManageTags: () => onManageTags(key, instance.version.name),
    onDuplicate: () => void duplicateInstance(instance),
    onPort: () => openPortDialog(instance),
    onDelete: () => requestInstanceDelete(instance),
    account,
    isBusy: isLaunching || isInstallActive,
  });

  const menuGroups = actions
    .slice(1)
    .map((group) => group.filter((action) => !HERO_MENU_HIDDEN.has(action.id)))
    .filter((group) => group.length > 0);

  const openInstance = () =>
    openInstanceScreen(instance, account, { morphFrom: "hero" });

  const openSettings = () => {
    countFeature("home.settings");
    openInstanceScreen(instance, account, { tab: "settings" });
  };

  const openFolder = () => {
    countFeature("home.folder");
    void window.api.shell.openPath(instance.versionPath);
  };

  return (
    <div className="flex h-full min-w-0 gap-3">
      <section className="surface-lit flex h-full min-w-0 flex-1 items-center gap-6 overflow-hidden rounded-xl bg-surface-2 px-6">
        <div className="relative shrink-0">
          <button
            type="button"
            aria-label={instance.version.name}
            onClick={openInstance}
            className="block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <InstanceCover
              eager
              morph="hero"
              image={instance.version.image}
              folder={instance.versionPath}
              loader={instance.version.loader.name}
              className="size-32 rounded-xl"
            />
          </button>
          {ownerMark && (
            <OwnerMark
              nickname={ownerMark.nickname}
              type={ownerMark.type}
              image={ownerMark.image}
              size={24}
              hint={
                instance.version.downloadedVersion
                  ? t("versions.ownerUpdatesHint", {
                      nickname: ownerMark.nickname,
                    })
                  : undefined
              }
              className="absolute -right-1.5 -bottom-1.5"
            />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-3.5">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="min-w-0 text-3xl font-bold">
              <Hint
                content={instance.version.name}
                variant="text"
                truncatedOnly
              >
                <button
                  type="button"
                  onClick={openInstance}
                  className="block max-w-full cursor-pointer truncate rounded text-left transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {instance.version.name}
                </button>
              </Hint>
            </h2>

            {launchHere ? (
              <LaunchStageStrip progress={launchHere} />
            ) : installingHere ? (
              <InstallStageStrip />
            ) : (
              <div className="flex h-6 min-w-0 items-center gap-2 text-body text-muted-foreground">
                {statuses.map((kind) =>
                  kind === "update" ? (
                    <InstanceUpdateBadge
                      key={kind}
                      itemKey={key}
                      isDownloaded={instance.version.downloadedVersion}
                      onOpen={openInstance}
                    />
                  ) : (
                    <InstanceStatusChip
                      key={kind}
                      kind={kind}
                      detail={
                        kind === "running" && session
                          ? formatClock(now - session.startTime)
                          : undefined
                      }
                    />
                  ),
                )}
                <span className="flex shrink-0 items-center gap-1.5">
                  <span
                    aria-hidden
                    className={`size-2 shrink-0 rounded-full ${loader.dot}`}
                  />
                  {loader.name} {instance.version.version.id}
                </span>
                {modsCount > 0 && (
                  <>
                    <MetaDot />
                    <span className="shrink-0">
                      {t("modManager.modsCount", { count: modsCount })}
                    </span>
                  </>
                )}
                {!session && !showStats && (
                  <>
                    <MetaDot />
                    <span className="shrink-0">
                      {lastLaunchedAt
                        ? t("home.played", {
                            when: formatRelative(lastLaunchedAt),
                          })
                        : t("versions.never")}
                    </span>
                  </>
                )}
                {instanceTags.length > 0 && (
                  <>
                    <MetaDot />
                    <Hint content={tagLine} variant="text" truncatedOnly>
                      <span className="min-w-0 truncate text-faint">
                        {tagLine}
                      </span>
                    </Hint>
                  </>
                )}
              </div>
            )}
          </div>

          {showStats && (
            <StatGroup items={figures} className="flex-nowrap gap-x-7" />
          )}

          <div className="flex min-w-0 items-center gap-2">
            {account ? (
              <LaunchGlow active={waiting}>
                <Hint
                  content={
                    isRunningInstance && canPlay
                      ? t("versions.playAnotherInstance")
                      : undefined
                  }
                >
                  <Button
                    size="lg"
                    disabled={!canPlay}
                    className="shrink-0 px-6"
                    onClick={() => void runGame({ version: instance })}
                  >
                    {isLaunching ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Play />
                    )}
                    {isRunningInstance
                      ? t("versions.playAnotherShort")
                      : t("nav.play")}
                  </Button>
                </Hint>
              </LaunchGlow>
            ) : (
              <Button
                size="lg"
                className="shrink-0 px-6"
                onClick={() =>
                  accounts.length > 0
                    ? navigate({ name: "accounts" })
                    : openAddAccount()
                }
              >
                <LogIn />
                {t("accounts.signIn")}
              </Button>
            )}

            <Hint content={t("home.settings")}>
              <Button
                variant="outline"
                size="icon-lg"
                className="shrink-0"
                aria-label={t("home.settings")}
                onClick={openSettings}
              >
                <SlidersHorizontal />
              </Button>
            </Hint>

            <Hint content={t("common.openFolder")}>
              <Button
                variant="outline"
                size="icon-lg"
                className="shrink-0"
                aria-label={t("common.openFolder")}
                onClick={openFolder}
              >
                <Folder />
              </Button>
            </Hint>

            <DropdownMenu>
              <Hint content={t("common.more")}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon-lg"
                    className="shrink-0"
                    aria-label={t("common.more")}
                  >
                    <Ellipsis />
                  </Button>
                </DropdownMenuTrigger>
              </Hint>
              <DropdownMenuContent align="start" className="min-w-56">
                {menuGroups.map((group, index) => (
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
                      </DropdownMenuItem>
                    ))}
                  </div>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {!account ? (
              <Hint content={t("home.signInHint")} variant="text" truncatedOnly>
                <span className="ml-1 min-w-0 truncate text-body text-muted-foreground">
                  {t("home.signInHint")}
                </span>
              </Hint>
            ) : (
              !isBackendOnline && (
                <Hint content={t("home.offlineHint")}>
                  <span className="ml-1 shrink-0 cursor-default text-body text-faint">
                    {t("home.offline")}
                  </span>
                </Hint>
              )
            )}
          </div>
        </div>
      </section>

      {waiting ? (
        <div className="surface-lit h-full w-72 shrink-0 animate-in overflow-hidden rounded-xl duration-500 fade-in">
          <LaunchCompanion
            instance={instance}
            caption={launchHere ? t("launchStage.minimizeHint") : undefined}
          />
        </div>
      ) : (
        showContinue && (
          <ContinuePanel
            instance={instance}
            runGame={runGame}
            className="h-full w-72 shrink-0"
          />
        )
      )}
    </div>
  );
}
