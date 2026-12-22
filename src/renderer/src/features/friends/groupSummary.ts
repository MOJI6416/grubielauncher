import type { IMessage } from "@/types/IMessage";
import {
  normalizePreview,
  previewFromMessage,
  type ChatPreview,
} from "./chatSummary";
import type { UnreadCounts } from "./unread";

export interface GroupPreview extends ChatPreview {
  senderName: string;
}

export type GroupPreviews = Record<string, GroupPreview>;

export interface GroupSummary {
  groupId: string;
  unread: number;
  mentions: number;
  lastSeq: number;
  lastMessage: GroupPreview | null;
}

export interface GroupCounters {
  unreads: UnreadCounts;
  mentions: UnreadCounts;
  previews: GroupPreviews;
}

function toCount(value: unknown): number {
  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? Math.trunc(count) : 0;
}

export function normalizeGroupsSummary(
  payload: unknown,
): GroupSummary[] | null {
  const groups = (payload as { groups?: unknown } | null)?.groups;
  if (!Array.isArray(groups)) return null;

  return groups.flatMap((item) => {
    const groupId = typeof item?.groupId === "string" ? item.groupId : "";
    if (!groupId) return [];

    const preview = normalizePreview(item.lastMessage);
    const senderName = item.lastMessage?.senderName;
    return [
      {
        groupId,
        unread: toCount(item.unread),
        mentions: toCount(item.mentions),
        lastSeq: toCount(item.lastSeq),
        lastMessage: preview && {
          ...preview,
          senderName: typeof senderName === "string" ? senderName : "",
        },
      },
    ];
  });
}

export function applyGroupsSummary(
  summaries: GroupSummary[],
  known: GroupCounters,
  readGroupId?: string | null,
): GroupCounters {
  const next: GroupCounters = { unreads: {}, mentions: {}, previews: {} };

  for (const summary of summaries) {
    const id = summary.groupId;
    const seen = known.previews[id];
    const isAhead = seen?.seq != null && seen.seq > summary.lastSeq;
    const preview = isAhead ? seen : summary.lastMessage;
    if (preview) next.previews[id] = preview;
    if (id === readGroupId) continue;

    const unread = isAhead
      ? Math.max(summary.unread, known.unreads[id] || 0)
      : summary.unread;
    const mentions = isAhead
      ? Math.max(summary.mentions, known.mentions[id] || 0)
      : summary.mentions;
    if (unread > 0) next.unreads[id] = unread;
    if (mentions > 0) next.mentions[id] = mentions;
  }

  return next;
}

export function groupPreviewOf(
  message: IMessage,
  senderName: string,
): GroupPreview | null {
  if (message?.message?._type === "system") return null;
  const preview = previewFromMessage(message);
  return preview && { ...preview, senderName };
}

export function setGroupPreview(
  previews: GroupPreviews,
  groupId: string,
  preview: GroupPreview | null,
): GroupPreviews {
  if (!groupId || !preview) return previews;

  const current = previews[groupId];
  if (
    current?.seq != null &&
    preview.seq !== null &&
    preview.seq <= current.seq
  ) {
    return previews;
  }

  return { ...previews, [groupId]: preview };
}
