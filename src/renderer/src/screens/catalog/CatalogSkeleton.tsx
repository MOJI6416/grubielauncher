import { Skeleton } from "@/components/ui/skeleton";
import { ProjectType, Provider } from "@/types/ModManager";
import { CatalogHeader } from "./CatalogHeader";

const TITLE_WIDTHS = ["w-32", "w-24", "w-40", "w-28", "w-36", "w-20"];
const LINE_WIDTHS = ["w-4/5", "w-3/5", "w-2/3", "w-3/4", "w-1/2", "w-3/5"];

export function CatalogListSkeleton({ rows = 9 }: { rows?: number }) {
  return (
    <div aria-busy className="flex flex-col gap-1">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex min-h-16 min-w-0 items-center gap-3 rounded-xl px-3 py-2"
        >
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <Skeleton
                className={`h-3 rounded ${TITLE_WIDTHS[index % TITLE_WIDTHS.length]}`}
              />
              <Skeleton className="h-2.5 w-16 rounded" />
            </div>
            <Skeleton
              className={`h-2.5 rounded ${LINE_WIDTHS[index % LINE_WIDTHS.length]}`}
            />
          </div>
          <div className="flex w-20 shrink-0 justify-end">
            <Skeleton className="h-2.5 w-12 rounded" />
          </div>
          <Skeleton className="h-8 w-28 shrink-0 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export function CatalogSkeleton() {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <CatalogHeader
        provider={Provider.MODRINTH}
        projectType={ProjectType.MOD}
      />

      <div aria-busy className="flex h-8 shrink-0 items-center gap-2">
        <Skeleton className="h-8 min-w-40 flex-1 rounded-lg" />
        <Skeleton className="h-8 w-40 shrink-0 rounded-lg" />
        <Skeleton className="h-8 w-44 shrink-0 rounded-lg" />
        <Skeleton className="size-8 shrink-0 rounded-lg" />
      </div>

      <div className="surface-lit min-h-0 flex-1 overflow-hidden rounded-xl bg-surface-2 p-1.5">
        <CatalogListSkeleton />
      </div>
    </div>
  );
}
