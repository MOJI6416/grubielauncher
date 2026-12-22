import { describe, expect, it } from "vitest";
import type { IGroup, IGroupInvite } from "@/types/Voice";
import {
  dropJoinedInvites,
  GROUP_NOTICE_GAP_MS,
  isInviteClosed,
  lostGroups,
  shouldNotifyGroup,
} from "./groupChanges";

function group(id: string): IGroup {
  return {
    _id: id,
    name: id,
    code: id,
    owner: { _id: "owner", nickname: "owner" },
    members: [],
    banned: [],
    isOwner: false,
    participantCount: 0,
  };
}

function invite(id: string, groupId: string): IGroupInvite {
  return {
    _id: id,
    group: { _id: groupId, name: groupId },
    inviter: { _id: "mate", nickname: "mate" },
    createdAt: "2026-12-22T00:00:00.000Z",
  };
}

describe("lostGroups", () => {
  it("names the groups that vanished on their own", () => {
    expect(
      lostGroups([group("a"), group("b")], [group("b")], new Set()).map(
        (item) => item._id,
      ),
    ).toEqual(["a"]);
  });

  it("stays quiet about a group the player left or deleted", () => {
    expect(
      lostGroups([group("a"), group("b")], [], new Set(["a"])).map(
        (item) => item._id,
      ),
    ).toEqual(["b"]);
  });

  it("does not count new groups", () => {
    expect(lostGroups([], [group("a")], new Set())).toEqual([]);
  });
});

describe("dropJoinedInvites", () => {
  it("removes invites to groups already in the list", () => {
    const open = invite("i2", "b");
    expect(dropJoinedInvites([invite("i1", "a"), open], [group("a")])).toEqual([
      open,
    ]);
  });

  it("returns the same list when nothing changed", () => {
    const invites = [invite("i1", "a")];
    expect(dropJoinedInvites(invites, [group("b")])).toBe(invites);
  });
});

describe("shouldNotifyGroup", () => {
  it("announces the first message and then keeps a pause", () => {
    expect(shouldNotifyGroup(undefined, 1000)).toBe(true);
    expect(shouldNotifyGroup(1000, 1000 + GROUP_NOTICE_GAP_MS - 1)).toBe(false);
    expect(shouldNotifyGroup(1000, 1000 + GROUP_NOTICE_GAP_MS)).toBe(true);
  });
});

describe("isInviteClosed", () => {
  it("closes an answered invite", () => {
    expect(isInviteClosed({ accepted: true })).toBe(true);
    expect(isInviteClosed({ accepted: false })).toBe(true);
  });

  it("closes an invite the server no longer has", () => {
    for (const code of ["banned", "group_not_found", "invite_not_found"]) {
      expect(isInviteClosed({ accepted: false, code })).toBe(true);
    }
  });

  it("keeps an invite the server still holds", () => {
    for (const code of ["group_full", "unknown", "connection lost"]) {
      expect(isInviteClosed({ accepted: false, code })).toBe(false);
    }
  });
});
