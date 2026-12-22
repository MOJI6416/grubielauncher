import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { IFriend } from "@/types/IFriend";
import {
  arrivedFriends,
  loadFriendMarks,
  saveFriendMarks,
  toggleMark,
} from "./friendMarks";

let disk: Map<string, string>;

const friend = (id: string, isOnline: boolean) =>
  ({ isOnline, user: { _id: id } }) as IFriend;

describe("friend marks", () => {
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
  });

  it("keeps marks per account and per kind", () => {
    saveFriendMarks("pinned", "me", ["a", "b"]);

    expect(loadFriendMarks("pinned", "me")).toEqual(["a", "b"]);
    expect(loadFriendMarks("watched", "me")).toEqual([]);
    expect(loadFriendMarks("pinned", "other")).toEqual([]);
  });

  it("leaves nothing behind when the last mark goes", () => {
    saveFriendMarks("pinned", "me", ["a"]);
    saveFriendMarks("pinned", "me", []);
    expect(disk.size).toBe(0);
  });

  it("survives junk in the storage", () => {
    saveFriendMarks("pinned", "me", ["a"]);
    const [key] = [...disk.keys()];

    disk.set(key, "{");
    expect(loadFriendMarks("pinned", "me")).toEqual([]);
    disk.set(key, JSON.stringify(["a", 1, "", "a"]));
    expect(loadFriendMarks("pinned", "me")).toEqual(["a"]);
  });

  it("toggles one id", () => {
    expect(toggleMark(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleMark(["a", "b"], "a")).toEqual(["b"]);
    expect(toggleMark(["a"], "")).toEqual(["a"]);
  });

  it("names only watched friends who are online", () => {
    const friends = [friend("a", true), friend("b", false), friend("c", true)];
    expect(
      arrivedFriends(["a", "b"], friends).map((item) => item.user._id),
    ).toEqual(["a"]);
    expect(arrivedFriends([], friends)).toEqual([]);
  });
});
