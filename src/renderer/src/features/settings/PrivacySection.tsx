import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FolderOpen,
  MonitorPlay,
  Discord,
  Shield,
  Sparkles,
  FolderSearch,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";
import { Switch } from "@/components/ui/switch";
import type { BlessedPathInfo } from "@/types/AllowedPath";
import type { TSettings } from "@/types/Settings";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import { showFailureToast } from "@renderer/utilities/failures";
import {
  setStreamerMode,
  useRedact,
  useStreamerState,
} from "@renderer/features/streamer/streamerMode";
import { SettingRow, SettingsGroup } from "./SettingsPrimitives";
import { DiscordActivityPreview } from "./DiscordActivityPreview";
import type { SettingsEntryId } from "./catalog";
import { BlockedPlayersGroup } from "./BlockedPlayersGroup";

const api = window.api;

export function PrivacySection({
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
  const [allowed, setAllowed] = useState<BlessedPathInfo[]>([]);
  const streamer = useStreamerState();
  const redact = useRedact();

  const load = useCallback(async () => {
    try {
      setAllowed((await api.allowedPaths.list()) ?? []);
    } catch {
      setAllowed([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const revoke = async (path: string) => {
    try {
      if (!(await api.allowedPaths.revoke(path))) throw new Error("revoke");
    } catch (error) {
      showFailureToast(t("settings.allowedPaths.revokeFailed"), error, {
        channels: ["safepath:revoke"],
      });
    }
    await load();
  };

  const allowedKeys = new Set(allowed.map((entry) => entry.path));

  return (
    <div className="flex flex-col gap-4">
      <SettingsGroup icon={MonitorPlay} title={t("settings.streamer.title")}>
        {visible("streamerMode") && (
          <SettingRow
            entry="streamerMode"
            htmlFor="settings-streamer-mode"
            title={t("settings.streamer.enabled")}
            hint={t("settings.streamer.enabledDescription")}
            query={query}
            changed={isChanged("streamerMode")}
            onReset={() => reset("streamerMode")}
            control={
              <Switch
                id="settings-streamer-mode"
                checked={streamer.active}
                onCheckedChange={(value) =>
                  void setStreamerMode(value, async (patch) => commit(patch))
                }
              />
            }
          >
            {streamer.app && streamer.reason !== "manual" && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <MonitorPlay className="size-3.5 shrink-0 text-faint" />
                {streamer.active
                  ? t("settings.streamer.autoActive", { app: streamer.app })
                  : t("settings.streamer.autoDismissed", { app: streamer.app })}
              </p>
            )}
          </SettingRow>
        )}

        {visible("streamerModeAuto") && (
          <SettingRow
            entry="streamerModeAuto"
            htmlFor="settings-streamer-auto"
            title={t("settings.streamer.auto")}
            hint={t("settings.streamer.autoDescription")}
            query={query}
            changed={isChanged("streamerModeAuto")}
            onReset={() => reset("streamerModeAuto")}
            control={
              <Switch
                id="settings-streamer-auto"
                checked={settings.streamerModeAuto}
                onCheckedChange={(value) => commit({ streamerModeAuto: value })}
              />
            }
          />
        )}
      </SettingsGroup>

      <SettingsGroup icon={Discord} title={t("settings.discordGroup")}>
        {visible("discordActivity") && (
          <SettingRow
            entry="discordActivity"
            htmlFor="settings-discord-activity"
            title={t("settings.discordActivity")}
            query={query}
            changed={isChanged("discordActivity")}
            onReset={() => reset("discordActivity")}
            control={
              <Switch
                id="settings-discord-activity"
                checked={settings.discordActivity}
                onCheckedChange={(value) =>
                  commit({ discordActivity: value })
                }
              />
            }
          >
            <DiscordActivityPreview
              enabled={settings.discordActivity}
              hideServer={settings.hideServerInRpc || streamer.active}
            />
          </SettingRow>
        )}

        {visible("hideServerInRpc") && (
          <SettingRow
            entry="hideServerInRpc"
            htmlFor="settings-hide-server"
            title={t("settings.hideServerInRpc")}
            query={query}
            changed={isChanged("hideServerInRpc")}
            onReset={() => reset("hideServerInRpc")}
            control={
              <Switch
                id="settings-hide-server"
                checked={settings.hideServerInRpc}
                disabled={!settings.discordActivity}
                onCheckedChange={(value) =>
                  commit({ hideServerInRpc: value })
                }
              />
            }
          />
        )}
      </SettingsGroup>

      <SettingsGroup icon={Shield} title={t("settings.sections.privacy")}>
        {visible("directConnect") && (
          <SettingRow
            entry="directConnect"
            htmlFor="settings-direct-connect"
            title={t("settings.directConnect")}
            hint={t("settings.directConnectDescription")}
            query={query}
            changed={isChanged("directConnect")}
            onReset={() => reset("directConnect")}
            control={
              <Switch
                id="settings-direct-connect"
                checked={settings.directConnect}
                onCheckedChange={(value) => commit({ directConnect: value })}
              />
            }
          />
        )}

        {visible("crashTelemetry") && (
          <SettingRow
            entry="crashTelemetry"
            htmlFor="settings-crash-telemetry"
            title={t("settings.crashTelemetry")}
            hint={t("settings.crashTelemetryDescription")}
            query={query}
            changed={isChanged("crashTelemetry")}
            onReset={() => reset("crashTelemetry")}
            control={
              <Switch
                id="settings-crash-telemetry"
                checked={settings.crashTelemetry}
                onCheckedChange={(value) => commit({ crashTelemetry: value })}
              />
            }
          />
        )}

        {visible("usageStats") && (
          <SettingRow
            entry="usageStats"
            htmlFor="settings-usage-stats"
            title={t("settings.usageStats")}
            hint={t("settings.usageStatsDescription")}
            query={query}
            changed={isChanged("usageStats")}
            onReset={() => reset("usageStats")}
            control={
              <Switch
                id="settings-usage-stats"
                checked={settings.usageStats}
                onCheckedChange={(value) => commit({ usageStats: value })}
              />
            }
          />
        )}

        {visible("packAnalytics") && (
          <SettingRow
            entry="packAnalytics"
            htmlFor="settings-pack-analytics"
            title={t("settings.packAnalytics")}
            hint={t("settings.packAnalyticsDescription")}
            query={query}
            changed={isChanged("packAnalytics")}
            onReset={() => reset("packAnalytics")}
            control={
              <Switch
                id="settings-pack-analytics"
                checked={settings.packAnalytics}
                onCheckedChange={(value) => commit({ packAnalytics: value })}
              />
            }
          />
        )}

        {visible("accountSync") && (
          <SettingRow
            entry="accountSync"
            htmlFor="settings-account-sync"
            title={t("settings.accountSync")}
            hint={t("settings.accountSyncDescription")}
            query={query}
            changed={isChanged("accountSync")}
            onReset={() => reset("accountSync")}
            control={
              <Switch
                id="settings-account-sync"
                checked={settings.accountSync}
                onCheckedChange={(value) => commit({ accountSync: value })}
              />
            }
          />
        )}
      </SettingsGroup>

      {(visible("agentChatSync") || visible("aiLogAnalysis")) && (
        <SettingsGroup icon={Sparkles} title={t("settings.sections.assistant")}>
          {visible("agentChatSync") && (
            <SettingRow
              entry="agentChatSync"
              htmlFor="settings-agent-chat-sync"
              title={t("settings.agentChatSync")}
              hint={t("settings.agentChatSyncDescription")}
              query={query}
              changed={isChanged("agentChatSync")}
              onReset={() => reset("agentChatSync")}
              control={
                <Switch
                  id="settings-agent-chat-sync"
                  checked={settings.agentChatSync}
                  onCheckedChange={(value) => commit({ agentChatSync: value })}
                />
              }
            />
          )}

          {visible("aiLogAnalysis") && (
            <SettingRow
              entry="aiLogAnalysis"
              htmlFor="settings-ai-log"
              title={t("settings.aiLogAnalysis")}
              hint={t("settings.aiLogAnalysisDescription")}
              query={query}
              changed={isChanged("aiLogAnalysis")}
              onReset={() => reset("aiLogAnalysis")}
              control={
                <Switch
                  id="settings-ai-log"
                  checked={settings.aiLogAnalysis}
                  onCheckedChange={(value) => commit({ aiLogAnalysis: value })}
                />
              }
            />
          )}
        </SettingsGroup>
      )}

      {visible("blockedPlayers") && <BlockedPlayersGroup />}

      {visible("allowedPaths") && (
        <SettingsGroup
          icon={FolderSearch}
          entry="allowedPaths"
          title={t("settings.allowedPaths.title")}
          hint={t("settings.allowedPaths.description")}
        >
          {allowed.length === 0 ? (
            <p className="px-4 pb-3 text-xs text-faint">
              {t("settings.allowedPaths.empty")}
            </p>
          ) : (
            <RemovalList sourceKeys={allowedKeys}>
              {allowed.map((entry) => (
                <RemovalItem key={entry.path} itemKey={entry.path}>
                  <div className="flex h-10 items-center gap-3 px-4">
                    <FolderOpen className="size-3.5 shrink-0 text-faint" />
                    <Hint
                      content={redact.path(entry.path)}
                      variant="text"
                      truncatedOnly
                    >
                      <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
                        {redact.path(entry.path)}
                      </span>
                    </Hint>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 text-destructive hover:text-destructive"
                      onClick={() => void revoke(entry.path)}
                    >
                      {t("settings.allowedPaths.revoke")}
                    </Button>
                  </div>
                </RemovalItem>
              ))}
            </RemovalList>
          )}
        </SettingsGroup>
      )}
    </div>
  );
}
