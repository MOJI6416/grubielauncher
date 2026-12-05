import type { InstanceTab } from "@renderer/navigation/routes";

export interface InstanceTabItem {
  id: InstanceTab;
  count?: number;
  alert?: boolean;
}

export interface InstanceTabsInput {
  contentCount: number;
  worldCount: number;
  serverCount: number;
  hasConfigs: boolean;
  isModded?: boolean;
  hasStatistics: boolean;
  hasServerManager: boolean;
  hasOwnServer: boolean;
  canCreateServer?: boolean;
  hasUnsavedSettings?: boolean;
  hasUnsavedArguments?: boolean;
  hasModpack?: boolean;
  hasModpackUpdate?: boolean;
  hasBisect?: boolean;
  isBisectActive?: boolean;
}

export const PRIMARY_TABS: readonly InstanceTab[] = [
  "overview",
  "content",
  "worlds",
  "servers",
  "settings",
];

export const MORE_TABS: readonly InstanceTab[] = [
  "modpack",
  "server",
  "configs",
  "statistics",
  "logs",
  "bisect",
];

export function buildInstanceTabs(input: InstanceTabsInput): InstanceTabItem[] {
  const tabs: InstanceTabItem[] = [
    { id: "overview" },
    { id: "content", count: input.contentCount },
    { id: "worlds", count: input.worldCount },
  ];

  if (input.hasServerManager) {
    tabs.push({ id: "servers", count: input.serverCount });
  }

  tabs.push({
    id: "settings",
    alert:
      input.hasUnsavedSettings === true || input.hasUnsavedArguments === true,
  });

  if (input.hasModpack) {
    tabs.push({ id: "modpack", alert: input.hasModpackUpdate === true });
  }
  if (input.hasOwnServer || input.canCreateServer) tabs.push({ id: "server" });
  if (input.hasConfigs || input.isModded) tabs.push({ id: "configs" });
  if (input.hasStatistics) tabs.push({ id: "statistics" });
  tabs.push({ id: "logs" });
  if (input.hasBisect) {
    tabs.push({ id: "bisect", alert: input.isBisectActive === true });
  }

  return tabs;
}

export function splitInstanceTabs(tabs: InstanceTabItem[]): {
  primary: InstanceTabItem[];
  more: InstanceTabItem[];
} {
  return {
    primary: tabs.filter((tab) => PRIMARY_TABS.includes(tab.id)),
    more: tabs.filter((tab) => MORE_TABS.includes(tab.id)),
  };
}

export function resolveActiveTab(
  tabs: InstanceTabItem[],
  requested: InstanceTab | undefined,
): InstanceTab {
  const wanted = requested === "arguments" ? "settings" : requested;
  if (wanted && tabs.some((tab) => tab.id === wanted)) return wanted;
  return "overview";
}
