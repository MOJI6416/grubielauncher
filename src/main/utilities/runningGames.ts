import { execFile } from "child_process";
import { EventEmitter } from "events";
import path from "path";
import fs from "fs-extra";
import { getDataRoot } from "./dataRoot";
import { writeJsonAtomic } from "./atomicJson";
import { gameRuntime, type GameProcess } from "./runtime";

const WATCH_MS = 1000;
const MAX_REMEMBERED = 32;

export interface RememberedGame {
  pid: number;
  versionName: string;
  versionPath: string;
  instance: number;
  startedAt: number;
}

export interface GameProbe {
  isAlive: (pid: number) => boolean;
  commandLine: (pid: number) => Promise<string | null>;
}

let writes: Promise<void> = Promise.resolve();

function outlivesLauncher(): boolean {
  return process.platform !== "win32";
}

function storePath(): string {
  return path.join(getDataRoot(), "running-games.json");
}

function isRemembered(value: unknown): value is RememberedGame {
  const game = value as Partial<RememberedGame> | null;
  return (
    typeof game === "object" &&
    game !== null &&
    Number.isInteger(game.pid) &&
    Number(game.pid) > 1 &&
    typeof game.versionName === "string" &&
    typeof game.versionPath === "string" &&
    game.versionPath.length > 0 &&
    Number.isInteger(game.instance) &&
    typeof game.startedAt === "number"
  );
}

async function readRemembered(): Promise<RememberedGame[]> {
  try {
    const stored: unknown = await fs.readJSON(storePath());
    return Array.isArray(stored) ? stored.filter(isRemembered) : [];
  } catch {
    return [];
  }
}

function update(
  change: (games: RememberedGame[]) => RememberedGame[],
): Promise<void> {
  writes = writes
    .then(async () => {
      const next = change(await readRemembered()).slice(-MAX_REMEMBERED);
      if (next.length) await writeJsonAtomic(storePath(), next);
      else await fs.remove(storePath());
    })
    .catch((error) =>
      console.warn("[game] could not remember the running games:", error),
    );
  return writes;
}

export async function rememberGame(game: RememberedGame): Promise<void> {
  if (!outlivesLauncher()) return;
  await update((games) => [
    ...games.filter((entry) => entry.pid !== game.pid),
    game,
  ]);
}

export async function forgetGame(pid: number | undefined): Promise<void> {
  if (!outlivesLauncher() || !pid) return;
  await update((games) => games.filter((entry) => entry.pid !== pid));
}

const systemProbe: GameProbe = {
  isAlive: (pid) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === "EPERM";
    }
  },
  commandLine: async (pid) =>
    (process.platform === "linux" ? await procCommandLine(pid) : null) ??
    (await psCommandLine(pid)),
};

async function procCommandLine(pid: number): Promise<string | null> {
  try {
    const raw = await fs.readFile(`/proc/${pid}/cmdline`, "utf-8");
    return raw.replaceAll("\0", " ").trim() || null;
  } catch {
    return null;
  }
}

function psCommandLine(pid: number): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      "ps",
      ["-ww", "-p", String(pid), "-o", "command="],
      { maxBuffer: 4 * 1024 * 1024, timeout: 5000 },
      (error, stdout) => resolve(error ? null : stdout.trim() || null),
    );
  });
}

class AdoptedGame extends EventEmitter implements GameProcess {
  public exitCode: number | null = null;
  public signalCode: NodeJS.Signals | null = null;
  private readonly timer: NodeJS.Timeout;

  constructor(
    public readonly pid: number,
    isAlive: (pid: number) => boolean,
  ) {
    super();
    this.timer = setInterval(() => {
      if (isAlive(pid)) return;
      clearInterval(this.timer);
      this.exitCode = 0;
      this.emit("close", 0, null);
    }, WATCH_MS);
    this.timer.unref?.();
  }
}

export async function adoptRunningGames(
  onClosed: (game: RememberedGame) => void,
  probe: GameProbe = systemProbe,
): Promise<RememberedGame[]> {
  if (!outlivesLauncher()) return [];

  const adopted: RememberedGame[] = [];

  for (const game of await readRemembered()) {
    if (gameRuntime.isInstanceBusy(game.versionName, game.instance)) continue;

    const command = probe.isAlive(game.pid)
      ? await probe.commandLine(game.pid)
      : null;
    if (!command?.includes(game.versionPath)) {
      await forgetGame(game.pid);
      continue;
    }

    const adoptedProcess = new AdoptedGame(game.pid, probe.isAlive);
    const { versionName, versionPath, instance } = game;
    const key = gameRuntime.register({
      process: adoptedProcess,
      versionName,
      versionPath,
      instance,
      serverPort: null,
      accessToken: "",
      startedAt: game.startedAt,
    });
    gameRuntime.emitStarted({ key, versionName, instance });

    adoptedProcess.once("close", () => {
      gameRuntime.unregister(versionName, instance, adoptedProcess);
      gameRuntime.emitClose({ key, versionName, instance, code: 0 });
      void forgetGame(game.pid);
      onClosed(game);
    });
    adopted.push(game);
  }

  return adopted;
}
