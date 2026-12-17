// Shows which line of a corpus case each built-in rule matches, for reviewing a
// wrong verdict of corpus.run.ts:
//
//   CORPUS_EXPLAIN=<file of case ids> CORPUS_RULES=gl_error,watchdog \
//     npx vitest run --config scripts/crash-corpus/vitest.config.ts explain
//
// CORPUS_RULES limits the rules shown; without it every rule that matches is.
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";

import { BUILT_IN_CRASH_RULES } from "@/main/utilities/crashRules";

const corpusDir = path.resolve(process.env.CRASH_CORPUS_DIR ?? path.join(process.cwd(), "..", "crash-corpus"));

function patternsOf(rule: (typeof BUILT_IN_CRASH_RULES)[number]): string[] {
  if (rule.allPatterns?.length) return rule.allPatterns;
  return rule.pattern ? [rule.pattern] : [];
}

describe("explain corpus verdicts", () => {
  it("prints the matching lines", () => {
    const listFile = process.env.CORPUS_EXPLAIN;
    if (!listFile) return;
    const wanted = new Set((process.env.CORPUS_RULES ?? "").split(",").filter(Boolean));
    const cases = new Map(
      (JSON.parse(fs.readFileSync(path.join(corpusDir, "cases.json"), "utf8")) as { id: string; files: Record<string, string> }[]).map(
        (entry) => [entry.id, entry],
      ),
    );
    const labels = JSON.parse(fs.readFileSync(path.join(corpusDir, "labels.json"), "utf8")) as Record<
      string,
      { expected: string[]; cause?: string }
    >;

    for (const id of fs.readFileSync(listFile, "utf8").split(/\r?\n/).map((line) => line.trim()).filter(Boolean)) {
      const entry = cases.get(id);
      if (!entry) continue;
      const text = Object.values(entry.files)
        .filter(Boolean)
        .map((file) => fs.readFileSync(path.join(corpusDir, file), "utf8"))
        .join("\n");
      const out = [`### ${id}  label: ${labels[id]?.expected.join("|") ?? "-"}  ${labels[id]?.cause?.slice(0, 140) ?? ""}`];
      for (const rule of BUILT_IN_CRASH_RULES) {
        if (wanted.size && !wanted.has(rule.id)) continue;
        const patterns = patternsOf(rule);
        if (!patterns.length) continue;
        const hits = patterns.map((pattern) => {
          const expression = new RegExp(pattern, [...new Set((rule.flags ?? "i").replace("g", "") + "m")].join(""));
          const match = expression.exec(text);
          if (!match) return null;
          const start = text.lastIndexOf("\n", match.index) + 1;
          const end = text.indexOf("\n", match.index);
          return text.slice(start, end === -1 ? undefined : end).trim().slice(0, 220);
        });
        if (hits.every(Boolean)) out.push(`  ${rule.id}: ${hits.join("  &&  ")}`);
      }
      console.log(out.join("\n"));
    }
  });
});
