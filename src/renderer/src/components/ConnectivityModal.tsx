import { useEffect, useRef, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  ArrowRightLeft,
  ClipboardCopy,
  ExternalLink,
  RefreshCw,
} from "@/components/icons";

import { Button } from "@/components/ui/button";
import type { DownloadSource } from "@/types/Settings";
import { isMotionReduced } from "@/lib/motionPreference";
import { Hint } from "@renderer/components/Hint";
import { STATUS_URL } from "@/shared/config";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ConnectivityCheckPlanEntry } from "@/types/Connectivity";
import { settingsAtom } from "@renderer/stores/atoms";
import {
  getDownloadVerdict,
  switchSourceTargets,
} from "@renderer/utilities/connectivityVerdict";
import { useSettingsWriter } from "@renderer/features/settings/useSettingsWriter";
import { countFeature } from "@renderer/features/usage/usage";
import {
  applyConnectivityEvent,
  buildConnectivityReport,
  connectivityOutcome,
  connectivityTone,
  finishConnectivity,
  groupConnectivity,
  linkResults,
  nameChecks,
  type ConnectivityLinks,
} from "@renderer/features/install/connectivityModel";
import { REACH_MS, RETURN_MS } from "@renderer/features/install/linkFlight";
import { LinkScene, TONE_TEXT } from "@renderer/features/install/LinkScene";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { showFailureToast } from "@renderer/utilities/failures";

const api = window.api;

const SCENE_READY_MS = 150;

const moment = (ms: number) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, isMotionReduced() ? 0 : ms);
  });

export function ConnectivityModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const settings = useAtomValue(settingsAtom);
  const { commit } = useSettingsWriter();
  const [links, setLinks] = useState<ConnectivityLinks>({});
  const [plan, setPlan] = useState<ConnectivityCheckPlanEntry[]>([]);
  const [isTesting, setTesting] = useState(true);
  const runRef = useRef(0);

  const runTest = async () => {
    const run = runRef.current + 1;
    runRef.current = run;

    setTesting(true);
    setLinks({});

    try {
      await moment(SCENE_READY_MS);
      if (runRef.current !== run) return;

      const final = await api.connectivity.test();
      if (runRef.current !== run) return;
      setLinks((current) => finishConnectivity(current, final, Date.now()));
      await moment(REACH_MS + RETURN_MS);
    } finally {
      if (runRef.current === run) setTesting(false);
    }
  };

  useEffect(() => {
    return api.connectivity.onEvent((event) => {
      setLinks((current) => applyConnectivityEvent(current, event));
    });
  }, []);

  useEffect(() => {
    let active = true;
    void api.connectivity.plan().then((entries) => {
      if (active) setPlan(entries);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void runTest();
    return () => {
      runRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const results = linkResults(links);
  const verdict = getDownloadVerdict(results, settings.downloadSource);
  const outcome = connectivityOutcome(results);
  const tone = connectivityTone(outcome, verdict);
  const switchTargets = isTesting ? [] : switchSourceTargets(verdict);
  const views = groupConnectivity(results, plan);

  const headline = isTesting
    ? t("settings.connectivity.running")
    : outcome === "empty"
      ? t("settings.connectivity.noResults")
      : t(`settings.connectivity.outcome.${outcome}`, {
          names: nameChecks(results.filter((result) => !result.ok)),
        });

  const waiting = nameChecks(plan.filter((entry) => !links[entry.id]?.result));
  const downloads = t(`settings.connectivity.downloads.${verdict.messageKey}`);
  const details = isTesting
    ? waiting && t("settings.connectivity.waiting", { names: waiting })
    : outcome === "empty"
      ? ""
      : outcome === "offline"
        ? t("settings.connectivity.advice.offline")
        : outcome === "partial" && verdict.downloadsOk
          ? `${downloads}. ${t("settings.connectivity.advice.partial")}`
          : downloads;

  const copyReport = async () => {
    await copyWithFeedback(
      buildConnectivityReport(results, settings.downloadSource),
    );
  };

  const switchSource = async (next: DownloadSource) => {
    countFeature("connectivity.switchSource");
    await commit({ downloadSource: next });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        framed
        className="sm:max-w-5xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (event.currentTarget instanceof HTMLElement)
            event.currentTarget.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("settings.connectivity.heading")}</DialogTitle>
          <DialogDescription>
            {t("settings.connectivity.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="surface-lit mx-5 mb-3 flex h-17 shrink-0 items-center gap-4 rounded-xl bg-surface-2 px-4">
          <div role="status" className="min-w-0 flex-1">
            <Hint content={headline} variant="text" truncatedOnly>
              <p
                className={`truncate text-sm font-semibold ${
                  isTesting ? "text-foreground" : TONE_TEXT[tone]
                }`}
              >
                {headline}
              </p>
            </Hint>
            <Hint content={details} variant="text" truncatedOnly>
              <p className="line-clamp-2 min-h-4 text-xs text-muted-foreground">
                {details}
              </p>
            </Hint>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs text-faint">{t("settings.downloadSource")}</p>
            <p className="text-sm font-medium">
              {t(`settings.downloadSourceOptions.${settings.downloadSource}`)}
            </p>
          </div>
          {switchTargets.length > 0 && (
            <div className="flex shrink-0 items-center gap-1.5">
              {switchTargets.map((target) => (
                <Button
                  key={target}
                  variant="outline"
                  size="sm"
                  onClick={() => void switchSource(target)}
                >
                  <ArrowRightLeft className="size-3.5" />
                  {t("settings.connectivity.switchTo", {
                    source: t(`settings.downloadSourceOptions.${target}`),
                  })}
                </Button>
              ))}
            </div>
          )}
        </div>

        <DialogBody className="-mb-4 pb-4">
          <LinkScene
            views={views}
            links={links}
            isTesting={isTesting}
            outcome={outcome}
            tone={tone}
          />
        </DialogBody>

        <DialogFooter>
          <Button
            variant="ghost"
            className="sm:mr-auto"
            onClick={() =>
              void api.shell.openExternal(STATUS_URL).catch((error) =>
                showFailureToast(t("settings.about.openLinkFailed"), error, {
                  channels: ["shell:openExternal"],
                }),
              )
            }
          >
            <ExternalLink />
            {t("settings.connectivity.statusPage")}
          </Button>
          <Button
            variant="outline"
            disabled={isTesting || results.length === 0}
            onClick={() => void copyReport()}
          >
            <ClipboardCopy />
            {t("common.copy")}
          </Button>
          <Button disabled={isTesting} onClick={() => void runTest()}>
            <RefreshCw />
            {t("settings.connectivity.run")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
