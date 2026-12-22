import { useTranslation } from "react-i18next";
import { Keyboard, Loader2, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { VoicePttBind } from "@/types/Settings";
import { Hint } from "@renderer/components/Hint";
import { useBindCapture } from "./useBindCapture";

export function VoiceBindRow({
  label,
  bind,
  onChange,
}: {
  label: string;
  bind: VoicePttBind | null;
  onChange: (bind: VoicePttBind | null) => void;
}) {
  const { t } = useTranslation();
  const { isCapturing, capture } = useBindCapture(onChange);
  const bindLabel = bind ? bind.label : t("settings.voicePttKeyNone");
  const clearLabel = t("settings.voiceHotkeyClear");

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-3/60 px-3 py-2">
      <span className="flex min-w-0 items-center gap-2 text-xs">
        <Keyboard className="size-3.5 shrink-0 text-faint" />
        <span className="shrink-0 text-muted-foreground">{label}</span>
        <Hint content={bindLabel} variant="text" truncatedOnly>
          <span
            className={cn(
              "truncate",
              bind ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {bindLabel}
          </span>
        </Hint>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {bind && !isCapturing && (
          <Hint content={clearLabel}>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={clearLabel}
              onClick={() => onChange(null)}
            >
              <X className="size-3.5" />
            </Button>
          </Hint>
        )}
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
      </span>
    </div>
  );
}
