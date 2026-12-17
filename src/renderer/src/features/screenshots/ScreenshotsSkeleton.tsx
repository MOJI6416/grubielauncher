import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@renderer/components/layout/PageHeader";

export function ScreenshotGridSkeleton({ tiles = 12 }: { tiles?: number }) {
  return (
    <div
      aria-busy
      className="grid grid-cols-[repeat(auto-fill,minmax(min(200px,calc((100%-24px)/3)),1fr))] gap-3"
    >
      {Array.from({ length: tiles }, (_, index) => (
        <div key={index} className="flex min-w-0 flex-col gap-1.5">
          <Skeleton className="aspect-video w-full rounded-lg" />
          <div className="flex h-[1.875rem] items-center gap-2 px-0.5">
            <Skeleton className="h-3 w-24 rounded" />
            <Skeleton className="ml-auto h-2.5 w-16 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ScreenshotsSkeleton() {
  const { t } = useTranslation();

  return (
    <section className="flex h-full min-h-0 flex-col gap-3 overflow-hidden">
      <PageHeader title={t("versions.screenshots.title")} />

      <div aria-busy className="flex h-8 shrink-0 items-center gap-2">
        <Skeleton className="h-8 min-w-40 flex-1 rounded-lg" />
        <Skeleton className="h-8 w-56 shrink-0 rounded-lg" />
        <Skeleton className="size-8 shrink-0 rounded-lg" />
      </div>

      <div className="surface-lit min-h-0 flex-1 overflow-hidden rounded-xl bg-surface-2 p-2">
        <ScreenshotGridSkeleton />
      </div>
    </section>
  );
}
