import { ReactNode } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  Cpu,
  Info,
  Languages,
  MemoryStick,
  type IconComponent,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { TITLEBAR_HEIGHT } from "@/shared/titlebar";
import { cn } from "@/lib/utils";
import { settingsAtom } from "@renderer/stores/atoms";
import { AskAgentButton } from "@renderer/features/agent/AskAgentButton";
import { Hint } from "@renderer/components/Hint";
import { KeyValue, type KeyValueItem } from "@renderer/components/layout/KeyValue";
import { Panel } from "@renderer/components/layout/Panel";
import {
  LockedNote,
  SettingRow,
} from "@renderer/features/settings/SettingsPrimitives";
import {
  JAVA_STATUS_TONE,
  JavaPicker,
  javaStatus,
} from "@renderer/features/java/JavaPicker";
import { useJavaRuntimes } from "@renderer/features/java/useJavaRuntimes";
import { useTotalMemoryMb } from "@renderer/features/settings/MemoryControl";
import { InstanceMemoryRow } from "./InstanceMemoryRow";
import { OPTIMIZED_GC_FLAGS } from "@/shared/jvmDefaults";
import { JvmFlagsInfo } from "@renderer/components/JvmFlagsInfo";
import {
  InstanceSettingsOverrides,
  OverridableKey,
  clearOverride,
  instanceGraphicsBackend,
  isOverridden,
  resolveInstanceSettings,
  setOverride,
} from "@/shared/instanceSettings";
import { supportsGpuPreference } from "@/shared/gpuPreference";
import { supportsGraphicsBackend } from "@/shared/graphicsBackend";
import { PLATFORM } from "@renderer/utilities/platform";
import { useLauncherRuntime } from "@renderer/app/launcherRuntime";
import {
  GpuPreferenceControl,
  GraphicsBackendControl,
  LinuxLaunchFields,
  useLinuxLaunchTools,
  type LinuxLaunchValues,
} from "@renderer/features/launch/LaunchSettingsControls";

const LINUX_KEYS = [
  "gameMode",
  "mangoHud",
  "wrapperCommand",
  "launchEnv",
  "preLaunchCommand",
  "postExitCommand",
] as const satisfies readonly (OverridableKey & keyof LinuxLaunchValues)[];

const PERFORMANCE_KEYS: readonly OverridableKey[] = [
  "xmx",
  "optimizedJvm",
  "highPriority",
  "gpuPreference",
  ...LINUX_KEYS,
];

const COMPATIBILITY_KEYS: readonly OverridableKey[] = [
  "java",
  "graphicsBackend",
];

function linuxSummary(
  values: LinuxLaunchValues,
  t: (key: string) => string,
): string {
  const parts = [
    values.gameMode ? "GameMode" : "",
    values.mangoHud ? "MangoHud" : "",
    values.wrapperCommand.trim()
      ? t("launchSettings.linux.summaryWrapper")
      : "",
    values.launchEnv.trim() ? t("launchSettings.linux.summaryEnv") : "",
    values.preLaunchCommand.trim() || values.postExitCommand.trim()
      ? t("launchSettings.linux.summaryHooks")
      : "",
  ].filter(Boolean);
  return parts.length > 0
    ? parts.join(" · ")
    : t("launchSettings.linux.summaryNone");
}

function clearKeys(
  overrides: InstanceSettingsOverrides | undefined,
  keys: readonly OverridableKey[],
): InstanceSettingsOverrides | undefined {
  let next = overrides;
  for (const key of keys) next = clearOverride(next, key);
  return next;
}

function GroupReset({
  overrides,
  keys,
  disabled,
  onChange,
}: {
  overrides: InstanceSettingsOverrides | undefined;
  keys: readonly OverridableKey[];
  disabled?: boolean;
  onChange: (next: InstanceSettingsOverrides | undefined) => void;
}) {
  const { t } = useTranslation();
  if (!keys.some((key) => isOverridden(overrides, key))) return null;

  return (
    <Button
      type="button"
      size="xs"
      variant="ghost"
      disabled={disabled}
      className="text-muted-foreground"
      onClick={() => onChange(clearKeys(overrides, keys))}
    >
      {t("instanceSettings.resetAll")}
    </Button>
  );
}

function SettingsCard({
  title,
  icon,
  action,
  lockedReason,
  children,
}: {
  title: string;
  icon: IconComponent;
  action?: ReactNode;
  lockedReason?: string;
  children: ReactNode;
}) {
  return (
    <Panel title={title} icon={icon} action={action} className="shrink-0">
      {lockedReason && (
        <LockedNote reason={lockedReason} className="px-4 pb-2" />
      )}
      <div className="divide-y divide-border">{children}</div>
    </Panel>
  );
}

export function InstanceSettingsPanel({
  overrides,
  onChange,
  disabled,
  hint,
  requiredJavaMajor,
  minecraftVersion,
  shaderLoader = false,
  loaderCard,
  languageRow,
  sharedCard,
  facts,
  argumentCount,
  onOpenArguments,
}: {
  overrides: InstanceSettingsOverrides | undefined;
  onChange: (next: InstanceSettingsOverrides | undefined) => void;
  disabled?: boolean;
  hint?: string;
  requiredJavaMajor: number;
  minecraftVersion?: string;
  shaderLoader?: boolean;
  loaderCard?: ReactNode;
  languageRow?: ReactNode;
  sharedCard?: ReactNode;
  facts: KeyValueItem[];
  argumentCount: number;
  onOpenArguments: () => void;
}) {
  const { t } = useTranslation();
  const global = useAtomValue(settingsAtom);
  const resolved = resolveInstanceSettings(global, overrides);
  const totalMemoryMb = useTotalMemoryMb();
  const { list: javaList } = useJavaRuntimes();
  const isLinux = PLATFORM === "linux";
  const gpuLocked = !!useLauncherRuntime()?.portableRoot && PLATFORM === "win32";
  const linuxTools = useLinuxLaunchTools(isLinux);
  const linuxOverridden = LINUX_KEYS.some((key) =>
    isOverridden(overrides, key),
  );
  const showGraphics = supportsGraphicsBackend(minecraftVersion);
  const backend = instanceGraphicsBackend(overrides);
  const javaState = javaStatus(overrides?.java, requiredJavaMajor, javaList, t);
  const JavaStatusIcon = javaState?.icon;

  const set = <K extends OverridableKey>(
    key: K,
    value: InstanceSettingsOverrides[K],
  ) => onChange(setOverride(overrides, key, value));

  const reset = (key: OverridableKey) =>
    onChange(clearOverride(overrides, key));

  const patchLinux = (patch: Partial<LinuxLaunchValues>) => {
    let next = overrides;
    for (const [key, value] of Object.entries(patch) as [
      (typeof LINUX_KEYS)[number],
      LinuxLaunchValues[(typeof LINUX_KEYS)[number]],
    ][]) {
      next = setOverride(next, key, value as never);
    }
    onChange(next);
  };

  const rowState = (key: OverridableKey) => ({
    changed: isOverridden(overrides, key),
    onReset: disabled ? undefined : () => reset(key),
  });

  return (
    <div className="grid h-full min-h-0 grid-cols-2 grid-rows-[minmax(0,1fr)] gap-3">
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
        {loaderCard}

        <SettingsCard
          title={t("instanceSettings.groups.performance")}
          icon={MemoryStick}
          lockedReason={hint}
          action={
            <>
              <GroupReset
                overrides={overrides}
                keys={PERFORMANCE_KEYS}
                disabled={disabled}
                onChange={onChange}
              />
              <AskAgentButton
                variant="ghost"
                className="size-7 text-muted-foreground"
                prompt={t("agent.prompts.instanceSettings", {
                  memory: resolved.xmx,
                })}
              />
            </>
          }
        >
          <InstanceMemoryRow
            value={resolved.xmx}
            totalMemoryMb={totalMemoryMb}
            optimizedJvm={resolved.optimizedJvm}
            changed={isOverridden(overrides, "xmx")}
            disabled={disabled}
            onChange={(xmx) => set("xmx", xmx)}
            onReset={() => reset("xmx")}
          />

          <SettingRow
            title={t("settings.optimizedJvm")}
            hint={t("instanceSettings.optimizedHint", {
              flags: OPTIMIZED_GC_FLAGS.length,
            })}
            {...rowState("optimizedJvm")}
            control={
              <span className="flex items-center gap-3">
                <JvmFlagsInfo />
                <Switch
                  aria-label={t("settings.optimizedJvm")}
                  disabled={disabled}
                  checked={resolved.optimizedJvm}
                  onCheckedChange={(checked) => set("optimizedJvm", checked)}
                />
              </span>
            }
          />

          {PLATFORM === "win32" && (
            <SettingRow
              title={t("settings.highPriority")}
              hint={t("instanceSettings.priorityHint")}
              {...rowState("highPriority")}
              control={
                <Switch
                  aria-label={t("settings.highPriority")}
                  disabled={disabled}
                  checked={resolved.highPriority}
                  onCheckedChange={(checked) => set("highPriority", checked)}
                />
              }
            />
          )}

          {supportsGpuPreference(PLATFORM) && (
            <SettingRow
              title={t("launchSettings.gpu.title")}
              lockedReason={gpuLocked ? t("settings.portable.gpu") : undefined}
              {...rowState("gpuPreference")}
              control={
                <GpuPreferenceControl
                  value={resolved.gpuPreference}
                  disabled={disabled || gpuLocked}
                  onChange={(gpuPreference) =>
                    set("gpuPreference", gpuPreference)
                  }
                />
              }
            />
          )}

          {isLinux && (
            <SettingRow
              title={t("launchSettings.linux.title")}
              hint={linuxSummary(resolved, t)}
              changed={linuxOverridden}
              onReset={
                disabled
                  ? undefined
                  : () => onChange(clearKeys(overrides, LINUX_KEYS))
              }
              control={
                <Popover>
                  <PopoverTrigger asChild>
                    <Button type="button" size="sm" variant="outline">
                      {t("launchSettings.linux.configure")}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="end"
                    collisionPadding={{
                      top: TITLEBAR_HEIGHT + 8,
                      right: 8,
                      bottom: 8,
                      left: 8,
                    }}
                    className="max-h-[min(34rem,var(--radix-popover-content-available-height))] w-[26rem] overflow-y-auto p-3"
                  >
                    <LinuxLaunchFields
                      idPrefix="instance-linux"
                      values={resolved}
                      tools={linuxTools}
                      disabled={disabled}
                      onChange={patchLinux}
                      footer={
                        !linuxOverridden ? (
                          <p className="text-xs text-muted-foreground">
                            {t("launchSettings.linux.inheritedHint")}
                          </p>
                        ) : undefined
                      }
                    />
                  </PopoverContent>
                </Popover>
              }
            />
          )}
        </SettingsCard>
      </div>

      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
        <SettingsCard
          title={t("instanceSettings.groups.compatibility")}
          icon={Cpu}
          lockedReason={hint}
          action={
            <GroupReset
              overrides={overrides}
              keys={COMPATIBILITY_KEYS}
              disabled={disabled}
              onChange={onChange}
            />
          }
        >
          <SettingRow
            title={t("instanceSettings.java.title")}
            {...rowState("java")}
            control={
              <span className="flex items-center gap-1">
                {javaState && JavaStatusIcon && (
                  <Hint content={javaState.text}>
                    <span
                      data-slot="java-status"
                      role="img"
                      aria-label={javaState.text}
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center",
                        JAVA_STATUS_TONE[javaState.tone],
                      )}
                    >
                      <JavaStatusIcon className="size-4" />
                    </span>
                  </Hint>
                )}
                <JavaPicker
                  value={overrides?.java}
                  requiredMajor={requiredJavaMajor}
                  disabled={disabled}
                  className="min-w-48"
                  onChange={(java) =>
                    onChange(
                      java
                        ? setOverride(overrides, "java", java)
                        : clearOverride(overrides, "java"),
                    )
                  }
                />
              </span>
            }
          />

          {showGraphics && (
            <SettingRow
              title={t("launchSettings.backend.title")}
              hint={
                shaderLoader
                  ? t("launchSettings.backend.shaders")
                  : backend
                    ? t("launchSettings.backend.forcedHint")
                    : t("launchSettings.backend.gameHint")
              }
              changed={Boolean(backend) && !shaderLoader}
              control={
                <GraphicsBackendControl
                  value={backend}
                  disabled={disabled}
                  forcedByShaders={shaderLoader}
                  onChange={(next) =>
                    onChange(
                      next
                        ? setOverride(overrides, "graphicsBackend", next)
                        : clearOverride(overrides, "graphicsBackend"),
                    )
                  }
                />
              }
            />
          )}

          <SettingRow
            title={t("shell.tabs.arguments")}
            control={
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onOpenArguments}
              >
                {argumentCount > 0 ? t("common.edit") : t("common.add")}
                {argumentCount > 0 && (
                  <span className="text-muted-foreground tabular-nums">
                    {argumentCount}
                  </span>
                )}
              </Button>
            }
          />
        </SettingsCard>

        {languageRow && (
          <Panel
            title={t("instanceSettings.groups.language")}
            icon={Languages}
            className="shrink-0"
          >
            {languageRow}
          </Panel>
        )}

        {sharedCard}

        <Panel
          title={t("versions.facts.title")}
          icon={Info}
          className="shrink-0"
          bodyClassName="px-4 pb-3"
        >
          <KeyValue items={facts} />
        </Panel>
      </div>
    </div>
  );
}
