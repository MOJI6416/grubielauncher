import { useRef, type ReactNode } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import { cn } from "@/lib/utils";
import {
  BOX,
  GrubieCanvas,
  usePixelUnit,
  type GrubieProps,
} from "./GrubieCanvas";
import { grubieMaterialAtom, mascotEnabledAtom, useGrubieLook } from "./look";
import { nextMaterial } from "./reactions";
import { useSoloSpot } from "./solo";

export function Grubie({
  fallback = null,
  ...props
}: GrubieProps & { fallback?: ReactNode }) {
  const enabled = useAtomValue(mascotEnabledAtom);
  return enabled ? <GrubieSpot {...props} fallback={fallback} /> : fallback;
}

function GrubieSpot({
  className,
  fallback,
  ...props
}: GrubieProps & { fallback: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const isHere = useSoloSpot(ref);
  const unit = usePixelUnit(props.size ?? 2);

  return (
    <div
      ref={ref}
      style={{ width: BOX.width * unit, height: BOX.height * unit }}
      className={cn(
        "relative flex shrink-0 items-center justify-center",
        className,
      )}
    >
      {isHere ? <DressedGrubie {...props} /> : fallback}
    </div>
  );
}

function DressedGrubie(props: GrubieProps) {
  const look = useGrubieLook();
  const setMaterial = useSetAtom(grubieMaterialAtom);

  return (
    <GrubieCanvas
      {...props}
      {...look}
      onRebuild={() => setMaterial(nextMaterial)}
    />
  );
}
