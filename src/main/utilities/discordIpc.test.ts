import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DISCORD_OPCODE,
  DiscordFrameReader,
  DiscordIpcClient,
  discordSocketPaths,
  encodeFrame,
  type DiscordIpcTimeouts,
} from "./discordIpc";
import {
  acceptEverything,
  FakeDiscord,
  fakeDiscordPath,
  jsonFrame,
  READY_FRAME,
} from "./fakeDiscord.testutil";

const CLIENT_ID = "1239239239946735666";

const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function startDiscord(
  reaction = acceptEverything,
): Promise<{ discord: FakeDiscord; socketPath: string }> {
  const socketPath = fakeDiscordPath();
  const discord = await FakeDiscord.listen(socketPath, reaction);
  cleanups.push(() => discord.stop());
  return { discord, socketPath };
}

function createClient(
  socketPaths: string[],
  timeouts: Partial<DiscordIpcTimeouts> = {},
): DiscordIpcClient {
  const client = new DiscordIpcClient(CLIENT_ID, { socketPaths, timeouts });
  cleanups.push(() => client.destroy());
  return client;
}

describe("discordSocketPaths", () => {
  it("lists the ten named pipes on Windows", () => {
    const paths = discordSocketPaths("win32", {});
    expect(paths).toHaveLength(10);
    expect(paths[0]).toBe("\\\\?\\pipe\\discord-ipc-0");
    expect(paths[9]).toBe("\\\\?\\pipe\\discord-ipc-9");
  });

  it("uses the user's temporary folder on macOS", () => {
    const paths = discordSocketPaths("darwin", {
      TMPDIR: "/var/folders/ab/T/",
    });
    expect(paths).toHaveLength(10);
    expect(paths[0]).toBe("/var/folders/ab/T/discord-ipc-0");
  });

  it("looks into Flatpak and Snap folders after the plain socket on Linux", () => {
    const paths = discordSocketPaths("linux", {
      XDG_RUNTIME_DIR: "/run/user/1000",
      TMPDIR: "/tmp/other",
    });
    expect(paths.filter((path) => path.endsWith("discord-ipc-0"))).toEqual([
      "/run/user/1000/discord-ipc-0",
      "/run/user/1000/app/com.discordapp.Discord/discord-ipc-0",
      "/run/user/1000/app/com.discordapp.DiscordCanary/discord-ipc-0",
      "/run/user/1000/snap.discord/discord-ipc-0",
      "/run/user/1000/snap.discord-canary/discord-ipc-0",
    ]);
  });

  it("falls back to /tmp when the environment names no folder", () => {
    expect(discordSocketPaths("linux", {})[0]).toBe("/tmp/discord-ipc-0");
  });
});

describe("DiscordFrameReader", () => {
  it("writes the opcode and the byte length in little endian", () => {
    const frame = encodeFrame(1, Buffer.from("мир", "utf8"));
    expect([...frame.subarray(0, 8)]).toEqual([1, 0, 0, 0, 6, 0, 0, 0]);
  });

  it("joins a frame that arrives byte by byte", () => {
    const reader = new DiscordFrameReader();
    const frames = [...jsonFrame(1, { text: "Сборка «Мир» 🎮" })].flatMap(
      (byte) => reader.read(Buffer.from([byte])),
    );
    expect(frames).toHaveLength(1);
    expect(JSON.parse(frames[0].body.toString("utf8"))).toEqual({
      text: "Сборка «Мир» 🎮",
    });
  });

  it("splits several frames glued into one chunk", () => {
    const frames = new DiscordFrameReader().read(
      Buffer.concat([
        jsonFrame(1, { n: 1 }),
        encodeFrame(3, Buffer.alloc(0)),
        jsonFrame(1, { n: 2 }),
      ]),
    );
    expect(frames.map((frame) => frame.opcode)).toEqual([1, 3, 1]);
    expect(frames[1].body).toHaveLength(0);
  });

  it("refuses a frame that claims to be huge", () => {
    const header = Buffer.alloc(8);
    header.writeUInt32LE(1, 0);
    header.writeUInt32LE(0x7fffffff, 4);
    expect(() => new DiscordFrameReader().read(header)).toThrow(/frame of/);
  });
});

describe("DiscordIpcClient", () => {
  it("shakes hands and reports ready", async () => {
    const { discord, socketPath } = await startDiscord();
    const client = createClient([socketPath]);
    const onReady = vi.fn();
    client.on("ready", onReady);

    await client.connect();

    expect(onReady).toHaveBeenCalledTimes(1);
    expect(discord.sent(DISCORD_OPCODE.handshake)).toEqual([
      { v: 1, client_id: CLIENT_ID },
    ]);
  });

  it("skips sockets nobody listens on", async () => {
    const { socketPath } = await startDiscord();
    const client = createClient([
      fakeDiscordPath(),
      fakeDiscordPath(),
      socketPath,
    ]);
    await expect(client.connect()).resolves.toBeUndefined();
  });

  it("fails when Discord is not running", async () => {
    const client = createClient([fakeDiscordPath()]);
    await expect(client.connect()).rejects.toThrow("Discord is not running");
  });

  it("sends the activity in the shape Discord documents", async () => {
    const { discord, socketPath } = await startDiscord();
    const client = createClient([socketPath]);
    await client.connect();

    await client.setActivity({
      details: "Сборка",
      state: "Играет",
      startTimestamp: new Date(1766350000000),
      largeImageKey: "icon",
      largeImageText: "Grubie Launcher",
      buttons: [{ label: "Скачать", url: "https://grubielauncher.com" }],
    });
    await client.clearActivity();

    const [shown, cleared] = discord.sent(DISCORD_OPCODE.frame);
    expect(shown).toEqual({
      cmd: "SET_ACTIVITY",
      nonce: expect.any(String),
      args: {
        pid: process.pid,
        activity: {
          details: "Сборка",
          state: "Играет",
          timestamps: { start: 1766350000000 },
          assets: { large_image: "icon", large_text: "Grubie Launcher" },
          buttons: [{ label: "Скачать", url: "https://grubielauncher.com" }],
          instance: false,
        },
      },
    });
    expect(cleared).toEqual({
      cmd: "SET_ACTIVITY",
      nonce: expect.any(String),
      args: { pid: process.pid },
    });
    expect(cleared.nonce).not.toBe(shown.nonce);
  });

  it("passes on Discord's reason when it rejects an activity", async () => {
    const { socketPath } = await startDiscord((message, socket) => {
      if (message.opcode !== DISCORD_OPCODE.frame) {
        acceptEverything(message, socket);
        return;
      }
      socket.write(
        jsonFrame(DISCORD_OPCODE.frame, {
          cmd: "SET_ACTIVITY",
          evt: "ERROR",
          nonce: message.payload.nonce,
          data: { code: 4000, message: "child activity fails" },
        }),
      );
    });
    const client = createClient([socketPath]);
    await client.connect();
    await expect(client.setActivity({ state: "x" })).rejects.toThrow(
      "child activity fails (4000)",
    );
  });

  it("answers a ping with the same body", async () => {
    const { discord, socketPath } = await startDiscord();
    const client = createClient([socketPath]);
    await client.connect();

    discord.broadcast(jsonFrame(DISCORD_OPCODE.ping, { beat: 7 }));

    await vi.waitFor(() =>
      expect(discord.sent(DISCORD_OPCODE.pong)).toEqual([{ beat: 7 }]),
    );
  });

  it("rejects the handshake when Discord refuses the application", async () => {
    const { socketPath } = await startDiscord((_message, socket) => {
      socket.end(
        jsonFrame(DISCORD_OPCODE.close, {
          code: 4000,
          message: "Invalid Client ID",
        }),
      );
    });
    const client = createClient([socketPath]);
    const onDisconnected = vi.fn();
    client.on("disconnected", onDisconnected);

    await expect(client.connect()).rejects.toThrow("Invalid Client ID (4000)");
    expect(onDisconnected).not.toHaveBeenCalled();
  });

  it("gives up on a silent handshake", async () => {
    const { discord, socketPath } = await startDiscord(() => {});
    const client = createClient([socketPath], { handshakeMs: 50 });
    await expect(client.connect()).rejects.toThrow(/handshake in time/);
    await vi.waitFor(() => expect(discord.sockets.size).toBe(0));
  });

  it("gives up on an unanswered request but keeps the connection", async () => {
    const { discord, socketPath } = await startDiscord((message, socket) => {
      if (message.opcode === DISCORD_OPCODE.handshake) {
        socket.write(READY_FRAME);
      }
    });
    const client = createClient([socketPath], { requestMs: 50, closeMs: 50 });
    const onDisconnected = vi.fn();
    client.on("disconnected", onDisconnected);
    await client.connect();

    await expect(client.setActivity({ state: "x" })).rejects.toThrow(
      "Discord did not answer in time",
    );
    expect(onDisconnected).not.toHaveBeenCalled();
    expect(discord.sockets.size).toBe(1);
  });

  it("reports a lost connection once and rejects what was in flight", async () => {
    const { discord, socketPath } = await startDiscord((message, socket) => {
      if (message.opcode === DISCORD_OPCODE.handshake) {
        socket.write(READY_FRAME);
      }
    });
    const client = createClient([socketPath]);
    const onDisconnected = vi.fn();
    client.on("disconnected", onDisconnected);
    await client.connect();

    const request = client.setActivity({ state: "x" });
    const rejected = expect(request).rejects.toThrow();
    await vi.waitFor(() =>
      expect(discord.sent(DISCORD_OPCODE.frame)).toHaveLength(1),
    );
    await discord.stop();

    await rejected;
    await vi.waitFor(() => expect(onDisconnected).toHaveBeenCalledTimes(1));
    await expect(client.setActivity({ state: "y" })).rejects.toThrow(
      "Discord is not connected",
    );
  });

  it("notices a connection closed in the same breath as ready", async () => {
    const { socketPath } = await startDiscord((_message, socket) => {
      socket.write(
        Buffer.concat([
          READY_FRAME,
          jsonFrame(DISCORD_OPCODE.close, { code: 1000, message: "bye" }),
        ]),
      );
    });
    const client = createClient([socketPath]);
    const events: string[] = [];
    client.on("ready", () => events.push("ready"));
    client.on("disconnected", (reason) => events.push(reason.message));

    await client.connect();
    expect(events).toEqual(["ready", "bye (1000)"]);
  });

  it("drops a connection that talks garbage", async () => {
    const { discord, socketPath } = await startDiscord();
    const client = createClient([socketPath]);
    const onDisconnected = vi.fn();
    client.on("disconnected", onDisconnected);
    await client.connect();

    discord.broadcast(encodeFrame(DISCORD_OPCODE.frame, Buffer.from("{oops")));
    await vi.waitFor(() => expect(onDisconnected).toHaveBeenCalledTimes(1));
  });

  it("says goodbye on destroy and stays quiet about it", async () => {
    const { discord, socketPath } = await startDiscord();
    const client = createClient([socketPath]);
    const onDisconnected = vi.fn();
    client.on("disconnected", onDisconnected);
    await client.connect();

    await client.destroy();

    expect(discord.sent(DISCORD_OPCODE.close)).toEqual([{}]);
    await vi.waitFor(() => expect(discord.sockets.size).toBe(0));
    expect(onDisconnected).not.toHaveBeenCalled();
  });

  it("does not wait forever for Discord to hang up", async () => {
    const { socketPath } = await startDiscord((message, socket) => {
      if (message.opcode === DISCORD_OPCODE.handshake) {
        socket.write(READY_FRAME);
      }
    });
    const client = createClient([socketPath], { closeMs: 50 });
    await client.connect();
    await expect(client.destroy()).resolves.toBeUndefined();
  });

  it("can be destroyed before it ever connected", async () => {
    const { discord, socketPath } = await startDiscord();
    const client = createClient([socketPath]);
    const connecting = client.connect();
    const rejected = expect(connecting).rejects.toThrow(
      "Discord connection closed",
    );
    await client.destroy();
    await rejected;
    await vi.waitFor(() => expect(discord.sockets.size).toBe(0));
  });
});
