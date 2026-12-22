import { describe, expect, it } from "vitest";
import type { IGroup } from "@/types/Voice";
import {
  canKickFromVoice,
  groupPermissions,
  invitableFriends,
  memberActions,
  memberContacts,
} from "./permissions";

function group(patch: Partial<IGroup> = {}): IGroup {
  return {
    _id: "g1",
    name: "Group",
    code: "CODE01",
    owner: { _id: "owner", nickname: "owner" },
    members: [
      { _id: "owner", nickname: "owner" },
      { _id: "mate", nickname: "mate" },
    ],
    banned: [],
    isOwner: true,
    participantCount: 0,
    ...patch,
  };
}

describe("groupPermissions", () => {
  it("gives management to the owner and leaving to everyone else", () => {
    expect(groupPermissions(group())).toEqual({
      canRename: true,
      canResetCode: true,
      canDelete: true,
      canLeave: false,
      canInvite: true,
      canModerate: true,
    });

    expect(groupPermissions(group({ isOwner: false }))).toEqual({
      canRename: false,
      canResetCode: false,
      canDelete: false,
      canLeave: true,
      canInvite: true,
      canModerate: false,
    });
  });
});

describe("memberActions", () => {
  it("offers moderation only to the owner and never against themselves", () => {
    expect(memberActions(group(), "mate", "owner")).toEqual([
      "transferOwner",
      "kick",
      "ban",
    ]);
    expect(memberActions(group(), "owner", "owner")).toEqual([]);
    expect(memberActions(group({ isOwner: false }), "mate", "me")).toEqual([]);
  });
});

describe("memberContacts", () => {
  const nobody = { isSelf: false, isFriend: false, hasRequest: false };

  it("offers to talk to friends and to befriend the rest", () => {
    expect(memberContacts({ ...nobody, isFriend: true })).toEqual([
      "message",
      "call",
      "profile",
    ]);
    expect(memberContacts(nobody)).toEqual(["addFriend", "profile"]);
  });

  it("does not offer a second friend request", () => {
    expect(memberContacts({ ...nobody, hasRequest: true })).toEqual([
      "profile",
    ]);
  });

  it("offers to block anyone once the server supports it", () => {
    const canBlock = { ...nobody, canBlock: true };

    expect(memberContacts(canBlock)).toEqual(["addFriend", "profile", "block"]);
    expect(memberContacts({ ...canBlock, isFriend: true })).toContain("block");
    expect(memberContacts({ ...canBlock, isSelf: true })).toEqual(["profile"]);
  });

  it("leaves only lifting the block for a blocked player", () => {
    expect(
      memberContacts({ ...nobody, canBlock: true, isBlocked: true }),
    ).toEqual(["profile", "unblock"]);
  });

  it("leaves the player only their own profile", () => {
    expect(memberContacts({ ...nobody, isSelf: true })).toEqual(["profile"]);
  });
});

describe("invitableFriends", () => {
  it("leaves out members and banned players", () => {
    const friends = ["mate", "outcast", "newcomer"].map((id) => ({
      user: { _id: id },
    }));

    expect(
      invitableFriends(
        friends,
        group({ banned: [{ _id: "outcast", nickname: "outcast" }] }),
      ).map((friend) => friend.user._id),
    ).toEqual(["newcomer"]);
  });
});

describe("canKickFromVoice", () => {
  it("mirrors group moderation rules", () => {
    expect(canKickFromVoice(group(), "mate", "owner")).toBe(true);
    expect(canKickFromVoice(group(), "owner", "owner")).toBe(false);
    expect(canKickFromVoice(group({ isOwner: false }), "mate", "me")).toBe(
      false,
    );
    expect(canKickFromVoice(undefined, "mate", "owner")).toBe(false);
  });
});
