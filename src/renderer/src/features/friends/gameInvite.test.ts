import { describe, expect, it } from "vitest";
import { GameInvite } from "@/types/GameInvite";
import {
  describeIncomingInvite,
  describeInviteNotification,
  withInvite,
  withoutInvite,
} from "./gameInvite";
import { MASK } from "@renderer/features/streamer/redact";

const base = {
  inviteId: "i1",
  sender: { nickname: "moji6416" } as GameInvite["sender"],
  versionName: "Fabulously Optimized",
  versionCode: "abc",
  createdAt: "2026-08-20T00:00:00.000Z",
};

const serverInvite: GameInvite = {
  ...base,
  target: { type: "server", address: "play.example.com" },
};

const worldInvite: GameInvite = {
  ...base,
  target: {
    type: "world",
    slug: "slug",
    sessionId: "s1",
    publicAddress: "1.2.3.4",
  },
};

describe("incoming invites", () => {
  const from = (senderId: string, inviteId: string): GameInvite => ({
    ...serverInvite,
    inviteId,
    sender: { ...base.sender, _id: senderId },
  });

  it("keeps the first invite on screen when another friend invites", () => {
    const invites = withInvite([from("a", "1")], from("b", "2"));

    expect(invites.map((invite) => invite.inviteId)).toEqual(["1", "2"]);
    expect(withoutInvite(invites, "1")[0].inviteId).toBe("2");
  });

  it("replaces an older invite of the same friend", () => {
    const invites = withInvite([from("a", "1")], from("a", "2"));

    expect(invites.map((invite) => invite.inviteId)).toEqual(["2"]);
  });
});

describe("describeIncomingInvite", () => {
  it("names the server address for server invites", () => {
    expect(describeIncomingInvite(serverInvite)).toEqual({
      messageKey: "friends.gameInviteServerBody",
      params: {
        nickname: "moji6416",
        version: "Fabulously Optimized",
        address: "play.example.com",
      },
    });
  });

  it("hides the server address in streamer mode", () => {
    expect(describeIncomingInvite(serverInvite, true).params.address).toBe(
      MASK,
    );
    expect(describeInviteNotification(serverInvite, true).params.address).toBe(
      MASK,
    );
  });

  it("omits the address for world invites", () => {
    expect(describeIncomingInvite(worldInvite)).toEqual({
      messageKey: "friends.gameInviteWorldBody",
      params: { nickname: "moji6416", version: "Fabulously Optimized" },
    });
  });
});

describe("describeInviteNotification", () => {
  it("uses the notification keys", () => {
    expect(describeInviteNotification(serverInvite).messageKey).toBe(
      "friends.gameInviteNotificationServer",
    );
    expect(describeInviteNotification(worldInvite).messageKey).toBe(
      "friends.gameInviteNotificationWorld",
    );
  });
});
