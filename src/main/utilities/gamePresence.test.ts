import { describe, expect, it } from "vitest";
import { presenceOf, shownGame } from "./gamePresence";
import type { GameProcessRecord } from "./runtime";

function game(
  versionName: string,
  serverAddress?: string,
): GameProcessRecord {
  return { versionName, serverAddress } as GameProcessRecord;
}

describe("presence of several running games", () => {
  it("shows the game that was started last", () => {
    const first = game("Survival", "play.example.com:25565");
    const second = game("Creative");
    const running = new Map([
      ["Survival:0", first],
      ["Creative:0", second],
    ]);

    expect(shownGame(running)).toBe(second);

    running.delete("Creative:0");
    expect(presenceOf(shownGame(running))).toEqual({
      versionName: "Survival",
      serverAddress: "play.example.com:25565",
    });
  });

  it("clears the presence once every game is closed", () => {
    expect(presenceOf(shownGame(new Map()))).toEqual({
      versionName: "",
      versionCode: "",
      serverAddress: "",
    });
  });
});
