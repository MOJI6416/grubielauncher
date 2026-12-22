import { describe, expect, it } from "vitest";
import type { ConnectivityLink } from "./connectivityModel";
import {
  LOST_MS,
  REACH_MS,
  RETURN_MS,
  cruise,
  flightFrame,
} from "./linkFlight";
import { BREAK_AT } from "./linkGeometry";

function link(resolvedAt: number | null, ok = true): ConnectivityLink {
  return {
    startedAt: 1000,
    resolvedAt,
    result:
      resolvedAt === null
        ? null
        : {
            id: "a",
            name: "a",
            group: "grubie",
            target: "a",
            ok,
            latencyMs: ok ? resolvedAt - 1000 : null,
          },
  };
}

describe("cruise", () => {
  it("keeps moving but never reaches the server or the break on its own", () => {
    const track = [0, 100, 500, 1500, 5000, 12000].map(cruise);

    expect(track[0]).toBe(0);
    expect(track).toEqual([...track].sort((left, right) => left - right));
    expect(new Set(track).size).toBe(track.length);
    expect(cruise(60_000)).toBeLessThan(BREAK_AT);
  });
});

describe("flightFrame", () => {
  it("waits on the way while the server is silent", () => {
    expect(flightFrame(link(null), 1500)).toEqual({
      heading: "out",
      at: cruise(500),
      glow: 1,
    });
  });

  it("reaches the server only after the real reply and then returns", () => {
    const answered = link(1400);

    expect(flightFrame(answered, 1400)?.at).toBeCloseTo(cruise(400));
    const back = flightFrame(answered, 1400 + REACH_MS);
    expect(back).toEqual({ heading: "back", at: 100, glow: 1 });
    expect(
      flightFrame(answered, 1400 + REACH_MS + RETURN_MS / 2)?.at,
    ).toBeLessThan(50);
    expect(flightFrame(answered, 1400 + REACH_MS + RETURN_MS)).toBeNull();
  });

  it("breaks off before a server that is down", () => {
    const lost = link(1400, false);

    expect(flightFrame(lost, 1400 + REACH_MS)).toEqual({
      heading: "lost",
      at: BREAK_AT,
      glow: 1,
    });
    expect(flightFrame(lost, 1400 + REACH_MS + LOST_MS)).toBeNull();
  });

  it("does not replay a reply that landed while the window was hidden", () => {
    expect(flightFrame(link(1400), 60_000)).toBeNull();
  });
});
