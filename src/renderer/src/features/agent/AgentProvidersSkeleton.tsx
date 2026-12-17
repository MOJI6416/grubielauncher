import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Panel } from "@renderer/components/layout/Panel";

const ROWS = [
  { name: "w-36", meta: "w-48", actions: false },
  { name: "w-28", meta: "w-64", actions: true },
];

export function AgentProvidersSkeleton() {
  return (
    <Panel aria-busy bodyClassName="p-2">
      <div className="flex min-w-0 flex-col gap-1">
        {ROWS.map((row, index) => (
          <div
            key={index}
            className="flex h-14 min-w-0 items-center gap-2 rounded-xl px-3"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Skeleton className="size-4 shrink-0 rounded-full" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Skeleton className={cn("h-3 rounded", row.name)} />
                <Skeleton className={cn("h-2.5 rounded", row.meta)} />
              </div>
            </div>
            {row.actions && (
              <>
                <div className="flex size-8 shrink-0 items-center justify-center">
                  <Skeleton className="size-4 rounded" />
                </div>
                <div className="flex size-8 shrink-0 items-center justify-center">
                  <Skeleton className="size-4 rounded" />
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      <div className="flex h-7 items-center px-2 pt-2 pb-1">
        <Skeleton className="h-2.5 w-3/4 rounded" />
      </div>
    </Panel>
  );
}
