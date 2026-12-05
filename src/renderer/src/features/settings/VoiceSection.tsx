import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Keyboard, Loader2 } from "@/components/icons";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  DeviceSelect,
  GateThresholdSlider,
  MicLevelTest,
  SpeakerTest,
} from "@renderer/features/voice/VoiceDeviceControls";
import type { TSettings } from "@/types/Settings";
import { OverlayPlacementControls } from "@renderer/features/voice/OverlayPlacementControls";
import { Hint } from "@renderer/components/Hint";
import { OverlayToastsSetting } from "@renderer/features/overlay/OverlayToastsSetting";
import { SettingRow, SettingsGroup } from "./SettingsPrimitives";
import type { SettingsEntryId } from "./catalog";

const api = window.api;

export function VoiceSection({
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
  const [isCapturing, setCapturing] = useState(false);

  const capture = async () => {
    setCapturing(true);
    try {
      const result = await api.voice.capturePttBind();
      if (result?.bind) {
        commit({ voicePttBind: result.bind });
        return;
      }
      if (result?.reason === "permission") {
        toast.error(t("voice.pttPermission"), {
          description: t("voice.pttPermissionHint"),
          duration: 15000,
          action: {
            label: t("voice.micOpenSettings"),
            onClick: () => void api.os.openPrivacySettings("accessibility"),
          },
        });
        return;
      }
      if (result?.reason === "unavailable") {
        toast.error(t("voice.pttUnavailable"), {
          description: t("settings.voicePttCaptureUnavailable"),
          duration: 8000,
        });
        return;
      }
      if (result?.reason === "timeout") {
        toast.warning(t("settings.voicePttCaptureTimeout"));
      }
    } finally {
      setCapturing(false);
    }
  };

  return (
    <SettingsGroup title={t("settings.sections.voice")}>
      {visible("voiceDevices") && (
        <SettingRow
          entry="voiceDevices"
          title={t("settings.voiceDevices")}
          description={t("settings.voice.devicesDescription")}
          query={query}
        >
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0 space-y-1">
              <p className="text-xs text-faint">{t("voice.microphone")}</p>
              <DeviceSelect kind="audioinput" label={t("voice.microphone")} />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-xs text-faint">{t("voice.speakers")}</p>
              <DeviceSelect kind="audiooutput" label={t("voice.speakers")} />
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-3">
            <MicLevelTest />
            <SpeakerTest />
          </div>
        </SettingRow>
      )}

      {visible("voicePtt") && (
        <SettingRow
          entry="voicePtt"
          htmlFor="settings-voice-ptt"
          title={t("settings.voicePtt")}
          description={t("settings.voicePttDescription")}
          query={query}
          changed={isChanged("voicePtt")}
          onReset={() => reset("voicePtt")}
          control={
            <Switch
              id="settings-voice-ptt"
              checked={settings.voicePtt}
              onCheckedChange={(value) => commit({ voicePtt: value })}
            />
          }
        >
          {settings.voicePtt && (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 px-2.5 py-2">
              <span className="flex min-w-0 items-center gap-2 text-xs">
                <Keyboard className="size-3.5 shrink-0 text-faint" />
                <Hint
                  content={
                    settings.voicePttBind
                      ? settings.voicePttBind.label
                      : t("settings.voicePttKeyNone")
                  }
                  variant="text"
                  truncatedOnly
                >
                  <span
                    className={
                      settings.voicePttBind
                        ? "truncate font-mono text-foreground"
                        : "truncate text-warning"
                    }
                  >
                    {settings.voicePttBind
                      ? settings.voicePttBind.label
                      : t("settings.voicePttKeyNone")}
                  </span>
                </Hint>
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={isCapturing}
                onClick={() => void capture()}
              >
                {isCapturing && <Loader2 className="size-3.5 animate-spin" />}
                {isCapturing
                  ? t("settings.voicePttCapturing")
                  : t("settings.voicePttCapture")}
              </Button>
            </div>
          )}
        </SettingRow>
      )}

      {visible("voiceNoiseSuppression") && (
        <SettingRow
          entry="voiceNoiseSuppression"
          htmlFor="settings-voice-rnnoise"
          title={t("settings.voiceNoiseSuppression")}
          description={t("settings.voiceNoiseSuppressionDescription")}
          query={query}
          changed={isChanged("voiceNoiseSuppression")}
          onReset={() => reset("voiceNoiseSuppression")}
          control={
            <Switch
              id="settings-voice-rnnoise"
              checked={settings.voiceNoiseSuppression}
              onCheckedChange={(value) =>
                commit({ voiceNoiseSuppression: value })
              }
            />
          }
        />
      )}

      {visible("voiceGate") && (
        <SettingRow
          entry="voiceGate"
          htmlFor="settings-voice-gate"
          title={t("settings.voiceGate")}
          description={t("settings.voiceGateDescription")}
          query={query}
          changed={isChanged("voiceGate")}
          onReset={() => reset("voiceGate")}
          control={
            <Switch
              id="settings-voice-gate"
              checked={settings.voiceGate}
              onCheckedChange={(value) => commit({ voiceGate: value })}
            />
          }
        >
          {settings.voiceGate && (
            <GateThresholdSlider
              value={settings.voiceGateThreshold}
              onCommit={(value) => commit({ voiceGateThreshold: value })}
            />
          )}
        </SettingRow>
      )}

      {visible("voiceOverlay") && (
        <SettingRow
          entry="voiceOverlay"
          htmlFor="settings-voice-overlay"
          title={t("settings.voiceOverlay")}
          description={t("settings.voiceOverlayDescription")}
          query={query}
          changed={isChanged("voiceOverlay")}
          onReset={() => reset("voiceOverlay")}
          control={
            <Switch
              id="settings-voice-overlay"
              checked={settings.voiceOverlay}
              onCheckedChange={(value) => commit({ voiceOverlay: value })}
            />
          }
        >
          {settings.voiceOverlay && (
            <OverlayPlacementControls settings={settings} commit={commit} />
          )}
        </SettingRow>
      )}

      {visible("overlayToasts") && (
        <OverlayToastsSetting
          settings={settings}
          commit={commit}
          query={query}
          changed={isChanged("overlayToasts")}
          onReset={() => reset("overlayToasts")}
        />
      )}

      {visible("voiceAutoGain") && (
        <SettingRow
          entry="voiceAutoGain"
          htmlFor="settings-voice-agc"
          title={t("settings.voiceAutoGain")}
          description={t("settings.voiceAutoGainDescription")}
          query={query}
          changed={isChanged("voiceAutoGain")}
          onReset={() => reset("voiceAutoGain")}
          control={
            <Switch
              id="settings-voice-agc"
              checked={settings.voiceAutoGain}
              onCheckedChange={(value) => commit({ voiceAutoGain: value })}
            />
          }
        />
      )}

      {visible("voiceEchoCancellation") && (
        <SettingRow
          entry="voiceEchoCancellation"
          htmlFor="settings-voice-aec"
          title={t("settings.voiceEchoCancellation")}
          description={t("settings.voiceEchoCancellationDescription")}
          query={query}
          changed={isChanged("voiceEchoCancellation")}
          onReset={() => reset("voiceEchoCancellation")}
          control={
            <Switch
              id="settings-voice-aec"
              checked={settings.voiceEchoCancellation}
              onCheckedChange={(value) =>
                commit({ voiceEchoCancellation: value })
              }
            />
          }
        />
      )}
    </SettingsGroup>
  );
}
