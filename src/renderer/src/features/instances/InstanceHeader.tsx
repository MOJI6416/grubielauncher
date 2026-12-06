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
import { InstanceCover, useCoverPicture } from "./InstanceCover";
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
  pickerOpen: boolean;
  onPickerOpenChange: (open: boolean) => void;
}

export const RENAME_INPUT_ID = "instance-rename-input";

function MetaDot() {
  return (
    <span aria-hidden className="shrink-0 text-faint">
      ·
    </span>
  );
}

function RenameField({
  rename,
  compact = false,
}: {
  rename: InstanceRename;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const valid = rename.check.ok;
  const problem = instanceNameMessage(rename.check, t);

  const problemLine = !valid && (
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
  );

  const field = (
    <div
      className={cn(
        "flex items-center gap-1.5",
        compact ? "w-80 max-w-full shrink-0" : "max-w-lg",
      )}
    >
      <Input
        id={RENAME_INPUT_ID}
        autoFocus
        aria-label={t("common.rename")}
        aria-invalid={!valid}
        aria-describedby={!valid ? "instance-name-error" : undefined}
        placeholder={t("versions.namePlaceholder")}
        value={rename.value}
        disabled={rename.busy}
        className={cn(
          "font-semibold",
          compact ? "h-9 text-base" : "h-11 text-xl",
        )}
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
          size={compact ? "icon" : "icon-lg"}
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
          size={compact ? "icon" : "icon-lg"}
          variant="outline"
          aria-label={t("common.cancel")}
          disabled={rename.busy}
          onClick={rename.onCancel}
        >
          <X />
        </Button>
      </Hint>
    </div>
  );

  if (compact) {
    return (
      <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2">
        {field}
        {problemLine}
      </div>
    );
  }

  return (
    <div className="pointer-events-auto flex min-w-0 flex-col gap-1">
      {field}
      <div className="flex h-5 min-w-0 items-center gap-2">{problemLine}</div>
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

function MetaLine({
  instance,
  modsCount,
  memoryMb,
  lastLaunchedAt,
  isRunning,
  className,
}: {
  instance: Version;
  modsCount: number;
  memoryMb: number;
  lastLaunchedAt: Date | null;
  isRunning: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const account = useAtomValue(accountAtom);
  const accounts = useAtomValue(accountsAtom);
  const tags = useAtomValue(instanceTagsAtom);
  const loader = getLoaderInfo(instance.version.loader.name);
  const ownerMark = resolveOwnerMark(instance, account, accounts);
  const instanceTags = tags[instanceKey(instance)] ?? [];
  const tagLine = instanceTags.map((tag) => `#${tag}`).join(" ");

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap text-muted-foreground",
        className,
      )}
    >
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
  );
}

function useStatusItems({
  instance,
  isRunning,
  hasUpdate,
  isOffline,
  needsAccount,
  isReadOnly,
}: {
  instance: Version;
  isRunning: boolean;
  hasUpdate: boolean;
  isOffline: boolean;
  needsAccount: boolean;
  isReadOnly: boolean;
}): ReactNode[] {
  const { t } = useTranslation();
  const clock = useRunningClock(instance);
  const items: ReactNode[] = [];

  if (isRunning) {
    items.push(
      <InstanceStatusChip key="running" kind="running" detail={clock ?? undefined} />,
    );
  }
  if (hasUpdate) {
    items.push(<InstanceStatusChip key="update" kind="update" />);
  }
  if (isOffline) {
    items.push(
      <Hint key="offline" content={t("versions.offlineHint")}>
        <span className="flex shrink-0 items-center gap-1.5 text-warning">
          <WifiOff className="size-3.5 shrink-0" />
          {t("versions.chip.offline")}
        </span>
      </Hint>,
    );
  }
  if (isReadOnly) {
    items.push(
      <Hint key="readonly" content={t("versions.readOnlyHint")}>
        <span className="flex shrink-0 items-center gap-1.5">
          <Lock className="size-3.5 shrink-0" />
          {t("versions.chip.readOnly")}
        </span>
      </Hint>,
    );
  }
  if (needsAccount) {
    items.push(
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

  return items;
}

function InstanceName({ rename, compact }: { rename: InstanceRename; compact?: boolean }) {
  const { t } = useTranslation();

  return (
    <h1
      className={cn(
        "min-w-0 leading-tight text-foreground",
        compact ? "text-base font-semibold" : "text-3xl font-bold",
      )}
    >
      <Hint
        content={rename.allowed ? t("common.rename") : rename.value}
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
}

function LogoTrigger({
  logo,
  className,
  children,
}: {
  logo: InstanceLogo;
  className: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <Hint content={t("versions.changeLogo")} side="bottom">
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t("versions.changeLogo")}
          disabled={logo.busy}
          className={className}
        >
          {children}
        </button>
      </PopoverTrigger>
    </Hint>
  );
}

export function InstanceHeader({
  instance,
  compact = false,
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
  compact?: boolean;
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
  const launch = useAtomValue(launchProgressAtom);
  const installingVersion = useAtomValue(installingVersionAtom);
  const [brokenLogo, setBrokenLogo] = useState("");

  const logoImage = logo.image && logo.image !== brokenLogo ? logo.image : "";
  const picture = useCoverPicture(
    compact ? undefined : logoImage,
    compact ? undefined : instance.versionPath,
  );
  const launchHere =
    launch?.versionName === instance.version.name ? launch : null;
  const installingHere = installingVersion === instance.version.name;
  const statusItems = useStatusItems({
    instance,
    isRunning,
    hasUpdate,
    isOffline,
    needsAccount,
    isReadOnly,
  });

  const strip = launchHere ? (
    <LaunchStageStrip progress={launchHere} />
  ) : installingHere && !compact ? (
    <InstallStageStrip />
  ) : null;

  const meta = (
    <MetaLine
      instance={instance}
      modsCount={modsCount}
      memoryMb={memoryMb}
      lastLaunchedAt={lastLaunchedAt}
      isRunning={isRunning}
      className={compact ? "h-5 text-xs" : "h-6 text-body"}
    />
  );

  const pickerProps = {
    hasImage: Boolean(logo.image),
    onApply: logo.onApply,
    onPickFile: logo.onPickFile,
    onRemove: logo.onRemove,
    open: logo.pickerOpen,
    onOpenChange: logo.onPickerOpenChange,
  };

  if (compact) {
    const cover = (
      <InstanceCover
        image={logoImage}
        folder={instance.versionPath}
        loader={instance.version.loader.name}
        className="size-10 rounded-lg"
        iconClassName="size-5"
        eager
      />
    );

    return (
      <section className="surface-lit relative flex h-14 shrink-0 items-center gap-3 rounded-xl bg-surface-2 pr-2 pl-2">
        {logo.editable ? (
          <LogoPicker {...pickerProps}>
            <PopoverAnchor asChild>
              <span className="relative shrink-0">
                <LogoTrigger
                  logo={logo}
                  className="group/cover relative block rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {cover}
                  <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-surface-3/80 text-foreground opacity-0 transition-opacity group-hover/cover:opacity-100">
                    <ImagePlus className="size-4" />
                  </span>
                </LogoTrigger>
              </span>
            </PopoverAnchor>
          </LogoPicker>
        ) : (
          cover
        )}

        {rename.editing ? (
          <RenameField rename={rename} compact />
        ) : (
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
            <InstanceName rename={rename} compact />
            <div className="flex h-5 min-w-0 items-center gap-3 overflow-hidden text-xs text-muted-foreground">
              {statusItems}
              {meta}
            </div>
          </div>
        )}

        {strip && !rename.editing && (
          <div className="w-72 shrink-0">{strip}</div>
        )}

        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      </section>
    );
  }

  const status = strip ?? (statusItems.length > 0 ? (
    <div className="flex h-6 min-w-0 items-center gap-3 overflow-hidden text-body text-muted-foreground">
      {statusItems}
    </div>
  ) : null);

  return (
    <section className="group/banner surface-lit relative flex h-32 shrink-0 overflow-hidden rounded-xl bg-surface-2">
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
        <LogoPicker {...pickerProps}>
          <LogoTrigger
            logo={logo}
            className="absolute inset-0 cursor-pointer rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
          >
            <span className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-lg text-muted-foreground opacity-0 transition-opacity group-hover/banner:opacity-100">
              <ImagePlus className="size-4" />
            </span>
          </LogoTrigger>
          <PopoverAnchor asChild>
            <span aria-hidden className="absolute top-3 right-3 size-0" />
          </PopoverAnchor>
        </LogoPicker>
      )}

      <div className="pointer-events-none relative flex w-full min-w-0 items-end gap-4 px-6 pb-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {rename.editing ? (
            <RenameField rename={rename} />
          ) : (
            <InstanceName rename={rename} />
          )}

          {!rename.editing && meta}

          {!rename.editing && status}
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          {actions}
        </div>
      </div>
    </section>
  );
}
