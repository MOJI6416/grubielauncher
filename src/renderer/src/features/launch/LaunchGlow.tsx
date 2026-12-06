import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function LaunchGlow({
  active,
  className,
  children,
}: {
  active: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={cn("relative isolate inline-flex shrink-0", className)}>
      {active && (
        <span
          aria-hidden
          className="launch-glow absolute top-1/2 left-1/2 -z-10 size-48 -translate-x-1/2 -translate-y-1/2 rounded-full"
        />
      )}
      {children}
    </span>
  );
}
