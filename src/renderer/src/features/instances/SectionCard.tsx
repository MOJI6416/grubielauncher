import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Panel } from "@renderer/components/layout/Panel";

export function SectionCard({
  title,
  action,
  className,
  bodyClassName,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <Panel
      title={title}
      action={action}
      className={className}
      bodyClassName={bodyClassName}
    >
      {children}
    </Panel>
  );
}
