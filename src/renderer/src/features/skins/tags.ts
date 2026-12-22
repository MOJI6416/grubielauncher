const RESERVED_TAGS = new Set(["official", "namemc"]);

export const TAG_MAX_LENGTH = 24;

export function normalizeTag(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TAG_MAX_LENGTH);
}

export function isReservedTag(raw: string): boolean {
  return RESERVED_TAGS.has(normalizeTag(raw).replace(/[ -]/g, ""));
}

export function canAddTag(
  raw: string,
  selected: string[],
  max: number,
): boolean {
  const tag = normalizeTag(raw);

  return (
    tag.length > 0 &&
    !isReservedTag(tag) &&
    !selected.includes(tag) &&
    selected.length < max
  );
}

export function filterSuggestions(
  suggestions: string[],
  selected: string[],
  limit: number,
): string[] {
  const taken = new Set(selected);

  return suggestions
    .filter((entry) => !taken.has(entry) && !isReservedTag(entry))
    .slice(0, limit);
}
