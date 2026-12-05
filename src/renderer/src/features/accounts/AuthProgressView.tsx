import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Copy,
  ExternalLink,
  Loader2,
  TriangleAlert,
  X,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";
import { ProviderIcon, providerName } from "./ProviderMark";
import { formatClock } from "@renderer/utilities/duration";
import { OAUTH_WINDOW_MS, type AuthProgress } from "./useAccountsController";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";

export function AuthProgressView({
  progress,
  onCancel,
  onReopen,
  onRetry,
}: {
  progress: AuthProgress;
  onCancel: () => void;
  onReopen: () => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (progress.stage !== "waiting") return;

    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [progress.stage]);

  const msLeft = progress.startedAt + OAUTH_WINDOW_MS - now;
  const failed = progress.stage === "failed";
  const name = providerName(progress.provider, t);

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-4 overflow-y-auto px-6 text-center">
      <span
        className={`flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-3 ${
          failed ? "text-destructive" : "text-foreground"
        }`}
      >
        {failed ? (
          <TriangleAlert className="size-6" />
        ) : progress.stage === "exchanging" ? (
          <Loader2 className="size-6 animate-spin" />
        ) : (
          <ProviderIcon type={progress.provider} size={24} />
        )}
      </span>

      <div className="grid max-w-md gap-1">
        <h2 className="text-base font-semibold">
          {failed
            ? t("accounts.auth.failedTitle")
            : progress.stage === "exchanging"
              ? t("accounts.auth.exchanging")
              : t("accounts.auth.waitingTitle", { provider: name })}
        </h2>
        <p className="text-body text-muted-foreground">
          {failed
            ? t(`accounts.authError.${progress.reason ?? "unknown"}`)
            : progress.stage === "exchanging"
              ? t("accounts.auth.exchangingHint")
              : t("accounts.auth.waitingHint")}
        </p>
        {failed && (
          <p className="text-xs text-faint">
            {t(`accounts.authFix.${progress.reason ?? "unknown"}`)}
          </p>
        )}
      </div>

      {!failed && progress.stage === "waiting" && (
        <p className="text-xs tabular-nums text-faint">
          {t("accounts.oauthTimeLeft", { time: formatClock(msLeft) })}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button variant="ghost" onClick={onCancel}>
          <X />
          {t("common.cancel")}
        </Button>

        {failed ? (
          <Button onClick={onRetry}>
            <ProviderIcon type={progress.provider} size={16} />
            {t("accounts.auth.retry")}
          </Button>
        ) : (
          progress.stage === "waiting" && (
            <>
              <Hint content={t("accounts.auth.copyLink")}>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t("accounts.auth.copyLink")}
                  onClick={async () => {
                    await copyWithFeedback(progress.authUrl);
                  }}
                >
                  <Copy />
                </Button>
              </Hint>
              <Button variant="outline" onClick={onReopen}>
                <ExternalLink />
                {t("accounts.auth.reopen")}
              </Button>
            </>
          )
        )}
      </div>
    </div>
  );
}
