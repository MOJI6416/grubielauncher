import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Check,
  ExternalLink,
  Loader2,
  LogIn,
  Minus,
  RefreshCw,
  Shirt,
  Trash2,
  TriangleAlert,
  UserRound,
  ListChecks,
  CircleArrowUp,
} from "@/components/icons";
import type { AccountType, ILocalAccount } from "@/types/Account";
import { Button } from "@/components/ui/button";
import { LITTLESKIN_CLOSET_URL } from "@/shared/config";
import { Hint } from "@renderer/components/Hint";
import { useAtomValue } from "jotai";
import { internetAtom, networkAtom } from "@renderer/stores/atoms";
import { navigate } from "@renderer/navigation/navigate";
import { OWN_PROFILE_ID } from "@renderer/features/profile/loadProfileUser";
import { formatDate } from "@renderer/utilities/date";
import { AccountHead } from "./AccountHead";
import { GameNameSection } from "./GameNameSection";
import { ProviderIcon, providerName } from "./ProviderMark";
import { SessionIcon, sessionLabel } from "./SessionMark";
import { accountAuthServer, accountIdentity } from "./identity";
import { isNicknameGameSafe } from "./nickname";
import {
  PROVIDER_ORDER,
  isProviderAvailable,
  providerCapabilities,
  providerFeatures,
} from "./providers";
import { readAccountSession } from "./session";
import type { AccountsController } from "./useAccountsController";

function ExpiryRow({ label, value }: { label: string; value: number }) {
  const expired = value <= Date.now();

  return (
    <div className="flex min-w-0 items-baseline gap-2 text-xs">
      <Hint content={label} variant="text" truncatedOnly>
        <span className="min-w-0 flex-1 truncate text-faint">{label}</span>
      </Hint>
      <span
        className={`shrink-0 whitespace-nowrap tabular-nums ${
          expired ? "text-destructive" : "text-muted-foreground"
        }`}
      >
        {formatDate(new Date(value))}
      </span>
    </div>
  );
}

export function AccountDetail({
  account,
  controller,
  isRunning,
  onRemove,
  onSignInAgain,
  onAddProvider,
}: {
  account: ILocalAccount;
  controller: AccountsController;
  isRunning: boolean;
  onRemove: () => void;
  onSignInAgain: () => void;
  onAddProvider: (provider: AccountType) => void;
}) {
  const { t } = useTranslation();
  const [now] = useState(() => Date.now());

  const identity = accountIdentity(account);
  const isActive =
    controller.selectedAccount &&
    accountIdentity(controller.selectedAccount) === identity;
  const busy = controller.busyIdentity === identity;

  const session = useMemo(
    () => readAccountSession(account, now),
    [account, now],
  );
  const caps = providerCapabilities(account.type);
  const authServer = accountAuthServer(account);

  const isInternetOnline = useAtomValue(internetAtom);
  const isBackendOnline = useAtomValue(networkAtom);
  const providerReachable = isProviderAvailable(account.type, {
    isInternetOnline,
    isBackendOnline,
  });
  const offlineHint = t(
    isInternetOnline ? "app.backendUnavailable" : "app.internetUnavailable",
  );
  const nicknameSafe = isNicknameGameSafe(account.nickname);

  const connectivity = { isInternetOnline, isBackendOnline };
  const showGameName = account.type !== "plain";

  const sessionCard = (
    <section className="grid content-start gap-2 rounded-xl bg-surface-3 p-3">
      <div className="flex min-w-0 items-center gap-2">
        <SessionIcon state={session.state} busy={busy} />
        <Hint
          content={sessionLabel(session.state, t)}
          variant="text"
          truncatedOnly
        >
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">
            {sessionLabel(session.state, t)}
          </span>
        </Hint>
      </div>

      <p className="text-xs text-muted-foreground">
        {t(`accounts.sessionHint.${session.state}`)}
      </p>

      {(session.launcherExpiresAt !== null ||
        session.providerExpiresAt !== null) && (
        <div className="grid gap-1 pt-0.5">
          {session.launcherExpiresAt !== null && (
            <ExpiryRow
              label={t("accounts.launcherSession")}
              value={session.launcherExpiresAt}
            />
          )}
          {session.providerExpiresAt !== null && (
            <ExpiryRow
              label={t("accounts.providerSession", {
                provider: providerName(account.type, t),
              })}
              value={session.providerExpiresAt}
            />
          )}
        </div>
      )}

      {account.type !== "plain" && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {session.canRenew && session.state !== "active" && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy || !providerReachable}
              onClick={() => void controller.renewSession(account)}
            >
              <RefreshCw />
              {t("accounts.renew")}
            </Button>
          )}

          {session.state === "expired" && (
            <Button
              size="sm"
              variant="outline"
              disabled={!providerReachable}
              onClick={onSignInAgain}
            >
              <LogIn />
              {t("accounts.signInAgain")}
            </Button>
          )}

          {!providerReachable &&
            ((session.canRenew && session.state !== "active") ||
              session.state === "expired") && (
              <span className="text-xs text-warning">{offlineHint}</span>
            )}
        </div>
      )}
    </section>
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto">
      <div className="flex min-w-0 items-center gap-3.5">
        <AccountHead account={account} size={64} />

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-2">
            <Hint content={account.nickname} variant="text" truncatedOnly>
              <h2 className="truncate text-xl leading-tight font-semibold">
                {account.nickname}
              </h2>
            </Hint>
            {isRunning ? (
              <span className="flex h-6 shrink-0 items-center rounded-lg bg-surface-3 px-2 text-xs font-medium text-success">
                {t("accounts.inGame")}
              </span>
            ) : (
              isActive && (
                <span className="flex h-6 shrink-0 items-center rounded-lg bg-row-selected px-2 text-xs font-medium text-foreground">
                  {t("accounts.inUse")}
                </span>
              )
            )}
          </div>

          <span className="flex min-w-0 items-center gap-1.5 text-body text-muted-foreground">
            <ProviderIcon type={account.type} size={13} />
            <Hint
              content={providerName(account.type, t)}
              variant="text"
              truncatedOnly
            >
              <span className="truncate">{providerName(account.type, t)}</span>
            </Hint>
            {authServer && (
              <Hint content={authServer.host} variant="text" truncatedOnly>
                <span className="truncate text-faint">· {authServer.host}</span>
              </Hint>
            )}
          </span>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-0.5 self-start">
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={isRunning}
            onClick={onRemove}
          >
            <Trash2 />
            {t("accounts.remove")}
          </Button>
          {isRunning && (
            <span className="max-w-48 text-right text-xs text-faint">
              {t("accounts.removeWhileRunning")}
            </span>
          )}
        </div>
      </div>

      {!nicknameSafe && (
        <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" />
          <span>
            {t(
              account.type === "plain"
                ? "accounts.longNicknameOffline"
                : "accounts.longNicknameHint",
            )}
          </span>
        </div>
      )}

      {(!isActive || account.type !== "plain") && (
        <div className="flex flex-wrap items-center gap-2">
          {!isActive && (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => void controller.useAccount(account)}
            >
              {busy ? <Loader2 className="animate-spin" /> : <Check />}
              {t("accounts.use")}
            </Button>
          )}

          {account.type !== "plain" && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={!isActive}
                onClick={() =>
                  navigate({ name: "profile", userId: OWN_PROFILE_ID })
                }
              >
                <UserRound />
                {t("accounts.openProfile")}
              </Button>

              {caps.skins === "managed" && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!isActive}
                  onClick={() => navigate({ name: "wardrobe" })}
                >
                  <Shirt />
                  {t("manageSkins.title")}
                </Button>
              )}

              {caps.skins === "external" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void window.api.shell.openExternal(
                      authServer?.origin ??
                        (account.type === "littleskin"
                          ? LITTLESKIN_CLOSET_URL
                          : "https://ely.by/skins"),
                    )
                  }
                >
                  <ExternalLink />
                  {t("manageSkins.title")}
                </Button>
              )}
            </>
          )}
        </div>
      )}

      {account.type !== "plain" && (
        <p className="text-xs text-faint">
          {!isActive && `${t("accounts.needsActive")} · `}
          {t("accounts.identityInProfile")}
        </p>
      )}

      <div
        className={
          showGameName
            ? "grid grid-cols-2 items-start gap-3"
            : "grid items-start gap-3"
        }
      >
        {showGameName && (
          <GameNameSection
            account={account}
            controller={controller}
            isRunning={isRunning}
            reachable={isInternetOnline && isBackendOnline}
            offlineHint={offlineHint}
          />
        )}
        {sessionCard}
      </div>

      <section className="grid gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <ListChecks className="size-4 shrink-0 text-muted-foreground" />
          {t("accounts.capabilities")}
        </h3>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          {providerFeatures(account.type).map((feature) => (
            <span
              key={feature.key}
              className={`inline-flex min-w-0 items-center gap-2 py-1 text-sm ${
                feature.available ? "text-foreground" : "text-faint"
              }`}
            >
              {feature.available ? (
                <Check className="size-3.5 shrink-0 text-success" />
              ) : (
                <Minus className="size-3.5 shrink-0" />
              )}
              <Hint
                content={t(`accounts.feature.${feature.key}`)}
                variant="text"
                truncatedOnly
              >
                <span className="truncate">
                  {t(`accounts.feature.${feature.key}`)}
                </span>
              </Hint>
            </span>
          ))}
        </div>
      </section>

      {account.type === "plain" && (
        <section className="grid gap-2 rounded-xl bg-surface-3 p-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <CircleArrowUp className="size-4 shrink-0 text-muted-foreground" />
            {t("accounts.upgradeTitle")}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t("accounts.upgradeHint")}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {PROVIDER_ORDER.filter((provider) => provider !== "plain").map(
              (provider) => (
                <Button
                  key={provider}
                  size="sm"
                  variant="outline"
                  disabled={!isProviderAvailable(provider, connectivity)}
                  onClick={() => onAddProvider(provider)}
                >
                  <ProviderIcon type={provider} size={14} />
                  {providerName(provider, t)}
                </Button>
              ),
            )}
            {!isProviderAvailable("discord", connectivity) && (
              <span className="text-xs text-warning">{offlineHint}</span>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
