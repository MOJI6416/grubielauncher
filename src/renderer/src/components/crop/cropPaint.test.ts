import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type Matrix,
  fitView,
  flipView,
  panView,
  rotateView,
  zoomView,
} from "./cropGeometry";
import {
  type CropEdit,
  isBackgroundVisible,
  openEdit,
  paintStage,
  renderCrop,
} from "./cropPaint";
import type { CropPicture } from "./cropPicture";

const output = { width: 256, height: 256 };

interface Draw {
  source: unknown;
  matrix: Matrix;
  isSmooth: boolean;
  alpha: number;
}

function fakeCanvas() {
  const draws: Draw[] = [];
  const fills: string[] = [];
  let matrix: Matrix = [1, 0, 0, 1, 0, 0];
  const context = {
    globalAlpha: 1,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "low",
    fillStyle: "",
    save: () => undefined,
    restore: () => {
      matrix = [1, 0, 0, 1, 0, 0];
    },
    transform: (...next: Matrix) => {
      matrix = next;
    },
    drawImage: (source: unknown) => {
      draws.push({
        source,
        matrix,
        isSmooth: context.imageSmoothingEnabled,
        alpha: context.globalAlpha,
      });
    },
    fillRect: () => {
      fills.push(context.fillStyle);
    },
    clearRect: () => undefined,
    beginPath: () => undefined,
    rect: () => undefined,
    clip: () => undefined,
  };
  const canvas = { width: 0, height: 0, getContext: () => context };
  return { canvas: canvas as unknown as HTMLCanvasElement, draws, fills };
}

function picture(change: Partial<CropPicture> = {}): CropPicture {
  return {
    width: 1920,
    height: 1080,
    image: "image" as unknown as HTMLImageElement,
    reduced: null,
    color: [10, 20, 30],
    blurred: "blurred" as unknown as HTMLCanvasElement,
    isTransparent: false,
    isPixelArt: false,
    ...change,
  };
}

function drawn(edit: CropEdit) {
  const fake = fakeCanvas();
  renderCrop(edit, output, fake.canvas);
  return fake;
}

describe("crop painting", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { devicePixelRatio: 1 });
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("previews exactly what the frame on the stage shows", () => {
    const image = picture();
    let view = rotateView(openEdit(image).view, image, output, 33);
    view = zoomView(flipView(view, "x"), image, output, 1.7);
    view = panView(view, image, output, { x: 40, y: -25 });
    const edit = { ...openEdit(image), view };

    const [result] = drawn(edit).draws;
    const stage = fakeCanvas();
    paintStage(
      stage.canvas,
      edit,
      output,
      { width: 456, height: 320 },
      { width: 256, height: 256 },
    );
    const framed = stage.draws.at(-1)!;

    expect(framed.alpha).toBe(1);
    const shift = [0, 0, 0, 0, (456 - 256) / 2, (320 - 256) / 2];
    framed.matrix.forEach((value, index) =>
      expect(value - shift[index]).toBeCloseTo(result.matrix[index], 6),
    );
  });

  it("puts the colour and the blurred copy under the picture", () => {
    const image = picture({ isTransparent: true });
    const edit = openEdit(image);

    expect(drawn(edit).fills).toEqual([]);
    expect(drawn(edit).draws.map((draw) => draw.source)).toEqual(["image"]);

    const color = drawn({ ...edit, background: "color" });
    expect(color.fills).toEqual(["rgb(10 20 30)"]);
    expect(color.draws.map((draw) => draw.source)).toEqual(["image"]);

    const blur = drawn({ ...edit, background: "blur" });
    expect(blur.fills).toEqual(["rgb(10 20 30)"]);
    expect(blur.draws.map((draw) => draw.source)).toEqual(["blurred", "image"]);
  });

  it("offers a background only when it can be seen", () => {
    const opaque = openEdit(picture());
    expect(isBackgroundVisible(opaque, output)).toBe(false);
    expect(
      isBackgroundVisible(
        { ...opaque, view: fitView(opaque.view, opaque.picture, "contain") },
        output,
      ),
    ).toBe(true);
    expect(
      isBackgroundVisible(openEdit(picture({ isTransparent: true })), output),
    ).toBe(true);
  });

  it("turns smoothing off by itself for pixel art and lets it back on", () => {
    const art = openEdit(picture({ width: 16, height: 16, isPixelArt: true }));
    expect(drawn(art).draws[0].isSmooth).toBe(false);
    expect(drawn({ ...art, isPixelated: false }).draws[0].isSmooth).toBe(true);
    expect(drawn(openEdit(picture())).draws[0].isSmooth).toBe(true);
  });

  it("draws a huge picture from its smaller copy unless pixels must stay", () => {
    const reduced = { width: 2048, height: 2048 } as ImageBitmap;
    const huge = openEdit(picture({ width: 8000, height: 8000, reduced }));
    expect(drawn(huge).draws[0].source).toBe(reduced);
    expect(drawn({ ...huge, isPixelated: true }).draws[0].source).toBe("image");

    const close = zoomView(huge.view, huge.picture, output, 12);
    expect(drawn({ ...huge, view: close }).draws[0].source).toBe("image");
  });
});
