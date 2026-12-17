import { useMemo, useState } from "react";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import { Loader2, TriangleAlert } from "@/components/icons";
import {
  accountAtom,
  accountsAtom,
  pendingWebLoginAtom,
} from "@renderer/stores/atoms";
import { ILocalAccount } from "@/types/Account";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AccountHead,
  accountFace,
} from "@renderer/features/accounts/AccountHead";
import {
  ProviderIcon,
  providerName,
} from "@renderer/features/accounts/ProviderMark";
import { Hint } from "@renderer/components/Hint";
import { cn } from "@/lib/utils";
import { showFailureToast } from "@renderer/utilities/failures";
import { countFeature } from "@renderer/features/usage/usage";
import { onRadioKeyDown, radioFocusIndex } from "@renderer/utilities/radioKeys";

const api = window.api;

const CODE_CHARS = 6;

function webLoginCode(requestId: string): string {
  const hex = requestId
    .replace(/[^0-9a-fA-F]/g, "")
    .slice(0, CODE_CHARS)
    .toUpperCase();

  if (hex.length < CODE_CHARS) return "";

  return `${hex.slice(0, 3)}-${hex.slice(3)}`;
}

function accountKey(account: ILocalAccount): string {
  return account.id || `${account.type}_${account.nickname}`;
}

export function WebLoginPrompt() {
  const { t } = useTranslation();
  const [requestId, setRequestId] = useAtom(pendingWebLoginAtom);
  const account = useAtomValue(accountAtom);
  const accounts = useAtomValue(accountsAtom);
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const [isApproving, setIsApproving] = useState(false);
  const [isDeclining, setIsDeclining] = useState(false);

  const candidates = useMemo(
    () => (accounts ?? []).filter((entry) => !!entry.accessToken),
    [accounts],
  );

  const chosenAccount = useMemo(() => {
    if (chosenKey) {
      const picked = candidates.find(
        (entry) => accountKey(entry) === chosenKey,
      );
      if (picked) return picked;
    }

    if (account?.accessToken) {
      const current = candidates.find(
        (entry) => accountKey(entry) === accountKey(account),
      );
      if (current) return current;
    }

    return candidates[0] ?? null;
  }, [account, candidates, chosenKey]);

  if (!requestId) return null;

  const code = webLoginCode(requestId);
  const candidateKeys = candidates.map(accountKey);
  const chosenKeyValue = chosenAccount ? accountKey(chosenAccount) : null;
  const focusIndex = radioFocusIndex(candidateKeys, chosenKeyValue);

  const close = () => {
    setChosenKey(null);
    setIsApproving(false);
    setIsDeclining(false);
    setRequestId(null);
  };

  const decline = async () => {
    const token = chosenAccount?.accessToken;
    if (!token) {
      close();
      return;
    }

    setIsDeclining(true);
    try {
      const ok = await api.backend.declineSiteLogin(token, requestId);
      if (!ok) {
        showFailureToast(t("webLogin.declineFailed"), undefined, {
          channels: ["backend:declineSiteLogin"],
          fallbackDescription: t("webLogin.declineFailedHint"),
        });
        return;
      }

      close();
    } finally {
      setIsDeclining(false);
    }
  };

  const approve = async () => {
    countFeature("accounts.webLogin");
    const token = chosenAccount?.accessToken;
    if (!token) {
      toast.error(t("webLogin.noAccountTitle"));
      close();
      return;
    }

    setIsApproving(true);
    try {
      const ok = await api.backend.approveSiteLogin(token, requestId);
      if (!ok) {
        showFailureToast(t("webLogin.failed"), undefined, {
          channels: ["backend:approveSiteLogin"],
          fallbackDescription: t("webLogin.failedHint"),
        });
        return;
      }

      toast.success(t("webLogin.approved"));
      close();
    } finally {
      setIsApproving(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (open || isApproving || isDeclining) return;
        close();
      }}
    >
      <DialogContent
        showCloseButton={!isApproving && !isDeclining}
        onEscapeKeyDown={(event) => {
          if (isApproving || isDeclining) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (isApproving || isDeclining) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("webLogin.title")}</DialogTitle>
          <DialogDescription>{t("webLogin.bodyNoName")}</DialogDescription>
        </DialogHeader>

        {candidates.length > 1 ? (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {t("webLogin.selectAccount")}
            </p>

            <ScrollArea className="max-h-40 rounded-xl bg-surface-2">
              <div
                role="radiogroup"
                aria-label={t("webLogin.selectAccount")}
                className="flex flex-col gap-0.5 p-1"
                onKeyDown={(event) =>
                  onRadioKeyDown(
                    event,
                    candidateKeys,
                    chosenKeyValue,
                    setChosenKey,
                    candidateKeys.map(() => !isApproving && !isDeclining),
                  )
                }
              >
                {candidates.map((entry, index) => {
                  const key = accountKey(entry);
                  const isChosen = key === chosenKeyValue;

                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={isChosen}
                      tabIndex={index === focusIndex ? 0 : -1}
                      disabled={isApproving || isDeclining}
                      className={cn(
                        "flex h-12 min-w-0 items-center gap-2.5 rounded-lg px-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
                        isChosen ? "bg-row-selected" : "hover:bg-row-hover",
                      )}
                      onClick={() => setChosenKey(key)}
                    >
                      <AccountHead account={accountFace(entry)} size={32} />

                      <span className="flex min-w-0 flex-1 flex-col">
                        <Hint
                          content={entry.nickname}
                          variant="text"
                          truncatedOnly
                        >
                          <span className="truncate text-sm font-medium">
                            {entry.nickname}
                          </span>
                        </Hint>
                        <span className="flex min-w-0 items-center gap-1 text-xs text-faint">
                          <ProviderIcon type={entry.type} size={12} />
                          <Hint
                            content={providerName(entry.type, t)}
                            variant="text"
                            truncatedOnly
                          >
                            <span className="truncate">
                              {providerName(entry.type, t)}
                            </span>
                          </Hint>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        ) : !chosenAccount ? (
          <p className="flex items-start gap-1.5 text-xs text-warning">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0">{t("webLogin.noAccount")}</span>
          </p>
        ) : (
          <div className="flex h-14 min-w-0 items-center gap-2.5 rounded-xl bg-surface-2 px-3">
            <AccountHead account={accountFace(chosenAccount)} size={36} />

            <span className="flex min-w-0 flex-1 flex-col">
              <Hint
                content={chosenAccount.nickname}
                variant="text"
                truncatedOnly
              >
                <span className="truncate text-sm font-medium">
                  {chosenAccount.nickname}
                </span>
              </Hint>
              <span className="flex min-w-0 items-center gap-1 text-xs text-faint">
                <ProviderIcon type={chosenAccount.type} size={12} />
                <Hint
                  content={providerName(chosenAccount.type, t)}
                  variant="text"
                  truncatedOnly
                >
                  <span className="truncate">
                    {providerName(chosenAccount.type, t)}
                  </span>
                </Hint>
              </span>
            </span>
          </div>
        )}

        <div className="flex flex-col items-center gap-2 rounded-xl bg-surface-2 px-4 py-3 text-center">
          {code ? (
            <>
              <span className="text-xs text-muted-foreground">
                {t("webLogin.codeLabel")}
              </span>
              <span className="font-mono text-2xl font-semibold tabular-nums select-all">
                {code}
              </span>
              <span className="text-xs text-muted-foreground">
                {t("webLogin.codeHint")}
              </span>
            </>
          ) : (
            <span className="text-xs text-muted-foreground">
              {t("webLogin.hint")}
            </span>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            disabled={isApproving || isDeclining}
            onClick={() => void decline()}
          >
            {isDeclining && <Loader2 className="animate-spin" />}
            {t("webLogin.decline")}
          </Button>
          <Button
            disabled={isApproving || isDeclining || !chosenAccount}
            onClick={() => void approve()}
          >
            {isApproving && <Loader2 className="animate-spin" />}
            {t("webLogin.approve")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
