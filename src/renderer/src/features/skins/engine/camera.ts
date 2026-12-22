import {
  clamp,
  composeTransform,
  createMat4,
  multiply,
  type Mat4,
  type Vec3,
} from "./math";

export const CAMERA_FOV = (50 * Math.PI) / 180;
export const MIN_DISTANCE = 10;
export const MAX_DISTANCE = 256;

const DEPTH_OFFSET = 4.5;
const REFERENCE_HALF_HEIGHT = 16.5;
export const HALF_FOV_TANGENT = Math.tan(CAMERA_FOV / 2);
const WHEEL_STEP = 0.95;

export interface Camera {
  yaw: number;
  pitch: number;
  distance: number;
  target: Vec3;
}

export function createCamera(): Camera {
  return { yaw: 0, pitch: 0, distance: distanceForZoom(1), target: [0, 0, 0] };
}

export function distanceForZoom(zoom: number): number {
  return clamp(
    DEPTH_OFFSET + REFERENCE_HALF_HEIGHT / HALF_FOV_TANGENT / zoom,
    MIN_DISTANCE,
    MAX_DISTANCE,
  );
}

export function distanceForHalfHeight(halfHeight: number): number {
  return DEPTH_OFFSET + halfHeight / HALF_FOV_TANGENT;
}

export function turnPerPixel(viewHeight: number): number {
  return (Math.PI * 2) / Math.max(1, viewHeight);
}

export function orbit(
  camera: Camera,
  dx: number,
  dy: number,
  viewHeight: number,
): void {
  const perPixel = turnPerPixel(viewHeight);
  camera.yaw -= dx * perPixel;
  camera.pitch = clamp(camera.pitch + dy * perPixel, -Math.PI / 2, Math.PI / 2);
}

export function dollyFactor(wheelDelta: number): number {
  if (wheelDelta === 0) return 1;

  return wheelDelta > 0 ? 1 / WHEEL_STEP : WHEEL_STEP;
}

export interface TileWindow {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const WHOLE: TileWindow = { x0: 0, y0: 0, x1: 1, y1: 1 };

export function projectionMatrix(
  aspect: number,
  near: number,
  far: number,
  tile: TileWindow = WHOLE,
): Mat4 {
  const top = near * HALF_FOV_TANGENT;
  const side = top * aspect;
  const left = -side + 2 * side * tile.x0;
  const right = -side + 2 * side * tile.x1;
  const upper = top - 2 * top * tile.y0;
  const lower = top - 2 * top * tile.y1;
  const out = new Float32Array(16);

  out[0] = (2 * near) / (right - left);
  out[5] = (2 * near) / (upper - lower);
  out[8] = (right + left) / (right - left);
  out[9] = (upper + lower) / (upper - lower);
  out[10] = -(far + near) / (far - near);
  out[11] = -1;
  out[14] = (-2 * far * near) / (far - near);

  return out;
}

export function viewMatrix(camera: Camera): Mat4 {
  const pitch = createMat4();
  const yaw = createMat4();
  composeTransform(pitch, 0, 0, 0, -camera.distance, camera.pitch, 0, 0);
  composeTransform(yaw, 0, 0, 0, 0, 0, -camera.yaw, 0);

  const shift = createMat4();
  shift[12] = -camera.target[0];
  shift[13] = -camera.target[1];
  shift[14] = -camera.target[2];

  return multiply(multiply(pitch, yaw), shift);
}

export function eyePosition(camera: Camera): Vec3 {
  const flat = Math.cos(camera.pitch) * camera.distance;

  return [
    camera.target[0] + Math.sin(camera.yaw) * flat,
    camera.target[1] + Math.sin(camera.pitch) * camera.distance,
    camera.target[2] + Math.cos(camera.yaw) * flat,
  ];
}

export function depthRange(
  distance: number,
  radius: number,
): { near: number; far: number } {
  return {
    near: Math.max(1, distance - radius),
    far: distance + radius,
  };
}

export function pixelsPerUnit(camera: Camera, viewHeight: number): number {
  return viewHeight / (2 * HALF_FOV_TANGENT * camera.distance);
}

export interface Ray {
  origin: Vec3;
  direction: Vec3;
}

export function screenRay(
  camera: Camera,
  aspect: number,
  across: number,
  downward: number,
): Ray {
  const view = viewMatrix(camera);
  const x = (across * 2 - 1) * HALF_FOV_TANGENT * aspect;
  const y = (1 - downward * 2) * HALF_FOV_TANGENT;
  const length = Math.hypot(x, y, 1);

  return {
    origin: eyePosition(camera),
    direction: [0, 1, 2].map(
      (axis) =>
        (view[axis * 4] * x + view[axis * 4 + 1] * y - view[axis * 4 + 2]) /
        length,
    ) as Vec3,
  };
}

export function projectPoint(
  camera: Camera,
  aspect: number,
  point: Vec3,
): { x: number; y: number; depth: number } {
  const view = viewMatrix(camera);
  const [px, py, pz] = point;
  const x = view[0] * px + view[4] * py + view[8] * pz + view[12];
  const y = view[1] * px + view[5] * py + view[9] * pz + view[13];
  const depth = -(view[2] * px + view[6] * py + view[10] * pz + view[14]);

  return {
    x: (x / (depth * HALF_FOV_TANGENT * aspect) + 1) / 2,
    y: (1 - y / (depth * HALF_FOV_TANGENT)) / 2,
    depth,
  };
}
