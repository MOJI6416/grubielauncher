import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Volume2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { SoundSet, TSettings } from "@/types/Settings";
import { Hint } from "@renderer/components/Hint";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import {
  SOUND_GROUPS,
  groupSetting,
  hasGameSounds,
  previewGroup,
  previewVolume,
  testSound,
} from "@renderer/utilities/sound";

function VolumeSlider({
  value,
  label,
  onCommit,
}: {
  value: number;
  label: string;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => setDraft(value), [value]);

  return (
    <div className="flex min-h-8 items-center gap-3">
      <span className="w-24 shrink-0 text-xs text-muted-foreground">
        {label}
      </span>
      <Slider
        min={0}
        max={100}
        step={5}
        value={[draft]}
        onValueChange={([next]) => {
          if (typeof next === "number") setDraft(next);
        }}
        onValueCommit={([next]) => {
          if (typeof next !== "number") return;
          onCommit(next);
          previewVolume(next);
        }}
        aria-label={label}
        className="flex-1"
      />
      <span className="w-9 shrink-0 text-right text-xs tabular-nums text-foreground">
        {draft}%
      </span>
    </div>
  );
}

function useGameSoundsMissing(soundSet: SoundSet): boolean {
  const [isMissing, setIsMissing] = useState(false);

  useEffect(() => {
    if (soundSet !== "minecraft") return;
    let isActive = true;
    void hasGameSounds().then((found) => {
      if (isActive) setIsMissing(!found);
    });
    return () => {
      isActive = false;
    };
  }, [soundSet]);

  return soundSet === "minecraft" && isMissing;
}

export function SoundSettings({
  settings,
  commit,
}: {
  settings: TSettings;
  commit: (patch: Partial<TSettings>) => void;
}) {
  const { t } = useTranslation();
  const isMissing = useGameSoundsMissing(settings.soundSet);

  return (
    <div className="flex flex-col gap-1.5">
      <VolumeSlider
        value={settings.soundVolume}
        label={t("settings.interface.soundVolume")}
        onCommit={(value) => commit({ soundVolume: value })}
      />

      <div className="flex min-h-8 items-center gap-3">
        <span className="w-24 shrink-0 text-xs text-muted-foreground">
          {t("settings.sound.set")}
        </span>
        <SegmentedControl<SoundSet>
          ariaLabel={t("settings.sound.set")}
          value={settings.soundSet}
          options={[
            { value: "minecraft", label: "Minecraft" },
            { value: "grubie", label: "Grubie" },
          ]}
          onChange={(value) => {
            commit({ soundSet: value });
            void previewGroup("events", value);
          }}
        />
        {isMissing && (
          <span className="min-w-0 text-xs leading-snug text-muted-foreground">
            {t("settings.sound.gameMissing")}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-6">
        {SOUND_GROUPS.map((group) => {
          const key = groupSetting(group);
          const label = t(`settings.sound.groups.${group}`);
          const listen = t("settings.sound.listen", { name: label });
          return (
            <div key={group} className="flex min-h-9 items-center gap-2">
              <Hint content={listen}>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  data-sound="none"
                  aria-label={listen}
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => void previewGroup(group)}
                >
                  <Volume2 />
                </Button>
              </Hint>
              <label
                htmlFor={`settings-${key}`}
                className="min-w-0 flex-1 truncate text-body text-foreground"
              >
                {label}
              </label>
              <Switch
                id={`settings-${key}`}
                checked={settings[key]}
                onCheckedChange={(value) => {
                  commit({ [key]: value });
                  if (value && group === "interface") testSound("toggle-on");
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
