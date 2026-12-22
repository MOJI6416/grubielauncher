import { atom } from "jotai";
import type { IFriend } from "@/types/IFriend";

export type FriendMark = "pinned" | "watched";

const STORAGE_PREFIX = "people.marks";

export const pinnedFriendsAtom = atom<string[]>([]);
export const watchedFriendsAtom = atom<string[]>([]);

function storageKey(mark: FriendMark, accountKey: string) {
  return `${STORAGE_PREFIX}.${mark}.${accountKey}`;
}

export function loadFriendMarks(
  mark: FriendMark,
  accountKey: string,
): string[] {
  if (!accountKey) return [];

  try {
    const raw = localStorage.getItem(storageKey(mark, accountKey));
    const parsed = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return [];
    return [
      ...new Set(
        parsed.filter((id): id is string => typeof id === "string" && !!id),
      ),
    ];
  } catch {
    return [];
  }
}

export function saveFriendMarks(
  mark: FriendMark,
  accountKey: string,
  ids: readonly string[],
) {
  if (!accountKey) return;

  try {
    if (ids.length === 0) localStorage.removeItem(storageKey(mark, accountKey));
    else
      localStorage.setItem(storageKey(mark, accountKey), JSON.stringify(ids));
  } catch {
    return;
  }
}

export function toggleMark(ids: string[], id: string): string[] {
  if (!id) return ids;
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

export function arrivedFriends(
  watched: readonly string[],
  friends: readonly IFriend[],
): IFriend[] {
  if (watched.length === 0) return [];
  return friends.filter(
    (friend) => friend?.isOnline && watched.includes(friend.user?._id),
  );
}
