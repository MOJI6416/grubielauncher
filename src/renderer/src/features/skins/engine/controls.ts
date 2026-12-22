import { clamp } from "./math";
import { dollyFactor, orbit, turnPerPixel, type Camera } from "./camera";

export interface PointerTool {
  down(event: PointerEvent): boolean;
  move(event: PointerEvent): void;
  up(event: PointerEvent): void;
}

export interface OrbitTarget {
  camera: Camera;
  minDistance: number;
  maxDistance: number;
  interactive: boolean;
  tool: PointerTool | null;
  turntable: boolean;
  viewHeight(): number;
  turnActors(angle: number): void;
  moved(): void;
}

const MAIN_BUTTON = 0;
const WHEEL_BUTTON = 1;
const SECONDARY_BUTTON = 2;
const DRAG_DOLLY_PX = 100;

type Drag = "orbit" | "dolly" | "tool" | null;

export class OrbitControls {
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private drag: Drag = null;
  private pinch = 0;

  constructor(
    private readonly element: HTMLElement,
    private readonly target: OrbitTarget,
  ) {
    element.style.touchAction = "none";
    element.addEventListener("pointerdown", this.onDown);
    element.addEventListener("pointermove", this.onMove);
    element.addEventListener("pointerup", this.onUp);
    element.addEventListener("pointercancel", this.onUp);
    element.addEventListener("wheel", this.onWheel, { passive: false });
    element.addEventListener("contextmenu", this.onContextMenu);
  }

  get dragging(): boolean {
    return this.drag !== null;
  }

  dispose(): void {
    const { element } = this;
    element.removeEventListener("pointerdown", this.onDown);
    element.removeEventListener("pointermove", this.onMove);
    element.removeEventListener("pointerup", this.onUp);
    element.removeEventListener("pointercancel", this.onUp);
    element.removeEventListener("wheel", this.onWheel);
    element.removeEventListener("contextmenu", this.onContextMenu);
    this.pointers.clear();
    this.drag = null;
  }

  private readonly onDown = (event: PointerEvent): void => {
    if (!this.target.interactive) return;
    if (this.pointers.size === 0) {
      this.drag = this.startDrag(event);
      if (!this.drag) return;
    }
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.element.setPointerCapture(event.pointerId);
    if (this.pointers.size === 2 && this.drag !== "tool") {
      this.pinch = this.pinchDistance();
    }
    this.target.moved();
  };

  private startDrag(event: PointerEvent): Drag {
    if (event.button === MAIN_BUTTON && this.target.tool?.down(event)) {
      return "tool";
    }
    if (event.button === MAIN_BUTTON || event.button === SECONDARY_BUTTON) {
      return "orbit";
    }

    return event.button === WHEEL_BUTTON ? "dolly" : null;
  }

  private readonly onMove = (event: PointerEvent): void => {
    if (this.drag === "tool" || this.pointers.size === 0) {
      if (this.target.interactive) this.target.tool?.move(event);
      return;
    }
    const previous = this.pointers.get(event.pointerId);
    if (!previous) return;

    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (this.pointers.size >= 2) {
      const next = this.pinchDistance();
      if (this.pinch > 0 && next > 0) this.dolly(this.pinch / next);
      this.pinch = next;
    } else if (this.drag === "dolly") {
      this.dolly(Math.pow(0.95, -dy / (DRAG_DOLLY_PX / 10)));
    } else {
      const { target } = this;
      const height = target.viewHeight();
      if (target.turntable) target.turnActors(dx * turnPerPixel(height));
      orbit(target.camera, target.turntable ? 0 : dx, dy, height);
    }
    this.target.moved();
  };

  private readonly onUp = (event: PointerEvent): void => {
    if (!this.pointers.delete(event.pointerId)) return;
    this.element.releasePointerCapture?.(event.pointerId);
    if (this.pointers.size > 0) return;
    if (this.drag === "tool") this.target.tool?.up(event);
    this.drag = null;
    this.target.moved();
  };

  private readonly onWheel = (event: WheelEvent): void => {
    if (!this.target.interactive) return;
    event.preventDefault();
    this.dolly(dollyFactor(event.deltaY));
    this.target.moved();
  };

  private readonly onContextMenu = (event: Event): void => {
    if (this.target.interactive) event.preventDefault();
  };

  private pinchDistance(): number {
    const [a, b] = [...this.pointers.values()];

    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private dolly(factor: number): void {
    const { camera, minDistance, maxDistance } = this.target;
    camera.distance = clamp(camera.distance * factor, minDistance, maxDistance);
  }
}
