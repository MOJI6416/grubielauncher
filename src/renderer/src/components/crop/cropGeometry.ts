export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export type CropFit = "cover" | "contain";

export interface CropView {
  x: number;
  y: number;
  zoom: number;
  angle: number;
  flipX: boolean;
  flipY: boolean;
  fit: CropFit;
}

export interface CropTarget {
  scale: number;
  center: Point;
}

export type Matrix = [number, number, number, number, number, number];

export const SNAP_DEGREES = 4;
const CONTAIN_MIN_ZOOM = 0.25;
const MAX_ZOOM = 8;
const MAX_PIXEL_SCALE = 4;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const mix = (from: number, to: number, progress: number) =>
  from + (to - from) * progress;

export function normalizeAngle(angle: number): number {
  const turned = ((angle % 360) + 360) % 360;
  return turned > 180 ? turned - 360 : turned;
}

export function snapAngle(angle: number, threshold = SNAP_DEGREES): number {
  const quarter = Math.round(angle / 90) * 90;
  return normalizeAngle(
    Math.abs(angle - quarter) <= threshold ? quarter : angle,
  );
}

function rotationOf(angle: number): { cos: number; sin: number } {
  const turned = ((angle % 360) + 360) % 360;
  if (turned === 0) return { cos: 1, sin: 0 };
  if (turned === 90) return { cos: 0, sin: 1 };
  if (turned === 180) return { cos: -1, sin: 0 };
  if (turned === 270) return { cos: 0, sin: -1 };
  const radians = (turned * Math.PI) / 180;
  return { cos: Math.cos(radians), sin: Math.sin(radians) };
}

function turnedBox(box: Size, angle: number): Size {
  const { cos, sin } = rotationOf(angle);
  const c = Math.abs(cos);
  const s = Math.abs(sin);
  return {
    width: box.width * c + box.height * s,
    height: box.width * s + box.height * c,
  };
}

export function baseScale(
  image: Size,
  frame: Size,
  angle: number,
  fit: CropFit,
): number {
  if (fit === "contain") {
    const box = turnedBox(image, angle);
    return Math.min(frame.width / box.width, frame.height / box.height);
  }
  const box = turnedBox(frame, angle);
  return Math.max(box.width / image.width, box.height / image.height);
}

export function viewScale(view: CropView, image: Size, frame: Size): number {
  return baseScale(image, frame, view.angle, view.fit) * view.zoom;
}

export function zoomRange(
  view: CropView,
  image: Size,
  frame: Size,
): { min: number; max: number } {
  return {
    min: view.fit === "contain" ? CONTAIN_MIN_ZOOM : 1,
    max: Math.max(
      MAX_ZOOM,
      MAX_PIXEL_SCALE / baseScale(image, frame, view.angle, view.fit),
    ),
  };
}

function toSource(view: CropView, scale: number, shift: Point): Point {
  const { cos, sin } = rotationOf(view.angle);
  const x = (shift.x * cos + shift.y * sin) / scale;
  const y = (shift.y * cos - shift.x * sin) / scale;
  return { x: view.flipX ? -x : x, y: view.flipY ? -y : y };
}

function toFrame(view: CropView, scale: number, shift: Point): Point {
  const { cos, sin } = rotationOf(view.angle);
  const x = (view.flipX ? -shift.x : shift.x) * scale;
  const y = (view.flipY ? -shift.y : shift.y) * scale;
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

export function clampView(view: CropView, image: Size, frame: Size): CropView {
  const range = zoomRange(view, image, frame);
  const zoom = clamp(view.zoom, range.min, range.max);
  const scale = baseScale(image, frame, view.angle, view.fit) * zoom;

  if (view.fit === "cover") {
    const box = turnedBox(frame, view.angle);
    const halfWidth = Math.min(image.width, box.width / scale) / 2;
    const halfHeight = Math.min(image.height, box.height / scale) / 2;
    return {
      ...view,
      zoom,
      x: clamp(view.x, halfWidth, image.width - halfWidth),
      y: clamp(view.y, halfHeight, image.height - halfHeight),
    };
  }

  const middle = { x: image.width / 2, y: image.height / 2 };
  const box = turnedBox(image, view.angle);
  const limitX = Math.abs(frame.width - box.width * scale) / 2;
  const limitY = Math.abs(frame.height - box.height * scale) / 2;
  const shift = toFrame(view, scale, {
    x: middle.x - view.x,
    y: middle.y - view.y,
  });
  const back = toSource(view, scale, {
    x: clamp(shift.x, -limitX, limitX),
    y: clamp(shift.y, -limitY, limitY),
  });
  return { ...view, zoom, x: middle.x - back.x, y: middle.y - back.y };
}

export function initialView(image: Size): CropView {
  return {
    x: image.width / 2,
    y: image.height / 2,
    zoom: 1,
    angle: 0,
    flipX: false,
    flipY: false,
    fit: "cover",
  };
}

export function panView(
  view: CropView,
  image: Size,
  frame: Size,
  shift: Point,
): CropView {
  const moved = toSource(view, viewScale(view, image, frame), shift);
  return clampView(
    { ...view, x: view.x - moved.x, y: view.y - moved.y },
    image,
    frame,
  );
}

export function zoomView(
  view: CropView,
  image: Size,
  frame: Size,
  factor: number,
  at: Point = { x: 0, y: 0 },
): CropView {
  const range = zoomRange(view, image, frame);
  const zoom = clamp(view.zoom * factor, range.min, range.max);
  const before = viewScale(view, image, frame);
  const after = (before / view.zoom) * zoom;
  const from = toSource(view, before, at);
  const to = toSource(view, after, at);
  return clampView(
    { ...view, zoom, x: view.x + from.x - to.x, y: view.y + from.y - to.y },
    image,
    frame,
  );
}

export function rotateView(
  view: CropView,
  image: Size,
  frame: Size,
  angle: number,
): CropView {
  return clampView({ ...view, angle: normalizeAngle(angle) }, image, frame);
}

export function flipView(view: CropView, axis: "x" | "y"): CropView {
  const angle = normalizeAngle(-view.angle);
  return axis === "x"
    ? { ...view, angle, flipX: !view.flipX }
    : { ...view, angle, flipY: !view.flipY };
}

export function fitView(view: CropView, image: Size, fit: CropFit): CropView {
  return {
    ...view,
    fit,
    zoom: 1,
    x: image.width / 2,
    y: image.height / 2,
  };
}

export function blendViews(
  from: CropView,
  to: CropView,
  image: Size,
  frame: Size,
  progress: number,
): CropView {
  if (progress >= 1) return to;
  const angle = from.angle + normalizeAngle(to.angle - from.angle) * progress;
  const scale = mix(
    viewScale(from, image, frame),
    viewScale(to, image, frame),
    progress,
  );
  const fit = from.fit === to.fit ? to.fit : "contain";
  const blended: CropView = {
    ...to,
    fit,
    angle,
    zoom: scale / baseScale(image, frame, angle, fit),
    x: mix(from.x, to.x, progress),
    y: mix(from.y, to.y, progress),
  };
  return fit === "cover" ? clampView(blended, image, frame) : blended;
}

export function sameView(first: CropView, second: CropView): boolean {
  return (
    first.fit === second.fit &&
    first.flipX === second.flipX &&
    first.flipY === second.flipY &&
    first.angle === second.angle &&
    Math.abs(first.zoom - second.zoom) < 1e-9 &&
    Math.abs(first.x - second.x) < 1e-6 &&
    Math.abs(first.y - second.y) < 1e-6
  );
}

export function viewMatrix(
  view: CropView,
  image: Size,
  frame: Size,
  target: CropTarget,
): Matrix {
  const { cos, sin } = rotationOf(view.angle);
  const scale = viewScale(view, image, frame) * target.scale;
  const flipX = view.flipX ? -1 : 1;
  const flipY = view.flipY ? -1 : 1;
  const a = scale * cos * flipX;
  const b = scale * sin * flipX;
  const c = -scale * sin * flipY;
  const d = scale * cos * flipY;
  return [
    a,
    b,
    c,
    d,
    target.center.x - a * view.x - c * view.y,
    target.center.y - b * view.x - d * view.y,
  ];
}

export function coversFrame(view: CropView, image: Size, frame: Size): boolean {
  const scale = viewScale(view, image, frame);
  return [-1, 1].every((right) =>
    [-1, 1].every((down) => {
      const corner = toSource(view, scale, {
        x: (right * frame.width) / 2,
        y: (down * frame.height) / 2,
      });
      const x = view.x + corner.x;
      const y = view.y + corner.y;
      const slack = 0.01 / scale;
      return (
        x >= -slack &&
        y >= -slack &&
        x <= image.width + slack &&
        y <= image.height + slack
      );
    }),
  );
}

export function wheelFactor(delta: number, isLineMode: boolean): number {
  const pixels = clamp(isLineMode ? delta * 33 : delta, -120, 120);
  return Math.pow(1.1, -pixels / 100);
}

export function stageFrame(stage: Size, output: Size, margin: number): Size {
  const room = Math.min(
    (stage.width - margin * 2) / output.width,
    (stage.height - margin * 2) / output.height,
  );
  const scale = room >= 1 ? Math.floor(room) : room;
  return { width: output.width * scale, height: output.height * scale };
}
