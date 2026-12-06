import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Check,
  CircleAlert,
  RotateCcw,
  TriangleAlert,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Hint } from "@renderer/components/Hint";
import { SettingRow } from "@renderer/features/settings/SettingsPrimitives";
import { OS_NAME } from "@renderer/utilities/platform";
import {
  MEMORY_MIN_MB,
  MEMORY_STEP_MB,
  clampMemory,
  formatGigabytesFixed,
  maxMemoryMb,
  memoryAdvice,
} from "@renderer/features/settings/memory";

export function InstanceMemoryRow({
  value,
  totalMemoryMb,
  optimizedJvm,
  changed,
  disabled,
  onChange,
  onReset,
}: {
  value: number;
  totalMemoryMb: number;
  optimizedJvm: boolean;
  changed: boolean;
  disabled?: boolean;
  onChange: (mb: number) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);

  useEffect(() => setDraft(value), [value]);

  const max = Math.max(maxMemoryMb(totalMemoryMb), value);
  const advice = memoryAdvice(draft, totalMemoryMb, optimizedJvm);
  const warning = advice && advice.tone !== "info" ? advice : null;
  const WarningIcon = warning?.tone === "danger" ? CircleAlert : TriangleAlert;
  const warningText = warning
    ? t(`settings.game.advice.${warning.key}`, {
        free: formatGigabytesFixed(warning.headroomMb),
        os: OS_NAME,
      })
    : "";

  const apply = (mb: number) => {
    const next = clampMemory(mb, totalMemoryMb);
    setDraft(next);
    if (next !== value) onChange(next);
  };

  return (
    <SettingRow
      title={t("settings.memory")}
      changed={changed}
      control={
        changed ? (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            className="text-muted-foreground"
            disabled={disabled}
            onClick={onReset}
          >
            <RotateCcw />
            {t("instanceSettings.asLauncher")}
          </Button>
        ) : (
          <span className="flex h-7 items-center gap-1 px-2 text-xs text-faint">
            <Check className="size-3.5" />
            {t("instanceSettings.asLauncher")}
          </span>
        )
      }
    >
      <div className="flex items-center gap-3">
        <Slider
          className="min-w-0 flex-1"
          min={MEMORY_MIN_MB}
          max={max}
          step={MEMORY_STEP_MB}
          disabled={disabled}
          value={[Math.min(draft, max)]}
          onValueChange={([next]) => {
            if (typeof next === "number") setDraft(next);
          }}
          onValueCommit={([next]) => {
            if (typeof next === "number") apply(next);
          }}
          aria-label={t("settings.memory")}
        />
        <span className="min-w-16 shrink-0 text-right text-sm whitespace-nowrap text-foreground tabular-nums">
          {formatGigabytesFixed(draft)}
          <span className="ml-1 text-xs text-faint">
            {t("settings.game.gb")}
          </span>
        </span>
        <span className="flex size-4 shrink-0 items-center justify-center">
          {warning && (
            <Hint content={warningText} className="max-w-72">
              <WarningIcon
                aria-label={warningText}
                className={
                  warning.tone === "danger"
                    ? "size-4 text-destructive"
                    : "size-4 text-warning"
                }
              />
            </Hint>
          )}
        </span>
      </div>
    </SettingRow>
  );
}
