import type { ReactNode } from "react";
import type { IconComponent } from "@/components/icons";
import { Panel } from "@renderer/components/layout/Panel";

export function SectionCard({
  title,
  icon,
  action,
  className,
  bodyClassName,
  children,
}: {
  title: string;
  icon?: IconComponent;
  action?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <Panel
      title={title}
      icon={icon}
      action={action}
      className={className}
      bodyClassName={bodyClassName}
    >
      {children}
    </Panel>
  );
}
