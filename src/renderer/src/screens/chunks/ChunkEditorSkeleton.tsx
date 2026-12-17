import { Skeleton } from "@/components/ui/skeleton";

export function ChunkEditorSkeleton() {
  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <header className="flex min-h-10 shrink-0 items-center gap-3">
        <Skeleton className="size-8 shrink-0 rounded-lg" />
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Skeleton className="h-5 w-48 rounded" />
          <Skeleton className="h-3 w-40 rounded" />
        </div>
        <Skeleton className="h-8 w-44 shrink-0 rounded-lg" />
        <Skeleton className="h-8 w-56 shrink-0 rounded-lg" />
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_18.5rem] gap-3">
        <div className="surface-lit flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-surface-2">
          <div className="flex shrink-0 items-center gap-1.5 px-2 py-2">
            <Skeleton className="h-8 w-16 rounded-lg" />
            <Skeleton className="h-8 w-14 rounded-lg" />
            <Skeleton className="h-8 w-14 rounded-lg" />
            <Skeleton className="h-8 w-20 rounded-lg" />
            <Skeleton className="ml-auto h-8 w-24 rounded-lg" />
          </div>
          <div className="relative min-h-0 flex-1">
            <Skeleton className="absolute inset-3 rounded-xl" />
          </div>
          <div className="flex shrink-0 items-center gap-2.5 px-3 py-2">
            {["w-14", "w-16", "w-12", "w-20"].map((width, index) => (
              <Skeleton key={index} className={`h-2.5 rounded ${width}`} />
            ))}
          </div>
        </div>

        <aside className="surface-lit flex min-h-0 flex-col gap-3 overflow-hidden rounded-xl bg-surface-2 p-4">
          <Skeleton className="h-3.5 w-32 rounded" />
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-3"
            >
              <Skeleton className="h-2.5 w-24 rounded" />
              <Skeleton className="h-2.5 w-12 rounded" />
            </div>
          ))}
          <Skeleton className="mt-2 h-24 w-full rounded-lg" />
          <Skeleton className="mt-auto h-8 w-full rounded-lg" />
        </aside>
      </div>
    </div>
  );
}
