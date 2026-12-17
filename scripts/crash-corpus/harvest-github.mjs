// Collects public Minecraft crash logs from GitHub issues into a local crash
// corpus (see README.md next to this file). Logs stay on this machine: the
// corpus folder is outside every git repository.
//
//   node scripts/crash-corpus/harvest-github.mjs [--out ../crash-corpus] [--pages 2]
//
// Needs the GitHub CLI signed in (`gh auth status`): issue search and gists go
// through `gh api`. Linked pastes (mclo.gs, pastebin, gist, issue attachments)
// and crash reports pasted into the issue body are saved as they are.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
};

const OUT = path.resolve(option("--out", path.join(process.cwd(), "..", "crash-corpus")));
const PAGES = Number(option("--pages", "2"));
const RAW = path.join(OUT, "raw", "github");
const INDEX = path.join(RAW, "index.jsonl");
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_LINKS_PER_ISSUE = 3;
const CONCURRENCY = 8;

// Loaders, renderers and the big modpacks our players run. Each is searched for
// its newest crash issues.
const REPOS = [
  "neoforged/NeoForge",
  "MinecraftForge/MinecraftForge",
  "FabricMC/fabric-loader",
  "FabricMC/fabric",
  "CaffeineMC/sodium",
  "IrisShaders/Iris",
  "Creators-of-Create/Create",
  "Sinytra/Connector",
  "embeddedt/embeddium",
  "PrismLauncher/PrismLauncher",
  "AllTheMods/ATM-10",
  "AllTheMods/ATM-9",
  "FTBTeam/FTB-Modpack-Issues",
  "GregTechCEu/GregTech-Modern",
  "GTNewHorizons/GT-New-Horizons-Modpack",
  "CleanroomMC/Cleanroom",
  "Mekanism/Mekanism",
  "AppliedEnergistics/Applied-Energistics-2",
  "SlimeKnights/TinkersConstruct",
  "Shadows-of-Fire/Apotheosis",
  "TerraFirmaCraft/TerraFirmaCraft",
  "QuiltMC/quilt-loader",
];

// Causes seen in our own players' crashes that no rule knows yet: searched
// across all of GitHub so the corpus holds real examples of each.
const TARGETED = [
  '"Could not reserve enough space for" minecraft',
  '"Native memory allocation (mmap) failed" minecraft',
  '"MixinTweaker" "ClassNotFoundException" 1.7.10',
  '"KnotClient" "Could not find or load main class"',
  '"atio6axx.dll" minecraft',
  '"Missing or unsupported mandatory dependencies" neoforge',
  '"No associated exception found" neoforge',
  '"libobjc.A.dylib" minecraft',
  '"LegacyRandomSource from multiple threads"',
  '"Unescaped control characters" "pack.description"',
  '"Translation Mappings" connector crash',
  '"EXCEPTION_ACCESS_VIOLATION" minecraft "Problematic frame"',
  '"Mod loading has failed" "Description"',
  '"Exit Code: -805306369"',
  '"Pixel format not accelerated"',
  '"GLFW error 65542"',
  '"Failed to create window" minecraft',
  '"There is insufficient memory for the Java Runtime Environment"',
  '"Incompatible mods found!" fabric',
  '"Mixin apply for mod" "failed"',
  '"Rendering overlay" "Description"',
  '"Unexpected error" "Description" "Minecraft Crash Report"',
  '"Initializing game" "Description" "Minecraft Crash Report"',
  '"Exception in server tick loop"',
  '"java.lang.OutOfMemoryError" minecraft crash',
];

const LINK_PATTERNS = [
  { kind: "mclogs", re: /https?:\/\/mclo\.gs\/([A-Za-z0-9]{5,12})\b/g },
  { kind: "gist", re: /https?:\/\/gist\.github(?:usercontent)?\.com\/[\w-]+\/([0-9a-f]{20,40})\b/g },
  { kind: "pastebin", re: /https?:\/\/pastebin\.com\/(?:raw\/)?([A-Za-z0-9]{8})\b/g },
  {
    kind: "attachment",
    re: /https:\/\/github\.com\/(?:user-attachments\/files\/\d+\/[^\s)"'\]]+|[\w.-]+\/[\w.-]+\/files\/\d+\/[^\s)"'\]]+)\.(?:txt|log)\b/g,
  },
];

const CRASH_REPORT = /----\s*Minecraft Crash Report\s*----/;
const LOGGY =
  /----\s*Minecraft Crash Report|\[main\/(?:INFO|WARN|ERROR)\]|A fatal error has been detected by the Java Runtime|\]\s*\[[\w -]+\/(?:INFO|WARN|ERROR|FATAL)\]|Exception in thread "main"|Could not reserve enough space|Error: Could not find or load main class/;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function gh(endpoint, fields = []) {
  const argv = ["api", "-X", "GET", endpoint];
  for (const [key, value] of fields) argv.push("-f", `${key}=${value}`);
  const out = execFileSync("gh", argv, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(out);
}

let lastSearch = 0;
async function searchIssues(query, page) {
  // Search allows 30 requests a minute for a signed-in user.
  const wait = lastSearch + 2200 - Date.now();
  if (wait > 0) await sleep(wait);
  lastSearch = Date.now();

  try {
    return gh("search/issues", [
      ["q", query],
      ["sort", "created"],
      ["order", "desc"],
      ["per_page", "100"],
      ["page", String(page)],
    ]).items ?? [];
  } catch (error) {
    console.warn(`search failed: ${query} p${page}: ${String(error.message).split("\n")[0]}`);
    return [];
  }
}

async function fetchText(url) {
  const response = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": "grubie-crash-corpus/1.0" },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) return null;
  const length = Number(response.headers.get("content-length") || 0);
  if (length > MAX_BYTES) return null;
  const text = await response.text();
  return text.length > MAX_BYTES ? null : text;
}

// mclo.gs is a free service: at most a few requests a second across all the
// parallel issues.
let mclogsGate = Promise.resolve();
function mclogsTurn() {
  const turn = mclogsGate.then(() => sleep(300));
  mclogsGate = turn;
  return turn;
}

async function download(kind, match) {
  if (kind === "mclogs") {
    await mclogsTurn();
    return fetchText(`https://api.mclo.gs/1/raw/${match[1]}`);
  }
  if (kind === "pastebin") return fetchText(`https://pastebin.com/raw/${match[1]}`);
  if (kind === "attachment") return fetchText(match[0]);
  if (kind === "gist") {
    try {
      const gist = gh(`gists/${match[1]}`);
      const files = Object.values(gist.files ?? {});
      const best = files.find((file) => CRASH_REPORT.test(file.content ?? "")) ?? files[0];
      if (!best) return null;
      if (best.truncated && best.raw_url) return fetchText(best.raw_url);
      return best.content ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

// Crash reports and log excerpts pasted straight into the issue text.
function inlineLogs(body) {
  const blocks = [];
  const fence = /```[^\n]*\n([\s\S]*?)```/g;
  let match;
  while ((match = fence.exec(body))) {
    const text = match[1];
    if (text.split("\n").length >= 12 && LOGGY.test(text)) blocks.push(text);
  }
  if (blocks.length === 0 && CRASH_REPORT.test(body)) {
    blocks.push(body.slice(body.search(CRASH_REPORT)));
  }
  return blocks.slice(0, 2);
}

const seen = new Set();
const seenIssues = new Set();
fs.mkdirSync(RAW, { recursive: true });
if (fs.existsSync(INDEX)) {
  for (const line of fs.readFileSync(INDEX, "utf8").split("\n")) {
    if (!line.trim()) continue;
    const entry = JSON.parse(line);
    seen.add(entry.sha1);
    seenIssues.add(entry.issueUrl);
  }
}

let saved = 0;

function save(issue, repo, text, kind, linkUrl, ordinal) {
  if (!text || !LOGGY.test(text)) return;
  const sha1 = createHash("sha1").update(text).digest("hex");
  if (seen.has(sha1)) return;
  seen.add(sha1);

  const dir = path.join(RAW, repo.replace("/", "__"));
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${issue.number}-${ordinal}.txt`);
  fs.writeFileSync(file, text);
  fs.appendFileSync(
    INDEX,
    JSON.stringify({
      file: path.relative(OUT, file).replaceAll("\\", "/"),
      source: "github",
      repo,
      issueUrl: issue.html_url,
      title: issue.title,
      createdAt: issue.created_at,
      kind,
      linkUrl,
      sha1,
    }) + "\n",
  );
  saved += 1;
}

async function harvestIssue(issue) {
  if (seenIssues.has(issue.html_url) || issue.pull_request) return;
  seenIssues.add(issue.html_url);

  const body = issue.body ?? "";
  const repo = issue.repository_url.split("/repos/")[1];
  let ordinal = 0;

  const links = [];
  for (const { kind, re } of LINK_PATTERNS) {
    re.lastIndex = 0;
    for (const match of body.matchAll(re)) links.push({ kind, match });
  }
  const unique = links.filter(
    (link, index) => links.findIndex((other) => other.match[0] === link.match[0]) === index,
  );

  for (const { kind, match } of unique.slice(0, MAX_LINKS_PER_ISSUE)) {
    try {
      const text = await download(kind, match);
      save(issue, repo, text, kind, match[0], ++ordinal);
    } catch {}
    await sleep(100);
  }

  for (const text of inlineLogs(body)) save(issue, repo, text, "inline", null, ++ordinal);
}

async function run(queries) {
  for (const [query, pages] of queries) {
    let found = 0;
    for (let page = 1; page <= pages; page += 1) {
      const items = await searchIssues(query, page);
      found += items.length;
      // A few issues at a time: each waits on its own downloads.
      for (let start = 0; start < items.length; start += CONCURRENCY) {
        await Promise.all(items.slice(start, start + CONCURRENCY).map(harvestIssue));
      }
      if (items.length < 100) break;
    }
    console.log(`${query} → ${found} issues, ${saved} logs saved so far`);
  }
}

// The targeted searches first: they hold the causes the rules still miss.
const queries = [
  ...TARGETED.map((query) => [`${query} is:issue`, 1]),
  ...REPOS.map((repo) => [`repo:${repo} is:issue crash`, PAGES]),
];

await run(queries);
console.log(`done: ${saved} new logs in ${RAW}`);
