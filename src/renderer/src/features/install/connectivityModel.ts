import {
  ConnectivityCheckPlanEntry,
  ConnectivityCheckResult,
  ConnectivityEvent,
  ConnectivityGroup,
} from "@/types/Connectivity";
import { DownloadSource } from "@/types/Settings";
import type { DownloadVerdict } from "@renderer/utilities/connectivityVerdict";

export const CONNECTIVITY_GROUP_ORDER: ConnectivityGroup[] = [
  "grubie",
  "minecraft",
  "mirror",
  "mods",
  "loaders",
  "java",
];

export const SLOW_REPLY_MS = 900;

export type LatencyTone = "fast" | "ok" | "slow";

export type LinkState = "idle" | "out" | "ok" | "slow" | "fail";

export interface ConnectivityLink {
  startedAt: number;
  resolvedAt: number | null;
  result: ConnectivityCheckResult | null;
}

export type ConnectivityLinks = Record<string, ConnectivityLink>;

export type ConnectivityOutcome = "ok" | "partial" | "offline" | "empty";

export type ConnectivityTone = "success" | "warning" | "destructive";

export interface ConnectivityGroupRow {
  id: string;
  name: string;
  result: ConnectivityCheckResult | null;
}

export interface ConnectivityGroupView {
  group: ConnectivityGroup;
  rows: ConnectivityGroupRow[];
  results: ConnectivityCheckResult[];
  okCount: number;
  total: number;
}

export function applyConnectivityEvent(
  links: ConnectivityLinks,
  event: ConnectivityEvent,
): ConnectivityLinks {
  if (event.kind === "start") {
    if (links[event.id]) return links;
    return {
      ...links,
      [event.id]: { startedAt: event.at, resolvedAt: null, result: null },
    };
  }

  const known = links[event.result.id];
  if (known?.result) return links;
  return {
    ...links,
    [event.result.id]: {
      startedAt: known?.startedAt ?? event.at,
      resolvedAt: event.at,
      result: event.result,
    },
  };
}

export function finishConnectivity(
  links: ConnectivityLinks,
  results: ConnectivityCheckResult[],
  at: number,
): ConnectivityLinks {
  if (results.length === 0) return {};
  return results.reduce(
    (next, result) =>
      applyConnectivityEvent(next, { kind: "result", result, at }),
    links,
  );
}

export function linkResults(
  links: ConnectivityLinks,
): ConnectivityCheckResult[] {
  return Object.values(links).flatMap((link) => link.result ?? []);
}

const NAMED_CHECKS = 3;

export function nameChecks(checks: { name: string }[]): string {
  return checks.length > NAMED_CHECKS
    ? String(checks.length)
    : checks.map((check) => check.name).join(", ");
}

export function linkState(link: ConnectivityLink | undefined): LinkState {
  if (!link) return "idle";
  if (!link.result) return "out";
  if (!link.result.ok) return "fail";
  return latencyTone(link.result.latencyMs) === "slow" ? "slow" : "ok";
}

export function connectivityOutcome(
  results: ConnectivityCheckResult[],
): ConnectivityOutcome {
  if (results.length === 0) return "empty";
  const reached = results.filter((result) => result.ok).length;
  if (reached === results.length) return "ok";
  return reached === 0 ? "offline" : "partial";
}

export function connectivityTone(
  outcome: ConnectivityOutcome,
  verdict: Pick<DownloadVerdict, "downloadsOk">,
): ConnectivityTone {
  if (outcome === "ok") return "success";
  if (outcome === "empty") return "warning";
  return verdict.downloadsOk ? "warning" : "destructive";
}

export function averageLatency(
  results: ConnectivityCheckResult[],
): number | null {
  const measured = results.flatMap((result) =>
    result.ok && result.latencyMs !== null ? result.latencyMs : [],
  );
  if (measured.length === 0) return null;
  return Math.round(
    measured.reduce((sum, value) => sum + value, 0) / measured.length,
  );
}

export function groupConnectivity(
  results: ConnectivityCheckResult[],
  plan: ConnectivityCheckPlanEntry[] = [],
): ConnectivityGroupView[] {
  const views: ConnectivityGroupView[] = [];
  const byId = new Map(results.map((result) => [result.id, result]));

  for (const group of CONNECTIVITY_GROUP_ORDER) {
    const list = results
      .filter((result) => result.group === group)
      .sort((left, right) => left.name.localeCompare(right.name));

    const planned = plan
      .filter((entry) => entry.group === group)
      .sort((left, right) => left.name.localeCompare(right.name));

    const rows: ConnectivityGroupRow[] = planned.length
      ? planned.map((entry) => ({
          id: entry.id,
          name: entry.name,
          result: byId.get(entry.id) ?? null,
        }))
      : list.map((result) => ({ id: result.id, name: result.name, result }));

    if (rows.length === 0) continue;

    views.push({
      group,
      rows,
      results: list,
      okCount: list.filter((result) => result.ok).length,
      total: rows.length,
    });
  }

  return views;
}

export function latencyTone(ms: number | null | undefined): LatencyTone {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "ok";
  if (ms < 150) return "fast";
  if (ms < SLOW_REPLY_MS) return "ok";
  return "slow";
}

export function latencyBars(ms: number | null | undefined): number {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return 0;
  if (ms < 150) return 5;
  if (ms < 400) return 4;
  if (ms < SLOW_REPLY_MS) return 3;
  return ms < 2500 ? 2 : 1;
}

export function buildConnectivityReport(
  results: ConnectivityCheckResult[],
  source: DownloadSource,
): string {
  const lines = [`source: ${source}`];

  for (const view of groupConnectivity(results)) {
    lines.push("");
    lines.push(`${view.group}: ${view.okCount}/${view.total}`);

    for (const result of view.results) {
      lines.push(
        result.ok
          ? `  ok   ${result.id} ${result.latencyMs ?? "?"}ms ${result.target}`
          : `  fail ${result.id} ${result.target}${
              result.error ? ` — ${result.error}` : ""
            }`,
      );
    }
  }

  return lines.join("\n");
}
