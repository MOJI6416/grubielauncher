import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@renderer/components/layout/PageHeader";

const CARD = "surface-lit flex min-w-0 overflow-hidden rounded-xl bg-surface-2";

function HeroCardSkeleton() {
  return (
    <div className={`${CARD} h-full flex-col`}>
      <Skeleton className="min-h-0 w-full flex-1 rounded-none" />
      <div className="flex shrink-0 flex-col gap-1.5 p-3">
        <Skeleton className="h-4 w-20 rounded-md" />
        <div className="flex h-6 items-center">
          <Skeleton className="h-3.5 w-3/5 rounded" />
        </div>
        <Skeleton className="h-2.5 w-4/5 rounded" />
      </div>
    </div>
  );
}

function ListCardSkeleton() {
  return (
    <div className={`${CARD} h-[4.5rem] items-stretch gap-3 p-1.5`}>
      <Skeleton className="h-full w-[5.5rem] shrink-0 rounded-lg" />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 pr-1">
        <Skeleton className="h-3.5 w-16 rounded-md" />
        <Skeleton className="h-3 w-4/5 rounded" />
        <Skeleton className="h-2.5 w-1/2 rounded" />
      </div>
    </div>
  );
}

function GridCardSkeleton() {
  return (
    <div className={`${CARD} flex-col`}>
      <Skeleton className="h-[6.5rem] w-full shrink-0 rounded-none" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-3">
        <Skeleton className="h-4 w-16 rounded-md" />
        <div className="flex min-h-10 flex-col justify-center gap-1.5">
          <Skeleton className="h-3 w-full rounded" />
          <Skeleton className="h-3 w-3/5 rounded" />
        </div>
        <Skeleton className="mt-auto h-2.5 w-2/5 rounded" />
      </div>
    </div>
  );
}

export function NewsBodySkeleton() {
  return (
    <div
      aria-busy
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden pr-1"
    >
      <div className="grid shrink-0 grid-cols-12 gap-3">
        <div className="col-span-7 h-[15rem]">
          <HeroCardSkeleton />
        </div>
        <div className="col-span-5 flex flex-col gap-3">
          <ListCardSkeleton />
          <ListCardSkeleton />
          <ListCardSkeleton />
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-4 gap-3">
        {Array.from({ length: 8 }, (_, index) => (
          <GridCardSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}

export function NewsFeedSkeleton() {
  const { t } = useTranslation();

  return (
    <section className="flex h-full min-h-0 flex-col gap-3 overflow-hidden">
      <PageHeader
        title={t("news.title")}
        actions={<Skeleton className="size-9 rounded-lg" />}
      />

      <NewsBodySkeleton />
    </section>
  );
}
