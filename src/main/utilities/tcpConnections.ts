import { execFile } from "child_process";
import fs from "fs-extra";

const COMMAND_OPTIONS = {
  maxBuffer: 8 * 1024 * 1024,
  timeout: 15000,
  windowsHide: true,
};

export interface TcpConnection {
  state: string;
  localPort: number;
  remotePort: number;
  pid: number | null;
}

function readCommand(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(command, args, COMMAND_OPTIONS, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
}

function parsePort(raw: string, separator = ":"): number {
  const port = Number(raw.slice(raw.lastIndexOf(separator) + 1));
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : 0;
}

function parsePid(raw: string | undefined): number | null {
  const pid = Number(raw);
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

function parseSs(output: string): TcpConnection[] {
  const connections: TcpConnection[] = [];

  for (const line of output.split("\n")) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 5) continue;

    const state = parts[0].toUpperCase();
    if (state === "STATE") continue;

    const localPort = parsePort(parts[3]);
    if (!localPort) continue;

    connections.push({
      state: state === "ESTAB" ? "ESTABLISHED" : state,
      localPort,
      remotePort: parsePort(parts[4]),
      pid: parsePid(line.match(/pid=(\d+)/)?.[1]),
    });
  }

  return connections;
}

export function parseWindowsNetstat(output: string): TcpConnection[] {
  const connections: TcpConnection[] = [];

  for (const line of output.split("\n")) {
    const [protocol, local, remote, ...details] = line.trim().split(/\s+/);
    if (protocol !== "TCP" || details.length === 0) continue;

    const localPort = parsePort(local);
    if (!localPort) continue;

    connections.push({
      state: details.slice(0, -1).join(" ").toUpperCase(),
      localPort,
      remotePort: parsePort(remote),
      pid: parsePid(details.at(-1)),
    });
  }

  return connections;
}

type MacPidReader = (details: string[]) => number | null;

function macPidReader(header: string[]): MacPidReader {
  const names = header.slice(header.indexOf("(state)") + 1);

  if (names.includes("process:pid")) {
    return (details) =>
      parsePid(
        details.join(" ").match(/:(\d+) [0-9a-f]{5} [0-9a-f]{8}\b/)?.[1],
      );
  }

  const pidIndex = names.indexOf("pid");
  return (details) => (pidIndex < 0 ? null : parsePid(details[pidIndex]));
}

export function parseMacNetstat(output: string): TcpConnection[] {
  const connections: TcpConnection[] = [];
  let readPid: MacPidReader = () => null;

  for (const line of output.split("\n")) {
    const parts = line.trim().split(/\s+/);
    if (parts[0] === "Proto") {
      readPid = macPidReader(parts);
      continue;
    }

    const [protocol, , , local, remote, state, ...details] = parts;
    if (!/^tcp(4|6|46)?$/.test(protocol) || !state) continue;

    const localPort = parsePort(local, ".");
    if (!localPort) continue;

    connections.push({
      state: state.toUpperCase(),
      localPort,
      remotePort: parsePort(remote, "."),
      pid: readPid(details),
    });
  }

  return connections;
}

const PROC_NET_TCP_STATES: Record<string, string> = {
  "01": "ESTABLISHED",
  "02": "SYN_SENT",
  "03": "SYN_RECV",
  "04": "FIN_WAIT1",
  "05": "FIN_WAIT2",
  "06": "TIME_WAIT",
  "07": "CLOSE",
  "08": "CLOSE_WAIT",
  "09": "LAST_ACK",
  "0A": "LISTEN",
  "0B": "CLOSING",
};

function parseHexPort(raw: string): number {
  const port = Number.parseInt(raw.slice(raw.lastIndexOf(":") + 1), 16);
  return Number.isInteger(port) && port > 0 && port <= 65535 ? port : 0;
}

export function parseProcNetTcp(content: string): TcpConnection[] {
  const connections: TcpConnection[] = [];

  for (const line of content.split("\n").slice(1)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 4) continue;

    const localPort = parseHexPort(parts[1]);
    if (!localPort) continue;

    const stateCode = parts[3].toUpperCase();

    connections.push({
      state: PROC_NET_TCP_STATES[stateCode] || stateCode,
      localPort,
      remotePort: parseHexPort(parts[2]),
      pid: null,
    });
  }

  return connections;
}

async function listViaProcNet(): Promise<TcpConnection[]> {
  const connections: TcpConnection[] = [];
  let readAny = false;

  for (const file of ["/proc/net/tcp", "/proc/net/tcp6"]) {
    const content = await fs.readFile(file, "utf-8").catch(() => null);
    if (content === null) continue;

    readAny = true;
    connections.push(...parseProcNetTcp(content));
  }

  if (!readAny)
    throw new Error("No way to list TCP connections on this system");

  return connections;
}

export async function listTcpConnections(): Promise<TcpConnection[]> {
  if (process.platform === "win32") {
    return parseWindowsNetstat(
      await readCommand("netstat.exe", ["-a", "-n", "-o"]),
    );
  }
  if (process.platform === "darwin") {
    return parseMacNetstat(await readCommand("netstat", ["-v", "-n"]));
  }

  try {
    return parseSs(await readCommand("ss", ["-tnap"]));
  } catch {
    return await listViaProcNet();
  }
}
