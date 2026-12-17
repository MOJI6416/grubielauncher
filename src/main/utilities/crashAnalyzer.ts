import { CrashAnalysisPayload, CrashRule } from "@/types/CrashAnalysis";
import { IVersionConf } from "@/types/IVersion";
import { TSettings } from "@/types/Settings";
import {
  BUILT_IN_CRASH_RULES,
  CrashMatch,
  CrashPattern,
  crashPatternKey,
  crashRuleCulpritPattern,
  crashRulePatterns,
  extractCrashSignature,
  MAX_CULPRITS,
  MOD_NEWER_JAVA_RULE_ID,
  newerJavaModCulprit,
  refineCrashMatch,
  sanitizeCrashRules,
  selectCrashRule,
  UNSUPPORTED_JAVA_OVERRIDE_MESSAGES,
  UNSUPPORTED_JAVA_RULE_ID,
  VULKAN_STARTUP_MESSAGES,
  VULKAN_STARTUP_RULE_ID,
  isVulkanStartupCrash,
  vulkanStartupOutranks,
} from "./crashRules";
import { instanceGraphicsBackend } from "@/shared/instanceSettings";
import { supportsGraphicsBackend } from "@/shared/graphicsBackend";
import { mcVersionToJavaMajor } from "@/shared/javaVersions";
import { runCrashRegexJobs } from "./crashRegexWorker";
import { readableCrashText } from "./crashMappings";
import { pickLogHighlights } from "@/shared/aiLogExcerpt";
import { app } from "electron";
import axios from "axios";
import fs from "fs-extra";
import path from "path";
import { getApiBaseUrl } from "./apiHost";
import { getDataRoot } from "./dataRoot";

const CRASH_REPORT_MAX_AGE_MS = 10 * 60 * 1000;
const MAX_SOURCE_BYTES = 256 * 1024;
const RULES_CACHE_TTL_MS = 60 * 60 * 1000;
const RULES_INCOMPLETE_RULE_ID = "rules_incomplete";
const MAX_PATTERN_RUN_ATTEMPTS = 3;

let cachedRemoteRules: CrashRule[] | null = null;
let cachedRemoteRulesAt = 0;
const stalledPatterns = new Set<string>();

async function getCrashRules(): Promise<CrashRule[]> {
  if (
    cachedRemoteRules &&
    Date.now() - cachedRemoteRulesAt < RULES_CACHE_TTL_MS
  ) {
    return [...cachedRemoteRules, ...BUILT_IN_CRASH_RULES];
  }

  stalledPatterns.clear();

  try {
    const response = await axios.get(`${getApiBaseUrl()}/crash-rules.json`, {
      timeout: 5000,
    });
    const remoteRules = sanitizeCrashRules(response.data);

    cachedRemoteRules = remoteRules;
    cachedRemoteRulesAt = Date.now();

    return [...remoteRules, ...BUILT_IN_CRASH_RULES];
  } catch {
    cachedRemoteRules = [];
    cachedRemoteRulesAt = Date.now();

    return BUILT_IN_CRASH_RULES;
  }
}

export async function readCrashSource(
  filePath: string,
  notBefore?: number,
  maxBytes = MAX_SOURCE_BYTES,
): Promise<string | null> {
  try {
    const stats = await fs.stat(filePath);
    if (!stats.isFile()) return null;
    if (notBefore !== undefined && stats.mtimeMs < notBefore) return null;

    const start = Math.max(0, stats.size - maxBytes);
    const stream = fs.createReadStream(filePath, { start });

    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(chunk as Buffer);
    }

    let buffer = Buffer.concat(chunks);
    if (start > 0) {
      const newlineIndex = buffer.indexOf(0x0a);
      if (newlineIndex !== -1) buffer = buffer.subarray(newlineIndex + 1);
    }

    return buffer.toString("utf-8");
  } catch {
    return null;
  }
}

// The start of a file, ending on a whole line: the JVM's fatal error log puts
// what went wrong at the top and hundreds of kilobytes of memory maps below.
export async function readCrashSourceHead(
  filePath: string,
  maxBytes: number,
): Promise<string | null> {
  let fd: number | null = null;
  try {
    fd = await fs.open(filePath, "r");
    const buffer = Buffer.alloc(maxBytes);
    const { bytesRead } = await fs.read(fd, buffer, 0, maxBytes, 0);
    let head = buffer.subarray(0, bytesRead);
    if (bytesRead === maxBytes) {
      const newlineIndex = head.lastIndexOf(0x0a);
      if (newlineIndex > 0) head = head.subarray(0, newlineIndex);
    }
    return head.toString("utf-8");
  } catch {
    return null;
  } finally {
    if (fd !== null) await fs.close(fd).catch(() => {});
  }
}

const REPORT_GAP = "\n[... the middle of the crash report is left out ...]\n";

// A crash report puts what went wrong at the top (Description, the exception)
// and the mod list and system details at the bottom; an endless stack, as in a
// StackOverflowError, can push it far past the size a whole read allows.
export async function readCrashReportSource(
  filePath: string,
): Promise<string | null> {
  const stats = await fs.stat(filePath).catch(() => null);
  if (!stats?.isFile()) return null;
  if (stats.size <= MAX_SOURCE_BYTES) return readCrashSource(filePath);

  const half = Math.floor(MAX_SOURCE_BYTES / 2);
  const [head, tail] = await Promise.all([
    readCrashSourceHead(filePath, half),
    readCrashSource(filePath, undefined, half),
  ]);
  if (head === null || tail === null) return head ?? tail;
  return head + REPORT_GAP + tail;
}

export async function findRecentCrashReport(
  versionPath: string,
): Promise<string | null> {
  try {
    const crashReportsPath = path.join(versionPath, "crash-reports");
    const entries = await fs.readdir(crashReportsPath);

    let newest: { filePath: string; mtimeMs: number } | null = null;
    for (const entry of entries) {
      if (!entry.endsWith(".txt")) continue;

      const filePath = path.join(crashReportsPath, entry);
      const stats = await fs.stat(filePath).catch(() => null);
      if (!stats?.isFile()) continue;

      if (!newest || stats.mtimeMs > newest.mtimeMs) {
        newest = { filePath, mtimeMs: stats.mtimeMs };
      }
    }

    if (!newest) return null;
    if (Date.now() - newest.mtimeMs > CRASH_REPORT_MAX_AGE_MS) return null;

    return newest.filePath;
  } catch {
    return null;
  }
}

interface CrashRunOutcome {
  match: CrashMatch | null;
  complete: boolean;
}

async function runPatternVerdicts(
  text: string,
  patterns: CrashPattern[],
): Promise<{ table: Map<string, boolean>; complete: boolean }> {
  const table = new Map<string, boolean>();
  let pending = patterns;
  let complete = true;

  for (
    let attempt = 0;
    attempt < MAX_PATTERN_RUN_ATTEMPTS && pending.length > 0;
    attempt += 1
  ) {
    const run = await runCrashRegexJobs(text, pending, MAX_CULPRITS);

    pending.forEach((entry, position) => {
      const value = run.results[position];
      if (value !== null) {
        table.set(crashPatternKey(entry.pattern, entry.flags), value === true);
      }
    });

    if (run.stalledAt === null) {
      if (run.results.some((value) => value === null)) complete = false;
      return { table, complete };
    }

    const stalled = pending[run.stalledAt];
    stalledPatterns.add(crashPatternKey(stalled.pattern, stalled.flags));
    pending = pending.slice(run.stalledAt + 1);
    complete = false;
  }

  return { table, complete: complete && pending.length === 0 };
}

async function matchCrashRulesOffThread(
  text: string,
  rules: CrashRule[],
  exitCode?: number,
): Promise<CrashRunOutcome> {
  const all = text ? crashRulePatterns(rules) : [];
  const patterns = all.filter(
    (entry) => !stalledPatterns.has(crashPatternKey(entry.pattern, entry.flags)),
  );

  const { table, complete: ran } = await runPatternVerdicts(text, patterns);
  const complete = ran && patterns.length === all.length;

  const best = selectCrashRule(
    rules,
    (pattern, flags) => table.get(crashPatternKey(pattern, flags)) === true,
    exitCode,
  );
  if (!best) return { match: null, complete };

  let culprits: string[] = [];
  const culpritPattern = text ? crashRuleCulpritPattern(best) : null;
  const culpritKey = culpritPattern
    ? crashPatternKey(culpritPattern.pattern, culpritPattern.flags)
    : null;
  if (culpritPattern && culpritKey && !stalledPatterns.has(culpritKey)) {
    const captured = await runCrashRegexJobs(
      text,
      [{ ...culpritPattern, capture: true }],
      MAX_CULPRITS,
    );
    const first = captured.results[0];
    if (Array.isArray(first)) culprits = first;
    if (captured.stalledAt !== null) stalledPatterns.add(culpritKey);
  }

  return {
    match: { ruleId: best.id, messages: best.messages, culprits },
    complete,
  };
}

export async function analyzeCrashSource(
  text: string,
  exitCode?: number,
): Promise<CrashAnalysisPayload | null> {
  const rules = await getCrashRules();
  const { match: found } = await matchCrashRulesOffThread(
    text || "",
    rules,
    exitCode,
  );
  const match = refineCrashMatch(found, text || "");
  if (!match) return null;

  return {
    ruleId: match.ruleId,
    messages: match.messages,
    culprits: match.culprits,
    reportPath: null,
  };
}

// The game reached the mod loader's error screen: the report only says that
// loading failed, the loader's reasons are in latest.log ("Missing or
// unsupported mandatory dependencies", "requires veil 4.5.3 or above").
const MOD_LOADING_REPORT =
  /^Description: (?:Mod loading failures have occurred|Mod loading error has occurred|There was a severe problem during mod loading)|ModLoadingCrashException|<No associated exception found>/m;
const MOD_LOADING_HIGHLIGHT_CHARS = 8000;

// Printed by the JVM itself, before or instead of any game log: it never
// reaches latest.log, so the output is the only place to read it.
const JVM_FAILURE =
  /Error occurred during initialization of VM|Could not reserve enough space|Could not create the Java Virtual Machine|A fatal error has been detected by the Java Runtime|Could not find or load main class|insufficient memory for the Java Runtime|Native memory allocation|Invalid maximum heap size|Unrecognized VM option|A JNI error has occurred/;
const HS_ERR_FILE = /^hs_err_pid\d+\.log$/i;
const HS_ERR_HEADER_LINES = 40;
// A file the game wrote a moment before the launcher saw it start still
// belongs to this launch.
const SOURCE_CLOCK_SLACK_MS = 5000;

// The header of the JVM's fatal error log written by this launch: what went
// wrong and in which library ("Problematic frame: C [atio6axx.dll+…]").
async function readJvmDumpHeader(
  versionPath: string,
  notBefore?: number,
): Promise<string | null> {
  const entries = await fs.readdir(versionPath).catch(() => [] as string[]);
  let newest: { filePath: string; mtimeMs: number } | null = null;
  for (const entry of entries) {
    if (!HS_ERR_FILE.test(entry)) continue;
    const filePath = path.join(versionPath, entry);
    const stats = await fs.stat(filePath).catch(() => null);
    if (!stats?.isFile()) continue;
    if (!newest || stats.mtimeMs > newest.mtimeMs) {
      newest = { filePath, mtimeMs: stats.mtimeMs };
    }
  }
  if (!newest) return null;
  const limit = notBefore ?? Date.now() - CRASH_REPORT_MAX_AGE_MS;
  if (newest.mtimeMs < limit) return null;

  const head = await readCrashSourceHead(newest.filePath, 16 * 1024);
  if (!head) return null;
  return head.split(/\r?\n/).slice(0, HS_ERR_HEADER_LINES).join("\n");
}

export async function analyzeGameCrash(
  versionPath: string,
  exitCode?: number,
  launchOutput?: string,
  outputTail?: string,
  // When the game was started: a latest.log older than that is left over
  // from an earlier run and says nothing about this one.
  startedAt?: number,
): Promise<CrashAnalysisPayload | null> {
  const reportPath = await findRecentCrashReport(versionPath);
  const notBefore =
    startedAt === undefined ? undefined : startedAt - SOURCE_CLOCK_SLACK_MS;
  const latestLogPath = path.join(versionPath, "logs", "latest.log");

  let text: string | null = null;
  if (reportPath) {
    text = await readCrashReportSource(reportPath);
  }

  if (text && MOD_LOADING_REPORT.test(text)) {
    const log = await readCrashSource(latestLogPath, notBefore);
    const highlights = log
      ? pickLogHighlights(log, MOD_LOADING_HIGHLIGHT_CHARS)
      : "";
    if (highlights) text = `${text}\n${highlights}`;
  }

  if (!text) {
    text = await readCrashSource(latestLogPath, notBefore);
  }
  // FoxLoader (ReIndev) keeps its log next to the game folder, not in logs/.
  if (!text) {
    text = await readCrashSource(path.join(versionPath, "latest.log"), notBefore);
  }
  // Nothing on disk (old versions, or a loader that died before writing its
  // log): the end of what the game printed is all there is to read
  // (GRB-YCRF-0VPP showed «could not recognise the cause» over a plain
  // "Cannot download … Read timed out").
  if (!text && outputTail) text = outputTail;

  if (text) text = await readableCrashText(versionPath, text);

  // The JVM's own failures (no heap, a driver crash, a missing main class)
  // are printed, never logged: read them even when a log is on disk.
  if (outputTail && text !== outputTail && JVM_FAILURE.test(outputTail)) {
    text = text ? `${text}\n${outputTail}` : outputTail;
  }
  const dumpHeader = await readJvmDumpHeader(versionPath, notBefore);
  if (dumpHeader) text = text ? `${text}\n${dumpHeader}` : dumpHeader;

  if (launchOutput) text = text ? `${text}\n${launchOutput}` : launchOutput;

  const rules = await getCrashRules();
  const { match: found, complete } = await matchCrashRulesOffThread(
    text || "",
    rules,
    exitCode,
  );
  const matched = await refineGameCrash(
    versionPath,
    found,
    text || "",
    reportPath,
  );
  const match =
    vulkanStartupOutranks(matched?.ruleId ?? null) &&
    (await crashedStartingVulkan(versionPath, text))
      ? {
          ruleId: VULKAN_STARTUP_RULE_ID,
          messages: VULKAN_STARTUP_MESSAGES,
          culprits: [],
        }
      : matched;

  if (!complete) {
    void reportCrashRuleHit(RULES_INCOMPLETE_RULE_ID, versionPath).catch(
      () => {},
    );
  } else if (match) {
    void reportCrashRuleHit(match.ruleId, versionPath).catch(() => {});
  } else {
    const sample = extractCrashSignature(text || "", exitCode);
    void reportCrashRuleHit("unknown", versionPath, sample).catch(() => {});
  }

  if (!match) return null;

  return {
    ruleId: match.ruleId,
    messages:
      match.ruleId === UNSUPPORTED_JAVA_RULE_ID &&
      (await hasJavaOverride(versionPath))
        ? UNSUPPORTED_JAVA_OVERRIDE_MESSAGES
        : match.messages,
    culprits: match.culprits,
    reportPath,
  };
}

async function crashedStartingVulkan(
  versionPath: string,
  crashText: string | null,
): Promise<boolean> {
  const conf = (await fs
    .readJSON(path.join(versionPath, "version.json"))
    .catch(() => null)) as IVersionConf | null;
  if (!supportsGraphicsBackend(conf?.version?.id)) return false;

  const [optionsText, logText] = await Promise.all([
    fs.readFile(path.join(versionPath, "options.txt"), "utf-8").catch(() => null),
    readCrashSource(path.join(versionPath, "logs", "latest.log")),
  ]);

  return isVulkanStartupCrash({
    optionsText,
    logText: logText ?? crashText,
    forcedBackend: instanceGraphicsBackend(conf?.overrides),
  });
}

async function refineGameCrash(
  versionPath: string,
  found: CrashMatch | null,
  text: string,
  reportPath: string | null,
): Promise<CrashMatch | null> {
  if (found?.ruleId !== UNSUPPORTED_JAVA_RULE_ID) {
    return refineCrashMatch(found, text);
  }

  const refined = refineCrashMatch(found, text, {
    requiredJavaMajor: await requiredJavaMajor(versionPath),
  });
  if (
    refined?.ruleId !== MOD_NEWER_JAVA_RULE_ID ||
    refined.culprits.length > 0 ||
    !reportPath
  ) {
    return refined;
  }

  const log = await readCrashSource(
    path.join(versionPath, "logs", "latest.log"),
  );
  const mod = log ? newerJavaModCulprit(log) : null;
  return mod ? { ...refined, culprits: [mod] } : refined;
}

async function requiredJavaMajor(
  versionPath: string,
): Promise<number | undefined> {
  const conf = (await fs
    .readJSON(path.join(versionPath, "version.json"))
    .catch(() => null)) as IVersionConf | null;
  const id = conf?.version?.id;
  if (!id) return undefined;

  const manifest = (await fs
    .readJSON(path.join(versionPath, `${id}.json`))
    .catch(() => null)) as { javaVersion?: { majorVersion?: number } } | null;

  return manifest?.javaVersion?.majorVersion ?? mcVersionToJavaMajor(id);
}

async function hasJavaOverride(versionPath: string): Promise<boolean> {
  const conf = (await fs
    .readJSON(path.join(versionPath, "version.json"))
    .catch(() => null)) as IVersionConf | null;

  return Boolean(conf?.overrides?.java);
}

async function reportCrashRuleHit(
  ruleId: string,
  versionPath: string,
  sample?: string,
): Promise<void> {
  try {
    const launcherPath = getDataRoot();
    const settings = (await fs
      .readJSON(path.join(launcherPath, "settings.json"))
      .catch(() => null)) as Partial<TSettings> | null;

    if (settings?.crashTelemetry === false) return;

    const versionConf = (await fs
      .readJSON(path.join(versionPath, "version.json"))
      .catch(() => null)) as IVersionConf | null;

    await axios.post(
      `${getApiBaseUrl()}/crash-analytics`,
      {
        ruleId,
        mcVersion: versionConf?.version?.id || undefined,
        loaderName: versionConf?.loader?.name || undefined,
        launcherVersion: app.getVersion(),
        sample: sample || undefined,
      },
      { timeout: 5000 },
    );
  } catch {}
}
