import {
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import type { ConnectivityGroup } from "@/types/Connectivity";
import {
  Box,
  Check,
  CircleHelp,
  CloudDownload,
  Coffee,
  Layers,
  Monitor,
  Puzzle,
  TriangleAlert,
  WifiOff,
} from "@/components/icons";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { PingBars } from "@renderer/features/servers/ServerVisuals";
import { BrandMark } from "@renderer/shell/BrandMark";
import { formatNumber } from "@renderer/utilities/numbers";
import { usePageVisible } from "@renderer/utilities/usePageVisible";
import {
  averageLatency,
  latencyBars,
  linkResults,
  linkState,
  type ConnectivityGroupRow,
  type ConnectivityGroupView,
  type ConnectivityLinks,
  type ConnectivityOutcome,
  type ConnectivityTone,
  type LinkState,
} from "./connectivityModel";
import { REACH_MS, RETURN_MS } from "./linkFlight";
import {
  RING_RADIUS,
  shapeLinks,
  splitSides,
  type LinkSide,
  type Point,
} from "./linkGeometry";
import { useLinkFlights } from "./useLinkFlights";

type Glyph = ComponentType<{ className?: string }>;

const GROUP_ICONS: Record<ConnectivityGroup, Glyph> = {
  grubie: BrandMark,
  minecraft: Box,
  mirror: CloudDownload,
  mods: Puzzle,
  loaders: Layers,
  java: Coffee,
};

const OUTCOME_ICONS: Record<ConnectivityOutcome, Glyph> = {
  ok: Check,
  partial: TriangleAlert,
  offline: WifiOff,
  empty: CircleHelp,
};

export const TONE_TEXT: Record<ConnectivityTone, string> = {
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
};

const LATENCY_TEXT: Record<LinkState, string> = {
  idle: "text-faint",
  out: "text-faint",
  ok: "text-muted-foreground",
  slow: "text-warning",
  fail: "text-destructive",
};

interface SceneLayout {
  center: Point;
  ports: Record<string, Point>;
}

function centerWithin(node: HTMLElement, root: HTMLElement): Point {
  const point = { x: node.offsetWidth / 2, y: node.offsetHeight / 2 };
  let current: Element | null = node;
  while (current instanceof HTMLElement && current !== root) {
    point.x += current.offsetLeft;
    point.y += current.offsetTop;
    current = current.offsetParent;
  }
  return point;
}

function measureScene(scene: HTMLElement): SceneLayout {
  const ports: Record<string, Point> = {};
  for (const node of scene.querySelectorAll<HTMLElement>("[data-link-port]")) {
    ports[node.dataset.linkPort ?? ""] = centerWithin(node, scene);
  }
  return {
    center: { x: scene.offsetWidth / 2, y: scene.offsetHeight / 2 },
    ports,
  };
}

function useSceneLayout(
  scene: RefObject<HTMLElement | null>,
  rowCount: number,
): SceneLayout | null {
  const [layout, setLayout] = useState<SceneLayout | null>(null);

  useLayoutEffect(() => {
    const node = scene.current;
    if (!node) return;

    const measure = () => setLayout(measureScene(node));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [scene, rowCount]);

  return layout;
}

function rowHint({ name, result }: ConnectivityGroupRow): string {
  if (!result) return name;
  return result.error ? `${result.target} — ${result.error}` : result.target;
}

function LinkRow({
  row,
  state,
  side,
}: {
  row: ConnectivityGroupRow;
  state: LinkState;
  side: LinkSide;
}) {
  const { t } = useTranslation();
  const latency = row.result?.ok ? (row.result.latencyMs ?? 0) : null;

  return (
    <Hint variant="text" content={rowHint(row)}>
      <li
        data-state={state}
        className="link-row relative flex h-5.5 items-center gap-2 text-xs"
      >
        <span
          data-link-port={row.id}
          aria-hidden
          className={cn(
            "link-port absolute inset-y-0 my-auto size-2 rounded-full",
            side === "left" ? "-right-4" : "-left-4",
          )}
        />
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            row.result ? "text-foreground" : "text-faint",
          )}
        >
          {row.name}
        </span>
        <span className={cn("shrink-0 tabular-nums", LATENCY_TEXT[state])}>
          {latency !== null
            ? t("settings.connectivity.latency", {
                value: formatNumber(latency),
              })
            : row.result
              ? t("settings.connectivity.unreachable")
              : null}
        </span>
        {state !== "fail" && (
          <PingBars
            bars={latencyBars(latency)}
            tone={state === "slow" ? "warning" : "success"}
            className="link-bars shrink-0"
          />
        )}
      </li>
    </Hint>
  );
}

function LinkCard({
  view,
  links,
  side,
}: {
  view: ConnectivityGroupView;
  links: ConnectivityLinks;
  side: LinkSide;
}) {
  const { t } = useTranslation();
  const Icon = GROUP_ICONS[view.group];
  const title = t(`settings.connectivity.groups.${view.group}`);

  return (
    <section className="surface-lit rounded-xl bg-surface-2 px-3 py-2">
      <header className="flex h-6 items-center gap-2">
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <Hint content={title} variant="text" truncatedOnly>
          <h3 className="min-w-0 flex-1 truncate text-xs font-medium text-muted-foreground">
            {title}
          </h3>
        </Hint>
        <span
          className={cn(
            "shrink-0 text-xs tabular-nums",
            view.okCount === view.total
              ? "text-success"
              : view.results.length < view.total
                ? "text-faint"
                : "text-destructive",
          )}
        >
          {view.okCount}/{view.total}
        </span>
      </header>
      <ul>
        {view.rows.map((row) => (
          <LinkRow
            key={row.id}
            row={row}
            state={linkState(links[row.id])}
            side={side}
          />
        ))}
      </ul>
    </section>
  );
}

function LinkCore({
  views,
  links,
  isTesting,
  isPulsing,
  outcome,
  tone,
}: {
  views: ConnectivityGroupView[];
  links: ConnectivityLinks;
  isTesting: boolean;
  isPulsing: boolean;
  outcome: ConnectivityOutcome;
  tone: ConnectivityTone;
}) {
  const { t } = useTranslation();
  const total = views.reduce((sum, view) => sum + view.total, 0);
  const reached = views.reduce((sum, view) => sum + view.okCount, 0);
  const average = isTesting ? null : averageLatency(linkResults(links));
  const Icon = isTesting ? Monitor : OUTCOME_ICONS[outcome];
  const caption =
    average === null
      ? t("settings.connectivity.computer")
      : t("settings.connectivity.average", {
          value: t("settings.connectivity.latency", {
            value: formatNumber(average),
          }),
        });

  return (
    <div className="relative flex items-center justify-center">
      {isPulsing && (
        <span
          key={isTesting ? "testing" : outcome}
          aria-hidden
          data-once={!isTesting || undefined}
          className={cn(
            "link-pulse",
            isTesting ? "text-info" : TONE_TEXT[tone],
          )}
          style={{ width: RING_RADIUS * 2, height: RING_RADIUS * 2 }}
        />
      )}
      <div className="surface-lit relative flex size-36 flex-col items-center justify-center rounded-full bg-surface-2">
        <span
          key={isTesting ? "testing" : outcome}
          className={cn(
            "link-pop",
            isTesting ? "text-muted-foreground" : TONE_TEXT[tone],
          )}
        >
          <Icon className="size-8" />
        </span>
        <span className="mt-1 text-xl font-semibold tabular-nums">
          {reached}
          <span className="text-sm font-normal text-faint">/{total}</span>
        </span>
        <Hint content={caption} variant="text" truncatedOnly>
          <span className="max-w-30 truncate text-xs text-muted-foreground">
            {caption}
          </span>
        </Hint>
      </div>
    </div>
  );
}

export function LinkScene({
  views,
  links,
  isTesting,
  outcome,
  tone,
}: {
  views: ConnectivityGroupView[];
  links: ConnectivityLinks;
  isTesting: boolean;
  outcome: ConnectivityOutcome;
  tone: ConnectivityTone;
}) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const wiresRef = useRef<SVGSVGElement>(null);
  const reduced = useReducedMotionPreference();
  const visible = usePageVisible();
  const isMoving = visible && !reduced;
  const sides = splitSides(views);
  const rowCount = views.reduce((sum, view) => sum + view.rows.length, 0);
  const layout = useSceneLayout(sceneRef, rowCount);

  useLinkFlights(wiresRef, links, isMoving);

  const shapes = layout
    ? (["left", "right"] as const).flatMap((side) =>
        shapeLinks({
          center: layout.center,
          side,
          groups: sides[side].map((view) => view.rows.map((row) => row.id)),
          ports: layout.ports,
        }),
      )
    : [];

  const column = (side: LinkSide) => (
    <div className="relative flex min-w-0 flex-col justify-between gap-2">
      {sides[side].map((view) => (
        <LinkCard key={view.group} view={view} links={links} side={side} />
      ))}
    </div>
  );

  return (
    <div
      ref={sceneRef}
      data-calm={!isTesting || undefined}
      className="link-scene relative grid min-h-100 grid-cols-[minmax(0,1fr)_24rem_minmax(0,1fr)]"
      style={
        {
          "--link-reach": `${reduced ? 0 : REACH_MS}ms`,
          "--link-return": `${reduced ? 0 : RETURN_MS}ms`,
        } as CSSProperties
      }
    >
      <svg
        ref={wiresRef}
        aria-hidden
        className="pointer-events-none absolute inset-0 size-full overflow-visible"
      >
        {shapes.map((shape) => (
          <g
            key={shape.id}
            data-link={shape.id}
            data-state={linkState(links[shape.id])}
          >
            <path className="link-segment" d={shape.segment} />
            <path className="link-base" d={shape.line} pathLength={100} />
            <path className="link-fill" d={shape.line} pathLength={100} />
            <path className="link-cut" d={shape.line} pathLength={100} />
            <path
              className="link-comet link-trail"
              d={shape.line}
              pathLength={100}
            />
            <path
              className="link-comet link-trail-near"
              d={shape.line}
              pathLength={100}
            />
            <path
              className="link-comet link-head"
              d={shape.line}
              pathLength={100}
            />
            <path
              className="link-break"
              d="M-3.5 -3.5 3.5 3.5M3.5 -3.5 -3.5 3.5"
              transform={`translate(${shape.breakPoint.x.toFixed(1)} ${shape.breakPoint.y.toFixed(1)})`}
            />
          </g>
        ))}
      </svg>
      {column("left")}
      <LinkCore
        views={views}
        links={links}
        isTesting={isTesting}
        isPulsing={isMoving && (isTesting || outcome === "ok")}
        outcome={outcome}
        tone={tone}
      />
      {column("right")}
    </div>
  );
}
