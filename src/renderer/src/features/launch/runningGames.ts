import type { IConsole, IRunningGame } from "@/types/Console";

export function withRunningGames(
  consoles: IConsole[],
  running: IRunningGame[],
): IConsole[] {
  const missing = running.filter(
    (game) =>
      !consoles.some(
        (entry) =>
          entry.versionName === game.versionName &&
          entry.instance === game.instance &&
          entry.status === "running",
      ),
  );
  if (!missing.length) return consoles;

  return [
    ...consoles.filter(
      (entry) =>
        !missing.some(
          (game) =>
            game.versionName === entry.versionName &&
            game.instance === entry.instance,
        ),
    ),
    ...missing.map(
      (game): IConsole => ({
        versionName: game.versionName,
        instance: game.instance,
        status: "running",
        startTime: game.startedAt,
        messages: [],
      }),
    ),
  ];
}
