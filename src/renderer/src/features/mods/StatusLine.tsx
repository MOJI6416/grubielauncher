import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";

export function StatusLine({
  icon,
  text,
  hint,
  className,
  children,
}: {
  icon?: ReactNode;
  text: string;
  hint?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "surface-lit flex h-10 shrink-0 items-center gap-2 rounded-xl bg-surface-2 pr-1.5 pl-3 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg:not([class*='text-'])]:text-faint",
        className,
      )}
    >
      {icon}
      <Hint
        content={hint ?? text}
        variant="text"
        truncatedOnly={!hint}
        className="max-w-72"
      >
        <span className="min-w-0 flex-1 truncate text-body text-foreground">
          {text}
        </span>
      </Hint>
      {children && (
        <div className="flex shrink-0 items-center gap-1">{children}</div>
      )}
    </div>
  );
}
