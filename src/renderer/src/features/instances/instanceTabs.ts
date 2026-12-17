import type { InstanceTab } from "@renderer/navigation/routes";

export const INSTANCE_TAB_CLASS =
  "relative flex h-10 shrink-0 items-center gap-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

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

export interface TabFitInput {
  widths: number[];
  available: number;
  gap: number;
  moreWidth: number;
  activeIndex?: number;
  activeMoreWidth?: number;
}

function countFitting(widths: number[], room: number, gap: number): number {
  let used = 0;
  let count = 0;
  for (const width of widths) {
    const next = used + (count > 0 ? gap : 0) + width;
    if (next > room) break;
    used = next;
    count += 1;
  }
  return count;
}

export function fitInstanceTabs({
  widths,
  available,
  gap,
  moreWidth,
  activeIndex = -1,
  activeMoreWidth = moreWidth,
}: TabFitInput): number {
  if (countFitting(widths, available, gap) === widths.length) {
    return widths.length;
  }

  const count = countFitting(widths, available - gap - moreWidth, gap);
  if (activeIndex < count) return count;
  return countFitting(widths, available - gap - activeMoreWidth, gap);
}

export function resolveActiveTab(
  tabs: InstanceTabItem[],
  requested: InstanceTab | undefined,
): InstanceTab {
  const wanted = requested === "arguments" ? "settings" : requested;
  if (wanted && tabs.some((tab) => tab.id === wanted)) return wanted;
  return "overview";
}
