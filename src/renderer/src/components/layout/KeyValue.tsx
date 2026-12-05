import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";

export type KeyValueItem = {
  id?: string;
  label: string;
  value: ReactNode;
  hint?: string;
  mono?: boolean;
  onSelect?: () => void;
};

function textOf(value: ReactNode): string | undefined {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : undefined;
}

export function KeyValue({
  items,
  className,
}: {
  items: KeyValueItem[];
  className?: string;
}) {
  return (
    <dl className={cn("flex min-w-0 flex-col", className)}>
      {items.map((item) => {
        const value = (
          <Hint
            content={item.hint ?? textOf(item.value)}
            variant="text"
            truncatedOnly={!item.hint}
          >
            <dd
              className={cn(
                "min-w-0 truncate text-right text-sm text-foreground",
                item.mono && "font-mono text-body",
              )}
            >
              {item.value}
            </dd>
          </Hint>
        );

        const body = (
          <>
            <dt className="shrink-0 text-sm text-muted-foreground">
              {item.label}
            </dt>
            <span className="flex min-w-0 flex-1 justify-end">{value}</span>
          </>
        );

        return item.onSelect ? (
          <button
            key={item.id ?? item.label}
            type="button"
            onClick={item.onSelect}
            className="-mx-2 flex h-8 min-w-0 items-center gap-4 rounded-lg px-2 text-left transition-colors hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {body}
          </button>
        ) : (
          <div
            key={item.id ?? item.label}
            className="flex h-8 min-w-0 items-center gap-4"
          >
            {body}
          </div>
        );
      })}
    </dl>
  );
}
