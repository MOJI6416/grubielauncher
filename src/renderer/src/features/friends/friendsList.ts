import type { IFriend } from "@/types/IFriend";
import type { ActiveFriendShare } from "@/types/Share";
import type { ChatPreview, ChatPreviews } from "./chatSummary";
import {
  friendPresence,
  type FriendPresence,
  type PresenceKind,
} from "./presence";

export type FriendFilter = "all" | "online" | "unread";
export type FriendSort = "activity" | "messages" | "name";
export type FriendSection = "pinned" | "all" | PresenceKind;
export type ChatDraftKind = "text" | "unsent";

export interface FriendDraft {
  kind: ChatDraftKind;
  text: string;
}

export interface FriendEntry {
  friend: IFriend;
  presence: FriendPresence;
  share?: ActiveFriendShare;
  unread: number;
  isMuted: boolean;
  isTyping: boolean;
  isPinned: boolean;
  preview?: ChatPreview;
  prefersPreview?: boolean;
  draft?: FriendDraft;
}

export type FriendRowDetail =
  | "typing"
  | "unsent"
  | "draft"
  | "preview"
  | "presence";

export function friendRowDetail(entry: {
  isTyping: boolean;
  unread?: number;
  preview?: ChatPreview;
  prefersPreview?: boolean;
  draft?: FriendDraft;
  presence: { kind: PresenceKind };
}): FriendRowDetail {
  if (entry.isTyping) return "typing";
  if (entry.draft?.kind === "unsent") return "unsent";
  if (entry.draft && !entry.unread) return "draft";
  if (
    entry.preview &&
    (entry.prefersPreview || entry.presence.kind !== "playing")
  ) {
    return "preview";
  }
  return "presence";
}

export type FriendRow =
  | { type: "section"; key: string; kind: FriendSection; count: number }
  | {
      type: "friend";
      key: string;
      section: FriendSection;
      entry: FriendEntry;
    };

export interface FriendListInput {
  friends: IFriend[];
  shares: Map<string, ActiveFriendShare>;
  unread: Record<string, number>;
  muted: Set<string>;
  query: string;
  filter: FriendFilter;
  sort: FriendSort;
  previews?: ChatPreviews;
  typing?: Set<string>;
  pinned?: ReadonlySet<string>;
  drafts?: ReadonlyMap<string, FriendDraft>;
  activeId?: string;
}

export interface FriendListResult {
  rows: FriendRow[];
  entries: FriendEntry[];
  counts: Record<PresenceKind, number>;
  total: number;
  matched: number;
  unreadTotal: number;
}

const SECTION_ORDER: FriendSection[] = [
  "pinned",
  "all",
  "playing",
  "online",
  "offline",
];

type EntryRow = Extract<FriendRow, { type: "friend" }>;

function withSections(items: EntryRow[]): FriendRow[] {
  const buckets = new Map<FriendSection, EntryRow[]>();
  for (const item of items) {
    const bucket = buckets.get(item.section);
    if (bucket) bucket.push(item);
    else buckets.set(item.section, [item]);
  }

  const rows: FriendRow[] = [];
  for (const kind of SECTION_ORDER) {
    const bucket = buckets.get(kind);
    if (!bucket) continue;

    if (kind !== "all" || buckets.size > 1) {
      rows.push({
        type: "section",
        key: `section-${kind}`,
        kind,
        count: bucket.length,
      });
    }
    rows.push(...bucket);
  }

  return rows;
}

function sectionOf(entry: FriendEntry, sort: FriendSort): FriendSection {
  if (entry.isPinned) return "pinned";
  return sort === "messages" ? "all" : entry.presence.kind;
}

export function normalizeQuery(query: string): string {
  return query.trim().toLowerCase();
}

export function matchesQuery(friend: IFriend, query: string): boolean {
  if (!query) return true;
  return friend.user.nickname.toLowerCase().includes(query);
}

function byName(a: FriendEntry, b: FriendEntry) {
  return a.friend.user.nickname.localeCompare(b.friend.user.nickname);
}

function byActivity(a: FriendEntry, b: FriendEntry) {
  const diff = b.presence.lastActiveAt - a.presence.lastActiveAt;
  return diff !== 0 ? diff : byName(a, b);
}

function lastMessageAt(entry: FriendEntry): number {
  return Date.parse(entry.preview?.time ?? "") || 0;
}

function byMessages(a: FriendEntry, b: FriendEntry) {
  const diff = lastMessageAt(b) - lastMessageAt(a);
  return diff !== 0 ? diff : byActivity(a, b);
}

const COMPARE: Record<FriendSort, (a: FriendEntry, b: FriendEntry) => number> =
  { activity: byActivity, messages: byMessages, name: byName };

export function buildFriendList(input: FriendListInput): FriendListResult {
  const query = normalizeQuery(input.query);
  const counts: Record<PresenceKind, number> = {
    playing: 0,
    online: 0,
    offline: 0,
  };

  const entries: FriendEntry[] = [];
  let unreadTotal = 0;

  for (const friend of input.friends) {
    const id = friend.user._id;
    const share = input.shares.get(id);
    const presence = friendPresence(friend, share);
    const unread = input.unread[id] || 0;

    counts[presence.kind] += 1;
    unreadTotal += unread;

    if (!matchesQuery(friend, query)) continue;
    if (input.filter === "online" && presence.kind === "offline") continue;
    if (input.filter === "unread" && unread === 0 && id !== input.activeId) {
      continue;
    }

    entries.push({
      friend,
      presence,
      share,
      unread,
      isMuted: input.muted.has(id),
      isTyping: input.typing?.has(id) ?? false,
      isPinned: input.pinned?.has(id) ?? false,
      preview: input.previews?.[id],
      prefersPreview: input.sort === "messages",
      draft: id === input.activeId ? undefined : input.drafts?.get(id),
    });
  }

  const rows = withSections(
    entries.sort(COMPARE[input.sort]).map((entry) => ({
      type: "friend",
      key: entry.friend.user._id,
      section: sectionOf(entry, input.sort),
      entry,
    })),
  );
  const ordered = rows.flatMap((row) =>
    row.type === "friend" ? [row.entry] : [],
  );

  return {
    rows,
    entries: ordered,
    counts,
    total: input.friends.length,
    matched: ordered.length,
    unreadTotal,
  };
}

export function steadyRows(
  frozen: readonly FriendRow[],
  rows: FriendRow[],
): FriendRow[] {
  if (frozen.length === 0) return rows;

  const byKey = new Map(rows.map((row) => [row.key, row]));
  const kept: EntryRow[] = [];

  for (const row of frozen) {
    if (row.type !== "friend") continue;
    const fresh = byKey.get(row.key);
    if (fresh?.type === "friend") kept.push(fresh);
  }

  const known = new Set(frozen.map((row) => row.key));
  for (const row of rows) {
    if (row.type === "friend" && !known.has(row.key)) kept.push(row);
  }

  return withSections(kept);
}

export function nextFriendIndex(
  rows: FriendRow[],
  currentId: string | undefined,
  step: 1 | -1,
): string | undefined {
  const friendRows = rows.filter((row) => row.type === "friend");
  if (friendRows.length === 0) return undefined;

  const current = friendRows.findIndex((row) => row.key === currentId);
  if (current === -1) {
    return step === 1
      ? friendRows[0].key
      : friendRows[friendRows.length - 1].key;
  }

  const next = current + step;
  if (next < 0 || next >= friendRows.length) return friendRows[current].key;
  return friendRows[next].key;
}
