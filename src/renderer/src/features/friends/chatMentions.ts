import type { IMessageMention } from "@/types/IMessage";

export interface MentionCandidate {
  id: string;
  nickname: string;
}

export interface MentionQuery {
  start: number;
  query: string;
}

export interface MentionPart {
  text: string;
  ids: string[];
}

export const MENTION_QUERY_LIMIT = 32;
export const MENTION_OPTIONS_LIMIT = 6;

const NAME_CHAR = /[\p{L}\p{N}_]/u;

function normalize(value: string): string {
  return value.toLowerCase();
}

export function findMentionQuery(
  text: string,
  caret: number | null,
): MentionQuery | null {
  if (caret === null || caret <= 0 || caret > text.length) return null;

  const start = text.lastIndexOf("@", caret - 1);
  if (start === -1) return null;
  if (start > 0 && NAME_CHAR.test(text[start - 1])) return null;

  const query = text.slice(start + 1, caret);
  if (query.length > MENTION_QUERY_LIMIT || query.includes("\n")) return null;
  return { start, query };
}

export function matchMentions<T extends MentionCandidate>(
  candidates: T[],
  query: string,
  limit = MENTION_OPTIONS_LIMIT,
): T[] {
  const needle = normalize(query);
  const written = needle.trimEnd();
  if (
    written !== needle &&
    candidates.some((candidate) => normalize(candidate.nickname) === written)
  ) {
    return [];
  }

  const rank = (candidate: T) => {
    const name = normalize(candidate.nickname);
    if (name.startsWith(needle)) return 0;
    return name.includes(needle) ? 1 : 2;
  };

  const matched = candidates.filter(
    (candidate) => candidate.nickname && rank(candidate) < 2,
  );
  if (matched.length === 1 && normalize(matched[0].nickname) === needle) {
    return [];
  }

  return matched
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        a.nickname.localeCompare(b.nickname, undefined, {
          sensitivity: "base",
        }),
    )
    .slice(0, limit);
}

export function insertMention(
  text: string,
  mention: MentionQuery,
  nickname: string,
  limit: number,
): { value: string; caret: number } | null {
  const before = text.slice(0, mention.start);
  const after = text.slice(mention.start + 1 + mention.query.length);
  const gap = /^\s/.test(after) ? "" : " ";
  const value = `${before}@${nickname}${gap}${after}`;
  if (value.length > limit) return null;
  return { value, caret: before.length + nickname.length + 2 };
}

export function splitMentions(
  text: string,
  mentions: IMessageMention[] | undefined,
): MentionPart[] {
  if (!mentions?.length || !text.includes("@")) return [{ text, ids: [] }];

  const names = [...new Set(mentions.map((mention) => normalize(mention.name)))]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const parts: MentionPart[] = [];
  let from = 0;

  for (let at = text.indexOf("@"); at !== -1; at = text.indexOf("@", at + 1)) {
    if (at < from || (at > 0 && NAME_CHAR.test(text[at - 1]))) continue;

    const name = names.find((candidate) => {
      const end = at + 1 + candidate.length;
      const next = text[end];
      return (
        normalize(text.slice(at + 1, end)) === candidate &&
        (next === undefined || !NAME_CHAR.test(next))
      );
    });
    if (!name) continue;

    const end = at + 1 + name.length;
    if (at > from) parts.push({ text: text.slice(from, at), ids: [] });
    parts.push({
      text: text.slice(at, end),
      ids: mentions
        .filter((mention) => normalize(mention.name) === name)
        .map((mention) => mention.id),
    });
    from = end;
  }

  if (from < text.length) parts.push({ text: text.slice(from), ids: [] });
  return parts;
}

export function isMentioned(
  mentions: IMessageMention[] | undefined,
  userId: string | undefined,
): boolean {
  if (!userId || !Array.isArray(mentions)) return false;
  return mentions.some((mention) => mention.id === userId);
}
