import type { ConnectivityLink } from "./connectivityModel";
import { BREAK_AT } from "./linkGeometry";

export const REACH_MS = 200;
export const RETURN_MS = 380;
export const LOST_MS = 280;

export interface FlightFrame {
  heading: "out" | "back" | "lost";
  at: number;
  glow: number;
}

const easeOut = (share: number) => 1 - (1 - share) * (1 - share);

export function cruise(ageMs: number): number {
  if (ageMs <= 0) return 0;
  return 50 * (1 - Math.exp(-ageMs / 240)) + 22 * (1 - Math.exp(-ageMs / 2600));
}

export function flightFrame(
  link: ConnectivityLink,
  now: number,
): FlightFrame | null {
  if (link.resolvedAt === null || !link.result) {
    return { heading: "out", at: cruise(now - link.startedAt), glow: 1 };
  }

  const elapsed = Math.max(0, now - link.resolvedAt);
  const target = link.result.ok ? 100 : BREAK_AT;

  if (elapsed < REACH_MS) {
    const from = cruise(link.resolvedAt - link.startedAt);
    return {
      heading: "out",
      at: from + (target - from) * easeOut(elapsed / REACH_MS),
      glow: 1,
    };
  }

  if (!link.result.ok) {
    const share = (elapsed - REACH_MS) / LOST_MS;
    return share < 1 ? { heading: "lost", at: target, glow: 1 - share } : null;
  }

  const share = (elapsed - REACH_MS) / RETURN_MS;
  return share < 1
    ? { heading: "back", at: 100 * (1 - easeOut(share)), glow: 1 }
    : null;
}
