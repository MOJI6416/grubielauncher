export const LONG_LIMIT = 90;

export const BUDGET_METRICS = ["chars", "explanatory", "long", "multiSentence"];

export const TOTAL = "_total";

const EXPLANATORY_WORDS = new Set([
  "hint",
  "description",
  "desc",
  "note",
  "help",
  "explain",
  "explanation",
  "tooltip",
  "subtitle",
  "caption",
  "body",
  "details",
  "about",
  "intro",
  "lead",
  "info",
]);

const WORD_SPLIT = /[_\-\s]+|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/;

const PLACEHOLDER = /\{\{[^}]*\}\}/g;
const LONG_DASH = /\s[—–]\s|—/;
const TOOLTIP_NAME = /hint|tooltip/i;
const HINT_CONTENT = /<Hint\b[^>]*?\bcontent=\{\s*t\(\s*(["'`])([A-Za-z0-9_.-]+)\1/g;
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const QUOTED = /«[^»]*»|“[^”]*”|„[^“”]*[“”]/g;
const SENTENCE_BREAK = /[.!?…]\s+\p{Lu}/gu;

const JARGON_ACRONYMS = ["JVM", "GC", "CDN", "API"];
const JARGON_STEMS = [
  "heap",
  "hash",
  "token",
  "cache",
  "endpoint",
  "payload",
  "socket",
  "хеш",
  "хэш",
  "токен",
  "кэш",
  "кеш",
  "зеркал",
  "загрузчик",
  "сокет",
  "бэкап",
  "инстанс",
];

const JARGON_ACCEPTED = ["загрузчик"];

const JARGON = new RegExp(
  `(?<!\\p{L})(?:(?:${JARGON_ACRONYMS.join("|")})s?(?![\\p{L}\\p{N}])|(?:${JARGON_STEMS.join("|")})\\p{L}*)`,
  "giu",
);

export function flattenStrings(bundle, prefix = "") {
  const entries = [];

  for (const [key, value] of Object.entries(bundle)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (typeof value === "string") {
      entries.push({ key: path, value });
      continue;
    }

    if (value && typeof value === "object") {
      entries.push(...flattenStrings(value, path));
    }
  }

  return entries;
}

export function sectionOf(key) {
  return key.split(".")[0];
}

function keyName(key) {
  return key.split(".").findLast((segment) => !/^\d+$/.test(segment)) ?? "";
}

export function isExplanatoryKey(key) {
  const name = keyName(key);

  return name
    .split(WORD_SPLIT)
    .map((word) => word.toLowerCase().replace(/\d+$/, ""))
    .some(
      (word) =>
        EXPLANATORY_WORDS.has(word) ||
        (word.endsWith("s") && EXPLANATORY_WORDS.has(word.slice(0, -1))),
    );
}

const FORMAT_SPEC = /\{\{\s*([^,}]+?)\s*,[^}]*\}\}/g;

export function visibleText(text) {
  return text.replace(FORMAT_SPEC, "{{$1}}");
}

export function isLong(text) {
  return visibleText(text).length > LONG_LIMIT;
}

export function isMultiSentence(text) {
  const plain = text.replace(PLACEHOLDER, "").replace(QUOTED, "");
  return (plain.match(SENTENCE_BREAK) ?? []).length >= 1;
}

export function jargonHits(text) {
  const plain = text.replace(PLACEHOLDER, "");
  return [...new Set(plain.match(JARGON) ?? [])].filter(
    (hit) =>
      !JARGON_ACCEPTED.some((stem) => hit.toLowerCase().startsWith(stem)),
  );
}

export function hasLongDash(text) {
  return LONG_DASH.test(text);
}

export function hintContentKeys(source) {
  return [...source.matchAll(HINT_CONTENT)].map((match) => match[2]);
}

export function isTooltipKey(key, hintKeys = new Set()) {
  return TOOLTIP_NAME.test(keyName(key)) || hintKeys.has(key.replace(PLURAL_SUFFIX, ""));
}

export function tooltipDashes(bundle, hintKeys = new Set()) {
  return flattenStrings(bundle)
    .filter((entry) => isTooltipKey(entry.key, hintKeys) && hasLongDash(entry.value))
    .map((entry) => entry.key);
}

export function measureEntry({ key, value }) {
  return {
    key,
    value,
    section: sectionOf(key),
    chars: visibleText(value).length,
    explanatory: isExplanatoryKey(key),
    long: isLong(value),
    multiSentence: isMultiSentence(value),
    jargon: jargonHits(value),
  };
}

function emptyStats() {
  return {
    strings: 0,
    chars: 0,
    explanatory: 0,
    long: 0,
    multiSentence: 0,
    jargon: 0,
  };
}

function add(stats, entry) {
  stats.strings += 1;
  stats.chars += entry.chars;
  if (entry.explanatory) stats.explanatory += 1;
  if (entry.long) stats.long += 1;
  if (entry.multiSentence) stats.multiSentence += 1;
  if (entry.jargon.length > 0) stats.jargon += 1;
}

export function isSearchOnlyKey(key) {
  return key.split(".").includes("keywords");
}

export function measureBundle(bundle) {
  const entries = flattenStrings(bundle)
    .filter((entry) => !isSearchOnlyKey(entry.key))
    .map(measureEntry);
  const sections = {};
  const total = emptyStats();

  for (const entry of entries) {
    sections[entry.section] ??= emptyStats();
    add(sections[entry.section], entry);
    add(total, entry);
  }

  return { entries, sections, total };
}

export function budgetFrom({ sections, total }) {
  const pick = (stats) =>
    Object.fromEntries(BUDGET_METRICS.map((metric) => [metric, stats[metric]]));
  const names = Object.keys(sections).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const budget = {};

  for (const name of names) budget[name] = pick(sections[name]);
  budget[TOTAL] = pick(total);

  return budget;
}

export function overBudget(current, budget) {
  const over = [];
  const missing = [];

  for (const [section, numbers] of Object.entries(current)) {
    const limits = budget[section];

    if (!limits) {
      missing.push(section);
      continue;
    }

    for (const metric of BUDGET_METRICS) {
      if (numbers[metric] > (limits[metric] ?? 0)) {
        over.push({ section, metric, current: numbers[metric], budget: limits[metric] ?? 0 });
      }
    }
  }

  return { over, missing };
}
