import type { ClipName } from "./engine/clips";
import { MATERIALS, type Material } from "./engine/materials";

export const CLICKS_TO_COLLAPSE = 10;
export const CLICK_PAUSE_MS = 1500;

const POKES: readonly ClipName[] = ["wave", "juggle", "shrug", "love", "dance"];

export function pokeReaction(clicks: number): ClipName {
  if (clicks >= CLICKS_TO_COLLAPSE) return "collapse";
  return POKES[(clicks - 1) % POKES.length];
}

export function countClick(
  previous: { clicks: number; at: number },
  now: number,
): { clicks: number; at: number } {
  const kept = now - previous.at > CLICK_PAUSE_MS ? 0 : previous.clicks;
  return { clicks: (kept % CLICKS_TO_COLLAPSE) + 1, at: now };
}

export function nextMaterial(current: Material): Material {
  return MATERIALS[(MATERIALS.indexOf(current) + 1) % MATERIALS.length];
}
