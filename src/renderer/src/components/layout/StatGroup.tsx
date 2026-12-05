import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { HelpHint } from "@renderer/components/layout/HelpHint";

export type StatDelta = {
  value: number;
  text: string;
  better?: "lower" | "higher";
};

export type StatItem = {
  id?: string;
  label: string;
  value: ReactNode;
  hint?: string;
  note?: ReactNode;
  delta?: StatDelta | null;
};

function deltaTone({ value, better = "lower" }: StatDelta) {
  if (value === 0) return "text-faint";
  const good = better === "lower" ? value < 0 : value > 0;
  return good ? "text-success" : "text-warning";
}

export function StatGroup({
  items,
  className,
}: {
  items: StatItem[];
  className?: string;
}) {
  return (
    <dl className={cn("flex min-w-0 flex-wrap gap-x-8 gap-y-3", className)}>
      {items.map((item) => {
        const text =
          typeof item.value === "string" || typeof item.value === "number"
            ? String(item.value)
            : undefined;

        return (
          <div
            key={item.id ?? item.label}
            className="flex min-w-0 flex-col-reverse gap-0.5"
          >
            <dt className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              <Hint content={item.label} variant="text" truncatedOnly>
                <span className="truncate">{item.label}</span>
              </Hint>
              {item.hint && <HelpHint content={item.hint} />}
            </dt>
            <dd className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">
              <Hint content={text} variant="text" truncatedOnly>
                <span className="truncate text-xl font-semibold text-foreground tabular-nums">
                  {item.value}
                </span>
              </Hint>
              {item.delta && (
                <span
                  className={cn(
                    "shrink-0 text-xs tabular-nums",
                    deltaTone(item.delta),
                  )}
                >
                  {item.delta.text}
                </span>
              )}
              {item.note && (
                <span className="min-w-0 truncate text-xs text-faint tabular-nums">
                  {item.note}
                </span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
