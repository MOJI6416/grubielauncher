import { DragEvent, ReactNode } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { CopyPlus, Play } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Version } from "@renderer/classes/Version";
import type { AccountType } from "@/types/Account";
import { AccountHead } from "@renderer/features/accounts/AccountHead";
import { Hint } from "@renderer/components/Hint";
import { getLoaderInfo } from "@renderer/components/Loaders";
import { formatRelative } from "@renderer/utilities/date";
import { installingVersionAtom } from "@renderer/features/install/installUi";
import { launchingVersionAtom } from "@renderer/features/launch/launchProgress";
import { countMods } from "./contentCounts";
import { InstanceCover } from "./InstanceCover";
import { InstanceStatusChip } from "./InstanceStatusChip";
import { InstanceUpdateBadge } from "./InstanceUpdateBadge";
import { InstanceStatusKind } from "./instanceStatus";
import { formatDuration } from "@renderer/utilities/duration";

export interface InstanceCardProps {
  instance: Version;
  itemKey: string;
  active: boolean;
  statuses: InstanceStatusKind[];
  tags: string[];
  playtime?: number;
  lastLaunchedAt: Date | null;
  ownerNickname?: string;
  ownerImage?: string;
  canPlay: boolean;
  menu: ReactNode;
  onSelect: () => void;
  onOpen: () => void;
  onPlay: () => void;
  onDelete?: () => void;
  dragProps: {
    draggable?: boolean;
    onDragStart?: (event: DragEvent<HTMLElement>) => void;
    onDragEnd?: () => void;
    onDragOver?: (event: DragEvent<HTMLElement>) => void;
    onDrop?: (event: DragEvent<HTMLElement>) => void;
  };
}

export function OwnerMark({
  nickname,
  type,
  image,
  hint,
  size = 16,
  className,
}: {
  nickname: string;
  type?: string;
  image?: string;
  hint?: string;
  size?: number;
  className?: string;
}) {
  const { t } = useTranslation();

  return (
    <Hint content={hint ?? t("versions.ownerTooltip", { nickname })}>
      <span className={cn("shrink-0", className)}>
        <AccountHead
          account={{
            type: (type ?? "plain") as AccountType,
            nickname,
            headUrl: image ?? null,
          }}
          size={size}
          className="rounded-md ring-2 ring-surface-2"
        />
      </span>
    </Hint>
  );
}

function WaitSweep({ name }: { name: string }) {
  const launching = useAtomValue(launchingVersionAtom);
  const installing = useAtomValue(installingVersionAtom);

  if (launching !== name && installing !== name) return null;

  return (
    <span
      aria-hidden
      className="indeterminate pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-info/15"
    />
  );
}

function Meta({
  instance,
  tags,
  className,
}: {
  instance: Version;
  tags: string[];
  className?: string;
}) {
  const { t } = useTranslation();
  const modsCount = countMods(instance.version.loader.mods);
  const tagList = tags.map((tag) => `#${tag}`).join(" ");
  const loader = getLoaderInfo(instance.version.loader.name);

  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground",
        className,
      )}
    >
      <span
        aria-hidden
        className={`size-1.5 shrink-0 rounded-full ${loader.dot}`}
      />
      <span className="shrink-0">
        {loader.name} {instance.version.version.id}
      </span>
      {modsCount > 0 && (
        <span className="shrink-0">
          {"· "}
          {t("modManager.modsCount", { count: modsCount })}
        </span>
      )}
      {tags.length > 0 && (
        <Hint content={tagList} variant="text" truncatedOnly>
          <span className="min-w-0 truncate text-faint">{tagList}</span>
        </Hint>
      )}
    </span>
  );
}

export function InstanceRow({
  compact = false,
  ...props
}: InstanceCardProps & { compact?: boolean }) {
  const { t } = useTranslation();
  const isRunning = props.statuses.includes("running");
  const playLabel = isRunning
    ? t("versions.playAnotherInstance")
    : t("nav.play");

  return (
    <div
      role="option"
      tabIndex={0}
      aria-selected={props.active}
      aria-label={props.instance.version.name}
      onClick={props.onSelect}
      onDoubleClick={props.onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          props.onOpen();
        }
        if (event.key === " ") {
          event.preventDefault();
          props.onSelect();
        }
        if (event.key === "Delete" && props.onDelete) {
          event.preventDefault();
          props.onDelete();
        }
      }}
      className={cn(
        "group relative flex shrink-0 cursor-pointer items-center overflow-hidden transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        compact
          ? "h-9 gap-2.5 rounded-lg pr-2 pl-2"
          : "h-13 gap-3.5 rounded-xl pr-2 pl-2.5",
        props.active ? "bg-row-selected" : "bg-surface-2 hover:bg-surface-3",
      )}
      {...props.dragProps}
    >
      <div className="relative shrink-0">
        <InstanceCover
          morph={`library:${props.itemKey}`}
          image={props.instance.version.image}
          folder={props.instance.versionPath}
          loader={props.instance.version.loader.name}
          className={compact ? "size-6 rounded-md" : "size-9 rounded-lg"}
        />
        {props.ownerNickname && (
          <OwnerMark
            nickname={props.ownerNickname}
            image={props.ownerImage}
            className="absolute -right-1 -bottom-1"
          />
        )}
      </div>

      <div
        className={cn(
          "flex min-w-0 flex-1",
          compact ? "items-center gap-3" : "flex-col gap-0.5",
        )}
      >
        <Hint
          content={props.instance.version.name}
          variant="text"
          truncatedOnly
        >
          <span
            className={cn(
              "truncate text-sm text-foreground",
              compact ? "font-medium" : "font-semibold",
            )}
          >
            {props.instance.version.name}
          </span>
        </Hint>
        <Meta instance={props.instance} tags={props.tags} />
      </div>

      {props.statuses
        .slice(0, 1)
        .map((kind) =>
          kind === "update" ? (
            <InstanceUpdateBadge
              key={kind}
              itemKey={props.itemKey}
              isDownloaded={props.instance.version.downloadedVersion}
              onOpen={props.onOpen}
            />
          ) : (
            <InstanceStatusChip key={kind} kind={kind} />
          ),
        )}

      <span className="hidden w-16 shrink-0 text-right text-body whitespace-nowrap text-muted-foreground tabular-nums xl:block">
        {formatDuration(props.playtime, { empty: "" })}
      </span>

      <span className="w-24 shrink-0 text-right text-xs whitespace-nowrap text-faint tabular-nums">
        {props.lastLaunchedAt
          ? formatRelative(props.lastLaunchedAt)
          : t("versions.never")}
      </span>

      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
        <Hint content={playLabel}>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!props.canPlay}
            aria-label={`${playLabel} — ${props.instance.version.name}`}
            onClick={(event) => {
              event.stopPropagation();
              props.onPlay();
            }}
          >
            {isRunning ? <CopyPlus /> : <Play />}
          </Button>
        </Hint>
        {props.menu}
      </div>

      <WaitSweep name={props.instance.version.name} />
    </div>
  );
}

export function InstanceTile(props: InstanceCardProps) {
  const { t } = useTranslation();
  const isRunning = props.statuses.includes("running");
  const playLabel = isRunning
    ? t("versions.playAnotherInstance")
    : t("nav.play");

  return (
    <article
      role="option"
      tabIndex={0}
      aria-selected={props.active}
      aria-label={props.instance.version.name}
      onClick={props.onSelect}
      onDoubleClick={props.onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          props.onOpen();
        }
        if (event.key === " ") {
          event.preventDefault();
          props.onSelect();
        }
        if (event.key === "Delete" && props.onDelete) {
          event.preventDefault();
          props.onDelete();
        }
      }}
      className={cn(
        "group relative flex h-38 cursor-pointer flex-col overflow-hidden rounded-xl bg-surface-2 text-left transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none",
        props.active && "bg-row-selected",
      )}
      {...props.dragProps}
    >
      {props.active && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 z-10 rounded-xl ring-2 ring-primary ring-inset"
        />
      )}

      <div className="relative h-23 shrink-0 overflow-hidden bg-surface-3">
        <InstanceCover
          morph={`library:${props.itemKey}`}
          image={props.instance.version.image}
          folder={props.instance.versionPath}
          loader={props.instance.version.loader.name}
          className="absolute top-1/2 left-1/2 size-14 -translate-x-1/2 -translate-y-1/2 rounded-xl"
        />

        <div className="absolute inset-0 flex items-center justify-center gap-1 bg-surface-3/85 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <Hint content={playLabel}>
            <Button
              variant="ghost"
              size="icon"
              disabled={!props.canPlay}
              aria-label={`${playLabel} — ${props.instance.version.name}`}
              onClick={(event) => {
                event.stopPropagation();
                props.onPlay();
              }}
            >
              {isRunning ? <CopyPlus /> : <Play />}
            </Button>
          </Hint>
          {props.menu}
        </div>

        <div className="absolute bottom-1.5 left-1.5 flex gap-1">
          {props.statuses
            .slice(0, 1)
            .map((kind) =>
              kind === "update" ? (
                <InstanceUpdateBadge
                  key={kind}
                  itemKey={props.itemKey}
                  isDownloaded={props.instance.version.downloadedVersion}
                  onOpen={props.onOpen}
                />
              ) : (
                <InstanceStatusChip
                  key={kind}
                  kind={kind}
                  className="pointer-events-none"
                />
              ),
            )}
        </div>

        {props.ownerNickname && (
          <OwnerMark
            nickname={props.ownerNickname}
            image={props.ownerImage}
            className="absolute top-1.5 right-1.5 ring-surface-3"
          />
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-2.5">
        <Hint
          content={props.instance.version.name}
          variant="text"
          truncatedOnly
        >
          <span className="truncate text-body font-medium text-foreground">
            {props.instance.version.name}
          </span>
        </Hint>
        <Meta instance={props.instance} tags={props.tags} />
      </div>

      <WaitSweep name={props.instance.version.name} />
    </article>
  );
}
