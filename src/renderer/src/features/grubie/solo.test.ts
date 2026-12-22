import { describe, expect, it } from "vitest";
import { pickSpot, type Spot } from "./solo";

const spot = (patch: Partial<Spot> = {}): Spot => ({
  layer: 0,
  batch: 1,
  order: 1,
  visible: true,
  ...patch,
});

describe("one Grubie at a time", () => {
  it("gives him to the window over the screen", () => {
    const screen = spot({ batch: 5, order: 5 });
    const dialog = spot({ layer: 1, batch: 2, order: 2 });
    expect(pickSpot([screen, dialog], screen)).toBe(dialog);
  });

  it("brings him back when the window closes", () => {
    const screen = spot();
    expect(pickSpot([screen], null)).toBe(screen);
  });

  it("follows the player to the place that has just appeared", () => {
    const before = spot();
    const after = spot({ batch: 2, order: 2 });
    expect(pickSpot([before, after], before)).toBe(after);
  });

  it("takes the first of the places that appeared together", () => {
    const first = spot();
    const second = spot({ order: 2 });
    expect(pickSpot([second, first], null)).toBe(first);
  });

  it("stays where he is while that place is on the screen", () => {
    const first = spot();
    const second = spot({ order: 2 });
    expect(pickSpot([first, second], second)).toBe(second);
  });

  it("never stands where nobody can see him", () => {
    const hidden = spot({ layer: 1, visible: false });
    const screen = spot();
    expect(pickSpot([hidden, screen], hidden)).toBe(screen);
    expect(pickSpot([hidden], hidden)).toBeNull();
  });
});
