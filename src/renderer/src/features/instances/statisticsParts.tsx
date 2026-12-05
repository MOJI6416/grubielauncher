import type { ReactNode } from "react";
import type { IconComponent } from "@/components/icons";
import { Panel as BasePanel } from "@renderer/components/layout/Panel";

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
