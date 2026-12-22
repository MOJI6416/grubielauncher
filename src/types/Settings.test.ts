import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  normalizeLogFontSize,
  normalizeSettings,
  normalizeSoundVolume,
  resolveCloseToTray,
  shouldAskOnClose,
} from "./Settings";

describe("normalizeSettings", () => {
  it("keeps current behaviour for files written before the interface options", () => {
    const settings = normalizeSettings({ lang: "ru" });

    expect(settings).toMatchObject({
      uiScale: 1,
      logFontSize: 11,
      motion: "system",
      highContrast: false,
      soundVolume: 40,
      gameWindow: "minimize",
      restoreAfterGame: true,
      startScreen: "home",
      sidebarCollapsed: false,
      instancesView: "list",
    });
  });

  it("keeps the background tint and grain switches", () => {
    const settings = normalizeSettings({
      lang: "ru",
      ambientTint: false,
      backgroundGrain: "yes",
    } as unknown as Parameters<typeof normalizeSettings>[0]);

    expect(settings.ambientTint).toBe(false);
    expect(settings.backgroundGrain).toBe(true);
  });

  it("keeps the sidebar instance list and the home blocks of a 2.x file", () => {
    const settings = normalizeSettings({
      interface: {
        hidden: ["sidebar.dock", "home.stats", "home.continue"],
        navOrder: [],
        instanceTab: "overview",
        dockLimit: 10,
      },
    });

    expect(settings.interface.hidden).toEqual([
      "sidebar.dock",
      "home.stats",
      "home.continue",
    ]);
    expect(settings.interface.dockLimit).toBe(10);
  });

  it("shows every instance in the sidebar for an unknown list size", () => {
    const settings = normalizeSettings({
      interface: { hidden: [], navOrder: [], instanceTab: "overview", dockLimit: 7 },
    });

    expect(settings.interface.dockLimit).toBe(0);
    expect(normalizeSettings({ lang: "ru" }).interface.dockLimit).toBe(0);
  });

  it("accepts every supported choice", () => {
    const settings = normalizeSettings({
      motion: "off",
      gameWindow: "tray",
      startScreen: "lastInstance",
      instancesView: "compact",
      sidebarCollapsed: true,
      highContrast: true,
    });

    expect(settings.motion).toBe("off");
    expect(settings.gameWindow).toBe("tray");
    expect(settings.startScreen).toBe("lastInstance");
    expect(settings.instancesView).toBe("compact");
    expect(settings.sidebarCollapsed).toBe(true);
    expect(settings.highContrast).toBe(true);
  });

  it("falls back to defaults for unknown values", () => {
    const settings = normalizeSettings({
      motion: "fast",
      gameWindow: "close",
      startScreen: "skins",
      instancesView: "table",
      sidebarCollapsed: "yes",
    } as never);

    expect(settings.motion).toBe(DEFAULT_SETTINGS.motion);
    expect(settings.gameWindow).toBe(DEFAULT_SETTINGS.gameWindow);
    expect(settings.startScreen).toBe(DEFAULT_SETTINGS.startScreen);
    expect(settings.instancesView).toBe(DEFAULT_SETTINGS.instancesView);
    expect(settings.sidebarCollapsed).toBe(false);
  });
});

describe("accent choice over a theme accent", () => {
  it("keeps the theme it was made for and is empty by default", () => {
    expect(normalizeSettings({}).accentOverride).toBe("");
    expect(normalizeSettings({ accentOverride: " mine " }).accentOverride).toBe("mine");
    expect(normalizeSettings({ accentOverride: 5 } as never).accentOverride).toBe("");
  });
});

describe("sound settings", () => {
  it("keeps known values and repairs unknown ones", () => {
    const kept = normalizeSettings({ soundSet: "grubie", soundVoice: false });
    expect(kept.soundSet).toBe("grubie");
    expect(kept.soundVoice).toBe(false);

    const repaired = normalizeSettings({
      soundSet: "loud",
      soundMessages: "yes",
    } as never);
    expect(repaired.soundSet).toBe("minecraft");
    expect(repaired.soundMessages).toBe(true);
  });
});

describe("normalizeSoundVolume", () => {
  it("snaps to 5% steps inside 0–100", () => {
    expect(normalizeSoundVolume(42)).toBe(40);
    expect(normalizeSoundVolume(43)).toBe(45);
    expect(normalizeSoundVolume(140)).toBe(100);
    expect(normalizeSoundVolume(-5)).toBe(0);
  });

  it("uses the old fixed level when the value is missing", () => {
    expect(normalizeSoundVolume(undefined)).toBe(40);
    expect(normalizeSoundVolume("loud")).toBe(40);
  });
});

describe("normalizeLogFontSize", () => {
  it("only allows the offered sizes", () => {
    expect(normalizeLogFontSize(14)).toBe(14);
    expect(normalizeLogFontSize(15)).toBe(11);
  });
});

describe("close button choice", () => {
  it("asks on the first close on Windows and macOS until the player decides", () => {
    expect(shouldAskOnClose(null, "win32")).toBe(true);
    expect(shouldAskOnClose(undefined, "darwin")).toBe(true);
    expect(shouldAskOnClose(true, "win32")).toBe(false);
    expect(shouldAskOnClose(false, "darwin")).toBe(false);
  });

  it("never asks on Linux, where a tray icon may not exist", () => {
    expect(shouldAskOnClose(null, "linux")).toBe(false);
    expect(resolveCloseToTray(null, "linux")).toBe(false);
  });

  it("turns usage counters and crash diagnoses on by default", () => {
    expect(DEFAULT_SETTINGS.usageStats).toBe(true);
    expect(normalizeSettings({}).usageStats).toBe(true);
    expect(normalizeSettings({ usageStats: false }).usageStats).toBe(false);
    expect(normalizeSettings({ crashTelemetry: undefined }).crashTelemetry).toBe(true);
  });
});
