import { useCallback, useEffect, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  ChevronRight,
  Copy,
  FolderOpen,
  LifeBuoy,
  TriangleAlert,
  MessageSquareReply,
  History,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type {
  JournalStatus,
  SupportReportHistoryItem,
} from "@/types/Journal";
import type { TSettings } from "@/types/Settings";
import { errorLogAtom } from "@renderer/stores/atoms";
import {
  formatReportBytes,
  openSupportReport,
  supportDialogAtom,
  supportRepliesAtom,
} from "@renderer/features/support/supportReport";
import { openErrorLog } from "@renderer/features/logs/openErrorLog";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { showFailureToast } from "@renderer/utilities/failures";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { Hint } from "@renderer/components/Hint";
import { formatRelative } from "@renderer/utilities/date";
import { SettingRow, SettingsGroup } from "./SettingsPrimitives";
import type { SettingsEntryId } from "./catalog";

const api = window.api;

const VERBOSE_MINUTES = 24 * 60;
const HISTORY_SHOWN = 5;

export function SupportSection({
  settings,
  visible,
  query,
  commit,
  isChanged,
  reset,
}: {
  settings: TSettings;
  visible: (id: SettingsEntryId) => boolean;
  query: string;
  commit: (patch: Partial<TSettings>) => void;
  isChanged: (id: SettingsEntryId) => boolean;
  reset: (id: SettingsEntryId) => void;
}) {
  const { t, i18n } = useTranslation();
  const errorLog = useAtomValue(errorLogAtom);
  const dialogRequest = useAtomValue(supportDialogAtom);
  const replies = useAtomValue(supportRepliesAtom);

  const [status, setStatus] = useState<JournalStatus | null>(null);
  const [history, setHistory] = useState<SupportReportHistoryItem[]>([]);
  const [isToggling, setToggling] = useState(false);

  const refresh = useCallback(() => {
    void api.journal.status().then(setStatus).catch(ignoreFailure);
    void api.support.history().then(setHistory).catch(ignoreFailure);
  }, []);

  useEffect(() => {
    if (!dialogRequest) refresh();
  }, [dialogRequest, refresh]);

  const verboseUntil = status?.verboseUntil ?? null;

  const toggleVerbose = async (enabled: boolean) => {
    setToggling(true);
    try {
      await api.journal.setVerbose(enabled ? VERBOSE_MINUTES : null);
    } catch (error) {
      showFailureToast(t("settings.saveFailed"), error, {
        channels: ["journal:setVerbose"],
      });
    } finally {
      setToggling(false);
      refresh();
    }
  };

  const latestError = errorLog[0]?.time;
  const verboseTime = verboseUntil
    ? new Date(verboseUntil).toLocaleString(i18n.language, {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <>
      {(visible("supportReport") ||
        visible("errorLog") ||
        visible("verboseJournal") ||
        visible("devMode")) && (
        <SettingsGroup icon={LifeBuoy} title={t("settings.sections.support")}>
          {visible("supportReport") && (
            <SettingRow
              entry="supportReport"
              title={t("settings.supportSection.send")}
              hint={t("settings.supportSection.sendDescription")}
              query={query}
              control={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openSupportReport("settings")}
                >
                  <LifeBuoy className="size-3.5" />
                  {t("settings.supportSection.sendAction")}
                </Button>
              }
            />
          )}
          {visible("errorLog") && (
            <SettingRow
              entry="errorLog"
              title={t("errorLog.title")}
              query={query}
              control={
                <span className="flex items-center gap-3">
                  {latestError && (
                    <span className="text-xs text-muted-foreground">
                      {t("settings.supportSection.errorLogCount", {
                        n: errorLog.length,
                        time: formatRelative(new Date(latestError)),
                      })}
                    </span>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => openErrorLog()}>
                    {latestError && <TriangleAlert className="text-destructive" />}
                    {t("settings.about.openLink")}
                    <ChevronRight className="text-faint" />
                  </Button>
                </span>
              }
            />
          )}
          {visible("verboseJournal") && (
            <SettingRow
              entry="verboseJournal"
              htmlFor="settings-verbose-journal"
              title={t("settings.supportSection.verbose")}
              hint={t("settings.supportSection.verboseDescription")}
              query={query}
              control={
                <span className="flex items-center gap-3">
                  {verboseTime && (
                    <span className="text-xs text-info">
                      {t("settings.supportSection.verboseUntil", {
                        time: verboseTime,
                      })}
                    </span>
                  )}
                  <Switch
                    id="settings-verbose-journal"
                    checked={verboseUntil !== null}
                    disabled={isToggling || !status}
                    onCheckedChange={(value) => void toggleVerbose(value)}
                  />
                </span>
              }
            />
          )}
          {visible("verboseJournal") && (
            <SettingRow
              entry="verboseJournal"
              title={t("settings.supportSection.folder")}
              query={query}
              control={
                <span className="flex items-center gap-3">
                  {status && (
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {t("settings.supportSection.folderDescription", {
                        size: formatReportBytes(status.sizeBytes),
                        files: status.files,
                      })}
                    </span>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!status?.dir}
                    onClick={() => void api.journal.openFolder()}
                  >
                    <FolderOpen className="size-3.5" />
                    {t("settings.about.openLink")}
                  </Button>
                </span>
              }
            />
          )}
          {visible("devMode") && (
            <SettingRow
              entry="devMode"
              htmlFor="settings-dev-mode"
              title={t("settings.devMode")}
              hint={t("settings.devModeDescription")}
              query={query}
              changed={isChanged("devMode")}
              onReset={() => reset("devMode")}
              control={
                <Switch
                  id="settings-dev-mode"
                  checked={settings.devMode}
                  onCheckedChange={(value) => commit({ devMode: value })}
                />
              }
            />
          )}
        </SettingsGroup>
      )}

      {visible("supportReport") && replies && replies.length > 0 && (
        <SettingsGroup
          icon={MessageSquareReply}
          entry="supportReport"
          title={t("settings.supportSection.repliesTitle")}
        >
          {replies.slice(0, HISTORY_SHOWN).map((item) => (
            <div key={item.code} className="grid min-w-0 gap-1.5 px-4 py-3">
              <ReportLine
                code={item.code}
                meta={[formatRelative(new Date(item.repliedAt)), item.instanceName]
                  .filter(Boolean)
                  .join(" · ")}
              />
              <p className="max-h-40 overflow-y-auto text-sm leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
                {item.reply}
              </p>
            </div>
          ))}
        </SettingsGroup>
      )}

      {visible("supportReport") && history.length > 0 && (
        <SettingsGroup
          icon={History}
          entry="supportReport"
          title={t("settings.supportSection.historyTitle")}
        >
          {history.slice(0, HISTORY_SHOWN).map((item) => (
            <div key={item.code} className="flex h-10 min-w-0 items-center gap-3 px-4">
              <ReportLine
                code={item.code}
                meta={[formatRelative(new Date(item.createdAt)), item.versionName]
                  .filter(Boolean)
                  .join(" · ")}
              />
              <Hint content={t("common.copy")}>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0 text-faint"
                  aria-label={t("common.copy")}
                  onClick={() => void copyWithFeedback(item.code)}
                >
                  <Copy className="size-3.5" />
                </Button>
              </Hint>
            </div>
          ))}
        </SettingsGroup>
      )}
    </>
  );
}

function ReportLine({ code, meta }: { code: string; meta: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <span className="shrink-0 font-mono text-sm text-foreground">{code}</span>
      <Hint content={meta} variant="text" truncatedOnly>
        <span className="min-w-0 flex-1 truncate text-xs text-faint">{meta}</span>
      </Hint>
    </div>
  );
}
