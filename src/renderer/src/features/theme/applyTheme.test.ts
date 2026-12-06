import { afterEach, describe, expect, it } from "vitest";
import { BUILT_IN_THEMES } from "@/shared/themes";
import { applyThemeVariables } from "./applyTheme";

function fakeRoot() {
  const classes = new Set<string>(["dark"]);
  const style = new Map<string, string>();
  return {
    classes,
    style,
    root: {
      classList: {
        toggle: (name: string, force: boolean) => {
          if (force) classes.add(name);
          else classes.delete(name);
          return force;
        },
      },
      style: {
        setProperty: (name: string, value: string) => style.set(name, value),
        removeProperty: (name: string) => style.delete(name),
      },
      dataset: {} as Record<string, string>,
    },
  };
}

const theme = (mode: "dark" | "light") =>
  BUILT_IN_THEMES.find((item) => item.mode === mode)!;

describe("applyThemeVariables", () => {
  const original = globalThis.document;

  afterEach(() => {
    globalThis.document = original;
  });

  it("drops the dark class for a light theme so dark: variants stay off", () => {
    const { classes, root } = fakeRoot();
    globalThis.document = { documentElement: root } as unknown as Document;

    applyThemeVariables(theme("light"), "violet", false);
    expect(classes.has("dark")).toBe(false);
    expect(root.dataset.themeMode).toBe("light");

    applyThemeVariables(theme("dark"), "violet", false);
    expect(classes.has("dark")).toBe(true);
  });

  it("clears a theme's tooltip and info colours when the next theme has none", () => {
    const { style, root } = fakeRoot();
    globalThis.document = { documentElement: root } as unknown as Document;
    const dark = theme("dark");

    applyThemeVariables(
      { ...dark, id: "mine", colors: { ...dark.colors, tooltip: "#f4f1e8", info: "#f2b84b" } },
      "violet",
      false,
    );
    expect(style.get("--tooltip")).toBe("#f4f1e8");
    expect(style.get("--info")).toBe("#f2b84b");

    applyThemeVariables({ ...dark, id: "other" }, "violet", false);
    expect(style.has("--tooltip")).toBe(false);
    expect(style.has("--tooltip-foreground")).toBe(false);
    expect(style.has("--info")).toBe(false);
  });
});
