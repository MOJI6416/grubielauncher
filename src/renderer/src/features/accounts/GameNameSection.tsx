import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import {
  ExternalLink,
  PenLine,
  RotateCcw,
  UserRound,
} from "@/components/icons";
import type { ILocalAccount } from "@/types/Account";
import type {
  INicknameStatus,
  NicknameChangeError,
  NicknameChangeResult,
} from "@/types/Nickname";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { formatDate } from "@renderer/utilities/date";
import { withSessionNickname } from "@/shared/sessionNickname";
import { ChangeNicknameDialog } from "./ChangeNicknameDialog";
import {
  canChooseNickname,
  nicknameAccountId,
  providerProfileUrl,
} from "./gameName";
import { providerName } from "./ProviderMark";
import { accountAuthServer } from "./identity";
import type { AccountsController } from "./useAccountsController";

type ChangeSuccess = Extract<NicknameChangeResult, { ok: true }>;

const RESET_REASONS: Partial<Record<NicknameChangeError, string | null>> = {
  taken: "accounts.gameName.error.providerTaken",
  held: "accounts.gameName.error.providerTaken",
  launcher_only: "accounts.gameName.signInAgain",
  rate_limited: "accounts.gameName.tooManyAttempts",
  failed: null,
};

export function GameNameSection({
  account,
  controller,
  isRunning,
  reachable,
  offlineHint,
}: {
  account: ILocalAccount;
  controller: AccountsController;
  isRunning: boolean;
  reachable: boolean;
  offlineHint: string;
}) {
  const { t } = useTranslation();
  const provider = providerName(account.type, t);

  if (!canChooseNickname(account.type)) {
    const url =
      providerProfileUrl(account.type) ?? accountAuthServer(account)?.origin;

    return (
      <section className="grid gap-2 rounded-xl bg-surface-3 p-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <UserRound className="size-4 shrink-0 text-muted-foreground" />
          {t("accounts.gameName.title")}
        </h3>
        <p className="text-xs text-muted-foreground">
          {t("accounts.gameName.managedByProvider", { provider })}
        </p>
        {url && (
          <div className="pt-0.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void window.api.shell.openExternal(url)}
            >
              <ExternalLink />
              {t("accounts.gameName.openProviderSite", { provider })}
            </Button>
          </div>
        )}
      </section>
    );
  }

  return (
    <CustomNameControls
      account={account}
      controller={controller}
      isRunning={isRunning}
      reachable={reachable}
      offlineHint={offlineHint}
      provider={provider}
    />
  );
}

function CustomNameControls({
  account,
  controller,
  isRunning,
  reachable,
  offlineHint,
  provider,
}: {
  account: ILocalAccount;
  controller: AccountsController;
  isRunning: boolean;
  reachable: boolean;
  offlineHint: string;
  provider: string;
}) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<INicknameStatus | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const accountId = nicknameAccountId(account);
  const token = account.accessToken;

  useEffect(() => {
    if (!reachable || !token || !accountId) return;

    let cancelled = false;
    void window.api.backend.getNicknameStatus(token, accountId).then((next) => {
      if (!cancelled && next) setStatus(next);
    });

    return () => {
      cancelled = true;
    };
  }, [accountId, reachable, token]);

  useEffect(() => {
    if (!status || status.nickname === account.nickname) return;
    void controller.replaceAccount(account, {
      ...account,
      nickname: status.nickname,
    });
  }, [account, controller, status]);

  const applySession = useCallback(
    async (result: ChangeSuccess) => {
      setStatus(result.status);
      await controller.replaceAccount(
        account,
        withSessionNickname({ ...account, accessToken: result.accessToken }),
      );
    },
    [account, controller],
  );

  const afterChange = (result: ChangeSuccess, message: string) => {
    toast.success(message, {
      subject: result.status.nickname,
      description: isRunning
        ? t("accounts.gameName.restartGameHint")
        : undefined,
    });
    return applySession(result);
  };

  const reset = async () => {
    if (!token || !accountId) return;

    const result = await window.api.backend.resetNickname(token, accountId);
    setResetOpen(false);

    if (result?.ok) {
      await afterChange(result, t("accounts.gameName.resetDone"));
      return;
    }

    const error = result?.error ?? "failed";
    const reasonKey =
      error in RESET_REASONS
        ? RESET_REASONS[error]
        : `accounts.gameName.error.${error}`;
    toast.error(t("accounts.gameName.resetFailed"), {
      description: reasonKey
        ? t(reasonKey, {
            provider,
            date: result?.nextChangeAt
              ? formatDate(new Date(result.nextChangeAt))
              : "",
          })
        : undefined,
    });
  };

  const nextChangeAt = status?.nextChangeAt
    ? new Date(status.nextChangeAt)
    : null;
  const locked = nextChangeAt !== null;
  const blockedHint = !reachable
    ? offlineHint
    : locked
      ? t("accounts.gameName.error.cooldown", {
          date: formatDate(nextChangeAt),
        })
      : undefined;

  return (
    <section className="grid gap-2 rounded-xl bg-surface-3 p-3">
      <div className="flex min-w-0 items-center gap-2">
        <UserRound className="size-4 shrink-0 text-muted-foreground" />
        <Hint
          content={t("accounts.gameName.title")}
          variant="text"
          truncatedOnly
        >
          <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">
            {t("accounts.gameName.title")}
          </h3>
        </Hint>
        {status && (
          <span className="shrink-0 text-xs text-faint">
            {status.custom
              ? t("accounts.gameName.custom")
              : t("accounts.gameName.fromProvider", { provider })}
          </span>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        {t("accounts.gameName.customHint", { provider })}
      </p>

      {(status?.custom || nextChangeAt) && (
        <div className="grid gap-1 text-xs">
          {status?.custom && (
            <div className="flex min-w-0 items-baseline gap-2">
              <Hint
                content={t("accounts.gameName.providerNickname", { provider })}
                variant="text"
                truncatedOnly
              >
                <span className="min-w-0 flex-1 truncate text-faint">
                  {t("accounts.gameName.providerNickname", { provider })}
                </span>
              </Hint>
              <span className="shrink-0 text-muted-foreground">
                {status.providerNickname}
              </span>
            </div>
          )}
          {nextChangeAt && (
            <div className="flex min-w-0 items-baseline gap-2">
              <Hint
                content={t("accounts.gameName.nextChange")}
                variant="text"
                truncatedOnly
              >
                <span className="min-w-0 flex-1 truncate text-faint">
                  {t("accounts.gameName.nextChange")}
                </span>
              </Hint>
              <span className="shrink-0 whitespace-nowrap tabular-nums text-muted-foreground">
                {formatDate(nextChangeAt)}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <Button
          size="sm"
          variant="outline"
          disabled={!reachable || locked || !token || !accountId}
          onClick={() => setDialogOpen(true)}
        >
          <PenLine />
          {t("accounts.gameName.change")}
        </Button>

        {status?.custom && (
          <Button
            size="sm"
            variant="ghost"
            disabled={!reachable || locked}
            onClick={() => setResetOpen(true)}
          >
            <RotateCcw />
            {t("accounts.gameName.reset", { provider })}
          </Button>
        )}

        {blockedHint && (
          <span className="text-xs text-faint">{blockedHint}</span>
        )}
      </div>

      {dialogOpen && (
        <ChangeNicknameDialog
          account={account}
          isRunning={isRunning}
          onClose={() => setDialogOpen(false)}
          onChanged={async (result) => {
            setDialogOpen(false);
            await afterChange(result, t("accounts.gameName.changed"));
          }}
        />
      )}

      {resetOpen && status && (
        <Confirmation
          title={t("accounts.gameName.resetQuestion", { provider })}
          content={[
            {
              text: t("accounts.gameName.resetConfirm", {
                nickname: status.providerNickname,
              }),
            },
            ...(isRunning
              ? [
                  {
                    text: t("accounts.gameName.restartGame"),
                    color: "warning" as const,
                  },
                ]
              : []),
          ]}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setResetOpen(false),
            },
            {
              text: t("accounts.gameName.resetAction"),
              color: "primary",
              onClick: reset,
            },
          ]}
          onClose={() => setResetOpen(false)}
        />
      )}
    </section>
  );
}
