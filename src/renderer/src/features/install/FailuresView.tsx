import { useEffect, useState } from "react";
import { useAtom, useAtomValue, useSetAtom, useStore } from "jotai";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  ClipboardCopy,
  Loader2,
  RotateCw,
  Wifi,
} from "@/components/icons";
import { DownloaderFailuresInfo } from "@/types/Downloader";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";
import {
  describeFailure,
  showFailureToast,
} from "@renderer/utilities/failures";
import {
  accountAtom,
  settingsAtom,
  versionsAtom,
} from "@renderer/stores/atoms";
import {
  buildFailureReport,
  countRetryable,
  groupFailures,
} from "./failureGroups";
import {
  installFailuresAtom,
  installFailuresSeenAtom,
  openConnectivityCheck,
  taskCenterViewAtom,
  viewedFailuresAtom,
} from "./installUi";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { useLoadOnScroll } from "@renderer/utilities/useLoadOnScroll";

const FILES_PREVIEW = 4;
const FILES_PAGE = 40;

export function FailuresView({ info }: { info: DownloaderFailuresInfo }) {
  const store = useStore();
  const setView = useSetAtom(taskCenterViewAtom);
  const setFailures = useSetAtom(installFailuresAtom);
  const setFailuresSeen = useSetAtom(installFailuresSeenAtom);
  const [viewed, setViewed] = useAtom(viewedFailuresAtom);
  const versions = useAtomValue(versionsAtom);
  const account = useAtomValue(accountAtom);
  const settings = useAtomValue(settingsAtom);
  const [isRetrying, setRetrying] = useState(false);
  const [fileLimit, setFileLimit] = useState(FILES_PREVIEW);
  const { t } = useTranslation();

  const isCurrent = viewed === null;
  useEffect(() => {
    if (isCurrent) setFailuresSeen(true);
  }, [isCurrent, setFailuresSeen]);

  const groups = groupFailures(info.failures);
  const largestGroup = groups.reduce(
    (largest, group) => Math.max(largest, group.items.length),
    0,
  );
  const setFilesScroller = useLoadOnScroll(
    fileLimit < largestGroup,
    () => setFileLimit((limit) => limit + FILES_PAGE),
    fileLimit,
  );
  const retryable = countRetryable(groups);
  const target = info.versionName
    ? (versions.find((item) => item.version.name === info.versionName) ?? null)
    : null;
  const canRetry = Boolean(target && account && retryable > 0);
  const retryHint =
    retryable === 0
      ? t("downloadFailures.notRetryable")
      : target && account
        ? undefined
        : t("downloadFailures.retryNoInstance");

  const retry = async () => {
    if (!target || !account) return;

    setRetrying(true);
    try {
      await target.install(account, settings);
      setViewed(null);

      if (store.get(installFailuresAtom)) {
        setFailuresSeen(true);
        return;
      }

      setFailures(null);
      setFailuresSeen(true);
      setView("tasks");
    } catch (error) {
      showFailureToast(t("versions.installError"), error);
    } finally {
      setRetrying(false);
    }
  };

  const copyReport = async () => {
    await copyWithFeedback(buildFailureReport(info, groups));
  };

  return (
    <div className="flex max-h-[35rem] flex-col">
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-2 pr-3.5">
        <Hint content={t("shell.back")}>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t("shell.back")}
            onClick={() => {
              setViewed(null);
              setView("tasks");
            }}
          >
            <ArrowLeft />
          </Button>
        </Hint>
        <Hint
          content={t("downloadFailures.title")}
          variant="text"
          truncatedOnly
        >
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
            {t("downloadFailures.title")}
          </span>
        </Hint>
        <span className="shrink-0 text-xs tabular-nums text-destructive">
          {info.failedItems}
        </span>
      </header>

      <p className="flex h-8 shrink-0 min-w-0 items-center gap-1.5 border-b border-border px-3.5 text-xs text-muted-foreground">
        {info.versionName && (
          <>
            <Hint content={info.versionName} variant="text" truncatedOnly>
              <span className="max-w-40 shrink truncate font-medium text-foreground">
                {info.versionName}
              </span>
            </Hint>
            <span aria-hidden>·</span>
          </>
        )}
        <Hint
          content={t("downloadFailures.summary", {
            completed: info.completedItems,
            count: info.totalItems,
          })}
          variant="text"
          truncatedOnly
        >
          <span className="min-w-0 truncate">
            {t("downloadFailures.summary", {
              completed: info.completedItems,
              count: info.totalItems,
            })}
          </span>
        </Hint>
      </p>

      <div
        ref={setFilesScroller}
        className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3"
      >
        <div className="flex flex-col gap-2">
          {groups.map((group) => {
            const described = describeFailure(group.info);
            const shown = group.items.slice(0, fileLimit);

            return (
              <article
                key={group.key}
                className="min-w-0 rounded-lg bg-surface-2 p-2.5"
              >
                <div className="flex min-w-0 items-start gap-2">
                  <span
                    className={`shrink-0 rounded-md px-1.5 font-mono text-xs leading-5 ${
                      group.retryable
                        ? "bg-surface-3 text-muted-foreground"
                        : "bg-destructive/15 text-destructive"
                    }`}
                  >
                    {group.code}
                  </span>
                  <span className="min-w-0 flex-1 text-xs leading-5 text-foreground">
                    {described.reason}
                  </span>
                  <span className="shrink-0 text-xs leading-5 tabular-nums text-faint">
                    ×{group.items.length}
                  </span>
                </div>

                {described.hint && (
                  <p className="mt-1 text-xs leading-4 text-muted-foreground">
                    {described.hint}
                  </p>
                )}

                <ul className="mt-1.5">
                  {shown.map((item, index) => (
                    <Hint
                      key={`${item.destination}-${index}`}
                      content={item.fileName}
                      variant="text"
                      truncatedOnly
                    >
                      <li className="truncate font-mono text-xs text-faint">
                        {item.fileName}
                      </li>
                    </Hint>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </div>

      <footer className="flex h-11 shrink-0 items-center gap-1 border-t border-border px-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={openConnectivityCheck}
        >
          <Wifi className="size-3.5" />
          {t("taskCenter.checkConnection")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ml-auto"
          onClick={() => void copyReport()}
        >
          <ClipboardCopy className="size-3.5" />
          {t("common.copy")}
        </Button>
        <Hint content={canRetry ? undefined : retryHint}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canRetry || isRetrying}
            onClick={() => void retry()}
          >
            {isRetrying ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RotateCw className="size-3.5" />
            )}
            {t("common.retry")}
          </Button>
        </Hint>
      </footer>
    </div>
  );
}
