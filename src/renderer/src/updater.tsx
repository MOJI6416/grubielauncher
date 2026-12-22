import "./assets/main.css";

import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import { useTranslation } from "react-i18next";
import { Loader2 } from "@/components/icons";

import icon from "./assets/icon.png";
import { changeAppLanguage } from "./i18n";
import { Progress } from "@/components/ui/progress";
import { installMotionPreference } from "@/lib/motionPreference";
import { Hint, HintProvider } from "./components/Hint";
import { applyWindowAppearance } from "./features/theme/windowAppearance";
import { formatBytes } from "./utilities/file";
import { describeUpdateError } from "./features/appUpdate/updateError";
import type { ClipName } from "./features/grubie/engine/clips";
import { WindowGrubie } from "./features/grubie/WindowGrubie";

const api = window.api;

type UpdaterStatus =
  | "checking"
  | "available"
  | "downloading"
  | "downloaded"
  | "not-available"
  | "error";

interface UpdaterProgress {
  percent: number;
  bytesPerSecond: number;
  transferred: number;
  total: number;
}

const UPDATER_MOOD: Record<UpdaterStatus, ClipName> = {
  checking: "search",
  available: "carry",
  downloading: "carry",
  downloaded: "idle",
  "not-available": "idle",
  error: "broken",
};

const emptyProgress: UpdaterProgress = {
  percent: 0,
  bytesPerSecond: 0,
  transferred: 0,
  total: 0,
};

function finiteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

const App = () => {
  const [status, setStatus] = useState<UpdaterStatus>("checking");
  const [version, setVersion] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [progress, setProgress] = useState<UpdaterProgress>(emptyProgress);
  const [mascot, setMascot] = useState<boolean | null>(null);
  const realEventRef = useRef(false);

  const { t } = useTranslation();

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";

    return () => {
      document.documentElement.style.background = "";
      document.body.style.background = "";
    };
  }, []);

  useEffect(() => {
    void applyWindowAppearance().then((appearance) => {
      setMascot(appearance?.mascot ?? false);
      if (appearance) void changeAppLanguage(appearance.lang);
    });
  }, []);

  useEffect(() => {
    const unsubscribeStatus = api.events.updater.onStatus((payload) => {
      realEventRef.current = true;
      setStatus(payload.status);
      setVersion(payload.version || "");
      setErrorMessage(payload.message || "");
    });

    const unsubscribeProgress = api.events.updater.onDownloadProgress((p) => {
      realEventRef.current = true;
      setProgress({
        percent: finiteNumber(p.percent),
        bytesPerSecond: finiteNumber(p.bytesPerSecond),
        transferred: finiteNumber(p.transferred),
        total: finiteNumber(p.total),
      });
      setStatus("downloading");
    });

    return () => {
      unsubscribeStatus();
      unsubscribeProgress();
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;

    const startTimer = window.setTimeout(() => {
      if (realEventRef.current) return;
      setStatus("downloading");
    }, 700);

    const progressTimer = window.setInterval(() => {
      if (realEventRef.current) return;
      setProgress((current) => {
        const nextPercent = current.percent >= 100 ? 0 : current.percent + 2.5;

        return {
          percent: nextPercent,
          bytesPerSecond: 0,
          transferred: nextPercent,
          total: 100,
        };
      });
    }, 180);

    return () => {
      window.clearTimeout(startTimer);
      window.clearInterval(progressTimer);
    };
  }, []);

  const percent = Math.max(0, Math.min(100, progress.percent));
  const sizes = [0, 1, 2, 3, 4].map((index) => t(`sizes.${index}`));
  const bytes = (value: number) => formatBytes(value, sizes, 1);

  const detail = (() => {
    if (status === "error") {
      return describeUpdateError(errorMessage, t, { short: true });
    }
    if (status === "checking") return t("updater.preparing");
    const percentText = t("updater.percent", { percent: percent.toFixed(0) });
    if (status !== "downloading" || progress.total <= 0) return percentText;
    return [
      t("updater.progressBytes", {
        done: bytes(progress.transferred),
        total: bytes(progress.total),
      }),
      progress.bytesPerSecond > 0
        ? t("updater.speed", { speed: bytes(progress.bytesPerSecond) })
        : null,
      percentText,
    ]
      .filter(Boolean)
      .join(" · ");
  })();

  const title = (() => {
    switch (status) {
      case "available":
        return version
          ? t("updater.availableDescriptionWithVersion", { version })
          : t("updater.availableTitle");
      case "downloading":
        return t("updater.downloading");
      case "downloaded":
        return t("updater.downloadedTitle");
      case "not-available":
        return t("updater.readyTitle");
      case "error":
        return t("updater.errorTitle");
      default:
        return t("updater.checking");
    }
  })();

  return (
    <div className="flex h-screen items-center justify-center text-foreground">
      <div className="h-full w-full rounded-xl border border-border bg-card p-5 text-center">
        <div className="flex h-12 items-end justify-center">
          {mascot === true && (
            <WindowGrubie
              size={1}
              mood={UPDATER_MOOD[status]}
              reaction={status === "downloaded" ? "cheer" : null}
              progress={percent / 100}
            />
          )}
          {mascot === false && (
            <img
              width={48}
              height={48}
              src={icon}
              draggable={false}
              alt="Grubie Launcher"
              className="size-12 rounded-xl"
            />
          )}
        </div>

        <div className="mt-4 flex min-h-10 items-center justify-center gap-2">
          {status === "checking" && (
            <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
          )}
          <Hint content={title} variant="text" truncatedOnly>
            <p className="line-clamp-2 text-sm font-medium leading-5">
              {title}
            </p>
          </Hint>
        </div>

        <div className="mt-4 space-y-2">
          <Progress
            value={status === "checking" ? 100 : percent}
            className={status === "checking" ? "progress-sweep" : undefined}
          />
          <Hint content={detail} variant="text" truncatedOnly>
            <p className="line-clamp-2 text-xs text-muted-foreground tabular-nums">
              {detail}
            </p>
          </Hint>
        </div>
      </div>
    </div>
  );
};

installMotionPreference();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <HintProvider>
      <App />
    </HintProvider>
  </React.StrictMode>,
);
