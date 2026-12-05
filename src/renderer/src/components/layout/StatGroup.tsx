import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";

export type StatItem = {
  id?: string;
  label: string;
  value: ReactNode;
  hint?: string;
};

export function StatGroup({
  items,
  className,
}: {
  items: StatItem[];
  className?: string;
}) {
  return (
    <dl className={cn("flex min-w-0 flex-wrap gap-x-8 gap-y-3", className)}>
      {items.map((item) => (
        <Hint
          key={item.id ?? item.label}
          content={item.hint}
          variant="text"
          truncatedOnly={!item.hint}
        >
          <div className="flex min-w-0 flex-col-reverse gap-0.5">
            <dt className="truncate text-xs text-muted-foreground">
              {item.label}
            </dt>
            <dd className="truncate text-xl font-semibold whitespace-nowrap text-foreground tabular-nums">
              {item.value}
            </dd>
          </div>
        </Hint>
      ))}
    </dl>
  );
}
