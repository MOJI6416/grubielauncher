import { atom, useAtomValue } from "jotai";
import { selectAtom } from "jotai/utils";
import { ACCENTS, DEFAULT_ACCENT } from "@/shared/accents";
import { settingsAtom } from "@renderer/stores/atoms";
import { seasonalEventAtom } from "@renderer/features/seasonal/seasonalStore";
import { themeVariablesFor } from "@renderer/features/theme/applyTheme";
import { activeThemeAtom } from "@renderer/features/theme/themesStore";
import type { Material } from "./engine/materials";

export const mascotEnabledAtom = selectAtom(
  settingsAtom,
  (settings) => settings.mascot,
);

const accentAtom = atom((get) => {
  const { accent, highContrast } = get(settingsAtom);
  return (
    themeVariablesFor(get(activeThemeAtom), accent, highContrast)[
      "--primary"
    ] ?? ACCENTS[DEFAULT_ACCENT].primary
  );
});

const hatAtom = atom((get) => {
  const event = get(seasonalEventAtom);
  if (!event) return null;
  if (event.id === "halloween") return "hat-pumpkin";
  return event.isPeak ? "hat-party" : "hat-winter";
});

export const grubieMaterialAtom = atom<Material>("stone");

export function useGrubieLook(): {
  accent: string;
  hat: string | null;
  material: Material;
} {
  return {
    accent: useAtomValue(accentAtom),
    hat: useAtomValue(hatAtom),
    material: useAtomValue(grubieMaterialAtom),
  };
}
