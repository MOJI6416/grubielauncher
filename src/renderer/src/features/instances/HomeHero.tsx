import { useEffect, useMemo, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Ellipsis, Loader2, LogIn, Play, Server, TreePine } from "@/components/icons";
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
import type { RunGameParams } from "@renderer/features/launch/types";
import { InstallStageStrip } from "@renderer/features/install/InstallStageStrip";
import { installingVersionAtom } from "@renderer/features/install/installUi";
import { LaunchCompanion } from "@renderer/features/launch/LaunchCompanion";
import { LaunchGlow } from "@renderer/features/launch/LaunchGlow";
import { LaunchStageStrip } from "@renderer/features/launch/LaunchStageStrip";
import { launchProgressAtom } from "@renderer/features/launch/launchProgress";
import { countFeature } from "@renderer/features/usage/usage";
import { useRedact } from "@renderer/features/streamer/streamerMode";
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
import { useContinueTargets } from "./useContinueTargets";
import type { ContinueTarget } from "./continueTargets";
import { formatClock } from "@renderer/utilities/duration";

function MetaDot() {
  return (
    <span aria-hidden className="shrink-0 text-faint">
      ·
    </span>
  );
}

function ContinueButton({
  instance,
  runGame,
  canPlay,
}: {
  instance: Version;
  runGame: (params: RunGameParams) => Promise<void>;
  canPlay: boolean;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const { status, targets } = useContinueTargets(instance, 1);
  const target = status === "ready" ? targets[0] : undefined;

  const canQuick = (entry: ContinueTarget) =>
    entry.kind === "world"
      ? instance.isQuickPlaySingleplayer
      : instance.isQuickPlayMultiplayer;

  if (!target || !canQuick(target)) return null;

  const label = t("home.continueTo", { name: target.name });
  const detail =
    target.kind === "world"
      ? target.lastPlayed > 0
        ? formatRelative(new Date(target.lastPlayed))
        : t("worlds.neverPlayed")
      : redact.value(target.address);

  return (
    <Hint content={`${label} · ${detail}`} variant="text">
      <Button
        variant="outline"
        size="lg"
        disabled={!canPlay}
        className="min-w-0 font-medium"
        onClick={() => {
          countFeature("home.continue");
          countFeature(
            target.kind === "world" ? "launch.world" : "launch.server",
          );
          void runGame({
            version: instance,
            quick:
              target.kind === "world"
                ? { single: target.folderName }
                : { multiplayer: target.address },
          });
        }}
      >
        {target.kind === "world" ? <TreePine /> : <Server />}
        <span className="max-w-60 min-w-0 truncate">{label}</span>
      </Button>
    </Hint>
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
  const lastLaunchedAt = instanceLastLaunch(
    instance.version.lastLaunch,
    stats[key],
  );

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

  const menuGroups = actions.slice(1).filter((group) => group.length > 0);

  const openInstance = () =>
    openInstanceScreen(instance, account, { morphFrom: "hero" });

  return (
    <section className="flex h-full min-w-0 items-center gap-6 overflow-hidden rounded-xl bg-surface-2 px-7">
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

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="min-w-0 text-3xl font-bold">
            <Hint content={instance.version.name} variant="text" truncatedOnly>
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
              {!session && (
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
                  {isLaunching ? <Loader2 className="animate-spin" /> : <Play />}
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

          {account && !isRunningInstance && (
            <ContinueButton
              instance={instance}
              runGame={runGame}
              canPlay={canPlay}
            />
          )}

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

      {waiting && (
        <div className="h-32 w-56 shrink-0 animate-in overflow-hidden rounded-xl duration-500 fade-in">
          <LaunchCompanion
            instance={instance}
            caption={launchHere ? t("launchStage.minimizeHint") : undefined}
          />
        </div>
      )}
    </section>
  );
}
