import { describe, expect, it } from "vitest";
import { groupConnectivity } from "./connectivityModel";
import {
  RING_RADIUS,
  pointAlong,
  ringSlots,
  shapeLinks,
  splitSides,
  type Point,
} from "./linkGeometry";

const GROUPS = [
  "grubie",
  "minecraft",
  "mirror",
  "mods",
  "loaders",
  "java",
] as const;

describe("splitSides", () => {
  it("puts every group on exactly one side", () => {
    const views = groupConnectivity(
      [],
      GROUPS.map((group) => ({ id: group, name: group, group })),
    );
    const { left, right } = splitSides(views);

    expect(left.map((view) => view.group)).toEqual([
      "grubie",
      "mirror",
      "loaders",
    ]);
    expect([...left, ...right]).toHaveLength(GROUPS.length);
  });
});

describe("ringSlots", () => {
  it("spreads equal slots evenly with wider gaps between groups", () => {
    const slots = ringSlots([2, 1]);
    const lengths = slots.map((slot) => slot.to - slot.from);

    expect(slots).toHaveLength(3);
    expect(lengths[1]).toBeCloseTo(lengths[0]);
    expect(slots[0].from).toBeCloseTo(-slots[2].to);
    expect(slots[2].from - slots[1].to).toBeGreaterThan(
      slots[1].from - slots[0].to,
    );
  });

  it("has nothing to draw without checks", () => {
    expect(ringSlots([])).toEqual([]);
    expect(ringSlots([0])).toEqual([]);
  });
});

describe("pointAlong", () => {
  const straight: [Point, Point, Point, Point] = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 0 },
  ];

  it("walks by distance, not by curve parameter", () => {
    expect(pointAlong(straight, 0).x).toBeCloseTo(0);
    expect(pointAlong(straight, 25).x).toBeCloseTo(25);
    expect(pointAlong(straight, 100).x).toBeCloseTo(100);
  });
});

describe("shapeLinks", () => {
  const center = { x: 500, y: 200 };
  const shape = (side: "left" | "right", x: number) =>
    shapeLinks({
      center,
      side,
      groups: [["a"], ["b", "missing"]],
      ports: { a: { x, y: 40 }, b: { x, y: 300 } },
    });

  it("ends each line at its server and skips servers without a port", () => {
    const [first, second, ...rest] = shape("right", 700);

    expect(rest).toEqual([]);
    expect(first.id).toBe("a");
    expect(first.line.endsWith("700.0 40.0")).toBe(true);
    expect(second.line.endsWith("700.0 300.0")).toBe(true);
  });

  it("breaks a line between the ring and the server on both sides", () => {
    for (const [side, x] of [
      ["left", 300],
      ["right", 700],
    ] as const) {
      for (const { breakPoint } of shape(side, x)) {
        const distance = Math.abs(breakPoint.x - center.x);
        expect(distance).toBeGreaterThan(RING_RADIUS / 2);
        expect(distance).toBeLessThan(200);
        expect(Math.sign(breakPoint.x - center.x)).toBe(
          side === "left" ? -1 : 1,
        );
      }
    }
  });
});
