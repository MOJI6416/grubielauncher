import { viewMatrix, type Camera } from "./camera";
import type { Vec3 } from "./math";
import type { Light } from "./renderer";

const KEY_LIGHT: Vec3 = [-0.4, 0.62, 0.68];

export const FLAT_LIGHT: Light = {
  ambientUp: [0.955, 0.955, 0.955],
  ambientDown: [0.955, 0.955, 0.955],
  sun: [0, 0, 0],
  sunDirection: [0, 1, 0],
};

export function studioLight(camera: Camera): Light {
  const view = viewMatrix(camera);
  const [x, y, z] = KEY_LIGHT;

  return {
    ambientUp: [0.8, 0.8, 0.8],
    ambientDown: [0.64, 0.64, 0.64],
    sun: [0.36, 0.36, 0.36],
    sunDirection: [0, 1, 2].map(
      (axis) =>
        view[axis * 4] * x + view[axis * 4 + 1] * y + view[axis * 4 + 2] * z,
    ) as Vec3,
  };
}
