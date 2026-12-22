import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import {
  ChevronRight,
  Headphones,
  Joystick,
  Keyboard,
  List,
  Maximize2,
  MessageSquare,
  Monitor,
  ScrollText,
  Search,
  type IconComponent,
} from "@/components/icons";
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
import { CountryFlag } from "@renderer/components/CountryFlag";
import { Hint } from "@renderer/components/Hint";
import type { SettingsEntryId } from "./catalog";
import {
  SHORTCUT_GROUPS,
  shortcutKey,
  type ShortcutGroupId,
} from "./shortcuts";
import { previewSound } from "@renderer/utilities/sounds";
import { openBigMode } from "@renderer/features/bigMode/bigModeStore";
import { openSubView } from "./subView";
import { countFeature } from "@renderer/features/usage/usage";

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

function Keys({ combos }: { combos: string[][] }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {combos.map((combo, index) => (
        <span key={index} className="flex items-center gap-1">
          {index > 0 && <span className="px-0.5 text-faint">/</span>}
          {combo.map((key) => (
            <kbd
              key={key}
              className="min-w-6 rounded-lg bg-surface-3 px-1.5 py-0.5 text-center text-xs text-muted-foreground"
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
      <span className="w-9 shrink-0 text-right text-xs tabular-nums text-foreground">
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
  const { t } = useTranslation();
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
      <SettingsGroup icon={Monitor} title={t("settings.sections.interface")}>
        {visible("language") && (
          <SettingRow
            entry="language"
            title={t("settings.language")}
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
                        <CountryFlag country={selected.country} />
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
                        <CountryFlag country={item.country} />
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
            hint={t("settings.interface.uiScaleDescription")}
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

        {visible("motion") && (
          <SettingRow
            entry="motion"
            title={t("settings.interface.motion")}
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

        {visible("ambientTint") && (
          <SettingRow
            entry="ambientTint"
            htmlFor="settings-ambient-tint"
            title={t("settings.interface.ambientTint")}
            query={query}
            changed={isChanged("ambientTint")}
            onReset={() => reset("ambientTint")}
            control={
              <Switch
                id="settings-ambient-tint"
                checked={settings.ambientTint}
                onCheckedChange={(value) => commit({ ambientTint: value })}
              />
            }
          />
        )}

        {visible("backgroundGrain") && (
          <SettingRow
            entry="backgroundGrain"
            htmlFor="settings-background-grain"
            title={t("settings.interface.backgroundGrain")}
            query={query}
            changed={isChanged("backgroundGrain")}
            onReset={() => reset("backgroundGrain")}
            control={
              <Switch
                id="settings-background-grain"
                checked={settings.backgroundGrain}
                onCheckedChange={(value) => commit({ backgroundGrain: value })}
              />
            }
          />
        )}

        {visible("seasonalDecor") && (
          <SettingRow
            entry="seasonalDecor"
            htmlFor="settings-seasonal-decor"
            title={t("settings.interface.seasonalDecor")}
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

        {visible("mascot") && (
          <SettingRow
            entry="mascot"
            htmlFor="settings-mascot"
            title={t("settings.interface.mascot")}
            query={query}
            changed={isChanged("mascot")}
            onReset={() => reset("mascot")}
            control={
              <Switch
                id="settings-mascot"
                checked={settings.mascot}
                onCheckedChange={(value) => commit({ mascot: value })}
              />
            }
          />
        )}

        {visible("sounds") && (
          <SettingRow
            entry="sounds"
            htmlFor="settings-sounds"
            title={t("settings.sounds")}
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

        {visible("shortcuts") && (
          <SettingRow
            entry="shortcuts"
            title={t("settings.index.shortcuts.title")}
            query={query}
            control={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  countFeature("settings.shortcuts");
                  openSubView("appearance", "shortcuts");
                }}
              >
                {t("settings.about.openLink")}
                <ChevronRight className="text-faint" />
              </Button>
            }
          />
        )}
      </SettingsGroup>

      {(visible("gamepad") || visible("bigMode")) && (
        <SettingsGroup
          icon={Joystick}
          title={t("settings.interface.groups.gamepad")}
        >
          {visible("gamepad") && (
            <SettingRow
              entry="gamepad"
              htmlFor="settings-gamepad"
              title={t("settings.interface.gamepad")}
              hint={t("settings.interface.gamepadDescription")}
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
              query={query}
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
            />
          )}

          {visible("bigMode") && (
            <SettingRow
              entry="bigMode"
              htmlFor="settings-big-mode-start"
              title={t("settings.interface.bigModeOnStart")}
              query={query}
              changed={isChanged("bigMode")}
              onReset={() => reset("bigMode")}
              control={
                <Switch
                  id="settings-big-mode-start"
                  checked={settings.bigModeOnStart}
                  onCheckedChange={(value) => commit({ bigModeOnStart: value })}
                />
              }
            />
          )}
        </SettingsGroup>
      )}
    </div>
  );
}

const SHORTCUT_GROUP_ICON: Record<ShortcutGroupId, IconComponent> = {
  global: Keyboard,
  palette: Search,
  lists: List,
  logs: ScrollText,
  chat: MessageSquare,
  gamepad: Joystick,
};

export function ShortcutsView({ settings }: { settings: TSettings }) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-4">
      {SHORTCUT_GROUPS.map((group) => (
        <SettingsGroup
          key={group.id}
          icon={SHORTCUT_GROUP_ICON[group.id]}
          title={t(`settings.interface.shortcutGroups.${group.id}`)}
        >
          {group.items.map((shortcut) => (
            <ShortcutLine
              key={shortcut.id}
              label={t(
                `settings.interface.shortcuts.${shortcutKey(group.id, shortcut.id)}`,
              )}
            >
              <Keys combos={shortcut.combos} />
            </ShortcutLine>
          ))}
        </SettingsGroup>
      ))}

      <SettingsGroup
        icon={Headphones}
        title={t("settings.interface.shortcutGroups.voice")}
      >
        <ShortcutLine label={t("settings.interface.shortcuts.voice.ptt")}>
          {settings.voicePtt && settings.voicePttBind ? (
            <Keys combos={[[settings.voicePttBind.label]]} />
          ) : (
            <span className="shrink-0 text-xs text-faint">
              {t("settings.interface.shortcutVoiceOff")}
            </span>
          )}
        </ShortcutLine>
      </SettingsGroup>
    </div>
  );
}

function ShortcutLine({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex h-10 items-center gap-3 px-4">
      <Hint content={label} variant="text" truncatedOnly>
        <span className="min-w-0 flex-1 truncate text-sm text-foreground">
          {label}
        </span>
      </Hint>
      {children}
    </div>
  );
}
