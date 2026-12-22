import type { ConnectivityGroup } from "@/types/Connectivity";
import type { ConnectivityGroupView } from "./connectivityModel";

export type LinkSide = "left" | "right";

export interface Point {
  x: number;
  y: number;
}

export interface LinkShape {
  id: string;
  line: string;
  segment: string;
  breakPoint: Point;
}

export const RING_RADIUS = 84;
export const BREAK_AT = 74;

const LINE_GAP = 9;
const SPREAD = 71;
const GROUP_GAP = 7;
const SLOT_GAP = 3;
const CURVE_SAMPLES = 40;

const LEFT_GROUPS: ConnectivityGroup[] = ["grubie", "mirror", "loaders"];

export function splitSides(
  views: ConnectivityGroupView[],
): Record<LinkSide, ConnectivityGroupView[]> {
  return {
    left: views.filter((view) => LEFT_GROUPS.includes(view.group)),
    right: views.filter((view) => !LEFT_GROUPS.includes(view.group)),
  };
}

export function ringSlots(
  groupSizes: number[],
): { from: number; to: number }[] {
  const sizes = groupSizes.filter((size) => size > 0);
  const count = sizes.reduce((sum, size) => sum + size, 0);
  if (count === 0) return [];

  const gaps =
    GROUP_GAP * (sizes.length - 1) + SLOT_GAP * (count - sizes.length);
  const length = (SPREAD * 2 - gaps) / count;
  const slots: { from: number; to: number }[] = [];
  let angle = -SPREAD;

  for (const size of sizes) {
    for (let index = 0; index < size; index += 1) {
      slots.push({ from: angle, to: angle + length });
      angle += length + (index === size - 1 ? GROUP_GAP : SLOT_GAP);
    }
  }

  return slots;
}

function onRing(
  center: Point,
  side: LinkSide,
  degrees: number,
  radius: number,
): Point {
  const angle = (degrees * Math.PI) / 180;
  const direction = side === "left" ? -1 : 1;
  return {
    x: center.x + direction * Math.cos(angle) * radius,
    y: center.y + Math.sin(angle) * radius,
  };
}

function bezier(points: [Point, Point, Point, Point], t: number): Point {
  const [a, b, c, d] = points;
  const u = 1 - t;
  const weigh = (axis: "x" | "y") =>
    u * u * u * a[axis] +
    3 * u * u * t * b[axis] +
    3 * u * t * t * c[axis] +
    t * t * t * d[axis];
  return { x: weigh("x"), y: weigh("y") };
}

export function pointAlong(
  points: [Point, Point, Point, Point],
  percent: number,
): Point {
  const samples = Array.from({ length: CURVE_SAMPLES + 1 }, (_, index) =>
    bezier(points, index / CURVE_SAMPLES),
  );
  const steps = samples
    .slice(1)
    .map((point, index) =>
      Math.hypot(point.x - samples[index].x, point.y - samples[index].y),
    );
  const goal =
    (steps.reduce((sum, step) => sum + step, 0) *
      Math.min(100, Math.max(0, percent))) /
    100;

  let walked = 0;
  for (const [index, step] of steps.entries()) {
    if (step > 0 && walked + step >= goal) {
      const share = (goal - walked) / step;
      const from = samples[index];
      const to = samples[index + 1];
      return {
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share,
      };
    }
    walked += step;
  }
  return points[3];
}

const at = (point: Point) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;

export function shapeLinks({
  center,
  side,
  groups,
  ports,
}: {
  center: Point;
  side: LinkSide;
  groups: string[][];
  ports: Record<string, Point>;
}): LinkShape[] {
  const slots = ringSlots(groups.map((ids) => ids.length));
  const direction = side === "left" ? -1 : 1;

  return groups.flat().flatMap((id, index) => {
    const port = ports[id];
    if (!port) return [];

    const slot = slots[index];
    const middle = (slot.from + slot.to) / 2;
    const start = onRing(center, side, middle, RING_RADIUS + LINE_GAP);
    const reach = Math.abs(port.x - start.x);
    const curve: [Point, Point, Point, Point] = [
      start,
      onRing(center, side, middle, RING_RADIUS + LINE_GAP + reach * 0.4),
      { x: port.x - direction * reach * 0.55, y: port.y },
      port,
    ];
    const radius = RING_RADIUS;

    return {
      id,
      line: `M${at(curve[0])}C${at(curve[1])} ${at(curve[2])} ${at(curve[3])}`,
      segment: `M${at(onRing(center, side, slot.from, radius))}A${radius} ${radius} 0 0 ${
        side === "left" ? 0 : 1
      } ${at(onRing(center, side, slot.to, radius))}`,
      breakPoint: pointAlong(curve, BREAK_AT),
    };
  });
}
