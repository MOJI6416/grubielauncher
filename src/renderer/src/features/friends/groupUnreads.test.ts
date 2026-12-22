import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDefaultStore } from "jotai";
import type { ILocalAccount } from "@/types/Account";
import { accountAtom, groupUnreadsAtom } from "@renderer/stores/atoms";
import {
  bumpGroupUnread,
  dropGroupPreview,
  editGroupPreview,
  groupMentionsAtom,
  groupPreviewsAtom,
  keepKnownGroups,
  loadGroupUnreads,
  openGroupUnreads,
  readGroup,
  receiveGroupsSummary,
  updateGroupUnreads,
} from "./groupUnreads";

let disk: Map<string, string>;

beforeEach(() => {
  disk = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => disk.get(key) ?? null,
      setItem: (key: string, value: string) => void disk.set(key, value),
      removeItem: (key: string) => void disk.delete(key),
    },
  });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "localStorage");
  getDefaultStore().set(accountAtom, undefined);
  getDefaultStore().set(groupUnreadsAtom, {});
  getDefaultStore().set(groupMentionsAtom, {});
  getDefaultStore().set(groupPreviewsAtom, {});
});

describe("group unreads", () => {
  it("hands the counts of the old shared key to the current account once", () => {
    disk.set("groups.unreads", JSON.stringify({ g1: 2, g2: 0 }));

    expect(loadGroupUnreads("account-1")).toEqual({ g1: 2 });
    expect(disk.has("groups.unreads")).toBe(false);
    expect(loadGroupUnreads("account-1")).toEqual({ g1: 2 });
    expect(loadGroupUnreads("account-2")).toEqual({});
  });

  it("does not spend the old key while no account is known", () => {
    disk.set("groups.unreads", JSON.stringify({ g1: 2 }));

    expect(loadGroupUnreads("")).toEqual({});
    expect(disk.has("groups.unreads")).toBe(true);
  });

  it("does not let the old key overwrite what the account already has", () => {
    disk.set("groups.unreads", JSON.stringify({ g1: 9 }));
    disk.set("groups.unreads.account-1", JSON.stringify({ g1: 1 }));

    expect(loadGroupUnreads("account-1")).toEqual({ g1: 1 });
  });

  it("survives a damaged value", () => {
    disk.set("groups.unreads.account-1", "{not json");
    expect(loadGroupUnreads("account-1")).toEqual({});
  });

  it("saves changes under the current account only", () => {
    const store = getDefaultStore();
    store.set(accountAtom, {
      id: "account-1",
      type: "plain",
      nickname: "one",
    } as ILocalAccount);
    openGroupUnreads("account-1");
    updateGroupUnreads((unreads) => ({ ...unreads, g1: 3 }));

    openGroupUnreads("account-2");
    expect(store.get(groupUnreadsAtom)).toEqual({});

    openGroupUnreads("account-1");
    expect(store.get(groupUnreadsAtom)).toEqual({ g1: 3 });
  });
});

describe("group mentions and previews", () => {
  const store = getDefaultStore();
  const lastMessage = {
    id: "m1",
    seq: 5,
    senderId: "mate",
    senderName: "Mate",
    type: "text",
    value: "го",
    time: "2026-12-22T10:00:00.000Z",
  };

  it("counts mentions apart and clears both on reading", () => {
    bumpGroupUnread("g1", false);
    bumpGroupUnread("g1", true);

    expect(store.get(groupUnreadsAtom)).toEqual({ g1: 2 });
    expect(store.get(groupMentionsAtom)).toEqual({ g1: 1 });

    readGroup("g1");
    expect(store.get(groupUnreadsAtom)).toEqual({});
    expect(store.get(groupMentionsAtom)).toEqual({});
  });

  it("forgets the groups the player is no longer in", () => {
    bumpGroupUnread("g1", true);
    bumpGroupUnread("gone", true);
    keepKnownGroups(["g1"]);

    expect(store.get(groupUnreadsAtom)).toEqual({ g1: 1 });
    expect(store.get(groupMentionsAtom)).toEqual({ g1: 1 });
  });

  it("follows the answer of the server", () => {
    bumpGroupUnread("g1", false);

    expect(receiveGroupsSummary({})).toBe(false);
    expect(store.get(groupUnreadsAtom)).toEqual({ g1: 1 });
    expect(
      receiveGroupsSummary({
        groups: [
          { groupId: "g1", unread: 0, mentions: 0, lastSeq: 5, lastMessage },
        ],
      }),
    ).toBe(true);
    expect(store.get(groupUnreadsAtom)).toEqual({});
    expect(store.get(groupPreviewsAtom).g1.senderName).toBe("Mate");
  });

  it("changes and drops the last message together with the chat", () => {
    receiveGroupsSummary({
      groups: [
        { groupId: "g1", unread: 0, mentions: 0, lastSeq: 5, lastMessage },
      ],
    });

    editGroupPreview("m1", { _type: "text", value: "не го" });
    expect(store.get(groupPreviewsAtom).g1.value).toBe("не го");
    expect(dropGroupPreview("other")).toBe(false);
    expect(dropGroupPreview("m1")).toBe(true);
    expect(store.get(groupPreviewsAtom)).toEqual({});
  });
});
