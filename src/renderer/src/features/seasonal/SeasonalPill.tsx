import { useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Hint } from "@renderer/components/Hint";
import { patchSettings } from "@renderer/utilities/persistSettings";
import { showUndoToast } from "@renderer/utilities/undoToast";
import { formatMonthDay, type SeasonalEventId } from "./calendar";
import { PixelSprite } from "./SeasonalDecor";
import { FIR_TREE, PUMPKIN, type Sprite } from "./sprites";
import { releaseBats, seasonalEventAtom } from "./seasonalStore";

const PILLS: Record<SeasonalEventId, { sprite: Sprite; onOpen?: () => void }> =
  {
    halloween: { sprite: PUMPKIN, onOpen: releaseBats },
    winter: { sprite: FIR_TREE },
  };

export function SeasonalPill() {
  const { t, i18n } = useTranslation();
  const event = useAtomValue(seasonalEventAtom);
  const [open, setOpen] = useState(false);

  if (!event) return null;

  const pill = PILLS[event.id];
  const title = event.isPeak
    ? t(`seasonal.${event.id}.peakTitle`)
    : t(`seasonal.${event.id}.title`);
  const until = t("seasonal.until", {
    end: formatMonthDay(event.endsOn, i18n.language),
  });

  const turnOff = () => {
    setOpen(false);
    void patchSettings({ seasonalDecor: false });
    showUndoToast(t("seasonal.turnedOff"), () =>
      patchSettings({ seasonalDecor: true }),
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Hint content={until} side="bottom">
        <PopoverTrigger asChild>
          <button
            type="button"
            onClick={() => {
              if (!open) pill.onOpen?.();
            }}
            className="flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-surface-2 px-2 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground"
          >
            <PixelSprite sprite={pill.sprite} className="size-3.5" />
            {t(`seasonal.${event.id}.name`)}
          </button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent align="end" className="w-72 p-3.5" collisionPadding={12}>
        <div className="flex items-center gap-3">
          <PixelSprite sprite={pill.sprite} scale={3} className="shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">{title}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{until}</p>
          </div>
        </div>
        <Button variant="outline" className="mt-3 w-full" onClick={turnOff}>
          {t("seasonal.turnOff")}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
