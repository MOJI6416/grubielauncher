import type { ReactNode } from "react";
import type { IconComponent } from "@/components/icons";
import { Hint } from "@renderer/components/Hint";
import { Panel as BasePanel } from "@renderer/components/layout/Panel";

export function Fact({
  label,
  value,
  note,
  hint,
}: {
  icon?: IconComponent;
  label: string;
  value: string;
  note?: ReactNode;
  hint?: string;
}) {
  return (
    <Hint
      variant="text"
      truncatedOnly={!hint}
      content={
        hint ? (
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{`${label}: ${value}`}</span>
            <span>{hint}</span>
          </span>
        ) : (
          `${label}: ${value}`
        )
      }
    >
      <div className="flex min-w-0 flex-col justify-between gap-0.5 rounded-xl bg-surface-2 px-3 py-2">
        <span className="line-clamp-2 min-w-0 text-xs leading-tight break-words text-muted-foreground">
          {label}
        </span>
        <span className="flex min-w-0 items-baseline gap-1">
          <span className="truncate text-base font-semibold whitespace-nowrap tabular-nums">
            {value}
          </span>
          {note && (
            <span className="truncate text-xs text-faint tabular-nums">
              {note}
            </span>
          )}
        </span>
      </div>
    </Hint>
  );
}

export function Panel({
  title,
  hint,
  className,
  bodyClassName,
  children,
}: {
  title: string;
  icon?: IconComponent;
  hint?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <BasePanel
      title={title}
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
