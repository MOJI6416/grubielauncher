import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultStore } from "jotai";
import type { ILocalAccount } from "@/types/Account";
import type { IGroup, IGroupInvite } from "@/types/Voice";

const { groupsList, warning } = vi.hoisted(() => {
  const list = vi.fn();
  (globalThis as any).window = { api: { backend: { groupsList: list } } };
  return { groupsList: list, warning: vi.fn() };
});

vi.mock("@renderer/i18n", () => ({ default: { t: (key: string) => key } }));
vi.mock("@renderer/utilities/toast", () => ({
  toast: { warning, dismiss: vi.fn() },
}));

import {
  accountAtom,
  groupInvitesAtom,
  groupUnreadsAtom,
  groupsAtom,
  groupsLoadFailedAtom,
} from "@renderer/stores/atoms";
import { expectGroupLoss, groupsSettledForAtom, loadGroups } from "./groups";

const store = getDefaultStore();

function group(id: string): IGroup {
  return {
    _id: id,
    name: `name ${id}`,
    code: id,
    owner: { _id: "owner", nickname: "owner" },
    members: [],
    banned: [],
    isOwner: false,
    participantCount: 0,
  };
}

function answers() {
  const waiting: Array<(value: IGroup[] | null) => void> = [];
  groupsList.mockImplementation(
    () => new Promise((resolve) => waiting.push(resolve)),
  );
  return waiting;
}

function names() {
  return store.get(groupsAtom).map((item) => item._id);
}

beforeEach(() => {
  groupsList.mockReset();
  warning.mockReset();
  store.set(accountAtom, {
    id: "account-1",
    type: "plain",
    nickname: "one",
    accessToken: "token",
  } as ILocalAccount);
  store.set(groupsAtom, []);
  store.set(groupsLoadFailedAtom, false);
  store.set(groupsSettledForAtom, null);
  store.set(groupInvitesAtom, []);
  store.set(groupUnreadsAtom, {});
});

describe("loadGroups", () => {
  it("ignores an answer older than the one already shown", async () => {
    const waiting = answers();
    const older = loadGroups();
    const newer = loadGroups();

    waiting[1]([group("a"), group("b")]);
    await newer;
    waiting[0]([group("a")]);
    await older;

    expect(names()).toEqual(["a", "b"]);
    expect(warning).not.toHaveBeenCalled();
  });

  it("does not report a failure that a newer answer has outrun", async () => {
    const waiting = answers();
    const older = loadGroups();
    const newer = loadGroups();

    waiting[1]([group("a")]);
    await newer;
    waiting[0](null);

    expect(await older).toBe(true);
    expect(store.get(groupsLoadFailedAtom)).toBe(false);
  });

  it("drops an answer that belongs to another account", async () => {
    const waiting = answers();
    const request = loadGroups();
    store.set(accountAtom, {
      id: "account-2",
      type: "plain",
      nickname: "two",
      accessToken: "token",
    } as ILocalAccount);
    waiting[0]([group("a")]);
    await request;

    expect(names()).toEqual([]);
  });

  it("tells the player when a group disappears by itself", async () => {
    groupsList.mockResolvedValueOnce([group("a"), group("b")]);
    await loadGroups();
    expect(warning).not.toHaveBeenCalled();

    groupsList.mockResolvedValueOnce([group("b")]);
    await loadGroups();

    expect(warning).toHaveBeenCalledTimes(1);
    expect(warning).toHaveBeenCalledWith(
      "groups.lost",
      expect.objectContaining({ subject: "name a" }),
    );
  });

  it("stays quiet when the player left the group", async () => {
    groupsList.mockResolvedValueOnce([group("a")]);
    await loadGroups();

    expectGroupLoss("a");
    groupsList.mockResolvedValueOnce([]);
    await loadGroups();
    expect(warning).not.toHaveBeenCalled();

    groupsList.mockResolvedValueOnce([group("a")]);
    await loadGroups();
    groupsList.mockResolvedValueOnce([]);
    await loadGroups();
    expect(warning).toHaveBeenCalledTimes(1);
  });

  it("still reports the loss when leaving failed", async () => {
    groupsList.mockResolvedValueOnce([group("a")]);
    await loadGroups();

    const forget = expectGroupLoss("a");
    forget();
    groupsList.mockResolvedValueOnce([]);
    await loadGroups();

    expect(warning).toHaveBeenCalledTimes(1);
  });

  it("clears invites and unreads the list has made pointless", async () => {
    const invite = (id: string, groupId: string) =>
      ({ _id: id, group: { _id: groupId, name: groupId } }) as IGroupInvite;
    store.set(groupInvitesAtom, [invite("i1", "a"), invite("i2", "c")]);
    store.set(groupUnreadsAtom, { a: 2, gone: 5 });

    groupsList.mockResolvedValueOnce([group("a")]);
    await loadGroups();

    expect(store.get(groupInvitesAtom).map((item) => item._id)).toEqual(["i2"]);
    expect(store.get(groupUnreadsAtom)).toEqual({ a: 2 });
  });

  it("keeps the counts when the list could not be loaded", async () => {
    store.set(groupUnreadsAtom, { a: 2 });
    groupsList.mockResolvedValueOnce(null);

    expect(await loadGroups()).toBe(false);
    expect(store.get(groupUnreadsAtom)).toEqual({ a: 2 });
    expect(store.get(groupsLoadFailedAtom)).toBe(true);
  });
});
