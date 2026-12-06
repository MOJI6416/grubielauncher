// Dependency audit for CI: `npm audit` at the high level, with narrow,
// named exceptions for build tools that have no fixed version yet.
//
//   node .github/scripts/audit-gate.mjs
//
// Fails on every high or critical advisory, except a package listed in
// EXCEPTIONS whose every installed copy sits inside one of its build tools.
// Packages flagged only because they depend on such a copy pass too.
// An exception that no longer matches anything is reported, so it can go.

import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const BLOCKING = new Set(["high", "critical"]);

export const EXCEPTIONS = [
  {
    name: "tar",
    within: ["node_modules/app-builder-lib/", "node_modules/node-gyp/"],
    reason:
      "electron-builder and node-gyp unpack Electron and Node headers from their official sites during the build. " +
      "They need tar 7: node-gyp extracts through tar.extract() as a stream, which tar 8 no longer supports. " +
      "The launcher itself ships tar 8.",
  },
];

function isExcepted(entry, exceptions) {
  const exception = exceptions.find((item) => item.name === entry.name);
  if (!exception || !entry.nodes?.length) return null;
  const inside = entry.nodes.every((node) =>
    exception.within.some((root) => node.startsWith(root)),
  );
  return inside ? exception : null;
}

export function evaluate(report, exceptions = EXCEPTIONS) {
  const vulnerabilities = report?.vulnerabilities ?? {};
  const memo = new Map();

  const blocks = (name, trail = new Set()) => {
    if (memo.has(name)) return memo.get(name);
    const entry = vulnerabilities[name];
    if (!entry || trail.has(name)) return false;
    trail.add(name);
    let result;
    if (isExcepted(entry, exceptions)) {
      result = false;
    } else {
      result = (entry.via ?? []).some((via) =>
        typeof via === "string"
          ? blocks(via, trail)
          : BLOCKING.has(via.severity),
      );
    }
    trail.delete(name);
    memo.set(name, result);
    return result;
  };

  const blocking = [];
  const allowed = [];
  for (const [name, entry] of Object.entries(vulnerabilities)) {
    if (!BLOCKING.has(entry.severity)) continue;
    if (blocks(name)) blocking.push(entry);
    else allowed.push(entry);
  }

  const used = new Set(
    allowed
      .map((entry) => isExcepted(entry, exceptions)?.name)
      .filter(Boolean),
  );
  const unused = exceptions.filter((item) => !used.has(item.name));

  return { blocking, allowed, unused };
}

function describe(entry) {
  const nodes = (entry.nodes ?? []).join(", ");
  return `${entry.severity} ${entry.name} ${entry.range}${nodes ? ` (${nodes})` : ""}`;
}

function runAudit() {
  // npm is npm.cmd on Windows, which runs only through a shell.
  const windows = process.platform === "win32";
  const result = spawnSync(windows ? "npm audit --json" : "npm", windows ? [] : ["audit", "--json"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    shell: windows,
  });
  if (result.error) throw result.error;
  try {
    return JSON.parse(result.stdout);
  } catch {
    throw new Error(
      `npm audit did not return JSON (exit ${result.status}):\n${result.stderr || result.stdout}`,
    );
  }
}

function main() {
  const report = runAudit();
  if (report.error) {
    console.error(`npm audit failed: ${report.error.summary ?? JSON.stringify(report.error)}`);
    process.exit(1);
  }

  const { blocking, allowed, unused } = evaluate(report);
  const counts = report.metadata?.vulnerabilities ?? {};
  console.log(
    `npm audit: ${counts.critical ?? 0} critical, ${counts.high ?? 0} high, ${counts.moderate ?? 0} moderate, ${counts.low ?? 0} low`,
  );

  for (const entry of allowed) {
    const exception = isExcepted(entry, EXCEPTIONS);
    console.log(`Allowed: ${describe(entry)}`);
    if (exception) console.log(`  ${exception.reason}`);
  }
  for (const exception of unused) {
    console.log(
      `Exception for ${exception.name} matched nothing: the build tools no longer need it, remove it from .github/scripts/audit-gate.mjs.`,
    );
  }

  if (blocking.length) {
    console.error("High or critical advisories:");
    for (const entry of blocking) console.error(`  ${describe(entry)}`);
    console.error("Run `npm audit` for details.");
    process.exit(1);
  }
  console.log("No blocking advisories.");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main();
}
