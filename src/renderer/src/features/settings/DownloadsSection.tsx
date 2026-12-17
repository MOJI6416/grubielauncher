import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { Loader2, Wifi, Download, Puzzle, Network } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import { showFailureToast } from "@renderer/utilities/failures";
import { UPDATE_CHANNELS, type UpdateChannel } from "@/shared/updateChannel";
import {
  mirrorModeAtom,
  openConnectivityCheck,
} from "@renderer/features/install/installUi";
import { resolveMirrorMode, type MirrorMode } from "@/shared/mirrorMode";
import type { DownloadSource, TSettings } from "@/types/Settings";
import { Hint } from "@renderer/components/Hint";
import { SettingRow, SettingsGroup } from "./SettingsPrimitives";
import type { SettingsEntryId } from "./catalog";
import { countFeature } from "@renderer/features/usage/usage";
import { useLauncherRuntime } from "@renderer/app/launcherRuntime";

const api = window.api;

const SOURCES: DownloadSource[] = ["auto", "official", "mirror"];

const ROUTES = [
  { id: "minecraft", host: "piston-meta.mojang.com", mirrored: true },
  { id: "java", host: "api.adoptium.net", mirrored: true },
  {
    id: "loaders",
    host: "maven.neoforged.net · meta.fabricmc.net",
    mirrored: true,
  },
  { id: "mods", host: "cdn.modrinth.com · forgecdn.net", mirrored: true },
  { id: "account", host: "api.grubielauncher.com", mirrored: false },
] as const;

const MODE_TONE: Record<MirrorMode, string> = {
  official: "bg-success",
  "official-first": "bg-success",
  mirror: "bg-info",
  "mirror-cooldown": "bg-warning",
};

export function DownloadsSection({
  settings,
  commit,
  visible,
  query,
  isChanged,
  reset,
}: {
  settings: TSettings;
  commit: (patch: Partial<TSettings>) => void;
  visible: (id: SettingsEntryId) => boolean;
  query: string;
  isChanged: (id: SettingsEntryId) => boolean;
  reset: (id: SettingsEntryId) => void;
}) {
  const { t } = useTranslation();
  const isPortable = !!useLauncherRuntime()?.portableRoot;
  const cachedMode = useAtomValue(mirrorModeAtom);
  const [mode, setMode] = useState<MirrorMode | null>(cachedMode);
  const [isProbing, setProbing] = useState(false);
  const [limit, setLimit] = useState(settings.downloadLimit);

  useEffect(() => setLimit(settings.downloadLimit), [settings.downloadLimit]);

  useEffect(() => {
    let cancelled = false;
    setProbing(true);

    void api.mirror
      .getState()
      .then((state) => {
        if (!cancelled) setMode(resolveMirrorMode(state));
      })
      .finally(() => {
        if (!cancelled) setProbing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [settings.downloadSource]);

  const usesMirror = mode === "mirror";

  return (
    <div className="flex flex-col gap-4">
      {(visible("connectivityCheck") ||
        visible("downloadSource") ||
        visible("downloadLimit")) && (
        <SettingsGroup icon={Download} title={t("settings.sections.downloads")}>
          {visible("connectivityCheck") && (
            <SettingRow
              entry="connectivityCheck"
              title={
                mode
                  ? t(`mirror.modes.${mode}.label`)
                  : t("settings.downloads.mirrorUnknown")
              }
              query={query}
              control={
                <span className="flex items-center gap-3">
                  {isProbing && (
                    <Loader2 className="size-3.5 animate-spin text-faint" />
                  )}
                  <span
                    aria-hidden
                    className={cn(
                      "size-2 rounded-full",
                      mode ? MODE_TONE[mode] : "bg-faint",
                    )}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={openConnectivityCheck}
                  >
                    <Wifi />
                    {t("taskCenter.checkConnection")}
                  </Button>
                </span>
              }
            />
          )}

          {visible("downloadSource") && (
            <SettingRow
              entry="downloadSource"
              title={t("settings.downloadSource")}
              hint={t("settings.downloads.sourceDescription")}
              query={query}
              changed={isChanged("downloadSource")}
              onReset={() => reset("downloadSource")}
              control={
                <SegmentedControl<DownloadSource>
                  ariaLabel={t("settings.downloadSource")}
                  value={settings.downloadSource}
                  onChange={(source) => commit({ downloadSource: source })}
                  options={SOURCES.map((source) => ({
                    value: source,
                    label: t(`settings.downloadSourceOptions.${source}`),
                  }))}
                />
              }
            />
          )}

          {visible("downloadLimit") && (
            <SettingRow
              entry="downloadLimit"
              title={t("settings.downloadLimit")}
              query={query}
              changed={isChanged("downloadLimit")}
              onReset={() => reset("downloadLimit")}
              control={
                <span className="flex w-64 items-center gap-3">
                  <Slider
                    min={1}
                    max={16}
                    step={1}
                    value={[limit]}
                    onValueChange={([value]) => {
                      if (typeof value === "number") setLimit(value);
                    }}
                    onValueCommit={([value]) => {
                      if (typeof value === "number")
                        commit({ downloadLimit: value });
                    }}
                    aria-label={t("settings.downloadLimit")}
                    className="flex-1"
                  />
                  <span className="w-5 shrink-0 text-right text-sm tabular-nums text-foreground">
                    {limit}
                  </span>
                </span>
              }
            />
          )}
        </SettingsGroup>
      )}

      {(visible("modUpdateChannel") || visible("catalogLinks")) && (
        <SettingsGroup
          icon={Puzzle}
          title={t("settings.downloads.contentTitle")}
        >
          {visible("modUpdateChannel") && (
            <SettingRow
              entry="modUpdateChannel"
              title={t("settings.downloads.updateChannel")}
              query={query}
              changed={isChanged("modUpdateChannel")}
              onReset={() => reset("modUpdateChannel")}
              control={
                <SegmentedControl<UpdateChannel>
                  ariaLabel={t("settings.downloads.updateChannel")}
                  value={settings.modUpdateChannel}
                  onChange={(value) => {
                    countFeature("mods.defaultChannel");
                    commit({ modUpdateChannel: value });
                  }}
                  options={UPDATE_CHANNELS.map((channel) => ({
                    value: channel,
                    label: t(`modManager.updateChannel.segment.${channel}`),
                  }))}
                />
              }
            />
          )}

          {visible("catalogLinks") && (
            <SettingRow
              entry="catalogLinks"
              htmlFor="settings-catalogLinks"
              title={t("settings.downloads.catalogLinks")}
              hint={t("settings.downloads.catalogLinksDescription")}
              lockedReason={
                isPortable ? t("settings.portable.catalogLinks") : undefined
              }
              query={query}
              changed={isChanged("catalogLinks")}
              onReset={() => {
                void api.other.setCatalogLinks(false);
                reset("catalogLinks");
              }}
              control={
                <Switch
                  id="settings-catalogLinks"
                  checked={settings.catalogLinks}
                  onCheckedChange={(value) => {
                    if (value) countFeature("links.catalogProtocols");
                    void api.other
                      .setCatalogLinks(value)
                      .then((applied) => {
                        if (applied) {
                          commit({ catalogLinks: value });
                          return;
                        }
                        showFailureToast(
                          t("settings.downloads.catalogLinksFailed"),
                          undefined,
                          {
                            channels: ["app:setCatalogLinks"],
                            fallbackDescription: t(
                              "settings.downloads.catalogLinksFailedHint",
                            ),
                          },
                        );
                      });
                  }}
                />
              }
            />
          )}
        </SettingsGroup>
      )}

      {visible("mirrorRouting") && (
        <SettingsGroup
          icon={Network}
          entry="mirrorRouting"
          title={t("settings.downloads.routingTitle")}
        >
          {ROUTES.map((route) => {
            const viaMirror = route.mirrored && usesMirror;
            return (
              <div key={route.id} className="flex h-10 items-center gap-3 px-4">
                <Hint
                  content={t(`settings.downloads.routes.${route.id}`)}
                  variant="text"
                  truncatedOnly
                >
                  <span className="min-w-0 shrink truncate text-sm text-foreground">
                    {t(`settings.downloads.routes.${route.id}`)}
                  </span>
                </Hint>
                <Hint content={route.host} variant="text" truncatedOnly>
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-faint">
                    {route.host}
                  </span>
                </Hint>
                <span
                  className={cn(
                    "shrink-0 text-xs",
                    route.mirrored
                      ? viaMirror
                        ? "text-foreground"
                        : "text-muted-foreground"
                      : "text-faint",
                  )}
                >
                  {route.mirrored
                    ? viaMirror
                      ? t("settings.downloadSourceOptions.mirror")
                      : t("settings.downloadSourceOptions.official")
                    : t("settings.downloads.routeDirect")}
                </span>
              </div>
            );
          })}
        </SettingsGroup>
      )}
    </div>
  );
}
