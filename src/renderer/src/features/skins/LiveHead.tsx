import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LiveSkin } from "./LiveSkin";
import { usePlayerSkin, type SkinOwner } from "./playerSkin";
import { useHoverIntent } from "./useHoverIntent";

export function LiveHead({
  owner,
  active,
  className,
  children,
}: {
  owner: SkinOwner;
  active: boolean;
  className?: string;
  children: ReactNode;
}) {
  const skin = usePlayerSkin(owner, active);

  return (
    <LiveSkin
      active={active}
      skinUrl={skin?.skin}
      headOnly
      className={cn("shrink-0", className)}
    >
      {children}
    </LiveSkin>
  );
}

export function HoverHead({
  owner,
  className,
  children,
}: {
  owner: SkinOwner;
  className?: string;
  children: ReactNode;
}) {
  const { isHovered, handlers } = useHoverIntent();

  return (
    <span {...handlers} className={cn("flex shrink-0", className)}>
      <LiveHead owner={owner} active={isHovered}>
        {children}
      </LiveHead>
    </span>
  );
}
