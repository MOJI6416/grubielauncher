// Prints a short digest of each corpus case for labelling: where it came from,
// what the vendor's own analyzer expects, what our rules said last time, and
// the handful of lines that carry the failure.
//
//   node scripts/crash-corpus/digest.mjs [--corpus ../crash-corpus] [--only gh/] [--unlabelled]

import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
};
const CORPUS = path.resolve(option("--corpus", path.join(process.cwd(), "..", "crash-corpus")));
const ONLY = option("--only", "");
const UNLABELLED = args.includes("--unlabelled");
// --blind hides what our rules said, so the label is not anchored on it.
const BLIND = args.includes("--blind");
// --ids <file>: one case id per line, printed in that order.
const IDS = option("--ids", "");

const cases = JSON.parse(fs.readFileSync(path.join(CORPUS, "cases.json"), "utf8"));
const labels = fs.existsSync(path.join(CORPUS, "labels.json"))
  ? JSON.parse(fs.readFileSync(path.join(CORPUS, "labels.json"), "utf8"))
  : {};
const last = fs.existsSync(path.join(CORPUS, "results", "last.json"))
  ? new Map(
      JSON.parse(fs.readFileSync(path.join(CORPUS, "results", "last.json"), "utf8")).results.map((r) => [r.id, r]),
    )
  : new Map();

const KEY =
  /^Description:|Caused by:|Exception in thread|Exception:|Error:|\bError\b.*\bmod\b|which is missing|requires .* (?:or above|version)|Missing or unsupported|Mod loading|Incompatible mods|Could not|Failed to|failed to|Problematic frame|^# [A-Z_]+ \(0x|insufficient memory|Native memory allocation|There is not enough|OutOfMemory|UnsupportedClassVersion|class file version|ClassNotFound|NoClassDefFound|NoSuchMethod|NoSuchField|MixinApply|InvalidMixin|Mixin apply|mixin.*failed|duplicate|Duplicate|Ticking|GLFW|OpenGL|pixel format|EXCEPTION_|SIGSEGV|SIGBUS|Exit Code|exit code|Process exited|Game crashed|has failed to load|could not be loaded|Unmet dependency|Incompatible mod set|is not compatible|requires Java|Pixel format|Watchdog|single server tick|corrupt|zip END|Access is denied|AccessDenied|No space left/;

function keyLines(text, limit = 9) {
  if (!text) return [];
  const out = [];
  const seen = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\d\d:\d\d:\d\d\.\d{3} (?:out|err) /, "").trim();
    if (!line || line.length < 6 || !KEY.test(line)) continue;
    if (/^\s*at /.test(line)) continue;
    if (/\/(?:DEBUG|TRACE)\]|^(?:OpenGL|GL info|Graphics card|Backend library|Display:)/.test(line)) continue;
    const norm = line.replace(/^\[[^\]]*\]\s*(?:\[[^\]]*\]\s*)*:?\s*/, "").replace(/\d+/g, "#").slice(0, 160);
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(line.length > 230 ? `${line.slice(0, 230)}…` : line);
    if (out.length >= limit) break;
  }
  return out;
}

function read(relative) {
  if (!relative) return null;
  const file = path.join(CORPUS, relative);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
}

const wanted = IDS
  ? fs.readFileSync(IDS, "utf8").split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  : null;
const byId = new Map(cases.map((entry) => [entry.id, entry]));
const selected = wanted ? wanted.map((id) => byId.get(id)).filter(Boolean) : cases;

for (const entry of selected) {
  if (ONLY && !entry.id.includes(ONLY)) continue;
  if (UNLABELLED && labels[entry.id]) continue;
  const result = last.get(entry.id);
  const head = [
    `### ${entry.id}`,
    entry.meta?.title ? `title: ${entry.meta.title}` : null,
    entry.meta?.hint ? `hint: ${String(entry.meta.hint).slice(0, 300)}` : null,
    `files: ${Object.keys(entry.files).filter((key) => entry.files[key]).join(",")}${entry.exitCode !== undefined ? ` exit=${entry.exitCode}` : ""}`,
    BLIND ? null : `now: ${result?.predicted ?? "?"}${labels[entry.id] ? `  label: ${labels[entry.id].expected.join("|")}` : ""}`,
    `paths: ${Object.values(entry.files).filter(Boolean).join(" ; ")}`,
  ].filter(Boolean);
  const report = read(entry.files.crashReport);
  const log = read(entry.files.latestLog);
  const output = read(entry.files.output);
  const frame = (output ?? "").match(/^# (?:C|J|V|j)\s+\[[^\n]{0,160}/m)?.[0];
  const lines = [
    ...(frame ? [`F ${frame}`] : []),
    ...keyLines(report, 6).map((line) => `R ${line}`),
    ...keyLines(log, report ? 5 : 9).map((line) => `L ${line}`),
    ...keyLines(output, 4).map((line) => `O ${line}`),
  ];
  console.log([...head, ...lines].join("\n") + "\n");
}
