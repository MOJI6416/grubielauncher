import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ExternalLink,
  FolderInput,
  Loader2,
  PackageSearch,
  Radar,
  Signal,
  TriangleAlert,
  Users,
  Server,
  PackageCheck,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { findInstalledInstanceKey } from "@renderer/features/community/installedPacks";
import { Hint } from "@renderer/components/Hint";
import { HelpHint } from "@renderer/components/layout/HelpHint";
import { Panel } from "@renderer/components/layout/Panel";
import { InstanceCover } from "@renderer/features/instances/InstanceCover";
import grubieIcon from "@renderer/assets/icon.png";
import prismIcon from "@renderer/assets/launchers/prism.svg";
import multimcIcon from "@renderer/assets/launchers/multimc.svg";
import type { IModpack as IBackendModpack } from "@/types/Backend";
import { ServerFavicon } from "@renderer/features/servers/ServerVisuals";
import type { ServerProbe } from "./useServerProbe";
import type { KnownServer, OwnModpacksState } from "./useSuggestions";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { ContentProviderIcon } from "@renderer/components/ContentProviderIcon";

const api = window.api;

const ROW =
  "flex h-10 w-full min-w-0 items-center gap-3 rounded-lg px-2 text-left transition-colors hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent";

function Field({
  id,
  label,
  help,
  children,
}: {
  id: string;
  label: string;
  help?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex w-full max-w-2xl shrink-0 flex-col gap-1.5">
      <div className="flex h-5 items-center gap-1.5">
        <label
          htmlFor={id}
          className="text-xs font-medium text-muted-foreground"
        >
          {label}
        </label>
        {help && <HelpHint content={help} />}
      </div>
      {children}
    </div>
  );
}

function Notice({
  tone = "muted",
  children,
}: {
  tone?: "muted" | "destructive";
  children: ReactNode;
}) {
  return (
    <p className="flex max-w-2xl shrink-0 items-start gap-2 text-body text-muted-foreground">
      <TriangleAlert
        className={cn(
          "mt-0.5 size-4 shrink-0",
          tone === "destructive" ? "text-destructive" : "text-warning",
        )}
      />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

const FORMATS = [
  { name: "Grubie", format: ".zip", icon: <img src={grubieIcon} alt="" className="size-4 object-contain" /> },
  { name: "CurseForge", format: ".zip", icon: <ContentProviderIcon provider="curseforge" className="size-4" /> },
  { name: "Modrinth", format: ".mrpack", icon: <ContentProviderIcon provider="modrinth" className="size-4" /> },
  { name: "Prism", format: ".zip", icon: <img src={prismIcon} alt="" className="size-4 object-contain" /> },
  { name: "MultiMC", format: ".zip", icon: <img src={multimcIcon} alt="" className="size-4 object-contain" /> },
];

export function FileSource({
  isBusy,
  progressPercent,
  onPick,
}: {
  isBusy: boolean;
  progressPercent: number | null;
  onPick: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="surface-lit flex min-h-0 flex-1 flex-col items-center justify-center gap-5 rounded-xl bg-surface-2 p-6">
      <FolderInput className="size-8 text-faint" />
      <p className="max-w-md text-center text-sm text-muted-foreground">
        {t("addVersion.help.fromFile.2")}
      </p>

      {isBusy && progressPercent !== null ? (
        <div className="flex w-full max-w-sm flex-col gap-2">
          <div className="flex items-center gap-2 text-body text-muted-foreground">
            <span className="min-w-0 flex-1 truncate">
              {t("modManager.extracting")}
            </span>
            <span className="text-foreground tabular-nums">
              {progressPercent}%
            </span>
          </div>
          <Progress value={progressPercent} max={100} className="h-1.5" />
        </div>
      ) : (
        <Button size="lg" disabled={isBusy} onClick={onPick}>
          {isBusy ? <Loader2 className="animate-spin" /> : <FolderInput />}
          {t("newInstance.chooseFile")}
        </Button>
      )}

      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2">
        {FORMATS.map((item) => (
          <li
            key={item.name}
            className="flex items-center gap-1.5 text-xs text-muted-foreground"
          >
            {item.icon}
            {item.name}
            <span className="font-mono text-faint">{item.format}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CodeSource({
  value,
  onChange,
  onSearch,
  onPickOwn,
  onOpenInstalled,
  own,
  isBusy,
  isBackendOnline,
  offlineReason,
}: {
  value: string;
  onChange: (value: string) => void;
  onSearch: () => void;
  onPickOwn: (modpack: IBackendModpack) => void;
  onOpenInstalled: (instanceKey: string) => void;
  own: OwnModpacksState;
  isBusy: boolean;
  isBackendOnline: boolean;
  offlineReason: string | null;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const canSearch = value.trim() !== "" && !isBusy && isBackendOnline;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <Field
        id="new-instance-code"
        label={t("addVersion.fromServer.shareCode")}
        help={t("addVersion.help.fromServer.1")}
      >
        <div className="flex items-center gap-2">
          <Input
            id="new-instance-code"
            className={cn(
              "h-9 flex-1 font-mono",
              redact.active && "streamer-mask",
            )}
            placeholder="grubielauncher.com/pack/…"
            value={value}
            disabled={isBusy}
            spellCheck={false}
            autoComplete="off"
            autoFocus
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && canSearch) onSearch();
            }}
          />
          <Button disabled={!canSearch} onClick={onSearch}>
            {isBusy ? <Loader2 className="animate-spin" /> : <PackageSearch />}
            {t("addVersion.fromServer.find")}
          </Button>
        </div>
      </Field>

      {offlineReason && <Notice>{offlineReason}</Notice>}

      <button
        type="button"
        className="flex shrink-0 items-center gap-1.5 self-start rounded-md text-body text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        onClick={() => {
          void api.shell.openExternal("https://grubielauncher.com/packs");
        }}
      >
        <ExternalLink className="size-4" />
        {t("addVersion.fromServer.browsePublic")}
      </button>

      {(own.items.length > 0 || own.isLoading) && (
        <Panel
          icon={PackageCheck}
          title={t("newInstance.ownPacks")}
          action={
            own.isLoading && (
              <Loader2 className="size-4 animate-spin text-faint" />
            )
          }
          className="max-w-2xl"
          bodyClassName="overflow-y-auto px-2 pb-2"
        >
          <ul className="flex flex-col">
            {own.items.map((pack) => {
              const installedKey = findInstalledInstanceKey(
                own.installed,
                pack,
              );

              return (
                <li key={pack._id}>
                  <Hint
                    content={
                      installedKey
                        ? t("newInstance.openInstalled")
                        : pack.conf.name
                    }
                    wrapperClassName="w-full"
                  >
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        installedKey
                          ? onOpenInstalled(installedKey)
                          : onPickOwn(pack)
                      }
                      className={ROW}
                    >
                      <InstanceCover
                        image={pack.conf.image}
                        loader={pack.conf.loader?.name}
                        className="size-7 rounded-md"
                      />
                      <span className="min-w-0 flex-1 truncate text-body text-foreground">
                        {pack.conf.name}
                      </span>
                      {installedKey && (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {t("newInstance.alreadyInstalled")}
                        </span>
                      )}
                      <span className="shrink-0 font-mono text-xs text-faint">
                        {pack.conf.version.id}
                      </span>
                    </button>
                  </Hint>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}

export function ServerSource({
  value,
  onChange,
  onProbe,
  onUse,
  probe,
  isBusy,
  known,
}: {
  value: string;
  onChange: (value: string) => void;
  onProbe: () => void;
  onUse: () => void;
  probe: ServerProbe;
  isBusy: boolean;
  known: KnownServer[];
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const canProbe = value.trim() !== "" && !isBusy;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <Field
        id="new-instance-server"
        label={t("share.panel.address.titleServer")}
        help={t("newInstance.server.description")}
      >
        <div className="flex items-center gap-2">
          <Input
            id="new-instance-server"
            className={cn(
              "h-9 flex-1 font-mono",
              redact.active && "streamer-mask",
            )}
            placeholder="mc.example.com"
            value={value}
            disabled={isBusy}
            spellCheck={false}
            autoComplete="off"
            autoFocus
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && canProbe) onProbe();
            }}
          />
          <Button
            variant={probe.status === "online" ? "outline" : "default"}
            disabled={!canProbe}
            onClick={onProbe}
          >
            {isBusy ? <Loader2 className="animate-spin" /> : <Radar />}
            {t("newInstance.server.probe")}
          </Button>
        </div>
      </Field>

      {probe.status === "offline" && (
        <Notice tone="destructive">{t("newInstance.server.offline")}</Notice>
      )}

      {probe.status === "online" && (
        <div className="surface-lit flex w-full max-w-2xl shrink-0 flex-col gap-3 rounded-xl bg-surface-2 p-4">
          <div className="flex min-w-0 items-center gap-3">
            {probe.favicon ? (
              <ServerFavicon icon={probe.favicon} size={28} />
            ) : (
              <span className="size-2 shrink-0 rounded-full bg-success" />
            )}
            <Hint
              content={probe.motd || redact.value(probe.address)}
              variant="text"
              truncatedOnly
            >
              <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                {probe.motd || redact.value(probe.address)}
              </span>
            </Hint>
            {typeof probe.latencyMs === "number" && (
              <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums">
                <Signal className="size-3.5" />
                {probe.latencyMs} {t("servers.ms")}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {probe.versionName && (
              <span className="font-mono">{probe.versionName}</span>
            )}
            {probe.players && (
              <span className="flex items-center gap-1 tabular-nums">
                <Users className="size-3.5" />
                {probe.players.online}/{probe.players.max}
              </span>
            )}
            {probe.modded && (
              <span className="text-warning">
                {t("newInstance.server.modded")}
              </span>
            )}
          </div>

          {probe.minecraftVersion ? (
            <Button className="self-start" onClick={onUse}>
              {t("newInstance.server.use", {
                version: probe.minecraftVersion,
              })}
            </Button>
          ) : (
            <p className="text-body text-muted-foreground">
              {t("newInstance.server.unknownVersion")}
            </p>
          )}
        </div>
      )}

      {known.length > 0 && probe.status === "idle" && (
        <Panel
          icon={Server}
          title={t("newInstance.server.known")}
          className="max-w-2xl"
          bodyClassName="overflow-y-auto px-2 pb-2"
        >
          <ul className="flex flex-col">
            {known.map((server) => (
              <li key={server.ip}>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onChange(server.ip)}
                  className={ROW}
                >
                  <Hint
                    content={redact.text(server.name)}
                    variant="text"
                    truncatedOnly
                  >
                    <span className="min-w-0 flex-1 truncate text-body text-foreground">
                      {redact.text(server.name)}
                    </span>
                  </Hint>
                  <Hint
                    content={redact.value(server.ip)}
                    variant="text"
                    truncatedOnly
                  >
                    <span className="min-w-0 shrink truncate font-mono text-xs text-faint">
                      {redact.value(server.ip)}
                    </span>
                  </Hint>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
