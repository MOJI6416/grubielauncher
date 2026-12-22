import { useAtomValue } from "jotai";
import type { IconComponent } from "@/components/icons";
import { EmptyMedia } from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import { Grubie } from "./Grubie";
import type { GrubieProps } from "./GrubieCanvas";
import { mascotEnabledAtom } from "./look";

export function GrubieMedia({
  icon: Icon,
  size = 2,
  className,
  ...props
}: GrubieProps & { icon: IconComponent }) {
  const enabled = useAtomValue(mascotEnabledAtom);
  const iconTile = (
    <EmptyMedia variant="icon" className={enabled ? "mb-0" : className}>
      <Icon />
    </EmptyMedia>
  );

  if (!enabled) return iconTile;

  return (
    <EmptyMedia className={cn("mb-1", className)}>
      <Grubie size={size} fallback={iconTile} {...props} />
    </EmptyMedia>
  );
}
