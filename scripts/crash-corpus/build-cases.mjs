// Turns everything collected in the crash corpus into one list of cases the
// runner can replay: which file plays the crash report, which one latest.log,
// what the game printed, and the exit code when it is known.
//
//   node scripts/crash-corpus/build-cases.mjs [--corpus ../crash-corpus]
//
// Inputs, all inside the corpus folder:
//   raw/github/index.jsonl     harvest-github.mjs
//   vendor/hmcl, vendor/codex  test logs of HMCL (GPL-3.0) and aternos
//                              codex-minecraft (MIT), cloned shallow
//   reports/<code>/            support reports unpacked by fetch.mjs
// Output: cases.json. Labels live apart, in labels.json, so a rebuild never
// loses them.

import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const corpusIndex = args.indexOf("--corpus");
const CORPUS = path.resolve(
  corpusIndex === -1 ? path.join(process.cwd(), "..", "crash-corpus") : args[corpusIndex + 1],
);

const CRASH_REPORT = /----\s*Minecraft Crash Report\s*----/;
const HS_ERR = /A fatal error has been detected by the Java Runtime Environment/;
const GAME_LOG_LINE =
  /^\[[^\]]{4,40}\]\s*\[[^\]/]{1,60}\/(?:INFO|WARN|ERROR|FATAL|DEBUG)\]|^\[\d\d:\d\d:\d\d\]\s*\[[^\]]+\]|^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d \[(?:INFO|WARNING|SEVERE)\]/m;

const rel = (file) => path.relative(CORPUS, file).replaceAll("\\", "/");
const read = (file) => fs.readFileSync(file, "utf8");

// What the JVM prints to stdout before it writes hs_err: the same header.
function hsErrHeader(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => HS_ERR.test(line));
  const header = [];
  for (let index = Math.max(0, start - 1); index < lines.length; index += 1) {
    if (!lines[index].startsWith("#") && header.length > 3) break;
    header.push(lines[index]);
  }
  return header.join("\n");
}

// A single public text is placed where the launcher would find it.
function classifyText(text) {
  const trimmedStart = text.trimStart();
  if (HS_ERR.test(text.slice(0, 4000))) return "hsErr";
  if (CRASH_REPORT.test(trimmedStart.slice(0, 300))) return "crashReport";
  if (GAME_LOG_LINE.test(text)) return "latestLog";
  if (CRASH_REPORT.test(text)) return "crashReport";
  return "output";
}

const cases = [];
const materialized = path.join(CORPUS, "materialized");
fs.rmSync(materialized, { recursive: true, force: true });

function addSingle(id, source, file, meta) {
  const text = read(file);
  const kind = classifyText(text);
  const entry = { id, source, origin: meta.origin, meta, files: {} };

  if (kind === "hsErr") {
    const headerFile = path.join(materialized, id, "output.txt");
    fs.mkdirSync(path.dirname(headerFile), { recursive: true });
    fs.writeFileSync(headerFile, hsErrHeader(text));
    entry.files.hsErr = rel(file);
    entry.files.output = rel(headerFile);
    // A JVM that died this way exits with 0xC0000409 on Windows and SIGABRT elsewhere.
    entry.exitCode = /EXCEPTION_|\.dll\b|Windows/i.test(text.slice(0, 6000)) ? -1073740791 : 134;
  } else {
    entry.files[kind] = rel(file);
  }

  cases.push(entry);
}

// GitHub issues
const githubIndex = path.join(CORPUS, "raw", "github", "index.jsonl");
if (fs.existsSync(githubIndex)) {
  for (const line of read(githubIndex).split("\n")) {
    if (!line.trim()) continue;
    const item = JSON.parse(line);
    const file = path.join(CORPUS, item.file);
    if (!fs.existsSync(file)) continue;
    const id = `gh/${item.file.replace(/^raw\/github\//, "").replace(/\.txt$/, "")}`;
    addSingle(id, "github", file, {
      origin: item.linkUrl ?? item.issueUrl,
      issueUrl: item.issueUrl,
      title: item.title,
      repo: item.repo,
      createdAt: item.createdAt,
    });
  }
}

// HMCL test logs, with the rule HMCL's own test expects as a hint
const hmclRoot = path.join(CORPUS, "vendor", "hmcl", "HMCLCore", "src", "test");
const hmclTest = path.join(hmclRoot, "java", "org", "jackhuang", "hmcl", "game", "CrashReportAnalyzerTest.java");
if (fs.existsSync(hmclTest)) {
  const source = read(hmclTest).replace(/\s+/g, " ");
  const hints = new Map();
  for (const match of source.matchAll(/"(\/(?:logs|crash-report)\/[^"]+)"[^;]{0,200}?Rule\.([A-Z_0-9]+)/g)) {
    if (!hints.has(match[1])) hints.set(match[1], match[2]);
  }
  const resources = path.join(hmclRoot, "resources");
  for (const dir of ["logs", "crash-report", "crash-report/mod"]) {
    const folder = path.join(resources, dir);
    if (!fs.existsSync(folder)) continue;
    for (const name of fs.readdirSync(folder)) {
      const file = path.join(folder, name);
      if (!fs.statSync(file).isFile()) continue;
      const key = `/${dir}/${name}`;
      addSingle(`hmcl${key.replace(/\.txt$/, "")}`, "hmcl", file, {
        origin: `HMCL-dev/HMCL HMCLCore/src/test/resources${key}`,
        hint: hints.get(key) ?? null,
      });
    }
  }
}

// codex-minecraft test logs; server-only software is skipped
const codexRoot = path.join(CORPUS, "vendor", "codex", "test", "data");
const CLIENT_SOFTWARE = new Set(["Fabric", "Forge", "NeoForge", "Vanilla", "Quilt", "CustomSkinLoader"]);
if (fs.existsSync(codexRoot)) {
  for (const software of fs.readdirSync(codexRoot)) {
    if (!CLIENT_SOFTWARE.has(software)) continue;
    const folder = path.join(codexRoot, software);
    for (const name of fs.readdirSync(folder)) {
      if (!name.endsWith(".log")) continue;
      const expectation = path.join(folder, name.replace(/\.log$/, ".json"));
      let hint = null;
      let type = null;
      if (fs.existsSync(expectation)) {
        const parsed = JSON.parse(read(expectation));
        type = parsed.type ?? null;
        hint = (parsed.analysis?.problems ?? []).map((problem) => problem.message).join(" || ") || null;
      }
      addSingle(`codex/${software}/${name.replace(/\.log$/, "")}`, "codex", path.join(folder, name), {
        origin: `aternosorg/codex-minecraft test/data/${software}/${name}`,
        type,
        hint,
      });
    }
  }
}

// Our support reports: one case per crash report, plus one for a failed
// launch without a report.
const reportsRoot = path.join(CORPUS, "reports");
if (fs.existsSync(reportsRoot)) {
  for (const code of fs.readdirSync(reportsRoot)) {
    const filesRoot = path.join(reportsRoot, code, "files");
    if (!fs.existsSync(filesRoot)) continue;
    const exitCodes = [];
    const journal = path.join(reportsRoot, code, "journal.jsonl");
    if (fs.existsSync(journal)) {
      for (const line of read(journal).split("\n")) {
        const match = /"m":"launch: (?:failed|done)","d":\{"code":(-?\d+)/.exec(line);
        if (match) exitCodes.push(Number(match[1]));
      }
    }
    for (const instance of fs.readdirSync(filesRoot)) {
      const dir = path.join(filesRoot, instance);
      if (!fs.statSync(dir).isDirectory()) continue;
      const latest = path.join(dir, "logs", "latest.log");
      const output = path.join(dir, "game-output.log");
      const reportsDir = path.join(dir, "crash-reports");
      const hsErr = fs.readdirSync(dir).find((name) => /^hs_err_pid\d+\.log$/.test(name));
      const crashReports = fs.existsSync(reportsDir)
        ? fs.readdirSync(reportsDir).filter((name) => name.endsWith(".txt")).sort()
        : [];
      const base = {
        source: "report",
        origin: `${code}/${instance}`,
        meta: { origin: `${code}/${instance}`, code, instance },
        exitCode: exitCodes.at(-1),
      };
      const common = {
        latestLog: fs.existsSync(latest) ? rel(latest) : undefined,
        output: fs.existsSync(output) ? rel(output) : undefined,
        hsErr: hsErr ? rel(path.join(dir, hsErr)) : undefined,
      };
      if (crashReports.length === 0) {
        cases.push({ id: `report/${code}/${instance}`, ...base, files: common });
      }
      for (const name of crashReports) {
        cases.push({
          id: `report/${code}/${instance}/${name.replace(/\.txt$/, "")}`,
          ...base,
          files: { ...common, crashReport: rel(path.join(reportsDir, name)) },
        });
      }
    }
  }
}

fs.writeFileSync(path.join(CORPUS, "cases.json"), JSON.stringify(cases, null, 2));
const bySource = cases.reduce((acc, entry) => ({ ...acc, [entry.source]: (acc[entry.source] ?? 0) + 1 }), {});
console.log(`${cases.length} cases`, bySource);
