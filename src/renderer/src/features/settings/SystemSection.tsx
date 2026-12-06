import { AppWindow } from "@/components/icons";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  defaultCloseToTray,
  GAME_WINDOW_MODES,
  START_SCREENS,
  type GameWindowMode,
  type StartScreen,
  type TSettings,
} from "@/types/Settings";
import { showFailureToast } from "@renderer/utilities/failures";
import { SettingRow, SettingsGroup } from "./SettingsPrimitives";
import type { SettingsEntryId } from "./catalog";

const api = window.api;

type CloseMode = "ask" | "tray" | "quit";

function closeModeOf(value: boolean | null, platform: string): CloseMode {
  if (value === true) return "tray";
  if (value === false) return "quit";
  return defaultCloseToTray(platform) ? "ask" : "quit";
}

function closeToTrayFor(mode: CloseMode, platform: string): boolean | null {
  if (mode === "tray") return true;
  if (mode === "quit") return defaultCloseToTray(platform) ? false : null;
  return null;
}

export function SystemSection({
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
  const [loginItem, setLoginItem] = useState<{
    supported: boolean;
    enabled: boolean;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void api.system
      .getLaunchAtLogin()
      .then((state) => {
        if (!cancelled) setLoginItem(state);
      })
      .catch(() => {
        if (!cancelled) setLoginItem({ supported: false, enabled: false });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const closeMode = closeModeOf(settings.closeToTray, api.platform);
  const closeModes: CloseMode[] = defaultCloseToTray(api.platform)
    ? ["ask", "tray", "quit"]
    : ["quit", "tray"];

  const toggleLaunchAtLogin = async (enabled: boolean) => {
    setIsSaving(true);
    try {
      const next = await api.system.setLaunchAtLogin(enabled);
      setLoginItem(next);
      if (next.enabled !== enabled) throw new Error("login item was not changed");
    } catch (error) {
      showFailureToast(t("settings.system.launchAtLoginFailed"), error, {
        channels: ["system:setLaunchAtLogin"],
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SettingsGroup icon={AppWindow} title={t("settings.sections.system")}>
      {visible("closeToTray") && (
        <SettingRow
          entry="closeToTray"
          title={t("settings.system.closeToTray")}
          hint={t("settings.system.closeToTrayDescription")}
          query={query}
          changed={isChanged("closeToTray")}
          onReset={() => reset("closeToTray")}
          control={
            <Select
              value={closeMode}
              onValueChange={(value) =>
                value &&
                commit({
                  closeToTray: closeToTrayFor(value as CloseMode, api.platform),
                })
              }
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {closeModes.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {t(`settings.system.closeModes.${mode}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
      )}

      {visible("launchAtLogin") && (
        <SettingRow
          entry="launchAtLogin"
          htmlFor="settings-launch-at-login"
          title={t("settings.system.launchAtLogin")}
          lockedReason={
            loginItem && !loginItem.supported
              ? t("settings.system.launchAtLoginUnsupported")
              : undefined
          }
          query={query}
          control={
            <Switch
              id="settings-launch-at-login"
              checked={loginItem?.enabled === true}
              disabled={!loginItem?.supported || isSaving}
              onCheckedChange={(value) => void toggleLaunchAtLogin(value)}
            />
          }
        />
      )}

      {visible("startScreen") && (
        <SettingRow
          entry="startScreen"
          title={t("settings.system.startScreen")}
          query={query}
          changed={isChanged("startScreen")}
          onReset={() => reset("startScreen")}
          control={
            <Select
              value={settings.startScreen}
              onValueChange={(value) =>
                value && commit({ startScreen: value as StartScreen })
              }
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {START_SCREENS.map((screen) => (
                  <SelectItem key={screen} value={screen}>
                    {t(`settings.system.startScreens.${screen}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
      )}

    </SettingsGroup>
  );
}

export function GameWindowRow({
  settings,
  commit,
  query,
  changed,
  onReset,
}: {
  settings: TSettings;
  commit: (patch: Partial<TSettings>) => void;
  query: string;
  changed: boolean;
  onReset: () => void;
}) {
  const { t } = useTranslation();

  return (
    <>
      <SettingRow
        entry="gameWindow"
        title={t("settings.system.gameWindow")}
        query={query}
        changed={changed}
        onReset={onReset}
        control={
          <Select
            value={settings.gameWindow}
            onValueChange={(value) =>
              value && commit({ gameWindow: value as GameWindowMode })
            }
          >
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GAME_WINDOW_MODES.map((mode) => (
                <SelectItem key={mode} value={mode}>
                  {t(`settings.system.gameWindowModes.${mode}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      {settings.gameWindow !== "keep" && (
        <SettingRow
          entry="gameWindow"
          htmlFor="settings-restore-after-game"
          title={t("settings.system.restoreAfterGame")}
          query={query}
          control={
            <Switch
              id="settings-restore-after-game"
              checked={settings.restoreAfterGame}
              onCheckedChange={(value) => commit({ restoreAfterGame: value })}
            />
          }
        />
      )}
    </>
  );
}
