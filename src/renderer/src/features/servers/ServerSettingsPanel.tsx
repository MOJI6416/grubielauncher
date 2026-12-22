import {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  CircleCheck,
  Coffee,
  Joystick,
  Loader2,
  MemoryStick,
  Network,
  Package,
  RotateCcw,
  Save,
  Shield,
  TriangleAlert,
} from "@/components/icons";
import {
  SAVED_FLASH_MS,
  useRecentFlag,
} from "@renderer/utilities/useRecentFlag";
import { IServerConf, IServerSettings } from "@/types/Server";
import { ILocalProject } from "@/types/ModManager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { registerNavigationBlocker } from "@renderer/navigation/guards";
import { showFailureToast } from "@renderer/utilities/failures";
import {
  DIFFICULTIES,
  GAME_MODES,
  ServerDraft,
  changedFields,
  clampNumber,
  normalizeDraft,
} from "./serverProperties";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { sameJavaOverride } from "@/shared/javaRuntime";
import {
  JAVA_STATUS_TONE,
  JavaPicker,
  javaStatus,
} from "@renderer/features/java/JavaPicker";
import { useJavaRuntimes } from "@renderer/features/java/useJavaRuntimes";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

function Section({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="surface-lit rounded-xl bg-surface-2">
      <header className="flex items-center justify-between gap-3 border-b px-3 py-1.5">
        <span className="flex min-w-0 items-center gap-2">
          <span className="text-muted-foreground [&>svg]:size-4">{icon}</span>
          <Hint content={title} variant="text" truncatedOnly>
            <span className="truncate text-sm font-semibold">{title}</span>
          </Hint>
        </span>
        {action}
      </header>
      <div className="grid gap-2 p-3">{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs transition-colors hover:bg-row-hover">
      <Hint content={label} variant="text" truncatedOnly>
        <span className="min-w-0 truncate">{label}</span>
      </Hint>
      <Switch
        className="shrink-0 scale-90"
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
      />
    </label>
  );
}

function FieldSkeleton({ label }: { label: string }) {
  return (
    <div className="grid min-w-0 gap-1">
      <span className="truncate text-xs text-muted-foreground">{label}</span>
      <Skeleton className="h-8 w-full rounded-lg" />
    </div>
  );
}

function ToggleSkeleton({ label }: { label: string }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs">
      <span className="min-w-0 truncate">{label}</span>
      <Skeleton className="h-[1.15rem] w-8 shrink-0 scale-90 rounded-full" />
    </div>
  );
}

function ServerSettingsSkeleton() {
  const { t } = useTranslation();

  const rules = [
    t("serverSettings.whitelist"),
    t("serverSettings.onlineMode"),
    "PVP",
    t("serverSettings.enableCommandBlock"),
    t("serverSettings.allowFlight"),
    t("serverSettings.forceGamemode"),
    t("serverSettings.spawnAnimals"),
    t("serverSettings.spawnMonsters"),
    t("serverSettings.spawnNPCs"),
    t("serverSettings.allowNether"),
  ];

  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <div className="grid min-h-0 flex-1 grid-cols-3 gap-3 overflow-hidden">
        <div className="grid content-start gap-3">
          <Section
            title={t("settings.memory")}
            icon={<MemoryStick className="size-3.5" />}
            action={<Skeleton className="h-2.5 w-14 rounded" />}
          >
            <div className="flex h-4 items-center">
              <Skeleton className="h-1.5 w-full rounded-full" />
            </div>
            <ToggleSkeleton label={t("versions.aikarFlags")} />
          </Section>

          <Section
            title={t("instanceSettings.java.title")}
            icon={<Coffee className="size-3.5" />}
          >
            <Skeleton className="h-8 w-full rounded-lg" />
            <p className="text-xs text-faint">{t("serverSettings.javaHint")}</p>
          </Section>

          <Section
            title={t("serverSettings.sections.connection")}
            icon={<Network className="size-3.5" />}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2">
              <FieldSkeleton label="IP" />
              <FieldSkeleton label={t("serverSettings.port")} />
            </div>
            <FieldSkeleton label={t("serverSettings.description")} />
          </Section>
        </div>

        <div className="grid content-start gap-3">
          <Section
            title={t("serverSettings.sections.game")}
            icon={<Joystick className="size-3.5" />}
          >
            <div className="grid grid-cols-2 gap-2">
              <FieldSkeleton label={t("serverSettings.gameMode")} />
              <FieldSkeleton label={t("serverSettings.difficulty")} />
              <FieldSkeleton label={t("serverSettings.maxPlayers")} />
              <FieldSkeleton label={t("serverSettings.spawnProtection")} />
            </div>
          </Section>

          <Section
            title={t("serverSettings.resourcePack")}
            icon={<Package className="size-3.5" />}
            action={
              <Skeleton className="h-[1.15rem] w-8 scale-90 rounded-full" />
            }
          >
            <FieldSkeleton label="URL" />
            <FieldSkeleton label={t("serverSettings.requestResourcePack")} />
          </Section>
        </div>

        <div className="grid content-start gap-3">
          <Section
            title={t("serverSettings.sections.rules")}
            icon={<Shield className="size-3.5" />}
          >
            <div className="grid gap-0.5">
              {rules.map((label) => (
                <ToggleSkeleton key={label} label={label} />
              ))}
            </div>
          </Section>
        </div>
      </div>

      <div className="surface-lit flex shrink-0 items-center gap-2 rounded-xl bg-surface-2 px-3 py-2">
        <span className="flex h-4 min-w-0 flex-1 items-center">
          <Skeleton className="h-2.5 w-40 rounded" />
        </span>
        <Skeleton className="h-8 w-24 rounded-lg" />
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>
    </div>
  );
}

export function ServerSettingsPanel({
  serverPath,
  conf,
  resourcePacks,
  runningPort,
  hidden = false,
  onSaved,
  onPendingChange,
}: {
  serverPath: string;
  conf: IServerConf;
  resourcePacks: ILocalProject[];
  runningPort?: number;
  hidden?: boolean;
  onSaved: (conf: IServerConf) => void;
  onPendingChange: (changes: number) => void;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const javaRuntimes = useJavaRuntimes();

  const [baseline, setBaseline] = useState<ServerDraft | null>(null);
  const [draft, setDraft] = useState<ServerDraft | null>(null);
  const [totalMemory, setTotalMemory] = useState(0);
  const [portInUse, setPortInUse] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(0);
  const isSavedShown = useRecentFlag(savedAt, SAVED_FLASH_MS);
  const [readError, setReadError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  const confRef = useRef(conf);
  confRef.current = conf;

  const readFromDisk = useCallback(async (): Promise<ServerDraft | null> => {
    const settings = await api.server.getSettings(
      await api.path.join(serverPath, "server.properties"),
    );
    if (!settings) return null;

    const run = await api.server.runOptions(serverPath);

    return {
      settings,
      memory: run?.memory ?? confRef.current.memory,
      aikarFlags: run?.aikarFlags ?? confRef.current.aikarFlags ?? false,
      java: confRef.current.java,
    };
  }, [serverPath]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const initial = await readFromDisk();
      const total = await api.os.totalmem();
      if (cancelled) return;

      if (!initial) {
        setReadError(true);
        return;
      }

      setReadError(false);
      setBaseline(initial);
      setDraft({ ...initial, settings: { ...initial.settings } });
      setTotalMemory(Math.floor(total / (1024 * 1024)));
    })();

    return () => {
      cancelled = true;
    };
  }, [readFromDisk, reloadToken]);

  const changed = useMemo(
    () => (draft && baseline ? changedFields(draft, baseline) : []),
    [draft, baseline],
  );
  const isDirty = changed.length > 0;
  const pendingCount = changed.length;

  useEffect(() => {
    onPendingChange(pendingCount);
  }, [onPendingChange, pendingCount]);
  const statusText = [
    isDirty
      ? t("serverManager.pendingChanges", { total: changed.length })
      : isSavedShown
        ? t("versions.savedInline")
        : t("serverManager.noChanges"),
    runningPort !== undefined ? t("serverManager.applyAfterRestart") : "",
  ]
    .filter(Boolean)
    .join(" · ");

  useEffect(() => {
    return registerNavigationBlocker("server-settings", () => isDirty);
  }, [isDirty]);

  const port = draft?.settings.serverPort;

  useEffect(() => {
    if (port === undefined) return;

    if (runningPort !== undefined && port === runningPort) {
      setPortInUse(false);
      return;
    }

    let cancelled = false;
    const handle = setTimeout(() => {
      void api.server
        .isPortAvailable(port)
        .then((available) => {
          if (!cancelled) setPortInUse(!available);
        })
        .catch(() => {
          if (!cancelled) setPortInUse(false);
        });
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [port, runningPort]);

  const patch = useCallback((next: Partial<IServerSettings>) => {
    setDraft((prev) =>
      prev ? { ...prev, settings: { ...prev.settings, ...next } } : prev,
    );
  }, []);

  const save = useCallback(async () => {
    if (!draft || !baseline) return;
    countFeature("server.settings");

    const normalized = normalizeDraft(draft);
    setIsSaving(true);

    const failedChannels: string[] = [];
    const failedParts: string[] = [];

    try {
      let memoryWritten = normalized.memory === baseline.memory;
      if (!memoryWritten) {
        memoryWritten = await api.server.editXmx(serverPath, normalized.memory);
        if (!memoryWritten) {
          failedChannels.push("server:editXmx");
          failedParts.push(t("settings.memory"));
        }
      }

      let aikarWritten = normalized.aikarFlags === baseline.aikarFlags;
      if (!aikarWritten) {
        aikarWritten = await api.server.setAikar(
          serverPath,
          normalized.aikarFlags,
        );
        if (!aikarWritten) {
          failedChannels.push("server:setAikar");
          failedParts.push(t("versions.aikarFlags"));
        }
      }

      let nextJava = baseline.java;
      if (!sameJavaOverride(normalized.java, baseline.java)) {
        const prepared = await api.java.ensure(
          conf.javaMajorVersion,
          normalized.java ?? null,
        );
        if (prepared.ok) {
          nextJava = normalized.java;
        } else {
          failedChannels.push("java:ensure");
          failedParts.push(t("instanceSettings.java.title"));
        }
      }

      if (
        !(await api.server.updateProperties(
          await api.path.join(serverPath, "server.properties"),
          normalized.settings,
        ))
      ) {
        failedChannels.push("server:updateProperties");
        failedParts.push(t("serverManager.partProperties"));
      }

      const applied = await readFromDisk();

      const nextConf: IServerConf = {
        ...conf,
        memory:
          applied?.memory ??
          (memoryWritten ? normalized.memory : baseline.memory),
        aikarFlags:
          applied?.aikarFlags ??
          (aikarWritten ? normalized.aikarFlags : baseline.aikarFlags),
        java: nextJava,
      };
      if (!nextConf.java) delete nextConf.java;

      if (
        nextConf.memory !== conf.memory ||
        nextConf.aikarFlags !== (conf.aikarFlags ?? false) ||
        !sameJavaOverride(nextConf.java, conf.java)
      ) {
        if (
          await api.fs.writeJSON(
            await api.path.join(serverPath, "conf.json"),
            nextConf,
          )
        ) {
          onSaved(nextConf);
        } else {
          failedChannels.push("fs:writeJSON");
          failedParts.push(t("serverManager.partRecord"));
        }
      }

      const truth: ServerDraft = {
        ...(applied ?? {
          settings: normalized.settings,
          memory: nextConf.memory,
          aikarFlags: nextConf.aikarFlags === true,
        }),
        java: nextConf.java,
      };

      setBaseline(truth);
      if (!failedParts.length) {
        setDraft({ ...truth, settings: { ...truth.settings } });
        setSavedAt(Date.now());
        return;
      }

      showFailureToast(t("serverManager.savePartial"), undefined, {
        channels: failedChannels,
        subject: failedParts.join(", "),
        fallbackDescription: t("serverManager.savePartialHint"),
        details: t("serverManager.savePartialDetails"),
      });
    } finally {
      setIsSaving(false);
    }
  }, [draft, baseline, conf, serverPath, onSaved, readFromDisk, t]);

  if (readError) {
    return (
      <Empty className="h-full rounded-xl bg-surface-2">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TriangleAlert />
          </EmptyMedia>
          <EmptyTitle>{t("serverManager.settingsUnreadable")}</EmptyTitle>
          <EmptyDescription>
            {t("serverManager.settingsUnreadableHint")}
          </EmptyDescription>
        </EmptyHeader>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setReadError(false);
            setReloadToken((value) => value + 1);
          }}
        >
          <RotateCcw className="size-3.5" />
          {t("common.retry")}
        </Button>
      </Empty>
    );
  }

  if (!draft || !baseline) {
    return <ServerSettingsSkeleton />;
  }

  const settings = draft.settings;
  const maxMemory = Math.max(2048, totalMemory - 1024);
  const javaState = javaStatus(
    draft.java,
    conf.javaMajorVersion,
    javaRuntimes.list,
    t,
  );
  const JavaStateIcon = javaState?.icon;

  const rules: [string, keyof IServerSettings][] = [
    [t("serverSettings.whitelist"), "whitelist"],
    [t("serverSettings.onlineMode"), "onlineMode"],
    ["PVP", "pvp"],
    [t("serverSettings.enableCommandBlock"), "enableCommandBlock"],
    [t("serverSettings.allowFlight"), "allowFlight"],
    [t("serverSettings.forceGamemode"), "forceGamemode"],
    [t("serverSettings.spawnAnimals"), "spawnAnimals"],
    [t("serverSettings.spawnMonsters"), "spawnMonsters"],
    [t("serverSettings.spawnNPCs"), "spawnNpcs"],
    [t("serverSettings.allowNether"), "allowNether"],
  ];

  return (
    <div
      className={cn("flex h-full min-h-0 flex-col gap-3", hidden && "hidden")}
    >
      <div className="grid min-h-0 flex-1 grid-cols-3 gap-3 overflow-y-auto">
        <div className="grid content-start gap-3">
          <Section
            title={t("settings.memory")}
            icon={<MemoryStick className="size-3.5" />}
            action={
              <span className="text-xs tabular-nums">
                {draft.memory} {t("settings.mb")}
              </span>
            }
          >
            <Slider
              step={512}
              min={1024}
              max={maxMemory}
              value={[Math.min(draft.memory, maxMemory)]}
              onValueChange={([value]) =>
                typeof value === "number" &&
                setDraft((prev) => (prev ? { ...prev, memory: value } : prev))
              }
            />
            <Toggle
              label={t("versions.aikarFlags")}
              checked={draft.aikarFlags}
              onChange={(value) =>
                setDraft((prev) =>
                  prev ? { ...prev, aikarFlags: value } : prev,
                )
              }
            />
          </Section>

          <Section
            title={t("instanceSettings.java.title")}
            icon={<Coffee className="size-3.5" />}
          >
            <JavaPicker
              value={draft.java}
              requiredMajor={conf.javaMajorVersion}
              className="h-8 w-full"
              onChange={(java) =>
                setDraft((prev) => (prev ? { ...prev, java } : prev))
              }
            />
            {javaState && JavaStateIcon ? (
              <p
                className={cn(
                  "flex items-start gap-1.5 text-xs leading-snug",
                  JAVA_STATUS_TONE[javaState.tone],
                )}
              >
                <JavaStateIcon className="mt-px size-3 shrink-0" />
                {javaState.text}
              </p>
            ) : (
              <p className="text-xs text-faint">
                {t("serverSettings.javaHint")}
              </p>
            )}
          </Section>

          <Section
            title={t("serverSettings.sections.connection")}
            icon={<Network className="size-3.5" />}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2">
              <Field label="IP">
                <Input
                  className={cn(
                    "h-8 text-xs",
                    redact.active && "streamer-mask",
                  )}
                  value={settings.serverIp}
                  placeholder="0.0.0.0"
                  onChange={(event) =>
                    patch({ serverIp: event.currentTarget.value })
                  }
                />
              </Field>
              <Field label={t("serverSettings.port")}>
                <Input
                  type="number"
                  min={1}
                  max={65535}
                  className="h-8 text-xs"
                  value={settings.serverPort}
                  onChange={(event) =>
                    patch({
                      serverPort: clampNumber(
                        Number(event.currentTarget.value),
                        1,
                        65535,
                      ),
                    })
                  }
                />
              </Field>
            </div>
            {portInUse && (
              <p className="text-xs text-warning">
                {t("serverSettings.portInUse", { port: settings.serverPort })}
              </p>
            )}
            <Field label={t("serverSettings.description")}>
              <Input
                className="h-8 text-xs"
                value={settings.motd}
                onChange={(event) => patch({ motd: event.currentTarget.value })}
              />
            </Field>
          </Section>
        </div>

        <div className="grid content-start gap-3">
          <Section
            title={t("serverSettings.sections.game")}
            icon={<Joystick className="size-3.5" />}
          >
            <div className="grid grid-cols-2 gap-2">
              <Field label={t("serverSettings.gameMode")}>
                <Select
                  value={settings.gameMode}
                  onValueChange={(value) => patch({ gameMode: value })}
                >
                  <SelectTrigger size="sm" className="h-8 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GAME_MODES.map((mode, index) => (
                      <SelectItem key={mode} value={mode}>
                        {t(`serverSettings.gameModes.${index}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label={t("serverSettings.difficulty")}>
                <Select
                  value={settings.difficulty}
                  onValueChange={(value) => patch({ difficulty: value })}
                >
                  <SelectTrigger size="sm" className="h-8 w-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DIFFICULTIES.map((value, index) => (
                      <SelectItem key={value} value={value}>
                        {t(`serverSettings.difficulties.${index}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label={t("serverSettings.maxPlayers")}>
                <Input
                  type="number"
                  min={1}
                  className="h-8 text-xs"
                  value={settings.maxPlayers}
                  onChange={(event) =>
                    patch({
                      maxPlayers: clampNumber(
                        Number(event.currentTarget.value),
                        1,
                        2000,
                      ),
                    })
                  }
                />
              </Field>

              <Field label={t("serverSettings.spawnProtection")}>
                <Input
                  type="number"
                  min={0}
                  className="h-8 text-xs"
                  value={settings.spawnProtection}
                  onChange={(event) =>
                    patch({
                      spawnProtection: clampNumber(
                        Number(event.currentTarget.value),
                        0,
                        29999984,
                      ),
                    })
                  }
                />
              </Field>
            </div>
          </Section>

          <Section
            title={t("serverSettings.resourcePack")}
            icon={<Package className="size-3.5" />}
            action={
              <Switch
                className="scale-90"
                checked={settings.requireResourcePack}
                onCheckedChange={(value) =>
                  patch({ requireResourcePack: value === true })
                }
              />
            }
          >
            {resourcePacks.length > 0 && (
              <Field label={t("serverSettings.fromInstance")}>
                <Select
                  disabled={!settings.requireResourcePack}
                  value={settings.resourcePack || undefined}
                  onValueChange={(value) => patch({ resourcePack: value })}
                >
                  <SelectTrigger size="sm" className="h-8 w-full text-xs">
                    <SelectValue placeholder={t("common.select")} />
                  </SelectTrigger>
                  <SelectContent>
                    {resourcePacks.map((pack, index) => {
                      const url = pack.version?.files[0].url;
                      return (
                        <SelectItem
                          key={url || index}
                          value={url || String(index)}
                        >
                          {pack.title}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </Field>
            )}

            <Field label="URL">
              <Input
                className="h-8 text-xs"
                disabled={!settings.requireResourcePack}
                value={settings.resourcePack}
                onChange={(event) =>
                  patch({ resourcePack: event.currentTarget.value })
                }
              />
            </Field>

            <Field label={t("serverSettings.requestResourcePack")}>
              <Input
                className="h-8 text-xs"
                disabled={!settings.requireResourcePack}
                value={settings.resourcePackPrompt}
                onChange={(event) =>
                  patch({ resourcePackPrompt: event.currentTarget.value })
                }
              />
            </Field>
          </Section>
        </div>

        <div className="grid content-start gap-3">
          <Section
            title={t("serverSettings.sections.rules")}
            icon={<Shield className="size-3.5" />}
          >
            <div className="grid gap-0.5">
              {rules.map(([label, key]) => (
                <Toggle
                  key={key}
                  label={label}
                  checked={settings[key] === true}
                  onChange={(value) =>
                    patch({ [key]: value } as Partial<IServerSettings>)
                  }
                />
              ))}
            </div>
          </Section>
        </div>
      </div>

      <div className="surface-lit flex shrink-0 items-center gap-2 rounded-xl bg-surface-2 px-3 py-2">
        <Hint content={statusText} variant="text" truncatedOnly>
          <span
            role="status"
            className={cn(
              "min-w-0 flex-1 truncate text-xs",
              isDirty ? "text-warning" : "text-muted-foreground",
            )}
          >
            {isDirty ? (
              t("serverManager.pendingChanges", { total: changed.length })
            ) : isSavedShown ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <CircleCheck className="size-3.5 text-success" />
                {t("versions.savedInline")}
              </span>
            ) : (
              t("serverManager.noChanges")
            )}
            {runningPort !== undefined && (
              <span className="text-faint">
                {" · "}
                {t("serverManager.applyAfterRestart")}
              </span>
            )}
          </span>
        </Hint>

        <Button
          variant="ghost"
          size="sm"
          disabled={!isDirty || isSaving}
          onClick={() =>
            setDraft({ ...baseline, settings: { ...baseline.settings } })
          }
        >
          <RotateCcw className="size-3.5" />
          {t("common.reset")}
        </Button>

        <Button
          variant="secondary"
          size="sm"
          disabled={!isDirty || isSaving}
          onClick={() => void save()}
        >
          {isSaving ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Save className="size-3.5" />
          )}
          {t("serverManager.apply")}
        </Button>
      </div>
    </div>
  );
}
