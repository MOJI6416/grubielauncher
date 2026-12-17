import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { isModdedLoader } from "@/shared/loaderCompat";
import type { Version } from "@renderer/classes/Version";
import { ArgumentsSkeleton } from "@renderer/components/ArgumentsSkeleton";
import { getLoaderInfo } from "@renderer/components/Loaders";
import type { InstanceTab } from "@renderer/navigation/routes";
import { formatNumber } from "@renderer/utilities/numbers";
import { BisectSkeleton } from "@renderer/features/bisect/BisectSkeleton";
import { ConfigsSkeleton } from "@renderer/features/configs/ConfigsSkeleton";
import {
  resolveDefaultTab,
  visibleTabs,
} from "@renderer/features/layout/layout";
import { useLayout } from "@renderer/features/layout/useLayout";
import { LogsSkeleton } from "@renderer/features/logs/LogsSkeleton";
import { ModpackSkeleton } from "@renderer/features/modpack/ModpackSkeleton";
import { ContentManagerSkeleton } from "@renderer/features/mods/ContentManagerSkeleton";
import { ServerControlSkeleton } from "@renderer/features/servers/ServerControlSkeleton";
import { ServersSkeleton } from "@renderer/features/servers/ServersSkeleton";
import { WorldsSkeleton } from "@renderer/features/worlds/WorldsSkeleton";
import { InstanceCover, useCoverPicture } from "./InstanceCover";
import { InstanceOverviewSkeleton } from "./InstanceOverviewSkeleton";
import { InstanceSettingsSkeleton } from "./InstanceSettingsSkeleton";
import { InstanceStatisticsSkeleton } from "./InstanceStatisticsSkeleton";
import {
  buildInstanceTabs,
  INSTANCE_TAB_CLASS,
  resolveActiveTab,
  type InstanceTabItem,
} from "./instanceTabs";

function MetaDot() {
  return (
    <span aria-hidden className="shrink-0 text-faint">
      ·
    </span>
  );
}

function MetaSkeleton({
  version,
  compact,
}: {
  version?: Version;
  compact: boolean;
}) {
  const { t } = useTranslation();
  const conf = version?.version;
  const loader = getLoaderInfo(conf?.loader.name);
  const modsCount = conf?.loader.mods?.length ?? 0;
  const line = compact ? "h-2 rounded" : "h-2.5 rounded";

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap text-muted-foreground",
        compact ? "h-5 text-xs" : "h-6 text-body",
      )}
    >
      {conf ? (
        <span className="flex shrink-0 items-center gap-1.5">
          <span
            aria-hidden
            className={cn("size-2 shrink-0 rounded-full", loader.dot)}
          />
          {loader.name} {conf.version.id}
        </span>
      ) : (
        <Skeleton className={cn(line, "w-24")} />
      )}
      {modsCount > 0 && (
        <>
          <MetaDot />
          <span className="shrink-0">
            {t("modManager.modsCount", { count: modsCount })}
          </span>
        </>
      )}
      <MetaDot />
      <Skeleton className={cn(line, "w-12 shrink-0")} />
      <MetaDot />
      <Skeleton className={cn(line, "w-24 shrink-0")} />
    </div>
  );
}

function HeaderSkeleton({
  version,
  compact,
}: {
  version?: Version;
  compact: boolean;
}) {
  const image = version?.version.image;
  const picture = useCoverPicture(
    compact ? undefined : image,
    compact ? undefined : version?.versionPath,
  );
  const name = version?.version.name;

  if (compact) {
    return (
      <section className="surface-lit relative flex h-14 shrink-0 items-center gap-3 rounded-xl bg-surface-2 pr-2 pl-2">
        {version ? (
          <InstanceCover
            image={image}
            folder={version.versionPath}
            loader={version.version.loader.name}
            className="size-10 rounded-lg"
            iconClassName="size-5"
            eager
          />
        ) : (
          <Skeleton className="size-10 shrink-0 rounded-lg" />
        )}

        <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
          <h1 className="min-w-0 text-base leading-tight font-semibold text-foreground">
            {name ? (
              <span className="block truncate">{name}</span>
            ) : (
              <span className="flex h-5 items-center">
                <Skeleton className="h-3 w-40 rounded" />
              </span>
            )}
          </h1>
          <div className="flex h-5 min-w-0 items-center gap-3 overflow-hidden text-xs text-muted-foreground">
            <MetaSkeleton version={version} compact />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Skeleton className="size-9 rounded-lg" />
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
      </section>
    );
  }

  return (
    <section className="surface-lit relative flex h-32 shrink-0 overflow-hidden rounded-xl bg-surface-2">
      {picture && (
        <>
          <img
            src={picture}
            alt=""
            aria-hidden
            draggable={false}
            decoding="async"
            className="pointer-events-none absolute inset-0 size-full object-cover select-none"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-surface-2/75"
          />
        </>
      )}

      <div className="relative flex w-full min-w-0 items-end gap-4 px-6 pb-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h1 className="min-w-0 text-3xl leading-tight font-bold text-foreground">
            {name ? (
              <span className="block truncate">{name}</span>
            ) : (
              <span className="flex h-10 items-center">
                <Skeleton className="h-6 w-72 rounded-md" />
              </span>
            )}
          </h1>
          <MetaSkeleton version={version} compact={false} />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Skeleton className="size-11 rounded-lg" />
          <Skeleton className="h-11 w-32 rounded-lg" />
        </div>
      </div>
    </section>
  );
}

function TabRowSkeleton({
  items,
  active,
}: {
  items: InstanceTabItem[];
  active: InstanceTab;
}) {
  const { t } = useTranslation();

  return (
    <div className="mt-2 shrink-0">
      <div className="relative min-w-0">
        <div className="relative flex h-10 min-w-0 shrink-0 items-center gap-6 overflow-x-clip border-b border-border px-1">
          {items.map((item) => (
            <span
              key={item.id}
              className={cn(
                INSTANCE_TAB_CLASS,
                item.id === active
                  ? "text-foreground"
                  : "text-muted-foreground",
              )}
            >
              <span>{t(`shell.tabs.${item.id}`)}</span>
              {item.count !== undefined && item.count > 0 && (
                <span className="text-xs font-normal text-faint tabular-nums">
                  {formatNumber(item.count)}
                </span>
              )}
              {item.id === active && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 -bottom-[0.5px] h-0.5 rounded-full bg-foreground"
                />
              )}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function InstanceArgumentsSkeleton() {
  const { t } = useTranslation();

  return (
    <div aria-busy className="flex h-full min-h-0 flex-col">
      <div className="mb-2 flex h-7 min-w-0 items-center gap-1 px-0.5">
        <span className="-ml-1 flex h-7 shrink-0 items-center gap-1 rounded-md pr-1.5 pl-1 text-sm text-muted-foreground">
          <ChevronLeft className="size-3.5" />
          {t("shell.tabs.settings")}
        </span>
        <ChevronRight aria-hidden className="size-3.5 shrink-0 text-faint" />
        <h3 className="min-w-0 truncate text-sm font-medium text-foreground">
          {t("shell.tabs.arguments")}
        </h3>
      </div>
      <div className="min-h-0 flex-1">
        <ArgumentsSkeleton />
      </div>
    </div>
  );
}

export function InstanceTabSkeleton({
  tab,
  version,
}: {
  tab: InstanceTab;
  version?: Version;
}) {
  switch (tab) {
    case "content":
      return (
        <ContentManagerSkeleton
          canManage={!version?.version.downloadedVersion}
        />
      );
    case "worlds":
      return <WorldsSkeleton />;
    case "servers":
      return <ServersSkeleton />;
    case "server":
      return <ServerControlSkeleton />;
    case "settings":
      return <InstanceSettingsSkeleton instance={version} />;
    case "arguments":
      return <InstanceArgumentsSkeleton />;
    case "modpack":
      return <ModpackSkeleton />;
    case "statistics":
      return <InstanceStatisticsSkeleton />;
    case "configs":
      return <ConfigsSkeleton />;
    case "logs":
      return <LogsSkeleton />;
    case "bisect":
      return <BisectSkeleton />;
    default:
      return (
        <InstanceOverviewSkeleton
          modded={isModdedLoader(version?.version.loader.name)}
        />
      );
  }
}

export function InstanceScreenSkeleton({
  tab,
  version,
}: {
  tab?: InstanceTab;
  version?: Version;
}) {
  const layout = useLayout();
  const conf = version?.version;
  const tabs = buildInstanceTabs({
    contentCount: conf?.loader.mods?.length ?? 0,
    worldCount: 0,
    serverCount: 0,
    hasConfigs: tab === "configs",
    isModded: isModdedLoader(conf?.loader.name),
    hasStatistics: tab === "statistics",
    hasServerManager: !!conf?.version?.serverManager,
    hasOwnServer: tab === "server",
    hasModpack: !!conf?.modpack || tab === "modpack",
    hasBisect: tab === "bisect",
  });
  const defaultTab = resolveDefaultTab(
    tabs.map((item) => item.id),
    layout,
  );
  const requested = tab ?? defaultTab;
  const active = resolveActiveTab(tabs, requested);
  const shown = visibleTabs(tabs, layout, active);
  const body =
    requested === "arguments" && active === "settings" ? "arguments" : active;

  return (
    <section aria-busy className="flex h-full min-h-0 flex-col overflow-hidden">
      <HeaderSkeleton version={version} compact={active !== "overview"} />
      <TabRowSkeleton items={shown} active={active} />
      <div className="min-h-0 flex-1 overflow-hidden pt-4">
        <InstanceTabSkeleton tab={body} version={version} />
      </div>
    </section>
  );
}
