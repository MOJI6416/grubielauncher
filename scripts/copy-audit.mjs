import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  LONG_LIMIT,
  budgetFrom,
  flattenStrings,
  hintContentKeys,
  measureBundle,
  tooltipDashes,
} from "./copy-metrics.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_ROOT = join(ROOT, "src");
const LOCALES = join(ROOT, "src", "renderer", "locales");
const BUDGET_FILE = join(LOCALES, "copyBudget.json");
const BASE_LANG = "ru";
const LIST_CAP = 25;

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const LITERAL = /(["'`])([A-Za-z0-9_.-]+)\1/g;
const TEMPLATE_STEM = /`([A-Za-z0-9_.-]+)\$\{/g;
const CONCAT_STEM = /(["'`])([A-Za-z0-9_.-]+)\1\s*\+/g;
const SOURCE_FILE = /\.(tsx?|mjs|cjs|jsx?)$/;
const TEST_FILE = /\.test\.[cm]?[jt]sx?$/;

function parseArgs(argv) {
  const options = { lang: BASE_LANG, all: false, writeBudget: false };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--all") options.all = true;
    else if (arg === "--write-budget") options.writeBudget = true;
    else if (arg === "--lang") options.lang = argv[++index];
    else if (arg.startsWith("--lang=")) options.lang = arg.slice("--lang=".length);
    else {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    }
  }

  if (!options.lang) {
    console.error("--lang needs a locale code, e.g. --lang en");
    process.exit(1);
  }

  return options;
}

function readBundle(lang) {
  const file = join(LOCALES, `${lang}.json`);

  if (!existsSync(file)) {
    console.error(`No locale file ${relative(ROOT, file)}`);
    process.exit(1);
  }

  return JSON.parse(readFileSync(file, "utf-8"));
}

function sourceFiles(directory) {
  const found = [];

  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);

    if (statSync(full).isDirectory()) {
      if (full === LOCALES || entry === "node_modules") continue;
      found.push(...sourceFiles(full));
      continue;
    }

    if (SOURCE_FILE.test(entry) && !TEST_FILE.test(entry)) found.push(full);
  }

  return found;
}

function objectPaths(bundle, prefix = "", into = new Map()) {
  for (const [key, value] of Object.entries(bundle)) {
    if (!value || typeof value !== "object") continue;
    const path = prefix ? `${prefix}.${key}` : key;
    into.set(path, Array.isArray(value) ? "array" : "object");
    objectPaths(value, path, into);
  }

  return into;
}

function scanSources() {
  const literals = new Set();
  const stems = new Set();
  const hintKeys = new Set();

  for (const file of sourceFiles(SOURCE_ROOT)) {
    const source = readFileSync(file, "utf-8");
    for (const key of hintContentKeys(source)) hintKeys.add(key);
    for (const match of source.matchAll(LITERAL)) literals.add(match[2]);
    for (const match of source.matchAll(TEMPLATE_STEM)) stems.add(match[1]);
    for (const match of source.matchAll(CONCAT_STEM)) stems.add(match[2]);
  }

  return { literals, stems, hintKeys };
}

function classifyKeys(bundle) {
  const keys = flattenStrings(bundle).map((entry) => entry.key);
  const containers = objectPaths(bundle);
  const { literals, stems, hintKeys } = scanSources();

  const dynamicStems = new Set(
    [...stems].filter((stem) => stem.includes(".")),
  );

  for (const literal of literals) {
    if (containers.get(literal) === "object" && literal.includes(".")) {
      dynamicStems.add(`${literal}.`);
    }
  }

  const isUsed = (key) => {
    if (literals.has(key) || literals.has(key.replace(PLURAL_SUFFIX, ""))) return true;
    const parent = key.slice(0, key.lastIndexOf("."));
    return containers.get(parent) === "array" && literals.has(parent);
  };

  const unused = [];
  const dynamic = new Map();

  for (const key of keys) {
    if (isUsed(key)) continue;
    const stem = [...dynamicStems]
      .filter((candidate) => key.startsWith(candidate))
      .sort((a, b) => b.length - a.length)[0];

    if (stem) {
      dynamic.set(stem, [...(dynamic.get(stem) ?? []), key]);
      continue;
    }

    unused.push(key);
  }

  return {
    unused: unused.sort(),
    dynamic,
    tooltipDashes: tooltipDashes(bundle, hintKeys),
  };
}

function pad(value, width, left = false) {
  const text = String(value);
  return left ? text.padEnd(width) : text.padStart(width);
}

function capped(list, all) {
  return all ? list : list.slice(0, LIST_CAP);
}

function printMore(list, all) {
  if (!all && list.length > LIST_CAP) {
    console.log(`  … and ${list.length - LIST_CAP} more (use --all)`);
  }
}

function printReport(lang, report, usage, all) {
  const rows = Object.entries(report.sections).sort(
    ([, a], [, b]) => b.chars - a.chars,
  );
  const width = Math.max(
    "section".length,
    "TOTAL".length,
    ...rows.map(([name]) => name.length),
  );
  const columns = [
    ["strings", "strings"],
    ["chars", "chars"],
    ["explanatory", "explain"],
    ["long", `>${LONG_LIMIT}`],
    ["multiSentence", "multi"],
    ["jargon", "jargon"],
  ];
  const line = (name, stats) =>
    `${pad(name, width, true)}  ${columns
      .map(([metric, title]) => pad(stats[metric], Math.max(title.length, 7)))
      .join("  ")}`;

  console.log(`Copy audit for ${lang}.json`);
  console.log("");
  console.log(
    `${pad("section", width, true)}  ${columns
      .map(([, title]) => pad(title, Math.max(title.length, 7)))
      .join("  ")}`,
  );
  for (const [name, stats] of rows) console.log(line(name, stats));
  console.log("");
  console.log(line("TOTAL", report.total));
  console.log("");

  const dynamicKeys = [...usage.dynamic.values()].reduce(
    (sum, keys) => sum + keys.length,
    0,
  );

  console.log("Totals");
  console.log(`  strings:               ${report.total.strings}`);
  console.log(`  characters:            ${report.total.chars}`);
  console.log(`  explanatory keys:      ${report.total.explanatory}`);
  console.log(`  longer than ${LONG_LIMIT}:        ${report.total.long}`);
  console.log(`  2+ sentences:          ${report.total.multiSentence}`);
  console.log(`  with jargon:           ${report.total.jargon}`);
  console.log(`  tooltips with a dash:  ${usage.tooltipDashes.length}`);
  console.log(`  probably unused keys:  ${usage.unused.length}`);
  console.log(
    `  dynamic, not checked:  ${dynamicKeys} keys under ${usage.dynamic.size} prefixes`,
  );
  console.log("");

  const longest = [...report.entries].sort((a, b) => b.chars - a.chars);
  console.log("Longest strings");
  for (const entry of capped(longest, all)) {
    console.log(`  ${pad(entry.chars, 4)}  ${entry.key}`);
  }
  printMore(longest, all);
  console.log("");

  const jargon = report.entries.filter((entry) => entry.jargon.length > 0);
  console.log("Jargon");
  for (const entry of capped(jargon, all)) {
    console.log(`  ${entry.key}: ${entry.jargon.join(", ")}`);
  }
  printMore(jargon, all);
  console.log("");

  console.log("Tooltips with a long dash (write a colon, a comma or two sentences)");
  for (const key of capped(usage.tooltipDashes, all)) console.log(`  ${key}`);
  printMore(usage.tooltipDashes, all);
  console.log("");

  console.log("Probably unused keys");
  for (const key of capped(usage.unused, all)) console.log(`  ${key}`);
  printMore(usage.unused, all);
  console.log("");

  const stems = [...usage.dynamic.entries()].sort(
    ([a, keysA], [b, keysB]) => keysB.length - keysA.length || (a < b ? -1 : 1),
  );
  console.log("Dynamic, not checked (prefix used in a template or concatenation)");
  for (const [stem, keys] of capped(stems, all)) {
    console.log(`  ${pad(keys.length, 4)}  ${stem}*`);
  }
  printMore(stems, all);
}

const options = parseArgs(process.argv.slice(2));
const bundle = readBundle(options.lang);
const report = measureBundle(bundle);

printReport(options.lang, report, classifyKeys(bundle), options.all);

if (options.writeBudget) {
  const base = options.lang === BASE_LANG ? report : measureBundle(readBundle(BASE_LANG));
  writeFileSync(BUDGET_FILE, `${JSON.stringify(budgetFrom(base), null, 2)}\n`);
  console.log("");
  console.log(`Budget written to ${relative(ROOT, BUDGET_FILE)} from ${BASE_LANG}.json`);
}
