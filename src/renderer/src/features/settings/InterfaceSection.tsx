import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import ReactCountryFlag from "react-country-flag";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Maximize2 } from "@/components/icons";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  LANGUAGES,
  LOG_FONT_SIZES,
  MOTION_SETTINGS,
  type MotionSetting,
  type TSettings,
} from "@/types/Settings";
import { formatUiScale, UI_SCALES, type UiScaleOption } from "@/shared/uiScale";
import { SettingRow, SettingsGroup } from "./SettingsPrimitives";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import { Hint } from "@renderer/components/Hint";
import type { SettingsEntryId } from "./catalog";
import { SHORTCUT_GROUPS, shortcutKey } from "./shortcuts";
import {
  SEASONAL_EVENTS,
  eventDate,
  formatMonthDay,
} from "@renderer/features/seasonal/calendar";
import { previewSound } from "@renderer/utilities/sounds";
import { openBigMode } from "@renderer/features/bigMode/bigModeStore";

const api = window.api;

function useUiScaleOptions(): UiScaleOption[] {
  const [options, setOptions] = useState<UiScaleOption[]>(() =>
    UI_SCALES.map((value) => ({ value, fits: true })),
  );

  useEffect(() => {
    let isActive = true;
    void api.other.getUiScale().then((state) => {
      if (isActive) setOptions(state.options);
    });
    return () => {
      isActive = false;
    };
  }, []);

  return options;
}

function seasonalCalendar(language: string, t: TFunction): string {
  const year = new Date().getFullYear();
  return SEASONAL_EVENTS.map(
    (event) =>
      `${t(`seasonal.${event.id}.name`)} — ${formatMonthDay(
        eventDate(event.start, year),
        language,
      )} – ${formatMonthDay(eventDate(event.end, year), language)}`,
  ).join("; ");
}

function Keys({ combos }: { combos: string[][] }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {combos.map((combo, index) => (
        <span key={index} className="flex items-center gap-1">
          {index > 0 && <span className="px-0.5 text-faint">/</span>}
          {combo.map((key) => (
            <kbd
              key={key}
              className="min-w-6 rounded-md border border-border bg-surface-3 px-1.5 py-0.5 text-center font-mono text-3xs leading-4 text-muted-foreground"
            >
              {key}
            </kbd>
          ))}
        </span>
      ))}
    </span>
  );
}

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
    <div className="mt-2.5 flex items-center gap-3">
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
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
          previewSound(next);
        }}
        aria-label={label}
        className="flex-1"
      />
      <span className="w-9 shrink-0 text-right font-mono text-xs tabular-nums text-foreground">
        {draft}%
      </span>
    </div>
  );
}

export function InterfaceSection({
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
  const { t, i18n } = useTranslation();
  const selected = LANGUAGES.find((item) => item.code === settings.lang);
  const scaleOptions = useUiScaleOptions();
  const fittingScales = scaleOptions.filter((option) => option.fits);
  const largestFitting = fittingScales.at(-1);
  const isScaleLimited = fittingScales.length < scaleOptions.length;
  const shownScale =
    fittingScales.find((option) => option.value === settings.uiScale)?.value ??
    largestFitting?.value ??
    settings.uiScale;

  return (
    <div className="flex flex-col gap-4">
      <SettingsGroup title={t("settings.sections.interface")}>
        {visible("language") && (
          <SettingRow
            entry="language"
            title={t("settings.language")}
            description={t("settings.interface.languageDescription")}
            query={query}
            changed={isChanged("language")}
            onReset={() => reset("language")}
            control={
              <Select
                value={settings.lang}
                onValueChange={(value) => value && commit({ lang: value })}
              >
                <SelectTrigger className="w-44">
                  <SelectValue>
                    {selected && (
                      <span className="flex min-w-0 items-center gap-2">
                        <ReactCountryFlag svg countryCode={selected.country} />
                        <Hint
                          content={selected.label}
                          variant="text"
                          truncatedOnly
                        >
                          <span className="truncate">{selected.label}</span>
                        </Hint>
                      </span>
                    )}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((item) => (
                    <SelectItem key={item.code} value={item.code}>
                      <span className="flex items-center gap-2">
                        <ReactCountryFlag svg countryCode={item.country} />
                        {item.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
        )}

        {visible("uiScale") && (
          <SettingRow
            entry="uiScale"
            title={t("settings.interface.uiScale")}
            description={t("settings.interface.uiScaleDescription")}
            query={query}
            changed={isChanged("uiScale")}
            onReset={() => reset("uiScale")}
            control={
              <SegmentedControl<string>
                ariaLabel={t("settings.interface.uiScale")}
                value={String(shownScale)}
                onChange={(value) => commit({ uiScale: Number(value) })}
                options={scaleOptions.map((option) => ({
                  value: String(option.value),
                  label: formatUiScale(option.value),
                  disabled: !option.fits,
                }))}
              />
            }
          >
            {isScaleLimited && largestFitting && (
              <p className="mt-1.5 text-xs text-faint">
                {t("settings.interface.uiScaleLimited", {
                  value: formatUiScale(largestFitting.value),
                })}
              </p>
            )}
          </SettingRow>
        )}

        {visible("highContrast") && (
          <SettingRow
            entry="highContrast"
            htmlFor="settings-highContrast"
            title={t("settings.interface.highContrast")}
            description={t("settings.interface.highContrastDescription")}
            query={query}
            changed={isChanged("highContrast")}
            onReset={() => reset("highContrast")}
            control={
              <Switch
                id="settings-highContrast"
                checked={settings.highContrast}
                onCheckedChange={(value) => commit({ highContrast: value })}
              />
            }
          />
        )}
      </SettingsGroup>

      <SettingsGroup title={t("settings.interface.groups.effects")}>
        {visible("motion") && (
          <SettingRow
            entry="motion"
            title={t("settings.interface.motion")}
            description={t("settings.interface.motionDescription")}
            query={query}
            changed={isChanged("motion")}
            onReset={() => reset("motion")}
            control={
              <SegmentedControl<MotionSetting>
                ariaLabel={t("settings.interface.motion")}
                value={settings.motion}
                onChange={(value) => commit({ motion: value })}
                options={MOTION_SETTINGS.map((value) => ({
                  value,
                  label: t(`settings.interface.motionModes.${value}`),
                }))}
              />
            }
          />
        )}

        {visible("seasonalDecor") && (
          <SettingRow
            entry="seasonalDecor"
            htmlFor="settings-seasonal-decor"
            title={t("settings.interface.seasonalDecor")}
            description={t("settings.interface.seasonalDecorDescription", {
              events: seasonalCalendar(i18n.language, t),
            })}
            query={query}
            changed={isChanged("seasonalDecor")}
            onReset={() => reset("seasonalDecor")}
            control={
              <Switch
                id="settings-seasonal-decor"
                checked={settings.seasonalDecor}
                onCheckedChange={(value) => commit({ seasonalDecor: value })}
              />
            }
          />
        )}
      </SettingsGroup>

      <SettingsGroup title={t("settings.interface.groups.soundAndLogs")}>
        {visible("sounds") && (
          <SettingRow
            entry="sounds"
            htmlFor="settings-sounds"
            title={t("settings.sounds")}
            description={t("settings.soundsDescription")}
            query={query}
            changed={isChanged("sounds")}
            onReset={() => reset("sounds")}
            control={
              <Switch
                id="settings-sounds"
                checked={settings.sounds}
                onCheckedChange={(value) => commit({ sounds: value })}
              />
            }
          >
            {settings.sounds && (
              <VolumeSlider
                value={settings.soundVolume}
                label={t("settings.interface.soundVolume")}
                onCommit={(value) => commit({ soundVolume: value })}
              />
            )}
          </SettingRow>
        )}

        {visible("logFontSize") && (
          <SettingRow
            entry="logFontSize"
            title={t("settings.interface.logFontSize")}
            description={t("settings.interface.logFontSizeDescription")}
            query={query}
            changed={isChanged("logFontSize")}
            onReset={() => reset("logFontSize")}
            control={
              <SegmentedControl<string>
                ariaLabel={t("settings.interface.logFontSize")}
                value={String(settings.logFontSize)}
                onChange={(value) => commit({ logFontSize: Number(value) })}
                options={LOG_FONT_SIZES.map((size) => ({
                  value: String(size),
                  label: String(size),
                }))}
              />
            }
          />
        )}
      </SettingsGroup>

      {(visible("gamepad") || visible("bigMode")) && (
        <SettingsGroup title={t("settings.interface.groups.gamepad")}>
          {visible("gamepad") && (
            <SettingRow
              entry="gamepad"
              htmlFor="settings-gamepad"
              title={t("settings.interface.gamepad")}
              description={t("settings.interface.gamepadDescription")}
              query={query}
              changed={isChanged("gamepad")}
              onReset={() => reset("gamepad")}
              control={
                <Switch
                  id="settings-gamepad"
                  checked={settings.gamepad}
                  onCheckedChange={(value) => commit({ gamepad: value })}
                />
              }
            />
          )}

          {visible("bigMode") && (
            <SettingRow
              entry="bigMode"
              title={t("settings.interface.bigMode")}
              description={t("settings.interface.bigModeDescription")}
              query={query}
              changed={isChanged("bigMode")}
              onReset={() => reset("bigMode")}
              control={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openBigMode()}
                >
                  <Maximize2 />
                  {t("bigMode.open")}
                </Button>
              }
            >
              <label className="flex w-fit items-center gap-2.5 text-xs text-muted-foreground">
                <Switch
                  size="sm"
                  checked={settings.bigModeOnStart}
                  onCheckedChange={(value) => commit({ bigModeOnStart: value })}
                />
                {t("settings.interface.bigModeOnStart")}
              </label>
            </SettingRow>
          )}
        </SettingsGroup>
      )}

      {visible("shortcuts") && (
        <>
          {SHORTCUT_GROUPS.map((group) => (
            <SettingsGroup
              key={group.id}
              entry={group.id === "global" ? "shortcuts" : undefined}
              title={t(`settings.interface.shortcutGroups.${group.id}`)}
              hint={
                group.id === "global"
                  ? t("settings.interface.shortcutsHint")
                  : undefined
              }
            >
              {group.items.map((shortcut) => (
                <div
                  key={shortcut.id}
                  className="flex items-center gap-3 px-3.5 py-1.5"
                >
                  <Hint
                    content={t(
                      `settings.interface.shortcuts.${shortcutKey(group.id, shortcut.id)}`,
                    )}
                    variant="text"
                    truncatedOnly
                  >
                    <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                      {t(
                        `settings.interface.shortcuts.${shortcutKey(group.id, shortcut.id)}`,
                      )}
                    </span>
                  </Hint>
                  <Keys combos={shortcut.combos} />
                </div>
              ))}
            </SettingsGroup>
          ))}

          <SettingsGroup title={t("settings.interface.shortcutGroups.voice")}>
            <div className="flex items-center gap-3 px-3.5 py-1.5">
              <span className="min-w-0 flex-1 text-sm text-foreground">
                {t("settings.interface.shortcuts.voice.ptt")}
              </span>
              {settings.voicePtt && settings.voicePttBind ? (
                <Keys combos={[[settings.voicePttBind.label]]} />
              ) : (
                <span className="shrink-0 text-xs text-faint">
                  {t("settings.interface.shortcutVoiceOff")}
                </span>
              )}
            </div>
          </SettingsGroup>
        </>
      )}
    </div>
  );
}
