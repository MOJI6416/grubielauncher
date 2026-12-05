import { useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  Activity,
  AudioLines,
  ChevronRight,
  Gauge,
  Keyboard,
  Loader2,
  Mic,
  Speaker,
  Waves,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { TSettings } from "@/types/Settings";
import { settingsAtom } from "@renderer/stores/atoms";
import { patchSettings } from "@renderer/utilities/persistSettings";
import { toast } from "sonner";
import { showFailureToast } from "@renderer/utilities/failures";
import {
  DeviceSelect,
  GateThresholdSlider,
  MicLevelTest,
  SpeakerTest,
} from "./VoiceDeviceControls";
import { Hint } from "@renderer/components/Hint";
import { navigate } from "@renderer/navigation/navigate";

const api = window.api;

function Row({
  icon,
  title,
  description,
  control,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  control: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[13px]">
            <span className="text-faint">{icon}</span>
            {title}
          </p>
          {description && (
            <p className="mt-0.5 text-2xs leading-4 text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        <span className="shrink-0">{control}</span>
      </div>
      {children}
    </div>
  );
}

export function VoiceAudioPanel() {
  const settings = useAtomValue(settingsAtom);
  const { t } = useTranslation();
  const [isCapturing, setCapturing] = useState(false);

  const save = (patch: Partial<TSettings>) => {
    void patchSettings(patch).catch((error) => {
      showFailureToast(t("settings.saveFailed"), error, {
        channels: ["settings:", "fs:"],
      });
    });
  };

  const capture = async () => {
    setCapturing(true);
    try {
      const result = await api.voice.capturePttBind();
      if (result?.bind) {
        save({ voicePttBind: result.bind });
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
    <div className="min-w-0 space-y-3">
      <Button
        size="xs"
        variant="ghost"
        className="-mt-1 w-full justify-between text-muted-foreground hover:text-foreground"
        onClick={() => navigate({ name: "settings", section: "voice" })}
      >
        {t("voice.allSettings")}
        <ChevronRight className="size-3.5" />
      </Button>

      <div className="space-y-1.5">
        <p className="flex items-center gap-2 text-2xs font-medium tracking-wide text-faint uppercase">
          <Mic className="size-3" />
          {t("voice.microphone")}
        </p>
        <DeviceSelect kind="audioinput" label={t("voice.microphone")} />
        <MicLevelTest />
      </div>

      <div className="space-y-1.5">
        <p className="flex items-center gap-2 text-2xs font-medium tracking-wide text-faint uppercase">
          <Speaker className="size-3" />
          {t("voice.speakers")}
        </p>
        <DeviceSelect kind="audiooutput" label={t("voice.speakers")} />
        <SpeakerTest />
      </div>

      <div className="space-y-3 border-t border-border pt-3">
        <Row
          icon={<Keyboard className="size-3.5" />}
          title={t("settings.voicePtt")}
          description={t("settings.voicePttDescription")}
          control={
            <Switch
              checked={settings.voicePtt}
              onCheckedChange={(value) => save({ voicePtt: value })}
              aria-label={t("settings.voicePtt")}
            />
          }
        >
          {settings.voicePtt && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-2 px-2.5 py-1.5">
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
                  className={cn(
                    "min-w-0 truncate font-mono text-2xs",
                    settings.voicePttBind ? "text-foreground" : "text-warning",
                  )}
                >
                  {settings.voicePttBind
                    ? settings.voicePttBind.label
                    : t("settings.voicePttKeyNone")}
                </span>
              </Hint>
              <Button
                variant="outline"
                size="xs"
                disabled={isCapturing}
                onClick={() => void capture()}
              >
                {isCapturing && <Loader2 className="size-3 animate-spin" />}
                {isCapturing
                  ? t("settings.voicePttCapturing")
                  : t("settings.voicePttCapture")}
              </Button>
            </div>
          )}
        </Row>

        <Row
          icon={<AudioLines className="size-3.5" />}
          title={t("settings.voiceNoiseSuppression")}
          description={t("settings.voiceNoiseSuppressionDescription")}
          control={
            <Switch
              checked={settings.voiceNoiseSuppression}
              onCheckedChange={(value) =>
                save({ voiceNoiseSuppression: value })
              }
              aria-label={t("settings.voiceNoiseSuppression")}
            />
          }
        />

        <Row
          icon={<Activity className="size-3.5" />}
          title={t("settings.voiceGate")}
          description={t("settings.voiceGateDescription")}
          control={
            <Switch
              checked={settings.voiceGate}
              onCheckedChange={(value) => save({ voiceGate: value })}
              aria-label={t("settings.voiceGate")}
            />
          }
        >
          {settings.voiceGate && (
            <GateThresholdSlider
              value={settings.voiceGateThreshold}
              onCommit={(value) => save({ voiceGateThreshold: value })}
            />
          )}
        </Row>

        <Row
          icon={<Gauge className="size-3.5" />}
          title={t("settings.voiceAutoGain")}
          description={t("settings.voiceAutoGainDescription")}
          control={
            <Switch
              checked={settings.voiceAutoGain}
              onCheckedChange={(value) => save({ voiceAutoGain: value })}
              aria-label={t("settings.voiceAutoGain")}
            />
          }
        />

        <Row
          icon={<Waves className="size-3.5" />}
          title={t("settings.voiceEchoCancellation")}
          description={t("settings.voiceEchoCancellationDescription")}
          control={
            <Switch
              checked={settings.voiceEchoCancellation}
              onCheckedChange={(value) =>
                save({ voiceEchoCancellation: value })
              }
              aria-label={t("settings.voiceEchoCancellation")}
            />
          }
        />
      </div>
    </div>
  );
}
