import {
  type CropTarget,
  type CropView,
  type Size,
  viewMatrix,
  viewScale,
} from "./cropGeometry";
import type { CropPicture } from "./cropPicture";

const OUTSIDE_ALPHA = 0.3;
const CHECKER_CELL = 8;

export interface CropEdit {
  picture: CropPicture;
  view: CropView;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas_unavailable");
  return context;
}

function paintPicture(
  context: CanvasRenderingContext2D,
  { picture, view }: CropEdit,
  output: Size,
  target: CropTarget,
): void {
  const { image, reduced, width, height } = picture;
  const scale = viewScale(view, picture, output) * target.scale;
  const isReducedEnough =
    reduced !== null && (scale * width) / reduced.width <= 0.75;

  context.save();
  context.transform(...viewMatrix(view, picture, output, target));
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(isReducedEnough ? reduced : image, 0, 0, width, height);
  context.restore();
}

export function renderCrop(edit: CropEdit, output: Size): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = output.width;
  canvas.height = output.height;
  paintPicture(context2d(canvas), edit, output, {
    scale: 1,
    center: { x: output.width / 2, y: output.height / 2 },
  });
  return canvas;
}

function paintChecker(
  context: CanvasRenderingContext2D,
  element: HTMLElement,
  rect: { x: number; y: number; width: number; height: number },
  cell: number,
): void {
  const style = getComputedStyle(element);
  context.fillStyle = style.getPropertyValue("--surface-2");
  context.fillRect(rect.x, rect.y, rect.width, rect.height);
  context.fillStyle = style.getPropertyValue("--surface-3");
  for (let row = 0; row * cell < rect.height; row += 1) {
    for (let column = row % 2; column * cell < rect.width; column += 2) {
      context.fillRect(rect.x + column * cell, rect.y + row * cell, cell, cell);
    }
  }
}

export function paintStage(
  canvas: HTMLCanvasElement,
  edit: CropEdit,
  output: Size,
  stage: Size,
  frame: Size,
): void {
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(stage.width * ratio);
  const height = Math.round(stage.height * ratio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const context = context2d(canvas);
  const target: CropTarget = {
    scale: (frame.width / output.width) * ratio,
    center: { x: width / 2, y: height / 2 },
  };
  const rect = {
    x: (width - frame.width * ratio) / 2,
    y: (height - frame.height * ratio) / 2,
    width: frame.width * ratio,
    height: frame.height * ratio,
  };

  context.clearRect(0, 0, width, height);
  context.globalAlpha = OUTSIDE_ALPHA;
  paintPicture(context, edit, output, target);
  context.globalAlpha = 1;

  context.save();
  context.beginPath();
  context.rect(rect.x, rect.y, rect.width, rect.height);
  context.clip();
  context.clearRect(rect.x, rect.y, rect.width, rect.height);
  paintChecker(context, canvas, rect, CHECKER_CELL * ratio);
  paintPicture(context, edit, output, target);
  context.restore();
}
