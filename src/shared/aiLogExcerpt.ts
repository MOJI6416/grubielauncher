import {
  clipHead,
  clipTail,
  compactLines,
  redactNickname,
  redactSecrets,
} from "./logSanitizer";

// What the AI crash analysis gets to read. Every source is compacted on its
// own and given its own share of the budget, so a long mod list or a chatty
// log can no longer push the actual failure out of the window.
//
// Before this, the sources were glued together and the last 40 000 characters
// kept. A crash report ends with its mod table (about 150 characters a mod on
// Forge and NeoForge), so for a big modpack the window held nothing but that
// table: no Description, no stack, and the AI answered "the cause is not in
// the log" again and again. The mods go to the AI separately (context.mods).

export interface AiLogParts {
  latestLog?: string | null;
  debugLog?: string | null;
  consoleOutput?: string | null;
  jvmDump?: string | null;
  crashReport?: string | null;
}

export interface AiLogExcerptOptions {
  maxChars: number;
  nickname?: string;
}

const REPORT_SHARE = 0.5;
const DUMP_CHARS = 8000;
const DEBUG_CHARS = 8000;
const CONSOLE_CHARS_WITH_LOG = 6000;
const CONSOLE_CHARS_ALONE = 14000;
const HIGHLIGHT_SHARE = 0.3;
const MAX_HIGHLIGHT_CHARS = 6000;
const HIGHLIGHT_CONTEXT_LINES = 8;

const REPORT_MARKER = /^-{2,}\s*Minecraft Crash Report\s*-{2,}\s*$/;
const SYSTEM_DETAILS = /^-- System Details --\s*$/;
const SECTION_HEADER = /^-- .+ --\s*$/;
const STACK_FRAME = /^\s+at\s|^\s+\.\.\. \d+ more\b/;
const LIST_KEY = /^\s*[A-Za-z][^:]{0,60}:\s*$/;
const KNOWN_LIST_KEY =
  /^\s*(?:Mod List|Fabric Mods|Quilt Mods|Loaded mods|ModLauncher services|(?:FML|Mod) Language Providers|Data Packs|Resource Packs|Mod Resources)\s*:\s*$/i;
// Every section's own fields hang under these: not a list.
const SECTION_BODY_KEY = /^\s*(?:Details|Stacktrace)\s*:\s*$/;
const KEPT_LIST_KEY = /^\s*(?:Suspected Mods?|Mixins in Stacktrace)\s*:/i;
// Forge 1.12.2 prints its mods as a markdown table, 1.7.10 as state rows.
const MOD_TABLE_ROW = /^\s*\|/;
const MOD_STATE_ROW = /^\s*[ULCHIJADE]{1,12}\t\S/;
const ERRORED_STATE = /^\s*\|\s*[ULCHIJAD]*E|^\s*[ULCHIJAD]*E\t/;
const MOD_LOADING_SECTION = /^-- Mod loading issue for: /;

const FIRST_STACK_FRAMES = 40;
const LATER_STACK_FRAMES = 15;
const MAX_LIST_ITEMS = 6;
const MAX_KEPT_LIST_ITEMS = 20;
const MAX_LOADING_SECTIONS = 10;
// "-- Thread dumps --" alone runs to a thousand lines in a threading crash.
const MAX_SECTION_LINES = 80;
const MAX_DETAIL_LINE_CHARS = 300;
const MAX_LINE_CHARS = 2000;

const OMITTED_MODS = "the mod list is sent separately";

function indentWidth(line: string): number {
  let width = 0;
  for (const char of line) {
    if (char === "\t") width += 4;
    else if (char === " ") width += 1;
    else break;
  }
  return width;
}

function clipLine(line: string, maxChars: number): string {
  return line.length <= maxChars
    ? line
    : `${line.slice(0, maxChars)}… [${line.length - maxChars} more characters]`;
}

// Lines indented under lines[index], the key of a list.
function childCount(lines: string[], index: number): number {
  const base = indentWidth(lines[index]);
  let end = index + 1;
  while (
    end < lines.length &&
    lines[end].trim() !== "" &&
    indentWidth(lines[end]) > base
  ) {
    end += 1;
  }
  return end - index - 1;
}

function collapseModRows(rows: string[], indent: string): string[] {
  if (rows.length <= MAX_LIST_ITEMS) return rows;
  const header = MOD_TABLE_ROW.test(rows[0]) ? rows.slice(0, 2) : [];
  const errored = rows.slice(header.length).filter((row) => ERRORED_STATE.test(row));
  const omitted = rows.length - header.length - errored.length;
  return [
    ...header,
    ...errored,
    `${indent}[${omitted} mod rows omitted: ${OMITTED_MODS}]`,
  ];
}

function compactDetails(lines: string[]): string[] {
  const out: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (MOD_TABLE_ROW.test(line) || MOD_STATE_ROW.test(line)) {
      const rows: string[] = [];
      while (
        index < lines.length &&
        (MOD_TABLE_ROW.test(lines[index]) || MOD_STATE_ROW.test(lines[index]))
      ) {
        rows.push(lines[index]);
        index += 1;
      }
      index -= 1;
      out.push(...collapseModRows(rows, line.match(/^\s*/)?.[0] ?? ""));
      continue;
    }

    if (LIST_KEY.test(line) && !SECTION_BODY_KEY.test(line)) {
      const children = childCount(lines, index);
      const limit = KEPT_LIST_KEY.test(line) ? MAX_KEPT_LIST_ITEMS : MAX_LIST_ITEMS;
      if (children > limit) {
        const childIndent = lines[index + 1].match(/^\s*/)?.[0] ?? "\t\t";
        out.push(line);
        if (KEPT_LIST_KEY.test(line)) {
          out.push(...lines.slice(index + 1, index + 1 + limit));
          out.push(`${childIndent}[${children - limit} more lines omitted]`);
        } else {
          out.push(`${childIndent}[${children} lines omitted: ${OMITTED_MODS}]`);
        }
        index += children;
        continue;
      }
    }

    out.push(clipLine(line, MAX_DETAIL_LINE_CHARS));
  }

  return out;
}

function compactReportHead(lines: string[]): string[] {
  const out: string[] = [];
  let frameRuns = 0;
  let loadingSections = 0;
  let skippingSection = false;
  let skippedSections = 0;
  let inSection = false;
  let sectionLines = 0;
  let sectionOmitted = 0;

  const closeSection = () => {
    if (sectionOmitted > 0) {
      out.push(`[${sectionOmitted} more lines of this section omitted]`);
    }
    sectionLines = 0;
    sectionOmitted = 0;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (SECTION_HEADER.test(line)) {
      closeSection();
      inSection = true;
      if (MOD_LOADING_SECTION.test(line)) {
        loadingSections += 1;
        skippingSection = loadingSections > MAX_LOADING_SECTIONS;
        if (skippingSection) {
          skippedSections += 1;
          continue;
        }
      } else {
        skippingSection = false;
      }
    }
    if (skippingSection) continue;

    if (inSection && sectionLines >= MAX_SECTION_LINES && !SECTION_HEADER.test(line)) {
      sectionOmitted += 1;
      continue;
    }

    if (STACK_FRAME.test(line)) {
      const start = index;
      while (index < lines.length && STACK_FRAME.test(lines[index])) index += 1;
      const frames = lines.slice(start, index);
      index -= 1;
      const limit = frameRuns === 0 ? FIRST_STACK_FRAMES : LATER_STACK_FRAMES;
      frameRuns += 1;
      out.push(...frames.slice(0, limit));
      if (frames.length > limit) {
        out.push(`\t... ${frames.length - limit} more frames omitted`);
      }
      // Only the head above the first section is exempt from the cap.
      if (inSection) sectionLines += Math.min(frames.length, limit);
      continue;
    }

    out.push(clipLine(line, MAX_LINE_CHARS));
    if (inSection) sectionLines += 1;
  }

  closeSection();
  if (skippedSections > 0) {
    out.push(`[${skippedSections} more mod loading issues omitted]`);
  }

  return out;
}

// The parts of a crash report a diagnosis needs: the description, the stack
// and every section about the failure. The long lists of System Details (mod
// list, Fabric mods, data packs, ModLauncher services) are reduced to a note.
export function compactCrashReport(report: string): string {
  const lines = report.split(/\r?\n/);
  const details = lines.findIndex((line) => SYSTEM_DETAILS.test(line));
  const head = details === -1 ? lines : lines.slice(0, details);
  const tail = details === -1 ? [] : lines.slice(details);

  return [...compactReportHead(head), ...compactDetails(tail)].join("\n");
}

// A crash report printed into a log or the console, from its marker to the
// end of its indented System Details block.
function embeddedReportEnd(lines: string[], start: number): number {
  let index = start + 1;
  while (index < lines.length && !SYSTEM_DETAILS.test(lines[index])) {
    if (REPORT_MARKER.test(lines[index])) return index;
    index += 1;
  }
  if (index >= lines.length) return lines.length;
  index += 1;
  while (
    index < lines.length &&
    (lines[index].trim() === "" ||
      /^\s/.test(lines[index]) ||
      /^Details:/.test(lines[index]))
  ) {
    index += 1;
  }
  return index;
}

export function compactEmbeddedReports(text: string): string {
  const lines = text.split(/\r?\n/);
  if (!lines.some((line) => REPORT_MARKER.test(line) || KNOWN_LIST_KEY.test(line))) {
    return text;
  }

  const out: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (REPORT_MARKER.test(line)) {
      const end = embeddedReportEnd(lines, index);
      out.push(compactCrashReport(lines.slice(index, end).join("\n")));
      index = end - 1;
      continue;
    }

    if (KNOWN_LIST_KEY.test(line)) {
      const children = childCount(lines, index);
      if (children > MAX_LIST_ITEMS) {
        out.push(line, `\t\t[${children} lines omitted: ${OMITTED_MODS}]`);
        index += children;
        continue;
      }
    }

    out.push(line);
  }

  return out.join("\n");
}

// Lines in latest.log that name a failure, with the lines under them, from
// the part of the log the tail does not reach: a mod loader prints its verdict
// early ("Missing or unsupported mandatory dependencies") and then keeps
// logging for minutes.
const HIGHLIGHT =
  /Missing or unsupported mandatory dependencies|Mod loading (?:has failed|failures)|Failed to (?:load|create|construct) mod|Incompatible mods? (?:found|set)|Unmet dependency|\brequires\b.{1,120}\b(?:or above|or later|version)\b|Error during pre-loading phase|ModResolutionException|ModLoadingException|Could not (?:reserve enough space|find or load main class|create the Java Virtual Machine)|Exception in thread "main"|OutOfMemoryError|Mixin apply (?:for mod \S+ )?failed|MixinApplyError|InvalidMixinException|Encountered an unexpected exception|Reported exception thrown|Unreported exception thrown|\/FATAL\]|\[FATAL\]/;
const CONTINUATION = /^\s|^Caused by:|^\s*at\s|^Exception in/;

function normalizeHighlight(line: string): string {
  return line
    .replace(/^(?:\[[^\]]*\]\s*)+:?\s*/, "")
    .replace(/\d+/g, "#")
    .trim();
}

export function pickLogHighlights(log: string, maxChars: number): string {
  if (maxChars <= 0) return "";
  const lines = log.split(/\r?\n/);
  const blocks: string[] = [];
  const seen = new Set<string>();
  let used = 0;

  for (let index = 0; index < lines.length; index += 1) {
    if (!HIGHLIGHT.test(lines[index])) continue;
    const key = normalizeHighlight(lines[index]);
    if (seen.has(key)) continue;
    seen.add(key);

    const block = [clipLine(lines[index], MAX_DETAIL_LINE_CHARS)];
    let next = index + 1;
    while (
      next < lines.length &&
      block.length <= HIGHLIGHT_CONTEXT_LINES &&
      CONTINUATION.test(lines[next])
    ) {
      block.push(clipLine(lines[next], MAX_DETAIL_LINE_CHARS));
      next += 1;
    }
    index = next - 1;

    const text = block.join("\n");
    if (used + text.length + 1 > maxChars) break;
    blocks.push(text);
    used += text.length + 1;
  }

  return blocks.join("\n");
}

const TITLES = {
  highlights: "=== latest.log: lines that name an error ===",
  latest: "=== latest.log: the end ===",
  debug: "=== debug.log: the end ===",
  console: "=== Launcher console: what the game printed last ===",
  dump: "=== JVM fatal error log (hs_err) ===",
  report: `=== Crash report (long lists removed: ${OMITTED_MODS}) ===`,
};

export function buildAiLogExcerpt(
  parts: AiLogParts,
  options: AiLogExcerptOptions,
): string {
  const { maxChars } = options;
  const redact = (text: string | null | undefined) =>
    text ? redactNickname(redactSecrets(text), options.nickname) : "";
  const tidy = (text: string | null | undefined) =>
    text ? compactLines(compactEmbeddedReports(redact(text))) : "";

  const report = parts.crashReport
    ? clipHead(
        compactLines(compactCrashReport(redact(parts.crashReport))),
        Math.floor(maxChars * REPORT_SHARE),
      )
    : "";
  const dump = parts.jvmDump ? clipHead(redact(parts.jvmDump), DUMP_CHARS) : "";
  const latestText = tidy(parts.latestLog);
  const consoleText = clipTail(
    tidy(parts.consoleOutput),
    latestText ? CONSOLE_CHARS_WITH_LOG : CONSOLE_CHARS_ALONE,
  );
  const debug = clipTail(tidy(parts.debugLog), DEBUG_CHARS);

  const fixed: Array<[string, string]> = [
    [TITLES.debug, debug],
    [TITLES.console, consoleText],
    [TITLES.dump, dump],
    [TITLES.report, report],
  ];
  const sectionCost = ([title, body]: [string, string]) =>
    body ? title.length + body.length + 2 : 0;
  const fixedCost = fixed.reduce((sum, section) => sum + sectionCost(section), 0);

  let latest: Array<[string, string]> = [];
  const room =
    maxChars - fixedCost - TITLES.latest.length - TITLES.highlights.length - 4;
  if (latestText && room > 0) {
    const tail = clipTail(latestText, room);
    const before = latestText.slice(0, latestText.length - tail.length);
    const highlights = before
      ? pickLogHighlights(
          before,
          Math.min(MAX_HIGHLIGHT_CHARS, Math.floor(room * HIGHLIGHT_SHARE)),
        )
      : "";
    latest = [
      [TITLES.highlights, highlights],
      [TITLES.latest, clipTail(tail, room - highlights.length)],
    ];
  }

  const excerpt = [...latest, ...fixed]
    .filter(([, body]) => body.trim() !== "")
    .map(([title, body]) => `${title}\n${body}`)
    .join("\n\n");

  // The fixed shares can only overflow on a pathological mix; the crash report
  // stays whole at the end either way.
  return clipTail(excerpt, maxChars);
}
