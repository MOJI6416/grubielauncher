import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Copy,
  Ellipsis,
  Loader2,
  MonitorDown,
  Pencil,
  Play,
  RefreshCw,
  Trash,
  TriangleAlert,
} from "@/components/icons";
import { IServer } from "@/types/ServersList";
import { Button } from "@/components/ui/button";
import {
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Hint } from "@renderer/components/Hint";
import { KeyValue } from "@renderer/components/layout/KeyValue";
import { formatClock } from "@renderer/utilities/date";
import { MotdText, ServerFavicon, formatPlayers } from "./ServerVisuals";
import { parseMotd, stripMotd } from "./motd";
import { ServerCompatibility, checkServerCompatibility } from "./compat";
import { describePingError } from "./ping";
import type { ServerPingState } from "./types";
import { useRedact } from "@renderer/features/streamer/streamerMode";

const TEXTURE_KINDS = ["ask", "on", "off"] as const;

type TextureKind = (typeof TEXTURE_KINDS)[number];

const TEXTURE_VALUE: Record<TextureKind, number | null> = {
  ask: null,
  on: 1,
  off: 0,
};

function texturesKind(value: number | null | undefined): TextureKind {
  if (value === null || value === undefined) return "ask";
  return value ? "on" : "off";
}

export function TexturesSelect({
  value,
  disabled,
  onChange,
}: {
  value: number | null | undefined;
  disabled?: boolean;
  onChange: (value: number | null) => void;
}) {
  const { t } = useTranslation();

  return (
    <Select
      value={texturesKind(value)}
      disabled={disabled}
      onValueChange={(kind) => onChange(TEXTURE_VALUE[kind as TextureKind])}
    >
      <SelectTrigger
        size="sm"
        className="w-fit min-w-32 shrink-0"
        aria-label={t("servers.resources")}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {TEXTURE_KINDS.map((kind, index) => (
          <SelectItem key={kind} value={kind}>
            {t(`servers.resourceSets.${index}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ServerMenuItems({
  menu,
  canPlay,
  canShortcut,
  readOnly,
  onPlay,
  onCopy,
  onShortcut,
  onEdit,
  onDelete,
}: {
  menu: "dropdown" | "context";
  canPlay: boolean;
  canShortcut: boolean;
  readOnly: boolean;
  onPlay: () => void;
  onCopy: () => void;
  onShortcut: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const Item = menu === "context" ? ContextMenuItem : DropdownMenuItem;
  const Separator =
    menu === "context" ? ContextMenuSeparator : DropdownMenuSeparator;

  return (
    <>
      <Item disabled={!canPlay} onSelect={onPlay}>
        <Play />
        <span>{t("servers.join")}</span>
      </Item>
      <Item onSelect={onCopy}>
        <Copy />
        <span>{t("servers.copyAddress")}</span>
      </Item>
      <Item disabled={!canShortcut} onSelect={onShortcut}>
        <MonitorDown />
        <span>{t("common.desktopShortcut")}</span>
      </Item>
      <Separator />
      <Item disabled={readOnly} onSelect={onEdit}>
        <Pencil />
        <span>{t("common.edit")}</span>
      </Item>
      <Item variant="destructive" disabled={readOnly} onSelect={onDelete}>
        <Trash />
        <span>{t("common.delete")}</span>
      </Item>
    </>
  );
}

function DetailRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex h-8 min-w-0 items-center justify-between gap-4">
      <span className="min-w-0 truncate text-sm text-muted-foreground">
        {label}
      </span>
      {children}
    </div>
  );
}

export function ServerDetails({
  server,
  status,
  instanceVersion,
  isQuickConnect,
  canQuickConnect,
  readOnly,
  canPlay,
  canShortcut,
  onPlay,
  onEdit,
  onDelete,
  onCopy,
  onShortcut,
  onRecheck,
  onChangeTextures,
  onToggleQuickConnect,
  friends,
}: {
  server: IServer;
  status?: ServerPingState;
  instanceVersion?: string;
  isQuickConnect: boolean;
  canQuickConnect: boolean;
  readOnly: boolean;
  canPlay: boolean;
  canShortcut: boolean;
  onPlay: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onCopy: () => void;
  onShortcut: () => void;
  onRecheck: () => void;
  onChangeTextures: (value: number | null) => void;
  onToggleQuickConnect: () => void;
  friends?: ReactNode;
}) {
  const { t } = useTranslation();
  const redact = useRedact();

  const result = status?.result;
  const spans = parseMotd(result?.descriptionRaw);
  const compatibility: ServerCompatibility = checkServerCompatibility(
    result?.versionName,
    instanceVersion,
  );
  const isOnline = status?.state === "online";

  const checkedAt =
    status && status.state !== "pending" && status.checkedAt
      ? t("servers.checkedAt", {
          time: formatClock(new Date(status.checkedAt)),
        })
      : undefined;

  const players = result?.players?.sample ?? [];
  const tags = [
    result?.modded ? t("servers.modded") : null,
    result?.secureChat === false ? t("servers.unsignedChat") : null,
  ].filter((tag): tag is string => !!tag);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-start gap-3 px-4 pt-3 pb-3">
        <ServerFavicon icon={result?.favicon ?? server.icon} size={48} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
          <Hint content={redact.text(server.name)} variant="text" truncatedOnly>
            <h2 className="truncate text-base font-semibold text-foreground">
              {redact.text(server.name)}
            </h2>
          </Hint>
          <Hint content={t("servers.copyAddress")}>
            <button
              type="button"
              onClick={onCopy}
              aria-label={t("servers.copyAddress")}
              className="group flex max-w-full min-w-0 items-center gap-1 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <span className="min-w-0 truncate">
                {redact.value(server.ip)}
              </span>
              <Copy className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          </Hint>
          {tags.length > 0 && (
            <span className="mt-1 flex flex-wrap gap-1">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-surface-3 px-1.5 py-0.5 text-xs text-muted-foreground"
                >
                  {tag}
                </span>
              ))}
            </span>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-3">
        {status?.state === "pending" ? (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            {t("servers.checking")}
          </p>
        ) : spans.length ? (
          <MotdText spans={spans} lines={2} className="text-xs leading-4" />
        ) : status?.state === "offline" ? (
          <div className="flex min-w-0 items-center gap-2">
            <p className="min-w-0 flex-1 text-xs text-muted-foreground">
              {t(`servers.pingError.${describePingError(result?.error)}`)}
            </p>
            <Button
              variant="ghost"
              size="xs"
              className="shrink-0"
              onClick={onRecheck}
            >
              <RefreshCw />
              {t("servers.recheck")}
            </Button>
          </div>
        ) : null}

        <div className="flex min-w-0 flex-col">
          <KeyValue
            items={[
              {
                id: "players",
                label: t("servers.players"),
                value: result?.players ? formatPlayers(result.players) : "—",
              },
              {
                id: "latency",
                label: t("servers.latency"),
                value:
                  isOnline && result?.latencyMs !== undefined
                    ? `${result.latencyMs} ${t("servers.ms")}`
                    : "—",
                hint: checkedAt,
              },
              {
                id: "version",
                label: t("servers.version"),
                value: stripMotd(result?.versionName) || "—",
                mono: !!result?.versionName,
              },
            ]}
            className="tabular-nums"
          />
          <DetailRow label={t("servers.resources")}>
            <TexturesSelect
              value={server.acceptTextures}
              disabled={readOnly}
              onChange={onChangeTextures}
            />
          </DetailRow>
          {canQuickConnect && (
            <DetailRow label={t("servers.quickConnect")}>
              <Switch
                checked={isQuickConnect}
                disabled={readOnly}
                aria-label={t("servers.quickConnect")}
                onCheckedChange={onToggleQuickConnect}
              />
            </DetailRow>
          )}
        </div>

        {compatibility === "mismatch" && (
          <p className="flex items-start gap-2 text-xs text-warning">
            <TriangleAlert className="mt-px size-3.5 shrink-0" />
            <span className="min-w-0">
              {t("servers.incompatible", {
                server: stripMotd(result?.versionName),
                instance: instanceVersion,
              })}
            </span>
          </p>
        )}

        {friends}

        {players.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {t("servers.playersOnline")}
            </p>
            <div className="flex flex-wrap gap-1">
              {players.slice(0, 12).map((player) => (
                <Hint
                  key={player.name}
                  content={stripMotd(player.name)}
                  variant="text"
                  truncatedOnly
                >
                  <span className="max-w-full truncate rounded-md bg-surface-3 px-1.5 py-0.5 text-xs text-foreground">
                    {stripMotd(player.name)}
                  </span>
                </Hint>
              ))}
            </div>
          </section>
        )}

        {readOnly && (
          <p className="text-xs text-muted-foreground">
            {t("servers.readOnlyHint")}
          </p>
        )}
      </div>

      <footer className="flex shrink-0 items-center gap-2 px-4 pb-3">
        <Button
          variant="outline"
          className="min-w-0 flex-1"
          disabled={!canPlay}
          onClick={onPlay}
        >
          <Play />
          <span className="truncate">{t("servers.join")}</span>
        </Button>
        <DropdownMenu>
          <Hint content={t("common.more")}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label={t("common.more")}
              >
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="end" className="min-w-52">
            <ServerMenuItems
              menu="dropdown"
              canPlay={canPlay}
              canShortcut={canShortcut}
              readOnly={readOnly}
              onPlay={onPlay}
              onCopy={onCopy}
              onShortcut={onShortcut}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </footer>
    </div>
  );
}
