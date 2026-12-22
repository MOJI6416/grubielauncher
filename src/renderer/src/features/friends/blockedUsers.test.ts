import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultStore } from "jotai";
import { friendSocketAtom } from "@renderer/stores/atoms";
import { toast } from "@renderer/utilities/toast";
import {
  BLOCK_ANSWER_TIMEOUT_MS,
  blockUser,
  blockedIdsAtom,
  canBlockAtom,
  forgetBlocks,
  pendingBlocksAtom,
  receiveBlockedUsers,
  refuseBlock,
  unblockUser,
} from "./blockedUsers";

vi.mock("@renderer/i18n", () => ({ default: { t: (key: string) => key } }));
vi.mock("@renderer/utilities/toast", () => ({ toast: { warning: vi.fn() } }));

const store = getDefaultStore();
const mate = { id: "mate", nickname: "Mate" };
const emit = vi.fn();

const answer = (...ids: string[]) => ({
  users: ids.map((id) => ({ user: { _id: id }, blockedAt: null })),
});

function connect(connected: boolean) {
  store.set(friendSocketAtom, { connected, emit } as never);
}

beforeEach(() => {
  vi.useFakeTimers();
  connect(true);
});

afterEach(() => {
  forgetBlocks();
  store.set(friendSocketAtom, undefined);
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("blocked users", () => {
  it("stays unavailable until the server sends the list", () => {
    expect(store.get(canBlockAtom)).toBe(false);
    expect(receiveBlockedUsers({})).toEqual([]);
    expect(store.get(canBlockAtom)).toBe(false);

    receiveBlockedUsers(answer("a"));
    expect(store.get(canBlockAtom)).toBe(true);
    expect([...store.get(blockedIdsAtom)]).toEqual(["a"]);
  });

  it("reports a block once the list confirms it", () => {
    blockUser(mate);

    expect(emit).toHaveBeenCalledWith("blockUser", { userId: "mate" });
    expect(store.get(pendingBlocksAtom)).toEqual({ mate: "block" });
    expect(receiveBlockedUsers(answer("other"))).toEqual([]);
    expect(receiveBlockedUsers(answer("other", "mate"))).toEqual([
      { ...mate, action: "block" },
    ]);
    expect(store.get(pendingBlocksAtom)).toEqual({});
  });

  it("does not send the same request twice", () => {
    blockUser(mate);
    blockUser(mate);
    expect(emit).toHaveBeenCalledTimes(1);
  });

  it("reports lifting a block", () => {
    receiveBlockedUsers(answer("mate"));
    unblockUser(mate);

    expect(receiveBlockedUsers(answer())).toEqual([
      { ...mate, action: "unblock" },
    ]);
  });

  it("frees the button after a refusal or silence", () => {
    blockUser(mate);
    refuseBlock("mate");
    expect(store.get(pendingBlocksAtom)).toEqual({});
    expect(toast.warning).not.toHaveBeenCalled();

    blockUser(mate);
    vi.advanceTimersByTime(BLOCK_ANSWER_TIMEOUT_MS);
    expect(store.get(pendingBlocksAtom)).toEqual({});
    expect(toast.warning).toHaveBeenCalledWith("friends.toastErrors.timeout");
  });

  it("says so when there is no connection", () => {
    connect(false);

    expect(blockUser(mate)).toBe(false);
    expect(emit).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledWith("friends.toastErrors.offline");
  });
});
