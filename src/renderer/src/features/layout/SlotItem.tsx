import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { SlotToggle } from "./SlotToggle";

export function SlotItem({
  label,
  hidden,
  onToggle,
  disabled,
  disabledReason,
  icon,
  lead,
  trail,
  className,
  ...rest
}: {
  label: string;
  hidden: boolean;
  onToggle?: () => void;
  disabled?: boolean;
  disabledReason?: string;
  icon?: ReactNode;
  lead?: ReactNode;
  trail?: ReactNode;
  className?: string;
} & Omit<
  HTMLAttributes<HTMLDivElement>,
  "className" | "hidden" | "children"
> & {
    "data-drop-target"?: string;
  }) {
  return (
    <div
      {...rest}
      className={cn(
        "flex h-9 min-w-0 items-center gap-2 rounded-lg bg-surface-2 pr-1.5 pl-2.5 transition-colors data-[drop-target]:bg-row-selected",
        className,
      )}
    >
      {lead}
      {icon && (
        <span className={cn("shrink-0 text-faint", hidden && "opacity-50")}>
          {icon}
        </span>
      )}
      <Hint content={label} variant="text" truncatedOnly>
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-sm",
            hidden || disabled ? "text-faint" : "text-foreground",
          )}
        >
          {label}
        </span>
      </Hint>
      {trail}
      {onToggle && (
        <SlotToggle
          hidden={hidden}
          label={label}
          disabled={disabled}
          disabledReason={disabledReason}
          onToggle={onToggle}
        />
      )}
    </div>
  );
}
