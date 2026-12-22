import { randomUUID } from "crypto";
import net from "net";
import os from "os";
import path from "path";
import {
  DISCORD_OPCODE,
  DiscordFrameReader,
  encodeFrame,
  type DiscordFrame,
} from "./discordIpc";

export interface FakeDiscordMessage {
  opcode: number;
  payload: any;
}

type Reaction = (message: FakeDiscordMessage, socket: net.Socket) => void;

export function fakeDiscordPath(): string {
  const name = `grubie-discord-${randomUUID()}`;
  return process.platform === "win32"
    ? `\\\\?\\pipe\\${name}`
    : path.join(os.tmpdir(), `${name.slice(0, 24)}.sock`);
}

export function jsonFrame(opcode: number, payload: unknown): Buffer {
  return encodeFrame(opcode, Buffer.from(JSON.stringify(payload), "utf8"));
}

export const READY_FRAME = jsonFrame(DISCORD_OPCODE.frame, {
  cmd: "DISPATCH",
  evt: "READY",
  nonce: null,
  data: { v: 1, user: { id: "1", username: "player" } },
});

export const acceptEverything: Reaction = ({ opcode, payload }, socket) => {
  if (opcode === DISCORD_OPCODE.handshake) socket.write(READY_FRAME);
  if (opcode === DISCORD_OPCODE.close) socket.end();
  if (opcode === DISCORD_OPCODE.frame) {
    socket.write(
      jsonFrame(DISCORD_OPCODE.frame, {
        cmd: payload.cmd,
        evt: null,
        nonce: payload.nonce,
        data: payload.args.activity ?? null,
      }),
    );
  }
};

export class FakeDiscord {
  readonly messages: FakeDiscordMessage[] = [];
  readonly sockets = new Set<net.Socket>();
  reaction: Reaction;
  private readonly server: net.Server;

  private constructor(reaction: Reaction) {
    this.reaction = reaction;
    this.server = net.createServer((socket) => {
      const reader = new DiscordFrameReader();
      this.sockets.add(socket);
      socket.on("close", () => this.sockets.delete(socket));
      socket.on("error", () => socket.destroy());
      socket.on("data", (chunk) => {
        for (const frame of reader.read(chunk)) this.receive(frame, socket);
      });
    });
  }

  static async listen(
    socketPath: string,
    reaction: Reaction = acceptEverything,
  ): Promise<FakeDiscord> {
    const discord = new FakeDiscord(reaction);
    await new Promise<void>((resolve, reject) => {
      discord.server.once("error", reject);
      discord.server.listen(socketPath, resolve);
    });
    return discord;
  }

  sent(opcode: number): any[] {
    return this.messages
      .filter((message) => message.opcode === opcode)
      .map((message) => message.payload);
  }

  broadcast(data: Buffer): void {
    for (const socket of this.sockets) socket.write(data);
  }

  async stop(): Promise<void> {
    const closed = new Promise<void>((resolve) =>
      this.server.close(() => resolve()),
    );
    for (const socket of this.sockets) socket.destroy();
    await closed;
  }

  private receive(frame: DiscordFrame, socket: net.Socket): void {
    const message = {
      opcode: frame.opcode,
      payload: JSON.parse(frame.body.toString("utf8")),
    };
    this.messages.push(message);
    this.reaction(message, socket);
  }
}
