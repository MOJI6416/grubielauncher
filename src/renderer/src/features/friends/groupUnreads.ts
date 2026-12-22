import { atom, getDefaultStore } from "jotai";
import type { IMessage } from "@/types/IMessage";
import { accountIdentity } from "@renderer/features/accounts/identity";
import { accountAtom, groupUnreadsAtom } from "@renderer/stores/atoms";
import { editPreviewMessage, previewOfMessage } from "./chatSummary";
import {
  applyGroupsSummary,
  normalizeGroupsSummary,
  setGroupPreview,
  type GroupPreview,
  type GroupPreviews,
} from "./groupSummary";
import {
  bumpUnread,
  clearUnread,
  dropUnknownFriends,
  type UnreadCounts,
} from "./unread";

export const groupMentionsAtom = atom<UnreadCounts>({});
export const groupPreviewsAtom = atom<GroupPreviews>({});

const LEGACY_STORAGE_KEY = "groups.unreads";

function storageKey(accountKey: string): string {
  return `${LEGACY_STORAGE_KEY}.${accountKey}`;
}

function parseCounts(raw: string | null): UnreadCounts {
  const parsed = raw ? JSON.parse(raw) : null;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

  return Object.fromEntries(
    Object.entries(parsed).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === "number" && entry[1] > 0,
    ),
  );
}

export function loadGroupUnreads(accountKey: string): UnreadCounts {
  if (!accountKey) return {};

  try {
    const own = localStorage.getItem(storageKey(accountKey));
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy === null) return parseCounts(own);

    localStorage.removeItem(LEGACY_STORAGE_KEY);
    if (own !== null) return parseCounts(own);

    localStorage.setItem(storageKey(accountKey), legacy);
    return parseCounts(legacy);
  } catch {
    return {};
  }
}

export function saveGroupUnreads(
  accountKey: string,
  unreads: UnreadCounts,
): void {
  if (!accountKey) return;

  try {
    localStorage.setItem(storageKey(accountKey), JSON.stringify(unreads));
  } catch {
    return;
  }
}

export function openGroupUnreads(accountKey: string): void {
  const store = getDefaultStore();
  store.set(groupUnreadsAtom, loadGroupUnreads(accountKey));
  store.set(groupMentionsAtom, {});
  store.set(groupPreviewsAtom, {});
}

export function updateGroupUnreads(
  change: (unreads: UnreadCounts) => UnreadCounts,
): void {
  const store = getDefaultStore();
  const previous = store.get(groupUnreadsAtom);
  const next = change(previous);
  if (next === previous) return;

  store.set(groupUnreadsAtom, next);

  const account = store.get(accountAtom);
  if (account) saveGroupUnreads(accountIdentity(account), next);
}

export function bumpGroupUnread(groupId: string, isMentioned: boolean): void {
  updateGroupUnreads((unreads) => bumpUnread(unreads, groupId));
  if (!isMentioned) return;
  getDefaultStore().set(groupMentionsAtom, (mentions) =>
    bumpUnread(mentions, groupId),
  );
}

export function readGroup(groupId: string): void {
  updateGroupUnreads((unreads) => clearUnread(unreads, groupId));
  getDefaultStore().set(groupMentionsAtom, (mentions) =>
    clearUnread(mentions, groupId),
  );
}

export function keepKnownGroups(knownIds: Iterable<string>): void {
  const known = new Set(knownIds);
  updateGroupUnreads((unreads) => dropUnknownFriends(unreads, known));
  getDefaultStore().set(groupMentionsAtom, (mentions) =>
    dropUnknownFriends(mentions, known),
  );
}

export function rememberGroupMessage(
  groupId: string,
  preview: GroupPreview | null,
): void {
  getDefaultStore().set(groupPreviewsAtom, (previews) =>
    setGroupPreview(previews, groupId, preview),
  );
}

export function editGroupPreview(
  messageId: string,
  message: IMessage["message"],
): void {
  getDefaultStore().set(groupPreviewsAtom, (previews) =>
    editPreviewMessage(previews, messageId, message),
  );
}

export function dropGroupPreview(messageId: string): boolean {
  const store = getDefaultStore();
  const previews = store.get(groupPreviewsAtom);
  const groupId = previewOfMessage(previews, messageId);
  if (!groupId) return false;

  const next = { ...previews };
  delete next[groupId];
  store.set(groupPreviewsAtom, next);
  return true;
}

export function receiveGroupsSummary(
  payload: unknown,
  readGroupId?: string | null,
): boolean {
  const summaries = normalizeGroupsSummary(payload);
  if (!summaries) return false;

  const store = getDefaultStore();
  const next = applyGroupsSummary(
    summaries,
    {
      unreads: store.get(groupUnreadsAtom),
      mentions: store.get(groupMentionsAtom),
      previews: store.get(groupPreviewsAtom),
    },
    readGroupId,
  );

  updateGroupUnreads(() => next.unreads);
  store.set(groupMentionsAtom, next.mentions);
  store.set(groupPreviewsAtom, next.previews);
  return true;
}
