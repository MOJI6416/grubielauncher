import type { Ray } from "./camera";
import {
  dot,
  normalize,
  subtract,
  untransformDirection,
  untransformPoint,
  type Vec3,
} from "./math";
import {
  BONE,
  BOX_FACES,
  LIMBS,
  faceRects,
  inflateBox,
  limbBox,
  outerBox,
  type BoxShape,
  type LimbName,
  type SkinModel,
} from "./rig";

export interface BoxHit {
  distance: number;
  face: number;
  across: number;
  downward: number;
}

export function intersectBox(
  ray: Ray,
  shape: BoxShape,
  bones: Float32Array,
): BoxHit | null {
  const at = BONE[shape.bone] * 16;
  const origin = subtract(
    untransformPoint(bones, at, ray.origin),
    shape.center,
  );
  const direction = untransformDirection(bones, at, ray.direction);
  let near = Number.NEGATIVE_INFINITY;
  let far = Number.POSITIVE_INFINITY;
  let nearAxis = 0;

  for (let axis = 0; axis < 3; axis += 1) {
    const half = shape.size[axis] / 2;
    if (Math.abs(direction[axis]) < 1e-9) {
      if (Math.abs(origin[axis]) > half) return null;
      continue;
    }
    const first = (-half - origin[axis]) / direction[axis];
    const second = (half - origin[axis]) / direction[axis];
    const enter = Math.min(first, second);
    if (enter > near) {
      near = enter;
      nearAxis = axis;
    }
    far = Math.min(far, Math.max(first, second));
  }
  if (near > far || near < 0) return null;

  const point = origin.map(
    (value, axis) => value + direction[axis] * near,
  ) as Vec3;
  const face = BOX_FACES.findIndex(
    ({ normal }) =>
      normal[nearAxis] !== 0 &&
      normal[nearAxis] === -Math.sign(direction[nearAxis]),
  );
  const scaled = point.map(
    (value, axis) => value / (shape.size[axis] / 2),
  ) as Vec3;

  return {
    distance: near,
    face,
    across: clampUnit((dot(scaled, BOX_FACES[face].right) + 1) / 2),
    downward: clampUnit((dot(scaled, BOX_FACES[face].down) + 1) / 2),
  };
}

function clampUnit(value: number): number {
  return Math.min(1 - 1e-6, Math.max(0, value));
}

export interface LimbHit extends BoxHit {
  limb: LimbName;
}

export function pickLimb(
  ray: Ray,
  bones: Float32Array,
  model: SkinModel,
): LimbHit | null {
  let best: LimbHit | null = null;
  for (const limb of LIMBS) {
    const hit = intersectBox(ray, outerBox(limb, model), bones);
    if (hit && (!best || hit.distance < best.distance)) best = { ...hit, limb };
  }

  return best;
}

export interface TexelHit {
  limb: LimbName;
  face: number;
  outer: boolean;
  x: number;
  y: number;
}

export interface TexelPickOptions {
  model: SkinModel;
  scale: number;
  outerThickness?: (limb: LimbName) => number;
  accepts: (hit: TexelHit) => boolean;
}

export function pickTexel(
  ray: Ray,
  bones: Float32Array,
  layers: { outer: boolean }[],
  { model, scale, outerThickness, accepts }: TexelPickOptions,
): TexelHit | null {
  const found: { distance: number; hit: TexelHit }[] = [];

  for (const { outer } of layers) {
    for (const limb of LIMBS) {
      const inner = limbBox(limb, model);
      const flat = outer ? outerBox(limb, model) : inner;
      const shape =
        outer && outerThickness
          ? { ...inflateBox(inner, outerThickness(limb)), uv: flat.uv }
          : flat;
      const at = intersectBox(ray, shape, bones);
      if (!at) continue;

      const rect = faceRects(shape)[at.face];
      found.push({
        distance: at.distance,
        hit: {
          limb,
          face: at.face,
          outer,
          x: Math.floor((rect.x + at.across * rect.width) * scale),
          y: Math.floor((rect.y + at.downward * rect.height) * scale),
        },
      });
    }
  }
  found.sort((a, b) => a.distance - b.distance);

  return found.find(({ hit }) => accepts(hit))?.hit ?? null;
}

export function pointOnSphere(
  ray: Ray,
  center: Vec3,
  radius: number,
  behind: boolean,
): { direction: Vec3; missed: boolean } {
  const toOrigin = subtract(ray.origin, center);
  const along = dot(toOrigin, ray.direction);
  const closest = toOrigin.map(
    (value, axis) => value - ray.direction[axis] * along,
  ) as Vec3;
  const gap = dot(closest, closest);
  const inside = radius * radius - gap;
  if (inside <= 0) return { direction: normalize(closest), missed: true };

  const depth = Math.sqrt(inside) * (behind ? 1 : -1);

  return {
    direction: normalize(
      closest.map((value, axis) => value + ray.direction[axis] * depth) as Vec3,
    ),
    missed: false,
  };
}
