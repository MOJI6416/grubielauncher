import { describe, expect, it } from "vitest";
import type { IConsole } from "@/types/Console";
import { withRunningGames } from "./runningGames";

const console = (patch: Partial<IConsole> = {}): IConsole => ({
  versionName: "Pack",
  instance: 0,
  status: "running",
  startTime: 5,
  messages: [],
  ...patch,
});

describe("withRunningGames", () => {
  it("shows a game that outlived the launcher window as running", () => {
    expect(
      withRunningGames([], [{ versionName: "Pack", instance: 0, startedAt: 9 }]),
    ).toEqual([console({ startTime: 9 })]);
  });

  it("leaves a game the launcher already shows alone", () => {
    const known = [console()];

    expect(
      withRunningGames(known, [
        { versionName: "Pack", instance: 0, startedAt: 9 },
      ]),
    ).toBe(known);
  });

  it("replaces the finished run of the same instance", () => {
    const next = withRunningGames(
      [console({ status: "stopped" }), console({ versionName: "Other" })],
      [{ versionName: "Pack", instance: 0, startedAt: 9 }],
    );

    expect(next).toHaveLength(2);
    expect(next.find((entry) => entry.versionName === "Pack")).toMatchObject({
      status: "running",
      startTime: 9,
    });
  });
});
