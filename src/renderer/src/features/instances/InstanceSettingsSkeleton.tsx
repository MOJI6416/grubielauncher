import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Cpu,
  Info,
  Layers,
  MemoryStick,
  MonitorCog,
  type IconComponent,
} from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { GPU_PREFERENCES, supportsGpuPreference } from "@/shared/gpuPreference";
import { supportsGraphicsBackend } from "@/shared/graphicsBackend";
import { OPTIMIZED_GC_FLAGS } from "@/shared/jvmDefaults";
import { isModdedLoader } from "@/shared/loaderCompat";
import type { Loader } from "@/types/Loader";
import type { Version } from "@renderer/classes/Version";
import { Panel } from "@renderer/components/layout/Panel";
import { SegmentedSkeleton } from "@renderer/components/SegmentedSkeleton";
import { getLoaderInfo, LoaderIcon } from "@renderer/components/Loaders";
import { PLATFORM } from "@renderer/utilities/platform";
import { LoaderVersionLine } from "./LoaderVersionLine";

function RowSkeleton({
  title,
  hint,
  control,
  children,
}: {
  title: string;
  hint?: ReactNode;
  control?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="px-4 py-2.5">
      <div className="flex min-h-8 items-center justify-between gap-4">
        <div className="min-w-0">
          <span className="flex min-w-0 items-center gap-2 text-sm leading-none font-medium text-foreground">
            {title}
          </span>
          {typeof hint === "string" ? (
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
              {hint}
            </p>
          ) : (
            hint
          )}
        </div>
        {control && <div className="shrink-0">{control}</div>}
      </div>
      {children && <div className="mt-2.5">{children}</div>}
    </div>
  );
}

function HintLineSkeleton({ className }: { className?: string }) {
  return (
    <span className="mt-0.5 flex h-4 items-center">
      <Skeleton className={cn("h-2.5 rounded", className)} />
    </span>
  );
}

function SwitchSkeleton() {
  return <Skeleton className="h-[1.15rem] w-8 rounded-full" />;
}

function CardSkeleton({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon: IconComponent;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Panel title={title} icon={icon} action={action} className="shrink-0">
      <div className="divide-y divide-border">{children}</div>
    </Panel>
  );
}

function LoaderCardSkeleton({ instance }: { instance?: Version }) {
  const { t } = useTranslation();
  const loader = (instance?.version.loader.name ?? "vanilla") as Loader;

  return (
    <Panel
      title={t("versions.loader")}
      icon={Layers}
      className="shrink-0"
      bodyClassName="flex flex-col"
    >
      <div className="flex min-w-0 items-center gap-3 px-3 py-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2">
          <LoaderIcon loader={loader} className="size-5" />
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {instance ? (
            <LoaderVersionLine
              name={getLoaderInfo(loader).name}
              versionId={instance.version.loader.version?.id}
              minecraftVersion={instance.version.version.id}
            />
          ) : (
            <span className="flex h-5 items-center">
              <Skeleton className="h-3 w-40 rounded" />
            </span>
          )}
          <span className="flex h-4 items-center">
            <Skeleton className="h-2.5 w-28 rounded" />
          </span>
        </div>

        <Skeleton className="h-8 w-24 shrink-0 rounded-lg" />
      </div>
    </Panel>
  );
}

export function InstanceSettingsSkeleton({ instance }: { instance?: Version }) {
  const { t } = useTranslation();
  const conf = instance?.version;
  const factLabels = [
    ...(conf?.modpack ? [t("versions.facts.modpack")] : []),
    t("versions.facts.diskUsage"),
    t("versions.facts.folder"),
    ...(conf?.shareCode ? [t("versions.facts.link")] : []),
  ];

  return (
    <div
      aria-busy
      className="grid h-full min-h-0 grid-cols-2 grid-rows-[minmax(0,1fr)] gap-3"
    >
      <div className="flex min-h-0 flex-col gap-3 overflow-hidden">
        {isModdedLoader(conf?.loader.name) && (
          <LoaderCardSkeleton instance={instance} />
        )}

        <CardSkeleton
          title={t("instanceSettings.groups.performance")}
          icon={MemoryStick}
          action={<Skeleton className="size-7 rounded-lg" />}
        >
          <RowSkeleton
            title={t("settings.memory")}
            control={<Skeleton className="h-7 w-28 rounded-lg" />}
          >
            <div className="flex items-center gap-3">
              <span className="flex h-5 min-w-0 flex-1 items-center">
                <Skeleton className="h-1.5 w-full rounded-full" />
              </span>
              <span className="flex h-5 min-w-16 shrink-0 items-center justify-end">
                <Skeleton className="h-3 w-12 rounded" />
              </span>
              <span className="size-4 shrink-0" />
            </div>
          </RowSkeleton>

          <RowSkeleton
            title={t("settings.optimizedJvm")}
            hint={t("instanceSettings.optimizedHint", {
              flags: OPTIMIZED_GC_FLAGS.length,
            })}
            control={
              <span className="flex items-center gap-3">
                <Skeleton className="size-4 rounded" />
                <SwitchSkeleton />
              </span>
            }
          />

          {PLATFORM === "win32" && (
            <RowSkeleton
              title={t("settings.highPriority")}
              hint={t("instanceSettings.priorityHint")}
              control={<SwitchSkeleton />}
            />
          )}

          {supportsGpuPreference(PLATFORM) && (
            <RowSkeleton
              title={t("launchSettings.gpu.title")}
              control={
                <SegmentedSkeleton
                  items={GPU_PREFERENCES.map((preference) => ({
                    label: t(`launchSettings.gpu.${preference}`),
                  }))}
                />
              }
            />
          )}

          {PLATFORM === "linux" && (
            <RowSkeleton
              title={t("launchSettings.linux.title")}
              hint={<HintLineSkeleton className="w-32" />}
              control={<Skeleton className="h-8 w-28 rounded-lg" />}
            />
          )}
        </CardSkeleton>
      </div>

      <div className="flex min-h-0 flex-col gap-3 overflow-hidden">
        <CardSkeleton
          title={t("instanceSettings.groups.compatibility")}
          icon={Cpu}
        >
          <RowSkeleton
            title={t("instanceSettings.java.title")}
            control={<Skeleton className="h-7 w-48 rounded-lg" />}
          />

          {supportsGraphicsBackend(conf?.version.id) && (
            <RowSkeleton
              title={t("launchSettings.backend.title")}
              hint={<HintLineSkeleton className="w-44" />}
              control={
                <SegmentedSkeleton
                  items={(["game", "opengl", "vulkan"] as const).map(
                    (choice) => ({
                      label: t(`launchSettings.backend.${choice}`),
                    }),
                  )}
                />
              }
            />
          )}

          <RowSkeleton
            title={t("shell.tabs.arguments")}
            control={<Skeleton className="h-8 w-20 rounded-lg" />}
          />
        </CardSkeleton>

        <Panel
          title={t("sharedSettings.title")}
          icon={MonitorCog}
          className="shrink-0"
        >
          <div className="h-[88px]" />
        </Panel>

        <Panel
          title={t("versions.facts.title")}
          icon={Info}
          className="shrink-0"
          bodyClassName="px-4 pb-3"
        >
          <dl className="flex min-w-0 flex-col">
            {factLabels.map((label, index) => (
              <div key={label} className="flex h-8 min-w-0 items-center gap-4">
                <dt className="shrink-0 text-sm text-muted-foreground">
                  {label}
                </dt>
                <span className="flex min-w-0 flex-1 justify-end">
                  <Skeleton
                    className={cn(
                      "h-3 rounded",
                      ["w-24", "w-14", "w-40", "w-16"][index % 4],
                    )}
                  />
                </span>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </div>
  );
}
