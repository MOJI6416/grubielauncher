import { useTranslation } from "react-i18next";
import { Server as ServerIcon } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ContentProviderIcon } from "@renderer/components/ContentProviderIcon";
import { SegmentedSkeleton } from "@renderer/components/SegmentedSkeleton";

const NAME_WIDTHS = ["w-2/5", "w-1/3", "w-1/2", "w-1/4", "w-2/5"];
const ADDRESS_WIDTHS = ["w-1/4", "w-1/3", "w-1/5", "w-1/4", "w-1/3"];

function DetailRowSkeleton({
  label,
  valueClassName,
}: {
  label: string;
  valueClassName: string;
}) {
  return (
    <div className="flex h-8 min-w-0 items-center justify-between gap-4">
      <span className="min-w-0 truncate text-sm text-muted-foreground">
        {label}
      </span>
      <Skeleton className={cn("shrink-0", valueClassName)} />
    </div>
  );
}

function ServerDetailsSkeleton() {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-start gap-3 px-4 pt-3 pb-3">
        <Skeleton className="size-12 shrink-0 rounded-lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
          <div className="flex h-6 items-center">
            <Skeleton className="h-3.5 w-3/5 rounded" />
          </div>
          <div className="flex h-4 items-center">
            <Skeleton className="h-2.5 w-2/5 rounded" />
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 pb-3">
        <div className="grid h-8 content-center gap-1.5">
          <Skeleton className="h-2.5 w-11/12 rounded" />
          <Skeleton className="h-2.5 w-2/3 rounded" />
        </div>

        <div className="flex min-w-0 flex-col">
          <DetailRowSkeleton
            label={t("servers.players")}
            valueClassName="h-3 w-14 rounded"
          />
          <DetailRowSkeleton
            label={t("servers.latency")}
            valueClassName="h-3 w-12 rounded"
          />
          <DetailRowSkeleton
            label={t("servers.version")}
            valueClassName="h-3 w-20 rounded"
          />
          <DetailRowSkeleton
            label={t("servers.resources")}
            valueClassName="h-8 w-32 rounded-lg"
          />
        </div>
      </div>

      <footer className="flex shrink-0 items-center gap-2 px-4 pb-3">
        <Skeleton className="h-9 min-w-0 flex-1 rounded-lg" />
        <Skeleton className="size-9 shrink-0 rounded-lg" />
      </footer>
    </div>
  );
}

export function ServersSkeleton({ rows = 5 }: { rows?: number }) {
  const { t } = useTranslation();

  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex h-9 min-w-0 shrink-0 items-center gap-2">
        <SegmentedSkeleton
          items={[
            {
              label: t("servers.discover.mine"),
              icon: <ServerIcon className="size-4" />,
              count: true,
            },
            {
              label: "Modrinth",
              icon: (
                <ContentProviderIcon provider="modrinth" className="size-4" />
              ),
            },
          ]}
        />
        <Skeleton className="h-9 w-full max-w-90 min-w-36 flex-1 rounded-lg" />
        <Skeleton className="h-9 w-28 shrink-0 rounded-lg" />
        <span className="ml-auto" />
        <Skeleton className="h-3 w-20 shrink-0 rounded" />
        <Skeleton className="size-9 shrink-0 rounded-lg" />
        <Skeleton className="h-9 w-28 shrink-0 rounded-lg" />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_21rem] gap-4">
        <div className="surface-lit h-full min-h-0 overflow-hidden rounded-xl bg-surface-2">
          <div className="flex flex-col gap-0.5 p-1.5">
            {Array.from({ length: rows }, (_, index) => (
              <div
                key={index}
                className={cn(
                  "flex h-13 min-w-0 items-center gap-3 rounded-lg pr-3 pl-2",
                  index === 0 && "bg-row-selected",
                )}
              >
                <Skeleton className="size-9 shrink-0 rounded-lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex h-5 items-center">
                    <Skeleton
                      className={cn(
                        "h-3 rounded",
                        NAME_WIDTHS[index % NAME_WIDTHS.length],
                      )}
                    />
                  </div>
                  <div className="flex h-4 items-center">
                    <Skeleton
                      className={cn(
                        "h-2.5 rounded",
                        ADDRESS_WIDTHS[index % ADDRESS_WIDTHS.length],
                      )}
                    />
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <div className="flex h-5 items-center">
                    <Skeleton className="h-3 w-10 rounded" />
                  </div>
                  <div className="flex h-4 items-center">
                    <Skeleton className="h-2.5 w-8 rounded" />
                  </div>
                </div>
                <Skeleton className="h-3 w-[23px] shrink-0 rounded-[1px]" />
              </div>
            ))}
          </div>
        </div>

        <aside className="surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2">
          <ServerDetailsSkeleton />
        </aside>
      </div>
    </div>
  );
}
