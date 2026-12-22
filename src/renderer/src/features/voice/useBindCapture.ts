import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { VoicePttBind } from "@/types/Settings";
import { toast } from "@renderer/utilities/toast";

const api = window.api;

export function useBindCapture(onBind: (bind: VoicePttBind) => void) {
  const { t } = useTranslation();
  const [isCapturing, setCapturing] = useState(false);

  const capture = async () => {
    setCapturing(true);
    try {
      const result = await api.voice.capturePttBind();
      if (result?.bind) {
        onBind(result.bind);
        return;
      }
      if (result?.reason === "permission") {
        toast.error(t("voice.pttPermission"), {
          description: t("voice.pttPermissionHint"),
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
          details: t("settings.voicePttCaptureUnavailableDetails"),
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

  return { isCapturing, capture };
}
