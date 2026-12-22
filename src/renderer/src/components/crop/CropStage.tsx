import {
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import {
  type CropView,
  type Point,
  type Size,
  blendViews,
  stageFrame,
  wheelFactor,
} from "./cropGeometry";
import { type CropEdit, paintStage } from "./cropPaint";

const FRAME_MARGIN = 24;
const ANIMATION_MS = 180;

const middle = (points: Point[]): Point => ({
  x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
  y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
});

const spread = ([first, second]: Point[]): number =>
  second ? Math.hypot(first.x - second.x, first.y - second.y) : 0;

export function CropStage({
  edit,
  output,
  isAnimated,
  isLocked,
  label,
  onPan,
  onZoom,
}: {
  edit: CropEdit;
  output: Size;
  isAnimated: boolean;
  isLocked: boolean;
  label: string;
  onPan: (shift: Point, gesture: string) => void;
  onZoom: (factor: number, at: Point, gesture?: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const shownRef = useRef<CropEdit | null>(null);
  const pointersRef = useRef(new Map<number, Point>());
  const gestureRef = useRef("");
  const isMotionReduced = useReducedMotionPreference();
  const [stage, setStage] = useState<Size | null>(null);
  const [isDragging, setDragging] = useState(false);
  const { picture, view } = edit;

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(([entry]) =>
      setStage({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(canvas);
    setStage({ width: canvas.clientWidth, height: canvas.clientHeight });
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !stage || !stage.width || !stage.height) return;
    const frame = stageFrame(stage, output, FRAME_MARGIN);
    const paint = (shown: CropView) => {
      const next = { ...edit, view: shown };
      shownRef.current = next;
      paintStage(canvas, next, output, stage, frame);
    };

    const previous = shownRef.current;
    if (!isAnimated || isMotionReduced || previous?.picture !== picture) {
      paint(view);
      return;
    }

    const from = previous.view;
    const startedAt = performance.now();
    let request = 0;
    const step = () => {
      const progress = Math.min(
        1,
        (performance.now() - startedAt) / ANIMATION_MS,
      );
      const eased = 1 - Math.pow(1 - progress, 3);
      paint(blendViews(from, view, picture, output, eased));
      if (progress < 1) request = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(request);
  }, [edit, isAnimated, isMotionReduced, output, picture, stage, view]);

  const unit = stage
    ? stageFrame(stage, output, FRAME_MARGIN).width / output.width
    : 1;

  const fromCenter = (clientX: number, clientY: number): Point => {
    const box = canvasRef.current?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return {
      x: (clientX - box.left - box.width / 2) / unit,
      y: (clientY - box.top - box.height / 2) / unit,
    };
  };

  const zoomByWheel = useLatestRef((event: WheelEvent) => {
    event.preventDefault();
    if (isLocked || !event.deltaY) return;
    onZoom(
      wheelFactor(event.deltaY, event.deltaMode === WheelEvent.DOM_DELTA_LINE),
      fromCenter(event.clientX, event.clientY),
    );
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => zoomByWheel.current(event);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [zoomByWheel]);

  const startDrag = (event: PointerEvent<HTMLCanvasElement>) => {
    if (isLocked || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(
      event.pointerId,
      fromCenter(event.clientX, event.clientY),
    );
    if (pointersRef.current.size === 1) {
      gestureRef.current = `drag:${event.timeStamp}`;
    }
    setDragging(true);
  };

  const drag = (event: PointerEvent<HTMLCanvasElement>) => {
    const pointers = pointersRef.current;
    if (isLocked || !pointers.has(event.pointerId)) return;
    const before = [...pointers.values()];
    pointers.set(event.pointerId, fromCenter(event.clientX, event.clientY));
    const after = [...pointers.values()];
    const from = middle(before);
    const to = middle(after);
    onPan({ x: to.x - from.x, y: to.y - from.y }, gestureRef.current);
    if (spread(before) > 0 && spread(after) > 0) {
      onZoom(spread(after) / spread(before), to, gestureRef.current);
    }
  };

  const endDrag = (event: PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(event.pointerId);
    setDragging(pointersRef.current.size > 0);
  };

  const frame = stage ? stageFrame(stage, output, FRAME_MARGIN) : null;

  return (
    <>
      <canvas
        ref={canvasRef}
        role="application"
        tabIndex={0}
        aria-label={label}
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className={cn(
          "block size-full touch-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          isLocked
            ? "cursor-default"
            : isDragging
              ? "cursor-grabbing"
              : "cursor-grab",
        )}
      />
      {frame && (
        <span
          aria-hidden
          style={{ width: frame.width, height: frame.height }}
          className="pointer-events-none absolute top-1/2 left-1/2 grid -translate-x-1/2 -translate-y-1/2 grid-cols-3 grid-rows-3 ring-2 ring-foreground/80"
        >
          {Array.from({ length: 9 }, (_, index) => (
            <span
              key={index}
              className={cn(
                "border-foreground/25",
                index % 3 < 2 && "border-r",
                index < 6 && "border-b",
              )}
            />
          ))}
        </span>
      )}
    </>
  );
}
