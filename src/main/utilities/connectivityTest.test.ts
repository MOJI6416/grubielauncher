import axios from "axios";
import net from "net";
import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectivityEvent } from "@/types/Connectivity";
import { getConnectivityPlan, runConnectivityTests } from "./connectivityTest";

const wait = vi.hoisted(() => vi.fn(async (_ms: number) => undefined));

vi.mock("timers/promises", () => ({
  default: { setTimeout: wait },
  setTimeout: wait,
}));

vi.mock("./payloadProbe", async (original) => ({
  ...(await original<typeof import("./payloadProbe")>()),
  probePayload: vi.fn(async () => {
    throw new Error("payload down");
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function refuseSockets() {
  vi.spyOn(net, "createConnection").mockImplementation(() => {
    const socket = Object.assign(new EventEmitter(), {
      setTimeout: vi.fn(),
      destroy: vi.fn(),
    });
    queueMicrotask(() => socket.emit("error", new Error("refused")));
    return socket as unknown as net.Socket;
  });
}

describe("connectivity plan", () => {
  it("checks the fallback backend host too, not only the primary", () => {
    const ids = getConnectivityPlan().map((entry) => entry.id);

    expect(ids).toContain("grubie_api");
    expect(ids).toContain("grubie_api_direct");
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("connectivity run", () => {
  it("announces every knock before its reply and reports replies as they land", async () => {
    refuseSockets();
    vi.spyOn(axios, "get").mockImplementation(async (url) => {
      if (String(url).includes("fabricmc")) {
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      return { status: 200, data: null };
    });

    const events: ConnectivityEvent[] = [];
    const results = await runConnectivityTests({
      onEvent: (event) => events.push(event),
    });
    const ids = getConnectivityPlan().map((entry) => entry.id);
    const at = (kind: ConnectivityEvent["kind"], id: string) =>
      events.findIndex(
        (event) =>
          event.kind === kind &&
          (event.kind === "start" ? event.id : event.result.id) === id,
      );

    expect(events).toHaveLength(ids.length * 2);
    for (const id of ids) {
      expect(at("start", id)).toBeGreaterThanOrEqual(0);
      expect(at("start", id)).toBeLessThan(at("result", id));
    }
    expect(events.at(-1)).toMatchObject({ result: { id: "fabric_meta" } });
    expect(results.map((result) => result.id)).toEqual(ids);
    expect(results.find((result) => result.id === "grubie_join")).toMatchObject(
      { ok: false, error: "refused" },
    );
  });

  it("knocks one by one when asked to keep a gap", async () => {
    refuseSockets();
    vi.spyOn(axios, "get").mockResolvedValue({ status: 200, data: null });

    await runConnectivityTests();
    expect(wait).not.toHaveBeenCalled();

    await runConnectivityTests({ gapMs: 50 });
    expect(wait.mock.calls.map(([ms]) => ms)).toEqual(
      getConnectivityPlan().map((_, index) => index * 50),
    );
  });
});
