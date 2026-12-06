import type { ReactNode } from "react";
import type { IconComponent } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { HelpHint } from "@renderer/components/layout/HelpHint";
import { Panel as BasePanel } from "@renderer/components/layout/Panel";
import type { StatDelta } from "@renderer/components/layout/StatGroup";

export function Panel({
  title,
  icon,
  hint,
  className,
  bodyClassName,
  children,
}: {
  title: string;
  icon: IconComponent;
  hint?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <BasePanel
      title={title}
      icon={icon}
      action={
        hint ? (
          <span className="text-xs whitespace-nowrap text-faint tabular-nums">
            {hint}
          </span>
        ) : undefined
      }
      className={className}
      bodyClassName={bodyClassName}
    >
      {children}
    </BasePanel>
  );
}

export type StatTileItem = {
  id: string;
  icon: IconComponent;
  label: string;
  value: string;
  hint?: string;
  note?: ReactNode;
  delta?: StatDelta | null;
};

function deltaTone({ value, better = "lower" }: StatDelta) {
  if (value === 0) return "text-faint";
  const good = better === "lower" ? value < 0 : value > 0;
  return good ? "text-success" : "text-warning";
}

export function StatTile({ item }: { item: StatTileItem }) {
  const Icon = item.icon;

  return (
    <div className="surface-lit flex min-w-0 flex-col justify-between gap-1 rounded-xl bg-surface-2 px-3 py-2">
      <dt className="flex min-w-0 items-start gap-1.5 text-xs leading-4 text-muted-foreground">
        <Icon className="size-4 shrink-0" />
        <Hint content={item.label} variant="text" truncatedOnly>
          <span className="line-clamp-2 min-w-0 break-words">{item.label}</span>
        </Hint>
        {item.hint && <HelpHint content={item.hint} />}
      </dt>
      <dd className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">
        <Hint content={item.value} variant="text" truncatedOnly>
          <span className="min-w-0 truncate text-base font-semibold text-foreground tabular-nums">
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
}

export function StatTiles({
  items,
  columns = 6,
  className,
}: {
  items: StatTileItem[];
  columns?: number;
  className?: string;
}) {
  return (
    <dl
      className={cn("grid shrink-0 gap-3", className)}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {items.map((item) => (
        <StatTile key={item.id} item={item} />
      ))}
    </dl>
  );
}
