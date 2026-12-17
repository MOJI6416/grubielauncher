import { useTranslation } from "react-i18next";
import {
  BarChart3,
  Camera,
  Folder,
  FolderArchive,
  History,
  Info,
  MonitorDown,
  NotebookPen,
  ScanLine,
} from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Panel } from "@renderer/components/layout/Panel";
import { StatGroup } from "@renderer/components/layout/StatGroup";
import { DAY_HEIGHTS } from "./InstanceStatisticsSkeleton";

const CONTINUE_WIDTHS = [
  ["w-2/5", "w-1/3"],
  ["w-1/3", "w-1/4"],
  ["w-1/2", "w-2/5"],
];

const FACT_WIDTHS = ["w-28", "w-20", "w-14", "w-6"];

export const ACTIVITY_DAYS = 30;

export function ContinueRowsSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ul aria-hidden className="flex flex-col">
      {Array.from({ length: rows }, (_, index) => {
        const [title, line] = CONTINUE_WIDTHS[index % CONTINUE_WIDTHS.length];

        return (
          <li key={index} className="flex h-11 min-w-0 items-center gap-3">
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex h-5 items-center">
                <Skeleton className={cn("h-3 rounded", title)} />
              </span>
              <span className="flex h-4 items-center">
                <Skeleton className={cn("h-2.5 rounded", line)} />
              </span>
            </span>
            <Skeleton className="h-8 w-20 shrink-0 rounded-lg" />
          </li>
        );
      })}
    </ul>
  );
}

export function ActivityBodySkeleton() {
  const { t } = useTranslation();
  const value = (
    <Skeleton className="inline-block h-4 w-12 rounded align-middle" />
  );

  return (
    <>
      <StatGroup
        items={[
          { id: "time", label: t("versionStatistics.playTime"), value },
          { id: "launches", label: t("home.stats.launches"), value },
          {
            id: "average",
            label: t("versionStatistics.averageSession"),
            value,
          },
          { id: "crashes", label: t("versionStatistics.crashes"), value },
        ]}
      />
      <div
        aria-hidden
        className="grid min-h-10 flex-1 grid-cols-[repeat(30,minmax(0,1fr))] items-end gap-1"
      >
        {DAY_HEIGHTS.slice(0, ACTIVITY_DAYS).map((height, index) => (
          <Skeleton
            key={index}
            className="block min-h-1 rounded-sm"
            style={{ height: `${Math.max(4, height)}%` }}
          />
        ))}
      </div>
    </>
  );
}

export function NotesLinesSkeleton() {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col gap-2 px-3 py-2.5">
      <Skeleton className="h-2.5 w-2/3 rounded" />
      <Skeleton className="h-2.5 w-5/12 rounded" />
    </div>
  );
}

export function ScreenshotThumbsSkeleton() {
  return [0, 1, 2].map((index) => (
    <Skeleton key={index} className="aspect-video min-w-0 rounded-lg" />
  ));
}

function ActionTilesSkeleton() {
  const { t } = useTranslation();
  const tiles = [
    { id: "folder", icon: Folder, label: t("common.openFolder") },
    { id: "integrity", icon: ScanLine, label: t("versions.checkIntegrity") },
    { id: "export", icon: FolderArchive, label: t("export.btn") },
    { id: "shortcut", icon: MonitorDown, label: t("common.desktopShortcut") },
  ];

  return (
    <div
      className="grid shrink-0 gap-3"
      style={{
        gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))`,
      }}
    >
      {tiles.map(({ id, icon: Icon, label }) => (
        <div
          key={id}
          className="surface-lit flex h-11 min-w-0 items-center gap-2.5 rounded-xl bg-surface-2 px-4 text-sm font-medium text-foreground"
        >
          <Icon className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate">{label}</span>
        </div>
      ))}
    </div>
  );
}

function FactsSkeleton({ modded }: { modded: boolean }) {
  const { t } = useTranslation();
  const labels = [
    ...(modded ? [t("versions.loader")] : []),
    t("versions.facts.java"),
    t("versions.facts.memory"),
    t("shell.tabs.arguments"),
  ];

  return (
    <dl className="flex min-w-0 flex-col">
      {labels.map((label, index) => (
        <div
          key={label}
          className="-mx-2 flex h-8 min-w-0 items-center gap-4 rounded-lg px-2"
        >
          <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
          <span className="flex min-w-0 flex-1 justify-end">
            <Skeleton
              className={cn(
                "h-3 rounded",
                FACT_WIDTHS[(index + (modded ? 0 : 1)) % FACT_WIDTHS.length],
              )}
            />
          </span>
        </div>
      ))}
    </dl>
  );
}

export function InstanceOverviewSkeleton({
  modded = false,
}: {
  modded?: boolean;
}) {
  const { t } = useTranslation();

  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <ActionTilesSkeleton />

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_304px_320px] grid-rows-[auto_minmax(0,1fr)] gap-3">
        <Panel
          title={t("versions.overview.continue")}
          icon={History}
          className="col-start-1 row-start-1"
          bodyClassName="px-4 pb-2"
        >
          <ContinueRowsSkeleton />
        </Panel>
        <Panel
          title={t("versions.facts.title")}
          icon={Info}
          className="col-start-2 row-start-1"
          bodyClassName="px-4 pb-2"
        >
          <FactsSkeleton modded={modded} />
        </Panel>
        <Panel
          title={t("versions.overview.activity", { days: ACTIVITY_DAYS })}
          icon={BarChart3}
          className="col-span-2 col-start-1 row-start-2 min-h-0"
          bodyClassName="flex min-h-0 flex-col gap-3 px-4 pb-4"
        >
          <ActivityBodySkeleton />
        </Panel>

        <div className="col-start-3 row-span-2 row-start-1 flex min-h-0 flex-col gap-3">
          <Panel
            title={t("versions.notes.title")}
            icon={NotebookPen}
            className="min-h-24 flex-1"
            bodyClassName="flex min-h-0 flex-col"
          >
            <div className="relative h-full">
              <NotesLinesSkeleton />
            </div>
          </Panel>
          <Panel
            title={t("versions.screenshots.title")}
            icon={Camera}
            className="shrink-0"
            bodyClassName="grid grid-cols-3 gap-2 px-4 pb-4"
            action={
              <span
                className={cn(
                  buttonVariants({ variant: "ghost", size: "xs" }),
                  "text-muted-foreground",
                )}
              >
                {t("screenshots.feed.showAll")}
              </span>
            }
          >
            <ScreenshotThumbsSkeleton />
          </Panel>
        </div>
      </div>
    </div>
  );
}
