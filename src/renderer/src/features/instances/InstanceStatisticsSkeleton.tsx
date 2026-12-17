import { useTranslation } from "react-i18next";
import {
  Activity,
  CalendarClock,
  CalendarDays,
  Clock,
  Flame,
  Rocket,
  Server,
  ShieldCheck,
  Timer,
  TrendingUp,
  Users,
} from "@/components/icons";
import type { IconComponent } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { SegmentedSkeleton } from "@renderer/components/SegmentedSkeleton";
import { Panel } from "./statisticsParts";

export const DAY_HEIGHTS = [
  8, 22, 3, 3, 46, 30, 64, 12, 3, 38, 52, 18, 3, 3, 70, 44, 26, 3, 58, 34, 14,
  3, 48, 82, 40, 3, 20, 56, 36, 62,
];
const HOUR_HEIGHTS = [
  6, 3, 3, 3, 3, 3, 3, 8, 14, 20, 26, 22, 30, 34, 40, 52, 60, 72, 86, 78, 64,
  46, 28, 12,
];
const BUCKET_WIDTHS = ["w-3/5", "w-2/5", "w-1/2"];
const SESSION_WIDTHS = ["w-2/5", "w-3/5", "w-1/3", "w-1/2", "w-2/5"];

function BucketsSkeleton() {
  return (
    <div className="flex flex-col gap-2 p-3">
      {BUCKET_WIDTHS.map((width, index) => (
        <div key={index} className="flex h-4 min-w-0 items-center gap-2.5">
          <span className="flex min-w-0 flex-1 items-center">
            <Skeleton className={cn("h-2.5 rounded", width)} />
          </span>
          <Skeleton className="h-1.5 w-10 shrink-0 rounded-full" />
          <Skeleton className="h-2.5 w-10 shrink-0 rounded" />
        </div>
      ))}
    </div>
  );
}

export function BarsSkeleton({
  heights,
  className,
}: {
  heights: number[];
  className?: string;
}) {
  return (
    <div className={cn("flex h-full items-end px-3 pt-3 pb-2", className)}>
      {heights.map((height, index) => (
        <Skeleton
          key={index}
          className="min-h-[3px] min-w-0 flex-1 rounded-sm"
          style={{ height: `${height}%` }}
        />
      ))}
    </div>
  );
}

export function StatTilesSkeleton({
  items,
}: {
  items: { icon: IconComponent; label: string }[];
}) {
  return (
    <div className="grid shrink-0 grid-cols-6 gap-3">
      {items.map(({ icon: Icon, label }) => (
        <div
          key={label}
          className="surface-lit flex min-w-0 flex-col justify-between gap-1 rounded-xl bg-surface-2 px-3 py-2"
        >
          <div className="flex min-w-0 items-start gap-1.5 text-xs leading-4 text-muted-foreground">
            <Icon className="size-4 shrink-0" />
            <span className="line-clamp-2 min-w-0 break-words">{label}</span>
          </div>
          <div className="flex h-6 min-w-0 items-center">
            <Skeleton className="h-3.5 w-16 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function InstanceStatisticsSkeleton({
  withPlayers = false,
}: {
  withPlayers?: boolean;
}) {
  const { t } = useTranslation();

  const tiles = [
    { icon: Clock, label: t("versionStatistics.playTime") },
    { icon: Rocket, label: t("home.stats.launches") },
    { icon: Timer, label: t("versionStatistics.averageSession") },
    { icon: TrendingUp, label: t("home.stats.longestSession") },
    { icon: ShieldCheck, label: t("versionStatistics.cleanRate") },
    { icon: Flame, label: t("versionStatistics.streak") },
  ];

  const journal = [
    t("versionStatistics.firstLaunch"),
    t("versionStatistics.lastLaunch"),
    t("versionStatistics.crashes"),
  ];

  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 items-center gap-2">
        <SegmentedSkeleton
          items={[
            { label: t("versionStatistics.resources.viewGame") },
            { label: t("versionStatistics.resources.viewResources") },
            ...(withPlayers
              ? [{ label: t("packAuthor.analytics.viewPlayers") }]
              : []),
          ]}
        />
      </div>

      <StatTilesSkeleton items={tiles} />

      <div className="grid min-h-[110px] flex-1 grid-cols-[minmax(0,1fr)_340px] grid-rows-[minmax(0,1fr)] gap-3">
        <Panel
          title={t("versionStatistics.dailyPlaytime")}
          icon={CalendarDays}
          hint={t("versionStatistics.lastDays", { days: DAY_HEIGHTS.length })}
        >
          <BarsSkeleton heights={DAY_HEIGHTS} className="gap-[3px]" />
        </Panel>

        <Panel
          title={t("versionStatistics.byHour")}
          icon={Clock}
          hint={<Skeleton className="h-2.5 w-16 rounded" />}
        >
          <BarsSkeleton heights={HOUR_HEIGHTS} className="gap-[2px]" />
        </Panel>
      </div>

      <div className="grid shrink-0 grid-cols-4 items-start gap-3">
        <Panel
          title={t("versionStatistics.journal")}
          icon={CalendarClock}
          className="max-h-[200px]"
          bodyClassName="overflow-hidden"
        >
          <div className="flex min-w-0 flex-col px-4 pb-3">
            {journal.map((label) => (
              <div key={label} className="flex h-8 min-w-0 items-center gap-4">
                <span className="shrink-0 text-sm text-muted-foreground">
                  {label}
                </span>
                <span className="flex min-w-0 flex-1 justify-end">
                  <Skeleton className="h-3 w-16 rounded" />
                </span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title={t("versionStatistics.byServer")}
          icon={Server}
          className="max-h-[200px]"
        >
          <BucketsSkeleton />
        </Panel>

        <Panel
          title={t("versionStatistics.byAccount")}
          icon={Users}
          className="max-h-[200px]"
        >
          <BucketsSkeleton />
        </Panel>

        <Panel
          title={t("versionStatistics.recentSessions")}
          icon={Activity}
          className="max-h-[200px]"
          bodyClassName="overflow-hidden py-1"
        >
          {SESSION_WIDTHS.map((width, index) => (
            <div key={index} className="flex items-center gap-2 px-3 py-1">
              <span className="size-1.5 shrink-0 rounded-full bg-surface-3" />
              <span className="flex h-4 min-w-0 flex-1 items-center">
                <Skeleton className={cn("h-2.5 rounded", width)} />
              </span>
              <Skeleton className="h-2.5 w-12 shrink-0 rounded" />
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
}
