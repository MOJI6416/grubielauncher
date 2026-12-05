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

export function KeyValueRow({
  label,
  value,
  hint,
  mono,
  onSelect,
}: Omit<KeyValueItem, "id">) {
  const body = (
    <>
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <span className="flex min-w-0 flex-1 justify-end">
        <Hint
          content={hint ?? textOf(value)}
          variant="text"
          truncatedOnly={!hint}
        >
          <dd
            className={cn(
              "min-w-0 truncate text-right text-sm text-foreground",
              mono && "font-mono text-body",
            )}
          >
            {value}
          </dd>
        </Hint>
      </span>
    </>
  );

  return onSelect ? (
    <button
      type="button"
      onClick={onSelect}
      className="-mx-2 flex h-8 min-w-0 items-center gap-4 rounded-lg px-2 text-left transition-colors hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {body}
    </button>
  ) : (
    <div className="flex h-8 min-w-0 items-center gap-4">{body}</div>
  );
}

export function KeyValueList({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <dl className={cn("flex min-w-0 flex-col", className)}>{children}</dl>;
}

export function KeyValue({
  items,
  className,
}: {
  items: KeyValueItem[];
  className?: string;
}) {
  return (
    <KeyValueList className={className}>
      {items.map(({ id, ...item }) => (
        <KeyValueRow key={id ?? item.label} {...item} />
      ))}
    </KeyValueList>
  );
}
