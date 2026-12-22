import { randomUUID } from "crypto";
import { EventEmitter } from "events";
import net from "net";
import path from "path";
import type { RpcButton } from "@/shared/siteLinks";

const PROTOCOL_VERSION = 1;
const SOCKET_COUNT = 10;
const FRAME_HEADER_BYTES = 8;
const MAX_FRAME_BODY_BYTES = 1024 * 1024;

const LINUX_SANDBOX_DIRS = [
  "app/com.discordapp.Discord",
  "app/com.discordapp.DiscordCanary",
  "snap.discord",
  "snap.discord-canary",
];

export const DISCORD_OPCODE = {
  handshake: 0,
  frame: 1,
  close: 2,
  ping: 3,
  pong: 4,
} as const;

const DEFAULT_TIMEOUTS = {
  socketMs: 2000,
  handshakeMs: 10000,
  requestMs: 30000,
  closeMs: 1000,
};

export type DiscordIpcTimeouts = typeof DEFAULT_TIMEOUTS;

export interface DiscordPresence {
  details?: string;
  state?: string;
  startTimestamp?: Date;
  largeImageKey?: string;
  largeImageText?: string;
  smallImageKey?: string;
  smallImageText?: string;
  buttons?: RpcButton[];
}

export interface DiscordFrame {
  opcode: number;
  body: Buffer;
}

interface DiscordMessage {
  cmd?: unknown;
  evt?: unknown;
  nonce?: unknown;
  data?: unknown;
}

interface PendingRequest {
  resolve: () => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

interface DiscordIpcEvents {
  ready: [];
  disconnected: [reason: Error];
}

export function discordSocketPaths(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
): string[] {
  const ids = Array.from({ length: SOCKET_COUNT }, (_, id) => id);
  if (platform === "win32") {
    return ids.map((id) => `\\\\?\\pipe\\discord-ipc-${id}`);
  }

  const baseDir =
    env.XDG_RUNTIME_DIR || env.TMPDIR || env.TMP || env.TEMP || "/tmp";
  const dirs = [baseDir];
  if (platform === "linux" && env.XDG_RUNTIME_DIR) {
    dirs.push(
      ...LINUX_SANDBOX_DIRS.map((dir) => path.posix.join(baseDir, dir)),
    );
  }

  return dirs.flatMap((dir) =>
    ids.map((id) => path.posix.join(dir, `discord-ipc-${id}`)),
  );
}

export function encodeFrame(opcode: number, body: Buffer): Buffer {
  const header = Buffer.alloc(FRAME_HEADER_BYTES);
  header.writeUInt32LE(opcode, 0);
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

function encodeJsonFrame(opcode: number, payload: unknown): Buffer {
  return encodeFrame(opcode, Buffer.from(JSON.stringify(payload), "utf8"));
}

export class DiscordFrameReader {
  private buffered: Buffer = Buffer.alloc(0);

  read(chunk: Buffer): DiscordFrame[] {
    this.buffered = Buffer.concat([this.buffered, chunk]);
    const frames: DiscordFrame[] = [];

    while (this.buffered.length >= FRAME_HEADER_BYTES) {
      const bodyLength = this.buffered.readUInt32LE(4);
      if (bodyLength > MAX_FRAME_BODY_BYTES) {
        throw new Error(`Discord sent a frame of ${bodyLength} bytes`);
      }

      const frameEnd = FRAME_HEADER_BYTES + bodyLength;
      if (this.buffered.length < frameEnd) break;

      frames.push({
        opcode: this.buffered.readUInt32LE(0),
        body: this.buffered.subarray(FRAME_HEADER_BYTES, frameEnd),
      });
      this.buffered = this.buffered.subarray(frameEnd);
    }

    return frames;
  }
}

function parseMessage(body: Buffer): DiscordMessage {
  const message: unknown = JSON.parse(body.toString("utf8"));
  if (!message || typeof message !== "object") {
    throw new Error("Discord sent a message that is not an object");
  }
  return message;
}

function describeError(data: unknown, fallback: string): Error {
  const { code, message } = (data ?? {}) as {
    code?: unknown;
    message?: unknown;
  };
  const text = typeof message === "string" && message ? message : fallback;
  return new Error(typeof code === "number" ? `${text} (${code})` : text);
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

function openSocket(
  socketPath: string,
  timeoutMs: number,
): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath);
    const timer = setTimeout(
      () => socket.destroy(new Error(`${socketPath} did not accept in time`)),
      timeoutMs,
    );
    const onError = (error: Error) => {
      clearTimeout(timer);
      reject(error);
    };

    socket.once("error", onError);
    socket.once("connect", () => {
      clearTimeout(timer);
      socket.off("error", onError);
      resolve(socket);
    });
  });
}

function toActivity(presence: DiscordPresence) {
  const hasAssets =
    presence.largeImageKey ||
    presence.largeImageText ||
    presence.smallImageKey ||
    presence.smallImageText;

  return {
    state: presence.state,
    details: presence.details,
    timestamps: presence.startTimestamp && {
      start: presence.startTimestamp.getTime(),
    },
    assets: hasAssets
      ? {
          large_image: presence.largeImageKey,
          large_text: presence.largeImageText,
          small_image: presence.smallImageKey,
          small_text: presence.smallImageText,
        }
      : undefined,
    buttons: presence.buttons,
    instance: false,
  };
}

export class DiscordIpcClient extends EventEmitter<DiscordIpcEvents> {
  private readonly clientId: string;
  private readonly socketPaths: string[];
  private readonly timeouts: DiscordIpcTimeouts;
  private readonly pending = new Map<string, PendingRequest>();
  private socket: net.Socket | null = null;
  private connecting: Promise<void> | null = null;
  private settleHandshake: ((error?: Error) => void) | null = null;
  private isReady = false;
  private isDestroyed = false;

  constructor(
    clientId: string,
    options: {
      socketPaths?: string[];
      timeouts?: Partial<DiscordIpcTimeouts>;
    } = {},
  ) {
    super();
    this.clientId = clientId;
    this.socketPaths = options.socketPaths ?? discordSocketPaths();
    this.timeouts = { ...DEFAULT_TIMEOUTS, ...options.timeouts };
  }

  connect(): Promise<void> {
    this.connecting ??= this.open();
    return this.connecting;
  }

  setActivity(presence: DiscordPresence): Promise<void> {
    return this.requestActivity({
      pid: process.pid,
      activity: toActivity(presence),
    });
  }

  clearActivity(): Promise<void> {
    return this.requestActivity({ pid: process.pid });
  }

  async destroy(): Promise<void> {
    this.isDestroyed = true;
    const socket = this.detach(new Error("Discord connection closed"));
    if (!socket || socket.destroyed) return;

    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => socket.destroy(), this.timeouts.closeMs);
      socket.once("close", () => {
        clearTimeout(timer);
        resolve();
      });
      socket.end(encodeJsonFrame(DISCORD_OPCODE.close, {}));
    });
  }

  private async open(): Promise<void> {
    await this.handshake(await this.findSocket());
  }

  private async findSocket(): Promise<net.Socket> {
    let cause: unknown;

    for (const socketPath of this.socketPaths) {
      if (this.isDestroyed) break;

      try {
        const socket = await openSocket(socketPath, this.timeouts.socketMs);
        if (!this.isDestroyed) return socket;
        socket.destroy();
      } catch (error) {
        cause = error;
      }
    }

    throw this.isDestroyed
      ? new Error("Discord connection closed")
      : new Error("Discord is not running", { cause });
  }

  private handshake(socket: net.Socket): Promise<void> {
    const reader = new DiscordFrameReader();
    this.socket = socket;

    socket.on("data", (chunk: Buffer) => {
      try {
        for (const frame of reader.read(chunk)) this.receive(socket, frame);
      } catch (error) {
        this.drop(socket, toError(error));
      }
    });
    socket.on("error", (error) => this.drop(socket, error));
    socket.on("close", () =>
      this.drop(socket, new Error("Discord closed the connection")),
    );

    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () =>
          this.drop(
            socket,
            new Error("Discord did not answer the handshake in time"),
          ),
        this.timeouts.handshakeMs,
      );
      this.settleHandshake = (error) => {
        clearTimeout(timer);
        this.settleHandshake = null;
        if (error) reject(error);
        else resolve();
      };

      socket.write(
        encodeJsonFrame(DISCORD_OPCODE.handshake, {
          v: PROTOCOL_VERSION,
          client_id: this.clientId,
        }),
      );
    });
  }

  private receive(socket: net.Socket, frame: DiscordFrame): void {
    if (this.socket !== socket) return;

    if (frame.opcode === DISCORD_OPCODE.ping) {
      socket.write(encodeFrame(DISCORD_OPCODE.pong, frame.body));
    } else if (frame.opcode === DISCORD_OPCODE.close) {
      this.drop(
        socket,
        describeError(
          parseMessage(frame.body),
          "Discord closed the connection",
        ),
      );
    } else if (frame.opcode === DISCORD_OPCODE.frame) {
      this.receiveMessage(parseMessage(frame.body));
    }
  }

  private receiveMessage(message: DiscordMessage): void {
    if (message.cmd === "DISPATCH" && message.evt === "READY") {
      if (!this.settleHandshake) return;
      this.isReady = true;
      this.settleHandshake();
      this.emit("ready");
      return;
    }

    if (typeof message.nonce !== "string") return;
    const request = this.pending.get(message.nonce);
    if (!request) return;

    this.pending.delete(message.nonce);
    clearTimeout(request.timer);
    if (message.evt === "ERROR") {
      request.reject(
        describeError(message.data, "Discord rejected the request"),
      );
    } else {
      request.resolve();
    }
  }

  private requestActivity(args: Record<string, unknown>): Promise<void> {
    const socket = this.socket;
    if (!socket || !this.isReady) {
      return Promise.reject(new Error("Discord is not connected"));
    }

    return new Promise((resolve, reject) => {
      const nonce = randomUUID();
      const timer = setTimeout(() => {
        this.pending.delete(nonce);
        reject(new Error("Discord did not answer in time"));
      }, this.timeouts.requestMs);

      this.pending.set(nonce, { resolve, reject, timer });
      socket.write(
        encodeJsonFrame(DISCORD_OPCODE.frame, {
          cmd: "SET_ACTIVITY",
          args,
          nonce,
        }),
      );
    });
  }

  private detach(reason: Error): net.Socket | null {
    const socket = this.socket;
    this.socket = null;
    this.isReady = false;
    this.settleHandshake?.(reason);

    for (const request of this.pending.values()) {
      clearTimeout(request.timer);
      request.reject(reason);
    }
    this.pending.clear();

    return socket;
  }

  private drop(socket: net.Socket, reason: Error): void {
    if (this.socket !== socket) return;

    const wasReady = this.isReady;
    this.detach(reason);
    socket.destroy();
    if (wasReady) this.emit("disconnected", reason);
  }
}
