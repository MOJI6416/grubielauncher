import { describe, expect, it } from "vitest";
import {
  buildInstanceTabs,
  fitInstanceTabs,
  resolveActiveTab,
} from "./instanceTabs";

const base = {
  contentCount: 0,
  worldCount: 0,
  serverCount: 0,
  hasConfigs: false,
  hasStatistics: false,
  hasServerManager: false,
  hasOwnServer: false,
};

describe("buildInstanceTabs", () => {
  it("always keeps overview, content, worlds, settings and logs", () => {
    expect(buildInstanceTabs(base).map((tab) => tab.id)).toEqual([
      "overview",
      "content",
      "worlds",
      "settings",
      "logs",
    ]);
  });

  it("has no arguments tab, arguments live inside settings", () => {
    const tabs = buildInstanceTabs({
      ...base,
      hasConfigs: true,
      hasStatistics: true,
      hasServerManager: true,
      hasOwnServer: true,
      hasModpack: true,
      hasBisect: true,
    });

    expect(tabs.map((tab) => tab.id)).toEqual([
      "overview",
      "content",
      "worlds",
      "servers",
      "settings",
      "modpack",
      "server",
      "configs",
      "statistics",
      "logs",
      "bisect",
    ]);
  });

  it("offers configs on a modded instance before its first launch", () => {
    const tabs = buildInstanceTabs({ ...base, isModded: true });

    expect(tabs.map((tab) => tab.id)).toContain("configs");
  });

  it("keeps the instance server tab where a server can be created", () => {
    const tabs = buildInstanceTabs({ ...base, canCreateServer: true });

    expect(tabs.map((tab) => tab.id)).toContain("server");
  });

  it("marks the modpack tab when an update is out", () => {
    const tabs = buildInstanceTabs({
      ...base,
      hasModpack: true,
      hasModpackUpdate: true,
    });

    expect(tabs.find((tab) => tab.id === "modpack")?.alert).toBe(true);
  });

  it("carries counters for content, worlds and servers", () => {
    const tabs = buildInstanceTabs({
      ...base,
      contentCount: 90,
      worldCount: 3,
      serverCount: 2,
      hasServerManager: true,
    });

    const byId = Object.fromEntries(tabs.map((tab) => [tab.id, tab.count]));
    expect(byId.content).toBe(90);
    expect(byId.worlds).toBe(3);
    expect(byId.servers).toBe(2);
  });

  it("hides the servers tab when the version has no server manager", () => {
    const tabs = buildInstanceTabs({ ...base, serverCount: 5 });
    expect(tabs.some((tab) => tab.id === "servers")).toBe(false);
  });

  it("marks settings for unsaved settings or arguments", () => {
    const settings = buildInstanceTabs({ ...base, hasUnsavedSettings: true });
    expect(settings.find((tab) => tab.id === "settings")?.alert).toBe(true);
    expect(settings.find((tab) => tab.id === "content")?.alert).toBeUndefined();

    const args = buildInstanceTabs({ ...base, hasUnsavedArguments: true });
    expect(args.find((tab) => tab.id === "settings")?.alert).toBe(true);
  });
});

describe("fitInstanceTabs", () => {
  const widths = [60, 80, 50, 70, 90, 70, 60];
  const row = 60 + 80 + 50 + 70 + 90 + 70 + 60 + 6 * 20;

  it("keeps every tab on the bar when the row fits", () => {
    expect(
      fitInstanceTabs({ widths, available: row, gap: 20, moreWidth: 60 }),
    ).toBe(widths.length);
  });

  it("moves the tail under More only when the row does not fit", () => {
    const count = fitInstanceTabs({
      widths,
      available: row - 1,
      gap: 20,
      moreWidth: 60,
    });

    expect(count).toBe(5);
    expect(
      widths.slice(0, count).reduce((sum, width) => sum + width, 0) +
        count * 20 +
        60,
    ).toBeLessThanOrEqual(row - 1);
  });

  it("makes room for a wider More when it carries the open tab", () => {
    const plain = fitInstanceTabs({
      widths,
      available: 520,
      gap: 20,
      moreWidth: 60,
      activeIndex: 6,
    });
    const wide = fitInstanceTabs({
      widths,
      available: 520,
      gap: 20,
      moreWidth: 60,
      activeIndex: 6,
      activeMoreWidth: 140,
    });

    expect(wide).toBeLessThan(plain);
  });

  it("keeps an open tab on the bar when it fits before More", () => {
    expect(
      fitInstanceTabs({
        widths,
        available: 520,
        gap: 20,
        moreWidth: 60,
        activeIndex: 1,
        activeMoreWidth: 400,
      }),
    ).toBe(5);
  });
});

describe("resolveActiveTab", () => {
  it("falls back to overview for a tab that is not present", () => {
    const tabs = buildInstanceTabs(base);
    expect(resolveActiveTab(tabs, "configs")).toBe("overview");
  });

  it("keeps a requested tab that exists", () => {
    const tabs = buildInstanceTabs({ ...base, hasStatistics: true });
    expect(resolveActiveTab(tabs, "statistics")).toBe("statistics");
  });

  it("opens settings for the old arguments tab", () => {
    expect(resolveActiveTab(buildInstanceTabs(base), "arguments")).toBe(
      "settings",
    );
  });

  it("falls back to overview without a request", () => {
    expect(resolveActiveTab(buildInstanceTabs(base), undefined)).toBe(
      "overview",
    );
  });
});
