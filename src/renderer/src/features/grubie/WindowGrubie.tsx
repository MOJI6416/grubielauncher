import { ACCENTS, DEFAULT_ACCENT } from "@/shared/accents";
import { GrubieCanvas, type GrubieProps } from "./GrubieCanvas";

const HEX = /^#[0-9a-f]{6}$/i;

function windowAccent(): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue("--primary")
    .trim();
  return HEX.test(value) ? value : ACCENTS[DEFAULT_ACCENT].primary;
}

export function WindowGrubie(props: GrubieProps) {
  return <GrubieCanvas {...props} accent={windowAccent()} />;
}
