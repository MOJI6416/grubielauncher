import { Suspense, useEffect } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { LazyDialogFallback } from "@renderer/components/LazyDialogFallback";
import {
  aiCrashKey,
  aiCrashOpenKeyAtom,
  aiCrashesAtom,
  crashAnalysesAtom,
} from "@renderer/stores/atoms";
import { recordError } from "@renderer/utilities/errorToast";
import { lazyWithPreload } from "@renderer/utilities/lazyPreload";
import { playSound } from "@renderer/utilities/sounds";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import { splitFirstSentence, toast } from "@renderer/utilities/toast";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

const LazyAiCrashAnalysis = lazyWithPreload(() =>
  import("@renderer/components/Modals/AiCrashAnalysis").then((module) => ({
    default: module.AiCrashAnalysis,
  })),
);

export function CrashHost() {
  const { t, i18n } = useTranslation();
  const tRef = useLatestRef(t);
  const setCrashAnalyses = useSetAtom(crashAnalysesAtom);
  const setAiCrashes = useSetAtom(aiCrashesAtom);
  const aiCrashes = useAtomValue(aiCrashesAtom);
  const [openKey, setOpenKey] = useAtom(aiCrashOpenKeyAtom);

  useEffect(() => {
    const unsubscribeAnalysis = api.events.onCrashAnalysis(
      (versionName, instance, analysis) => {
        const lang = (i18n.resolvedLanguage ||
          i18n.language ||
          "en") as keyof typeof analysis.messages;
        const message = analysis.messages[lang] || analysis.messages.en;
        const details = [
          message,
          analysis.culprits.length > 0
            ? `${tRef.current("crash.culprits")}: ${analysis.culprits.join(", ")}`
            : "",
        ]
          .filter(Boolean)
          .join("\n");

        const title = tRef.current("crash.title");
        recordError(`${title}: ${versionName}`, details);

        setCrashAnalyses((prev) => ({
          ...prev,
          [aiCrashKey(versionName, instance)]: {
            analysis,
            time: Date.now(),
          },
        }));

        const { head, tail } = splitFirstSentence(message);
        playSound("error");
        toast.error(title, {
          subject: versionName,
          description: head,
          details: [
            tail,
            analysis.culprits.length > 0
              ? `${tRef.current("crash.culprits")}: ${analysis.culprits.join(", ")}`
              : "",
          ]
            .filter(Boolean)
            .join("\n"),
          ...(analysis.reportPath
            ? {
                action: {
                  label: tRef.current("crash.openReport"),
                  onClick: () => {
                    void api.shell.openPath(analysis.reportPath!);
                  },
                },
              }
            : {}),
        });
      },
    );

    const unsubscribeUnresolved = api.events.onCrashUnresolved((payload) => {
      const title = tRef.current("crash.title");
      const details = tRef.current("aiCrash.unresolvedDetails");
      const key = aiCrashKey(payload.versionName, payload.instance);

      setAiCrashes((prev) => ({
        ...prev,
        [key]: { crash: payload, analysis: null, time: Date.now() },
      }));

      recordError(`${title}: ${payload.versionName}`, details, key);

      playSound("error");
      toast.error(title, {
        subject: payload.versionName,
        description: details,
        duration: 30000,
        action: {
          label: tRef.current("aiCrash.analyzeAction"),
          onClick: () => {
            countFeature("crash.ai");
            setOpenKey(key);
          },
        },
      });
    });

    return () => {
      unsubscribeAnalysis();
      unsubscribeUnresolved();
    };
  }, [i18n, setAiCrashes, setCrashAnalyses, setOpenKey, tRef]);

  if (!openKey || !aiCrashes[openKey]) return null;

  return (
    <Suspense fallback={<LazyDialogFallback variant="form" />}>
      <LazyAiCrashAnalysis
        key={aiCrashes[openKey].time}
        crashKey={openKey}
        onClose={() => setOpenKey(null)}
      />
    </Suspense>
  );
}
