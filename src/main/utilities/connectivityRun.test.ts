import { describe, expect, it, vi } from "vitest";
import type {
  ConnectivityCheckResult,
  ConnectivityEvent,
} from "@/types/Connectivity";
import { createSharedConnectivityRun } from "./connectivityRun";

const start = (id: string): ConnectivityEvent => ({ kind: "start", id, at: 1 });

function heldRun() {
  const runs: {
    emit: (event: ConnectivityEvent) => void;
    finish: (results: ConnectivityCheckResult[]) => void;
    fail: (error: Error) => void;
  }[] = [];
  const join = createSharedConnectivityRun(
    (emit) =>
      new Promise((finish, fail) => {
        runs.push({ emit, finish, fail });
      }),
  );
  return { join, runs };
}

describe("shared connectivity run", () => {
  it("replays what already happened to a window that joins halfway", async () => {
    const { join, runs } = heldRun();
    const first = vi.fn();
    const second = vi.fn();

    const initial = join(1, first);
    runs[0].emit(start("a"));
    const joined = join(2, second);
    runs[0].emit(start("b"));
    runs[0].finish([]);

    expect(runs).toHaveLength(1);
    expect(second.mock.calls.map(([event]) => event.id)).toEqual(["a", "b"]);
    expect(first).toHaveBeenCalledTimes(2);
    expect(await joined).toBe(await initial);
  });

  it("does not double events for a window that closed and reopened the check", () => {
    const { join, runs } = heldRun();
    const closed = vi.fn();
    const reopened = vi.fn();

    void join(1, closed);
    void join(1, reopened);
    runs[0].emit(start("a"));

    expect(closed).not.toHaveBeenCalled();
    expect(reopened).toHaveBeenCalledTimes(1);
  });

  it("starts from scratch after a finished or failed run", async () => {
    const { join, runs } = heldRun();
    const listener = vi.fn();

    const first = join(1, listener);
    runs[0].emit(start("a"));
    runs[0].finish([]);
    await first;

    const second = join(1, listener);
    expect(listener).toHaveBeenCalledTimes(1);
    runs[1].fail(new Error("boom"));
    await expect(second).rejects.toThrow("boom");

    void join(1, listener);
    expect(runs).toHaveLength(3);
  });
});
