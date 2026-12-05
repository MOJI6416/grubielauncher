import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  Check,
  CircleUserRound,
  ImagePlus,
  Loader2,
  Lock,
  Wand2,
  WifiOff,
  X,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PopoverAnchor, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Version } from "@renderer/classes/Version";
import { Hint } from "@renderer/components/Hint";
import { getLoaderInfo } from "@renderer/components/Loaders";
import { accountAtom, accountsAtom } from "@renderer/stores/atoms";
import { formatRelative } from "@renderer/utilities/date";
import { formatClock } from "@renderer/utilities/duration";
import { openAccounts } from "@renderer/features/accounts/addAccountRequest";
import { LogoPicker } from "@renderer/features/logoPicker/LogoPicker";
import { InstallStageStrip } from "@renderer/features/install/InstallStageStrip";
import { installingVersionAtom } from "@renderer/features/install/installUi";
import { LaunchStageStrip } from "@renderer/features/launch/LaunchStageStrip";
import { launchProgressAtom } from "@renderer/features/launch/launchProgress";
import { formatGigabytes } from "@renderer/features/settings/memory";
import {
  instanceNameMessage,
  type InstanceNameCheck,
} from "@renderer/features/newInstance/nameValidation";
import { useCoverPicture } from "./InstanceCover";
import { OwnerMark } from "./InstanceCard";
import { InstanceStatusChip } from "./InstanceStatusChip";
import { resolveOwnerMark } from "./ownerMark";
import { instanceKey } from "./selectors";
import { instanceTagsAtom } from "./instancesStore";
import { runningSessionsAtom } from "./instanceStats";

export interface InstanceRename {
  value: string;
  editing: boolean;
  check: InstanceNameCheck;
  busy: boolean;
  allowed: boolean;
  onChange: (value: string) => void;
  onStart: () => void;
  onCancel: () => void;
  onCommit: () => void;
}

export interface InstanceLogo {
  image: string;
  editable: boolean;
  busy: boolean;
  onPickFile: () => void;
  onApply: (blob: Blob) => void;
  onRemove: () => void;
}

function MetaDot() {
  return (
    <span aria-hidden className="shrink-0 text-faint">
      ·
    </span>
  );
}

function RenameField({ rename }: { rename: InstanceRename }) {
  const { t } = useTranslation();
  const valid = rename.check.ok;
  const problem = instanceNameMessage(rename.check, t);

  return (
    <div className="pointer-events-auto flex min-w-0 flex-col gap-1">
      <div className="flex max-w-lg items-center gap-1.5">
        <Input
          autoFocus
          aria-label={t("common.rename")}
          aria-invalid={!valid}
          aria-describedby={!valid ? "instance-name-error" : undefined}
          placeholder={t("versions.namePlaceholder")}
          value={rename.value}
          disabled={rename.busy}
          className="h-11 text-xl font-semibold"
          onChange={(event) => rename.onChange(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && valid && !rename.busy) {
              rename.onCommit();
            }
            if (event.key === "Escape" && !rename.busy) {
              event.stopPropagation();
              rename.onCancel();
            }
          }}
        />
        <Hint content={valid ? t("versions.renameApply") : undefined}>
          <Button
            type="button"
            size="icon-lg"
            variant="outline"
            disabled={!valid || rename.busy}
            aria-label={t("versions.renameApply")}
            onClick={rename.onCommit}
          >
            {rename.busy ? <Loader2 className="animate-spin" /> : <Check />}
          </Button>
        </Hint>
        <Hint content={t("common.cancel")}>
          <Button
            type="button"
            size="icon-lg"
            variant="ghost"
            aria-label={t("common.cancel")}
            disabled={rename.busy}
            onClick={rename.onCancel}
          >
            <X />
          </Button>
        </Hint>
      </div>
      <div className="flex h-5 min-w-0 items-center gap-2">
        {!valid && (
          <>
            <Hint content={problem} variant="text" truncatedOnly>
              <span
                id="instance-name-error"
                aria-live="polite"
                className="min-w-0 truncate text-xs text-destructive"
              >
                {problem}
              </span>
            </Hint>
            {rename.check.suggestion && (
              <button
                type="button"
                className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-foreground transition-colors hover:bg-row-hover"
                onClick={() => rename.onChange(rename.check.suggestion)}
              >
                <Wand2 className="size-3" />
                {rename.check.suggestion}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function useRunningClock(instance: Version): string | null {
  const sessions = useAtomValue(runningSessionsAtom);
  const session = useMemo(
    () =>
      sessions
        .filter((entry) => entry.versionName === instance.version.name)
        .sort((a, b) => a.startTime - b.startTime)[0],
    [sessions, instance.version.name],
  );
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!session) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session]);

  return session ? formatClock(now - session.startTime) : null;
}

export function InstanceHeader({
  instance,
  rename,
  logo,
  modsCount,
  memoryMb,
  lastLaunchedAt,
  isRunning,
  hasUpdate,
  isOffline,
  needsAccount,
  isReadOnly,
  actions,
}: {
  instance: Version;
  rename: InstanceRename;
  logo: InstanceLogo;
  modsCount: number;
  memoryMb: number;
  lastLaunchedAt: Date | null;
  isRunning: boolean;
  hasUpdate: boolean;
  isOffline: boolean;
  needsAccount: boolean;
  isReadOnly: boolean;
  actions: ReactNode;
}) {
  const { t } = useTranslation();
  const account = useAtomValue(accountAtom);
  const accounts = useAtomValue(accountsAtom);
  const tags = useAtomValue(instanceTagsAtom);
  const launch = useAtomValue(launchProgressAtom);
  const installingVersion = useAtomValue(installingVersionAtom);
  const clock = useRunningClock(instance);
  const [brokenLogo, setBrokenLogo] = useState("");

  const logoImage = logo.image && logo.image !== brokenLogo ? logo.image : "";
  const picture = useCoverPicture(logoImage, instance.versionPath);
  const loader = getLoaderInfo(instance.version.loader.name);
  const ownerMark = resolveOwnerMark(instance, account, accounts);
  const instanceTags = tags[instanceKey(instance)] ?? [];
  const tagLine = instanceTags.map((tag) => `#${tag}`).join(" ");
  const launchHere =
    launch?.versionName === instance.version.name ? launch : null;
  const installingHere = installingVersion === instance.version.name;

  const statusItems: ReactNode[] = [];
  if (isRunning) {
    statusItems.push(
      <InstanceStatusChip key="running" kind="running" detail={clock ?? undefined} />,
    );
  }
  if (hasUpdate) {
    statusItems.push(<InstanceStatusChip key="update" kind="update" />);
  }
  if (isOffline) {
    statusItems.push(
      <Hint key="offline" content={t("versions.offlineHint")}>
        <span className="flex shrink-0 items-center gap-1.5 text-warning">
          <WifiOff className="size-3.5 shrink-0" />
          {t("versions.chip.offline")}
        </span>
      </Hint>,
    );
  }
  if (isReadOnly) {
    statusItems.push(
      <Hint key="readonly" content={t("versions.readOnlyHint")}>
        <span className="flex shrink-0 items-center gap-1.5">
          <Lock className="size-3.5 shrink-0" />
          {t("versions.chip.readOnly")}
        </span>
      </Hint>,
    );
  }
  if (needsAccount) {
    statusItems.push(
      <button
        key="account"
        type="button"
        onClick={openAccounts}
        className="pointer-events-auto flex shrink-0 items-center gap-1.5 rounded-md text-warning transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <CircleUserRound className="size-3.5 shrink-0" />
        {t("versions.playBlocked.noAccount")}
      </button>,
    );
  }

  const status = launchHere ? (
    <LaunchStageStrip progress={launchHere} />
  ) : installingHere ? (
    <InstallStageStrip />
  ) : statusItems.length > 0 ? (
    <div className="flex h-6 min-w-0 items-center gap-3 overflow-hidden text-body text-muted-foreground">
      {statusItems}
    </div>
  ) : null;

  const title = rename.editing ? (
    <RenameField rename={rename} />
  ) : (
    <h1 className="min-w-0 text-3xl leading-tight font-bold text-foreground">
      <Hint
        content={rename.allowed ? t("common.rename") : instance.version.name}
        variant="text"
        truncatedOnly={!rename.allowed}
      >
        {rename.allowed ? (
          <button
            type="button"
            onClick={rename.onStart}
            disabled={rename.busy}
            className="pointer-events-auto block max-w-full cursor-text truncate rounded-lg text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {rename.value}
          </button>
        ) : (
          <span className="block truncate">{rename.value}</span>
        )}
      </Hint>
    </h1>
  );

  return (
    <section className="group/banner relative flex h-32 shrink-0 overflow-hidden rounded-xl bg-surface-2">
      {picture && (
        <>
          <img
            src={picture}
            alt=""
            aria-hidden
            draggable={false}
            decoding="async"
            onError={() => {
              if (logoImage) setBrokenLogo(logoImage);
            }}
            className="pointer-events-none absolute inset-0 size-full object-cover select-none"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-surface-2/75"
          />
        </>
      )}

      {logo.editable && (
        <LogoPicker
          hasImage={Boolean(logo.image)}
          onApply={logo.onApply}
          onPickFile={logo.onPickFile}
          onRemove={logo.onRemove}
        >
          <PopoverAnchor asChild>
            <span aria-hidden className="absolute top-3 right-3 size-0" />
          </PopoverAnchor>
          <Hint content={t("versions.changeLogo")} side="bottom">
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={t("versions.changeLogo")}
                disabled={logo.busy}
                className="absolute inset-0 cursor-pointer rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
              >
                <span className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-lg text-muted-foreground opacity-0 transition-opacity group-hover/banner:opacity-100">
                  <ImagePlus className="size-4" />
                </span>
              </button>
            </PopoverTrigger>
          </Hint>
        </LogoPicker>
      )}

      <div className="pointer-events-none relative flex w-full min-w-0 items-end gap-4 px-6 pb-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {title}

          {!rename.editing && (
            <div className="flex h-6 min-w-0 items-center gap-2 overflow-hidden text-body whitespace-nowrap text-muted-foreground">
              <span className="flex shrink-0 items-center gap-1.5">
                <span
                  aria-hidden
                  className={cn("size-2 shrink-0 rounded-full", loader.dot)}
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
              <MetaDot />
              <span className="shrink-0">
                {t("versions.meta.memory", {
                  value: formatGigabytes(memoryMb),
                })}
              </span>
              {!isRunning && (
                <>
                  <MetaDot />
                  <span className="shrink-0">
                    {lastLaunchedAt
                      ? t("home.played", { when: formatRelative(lastLaunchedAt) })
                      : t("versions.never")}
                  </span>
                </>
              )}
              {ownerMark && (
                <>
                  <MetaDot />
                  <span className="pointer-events-auto flex min-w-0 shrink items-center gap-1.5">
                    <OwnerMark
                      nickname={ownerMark.nickname}
                      type={ownerMark.type}
                      image={ownerMark.image}
                      hint={
                        instance.version.downloadedVersion
                          ? t("versions.ownerUpdatesHint", {
                              nickname: ownerMark.nickname,
                            })
                          : undefined
                      }
                    />
                    <span className="truncate">{ownerMark.nickname}</span>
                  </span>
                </>
              )}
              {instanceTags.length > 0 && (
                <>
                  <MetaDot />
                  <Hint content={tagLine} variant="text" truncatedOnly>
                    <span className="pointer-events-auto min-w-0 truncate text-faint">
                      {tagLine}
                    </span>
                  </Hint>
                </>
              )}
            </div>
          )}

          {!rename.editing && status}
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          {actions}
        </div>
      </div>
    </section>
  );
}
