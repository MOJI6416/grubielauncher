import { useTranslation } from "react-i18next";
import { GitCompareArrows, ListTree } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { SectionCard } from "@renderer/features/instances/SectionCard";

const CHANGELOG_WIDTHS = ["w-11/12", "w-3/4", "w-5/6", "w-2/3", "w-4/5"];
const VERSION_WIDTHS = ["w-2/5", "w-1/3", "w-1/2", "w-2/5", "w-1/3", "w-3/5"];

export function ModpackChangelogSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-2 py-1">
      <Skeleton className="h-3 w-2/5 rounded" />
      {CHANGELOG_WIDTHS.map((width, index) => (
        <Skeleton key={index} className={cn("h-2.5 rounded", width)} />
      ))}
    </div>
  );
}

export function ModpackVersionsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div aria-busy className="flex flex-col">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex h-10 w-full items-center gap-2 px-3">
          <span className="flex min-w-0 flex-1 items-center">
            <Skeleton
              className={cn(
                "h-2.5 rounded",
                VERSION_WIDTHS[index % VERSION_WIDTHS.length],
              )}
            />
          </span>
          {index === 0 && <Skeleton className="h-5 w-14 shrink-0 rounded-md" />}
        </div>
      ))}
    </div>
  );
}

function StatRowSkeleton({ label }: { label: string }) {
  return (
    <div className="flex h-8 min-w-0 items-center gap-4">
      <span className="shrink-0 text-sm text-muted-foreground">{label}</span>
      <span className="flex min-w-0 flex-1 justify-end">
        <Skeleton className="h-3 w-16 rounded" />
      </span>
    </div>
  );
}

export function ModpackSkeleton() {
  const { t } = useTranslation();

  return (
    <div
      aria-busy
      className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_306px] grid-rows-[minmax(0,1fr)] gap-3"
    >
      <div className="flex min-h-0 flex-col gap-3">
        <div className="surface-lit shrink-0 rounded-xl bg-surface-2 px-3.5 py-3">
          <div className="flex h-6 min-w-0 items-center gap-2">
            <Skeleton className="h-3.5 w-40 rounded" />
            <Skeleton className="h-5 w-16 shrink-0 rounded-md" />
          </div>
          <div className="mt-1 flex h-4 items-center gap-3">
            <Skeleton className="h-2.5 w-16 rounded" />
            <Skeleton className="h-2.5 w-20 rounded" />
            <Skeleton className="h-2.5 w-24 rounded" />
          </div>
          <div className="mt-2 flex h-4 items-center">
            <Skeleton className="h-2.5 w-1/3 rounded" />
          </div>
        </div>

        <SectionCard
          title={t("modpack.changelog")}
          icon={GitCompareArrows}
          className="min-h-0 flex-1"
          bodyClassName="overflow-hidden px-3.5 py-3"
        >
          <ModpackChangelogSkeleton />
        </SectionCard>
      </div>

      <div className="flex min-h-0 flex-col gap-3">
        <section className="surface-lit shrink-0 rounded-xl bg-surface-2 p-3">
          <div className="flex items-center gap-3">
            <Skeleton className="size-11 shrink-0 rounded-lg" />
            <div className="min-w-0 flex-1">
              <div className="flex h-5 items-center">
                <Skeleton className="h-3 w-3/5 rounded" />
              </div>
              <div className="flex h-4 items-center">
                <Skeleton className="h-2.5 w-16 rounded" />
              </div>
            </div>
            <span className="flex size-8 shrink-0 items-center justify-center">
              <Skeleton className="size-4 rounded" />
            </span>
          </div>

          <div className="mt-2 grid h-8 content-center gap-1.5">
            <Skeleton className="h-2.5 w-11/12 rounded" />
            <Skeleton className="h-2.5 w-3/5 rounded" />
          </div>

          <div className="mt-2 flex min-w-0 flex-col">
            <StatRowSkeleton label={t("modpack.stats.downloads")} />
            <StatRowSkeleton label={t("modpack.stats.versions")} />
            <StatRowSkeleton label={t("modpack.stats.updated")} />
            <StatRowSkeleton label={t("modpack.stats.created")} />
          </div>

          <div className="mt-2.5 flex items-center gap-1">
            <span className="flex h-5 min-w-0 items-center px-1">
              <Skeleton className="h-2.5 w-36 rounded" />
            </span>
            <Skeleton className="ml-auto h-7 w-20 shrink-0 rounded-lg" />
          </div>
        </section>

        <SectionCard
          title={t("modpack.versions")}
          icon={ListTree}
          className="min-h-0 flex-1"
          bodyClassName="overflow-hidden py-1"
          action={<Skeleton className="h-3.5 w-16 rounded" />}
        >
          <ModpackVersionsSkeleton />
        </SectionCard>
      </div>
    </div>
  );
}
