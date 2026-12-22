import type { IUpdateStatus } from "@/types/IFriend";
import type { GameProcessRecord } from "./runtime";

export function shownGame(
  processes: ReadonlyMap<string, GameProcessRecord>,
): GameProcessRecord | null {
  return [...processes.values()].at(-1) ?? null;
}

export function presenceOf(game: GameProcessRecord | null): IUpdateStatus {
  if (!game) return { versionName: "", versionCode: "", serverAddress: "" };

  return {
    versionName: game.versionName,
    serverAddress: game.serverAddress ?? "",
  };
}
