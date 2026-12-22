export type Vec3 = [number, number, number];
export type Mat4 = Float32Array;

export const TAU = Math.PI * 2;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

export function smoothstep(amount: number): number {
  const t = clamp(amount, 0, 1);

  return t * t * (3 - 2 * t);
}

export function wrapAngle(angle: number): number {
  const turned = (angle + Math.PI) % TAU;

  return (turned < 0 ? turned + TAU : turned) - Math.PI;
}

export function lerpAngle(from: number, to: number, amount: number): number {
  return from + wrapAngle(to - from) * amount;
}

export function approach(rate: number, seconds: number): number {
  return 1 - Math.exp(-rate * seconds);
}

export function createMat4(): Mat4 {
  const matrix = new Float32Array(16);
  matrix[0] = 1;
  matrix[5] = 1;
  matrix[10] = 1;
  matrix[15] = 1;

  return matrix;
}

export function composeTransform(
  out: Float32Array,
  offset: number,
  px: number,
  py: number,
  pz: number,
  rx: number,
  ry: number,
  rz: number,
): void {
  const a = Math.cos(rx);
  const b = Math.sin(rx);
  const c = Math.cos(ry);
  const d = Math.sin(ry);
  const e = Math.cos(rz);
  const f = Math.sin(rz);

  out[offset] = c * e;
  out[offset + 1] = a * f + b * e * d;
  out[offset + 2] = b * f - a * e * d;
  out[offset + 3] = 0;
  out[offset + 4] = -c * f;
  out[offset + 5] = a * e - b * f * d;
  out[offset + 6] = b * e + a * f * d;
  out[offset + 7] = 0;
  out[offset + 8] = d;
  out[offset + 9] = -b * c;
  out[offset + 10] = a * c;
  out[offset + 11] = 0;
  out[offset + 12] = px;
  out[offset + 13] = py;
  out[offset + 14] = pz;
  out[offset + 15] = 1;
}

export function multiplyInto(
  out: Float32Array,
  outOffset: number,
  left: Float32Array,
  leftOffset: number,
  right: Float32Array,
  rightOffset: number,
): void {
  for (let column = 0; column < 4; column += 1) {
    const r = rightOffset + column * 4;
    const x = right[r];
    const y = right[r + 1];
    const z = right[r + 2];
    const w = right[r + 3];

    for (let row = 0; row < 4; row += 1) {
      const l = leftOffset + row;
      out[outOffset + column * 4 + row] =
        left[l] * x + left[l + 4] * y + left[l + 8] * z + left[l + 12] * w;
    }
  }
}

export function multiply(left: Mat4, right: Mat4): Mat4 {
  const out = new Float32Array(16);
  multiplyInto(out, 0, left, 0, right, 0);

  return out;
}

export function translation(x: number, y: number, z: number): Mat4 {
  const matrix = createMat4();
  matrix[12] = x;
  matrix[13] = y;
  matrix[14] = z;

  return matrix;
}

export function rotation(rx: number, ry: number, rz: number): Mat4 {
  const matrix = createMat4();
  composeTransform(matrix, 0, 0, 0, 0, rx, ry, rz);

  return matrix;
}

export function scaling(x: number, y: number, z: number): Mat4 {
  const matrix = createMat4();
  matrix[0] = x;
  matrix[5] = y;
  matrix[10] = z;

  return matrix;
}

export function chain(...matrices: Mat4[]): Mat4 {
  return matrices.reduce(multiply);
}

export function transformPoint(
  matrix: Float32Array,
  offset: number,
  point: Vec3,
): Vec3 {
  const [x, y, z] = point;

  return [
    matrix[offset] * x +
      matrix[offset + 4] * y +
      matrix[offset + 8] * z +
      matrix[offset + 12],
    matrix[offset + 1] * x +
      matrix[offset + 5] * y +
      matrix[offset + 9] * z +
      matrix[offset + 13],
    matrix[offset + 2] * x +
      matrix[offset + 6] * y +
      matrix[offset + 10] * z +
      matrix[offset + 14],
  ];
}

export function untransformPoint(
  matrix: Float32Array,
  offset: number,
  point: Vec3,
): Vec3 {
  return untransformDirection(matrix, offset, [
    point[0] - matrix[offset + 12],
    point[1] - matrix[offset + 13],
    point[2] - matrix[offset + 14],
  ]);
}

export function untransformDirection(
  matrix: Float32Array,
  offset: number,
  direction: Vec3,
): Vec3 {
  const [x, y, z] = direction;

  return [
    matrix[offset] * x + matrix[offset + 1] * y + matrix[offset + 2] * z,
    matrix[offset + 4] * x + matrix[offset + 5] * y + matrix[offset + 6] * z,
    matrix[offset + 8] * x + matrix[offset + 9] * y + matrix[offset + 10] * z,
  ];
}

export function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function normalize(a: Vec3): Vec3 {
  const length = Math.hypot(a[0], a[1], a[2]) || 1;

  return [a[0] / length, a[1] / length, a[2] / length];
}
