import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import {
  ChevronDown,
  SlidersHorizontal,
  Rocket,
  Terminal,
  Gamepad2,
  Earth,
} from "@/components/icons";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { versionsAtom } from "@renderer/stores/atoms";
import { navigate } from "@renderer/navigation/navigate";
import { Hint } from "@renderer/components/Hint";
import { instanceKey } from "@renderer/features/instances/selectors";
import { countOverrides } from "@/shared/instanceSettings";
import { normalizeWorldBackupKeep } from "@/types/WorldBackup";
import type { TSettings } from "@/types/Settings";
import { SettingRow, SettingsGroup } from "./SettingsPrimitives";
import { MemoryControl } from "./MemoryControl";
import { GameWindowRow } from "./SystemSection";
import { JvmFlagsInfo } from "@renderer/components/JvmFlagsInfo";
import { formatGigabytes } from "./memory";
import { OPTIMIZED_GC_FLAGS } from "@/shared/jvmDefaults";
import { useGameLockReason } from "./gameLock";
import type { SettingsEntryId } from "./catalog";
import { JavaSettingsGroup } from "@renderer/features/java/JavaSettingsGroup";
import { SharedSettingsGroup } from "@renderer/features/sharedSettings/SharedSettingsGroup";
import { PLATFORM } from "@renderer/utilities/platform";
import { supportsGpuPreference } from "@/shared/gpuPreference";
import { useLauncherRuntime } from "@renderer/app/launcherRuntime";
import {
  GpuPreferenceControl,
  LinuxLaunchFields,
  useLinuxLaunchTools,
} from "@renderer/features/launch/LaunchSettingsControls";

const KEEP_OPTIONS = [1, 3, 5, 10, 20];
const OVERRIDES_PREVIEW = 4;

export function GameSection({
  settings,
  commit,
  totalMemoryMb,
  visible,
  query,
  isChanged,
  reset,
}: {
  settings: TSettings;
  commit: (patch: Partial<TSettings>) => void;
  totalMemoryMb: number;
  visible: (id: SettingsEntryId) => boolean;
  query: string;
  isChanged: (id: SettingsEntryId) => boolean;
  reset: (id: SettingsEntryId) => void;
}) {
  const { t } = useTranslation();
  const versions = useAtomValue(versionsAtom);
  const isLinux = PLATFORM === "linux";
  const linuxTools = useLinuxLaunchTools(isLinux);
  const lockedReason = useGameLockReason();
  const gpuLocked = !!useLauncherRuntime()?.portableRoot && PLATFORM === "win32";
  const [showAllOverrides, setShowAllOverrides] = useState(false);

  const overriding = versions.filter(
    (version) => countOverrides(version.version.overrides) > 0,
  );
  const shownOverrides = showAllOverrides
    ? overriding
    : overriding.slice(0, OVERRIDES_PREVIEW);
  const hiddenOverrides = overriding.length - shownOverrides.length;

  return (
    <div className="flex flex-col gap-4">
      <SettingsGroup
        icon={Rocket}
        title={t("settings.game.launchTitle")}
        lockedReason={lockedReason}
      >
        {visible("memory") && (
          <SettingRow
            entry="memory"
            title={t("settings.memory")}
            query={query}
            changed={isChanged("memory")}
            onReset={() => reset("memory")}
          >
            <MemoryControl
              value={settings.xmx}
              totalMemoryMb={totalMemoryMb}
              optimizedJvm={settings.optimizedJvm}
              onChange={(xmx) => commit({ xmx })}
            />
          </SettingRow>
        )}

        {visible("optimizedJvm") && (
          <SettingRow
            entry="optimizedJvm"
            htmlFor="settings-optimized-jvm"
            title={t("settings.optimizedJvm")}
            hint={t("instanceSettings.optimizedHint", {
              flags: OPTIMIZED_GC_FLAGS.length,
            })}
            query={query}
            changed={isChanged("optimizedJvm")}
            onReset={() => reset("optimizedJvm")}
            control={
              <span className="flex items-center gap-3">
                <JvmFlagsInfo />
                <Switch
                  id="settings-optimized-jvm"
                  checked={settings.optimizedJvm}
                  onCheckedChange={(value) => commit({ optimizedJvm: value })}
                />
              </span>
            }
          />
        )}

        {visible("highPriority") && PLATFORM === "win32" && (
          <SettingRow
            entry="highPriority"
            htmlFor="settings-high-priority"
            title={t("settings.highPriority")}
            hint={t("instanceSettings.priorityHint")}
            query={query}
            changed={isChanged("highPriority")}
            onReset={() => reset("highPriority")}
            control={
              <Switch
                id="settings-high-priority"
                checked={settings.highPriority}
                onCheckedChange={(value) => commit({ highPriority: value })}
              />
            }
          />
        )}

        {visible("gpuPreference") && supportsGpuPreference(PLATFORM) && (
          <SettingRow
            entry="gpuPreference"
            title={t("launchSettings.gpu.title")}
            lockedReason={gpuLocked ? t("settings.portable.gpu") : undefined}
            query={query}
            changed={isChanged("gpuPreference")}
            onReset={() => reset("gpuPreference")}
            control={
              <GpuPreferenceControl
                value={settings.gpuPreference}
                onChange={(gpuPreference) => commit({ gpuPreference })}
              />
            }
          />
        )}
      </SettingsGroup>

      {isLinux &&
        (visible("linuxTools") ||
          visible("wrapperCommand") ||
          visible("launchEnv") ||
          visible("launchHooks")) && (
          <SettingsGroup
            icon={Terminal}
            entry="linuxTools wrapperCommand launchEnv launchHooks"
            title={t("launchSettings.linux.title")}
            hint={t("launchSettings.linux.hint")}
            lockedReason={lockedReason}
          >
            <div className="px-4 py-3">
              <LinuxLaunchFields
                idPrefix="settings-linux"
                values={settings}
                tools={linuxTools}
                onChange={(patch) => commit(patch)}
              />
            </div>
          </SettingsGroup>
        )}

      {visible("gameWindow") && (
        <SettingsGroup
          icon={Gamepad2}
          title={t("settings.game.duringGameTitle")}
        >
          <GameWindowRow
            settings={settings}
            commit={commit}
            query={query}
            changed={isChanged("gameWindow")}
            onReset={() => reset("gameWindow")}
          />
        </SettingsGroup>
      )}

      {visible("java") && <JavaSettingsGroup query={query} />}

      {(visible("autoWorldBackup") || visible("worldBackupKeep")) && (
        <SettingsGroup icon={Earth} title={t("settings.game.worldsTitle")}>
          {visible("autoWorldBackup") && (
            <SettingRow
              entry="autoWorldBackup"
              htmlFor="settings-auto-backup"
              title={t("settings.autoWorldBackup")}
              query={query}
              changed={isChanged("autoWorldBackup")}
              onReset={() => reset("autoWorldBackup")}
              control={
                <Switch
                  id="settings-auto-backup"
                  checked={settings.autoWorldBackup}
                  onCheckedChange={(value) => commit({ autoWorldBackup: value })}
                />
              }
            />
          )}

          {visible("worldBackupKeep") && (
            <SettingRow
              entry="worldBackupKeep"
              title={t("settings.worldBackupKeep")}
              hint={t("settings.worldBackupKeepDescription")}
              query={query}
              disabled={!settings.autoWorldBackup}
              changed={isChanged("worldBackupKeep")}
              onReset={() => reset("worldBackupKeep")}
              control={
                <Select
                  value={String(settings.worldBackupKeep)}
                  disabled={!settings.autoWorldBackup}
                  onValueChange={(value) =>
                    commit({ worldBackupKeep: normalizeWorldBackupKeep(value) })
                  }
                >
                  <SelectTrigger size="sm" className="w-20">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KEEP_OPTIONS.map((option) => (
                      <SelectItem key={option} value={String(option)}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
            />
          )}
        </SettingsGroup>
      )}

      {visible("sharedGameSettings") && <SharedSettingsGroup query={query} />}

      {overriding.length > 0 && visible("memory") && (
        <SettingsGroup
          icon={SlidersHorizontal}
          title={t("settings.game.overridesTitle")}
        >
          {shownOverrides.map((version) => (
            <button
              key={instanceKey(version)}
              type="button"
              onClick={() =>
                navigate({
                  name: "instance",
                  id: instanceKey(version),
                  tab: "settings",
                })
              }
              className="flex h-10 w-full items-center gap-2.5 px-4 text-left transition-colors hover:bg-row-hover"
            >
              <SlidersHorizontal className="size-3.5 shrink-0 text-faint" />
              <Hint content={version.version.name} variant="text" truncatedOnly>
                <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                  {version.version.name}
                </span>
              </Hint>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {version.version.overrides?.xmx
                  ? `${formatGigabytes(version.version.overrides.xmx)} ${t("settings.game.gb")}`
                  : t("settings.game.overridesOther")}
              </span>
            </button>
          ))}
          {hiddenOverrides > 0 && (
            <button
              type="button"
              onClick={() => setShowAllOverrides(true)}
              className="flex h-10 w-full items-center gap-2.5 px-4 text-left text-xs text-muted-foreground transition-colors hover:bg-row-hover hover:text-foreground"
            >
              <ChevronDown className="size-3.5 shrink-0 text-faint" />
              {t("settings.game.overridesMore", { count: hiddenOverrides })}
            </button>
          )}
        </SettingsGroup>
      )}
    </div>
  );
}
