import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import { ListSkeleton } from "@renderer/components/ListSkeleton";
import { newInstanceRequestAtom } from "@renderer/features/instances/newInstance";
import { NEW_INSTANCE_SOURCES } from "@renderer/features/newInstance/sources";

const LOADER_CHIPS = ["w-28", "w-24", "w-28", "w-24", "w-24"];

function CustomFormSkeleton() {
  return (
    <>
      <div className="flex shrink-0 items-end gap-3">
        <Skeleton className="size-14 shrink-0 rounded-xl" />
        <div className="flex max-w-xl min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex h-5 items-center">
            <Skeleton className="h-2.5 w-12 rounded" />
            <Skeleton className="ml-auto h-2.5 w-36 rounded" />
          </div>
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 flex-col gap-2">
          <Skeleton className="h-2.5 w-14 rounded" />
          <div className="flex items-center gap-2">
            {LOADER_CHIPS.map((width, index) => (
              <Skeleton key={index} className={cn("h-9 rounded-lg", width)} />
            ))}
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="flex h-8 shrink-0 items-center gap-4">
            <Skeleton className="h-2.5 w-28 rounded" />
            <Skeleton className="ml-auto h-5 w-32 rounded-full" />
            <Skeleton className="h-8 w-56 shrink-0 rounded-lg" />
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-3 content-start gap-1.5 overflow-hidden">
            {Array.from({ length: 15 }, (_, index) => (
              <Skeleton key={index} className="h-10 rounded-lg" />
            ))}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-border pt-3">
        <Skeleton className="h-3 w-56 rounded" />
        <Skeleton className="ml-auto h-11 w-28 rounded-lg" />
        <Skeleton className="h-11 w-40 rounded-lg" />
      </div>
    </>
  );
}

function ModpackBrowserSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex h-8 shrink-0 items-center gap-2">
        <Skeleton className="h-8 w-56 shrink-0 rounded-lg" />
        <Skeleton className="h-8 min-w-28 flex-1 rounded-lg" />
        <Skeleton className="h-8 w-32 shrink-0 rounded-lg" />
        <Skeleton className="h-8 w-40 shrink-0 rounded-lg" />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_20rem] gap-4">
        <section className="surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2 p-1.5">
          <ListSkeleton
            rows={9}
            rowClassName="h-14"
            iconClassName="size-10 rounded-lg"
          />
        </section>
        <section className="surface-lit flex min-h-0 flex-col items-center justify-center gap-4 overflow-hidden rounded-xl bg-surface-2 px-6">
          <Skeleton className="size-16 rounded-xl" />
          <Skeleton className="h-3.5 w-32 rounded" />
          <Skeleton className="h-9 w-full max-w-64 rounded-lg" />
        </section>
      </div>
    </div>
  );
}

export function NewInstanceSkeleton() {
  const { t } = useTranslation();
  const request = useAtomValue(newInstanceRequestAtom);
  const active =
    request.source ??
    (request.modpack ? "code" : request.catalogPack ? "catalog" : "custom");

  return (
    <section className="flex h-full min-h-0 flex-col gap-4">
      <div className="flex shrink-0 flex-col gap-1">
        <PageHeader title={t("versions.create")} />
        <div
          aria-hidden
          className="relative flex h-10 shrink-0 items-center gap-6 border-b border-border"
        >
          {NEW_INSTANCE_SOURCES.map((source) => (
            <span
              key={source}
              className={cn(
                "relative flex h-10 shrink-0 items-center text-sm font-medium whitespace-nowrap",
                source === active
                  ? "text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary"
                  : "text-muted-foreground",
              )}
            >
              {t(`newInstance.sources.${source}`)}
            </span>
          ))}
        </div>
      </div>

      <div aria-busy className="flex min-h-0 flex-1 flex-col gap-4">
        {active === "custom" ? (
          <CustomFormSkeleton />
        ) : active === "catalog" ? (
          <ModpackBrowserSkeleton />
        ) : null}
      </div>
    </section>
  );
}
