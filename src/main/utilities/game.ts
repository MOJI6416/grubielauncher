import { execFile, spawn } from "child_process";
import os from "os";
import path from "path";
import fs from "fs-extra";
import { GameExitTrace, reportGameExit } from "./gameExit";
import { clearConsoleOutput, recordConsoleOutput } from "./consoleBuffer";
import { gameProcesses, gameRuntime, type GameProcess } from "./runtime";
import { adoptRunningGames, forgetGame, rememberGame } from "./runningGames";
import { mainWindow } from "../windows/mainWindow";
import { IConsoleMessage } from "@/types/Console";
import { listTcpConnections } from "./tcpConnections";
import { rpc } from "../rpc";
import { parseMinecraftServerConnectionLine } from "./gameConnection";
import { journal, type JournalSpan } from "../journal/journal";
import {
  LaunchWatch,
  launchStallHint,
  type LaunchStallContext,
} from "../journal/launchWatch";
import { GameOutputLog, gameOutputDir } from "../journal/gameOutputLog";
import { childProcessEnv } from "./childEnv";
import {
  classifyConsoleStream,
  createLineReader,
  mergeConsoleMessages,
} from "./consoleLog";
import {
  beginSession,
  detachSession,
  endSession,
  finishSession,
  markSessionReady,
  setSessionServer,
  type SessionContext,
} from "./statistics";
import { hideWindowForGame, returnWindowAfterGame } from "./gameWindow";
import { presenceOf, shownGame } from "./gamePresence";
import { GameMetricsRecorder } from "./gameMetrics";

function safeSend(channel: string, ...args: any[]) {
  if (
    !mainWindow ||
    mainWindow.isDestroyed() ||
    mainWindow.webContents.isDestroyed()
  )
    return;
  try {
    mainWindow.webContents.send(channel, ...args);
  } catch {}
}

const SIGNAL_EXIT_BASE = 128;

function safeTaskbarProgress(mode: "indeterminate" | "none") {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    mainWindow.setProgressBar(mode === "none" ? -1 : 2, { mode });
  } catch {}
}

function safeRestoreIfMinimized() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    if (mainWindow.isMinimized()) mainWindow.restore();
  } catch {}
}

function waitForExit(
  child: GameProcess,
  timeoutMs: number,
): Promise<boolean> {
  if (child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    let settled = false;

    const cleanup = () => {
      child.off("close", onClose);
      clearTimeout(timeoutId);
    };

    const onClose = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(true);
    };

    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(false);
    }, timeoutMs);

    child.once("close", onClose);
  });
}

function execFileSafe(command: string, args: string[]): Promise<void> {
  return new Promise((resolve) => {
    execFile(command, args, { windowsHide: true }, () => resolve());
  });
}

function pgrepChildProcessIds(pid: number): Promise<number[] | null> {
  return new Promise((resolve) => {
    execFile("pgrep", ["-P", String(pid)], (error, stdout) => {
      if (error) {
        resolve((error as { code?: unknown }).code === 1 ? [] : null);
        return;
      }

      resolve(
        stdout
          .split(/\r?\n/)
          .map((line) => Number.parseInt(line.trim(), 10))
          .filter((value) => Number.isInteger(value) && value > 0),
      );
    });
  });
}

function psChildProcessIds(pid: number): Promise<number[]> {
  return new Promise((resolve) => {
    execFile("ps", ["-A", "-o", "pid=,ppid="], (error, stdout) => {
      if (error) {
        resolve([]);
        return;
      }

      const childIds: number[] = [];
      for (const line of stdout.split(/\r?\n/)) {
        const [childPid, parentPid] = line.trim().split(/\s+/).map(Number);
        if (parentPid === pid && Number.isInteger(childPid) && childPid > 0) {
          childIds.push(childPid);
        }
      }

      resolve(childIds);
    });
  });
}

async function getChildProcessIds(pid: number): Promise<number[]> {
  if (process.platform === "win32") return [];

  const byPgrep = await pgrepChildProcessIds(pid);
  if (byPgrep !== null) return byPgrep;

  return await psChildProcessIds(pid);
}

async function killUnixProcessTree(
  pid: number,
  signal: NodeJS.Signals,
  visited = new Set<number>(),
): Promise<void> {
  if (!Number.isInteger(pid) || pid <= 0 || visited.has(pid)) return;
  visited.add(pid);

  const childIds = await getChildProcessIds(pid);
  await Promise.all(
    childIds.map((childPid) => killUnixProcessTree(childPid, signal, visited)),
  );

  try {
    process.kill(pid, signal);
  } catch {}
}

async function terminateProcessTree(
  child: GameProcess,
): Promise<void> {
  const pid = child.pid;
  if (!pid) return;

  if (process.platform === "win32") {
    await execFileSafe("taskkill", ["/PID", String(pid), "/T"]);
    if (!(await waitForExit(child, 2000))) {
      await execFileSafe("taskkill", ["/PID", String(pid), "/T", "/F"]);
      await waitForExit(child, 2000);
    }
    return;
  }

  await killUnixProcessTree(pid, "SIGTERM");
  if (await waitForExit(child, 2000)) return;

  await killUnixProcessTree(pid, "SIGKILL");
  await waitForExit(child, 2000);
}

export interface RunJarOptions {
  signal?: AbortSignal;
  onOutput?: (event: { stream: "stdout" | "stderr"; message: string }) => void;
  timeoutMs?: number;
}

const RUN_JAR_TIMEOUT_MS = 15 * 60 * 1000;

function normalizeRunJarOptions(
  optionsOrSignal?: AbortSignal | RunJarOptions,
): RunJarOptions {
  if (!optionsOrSignal) return {};
  if ("aborted" in optionsOrSignal && "addEventListener" in optionsOrSignal) {
    return { signal: optionsOrSignal };
  }

  return optionsOrSignal;
}

export function runJar(
  command: string,
  args: string[],
  cwd: string,
  optionsOrSignal?: AbortSignal | RunJarOptions,
) {
  return new Promise((resolve, reject) => {
    const options = normalizeRunJarOptions(optionsOrSignal);
    const signal = options.signal;
    let settled = false;
    let successSeen = false;
    let timeoutId: NodeJS.Timeout | null = null;

    const settleResolve = (value: any) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const settleReject = (err: any) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
      try {
        jar.kill();
      } catch {}
    };

    const jar = spawn(command, args, { cwd, env: childProcessEnv() });

    const onAbort = () => {
      void terminateProcessTree(jar).finally(() => {
        settleReject(new Error("AbortError"));
      });
    };

    const onTimeout = () => {
      void terminateProcessTree(jar).finally(() => {
        settleReject(new Error("Loader installer timed out"));
      });
    };

    const onStdout = (data: any) => {
      const output = data.toString();
      options.onOutput?.({ stream: "stdout", message: output });
      if (output.includes("Successfully installed client into launcher.")) {
        successSeen = true;
      }
    };

    const onStderr = (data: any) => {
      const output = data.toString();
      options.onOutput?.({ stream: "stderr", message: output });
    };

    const onClose = (code: any) => {
      settleResolve(successSeen ? "done" : code);
    };

    const onError = (err: any) => {
      settleReject(err);
    };

    function cleanup() {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      try {
        signal?.removeEventListener("abort", onAbort);
        jar.stdout?.off("data", onStdout);
        jar.stderr?.off("data", onStderr);
        jar.off("close", onClose);
        jar.off("error", onError);
      } catch {}
    }

    if (signal?.aborted) {
      onAbort();
    } else {
      signal?.addEventListener("abort", onAbort);
    }

    jar.stdout?.on("data", onStdout);
    jar.stderr?.on("data", onStderr);
    jar.on("close", onClose);
    jar.on("error", onError);

    if (!settled) {
      timeoutId = setTimeout(
        onTimeout,
        options.timeoutMs ?? RUN_JAR_TIMEOUT_MS,
      );
    }
  });
}

const SERVER_INSTALL_TIMEOUT_MS = 15 * 60 * 1000;
const INSTALLER_TAIL_LINES = 6;
const INSTALLER_LINE_LIMIT = 160;
const GAME_READY_MARKERS = [
  "Setting gameDir",
  "Setting user",
  "Starting up SoundSystem",
];

const SERVER_READY_MARKERS = [
  "EULA",
  'For help, type "help"',
  "For help, type 'help'",
];

export interface InstallServerOptions {
  signal?: AbortSignal;
  resolveOnEulaFile?: boolean;
}

export function installServer(
  command: string,
  args: string[],
  serverPath: string,
  onOutput?: (message: string) => void,
  options: InstallServerOptions = {},
) {
  const signal = options.signal;

  return new Promise((resolve, reject) => {
    let settled = false;
    let eulaPoll: NodeJS.Timeout | null = null;
    let timeoutId: NodeJS.Timeout | null = null;
    const outputTail: string[] = [];

    const stopWatchers = () => {
      if (eulaPoll) clearInterval(eulaPoll);
      if (timeoutId) clearTimeout(timeoutId);
      eulaPoll = null;
      timeoutId = null;
    };

    const settleResolve = (value: any) => {
      if (settled) return;
      settled = true;
      cleanup();

      if (server.exitCode === null && server.signalCode === null) {
        void terminateProcessTree(server).finally(() => resolve(value));
        return;
      }

      resolve(value);
    };

    const settleReject = (err: any) => {
      if (settled) return;
      settled = true;
      cleanup();
      void terminateProcessTree(server).finally(() => reject(err));
    };

    const server = spawn(command, args, {
      cwd: serverPath,
      env: childProcessEnv(),
    });

    const collectOutput = (chunk: string) => {
      for (const rawLine of chunk.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;
        outputTail.push(line.slice(0, INSTALLER_LINE_LIMIT));
        if (outputTail.length > INSTALLER_TAIL_LINES) outputTail.shift();
      }
    };

    const onStdout = (data: any) => {
      const output = data.toString();
      collectOutput(output);
      onOutput?.(output);
      if (
        options.resolveOnEulaFile &&
        SERVER_READY_MARKERS.some((marker) => output.includes(marker))
      ) {
        settleResolve("done");
      }
    };

    const onStderr = (data: any) => {
      const output = data.toString();
      collectOutput(output);
      onOutput?.(output);
    };

    const onClose = (code: any, closeSignal: any) => {
      if (code === 0) {
        settleResolve(code);
        return;
      }

      const details = outputTail.join(" | ");
      const reason =
        code === null
          ? `was stopped by ${closeSignal || "the system"}`
          : `exited with code ${code}`;

      settleReject(
        new Error(
          details
            ? `Server installer ${reason}: ${details}`
            : `Server installer ${reason}`,
        ),
      );
    };

    const onError = (err: any) => {
      settleReject(err);
    };

    const onAbort = () => settleReject(new Error("AbortError"));

    function cleanup() {
      stopWatchers();
      try {
        signal?.removeEventListener("abort", onAbort);
        server.stdout?.off("data", onStdout);
        server.stderr?.off("data", onStderr);
        server.off("close", onClose);
        server.off("error", onError);
      } catch {}
    }

    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener("abort", onAbort);

    server.stdout?.on("data", onStdout);
    server.stderr?.on("data", onStderr);
    server.on("close", onClose);
    server.on("error", onError);

    if (options.resolveOnEulaFile) {
      const eulaPath = path.join(serverPath, "eula.txt");
      eulaPoll = setInterval(() => {
        if (fs.existsSync(eulaPath)) settleResolve("done");
      }, 1000);
    }

    timeoutId = setTimeout(() => {
      settleReject(new Error("Server installer timed out"));
    }, SERVER_INSTALL_TIMEOUT_MS);
  });
}

export async function closeGame(versionName: string, instance: number) {
  const instanceKey = `${versionName}-${instance}`;
  const javaProcess = gameProcesses.get(instanceKey);
  if (!javaProcess) return;

  javaProcess.killedByUser = true;

  await terminateProcessTree(javaProcess.process);
}

export async function adoptSurvivingGames(): Promise<void> {
  const adopted = await adoptRunningGames(({ versionName, instance }) => {
    safeSend("consoleChangeStatus", versionName, instance, "stopped");
    safeSend("friendUpdate", presenceOf(shownGame(gameProcesses)));
    safeSend("launch");
  });

  for (const game of adopted) {
    journal.info("game", "still running after a launcher restart", {
      versionName: game.versionName,
      instance: game.instance,
      pid: game.pid,
    });
  }
}

export function runGame(
  command: string,
  args: string[],
  versionPath: string,
  versionName: string,
  instance: number,
  accessToken: string,
  serverAddress?: string,
  stats?: Pick<
    SessionContext,
    "trackStatistics" | "accountSub" | "accountLabel" | "config" | "pack"
  > & { gcLogPath?: string | null },
  highPriority: boolean = false,
  workingDirectory?: string,
  trace?: JournalSpan,
  extraEnv?: Record<string, string>,
  onExit?: (code: number) => void,
  stallContext?: LaunchStallContext,
) {
  if (gameRuntime.isInstanceBusy(versionName, instance)) {
    throw new Error(
      `Game instance ${versionName}-${instance} is already running`,
    );
  }

  const instanceKey = `${versionName}-${instance}`;

  safeSend("consoleClear", versionName, instance);
  clearConsoleOutput(versionName, instance);
  rpc.setGameLaunching({ versionName, instance, serverAddress });

  const span =
    trace ?? journal.span("game", "launch", { versionName, instance });
  let processFinalized = false;
  const watch = new LaunchWatch({
    span,
    isAlive: () => !processFinalized,
    onStall: (info) => {
      safeSend("launchStalled", {
        versionName,
        instance,
        afterMs: info.afterMs,
        alive: info.alive,
        outLines: info.outLines + info.errLines,
        hint: launchStallHint(info, stallContext),
      });
    },
    onResume: () => {
      safeSend("launchResumed", { versionName, instance });
    },
  });

  const outputLog = GameOutputLog.open({
    dir: gameOutputDir(),
    versionPath,
    instance,
    header: { versionName, instance, launch: span.id },
  });
  const exitTrace = new GameExitTrace();

  span.step("spawning", {
    cwd: workingDirectory || versionPath,
    highPriority,
    serverAddress,
  });

  const startProcess = () => {
    try {
      return spawn(command, args, {
        cwd: workingDirectory || versionPath,
        env: { ...childProcessEnv(), ...extraEnv },
      });
    } catch (error) {
      processFinalized = true;
      watch.failedToStart(error);
      void outputLog?.close({
        error: error instanceof Error ? error.message : String(error),
      });
      rpc.clearGameContext(versionName, instance);
      throw error;
    }
  };
  const javaProcess = startProcess();
  const metrics = new GameMetricsRecorder({
    pid: javaProcess.pid,
    gcLogPath: stats?.trackStatistics ? (stats.gcLogPath ?? null) : null,
  });

  const startedAt = Date.now();

  javaProcess.once("spawn", () => {
    watch.spawned(javaProcess.pid);
    if (javaProcess.pid) {
      void rememberGame({
        pid: javaProcess.pid,
        versionName,
        versionPath,
        instance,
        startedAt,
      });
    }
    if (stats?.trackStatistics) metrics.start();
    safeTaskbarProgress("indeterminate");
    if (highPriority && javaProcess.pid && process.platform === "win32") {
      try {
        os.setPriority(
          javaProcess.pid,
          os.constants.priority.PRIORITY_ABOVE_NORMAL,
        );
      } catch (error) {
        console.warn("Failed to raise game process priority:", error);
      }
    }
    rpc.setGamePlaying({ versionName, instance, serverAddress });
  });

  gameRuntime.register({
    process: javaProcess,
    versionName,
    instance,
    versionPath,
    serverPort: null,
    accessToken,
    startedAt,
  });
  gameRuntime.emitStarted({
    key: instanceKey,
    versionName,
    instance,
  });

  if (stats) {
    beginSession({
      versionName,
      versionPath,
      instance,
      trackStatistics: stats.trackStatistics,
      accountSub: stats.accountSub,
      accountLabel: stats.accountLabel,
      config: stats.config,
      pack: stats.pack,
    });
  }

  const sendServerPresence = (serverAddress: string) => {
    const record = gameProcesses.get(instanceKey);
    if (!record) return;

    record.serverAddress = serverAddress;
    if (shownGame(gameProcesses) === record) {
      safeSend("friendUpdate", { serverAddress });
    }
  };

  const leaveRuntime = (code: number) => {
    const wasShown =
      shownGame(gameProcesses) === gameProcesses.get(instanceKey);

    void forgetGame(javaProcess.pid);
    gameRuntime.unregister(versionName, instance, javaProcess);
    gameRuntime.emitClose({ key: instanceKey, versionName, instance, code });

    if (wasShown) {
      safeSend("friendUpdate", presenceOf(shownGame(gameProcesses)));
    }
  };

  let netstatInFlight = false;
  let intervalId: NodeJS.Timeout | null = null;
  let launchAnnounced = false;

  const checkConnection = (): void => {
    const processData = gameProcesses.get(instanceKey);
    if (!processData || !processData.serverPort) return;

    if (netstatInFlight) return;
    netstatInFlight = true;

    const serverPort = processData.serverPort;

    listTcpConnections()
      .then((connections) => {
        const stillData = gameProcesses.get(instanceKey);
        if (!stillData || stillData.serverPort !== serverPort) return;

        const matching = connections.filter(
          (connection) =>
            connection.remotePort === serverPort &&
            connection.state === "ESTABLISHED",
        );
        const sawPidInfo = matching.some(
          (connection) => connection.pid !== null,
        );

        const connected = sawPidInfo
          ? matching.some((connection) => connection.pid === javaProcess.pid)
          : matching.length > 0;
        if (connected) return;

        sendServerPresence("");
        stillData.serverPort = null;
        rpc.updateGameServer(versionName, instance);
      })
      .catch(() => {})
      .finally(() => {
        netstatInFlight = false;
      });
  };

  intervalId = setInterval(checkConnection, 15000);

  const CONSOLE_FLUSH_MS = 100;
  const pendingConsoleMessages: IConsoleMessage[] = [];
  let consoleFlushTimer: NodeJS.Timeout | null = null;

  const flushConsoleMessages = () => {
    if (consoleFlushTimer) {
      clearTimeout(consoleFlushTimer);
      consoleFlushTimer = null;
    }
    if (pendingConsoleMessages.length === 0) return;

    const merged = mergeConsoleMessages(pendingConsoleMessages.splice(0));

    for (const msg of merged) {
      recordConsoleOutput(versionName, instance, msg.message);
      safeSend("consoleMessage", versionName, instance, msg);
    }
  };

  const queueConsoleMessage = (msg: IConsoleMessage) => {
    pendingConsoleMessages.push(msg);
    if (!consoleFlushTimer) {
      consoleFlushTimer = setTimeout(flushConsoleMessages, CONSOLE_FLUSH_MS);
    }
  };

  const handleServerConnectionMessage = (message: string) => {
    const connection = parseMinecraftServerConnectionLine(message);
    if (!connection) return;

    const processData = gameProcesses.get(instanceKey);
    if (!processData) return;

    processData.serverPort = connection.serverPort;
    setSessionServer(
      versionName,
      instance,
      `${connection.serverAddress}:${connection.serverPort}`,
    );
    gameRuntime.emitServerConnection({
      key: instanceKey,
      versionName,
      instance,
      serverAddress: connection.serverAddress,
      serverPort: connection.serverPort,
    });
    sendServerPresence(
      `${connection.serverAddress}:${connection.serverPort}`,
    );
    rpc.updateGameServer(
      versionName,
      instance,
      `${connection.serverAddress}:${connection.serverPort}`,
    );
  };

  const stdoutReader = createLineReader((message) => {
    watch.line("out", message);
    outputLog?.line("out", message);
    exitTrace.line(message);
    metrics.line(message);
    gameRuntime.emitStdout({
      key: instanceKey,
      versionName,
      instance,
      message,
    });

    const readyMarker = launchAnnounced
      ? undefined
      : GAME_READY_MARKERS.find((marker) => message.includes(marker));
    if (readyMarker) {
      launchAnnounced = true;
      watch.ready(readyMarker);
      markSessionReady(versionName, instance);
      safeTaskbarProgress("none");
      hideWindowForGame();
      safeSend("launch");
    }

    handleServerConnectionMessage(message);

    queueConsoleMessage({
      type: classifyConsoleStream(message, "stdout"),
      message,
      tips: [],
    });
  });

  const stderrReader = createLineReader((message) => {
    watch.line("err", message);
    outputLog?.line("err", message);
    exitTrace.line(message);
    gameRuntime.emitStderr({
      key: instanceKey,
      versionName,
      instance,
      message,
    });

    handleServerConnectionMessage(message);

    queueConsoleMessage({
      type: classifyConsoleStream(message, "stderr"),
      message,
      tips: [],
    });
  });

  javaProcess.stdout?.on("data", (data: Buffer) => stdoutReader.push(data));
  javaProcess.stderr?.on("data", (data: Buffer) => stderrReader.push(data));

  const finalizeConsole = () => {
    stdoutReader.flush();
    stderrReader.flush();
    flushConsoleMessages();
  };

  javaProcess.on("error", (err) => {
    if (processFinalized) return;
    processFinalized = true;

    if (intervalId) clearInterval(intervalId);
    metrics.stop();
    finalizeConsole();
    watch.failedToStart(err);
    void outputLog?.close({ error: (err as Error)?.message || String(err) });

    void endSession(versionName, instance, 1).finally(() =>
      safeSend("playtimeRecorded"),
    );
    onExit?.(1);
    leaveRuntime(1);

    const msg: IConsoleMessage = {
      type: "error",
      message: `Game process failed to start: ${(err as Error)?.message || String(err)}`,
      tips: ["checkIntegrity"],
    };

    safeSend("consoleChangeStatus", versionName, instance, "error");
    safeSend("consoleMessage", versionName, instance, msg);

    safeTaskbarProgress("none");
    safeRestoreIfMinimized();

    safeSend("launch");
    rpc.clearGameContext(versionName, instance);
  });

  javaProcess.on("close", (c, signal) => {
    if (processFinalized) return;
    processFinalized = true;

    finalizeConsole();

    const killedByUser = gameProcesses.get(instanceKey)?.killedByUser === true;

    let code = typeof c === "number" ? c : 0;
    if (c === null && signal && !killedByUser && signal !== "SIGTERM") {
      code = SIGNAL_EXIT_BASE + (os.constants.signals[signal] ?? 0);
    }
    if (signal == "SIGTERM" || killedByUser) code = 0;

    watch.exited(code, signal ?? null, killedByUser);
    onExit?.(code);
    void outputLog?.close({
      code,
      signal: signal ?? undefined,
      killedByUser: killedByUser || undefined,
    });

    const endedSession = detachSession(versionName, instance);
    const isShutdown = code !== 0 && exitTrace.shutdownStarted;
    const exitReport = reportGameExit({
      versionPath,
      versionName,
      instance,
      code,
      trace: exitTrace,
      send: safeSend,
    }).catch(() => code !== 0);
    void Promise.all([metrics.finish().catch(() => null), exitReport])
      .then(([resources, crashed]) => {
        if (crashed && isShutdown) {
          safeSend("consoleChangeStatus", versionName, instance, "error");
        }
        return finishSession(endedSession, code, { resources, crashed });
      })
      .finally(() => safeSend("playtimeRecorded"));

    const msg: IConsoleMessage = {
      type: "info",
      message: killedByUser ? `Game stopped` : `Game closed with code ${code}`,
      tips: [],
    };

    if (code === 0) {
      safeSend("consoleChangeStatus", versionName, instance, "stopped");
      msg.type = "success";
    } else if (isShutdown) {
      safeSend("consoleChangeStatus", versionName, instance, "stopped");
    } else {
      safeSend("consoleChangeStatus", versionName, instance, "error");
      msg.type = "error";
      msg.tips.push("checkIntegrity");
    }

    safeSend("consoleMessage", versionName, instance, msg);

    if (intervalId) clearInterval(intervalId);
    leaveRuntime(code);

    safeTaskbarProgress("none");
    returnWindowAfterGame({ force: code !== 0 && !isShutdown });

    safeSend("launch");
    rpc.clearGameContext(versionName, instance);
  });
}
