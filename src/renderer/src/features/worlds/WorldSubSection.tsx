import type { ReactNode } from "react";
import type { IconComponent } from "@/components/icons";
import { cn } from "@/lib/utils";
import { PanelTitle } from "@renderer/components/layout/Panel";

export function WorldSubSection({
  title,
  icon: Icon,
  action,
  className,
  children,
}: {
  title: string;
  icon: IconComponent;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col", className)}>
      <header className="flex h-10 shrink-0 items-center gap-2">
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <PanelTitle>{title}</PanelTitle>
        {action && (
          <div className="flex shrink-0 items-center gap-1">{action}</div>
        )}
      </header>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}
