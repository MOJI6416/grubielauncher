import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BUILT_IN_THEMES,
  DEFAULT_THEME_ID,
  LIGHT_SEMANTIC,
  contrastReport,
  findTheme,
  fromOklab,
  isThemeReadable,
  mixHex,
  mixOklab,
  normalizeTheme,
  normalizeThemesFile,
  pictureCheck,
  textOn,
  themeModeOf,
  themePalette,
  themeVariables,
  titleBarColors,
  toOklab,
  visibleAccent,
  withAccentChoice,
  zonePalette,
  zoneVariables,
  type ThemeDefinition,
} from "./themes";
import { ACCENTS, ACCENT_IDS, contrastRatio } from "./accents";
import { TITLEBAR_OVERLAY } from "./titlebar";

const STYLESHEET = readFileSync(resolve(__dirname, "../renderer/src/assets/main.css"), "utf8");

function oklchHex(value: string): string {
  const match = /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/.exec(value);
  if (!match) return value;
  const [lightness, chroma, hue] = match.slice(1).map(Number);
  const angle = (hue * Math.PI) / 180;
  return fromOklab([lightness, chroma * Math.cos(angle), chroma * Math.sin(angle)]);
}

function cssBlock(opening: number): Record<string, string> {
  const body = STYLESHEET.slice(opening, STYLESHEET.indexOf("}", opening));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, oklchHex(value.trim())]),
  );
}

function stylesheetTokens(highContrast: boolean): Record<string, string> {
  const base = cssBlock(STYLESHEET.lastIndexOf("{", STYLESHEET.indexOf("--radius: 0.5rem;")));
  const more = cssBlock(STYLESHEET.indexOf('[data-contrast="more"] {'));
  return highContrast ? { ...base, ...more } : base;
}

function oklabGap(a: string, b: string): number {
  const [x, y] = [toOklab(a), toOklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

function minGap(colors: string[]): number {
  let gap = Infinity;
  colors.forEach((a, i) => colors.slice(i + 1).forEach((b) => (gap = Math.min(gap, oklabGap(a, b)))));
  return gap;
}

const VIOLET = "#7c5cff";

const custom = (patch: Partial<ThemeDefinition> = {}): ThemeDefinition => ({
  id: "mine",
  name: "Mine",
  mode: "dark",
  colors: { background: "#101418", surface: "#1a2128", foreground: "#eef2f6", accent: null },
  backdrop: null,
  ...patch,
});

describe("themeVariables", () => {
  it("leaves the Grubie theme exactly as the stylesheet draws it", () => {
    expect(themeVariables(findTheme(DEFAULT_THEME_ID, []), VIOLET)).toEqual({});
  });

  it("derives every surface and text token from the base colours", () => {
    const vars = themeVariables(custom(), VIOLET);
    expect(vars["--background"]).toBe("#101418");
    expect(vars["--surface-2"]).toBe("#1a2128");
    expect(vars["--foreground"]).toBe("#eef2f6");
    expect(vars["--primary"]).toBe(VIOLET);
    expect(vars["--border"]).toMatch(/^rgb\(238 242 246 \/ 9%\)$/);
  });

  it("makes panels see-through over a background picture but keeps popovers solid", () => {
    const vars = themeVariables(
      custom({
        backdrop: {
          path: "C:/bg.png",
          dim: 50,
          blur: 4,
          panelOpacity: 80,
          fit: "cover",
          focusX: 50,
          focusY: 50,
        },
      }),
      VIOLET,
    );
    expect(vars["--card"]).toMatch(/\/ 80%\)$/);
    expect(vars["--popover"]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("switches semantic colours to darker shades on a light theme", () => {
    const vars = themeVariables(findTheme("light", []), VIOLET);
    expect(vars["--success"]).toBe("oklch(0.52 0.13 158)");
    expect(vars["--grain-opacity"]).toBe("0.025");
    expect(vars["--lit-shadow-far"]).toBe("rgb(0 0 0 / 16%)");
  });

  it("brightens secondary text in high contrast mode", () => {
    const normal = themeVariables(custom(), VIOLET)["--muted-foreground"];
    const high = themeVariables(custom(), VIOLET, true)["--muted-foreground"];
    expect(high).not.toBe(normal);
  });

  it("uses the theme's own accent when it has one", () => {
    const vars = themeVariables(
      custom({ colors: { ...custom().colors, accent: "#22b8cf" } }),
      VIOLET,
    );
    expect(vars["--primary"]).toBe("#22b8cf");
    expect(vars["--primary-foreground"]).toBe("#111316");
  });
});

describe("visibleAccent", () => {
  it("darkens a pale accent on a light theme so it stays visible", () => {
    const light = findTheme("light", []);
    expect(visibleAccent("#e4e4e7", light.colors, "light")).not.toBe("#e4e4e7");
    expect(visibleAccent(VIOLET, light.colors, "light")).toBe(VIOLET);
  });
});

describe("contrastReport", () => {
  it("passes every built-in theme with every accent in both contrast modes, 3.1 surfaces included", () => {
    for (const theme of BUILT_IN_THEMES) {
      for (const id of ACCENT_IDS) {
        for (const highContrast of [false, true]) {
          const report = contrastReport(theme, ACCENTS[id].primary, { highContrast, surfaces: true });
          const weak = report.filter(
            (check) => check.level === "fail" || (check.level === "warn" && check.id !== "faint" && check.id !== "selectedFaint" && check.id !== "raisedFaint" && check.id !== "accentText"),
          );
          expect(weak, `${theme.id} ${id}${highContrast ? " more" : ""}`).toEqual([]);
          expect(report.map((check) => check.id)).toEqual(
            expect.arrayContaining(["selected", "raised", "tooltip", "info", "infoRaised"]),
          );
        }
      }
    }
  });

  it("keeps the editor's own checks unchanged unless 3.1 surfaces are asked for", () => {
    const ids = contrastReport(custom(), VIOLET).map((check) => check.id);
    expect(ids).toEqual(["text", "background", "muted", "faint", "accent", "accentText"]);
  });

  it("fails text that blends into the panels", () => {
    const unreadable = custom({
      colors: { background: "#202020", surface: "#2a2a2a", foreground: "#3a3a3a", accent: null },
    });
    const report = contrastReport(unreadable, VIOLET);
    expect(report.find((check) => check.id === "text")?.level).toBe("fail");
    expect(isThemeReadable(unreadable, VIOLET)).toBe(false);
  });
});

describe("built-in theme tokens", () => {
  const TONES = ["--info", "--warning", "--success", "--destructive"];
  const CHARTS = ["--chart-2", "--chart-3", "--chart-4", "--chart-5"];
  const loaders = (tokens: Record<string, string>) =>
    Object.keys(tokens).filter((name) => name.startsWith("--loader-"));

  it("reads in the stylesheet's Grubie with every accent in both contrast modes", () => {
    for (const highContrast of [false, true]) {
      const css = stylesheetTokens(highContrast);
      const surface = css["--surface-2"];
      const raised = css["--surface-3"];
      const glass = mixHex(surface, raised, 0.8);
      for (const id of ACCENT_IDS) {
        const primary = ACCENTS[id].primary;
        const selected = mixOklab(surface, primary, ACCENTS[id].soft / 100);
        const where = `grubie ${id}${highContrast ? " more" : ""}`;
        expect(contrastRatio(primary, surface), where).toBeGreaterThanOrEqual(3);
        for (const [name, layer] of [["surface-2", surface], ["surface-3", raised], ["selected", selected], ["glass", glass]]) {
          expect(contrastRatio(css["--foreground"], layer), `${where} text/${name}`).toBeGreaterThanOrEqual(7);
          expect(contrastRatio(css["--muted-foreground"], layer), `${where} muted/${name}`).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(css["--faint"], layer), `${where} faint/${name}`).toBeGreaterThanOrEqual(3);
        }
      }
      for (const name of [...TONES, ...CHARTS, ...loaders(css)]) {
        expect(contrastRatio(css[name], raised), `grubie ${name}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("gives the light themes darker meanings, charts and loaders that read on white", () => {
    const light = findTheme("light", []);
    const palette = themePalette(light, VIOLET);
    const tokens = Object.fromEntries(
      Object.entries(LIGHT_SEMANTIC).map(([name, value]) => [name, oklchHex(value)]),
    );
    for (const name of TONES) {
      expect(contrastRatio(tokens[name], palette.surface2), name).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tokens[name], palette.surface3), name).toBeGreaterThanOrEqual(4);
    }
    for (const name of [...CHARTS, ...loaders(tokens)]) {
      expect(contrastRatio(tokens[name], palette.surface3), name).toBeGreaterThanOrEqual(3);
    }
    expect(themeVariables(light, VIOLET)["--chart-4"]).toBe(LIGHT_SEMANTIC["--chart-4"]);
  });

  it("keeps loader and chart colours apart from each other", () => {
    const dark = stylesheetTokens(false);
    const light = Object.fromEntries(
      Object.entries(LIGHT_SEMANTIC).map(([name, value]) => [name, oklchHex(value)]),
    );
    for (const [mode, tokens] of [["dark", dark], ["light", light]] as const) {
      expect(minGap(loaders(tokens).map((name) => tokens[name])), `${mode} loaders`).toBeGreaterThanOrEqual(0.05);
      expect(minGap(CHARTS.map((name) => tokens[name])), `${mode} charts`).toBeGreaterThanOrEqual(0.1);
    }
  });

  it("keeps the accent fill visible on every built-in theme", () => {
    for (const theme of BUILT_IN_THEMES) {
      for (const id of ACCENT_IDS) {
        const primary = visibleAccent(ACCENTS[id].primary, theme.colors, theme.mode);
        expect(contrastRatio(primary, theme.colors.surface), `${theme.id} ${id}`).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(textOn(primary), primary), `${theme.id} ${id}`).toBeGreaterThanOrEqual(4);
      }
    }
  });
});

describe("theme gallery origin", () => {
  it("keeps a gallery id and drops anything else in its place", () => {
    const base = {
      id: "custom-1",
      name: "x",
      colors: { background: "#000000", surface: "#111111", foreground: "#ffffff" },
    };
    expect(normalizeTheme({ ...base, galleryId: "64f0000000000000000000aa" })?.galleryId).toBe(
      "64f0000000000000000000aa",
    );
    expect(normalizeTheme({ ...base, galleryId: "../x" })).not.toHaveProperty("galleryId");
    expect(normalizeTheme(base)).not.toHaveProperty("galleryId");
  });
});

describe("normalizeThemesFile", () => {
  it("keeps valid user themes and drops junk, duplicates and built-in ids", () => {
    const file = normalizeThemesFile({
      themes: [
        custom(),
        custom(),
        { ...custom(), id: "oled" },
        { ...custom(), id: "bad", colors: { background: "red" } },
        { ...custom(), id: "long", name: "x".repeat(80), mode: "neon" },
      ],
    });
    expect(file.themes.map((theme) => theme.id)).toEqual(["mine", "long"]);
    expect(file.themes[1].name).toHaveLength(40);
    expect(file.themes[1].mode).toBe("dark");
  });

  it("clamps background picture settings", () => {
    const file = normalizeThemesFile({
      themes: [
        {
          ...custom(),
          backdrop: { path: "a.png", dim: 400, blur: -3, panelOpacity: 10, focusX: 140, focusY: -5 },
        },
      ],
    });
    expect(file.themes[0].backdrop).toEqual({
      path: "a.png",
      dim: 90,
      blur: 0,
      panelOpacity: 70,
      fit: "cover",
      focusX: 100,
      focusY: 0,
    });
  });

  it("keeps a known picture fit and drops an unknown one", () => {
    const backdrop = { path: "a.png", dim: 40, blur: 0, panelOpacity: 90 };
    const fitOf = (fit: unknown) =>
      normalizeThemesFile({ themes: [{ ...custom(), backdrop: { ...backdrop, fit } }] }).themes[0]
        .backdrop?.fit;
    expect(fitOf("contain")).toBe("contain");
    expect(fitOf("stretch")).toBe("stretch");
    expect(fitOf("tile")).toBe("cover");
  });

  it("keeps valid panel colours and drops broken ones", () => {
    const theme = normalizeTheme({
      ...custom(),
      colors: { ...custom().colors, sidebar: "#2A1B4D", topbar: "red" },
    });
    expect(theme?.colors.sidebar).toBe("#2a1b4d");
    expect(theme?.colors).not.toHaveProperty("topbar");
  });
});

describe("panel colours", () => {
  it("changes nothing for a theme without its own panel colours", () => {
    expect(zoneVariables(custom(), "sidebar", VIOLET)).toBeNull();
    expect(zonePalette(custom(), "topbar", VIOLET)).toBeNull();
    expect(contrastReport(custom(), VIOLET).map((check) => check.id)).not.toContain("sidebar");
  });

  it("paints the sidebar in its own colour and picks readable text for it", () => {
    const theme = custom({ colors: { ...custom().colors, sidebar: "#f2e6c9" } });
    const vars = zoneVariables(theme, "sidebar", VIOLET)!;
    expect(vars["--sidebar"]).toBe("#f2e6c9");
    expect(contrastRatio(vars["--foreground"], "#f2e6c9")).toBeGreaterThanOrEqual(4.5);
    expect(vars["--primary-soft"]).toContain("var(--primary)");
    expect(contrastReport(theme, VIOLET).find((check) => check.id === "sidebar")?.level).toBe("ok");
  });

  it("keeps the theme text when it already reads on the panel", () => {
    const theme = custom({ colors: { ...custom().colors, topbar: "#0a0d10" } });
    expect(zonePalette(theme, "topbar", VIOLET)?.foreground).toBe("#eef2f6");
  });

  it("makes the sidebar see-through over a picture like the other panels", () => {
    const theme = custom({
      colors: { ...custom().colors, sidebar: "#2a1b4d", topbar: "#2a1b4d" },
      backdrop: {
        path: "a.png",
        dim: 40,
        blur: 0,
        panelOpacity: 80,
        fit: "cover",
        focusX: 50,
        focusY: 50,
      },
    });
    expect(zoneVariables(theme, "sidebar", VIOLET)?.["--sidebar"]).toMatch(/\/ 80%\)$/);
    expect(zoneVariables(theme, "topbar", VIOLET)?.["--background"]).toBe("#2a1b4d");
  });

  it("blocks a mid-tone panel whose secondary text cannot be read", () => {
    const theme = custom({ colors: { ...custom().colors, sidebar: "#ce28c8" } });
    expect(contrastReport(theme, VIOLET).find((check) => check.id === "sidebar")?.level).toBe(
      "fail",
    );
    expect(isThemeReadable(theme, VIOLET)).toBe(false);
  });

  it("ignores panel colours on the built-in Grubie theme", () => {
    const grubie = { ...findTheme(DEFAULT_THEME_ID, []) };
    grubie.colors = { ...grubie.colors, sidebar: "#ff0000" };
    expect(zoneVariables(grubie, "sidebar", VIOLET)).toBeNull();
  });
});

describe("info colour", () => {
  it("keeps the base info colour when the theme has none", () => {
    expect(themeVariables(custom(), VIOLET)).not.toHaveProperty("--info");
    expect(contrastReport(custom(), VIOLET).map((check) => check.id)).not.toContain("info");
  });

  it("paints notes, counters and overrides in the theme's own info colour", () => {
    const theme = normalizeTheme({ ...custom(), colors: { ...custom().colors, info: "#F2B84B" } })!;
    expect(theme.colors.info).toBe("#f2b84b");
    const vars = themeVariables(theme, VIOLET);
    expect(vars["--info"]).toBe("#f2b84b");
    expect(contrastRatio(vars["--info-foreground"], "#f2b84b")).toBeGreaterThanOrEqual(4.5);
    expect(contrastReport(theme, VIOLET).find((check) => check.id === "info")?.level).toBe("ok");
  });

  it("wins over the light base and reaches a painted panel", () => {
    const theme = custom({
      mode: "light",
      colors: { background: "#eceef2", surface: "#ffffff", foreground: "#15161a", accent: null, info: "#0b6e4f", sidebar: "#20242a" },
    });
    expect(themeVariables(theme, VIOLET)["--info"]).toBe("#0b6e4f");
    expect(zoneVariables(theme, "sidebar", VIOLET)?.["--info"]).toBe("#0b6e4f");
  });

  it("blocks an info colour that disappears on the panels", () => {
    const theme = custom({ colors: { ...custom().colors, info: "#1a2026" } });
    expect(contrastReport(theme, VIOLET).find((check) => check.id === "info")?.level).toBe("fail");
    expect(isThemeReadable(theme, VIOLET)).toBe(false);
  });
});

describe("tooltip colour", () => {
  it("leaves tooltips on the floating glass when the theme has none", () => {
    expect(themeVariables(custom(), VIOLET)).not.toHaveProperty("--tooltip");
  });

  it("paints tooltips in the theme's own colour with readable text", () => {
    const theme = normalizeTheme({ ...custom(), colors: { ...custom().colors, tooltip: "#F4F1E8" } })!;
    expect(theme.colors.tooltip).toBe("#f4f1e8");
    const vars = themeVariables(theme, VIOLET);
    expect(vars["--tooltip"]).toBe("#f4f1e8");
    expect(contrastRatio(vars["--tooltip-foreground"], "#f4f1e8")).toBeGreaterThanOrEqual(4.5);
  });
});

describe("titleBarColors", () => {
  it("keeps the window buttons of Grubie exactly as before", () => {
    expect(titleBarColors(findTheme(DEFAULT_THEME_ID, []))).toEqual({
      color: TITLEBAR_OVERLAY.color,
      symbolColor: TITLEBAR_OVERLAY.symbolColor,
    });
  });

  it("follows the top bar of a light theme and of a theme with its own top bar", () => {
    const light = titleBarColors(findTheme("light", []));
    expect(light.color).toBe("#eceef2");
    expect(contrastRatio(light.symbolColor, light.color)).toBeGreaterThan(3);
    expect(titleBarColors(custom({ colors: { ...custom().colors, topbar: "#123456" } })).color).toBe(
      "#123456",
    );
  });
});

describe("helpers", () => {
  it("mixes colours and picks readable text", () => {
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(textOn("#ffffff")).toBe("#111316");
    expect(textOn("#000000")).toBe("#fcfcfc");
  });

  it("falls back to Grubie for an unknown theme", () => {
    expect(findTheme("gone", []).id).toBe(DEFAULT_THEME_ID);
  });
});

describe("player theme base", () => {
  it("derives the base from the panel and text colours", () => {
    expect(themeModeOf({ surface: "#1a2128", foreground: "#eef2f6" })).toBe("dark");
    expect(themeModeOf({ surface: "#fbf9f4", foreground: "#1e1c18" })).toBe("light");
  });

  it("ignores a stored base that contradicts the colours", () => {
    const steve = normalizeTheme({
      id: "steve",
      name: "Steve.",
      mode: "light",
      colors: { background: "#050400", surface: "#0a0800", foreground: "#f5efe0" },
    });
    expect(steve?.mode).toBe("dark");
    const paper = normalizeTheme({
      id: "paper",
      name: "Paper",
      mode: "dark",
      colors: { background: "#efebe2", surface: "#fdfcf8", foreground: "#17150f" },
    });
    expect(paper?.mode).toBe("light");
  });
});

describe("accent choice over a theme accent", () => {
  const own = custom({ colors: { ...custom().colors, accent: "#5cc98a" } });

  it("keeps the theme accent until the player picks another one for this theme", () => {
    expect(withAccentChoice(own, "").colors.accent).toBe("#5cc98a");
    expect(withAccentChoice(own, "other").colors.accent).toBe("#5cc98a");
    expect(withAccentChoice(own, "mine").colors.accent).toBeNull();
  });

  it("leaves themes without their own accent alone", () => {
    const plain = custom();
    expect(withAccentChoice(plain, "mine")).toBe(plain);
  });

  it("never changes the stored theme", () => {
    withAccentChoice(own, "mine");
    expect(own.colors.accent).toBe("#5cc98a");
  });
});

describe("readability over the theme picture", () => {
  const BRIGHT = { darkest: "#181c0d", brightest: "#a4c0e7" };
  const NIGHT = { darkest: "#0d0a0b", brightest: "#333847" };
  const WHITE = { darkest: "#181c0d", brightest: "#f4f6fa" };
  const withPicture = (theme: ThemeDefinition, dim: number, panelOpacity: number): ThemeDefinition => ({
    ...theme,
    backdrop: { path: "x.webp", fit: "cover", focusX: 50, focusY: 50, dim, blur: 8, panelOpacity },
  });

  it("skips themes without a picture", () => {
    expect(pictureCheck(custom(), VIOLET, BRIGHT)).toBeNull();
  });

  it("measures the brightest part, not the average", () => {
    const check = pictureCheck(withPicture(custom(), 40, 95), VIOLET, WHITE)!;
    expect(check.level).toBe("fail");
    expect(check.raise).toBe("dim");
    expect(pictureCheck(withPicture(custom(), 80, 95), VIOLET, WHITE)!.level).not.toBe("fail");
  });

  it("passes every built-in base on a bright and a dark picture with the starting values", () => {
    for (const theme of BUILT_IN_THEMES) {
      for (const sample of [BRIGHT, NIGHT]) {
        const check = pictureCheck(withPicture(theme, 65, 88), VIOLET, sample)!;
        expect(check.level, `${theme.id} ${sample.brightest}`).not.toBe("fail");
        expect(check.raise).toBeNull();
      }
    }
  });

  it("asks for more dim when a light dim lets a bright picture through", () => {
    const grubie = BUILT_IN_THEMES[0];
    expect(pictureCheck(withPicture(grubie, 20, 88), VIOLET, BRIGHT)!.raise).toBe("dim");
  });
});
