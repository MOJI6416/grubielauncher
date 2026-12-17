import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface SegmentedSkeletonItem {
  label: string;
  icon?: ReactNode;
  count?: boolean;
}

export function SegmentedSkeleton({
  items,
  active = 0,
  stretch = false,
  className,
}: {
  items: SegmentedSkeletonItem[];
  active?: number;
  stretch?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative flex shrink-0 items-center gap-0.5 rounded-lg bg-surface-2 p-0.5",
        stretch && "grid w-full min-w-0 auto-cols-fr grid-flow-col",
        className,
      )}
    >
      {items.map((item, index) => (
        <span
          key={item.label}
          className={cn(
            "relative flex h-7 min-w-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
            index === active
              ? "bg-surface-3 text-foreground"
              : "text-muted-foreground",
          )}
        >
          {item.icon}
          <span className="truncate">{item.label}</span>
          {item.count && <Skeleton className="h-2.5 w-3 rounded" />}
        </span>
      ))}
    </div>
  );
}
