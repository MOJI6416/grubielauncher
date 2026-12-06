import { useCallback, useEffect, useRef, useState } from "react";
import { useAtomValue } from "jotai";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import { cn } from "@/lib/utils";
import {
  BAT_DOWN,
  BAT_UP,
  FIR_TREE,
  PUMPKIN,
  SNOW_DRIFT,
  cobwebPath,
  spriteRuns,
  spriteSize,
  type Sprite,
} from "./sprites";
import { batFlockRequestAtom, seasonalEventAtom } from "./seasonalStore";

const COBWEB = cobwebPath();
const FLOCK_LIMIT = 2;
const PATH_STEPS = 14;
const FIRST_FLIGHT_MS = 9000;
const BAT_SCALE = 2;
const CORNER_HEIGHT = 64;
const CORNER_WEB_MIN_WIDTH = 120;

export function PixelSprite({
  sprite,
  scale = 1,
  className,
}: {
  sprite: Sprite;
  scale?: number;
  className?: string;
}) {
  const { width, height } = spriteSize(sprite);

  return (
    <svg
      aria-hidden
      focusable="false"
      width={width * scale}
      height={height * scale}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      className={className}
    >
      {spriteRuns(sprite).map((run) => (
        <rect
          key={`${run.x}:${run.y}`}
          x={run.x}
          y={run.y}
          width={run.width}
          height={1}
          fill={run.fill}
        />
      ))}
    </svg>
  );
}

function Cobweb({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox="0 0 100 100"
      className={cn("seasonal-web pointer-events-none absolute", className)}
    >
      <path
        d={COBWEB}
        fill="none"
        stroke="currentColor"
        strokeWidth={1}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function SeasonalBackdrop() {
  const event = useAtomValue(seasonalEventAtom);
  if (!event) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      {event.id === "winter" ? (
        <>
          <div className="winter-snow winter-snow-far" />
          <div className="winter-snow winter-snow-mid" />
          <div className="winter-snow winter-snow-near" />
        </>
      ) : (
        <>
          <Cobweb className="right-0 bottom-0 size-32 rotate-180" />
          <SeasonalBats isPeak={event.isPeak} />
        </>
      )}
    </div>
  );
}

const CORNER_CONTENT = "button, a, img, svg, p, input";

function useFreeCorner(enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [corner, setCorner] = useState({ free: false, wide: false });

  useEffect(() => {
    const floor = ref.current;
    const column = floor?.previousElementSibling;
    if (!enabled || !floor || !column) return;

    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const bottom = floor.getBoundingClientRect().top;
        const top = bottom - CORNER_HEIGHT;
        const blocked = [...column.querySelectorAll(CORNER_CONTENT)].some(
          (element) => {
            const rect = element.getBoundingClientRect();
            return rect.height > 0 && rect.bottom > top && rect.top < bottom;
          },
        );
        const wide = floor.clientWidth >= CORNER_WEB_MIN_WIDTH;
        setCorner((current) =>
          current.free === !blocked && current.wide === wide
            ? current
            : { free: !blocked, wide },
        );
      });
    };

    check();
    const resize = new ResizeObserver(check);
    resize.observe(column);
    resize.observe(floor);
    const mutation = new MutationObserver(check);
    mutation.observe(column, { childList: true, subtree: true });
    column.addEventListener("scroll", check, true);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutation.disconnect();
      column.removeEventListener("scroll", check, true);
    };
  }, [enabled]);

  return { ref, ...corner };
}

export function SeasonalSidebarCorner() {
  const event = useAtomValue(seasonalEventAtom);
  const { ref, free, wide } = useFreeCorner(event !== null);

  if (!event) return null;

  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none relative h-0 shrink-0"
    >
      {free && (
        <div
          className="absolute inset-x-0 bottom-0 -z-10 overflow-hidden"
          style={{ height: CORNER_HEIGHT }}
        >
          {event.id === "halloween" ? (
            <>
              {wide && (
                <Cobweb className="right-0 bottom-0 size-16 rotate-180" />
              )}
              <PixelSprite
                sprite={PUMPKIN}
                scale={2}
                className="absolute bottom-1 left-4"
              />
            </>
          ) : (
            <>
              {wide && (
                <PixelSprite
                  sprite={SNOW_DRIFT}
                  scale={3}
                  className="absolute bottom-0 left-0"
                />
              )}
              <PixelSprite
                sprite={FIR_TREE}
                scale={2}
                className={cn(
                  "absolute",
                  wide ? "right-5 bottom-1" : "bottom-1 left-4",
                )}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}

interface BatFlight {
  key: string;
  fromLeft: boolean;
  startY: number;
  endY: number;
  waves: number;
  amplitude: number;
  duration: number;
  delay: number;
  scale: number;
}

interface Flock {
  id: number;
  width: number;
  bats: BatFlight[];
}

function between(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function makeFlock(id: number, width: number, height: number): Flock {
  const fromLeft = Math.random() < 0.5;
  const startY = between(0.5, 0.95) * height;
  const endY = startY - between(0.2, 0.45) * height;
  const size = 2 + Math.floor(Math.random() * 3);

  return {
    id,
    width,
    bats: Array.from({ length: size }, (_, index) => ({
      key: `${id}:${index}`,
      fromLeft,
      startY: startY + between(-36, 36),
      endY: endY + between(-48, 48),
      waves: between(1.5, 3),
      amplitude: between(8, 22),
      duration: between(5200, 7200),
      delay: index * between(160, 420),
      scale: between(0.9, 1.3),
    })),
  };
}

function flockLifetime(flock: Flock): number {
  return Math.max(...flock.bats.map((bat) => bat.delay + bat.duration)) + 250;
}

function flightKeyframes(flight: BatFlight, width: number): Keyframe[] {
  const margin = 48;
  const from = flight.fromLeft ? -margin : width + margin;
  const to = flight.fromLeft ? width + margin : -margin;

  return Array.from({ length: PATH_STEPS + 1 }, (_, step) => {
    const progress = step / PATH_STEPS;
    const x = from + (to - from) * progress;
    const y =
      flight.startY +
      (flight.endY - flight.startY) * progress +
      Math.sin(progress * Math.PI * 2 * flight.waves) * flight.amplitude;
    return {
      transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${flight.scale.toFixed(2)})`,
    };
  });
}

function nextFlightDelay(isPeak: boolean): number {
  return isPeak ? between(25_000, 55_000) : between(70_000, 160_000);
}

function Bat({ flight, width }: { flight: BatFlight; width: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const animation = element.animate(flightKeyframes(flight, width), {
      duration: flight.duration,
      delay: flight.delay,
      easing: "linear",
      fill: "both",
    });

    return () => animation.cancel();
  }, [flight, width]);

  return (
    <div ref={ref} className="absolute top-0 left-0 will-change-transform">
      <div className="halloween-bat">
        <PixelSprite sprite={BAT_UP} scale={BAT_SCALE} />
        <PixelSprite sprite={BAT_DOWN} scale={BAT_SCALE} />
      </div>
    </div>
  );
}

function SeasonalBats({ isPeak }: { isPeak: boolean }) {
  const request = useAtomValue(batFlockRequestAtom);
  const reducedMotion = useReducedMotionPreference() === true;
  const [flocks, setFlocks] = useState<Flock[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Set<number>());
  const box = useRef<HTMLDivElement>(null);
  const firstRequest = useRef(request);

  const canFly = !reducedMotion;

  const launch = useCallback(() => {
    const element = box.current;
    if (!element || document.visibilityState !== "visible") return;

    nextId.current += 1;
    const flock = makeFlock(
      nextId.current,
      element.clientWidth,
      element.clientHeight,
    );

    setFlocks((current) =>
      current.length >= FLOCK_LIMIT ? current : [...current, flock],
    );

    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setFlocks((current) => current.filter((item) => item.id !== flock.id));
    }, flockLifetime(flock));
    timers.current.add(timer);
  }, []);

  useEffect(() => {
    if (!canFly) return;

    let timer = 0;
    const schedule = (delay: number) => {
      timer = window.setTimeout(() => {
        launch();
        schedule(nextFlightDelay(isPeak));
      }, delay);
    };

    schedule(FIRST_FLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [canFly, isPeak, launch]);

  useEffect(() => {
    if (request !== firstRequest.current && canFly) launch();
  }, [request, canFly, launch]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) window.clearTimeout(timer);
      pending.clear();
    };
  }, []);

  if (!canFly) return null;

  return (
    <div ref={box} className="absolute inset-0">
      {flocks.flatMap((flock) =>
        flock.bats.map((bat) => (
          <Bat key={bat.key} flight={bat} width={flock.width} />
        )),
      )}
    </div>
  );
}
