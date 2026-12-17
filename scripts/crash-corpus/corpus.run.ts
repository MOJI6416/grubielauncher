// Replays every labelled case of the crash corpus through the launcher's real
// crash diagnosis and scores it: which crashes a rule names correctly, which
// it names wrongly, which no rule knows, and where a rule fires on a log whose
// cause no rule should claim. It also checks what the AI request keeps of the
// crash report. Run it before and after a change to see the difference.
//
//   npx vitest run --config scripts/crash-corpus/vitest.config.ts
//
// Environment:
//   CRASH_CORPUS_DIR   corpus folder (default ../crash-corpus)
//   CORPUS_SAVE        name of the result file in <corpus>/results (default "last")
//   CORPUS_DUMP_IDS    a file of case ids (one per line): the AI request built for each
//                      is written to <corpus>/results/excerpts-<CORPUS_SAVE>/, for the
//                      model evaluation in the api repository
//   CORPUS_COMPARE     an earlier result name: prints every case that changed
//   CORPUS_ONLY        substring filter on case ids
//
// Nothing leaves the machine: the remote rules are read from
// <corpus>/remote-rules.json, telemetry and mappings downloads are stubbed.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

const corpusDir = path.resolve(
  process.env.CRASH_CORPUS_DIR ?? path.join(__dirname, "..", "..", "..", "crash-corpus"),
);

const stubs = vi.hoisted(() => {
  const state = { remoteRules: [] as unknown[], console: "" };
  return state;
});

vi.mock("electron", () => ({
  app: { getVersion: () => "0.0.0-corpus", getPath: () => os.tmpdir(), isPackaged: false },
}));

vi.mock("axios", () => {
  const client = {
    get: async (url: string) => {
      if (url.endsWith("/crash-rules.json")) return { data: stubs.remoteRules };
      throw new Error("network is off in the corpus run");
    },
    post: async () => ({ data: {} }),
  };
  return { default: client, ...client };
});

vi.mock("@/main/utilities/crashMappings", () => ({
  readableCrashText: async (_versionPath: string, text: string) => text,
}));

vi.mock("@/main/utilities/consoleBuffer", () => ({
  getConsoleOutput: () => stubs.console,
}));

vi.mock("@/main/game/javaRuntimes", () => ({ resolveJava: async () => null }));

interface CorpusCase {
  id: string;
  source: string;
  origin: string;
  exitCode?: number;
  meta: Record<string, unknown>;
  files: {
    crashReport?: string;
    latestLog?: string;
    output?: string;
    hsErr?: string;
  };
}

interface CorpusLabel {
  expected: string[];
  cause?: string;
  exitCode?: number;
  // Text the AI excerpt must keep for the case to count as explained.
  evidence?: string[];
}

interface CaseResult {
  id: string;
  expected: string[] | null;
  predicted: string;
  culprits: string[];
  verdict: "correct" | "wrong" | "missed" | "unknown_ok" | "false_positive" | "unlabelled";
  excerpt: {
    chars: number;
    keepsDescription: boolean | null;
    keepsException: boolean | null;
    keepsEvidence: boolean | null;
  } | null;
}

const OUTPUT_PREFIX = /^\d\d:\d\d:\d\d\.\d{3} (?:out|err) /;
const LAUNCH_ERROR = /^\[authlib-injector\] \[ERROR\] /;
const TAIL_LINES = 80;

function readCorpusFile(relative: string | undefined): string | null {
  if (!relative) return null;
  const file = path.join(corpusDir, relative);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
}

// game-output.log lines carry a time and stream prefix the live trace never sees.
function outputLines(text: string | null): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .filter((line) => !line.startsWith("# "))
    .map((line) => line.replace(OUTPUT_PREFIX, ""));
}

// The crash report's own description and the exception line under it: what
// any excerpt sent to the AI must keep.
function reportAnchors(report: string | null): { description: string | null; exception: string | null } {
  if (!report) return { description: null, exception: null };
  const lines = report.split(/\r?\n/);
  const index = lines.findIndex((line) => /^Description:\s*\S/.test(line));
  if (index === -1) return { description: null, exception: null };
  const exception = lines
    .slice(index + 1, index + 6)
    .find((line) => /\S/.test(line) && !/^\s*$/.test(line));
  return { description: lines[index].trim(), exception: exception?.trim() ?? null };
}

function materialize(entry: CorpusCase, workRoot: string): string {
  const dir = path.join(workRoot, entry.id.replace(/[^\w.-]+/g, "_"));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, "logs"), { recursive: true });

  const report = readCorpusFile(entry.files.crashReport);
  if (report !== null) {
    fs.mkdirSync(path.join(dir, "crash-reports"), { recursive: true });
    fs.writeFileSync(path.join(dir, "crash-reports", "crash-corpus.txt"), report);
  }
  const latest = readCorpusFile(entry.files.latestLog);
  if (latest !== null) fs.writeFileSync(path.join(dir, "logs", "latest.log"), latest);
  const hsErr = readCorpusFile(entry.files.hsErr);
  if (hsErr !== null) fs.writeFileSync(path.join(dir, "hs_err_pid1.log"), hsErr);

  return dir;
}

function verdictOf(expected: string[] | null, predicted: string): CaseResult["verdict"] {
  if (!expected) return "unlabelled";
  if (expected[0] === "unknown") return predicted === "unknown" ? "unknown_ok" : "false_positive";
  if (expected.includes(predicted)) return "correct";
  return predicted === "unknown" ? "missed" : "wrong";
}

function pct(part: number, total: number): string {
  return total === 0 ? "-" : `${((part / total) * 100).toFixed(1)}%`;
}

describe("crash corpus", () => {
  it(
    "replays every case",
    async () => {
      const casesFile = path.join(corpusDir, "cases.json");
      if (!fs.existsSync(casesFile)) {
        console.warn(`no corpus at ${corpusDir}; run build-cases.mjs first`);
        return;
      }

      const remoteRulesFile = path.join(corpusDir, "remote-rules.json");
      stubs.remoteRules = fs.existsSync(remoteRulesFile)
        ? (JSON.parse(fs.readFileSync(remoteRulesFile, "utf8")).rules ?? [])
        : [];

      const { analyzeGameCrash } = await import("@/main/utilities/crashAnalyzer");
      const { buildLogAnalysisRequest } = await import("@/main/utilities/aiLogAnalysis");

      const cases = JSON.parse(fs.readFileSync(casesFile, "utf8")) as CorpusCase[];
      const labelsFile = path.join(corpusDir, "labels.json");
      const labels = (fs.existsSync(labelsFile)
        ? JSON.parse(fs.readFileSync(labelsFile, "utf8"))
        : {}) as Record<string, CorpusLabel>;

      const only = process.env.CORPUS_ONLY;
      const dumpIds = process.env.CORPUS_DUMP_IDS
        ? new Set(
            fs
              .readFileSync(process.env.CORPUS_DUMP_IDS, "utf8")
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean),
          )
        : null;
      const dumpDir = path.join(corpusDir, "results", `excerpts-${process.env.CORPUS_SAVE ?? "last"}`);
      if (dumpIds) fs.mkdirSync(dumpDir, { recursive: true });
      const workRoot = fs.mkdtempSync(path.join(os.tmpdir(), "grubie-corpus-"));
      const results: CaseResult[] = [];

      for (const entry of cases) {
        if (only && !entry.id.includes(only)) continue;
        const label = labels[entry.id] ?? null;
        const dir = materialize(entry, workRoot);
        const lines = outputLines(readCorpusFile(entry.files.output));
        const tail = lines.slice(-TAIL_LINES).join("\n");
        const launchErrors = lines.filter((line) => LAUNCH_ERROR.test(line)).slice(0, 20).join("\n");
        const exitCode = label?.exitCode ?? entry.exitCode;

        const analysis = await analyzeGameCrash(dir, exitCode, launchErrors, tail || undefined);
        const predicted = analysis?.ruleId ?? "unknown";

        stubs.console = lines.slice(-400).join("\n");
        const request = await buildLogAnalysisRequest(dir, {
          exitCode,
          versionName: "corpus",
          instance: 0,
        }).catch(() => null);
        const report = readCorpusFile(entry.files.crashReport);
        const anchors = reportAnchors(report);
        const log = request?.log ?? "";
        if (dumpIds?.has(entry.id) && request) {
          fs.writeFileSync(
            path.join(dumpDir, `${entry.id.replace(/[^\w.-]+/g, "_")}.json`),
            JSON.stringify({ id: entry.id, predicted, log, context: request.context }),
          );
        }

        results.push({
          id: entry.id,
          expected: label?.expected ?? null,
          predicted,
          culprits: analysis?.culprits ?? [],
          verdict: verdictOf(label?.expected ?? null, predicted),
          excerpt: request
            ? {
                chars: log.length,
                keepsDescription: anchors.description ? log.includes(anchors.description) : null,
                keepsException: anchors.exception ? log.includes(anchors.exception) : null,
                keepsEvidence: label?.evidence?.length
                  ? label.evidence.every((text) => log.includes(text))
                  : null,
              }
            : null,
        });
      }

      fs.rmSync(workRoot, { recursive: true, force: true });

      const count = (verdict: CaseResult["verdict"]) =>
        results.filter((result) => result.verdict === verdict).length;
      const labelled = results.filter((result) => result.verdict !== "unlabelled");
      const correct = count("correct");
      const wrong = count("wrong");
      const missed = count("missed");
      const unknownOk = count("unknown_ok");
      const falsePositive = count("false_positive");
      const withCause = correct + wrong + missed;

      const reportCases = results.filter((result) => result.excerpt?.keepsDescription !== null && result.excerpt);
      const keepsBoth = reportCases.filter(
        (result) => result.excerpt?.keepsDescription && result.excerpt?.keepsException !== false,
      ).length;
      const evidenceCases = results.filter((result) => result.excerpt?.keepsEvidence !== null && result.excerpt);
      const keepsEvidence = evidenceCases.filter((result) => result.excerpt?.keepsEvidence).length;

      const summary = [
        `cases: ${results.length}, labelled: ${labelled.length}`,
        `with a known cause: ${withCause}`,
        `  named correctly: ${correct} (${pct(correct, withCause)})`,
        `  named wrongly:   ${wrong} (${pct(wrong, withCause)})`,
        `  left unknown:    ${missed} (${pct(missed, withCause)})`,
        `no rule should fire: ${unknownOk + falsePositive}`,
        `  left unknown:    ${unknownOk}`,
        `  false positives: ${falsePositive}`,
        `precision: ${pct(correct, correct + wrong + falsePositive)}, recall: ${pct(correct, withCause)}`,
        `AI excerpt keeps the report's Description and exception: ${keepsBoth}/${reportCases.length} (${pct(keepsBoth, reportCases.length)})`,
        `AI excerpt keeps the labelled evidence: ${keepsEvidence}/${evidenceCases.length} (${pct(keepsEvidence, evidenceCases.length)})`,
      ].join("\n");
      console.log(summary);

      const perRule = new Map<string, { correct: number; wrong: number; missed: number; fp: number }>();
      for (const result of labelled) {
        const key = result.expected?.[0] === "unknown" ? `unknown→${result.predicted}` : result.expected![0];
        const row = perRule.get(key) ?? { correct: 0, wrong: 0, missed: 0, fp: 0 };
        if (result.verdict === "correct") row.correct += 1;
        if (result.verdict === "wrong") row.wrong += 1;
        if (result.verdict === "missed") row.missed += 1;
        if (result.verdict === "false_positive") row.fp += 1;
        perRule.set(key, row);
      }
      console.log(
        [...perRule.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([rule, row]) => `${rule.padEnd(34)} ok ${row.correct}  wrong ${row.wrong}  missed ${row.missed}  fp ${row.fp}`)
          .join("\n"),
      );

      const mistakes = labelled.filter((result) => ["wrong", "false_positive"].includes(result.verdict));
      if (mistakes.length) {
        console.log(
          "mistakes:\n" +
            mistakes.map((result) => `  ${result.id}: expected ${result.expected?.join("|")}, got ${result.predicted}`).join("\n"),
        );
      }

      const resultsDir = path.join(corpusDir, "results");
      fs.mkdirSync(resultsDir, { recursive: true });
      const name = process.env.CORPUS_SAVE ?? "last";
      fs.writeFileSync(path.join(resultsDir, `${name}.json`), JSON.stringify({ summary, results }, null, 2));

      const compare = process.env.CORPUS_COMPARE;
      if (compare) {
        const before = JSON.parse(fs.readFileSync(path.join(resultsDir, `${compare}.json`), "utf8")) as {
          results: CaseResult[];
        };
        const previous = new Map(before.results.map((result) => [result.id, result]));
        const changed = results.filter((result) => {
          const old = previous.get(result.id);
          return old && (old.predicted !== result.predicted || old.verdict !== result.verdict);
        });
        console.log(
          `changed against ${compare}: ${changed.length}\n` +
            changed
              .map((result) => {
                const old = previous.get(result.id)!;
                return `  ${result.id}: ${old.predicted} (${old.verdict}) → ${result.predicted} (${result.verdict})`;
              })
              .join("\n"),
        );
      }

      expect(results.length).toBeGreaterThan(0);
    },
    30 * 60 * 1000,
  );
});
