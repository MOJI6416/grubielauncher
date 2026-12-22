import { describe, expect, it } from "vitest";
import { ConnectivityCheckResult } from "@/types/Connectivity";
import {
  applyConnectivityEvent,
  averageLatency,
  buildConnectivityReport,
  connectivityOutcome,
  connectivityTone,
  finishConnectivity,
  groupConnectivity,
  latencyBars,
  latencyTone,
  linkResults,
  linkState,
  nameChecks,
} from "./connectivityModel";

function result(
  id: string,
  group: ConnectivityCheckResult["group"],
  ok: boolean,
  latencyMs: number | null = 120,
  name = id,
): ConnectivityCheckResult {
  return { id, name, group, target: `https://${id}`, ok, latencyMs };
}

describe("connectivity links", () => {
  const reply = result("a", "grubie", true);

  it("goes from idle through a knock to the reply", () => {
    const out = applyConnectivityEvent({}, { kind: "start", id: "a", at: 10 });
    const done = applyConnectivityEvent(out, {
      kind: "result",
      result: reply,
      at: 130,
    });

    expect(linkState(undefined)).toBe("idle");
    expect(linkState(out.a)).toBe("out");
    expect(linkState(done.a)).toBe("ok");
    expect(done.a).toEqual({ startedAt: 10, resolvedAt: 130, result: reply });
    expect(linkResults(out)).toEqual([]);
    expect(linkResults(done)).toEqual([reply]);
  });

  it("marks slow and failed replies", () => {
    const land = (value: ConnectivityCheckResult) =>
      linkState(
        applyConnectivityEvent({}, { kind: "result", result: value, at: 1 }).a,
      );

    expect(land(result("a", "grubie", true, 1500))).toBe("slow");
    expect(land(result("a", "grubie", false, null))).toBe("fail");
  });

  it("ignores events it has already seen", () => {
    const done = applyConnectivityEvent(
      {},
      { kind: "result", result: reply, at: 130 },
    );

    expect(
      applyConnectivityEvent(done, { kind: "start", id: "a", at: 200 }),
    ).toBe(done);
    expect(
      applyConnectivityEvent(done, { kind: "result", result: reply, at: 200 }),
    ).toBe(done);
  });

  it("fills in replies that never came as events", () => {
    const missed = result("b", "mirror", false, null);
    const links = finishConnectivity(
      applyConnectivityEvent({}, { kind: "start", id: "b", at: 5 }),
      [reply, missed],
      300,
    );

    expect(links.a.result).toBe(reply);
    expect(links.b).toEqual({ startedAt: 5, resolvedAt: 300, result: missed });
  });

  it("drops half-done links when the check returned nothing", () => {
    const out = applyConnectivityEvent({}, { kind: "start", id: "a", at: 10 });
    expect(finishConnectivity(out, [], 300)).toEqual({});
  });
});

describe("connectivity outcome", () => {
  const up = result("a", "grubie", true, 100);
  const down = result("b", "mods", false, null);

  it("tells a full, partial, dead and empty check apart", () => {
    expect(connectivityOutcome([up])).toBe("ok");
    expect(connectivityOutcome([up, down])).toBe("partial");
    expect(connectivityOutcome([down])).toBe("offline");
    expect(connectivityOutcome([])).toBe("empty");
  });

  it("turns red only when downloads will not work", () => {
    expect(connectivityTone("ok", { downloadsOk: true })).toBe("success");
    expect(connectivityTone("partial", { downloadsOk: true })).toBe("warning");
    expect(connectivityTone("partial", { downloadsOk: false })).toBe(
      "destructive",
    );
    expect(connectivityTone("offline", { downloadsOk: false })).toBe(
      "destructive",
    );
    expect(connectivityTone("empty", { downloadsOk: false })).toBe("warning");
  });

  it("averages only servers that answered", () => {
    expect(averageLatency([up, down, result("c", "java", true, 201)])).toBe(
      151,
    );
    expect(averageLatency([down])).toBeNull();
  });

  it("names a few servers and counts many", () => {
    expect(nameChecks([up, down])).toBe("a, b");
    expect(nameChecks([up, down, up, down])).toBe("4");
    expect(nameChecks([])).toBe("");
  });
});

describe("groupConnectivity", () => {
  it("orders groups and sorts rows by name", () => {
    const views = groupConnectivity([
      result("java_cdn", "java", true, 100, "Zeta"),
      result("mirror_health", "mirror", false, null),
      result("grubie_api", "grubie", true, 100, "Alpha"),
      result("grubie_cdn", "grubie", false, null, "Beta"),
    ]);

    expect(views.map((view) => view.group)).toEqual([
      "grubie",
      "mirror",
      "java",
    ]);
    expect(views[0].results.map((item) => item.name)).toEqual([
      "Alpha",
      "Beta",
    ]);
    expect(views[0].okCount).toBe(1);
    expect(views[0].total).toBe(2);
  });

  it("skips groups without results", () => {
    expect(groupConnectivity([])).toEqual([]);
  });
});

describe("latencyTone", () => {
  it("buckets latency", () => {
    expect(latencyTone(80)).toBe("fast");
    expect(latencyTone(240)).toBe("ok");
    expect(latencyTone(400)).toBe("ok");
    expect(latencyTone(1500)).toBe("slow");
    expect(latencyTone(null)).toBe("ok");
  });

  it("fills fewer bars the longer the reply takes", () => {
    expect([80, 240, 700, 1500, 6000, null].map(latencyBars)).toEqual([
      5, 4, 3, 2, 1, 0,
    ]);
  });
});

describe("buildConnectivityReport", () => {
  it("lists every check with its verdict", () => {
    const report = buildConnectivityReport(
      [
        result("grubie_api", "grubie", true, 90),
        { ...result("mirror_health", "mirror", false, null), error: "ETIMEDOUT" },
      ],
      "auto",
    );

    expect(report).toContain("source: auto");
    expect(report).toContain("grubie: 1/1");
    expect(report).toContain("ok   grubie_api 90ms");
    expect(report).toContain("fail mirror_health");
    expect(report).toContain("ETIMEDOUT");
  });
});
