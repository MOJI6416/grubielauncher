import { useId } from "react";
import { cn } from "@/lib/utils";
import {
  mixHex,
  mixOklab,
  softAmount,
  surfacePalette,
  themePalette,
  zonePalette,
  type ThemeDefinition,
} from "@/shared/themes";
import { BackdropPicture } from "@renderer/components/BackdropPicture";
import { backdropUrl } from "./themesStore";

const WIDTH = 640;
const HEIGHT = 360;
const TOP = 18;
const SIDE = 110;
const MAIN_X = 118;
const MAIN_RIGHT = 632;

const NAV_LABELS = [24, 20, 30, 34, 26, 26, 34];
const DOCK_NAMES = [44, 50, 28, 40, 54];
const ROW_NAMES = [58, 52, 34, 46, 62];
const STATS = [
  { x: 206, value: 52, label: 30 },
  { x: 272, value: 14, label: 26 },
  { x: 313, value: 46, label: 50 },
  { x: 380, value: 52, label: 40 },
];

function Bar({
  x,
  y,
  width,
  height = 4,
  fill,
  opacity,
}: {
  x: number;
  y: number;
  width: number;
  height?: number;
  fill: string;
  opacity?: number;
}) {
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      rx={height / 2}
      fill={fill}
      fillOpacity={opacity}
    />
  );
}

function Card({
  x,
  y,
  width,
  height,
  fill,
  opacity,
  edge,
  edgeOpacity,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  opacity: number;
  edge: string;
  edgeOpacity: number;
}) {
  return (
    <>
      <rect x={x} y={y} width={width} height={height} rx={6} fill={fill} fillOpacity={opacity} />
      <rect x={x + 5} y={y} width={width - 10} height={0.6} fill={edge} fillOpacity={edgeOpacity} />
    </>
  );
}

export function ThemeMiniature({
  theme,
  accent,
  imageUrl,
  className,
}: {
  theme: ThemeDefinition;
  accent: string;
  imageUrl?: string;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const palette = themePalette(theme, accent);
  const layers = surfacePalette(theme, accent);
  const { background, surface, foreground } = theme.colors;
  const light = theme.mode === "light";
  const backdrop = theme.backdrop;
  const picture = backdrop
    ? (imageUrl ?? (backdrop.path ? backdropUrl(backdrop.path) : ""))
    : "";
  const opacity = backdrop ? backdrop.panelOpacity / 100 : 1;
  const edge = light ? "#ffffff" : foreground;
  const edgeOpacity = light ? 0.7 : 0.06;
  const line = { stroke: foreground, strokeOpacity: light ? 0.14 : 0.12, strokeWidth: 0.6 };
  const tile = (index: number) =>
    mixHex(surface, foreground, [0.16, 0.24, 0.12, 0.2, 0.28, 0.14][index % 6]);
  const side = zonePalette(theme, "sidebar", accent) ?? {
    ...palette,
    color: palette.surface1,
    foreground,
  };
  const top = zonePalette(theme, "topbar", accent) ?? {
    ...palette,
    color: background,
    foreground,
  };
  const selected = mixOklab(palette.surface2, palette.primary, softAmount(palette.primary) / 100);
  const sideSelected = mixOklab(side.surface2, side.primary, softAmount(side.primary) / 100);
  const card = { opacity, edge, edgeOpacity };

  return (
    <div
      aria-hidden
      className={cn(
        "@container relative isolate block aspect-video w-full overflow-hidden",
        className,
      )}
      style={{ background }}
    >
      {picture && (
        <BackdropPicture
          url={picture}
          frame={backdrop!}
          blur={backdrop!.blur}
          unit="cqw"
        />
      )}
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full"
      >
        <defs>
          <radialGradient id={`${id}-glow`}>
            <stop offset="0" stopColor={palette.primary} stopOpacity={0.11} />
            <stop offset="0.66" stopColor={palette.primary} stopOpacity={0} />
          </radialGradient>
          <radialGradient id={`${id}-glow-far`}>
            <stop offset="0" stopColor={palette.primary} stopOpacity={0.05} />
            <stop offset="0.7" stopColor={palette.primary} stopOpacity={0} />
          </radialGradient>
          <radialGradient
            id={`${id}-vignette`}
            gradientUnits="userSpaceOnUse"
            cx={WIDTH / 2}
            cy={0}
            r={452}
            gradientTransform="translate(320 0) scale(1 1.126) translate(-320 0)"
          >
            <stop offset="0" stopColor={background} stopOpacity={0} />
            <stop offset="0.78" stopColor={background} stopOpacity={0.66} />
          </radialGradient>
        </defs>

        {backdrop && (
          <rect width={WIDTH} height={HEIGHT} fill={background} fillOpacity={backdrop.dim / 100} />
        )}
        <ellipse cx={141} cy={-56} rx={416} ry={192} fill={`url(#${id}-glow)`} />
        <ellipse cx={614} cy={425} rx={320} ry={176} fill={`url(#${id}-glow-far)`} />
        <rect width={WIDTH} height={HEIGHT} fill={`url(#${id}-vignette)`} />

        <rect width={WIDTH} height={TOP} fill={top.color} fillOpacity={top.color === background ? 0 : 1} />
        <rect x={6} y={4} width={10} height={10} rx={2.5} fill={top.foreground} />
        {[29, 45].map((x, index) => (
          <path
            key={x}
            d={index === 0 ? `M${x + 2} 6.5 L${x - 0.5} 9 L${x + 2} 11.5` : `M${x - 1} 6.5 L${x + 1.5} 9 L${x - 1} 11.5`}
            fill="none"
            stroke={top.muted}
            strokeWidth={1.1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        <rect x={224} y={2} width={192} height={14} rx={4} fill={top.surface2} fillOpacity={opacity} />
        <circle cx={233} cy={9} r={2.6} fill="none" stroke={top.muted} strokeWidth={0.9} />
        <Bar x={241} y={7.5} width={52} height={3} fill={top.muted} />
        <Bar x={392} y={7.75} width={16} height={2.5} fill={top.faint} />
        {[540, 559].map((x) => (
          <rect key={x} x={x - 4} y={5} width={8} height={8} rx={2} fill="none" stroke={top.muted} strokeWidth={0.9} />
        ))}

        <rect x={0} y={TOP} width={SIDE} height={HEIGHT - TOP} fill={side.color} fillOpacity={opacity} />
        {NAV_LABELS.map((width, index) => {
          const y = 22 + index * 19;
          const active = index === 0;
          const tone = active ? side.foreground : side.muted;
          return (
            <g key={y}>
              {active && <rect x={6} y={y} width={98} height={18} rx={4} fill={sideSelected} />}
              <rect x={13} y={y + 5} width={8} height={8} rx={2} fill="none" stroke={tone} strokeWidth={1} />
              <Bar x={27} y={y + 7} width={width} fill={tone} />
              {index === 1 && (
                <>
                  <rect x={86} y={y + 5} width={12} height={8} rx={4} fill={layers.info} fillOpacity={0.2} />
                  <Bar x={89.5} y={y + 7.75} width={5} height={2.5} fill={layers.info} />
                </>
              )}
            </g>
          );
        })}
        <Bar x={12} y={166.5} width={22} height={3} fill={side.faint} />
        <Bar x={37} y={166.5} width={4} height={3} fill={side.faint} />
        <path d="M96 168 h5 M98.5 165.5 v5" stroke={side.faint} strokeWidth={0.9} strokeLinecap="round" />
        {DOCK_NAMES.map((width, index) => {
          const y = 175 + index * 21;
          return (
            <g key={y}>
              {index === 0 && <rect x={6} y={y} width={98} height={20} rx={4} fill={sideSelected} />}
              <rect x={10} y={y + 3} width={14} height={14} rx={3} fill={tile(index)} />
              <Bar x={29} y={y + 4.5} width={width} fill={side.foreground} />
              <Bar x={29} y={y + 12} width={16} height={2.5} fill={side.muted} />
            </g>
          );
        })}
        <rect x={9} y={334} width={16} height={16} rx={3} fill={side.surface3} />
        <Bar x={30} y={337} width={28} height={4} fill={side.foreground} />
        <Bar x={30} y={344} width={22} height={2.5} fill={side.faint} />

        <Card x={MAIN_X} y={24} width={364} height={104} fill={palette.surface2} {...card} />
        <rect x={130} y={44} width={64} height={64} rx={6} fill={tile(1)} />
        <rect x={155} y={69} width={14} height={14} rx={3} fill={tile(4)} />
        <Bar x={206} y={33} width={108} height={9} fill={foreground} />
        <circle cx={208} cy={57} r={2} fill={palette.faint} />
        <Bar x={213} y={55.25} width={76} height={3.5} fill={palette.muted} />
        {STATS.map(({ x, value, label }) => (
          <g key={x}>
            <Bar x={x} y={72} width={value} height={6} fill={foreground} />
            <Bar x={x} y={86} width={label} height={3} fill={palette.muted} />
          </g>
        ))}
        <rect x={206} y={100} width={66} height={21} rx={4} fill={palette.primary} />
        <path d="M222 106.5 L222 114.5 L228.5 110.5 Z" fill={palette.primaryText} />
        <Bar x={233} y={108.5} width={28} height={4} fill={palette.primaryText} />
        {[277, 303, 329].map((x) => (
          <rect key={x} x={x} y={100} width={22} height={21} rx={4} fill={palette.surface3} />
        ))}
        <rect x={258} y={80} width={60} height={13} rx={3} fill={layers.tooltip} />
        <Bar x={264} y={85} width={40} height={3} fill={layers.tooltipText} />

        <Card x={488} y={24} width={144} height={104} fill={palette.surface2} {...card} />
        <circle cx={500} cy={34} r={3} fill="none" stroke={palette.muted} strokeWidth={0.9} />
        <Bar x={508} y={32} width={44} height={4} fill={foreground} />
        <Bar x={496} y={47} width={110} height={3} fill={palette.muted} />
        <Bar x={496} y={55} width={70} height={3} fill={palette.muted} />

        <rect x={MAIN_X} y={136} width={180} height={18} rx={4} fill={palette.surface2} fillOpacity={opacity} {...line} />
        <circle cx={128} cy={145} r={2.6} fill="none" stroke={palette.muted} strokeWidth={0.9} />
        <Bar x={136} y={143.5} width={46} height={3} fill={palette.faint} />
        <rect x={302} y={136} width={55} height={18} rx={4} fill={palette.surface2} fillOpacity={opacity} {...line} />
        <Bar x={309} y={143.25} width={30} height={3.5} fill={foreground} />
        <rect x={548} y={136} width={68} height={18} rx={4} fill="none" {...line} />
        <Bar x={562} y={143.25} width={44} height={3.5} fill={foreground} />
        <rect x={617} y={136} width={15} height={18} rx={4} fill="none" {...line} />

        {ROW_NAMES.map((width, index) => {
          const y = 160 + index * 29;
          return (
            <g key={y}>
              <rect
                x={MAIN_X}
                y={y}
                width={MAIN_RIGHT - 5 - MAIN_X}
                height={26}
                rx={6}
                fill={index === 0 ? selected : palette.surface2}
                fillOpacity={index === 0 ? 1 : opacity}
              />
              <rect x={123} y={y + 4} width={18} height={18} rx={4} fill={tile(index + 2)} />
              <Bar x={148} y={y + 6} width={width} height={4.5} fill={foreground} />
              <circle cx={150} cy={y + 17.5} r={1.5} fill={palette.faint} />
              <Bar x={154} y={y + 16} width={50} height={3} fill={palette.muted} />
              <Bar x={496} y={y + 11} width={32} height={3.5} fill={palette.muted} />
              <Bar x={556} y={y + 11.25} width={27} height={3} fill={palette.faint} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
