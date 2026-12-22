export const SNIPPET_LEAD = 40;

export interface SnippetPart {
  text: string;
  hit: boolean;
}

export function searchSnippet(
  value: string,
  query: string,
  lead = SNIPPET_LEAD,
): SnippetPart[] {
  const text = value.replace(/\s+/g, " ").trim();
  const needle = query.replace(/\s+/g, " ").trim().toLowerCase();
  const source = text.toLowerCase();
  const first = needle ? source.indexOf(needle) : -1;
  if (first === -1 || source.length !== text.length) {
    return [{ text, hit: false }];
  }

  const start = first > lead * 1.5 ? first - lead : 0;
  const parts: SnippetPart[] = [];
  let cursor = start;

  for (
    let index = first;
    index !== -1;
    index = source.indexOf(needle, cursor)
  ) {
    const before = text.slice(cursor, index);
    const lost = parts.length === 0 && start > 0;
    if (before) parts.push({ text: lost ? `…${before}` : before, hit: false });
    cursor = index + needle.length;
    parts.push({ text: text.slice(index, cursor), hit: true });
  }

  if (cursor < text.length)
    parts.push({ text: text.slice(cursor), hit: false });
  return parts;
}
