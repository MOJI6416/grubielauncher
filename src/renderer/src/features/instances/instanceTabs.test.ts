import { describe, expect, it } from "vitest";
import {
  buildInstanceTabs,
  resolveActiveTab,
  splitInstanceTabs,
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

describe("splitInstanceTabs", () => {
  it("keeps five tabs on the bar and the rest under More", () => {
    const { primary, more } = splitInstanceTabs(
      buildInstanceTabs({
        ...base,
        hasServerManager: true,
        hasStatistics: true,
        hasModpack: true,
        hasModpackUpdate: true,
      }),
    );

    expect(primary.map((tab) => tab.id)).toEqual([
      "overview",
      "content",
      "worlds",
      "servers",
      "settings",
    ]);
    expect(more.map((tab) => tab.id)).toEqual(["modpack", "statistics", "logs"]);
    expect(more.some((tab) => tab.alert)).toBe(true);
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
