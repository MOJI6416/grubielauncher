import {
  ACCENT_SOFT,
  NEUTRAL_ACCENT_SOFT,
  contrastRatio,
  relativeLuminance,
  softVariables,
} from "./accents";
import { TITLEBAR_OVERLAY } from "./titlebar";

export type ThemeMode = "dark" | "light";

export type ThemeZone = "sidebar" | "topbar";

export const THEME_ZONES: ThemeZone[] = ["sidebar", "topbar"];

export type ThemeOptionalColor = ThemeZone | "info" | "tooltip";

export const THEME_OPTIONAL_COLORS: ThemeOptionalColor[] = [...THEME_ZONES, "info", "tooltip"];

export interface ThemeColors {
  background: string;
  surface: string;
  foreground: string;
  accent: string | null;
  sidebar?: string;
  topbar?: string;
  info?: string;
  tooltip?: string;
}

export const DEFAULT_INFO: Record<ThemeMode, string> = {
  dark: "#65b2f1",
  light: "#116bb5",
};

export type BackdropFit = "cover" | "contain" | "stretch";

export const BACKDROP_FITS: BackdropFit[] = ["cover", "contain", "stretch"];

export interface BackdropFrame {
  fit: BackdropFit;
  focusX: number;
  focusY: number;
}

export interface ThemeBackdrop extends BackdropFrame {
  path: string;
  dim: number;
  blur: number;
  panelOpacity: number;
}

export interface ThemeDefinition {
  id: string;
  name: string;
  mode: ThemeMode;
  colors: ThemeColors;
  backdrop: ThemeBackdrop | null;
  galleryId?: string;
  updatedAt?: number;
}

export interface ThemesFile {
  version: 1;
  themes: ThemeDefinition[];
}

export const DEFAULT_THEME_ID = "grubie";
export const MAX_USER_THEMES = 30;
export const MAX_THEME_NAME = 40;

export const BACKDROP_LIMITS = {
  dim: { min: 0, max: 90, initial: 65 },
  blur: { min: 0, max: 24, initial: 8 },
  panelOpacity: { min: 70, max: 100, initial: 88 },
} as const;

export const DEFAULT_BACKDROP_FRAME: BackdropFrame = { fit: "cover", focusX: 50, focusY: 50 };

export const GRUBIE_COLORS: ThemeColors = {
  background: "#0b0c0d",
  surface: "#19191b",
  foreground: "#f3f3f5",
  accent: null,
};

export const BUILT_IN_THEMES: ThemeDefinition[] = [
  {
    id: DEFAULT_THEME_ID,
    name: "Grubie",
    mode: "dark",
    colors: GRUBIE_COLORS,
    backdrop: null,
  },
  {
    id: "oled",
    name: "OLED",
    mode: "dark",
    colors: {
      background: "#000000",
      surface: "#0e0e10",
      foreground: "#f4f4f5",
      accent: null,
    },
    backdrop: null,
  },
  {
    id: "light",
    name: "Light",
    mode: "light",
    colors: {
      background: "#eceef2",
      surface: "#ffffff",
      foreground: "#15161a",
      accent: null,
    },
    backdrop: null,
  },
];

export const EMPTY_THEMES_FILE: ThemesFile = { version: 1, themes: [] };

const HEX = /^#[0-9a-f]{6}$/;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX.test(value.toLowerCase());
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
}

export function normalizeBackdropFrame(raw: Record<string, unknown>): BackdropFrame {
  const fit = BACKDROP_FITS.find((value) => value === raw.fit) ?? DEFAULT_BACKDROP_FRAME.fit;
  return {
    fit,
    focusX: clamp(raw.focusX, 0, 100, DEFAULT_BACKDROP_FRAME.focusX),
    focusY: clamp(raw.focusY, 0, 100, DEFAULT_BACKDROP_FRAME.focusY),
  };
}

export function normalizeOptionalColors(
  raw: Record<string, unknown>,
): Pick<ThemeColors, ThemeOptionalColor> {
  const colors: Pick<ThemeColors, ThemeOptionalColor> = {};
  for (const key of THEME_OPTIONAL_COLORS) {
    const value = raw[key];
    if (isHexColor(value)) colors[key] = value.toLowerCase();
  }
  return colors;
}

function normalizeBackdrop(value: unknown): ThemeBackdrop | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.path !== "string" || !raw.path) return null;
  const { dim, blur, panelOpacity } = BACKDROP_LIMITS;

  return {
    path: raw.path,
    ...normalizeBackdropFrame(raw),
    dim: clamp(raw.dim, dim.min, dim.max, dim.initial),
    blur: clamp(raw.blur, blur.min, blur.max, blur.initial),
    panelOpacity: clamp(
      raw.panelOpacity,
      panelOpacity.min,
      panelOpacity.max,
      panelOpacity.initial,
    ),
  };
}

export function themeModeOf(colors: Pick<ThemeColors, "surface" | "foreground">): ThemeMode {
  return relativeLuminance(colors.foreground) > relativeLuminance(colors.surface) ? "dark" : "light";
}

export function withAccentChoice(theme: ThemeDefinition, overrideThemeId: string): ThemeDefinition {
  if (!theme.colors.accent || !overrideThemeId || overrideThemeId !== theme.id) return theme;
  return { ...theme, colors: { ...theme.colors, accent: null } };
}

export function normalizeTheme(value: unknown): ThemeDefinition | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const colors = (raw.colors ?? {}) as Record<string, unknown>;
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!id || BUILT_IN_THEMES.some((theme) => theme.id === id)) return null;
  if (
    !isHexColor(colors.background) ||
    !isHexColor(colors.surface) ||
    !isHexColor(colors.foreground)
  ) {
    return null;
  }

  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  const galleryId =
    typeof raw.galleryId === "string" && /^[a-f0-9]{24}$/.test(raw.galleryId)
      ? raw.galleryId
      : undefined;
  const updatedAt = Number(raw.updatedAt);

  return {
    id,
    name: (name || id).slice(0, MAX_THEME_NAME),
    mode: themeModeOf({ surface: colors.surface, foreground: colors.foreground }),
    colors: {
      background: colors.background.toLowerCase(),
      surface: colors.surface.toLowerCase(),
      foreground: colors.foreground.toLowerCase(),
      accent: isHexColor(colors.accent) ? colors.accent.toLowerCase() : null,
      ...normalizeOptionalColors(colors),
    },
    backdrop: normalizeBackdrop(raw.backdrop),
    ...(galleryId ? { galleryId } : {}),
    ...(Number.isFinite(updatedAt) && updatedAt > 0 ? { updatedAt: Math.floor(updatedAt) } : {}),
  };
}

export function normalizeThemesFile(value: unknown): ThemesFile {
  if (!value || typeof value !== "object") return EMPTY_THEMES_FILE;
  const list = (value as { themes?: unknown }).themes;
  if (!Array.isArray(list)) return EMPTY_THEMES_FILE;

  const seen = new Set<string>();
  const themes: ThemeDefinition[] = [];
  for (const item of list) {
    const theme = normalizeTheme(item);
    if (!theme || seen.has(theme.id)) continue;
    seen.add(theme.id);
    themes.push(theme);
    if (themes.length >= MAX_USER_THEMES) break;
  }

  return { version: 1, themes };
}

export function findTheme(
  id: string,
  userThemes: ThemeDefinition[],
): ThemeDefinition {
  return (
    BUILT_IN_THEMES.find((theme) => theme.id === id) ??
    userThemes.find((theme) => theme.id === id) ??
    BUILT_IN_THEMES[0]
  );
}

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16)) as [
    number,
    number,
    number,
  ];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b]
    .map((part) => Math.round(Math.min(255, Math.max(0, part))).toString(16).padStart(2, "0"))
    .join("")}`;
}

export function mixHex(from: string, to: string, amount: number): string {
  const a = rgb(from);
  const b = rgb(to);
  return toHex([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amount) as [number, number, number]);
}

type Lab = [number, number, number];

function toLinear(value: number): number {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function fromLinear(value: number): number {
  const channel = Math.min(1, Math.max(0, value));
  return 255 * (channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055);
}

export function toOklab(hex: string): Lab {
  const [r, g, b] = rgb(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325763 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808595867 * s,
  ];
}

export function fromOklab([lightness, a, b]: Lab): string {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return toHex([
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]);
}

export function mixOklab(from: string, to: string, amount: number): string {
  const a = toOklab(from);
  const b = toOklab(to);
  return fromOklab([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amount) as Lab);
}

function alpha(hex: string, percent: number): string {
  const [r, g, b] = rgb(hex);
  return `rgb(${r} ${g} ${b} / ${percent}%)`;
}

const LIGHT_TEXT = "#fcfcfc";
const DARK_TEXT = "#111316";

export function textOn(hex: string): string {
  return contrastRatio(LIGHT_TEXT, hex) >= contrastRatio(DARK_TEXT, hex)
    ? LIGHT_TEXT
    : DARK_TEXT;
}

const ACCENT_MIN_CONTRAST = 3;
const NEUTRAL_SPREAD = 24;

function isNeutral(hex: string): boolean {
  const channels = rgb(hex);
  return Math.max(...channels) - Math.min(...channels) < NEUTRAL_SPREAD;
}

export function softAmount(primary: string): number {
  return isNeutral(primary) ? NEUTRAL_ACCENT_SOFT : ACCENT_SOFT;
}

export function visibleAccent(
  accent: string,
  colors: ThemeColors,
  mode: ThemeMode,
): string {
  if (contrastRatio(accent, colors.surface) >= ACCENT_MIN_CONTRAST) return accent;
  if (isNeutral(accent)) return mixHex(colors.foreground, colors.surface, 0.12);
  const target = mode === "light" ? "#000000" : "#ffffff";
  for (let step = 1; step < 10; step++) {
    const shade = mixHex(accent, target, step * 0.06);
    if (contrastRatio(shade, colors.surface) >= ACCENT_MIN_CONTRAST) return shade;
  }
  return mixHex(accent, target, 0.6);
}

export interface ThemePalette {
  surface1: string;
  surface2: string;
  surface3: string;
  muted: string;
  faint: string;
  primary: string;
  primaryText: string;
}

export function themePalette(
  theme: ThemeDefinition,
  accent: string,
  highContrast = false,
): ThemePalette {
  const { background, surface, foreground } = theme.colors;
  const primary = visibleAccent(theme.colors.accent ?? accent, theme.colors, theme.mode);

  return {
    surface1: mixHex(background, surface, theme.mode === "light" ? 0.6 : 0.45),
    surface2: surface,
    surface3: mixHex(surface, foreground, 0.06),
    muted: mixHex(surface, foreground, highContrast ? 0.82 : 0.68),
    faint: mixHex(surface, foreground, highContrast ? 0.74 : 0.57),
    primary,
    primaryText: textOn(primary),
  };
}

export const LIGHT_SEMANTIC: Record<string, string> = {
  "--destructive": "oklch(0.55 0.2 25)",
  "--destructive-foreground": "oklch(0.99 0 0)",
  "--success": "oklch(0.52 0.13 158)",
  "--success-foreground": "oklch(0.99 0 0)",
  "--info": "oklch(0.52 0.14 250)",
  "--info-foreground": "oklch(0.99 0 0)",
  "--warning": "oklch(0.56 0.13 65)",
  "--warning-foreground": "oklch(0.99 0 0)",
  "--chart-2": "oklch(0.53 0.15 250)",
  "--chart-3": "oklch(0.54 0.13 158)",
  "--chart-4": "oklch(0.58 0.14 68)",
  "--chart-5": "oklch(0.54 0.2 345)",
  "--loader-forge": "oklch(0.52 0.075 62)",
  "--loader-fabric": "oklch(0.6 0.11 98)",
  "--loader-quilt": "oklch(0.55 0.17 310)",
  "--loader-neoforge": "oklch(0.56 0.16 42)",
  "--loader-vanilla": "oklch(0.55 0.14 148)",
  "--loader-legacy-fabric": "oklch(0.57 0.05 115)",
  "--loader-babric": "oklch(0.52 0.12 262)",
  "--loader-ornithe": "oklch(0.56 0.1 200)",
  "--loader-bta": "oklch(0.54 0.16 22)",
  "--loader-foxloader": "oklch(0.62 0.14 68)",
  "--loader-cleanroom": "oklch(0.58 0.09 232)",
};

export function themeVariables(
  theme: ThemeDefinition,
  accent: string,
  highContrast = false,
): Record<string, string> {
  if (theme.id === DEFAULT_THEME_ID) return {};

  const { background, foreground } = theme.colors;
  const palette = themePalette(theme, accent, highContrast);
  const light = theme.mode === "light";
  const opacity = theme.backdrop?.panelOpacity ?? 100;
  const panel = (hex: string) => (opacity < 100 ? alpha(hex, opacity) : hex);

  return {
    "--background": background,
    "--surface-1": panel(palette.surface1),
    "--surface-2": panel(palette.surface2),
    "--surface-3": palette.surface3,
    "--foreground": foreground,
    "--muted-foreground": palette.muted,
    "--faint": palette.faint,
    "--card": panel(palette.surface2),
    "--popover": palette.surface3,
    "--secondary": panel(mixHex(palette.surface2, foreground, 0.04)),
    "--muted": panel(mixHex(palette.surface2, foreground, 0.03)),
    "--accent": mixHex(palette.surface2, foreground, 0.1),
    "--sidebar": panel(palette.surface1),
    "--sidebar-accent": mixHex(palette.surface2, foreground, 0.04),
    "--border": alpha(foreground, highContrast ? 18 : light ? 12 : 9),
    "--input": alpha(foreground, highContrast ? 26 : light ? 18 : 14),
    "--sidebar-border": alpha(foreground, highContrast ? 16 : light ? 11 : 8),
    "--lit-edge": light ? "rgb(255 255 255 / 70%)" : alpha(foreground, 6),
    "--lit-shadow-near": light ? "rgb(0 0 0 / 10%)" : "rgb(0 0 0 / 35%)",
    "--lit-shadow-far": light ? "rgb(0 0 0 / 16%)" : "rgb(0 0 0 / 55%)",
    "--grain-opacity": light ? "0.025" : "0.035",
    "--scrim": light ? "rgb(0 0 0 / 22%)" : "rgb(0 0 0 / 45%)",
    "--primary": palette.primary,
    "--ring": palette.primary,
    "--chart-1": palette.primary,
    "--primary-foreground": palette.primaryText,
    ...softVariables(softAmount(palette.primary)),
    ...(light ? LIGHT_SEMANTIC : {}),
    ...(theme.colors.info
      ? { "--info": theme.colors.info, "--info-foreground": textOn(theme.colors.info) }
      : {}),
    ...(theme.colors.tooltip
      ? {
          "--tooltip": theme.colors.tooltip,
          "--tooltip-foreground": zoneForeground(theme.colors.tooltip, foreground),
        }
      : {}),
  };
}

export function zoneForeground(color: string, foreground: string): string {
  return contrastRatio(foreground, color) >= 4.5 ? foreground : textOn(color);
}

function zoneColor(theme: ThemeDefinition, zone: ThemeZone): string | undefined {
  return theme.id === DEFAULT_THEME_ID ? undefined : theme.colors[zone];
}

function zoneTheme(theme: ThemeDefinition, color: string): ThemeDefinition {
  const foreground = zoneForeground(color, theme.colors.foreground);
  return {
    ...theme,
    mode: relativeLuminance(foreground) < relativeLuminance(color) ? "light" : "dark",
    colors: {
      background: color,
      surface: mixHex(color, foreground, 0.05),
      foreground,
      accent: theme.colors.accent,
      ...(theme.colors.info ? { info: theme.colors.info } : {}),
    },
  };
}

export interface ZonePalette extends ThemePalette {
  color: string;
  foreground: string;
}

export function zonePalette(
  theme: ThemeDefinition,
  zone: ThemeZone,
  accent: string,
  highContrast = false,
): ZonePalette | null {
  const color = zoneColor(theme, zone);
  if (!color) return null;
  const local = zoneTheme(theme, color);
  return {
    ...themePalette(local, accent, highContrast),
    color,
    foreground: local.colors.foreground,
  };
}

const ZONE_DERIVED: Record<string, string> = {
  "--card-foreground": "var(--foreground)",
  "--popover-foreground": "var(--foreground)",
  "--secondary-foreground": "var(--foreground)",
  "--accent-foreground": "var(--foreground)",
  "--sidebar-foreground": "var(--foreground)",
  "--sidebar-accent-foreground": "var(--foreground)",
  "--sidebar-primary": "var(--primary)",
  "--sidebar-primary-foreground": "var(--primary-foreground)",
  "--sidebar-ring": "var(--primary)",
  "--primary-veil": "color-mix(in oklab, var(--primary) 16%, transparent)",
};

export function zoneVariables(
  theme: ThemeDefinition,
  zone: ThemeZone,
  accent: string,
  highContrast = false,
): Record<string, string> | null {
  const color = zoneColor(theme, zone);
  if (!color) return null;
  const opacity = theme.backdrop?.panelOpacity ?? 100;

  return {
    ...themeVariables(zoneTheme(theme, color), accent, highContrast),
    ...ZONE_DERIVED,
    "--background": color,
    "--sidebar": zone === "sidebar" && opacity < 100 ? alpha(color, opacity) : color,
  };
}

export function titleBarColors(theme: ThemeDefinition): { color: string; symbolColor: string } {
  if (theme.id === DEFAULT_THEME_ID) {
    return { color: TITLEBAR_OVERLAY.color, symbolColor: TITLEBAR_OVERLAY.symbolColor };
  }
  const color = zoneColor(theme, "topbar") ?? theme.colors.background;
  const foreground = zoneForeground(color, theme.colors.foreground);
  return { color, symbolColor: mixHex(color, foreground, 0.65) };
}

export type ContrastLevel = "ok" | "warn" | "fail";

type BaseCheckId = "text" | "background" | "muted" | "faint" | "accent" | "accentText";

type SurfaceCheckId =
  | "selected"
  | "selectedFaint"
  | "raised"
  | "raisedFaint"
  | "tooltip"
  | "infoRaised";

export interface ContrastCheck {
  id: BaseCheckId | ThemeZone | "info" | SurfaceCheckId | "picture";
  ratio: number;
  level: ContrastLevel;
}

export interface ContrastOptions {
  highContrast?: boolean;
  surfaces?: boolean;
}

const CONTRAST_RULES: Record<BaseCheckId, { fail: number; warn: number }> = {
  text: { fail: 4.5, warn: 7 },
  background: { fail: 4.5, warn: 7 },
  muted: { fail: 3, warn: 4.5 },
  faint: { fail: 2, warn: 3 },
  accent: { fail: 1.5, warn: 2.5 },
  accentText: { fail: 3, warn: 4.5 },
};

const GLASS_OPACITY: Record<ThemeMode, number> = { dark: 0.8, light: 0.86 };

export interface SurfacePalette {
  rowSelected: string;
  tooltip: string;
  tooltipText: string;
  info: string;
}

export function surfacePalette(
  theme: ThemeDefinition,
  accent: string,
  highContrast = false,
): SurfacePalette {
  const palette = themePalette(theme, accent, highContrast);
  const { surface, foreground, tooltip } = theme.colors;
  const glass = highContrast
    ? palette.surface3
    : mixHex(surface, palette.surface3, GLASS_OPACITY[theme.mode]);
  const bubble = tooltip ?? glass;
  return {
    rowSelected: mixOklab(surface, palette.primary, softAmount(palette.primary) / 100),
    tooltip: bubble,
    tooltipText: tooltip ? zoneForeground(tooltip, foreground) : foreground,
    info: theme.colors.info ?? DEFAULT_INFO[theme.mode],
  };
}

export function contrastReport(
  theme: ThemeDefinition,
  accent: string,
  { highContrast = false, surfaces = false }: ContrastOptions = {},
): ContrastCheck[] {
  const palette = themePalette(theme, accent, highContrast);
  const { background, surface, foreground } = theme.colors;
  const ratios: Record<BaseCheckId, number> = {
    text: contrastRatio(foreground, surface),
    background: contrastRatio(foreground, background),
    muted: contrastRatio(palette.muted, surface),
    faint: contrastRatio(palette.faint, surface),
    accent: contrastRatio(palette.primary, surface),
    accentText: contrastRatio(palette.primaryText, palette.primary),
  };

  const check = (id: ContrastCheck["id"], ratio: number, rule: { fail: number; warn: number }): ContrastCheck => ({
    id,
    ratio: Math.round(ratio * 10) / 10,
    level: ratio < rule.fail ? "fail" : ratio < rule.warn ? "warn" : "ok",
  });

  const base = (Object.keys(CONTRAST_RULES) as BaseCheckId[]).map((id) =>
    check(id, ratios[id], CONTRAST_RULES[id]),
  );
  const zones = THEME_ZONES.flatMap((zone) => {
    const zoned = zonePalette(theme, zone, accent, highContrast);
    return zoned ? [check(zone, contrastRatio(zoned.muted, zoned.color), CONTRAST_RULES.muted)] : [];
  });
  const info =
    theme.colors.info || surfaces
      ? [
          check(
            "info",
            contrastRatio(theme.colors.info ?? DEFAULT_INFO[theme.mode], surface),
            CONTRAST_RULES.muted,
          ),
        ]
      : [];
  if (!surfaces) return [...base, ...zones, ...info];

  const layers = surfacePalette(theme, accent, highContrast);
  const extra = [
    check("selected", contrastRatio(palette.muted, layers.rowSelected), CONTRAST_RULES.muted),
    check("selectedFaint", contrastRatio(palette.faint, layers.rowSelected), CONTRAST_RULES.faint),
    check("raised", contrastRatio(palette.muted, palette.surface3), CONTRAST_RULES.muted),
    check("raisedFaint", contrastRatio(palette.faint, palette.surface3), CONTRAST_RULES.faint),
    check("tooltip", contrastRatio(layers.tooltipText, layers.tooltip), CONTRAST_RULES.text),
    check("infoRaised", contrastRatio(layers.info, palette.surface3), CONTRAST_RULES.muted),
  ];
  return [...base, ...zones, ...info, ...extra];
}

export function isThemeReadable(theme: ThemeDefinition, accent: string): boolean {
  return contrastReport(theme, accent).every((check) => check.level !== "fail");
}

export interface PictureSample {
  darkest: string;
  brightest: string;
}

export type PictureControl = "dim" | "panelOpacity";

export interface PictureCheck extends ContrastCheck {
  id: "picture";
  raise: PictureControl | null;
}

export function pictureCheck(
  theme: ThemeDefinition,
  accent: string,
  sample: PictureSample,
  highContrast = false,
): PictureCheck | null {
  if (!theme.backdrop) return null;
  const palette = themePalette(theme, accent, highContrast);
  const { background, surface, foreground } = theme.colors;
  const grounds = [sample.darkest, sample.brightest].map((color) =>
    mixHex(color, background, theme.backdrop!.dim / 100),
  );
  const panels = grounds.map((ground) => mixHex(ground, surface, theme.backdrop!.panelOpacity / 100));
  const worst = (text: string, layers: string[]) =>
    Math.min(...layers.map((layer) => contrastRatio(text, layer)));
  const levelOf = (ratio: number, rule: { fail: number; warn: number }) =>
    ratio < rule.fail ? 0 : ratio < rule.warn ? 1 : 2;

  const parts = [
    { ratio: worst(foreground, grounds), rule: CONTRAST_RULES.text, raise: "dim" as const },
    { ratio: worst(palette.muted, grounds), rule: CONTRAST_RULES.faint, raise: "dim" as const },
    { ratio: worst(palette.muted, panels), rule: CONTRAST_RULES.muted, raise: "panelOpacity" as const },
  ];
  const ranked = [...parts].sort(
    (a, b) => levelOf(a.ratio, a.rule) - levelOf(b.ratio, b.rule) || a.ratio / a.rule.warn - b.ratio / b.rule.warn,
  );
  const weakest = ranked[0];
  const level = (["fail", "warn", "ok"] as const)[levelOf(weakest.ratio, weakest.rule)];
  return {
    id: "picture",
    ratio: Math.round(weakest.ratio * 10) / 10,
    level,
    raise: level === "fail" ? weakest.raise : null,
  };
}
