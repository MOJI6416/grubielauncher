import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import {
  LifeBuoy,
  Copy,
  FileText,
  FolderOpen,
  MoreHorizontal,
  Play,
  RefreshCw,
  ScrollText,
  Sparkles,
  Square,
  SquareSplitHorizontal,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { IGameLogDiagnosis, IGameLogFile } from "@/types/GameLog";
import { CrashRuleMessages } from "@/types/CrashAnalysis";
import {
  accountAtom,
  aiCrashKey,
  aiCrashOpenKeyAtom,
  aiCrashesAtom,
  consolesAtom,
  selectedVersionAtom,
} from "@renderer/stores/atoms";
import { redactNickname, redactSecrets } from "@/shared/logSanitizer";
import { Hint } from "@renderer/components/Hint";
import type { RunGameParams } from "@renderer/features/launch/types";
import { CrashCard, CrashTone } from "./CrashCard";
import { CrashFixes } from "./CrashFixes";
import { LogSource, LogViewer, visibleLogText } from "./LogViewer";
import { RunRail } from "./RunRail";
import {
  LogEntry,
  collapseRepeats,
  mergeEntryLists,
  parseLogText,
} from "./logParse";
import { firstProblem } from "./logView";
import { LogRun, describeExitCode, hasConsole, hasSources } from "./runs";
import { openSupportReport } from "@renderer/features/support/supportReport";
import { useInstanceRuns } from "./useInstanceRuns";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { showFailureToast } from "@renderer/utilities/failures";
import { countFeature } from "@renderer/features/usage/usage";
import { navigate } from "@renderer/navigation/navigate";
import { instanceKey } from "@renderer/features/instances/selectors";

const api = window.api;
const LIVE_FILE_POLL_MS = 4000;

function elapsedLabel(startTime: number) {
  const diff = Math.max(0, Date.now() - startTime);
  const seconds = Math.floor(diff / 1000) % 60;
  const minutes = Math.floor(diff / 60000) % 60;
  const hours = Math.floor(diff / 3600000);

  return [hours, minutes, seconds]
    .map((value) => value.toString().padStart(2, "0"))
    .join(":");
}

function fileOf(run: LogRun, id: string): IGameLogFile | undefined {
  if (id === "log") return run.sources.log;
  if (id === "debug") return run.sources.debug;
  if (id === "report") return run.sources.report;
  if (id === "native") return run.sources.native;
  return undefined;
}

export function LogsPanel({
  runGame,
}: {
  runGame?: (params: RunGameParams) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const version = useAtomValue(selectedVersionAtom);
  const consoles = useAtomValue(consolesAtom);
  const account = useAtomValue(accountAtom);
  const setAiCrashes = useSetAtom(aiCrashesAtom);
  const setAiCrashOpenKey = useSetAtom(aiCrashOpenKeyAtom);

  const { runs, loading, revision, reload } = useInstanceRuns(version);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [sourceId, setSourceId] = useState<string>("console");
  const [content, setContent] = useState<{
    text: string;
    truncated: boolean;
    failed: boolean;
  }>({ text: "", truncated: false, failed: false });
  const [readNonce, setReadNonce] = useState(0);
  const [loadingText, setLoadingText] = useState(false);
  const [diagnosis, setDiagnosis] = useState<IGameLogDiagnosis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [follow, setFollow] = useState(true);
  const [elapsed, setElapsed] = useState("00:00:00");

  const versionPath = version?.versionPath ?? "";
  const versionName = version?.version.name ?? "";

  const run = useMemo(() => {
    const found = runs.find((entry) => entry.key === selectedKey);
    return found ?? runs[0] ?? null;
  }, [runs, selectedKey]);

  const runInstance = run?.instance ?? null;

  const liveConsole = useMemo(() => {
    if (runInstance === null) return null;
    return (
      consoles.consoles.find(
        (entry) =>
          entry.versionName === versionName && entry.instance === runInstance,
      ) ?? null
    );
  }, [consoles.consoles, runInstance, versionName]);

  const sources = useMemo<LogSource[]>(() => {
    if (!run) return [];

    const list: LogSource[] = [];
    const isConsoleLive = liveConsole?.status === "running";

    if (
      hasConsole(run) &&
      (isConsoleLive || (liveConsole?.messages.length ?? 0) > 0)
    ) {
      list.push({
        id: "console",
        label: t("logs.source.console"),
        hint: t("logs.sourceHint.console"),
      });
    }
    if (run.sources.log) {
      list.push({
        id: "log",
        label: t("logs.source.log", { name: run.sources.log.name }),
        hint: t("logs.sourceHint.log"),
      });
    }
    if (run.sources.report) {
      list.push({
        id: "report",
        label: t("logs.source.report"),
        hint: t("logs.sourceHint.report"),
      });
    }
    if (run.sources.native) {
      list.push({
        id: "native",
        label: t("logs.source.native"),
        hint: t("logs.sourceHint.native", { name: run.sources.native.name }),
      });
    }
    if (run.sources.debug) {
      list.push({
        id: "debug",
        label: t("logs.source.debug"),
        hint: t("logs.sourceHint.debug"),
      });
    }
    return list;
  }, [liveConsole, run, t]);

  useEffect(() => {
    if (!run) return;
    if (sources.some((source) => source.id === sourceId)) return;

    const preferred = run.crashed
      ? (["report", "native", "console", "log"].find((id) =>
          sources.some((source) => source.id === id),
        ) ?? sources[0]?.id)
      : sources[0]?.id;

    setSourceId(preferred ?? "console");
  }, [run, sources, sourceId]);

  const sourceFile = run ? fileOf(run, sourceId) : undefined;
  const sourceName = sourceFile?.name ?? "";
  const sourceFileKind = sourceFile?.kind;

  const sourceKey = `${versionPath}\u0000${sourceFileKind ?? ""}\u0000${sourceName}`;
  const loadedKeyRef = useRef("");

  useEffect(() => {
    if (!sourceName || !sourceFileKind || !versionPath) {
      loadedKeyRef.current = "";
      setContent({ text: "", truncated: false, failed: false });
      setLoadingText(false);
      return;
    }

    let cancelled = false;
    if (loadedKeyRef.current !== sourceKey) setLoadingText(true);
    loadedKeyRef.current = sourceKey;

    void api.logs
      .read(versionPath, sourceName, sourceFileKind)
      .then((result) => {
        if (cancelled) return;
        setContent({
          text: result?.text ?? "",
          truncated: result?.truncated ?? false,
          failed: !result,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setContent({ text: "", truncated: false, failed: true });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingText(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sourceKey, sourceName, sourceFileKind, versionPath, readNonce, revision]);

  const tailingFile = Boolean(
    follow &&
      sourceName &&
      sourceFileKind &&
      liveConsole?.status === "running",
  );

  useEffect(() => {
    if (!tailingFile) return;

    const timer = setInterval(
      () => setReadNonce((value) => value + 1),
      LIVE_FILE_POLL_MS,
    );
    return () => clearInterval(timer);
  }, [tailingFile]);

  const diagnosisTarget = run?.crashed
    ? (run.sources.report ?? run.sources.native ?? run.sources.log ?? null)
    : null;
  const diagnosisName = diagnosisTarget?.name ?? "";
  const diagnosisKind = diagnosisTarget?.kind;
  const runExitCode = run?.exitCode ?? null;

  useEffect(() => {
    setDiagnosis(null);

    if (!diagnosisName || !diagnosisKind || !versionPath) {
      setAnalyzing(false);
      return;
    }

    let cancelled = false;
    setAnalyzing(true);

    void api.logs
      .analyze(
        versionPath,
        diagnosisName,
        diagnosisKind,
        runExitCode ?? undefined,
      )
      .then((result) => {
        if (!cancelled) setDiagnosis(result);
      })
      .catch(ignoreFailure)
      .finally(() => {
        if (!cancelled) setAnalyzing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [diagnosisName, diagnosisKind, runExitCode, versionPath]);

  const liveStartTime =
    liveConsole?.status === "running" ? liveConsole.startTime : null;

  useEffect(() => {
    if (liveStartTime === null) {
      setElapsed("");
      return;
    }

    setElapsed(elapsedLabel(liveStartTime));
    const timer = setInterval(
      () => setElapsed(elapsedLabel(liveStartTime)),
      1000,
    );
    return () => clearInterval(timer);
  }, [liveStartTime]);

  const entries = useMemo<LogEntry[]>(() => {
    if (sourceId === "console") {
      if (!liveConsole) return [];
      return collapseRepeats(
        mergeEntryLists(
          liveConsole.messages.map((message) =>
            parseLogText(
              message.message,
              message.type === "error" ? "error" : "info",
            ),
          ),
        ),
      );
    }
    return collapseRepeats(parseLogText(content.text));
  }, [sourceId, liveConsole, content.text]);

  const lang = (i18n.resolvedLanguage ||
    i18n.language ||
    "en") as keyof CrashRuleMessages;

  const problem = useMemo(() => firstProblem(entries), [entries]);
  const analysis = diagnosis?.analysis ?? null;
  const evidence = diagnosis?.signature || problem?.text || "";

  const exitInfo = run ? describeExitCode(run.exitCode) : null;

  const tone: CrashTone | null = useMemo(() => {
    if (!run) return null;
    if (!run.crashed) return null;
    return analysis ? "crash" : "unknown";
  }, [run, analysis]);

  const reportPath = useMemo(() => {
    if (!run?.sources.report || !versionPath) return null;
    return api.path.join(versionPath, "crash-reports", run.sources.report.name);
  }, [run, versionPath]);

  const openAi = useCallback(() => {
    if (!run || !versionPath) return;
    countFeature("crash.ai");

    const instance = run.instance ?? 0;
    const key = aiCrashKey(versionName, instance);

    setAiCrashes((prev) => ({
      ...prev,
      [key]: {
        crash: {
          versionName,
          instance,
          versionPath,
          exitCode: run.exitCode ?? 1,
        },
        analysis: prev[key]?.analysis ?? null,
        time: Date.now(),
      },
    }));
    setAiCrashOpenKey(key);
  }, [run, versionName, versionPath, setAiCrashes, setAiCrashOpenKey]);

  const copyLog = useCallback(async () => {
    const text = visibleLogText(entries);
    if (!text) return;
    countFeature("logs.copy");
    await copyWithFeedback(
      redactNickname(redactSecrets(text), account?.nickname),
    );
  }, [entries, account?.nickname]);

  const openFolder = useCallback(() => {
    if (!versionPath) return;
    void api.shell.openPath(api.path.join(versionPath, "logs"));
  }, [versionPath]);

  const selectRun = useCallback((key: string) => {
    setSelectedKey(key);
    setFollow(true);
  }, []);

  const stopGame = useCallback(async () => {
    if (!liveConsole) return;
    try {
      await api.game.closeGame(liveConsole.versionName, liveConsole.instance);
    } catch (error) {
      showFailureToast(t("logs.stopFailed"), error, {
        channels: ["game:closeGame"],
      });
    }
  }, [liveConsole, t]);

  const anyRunning = useMemo(
    () =>
      consoles.consoles.some(
        (entry) =>
          entry.versionName === versionName && entry.status === "running",
      ),
    [consoles.consoles, versionName],
  );

  const relaunchServer = run?.server ?? null;

  const relaunch = useCallback(() => {
    if (!runGame || !version) return;
    void runGame({
      version,
      quick: relaunchServer ? { multiplayer: relaunchServer } : undefined,
    });
  }, [runGame, version, relaunchServer]);

  if (!version) return null;

  if (!loading && runs.length === 0) {
    return (
      <Empty className="h-full border border-dashed border-border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ScrollText />
          </EmptyMedia>
          <EmptyTitle>{t("logs.emptyTitle")}</EmptyTitle>
          <EmptyDescription>{t("logs.emptyHint")}</EmptyDescription>
        </EmptyHeader>
        {runGame && !anyRunning && (
          <Button variant="outline" size="sm" onClick={relaunch}>
            <Play className="size-3.5" />
            {t("nav.play")}
          </Button>
        )}
      </Empty>
    );
  }

  const isLive = run?.kind === "live" && run.status === "running";

  return (
    <div className="grid h-full min-h-0 grid-cols-[13.5rem_minmax(0,1fr)] gap-3">
      <aside className="flex min-h-0 flex-col gap-1.5 rounded-xl border border-border bg-card p-2">
        <div className="flex shrink-0 items-center justify-between gap-2 pl-1">
          <span className="text-2xs font-medium tracking-wide text-muted-foreground uppercase">
            {t("logs.runs")}
          </span>
          <Hint content={t("logs.refresh")}>
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-6 text-faint"
              aria-label={t("logs.refresh")}
              onClick={reload}
            >
              <RefreshCw className="size-3.5" />
            </Button>
          </Hint>
        </div>

        <RunRail
          runs={runs}
          selected={run?.key ?? null}
          elapsed={elapsed}
          onSelect={selectRun}
        />

        <Button
          variant="ghost"
          size="sm"
          className="mt-auto shrink-0 justify-start text-muted-foreground bg-transparent"
          onClick={openFolder}
        >
          <FolderOpen className="size-3.5" />
          {t("logs.openFolder")}
        </Button>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-col gap-2.5">
        {run && tone && (
          <CrashCard
            tone={tone}
            title={
              analysis
                ? analysis.messages[lang] || analysis.messages.en
                : analyzing
                  ? t("logs.analyzing")
                  : t("logs.unknownCrash")
            }
            hint={
              analysis || analyzing
                ? undefined
                : evidence || t("logs.unknownCrashHint")
            }
            exit={
              exitInfo && run.exitCode !== null
                ? { code: run.exitCode, info: exitInfo }
                : null
            }
            culprits={analysis?.culprits ?? []}
            fixes={
              <CrashFixes
                versionName={versionName}
                ruleId={analysis?.ruleId ?? null}
                culprits={analysis?.culprits ?? []}
              />
            }
            actions={
              <>
                {reportPath && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void api.shell.openPath(reportPath)}
                  >
                    <FileText className="size-3.5" />
                    {t("crash.openReport")}
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={openAi}>
                  <Sparkles className="size-3.5" />
                  {t("aiCrash.analyzeAction")}
                </Button>
                {runGame && !anyRunning && (
                  <Hint
                    content={
                      relaunchServer
                        ? t("logs.relaunchServerHint", {
                            server: relaunchServer,
                          })
                        : t("logs.relaunchHint")
                    }
                  >
                    <Button size="sm" variant="secondary" onClick={relaunch}>
                      <Play className="size-3.5" />
                      {t("logs.relaunch")}
                    </Button>
                  </Hint>
                )}
                {version && version.version.loader?.name !== "vanilla" && (
                  <Hint content={t("bisect.entry.crash")}>
                    <Button
                      size="icon-sm"
                      variant="outline"
                      aria-label={t("bisect.entry.crash")}
                      onClick={() =>
                        navigate({
                          name: "instance",
                          id: instanceKey(version),
                          tab: "bisect",
                        })
                      }
                    >
                      <SquareSplitHorizontal className="size-3.5" />
                    </Button>
                  </Hint>
                )}
                <Hint content={t("supportReport.openAction")}>
                  <Button
                    size="icon-sm"
                    variant="outline"
                    aria-label={t("supportReport.openAction")}
                    onClick={() => openSupportReport("crash", versionName)}
                  >
                    <LifeBuoy className="size-3.5" />
                  </Button>
                </Hint>
              </>
            }
          />
        )}

        <LogViewer
          entries={entries}
          loading={loading || loadingText}
          truncated={content.truncated}
          sources={sources}
          sourceId={sourceId}
          onSourceChange={setSourceId}
          follow={follow}
          onFollowChange={isLive ? setFollow : null}
          startAtEnd={sourceId !== "report" && sourceId !== "native"}
          emptyTitle={
            content.failed
              ? t("logs.readFailedTitle", { name: sourceName })
              : run && !hasSources(run) && run.kind !== "live"
                ? t("logs.noFileTitle")
                : t("logs.noLinesTitle")
          }
          emptyHint={
            content.failed
              ? t("logs.readFailedHint")
              : run && !hasSources(run) && run.kind !== "live"
                ? t("logs.noFileHint")
                : t("logs.noLinesHint")
          }
          emptyAction={
            content.failed ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setReadNonce((value) => value + 1)}
                >
                  <RefreshCw className="size-3.5" />
                  {t("common.retry")}
                </Button>
                <Button size="sm" variant="ghost" onClick={openFolder}>
                  <FolderOpen className="size-3.5" />
                  {t("logs.openFolder")}
                </Button>
              </div>
            ) : null
          }
          actions={
            <>
              {isLive && (
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-8 shrink-0"
                  onClick={() => void stopGame()}
                >
                  <Square className="size-3.5" />
                  {t("logs.stop")}
                </Button>
              )}

              <DropdownMenu>
                <Hint content={t("logs.more")}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      className="size-8 shrink-0"
                      aria-label={t("logs.more")}
                    >
                      <MoreHorizontal className="size-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                </Hint>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    disabled={entries.length === 0}
                    onSelect={() => void copyLog()}
                  >
                    <Copy className="size-3.5" />
                    {t("logs.copyLog")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => openSupportReport("logs", versionName)}
                  >
                    <LifeBuoy className="size-3.5" />
                    {t("supportReport.openAction")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          }
        />
      </section>
    </div>
  );
}
