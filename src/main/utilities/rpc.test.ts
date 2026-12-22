import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acceptEverything,
  FakeDiscord,
  fakeDiscordPath,
  jsonFrame,
} from "./fakeDiscord.testutil";

const socketPath = fakeDiscordPath();

vi.mock("./discordIpc", async (importOriginal) => {
  const original = await importOriginal<typeof import("./discordIpc")>();
  return {
    ...original,
    DiscordIpcClient: class extends original.DiscordIpcClient {
      constructor(clientId: string) {
        super(clientId, { socketPaths: [socketPath] });
      }
    },
  };
});

import { DISCORD_OPCODE } from "./discordIpc";
import { RPC } from "./rpc";

const CONTEXT = {
  account: { nickname: "Steve", type: "microsoft" as const, uuid: "abc" },
  lang: "ru",
  hideServer: false,
};

let discord: FakeDiscord | null = null;
let rpc: RPC;

function activities(): any[] {
  return (discord?.sent(DISCORD_OPCODE.frame) ?? []).map(
    (message) => message.args.activity,
  );
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  rpc = new RPC();
});

afterEach(async () => {
  await rpc.dispose();
  await discord?.stop();
  discord = null;
  vi.restoreAllMocks();
});

describe("RPC", () => {
  it("shows the launcher, then the running game", async () => {
    discord = await FakeDiscord.listen(socketPath);
    await rpc.login();
    await rpc.syncContext(CONTEXT);

    expect(activities()).toHaveLength(1);
    expect(activities()[0]).toMatchObject({
      assets: { large_image: "icon", small_text: "Steve" },
      instance: false,
    });
    expect(activities()[0].timestamps).toBeUndefined();

    rpc.setGamePlaying({
      versionName: "Моя сборка",
      instance: 0,
      serverAddress: "mc.example.com",
    });
    await vi.waitFor(() => expect(activities()).toHaveLength(2));
    expect(activities()[1]).toMatchObject({
      details: "Моя сборка",
      state: expect.stringContaining("mc.example.com"),
      timestamps: { start: expect.any(Number) },
    });
  });

  it("does not resend an activity that has not changed", async () => {
    discord = await FakeDiscord.listen(socketPath);
    await rpc.login();
    await rpc.syncContext(CONTEXT);
    await rpc.syncContext({ ...CONTEXT });
    expect(activities()).toHaveLength(1);
  });

  it("clears the status when the player turns it off", async () => {
    discord = await FakeDiscord.listen(socketPath);
    await rpc.login();
    await rpc.syncContext(CONTEXT);
    await rpc.syncContext({ ...CONTEXT, enabled: false });
    expect(activities()).toEqual([expect.any(Object), undefined]);
  });

  it("retries without the player head when Discord rejects the activity", async () => {
    discord = await FakeDiscord.listen(socketPath, (message, socket) => {
      const image = message.payload.args?.activity?.assets?.small_image;
      if (message.opcode !== DISCORD_OPCODE.frame || image === "steve") {
        acceptEverything(message, socket);
        return;
      }
      socket.write(
        jsonFrame(DISCORD_OPCODE.frame, {
          cmd: "SET_ACTIVITY",
          evt: "ERROR",
          nonce: message.payload.nonce,
          data: { code: 4000, message: "bad image" },
        }),
      );
    });
    await rpc.login();
    await rpc.syncContext(CONTEXT);

    await vi.waitFor(() => expect(activities()).toHaveLength(2));
    expect(activities()[0].assets.small_image).toContain("/skins/head/");
    expect(activities()[1].assets.small_image).toBe("steve");
  });

  it("connects by itself when Discord starts later and when it restarts", async () => {
    await rpc.login();
    await rpc.syncContext(CONTEXT);

    discord = await FakeDiscord.listen(socketPath);
    await vi.waitFor(() => expect(activities()).toHaveLength(1), 5000);

    await discord.stop();
    discord = await FakeDiscord.listen(socketPath);
    await vi.waitFor(() => expect(activities()).toHaveLength(1), 5000);
  });

  it("clears the status and hangs up on dispose", async () => {
    discord = await FakeDiscord.listen(socketPath);
    await rpc.login();
    await rpc.syncContext(CONTEXT);
    await rpc.dispose();

    expect(activities().at(-1)).toBeUndefined();
    expect(discord.sent(DISCORD_OPCODE.close)).toEqual([{}]);
  });
});
