import { useTranslation } from "react-i18next";
import { Check } from "@/components/icons";
import { cn } from "@/lib/utils";
import type { TSettings } from "@/types/Settings";
import { LAYOUT_PRESETS, matchPreset } from "./presets";
import { applyPreset } from "./useLayout";
import { Hint } from "@renderer/components/Hint";
import { onRadioKeyDown, radioFocusIndex } from "@renderer/utilities/radioKeys";

export function PresetCards({ settings }: { settings: TSettings }) {
  const { t } = useTranslation();
  const active = matchPreset(settings);
  const focusIndex = radioFocusIndex(LAYOUT_PRESETS, active);

  return (
    <div className="mt-2.5">
      <div
        role="radiogroup"
        aria-label={t("layout.presets.title")}
        onKeyDown={(event) =>
          onRadioKeyDown(event, LAYOUT_PRESETS, active, applyPreset)
        }
        className="grid grid-cols-3 gap-2"
      >
        {LAYOUT_PRESETS.map((id, index) => {
          const isActive = active === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={isActive}
              tabIndex={index === focusIndex ? 0 : -1}
              onClick={() => applyPreset(id)}
              className={cn(
                "relative grid min-w-0 gap-0.5 rounded-lg px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isActive ? "bg-row-selected" : "bg-surface-3/60 hover:bg-surface-3",
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <Hint
                  content={t(`layout.presets.${id}.title`)}
                  variant="text"
                  truncatedOnly
                >
                  <span className="min-w-0 truncate text-sm font-medium text-foreground">
                    {t(`layout.presets.${id}.title`)}
                  </span>
                </Hint>
                {isActive && (
                  <Check className="size-3.5 shrink-0 text-foreground" />
                )}
              </span>
              <Hint
                content={t(`layout.presets.${id}.description`)}
                variant="text"
                truncatedOnly
              >
                <span className="truncate text-xs text-muted-foreground">
                  {t(`layout.presets.${id}.description`)}
                </span>
              </Hint>
            </button>
          );
        })}
      </div>
      {!active && (
        <p className="mt-1.5 text-xs text-faint">{t("layout.presets.custom")}</p>
      )}
    </div>
  );
}
