import { useEffect, useId, useState } from "react";
import { getDefaultStore, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import { TriangleAlert } from "@/components/icons";
import type { ILocalAccount } from "@/types/Account";
import type { IUser } from "@/types/IUser";
import type { ProgressTransferResult } from "@/types/ProgressTransfer";
import { cn } from "@/lib/utils";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { Hint } from "@renderer/components/Hint";
import {
  accountAtom,
  accountsAtom,
  authDataAtom,
} from "@renderer/stores/atoms";
import { AccountHead } from "@renderer/features/accounts/AccountHead";
import {
  ProviderIcon,
  providerName,
} from "@renderer/features/accounts/ProviderMark";
import {
  accountIdentity,
  accountSubject,
} from "@renderer/features/accounts/identity";
import {
  ensureAccountSession,
  ensureOtherAccountToken,
} from "@renderer/utilities/accountSession";
import { showFailureToast } from "@renderer/utilities/failures";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { formatDuration } from "@renderer/utilities/duration";
import { formatNumber } from "@renderer/utilities/numbers";
import { formatDay } from "@renderer/utilities/date";
import { onRadioKeyDown, radioFocusIndex } from "@renderer/utilities/radioKeys";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

type Summary = { playTime: number; achievements: number };

export function TransferProgressDialog({
  candidates,
  onClose,
  onTransferred,
}: {
  candidates: ILocalAccount[];
  onClose: () => void;
  onTransferred: (user: IUser) => void;
}) {
  const { t } = useTranslation();
  const selectedAccount = useAtomValue(accountAtom);
  const authData = useAtomValue(authDataAtom);
  const [sourceId, setSourceId] = useState(() =>
    candidates[0] ? accountIdentity(candidates[0]) : null,
  );
  const [summaries, setSummaries] = useState<Record<string, Summary>>({});
  const [error, setError] = useState<string | null>(null);

  const ids = candidates.map((account) => accountIdentity(account));
  const source = candidates.find(
    (account) => accountIdentity(account) === sourceId,
  );
  const focus = radioFocusIndex(ids, sourceId);

  useEffect(() => {
    let cancelled = false;
    // The current account too: its own numbers next to the source's are what
    // shows the direction when both accounts carry the same nickname.
    const accounts = selectedAccount
      ? [...candidates, selectedAccount]
      : candidates;
    for (const account of accounts) {
      const sub = accountSubject(account);
      if (!sub) continue;
      void api.backend
        .getUser(account.accessToken ?? "", sub)
        .then((user) => {
          if (cancelled || !user) return;
          setSummaries((previous) => ({
            ...previous,
            [accountIdentity(account)]: {
              playTime: user.playTime ?? 0,
              achievements: user.achievements?.length ?? 0,
            },
          }));
        })
        .catch(ignoreFailure);
    }
    return () => {
      cancelled = true;
    };
  }, [candidates, selectedAccount]);

  const fromLabelId = useId();
  const toLabelId = useId();

  const accountLine = (account: ILocalAccount) => {
    const summary = summaries[accountIdentity(account)];
    const stats = summary
      ? t("achievements.transfer.summary", {
          time: formatDuration(summary.playTime, { empty: "0" }),
          achievements: formatNumber(summary.achievements),
        })
      : null;

    return (
      <>
        <AccountHead account={account} size={28} />
        <span className="grid min-w-0 flex-1">
          <Hint content={account.nickname} variant="text" truncatedOnly>
            <span className="truncate text-sm leading-5">
              {account.nickname}
            </span>
          </Hint>
          <span className="flex min-w-0 items-center gap-1 text-xs leading-4 text-muted-foreground">
            <ProviderIcon type={account.type} size={12} />
            <span className="shrink-0">{providerName(account.type, t)}</span>
            {stats && (
              <Hint content={stats} variant="text" truncatedOnly>
                <span className="truncate tabular-nums text-faint">
                  · {stats}
                </span>
              </Hint>
            )}
          </span>
        </span>
      </>
    );
  };

  const describeFailure = (
    result: Extract<ProgressTransferResult, { ok: false }>,
    nickname: string,
  ): string =>
    result.error === "cooldown"
      ? result.retryAt
        ? t("achievements.transfer.errors.cooldownUntil", {
            date: formatDay(new Date(result.retryAt)),
          })
        : t("achievements.transfer.errors.cooldown")
      : t(`achievements.transfer.errors.${result.error}`, { nickname });

  const submit = async () => {
    if (!source || !selectedAccount || !authData?.sub) return;
    setError(null);

    const store = getDefaultStore();
    let current = selectedAccount;
    if (current.type !== "plain") {
      try {
        const session = await ensureAccountSession({
          accounts: store.get(accountsAtom) ?? [],
          authData,
          selectedAccount: current,
          setAccounts: (next) => store.set(accountsAtom, next),
          setSelectedAccount: (next) => store.set(accountAtom, next),
        });
        current = session.account;
      } catch {
        setError(t("achievements.transfer.errors.currentSession"));
        return;
      }
    }

    const sourceToken = await ensureOtherAccountToken({
      account: source,
      accounts: store.get(accountsAtom) ?? [],
      selectedAccount: current,
      setAccounts: (next) => store.set(accountsAtom, next),
    });
    if (!sourceToken) {
      setError(
        t("achievements.transfer.errors.invalid_source", {
          nickname: source.nickname,
        }),
      );
      return;
    }

    const result = await api.backend.transferProgress(
      current.accessToken ?? "",
      authData.sub,
      sourceToken,
    );

    if (!result.ok) {
      if (result.error === "failed") {
        showFailureToast(t("achievements.transfer.errors.failed"), undefined, {
          channels: ["backend:transferProgress"],
        });
        return;
      }
      setError(describeFailure(result, source.nickname));
      return;
    }

    countFeature("accounts.transferProgress");
    toast.success(t("achievements.transfer.done"), {
      subject: source.nickname,
      description: t("achievements.transfer.doneHint", {
        achievements: formatNumber(result.added.length),
        time: formatDuration(result.playTime),
      }),
    });
    onTransferred(result.user);
    onClose();
  };

  return (
    <Confirmation
      title={t("achievements.transfer.title")}
      onClose={onClose}
      content={[
        { text: t("achievements.transfer.description") },
        {
          text: t("achievements.transfer.consequence"),
          color: "warning",
        },
      ]}
      buttons={[
        { text: t("common.cancel"), color: "secondary", onClick: onClose },
        {
          text: t("achievements.transfer.confirm"),
          color: "primary",
          onClick: submit,
        },
      ]}
    >
      {/* Both ends are spelled out: with the same nickname on Ely.by and
          Microsoft, "the selected account → rock" alone read either way and
          players moved their progress off the account they meant to fill. */}
      <div className="grid min-w-0 gap-1.5">
        <span
          id={fromLabelId}
          className="text-xs font-medium text-muted-foreground"
        >
          {t("achievements.transfer.from")}
        </span>
        <div
          role="radiogroup"
          aria-labelledby={fromLabelId}
          className="grid min-w-0 gap-1.5"
          onKeyDown={(event) =>
            onRadioKeyDown(event, ids, sourceId, (id) => {
              setSourceId(id);
              setError(null);
            })
          }
        >
          {candidates.map((account, index) => {
            const id = accountIdentity(account);
            const isActive = id === sourceId;

            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={isActive}
                tabIndex={index === focus ? 0 : -1}
                onClick={() => {
                  setSourceId(id);
                  setError(null);
                }}
                className={cn(
                  "flex min-w-0 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  isActive
                    ? "bg-row-selected"
                    : "bg-surface-2 hover:bg-surface-3",
                )}
              >
                {accountLine(account)}
              </button>
            );
          })}
        </div>
      </div>

      {selectedAccount && (
        <div className="grid min-w-0 gap-1.5">
          <span
            id={toLabelId}
            className="text-xs font-medium text-muted-foreground"
          >
            {t("achievements.transfer.to")}
          </span>
          <div
            role="group"
            aria-labelledby={toLabelId}
            className="flex min-w-0 items-center gap-2.5 rounded-xl border border-border px-2.5 py-2"
          >
            {accountLine(selectedAccount)}
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-xs leading-4 text-destructive"
        >
          <TriangleAlert className="mt-px size-3.5 shrink-0" />
          {error}
        </p>
      )}
    </Confirmation>
  );
}
