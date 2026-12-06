import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { IconComponent } from "@/components/icons";
import { Hint } from "@renderer/components/Hint";

export function PanelTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const text = typeof children === "string" ? children : undefined;

  return (
    <Hint content={text} variant="text" truncatedOnly>
      <h3
        className={cn(
          "min-w-0 flex-1 truncate text-sm font-semibold text-foreground",
          className,
        )}
      >
        {children}
      </h3>
    </Hint>
  );
}

export function Panel({
  title,
  icon: Icon,
  action,
  className,
  headerClassName,
  bodyClassName,
  children,
  ...rest
}: {
  title?: ReactNode;
  icon?: IconComponent;
  action?: ReactNode;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
  children?: ReactNode;
} & Omit<ComponentProps<"section">, "title" | "children" | "className">) {
  return (
    <section
      {...rest}
      className={cn(
        "surface-lit flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-surface-2",
        className,
      )}
    >
      {(title || action) && (
        <header
          className={cn(
            "flex h-10 shrink-0 items-center gap-2 px-4",
            headerClassName,
          )}
        >
          {Icon && (
            <Icon className="size-4 shrink-0 text-muted-foreground" />
          )}
          {title ? (
            <PanelTitle>{title}</PanelTitle>
          ) : (
            <span className="flex-1" />
          )}
          {action && (
            <div className="flex shrink-0 items-center gap-1">{action}</div>
          )}
        </header>
      )}
      <div className={cn("min-h-0 flex-1", bodyClassName)}>{children}</div>
    </section>
  );
}
