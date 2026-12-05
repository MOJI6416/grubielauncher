import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  KeyValueList,
  KeyValueRow,
} from "@renderer/components/layout/KeyValue";

export type FactSurface = "card" | "dialog" | "window";

export function FactRows({
  framed = false,
  className,
  children,
}: {
  surface?: FactSurface;
  framed?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <KeyValueList
      className={cn(
        "px-3 py-1",
        framed && "rounded-xl bg-surface-1",
        className,
      )}
    >
      {children}
    </KeyValueList>
  );
}

export function FactRow({
  label,
  value,
  hint,
  onSelect,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  onSelect?: () => void;
}) {
  return (
    <KeyValueRow label={label} value={value} hint={hint} onSelect={onSelect} />
  );
}
