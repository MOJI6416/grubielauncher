import { accountIdentity } from "@renderer/features/accounts/identity";
import { IAuth, ILocalAccount } from "@/types/Account";
import { IRefreshTokenResponse } from "@/types/Auth";
import { readUnverifiedJwtPayload } from "@/shared/jwtPayload";
import {
  classifyRefreshFailure,
  type RefreshFailureKind,
} from "@/shared/authRefresh";
import { withSessionNickname } from "@/shared/sessionNickname";

const api = window.api;

type EnsureAccountSessionParams = {
  accounts: ILocalAccount[];
  authData: IAuth;
  selectedAccount: ILocalAccount;
  setAccounts: (accounts: ILocalAccount[]) => void;
  setSelectedAccount: (account: ILocalAccount) => void;
  keepSessionOnOutage?: boolean;
};

export type StaleSessionReason = Exclude<
  RefreshFailureKind,
  "expired" | "unknown"
>;

type EnsureAccountSessionResult = {
  account: ILocalAccount;
  accounts: ILocalAccount[];
  refreshed: boolean;
  stale?: StaleSessionReason;
};

export class AccountSessionRefreshError extends Error {
  readonly code = "account_session_refresh_failed";
  readonly provider: ILocalAccount["type"];
  readonly cause?: unknown;

  constructor(provider: ILocalAccount["type"], cause?: unknown) {
    super("Account session refresh failed");
    this.name = "AccountSessionRefreshError";
    this.provider = provider;
    this.cause = cause;
  }
}

export function isAccountSessionRefreshError(
  error: unknown,
): error is AccountSessionRefreshError {
  return (
    error instanceof AccountSessionRefreshError ||
    (typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "account_session_refresh_failed")
  );
}

function isOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

const SESSION_RENEW_MARGIN_SECONDS = 120;

function isJwtExpired(authData: IAuth) {
  return typeof authData.exp !== "number" || Date.now() / 1000 >= authData.exp;
}

export function isJwtExpiringSoon(authData: IAuth) {
  return (
    typeof authData.exp !== "number" ||
    Date.now() / 1000 >= authData.exp - SESSION_RENEW_MARGIN_SECONDS
  );
}

function isProviderExpired(authData: IAuth) {
  return (
    typeof authData.auth?.expiresAt !== "number" ||
    Date.now() >= authData.auth.expiresAt
  );
}

function decodeAuthData(token?: string): IAuth | null {
  if (!token) return null;

  try {
    return readUnverifiedJwtPayload<IAuth>(token);
  } catch {
    return null;
  }
}

function shouldRefreshAuth(authData: IAuth) {
  return isJwtExpired(authData) || isProviderExpired(authData);
}

function isSameSessionAccount(
  account: ILocalAccount,
  selectedAccount: ILocalAccount,
  subject?: string,
) {
  if (account.type !== selectedAccount.type) return false;

  const accountSubject = decodeAuthData(account.accessToken)?.sub;
  if (subject && accountSubject) return accountSubject === subject;

  return account.nickname === selectedAccount.nickname;
}

async function loadStoredSession(
  selectedAccount: ILocalAccount,
  authData: IAuth,
): Promise<{
  account: ILocalAccount;
  accounts: ILocalAccount[];
  authData: IAuth;
} | null> {
  try {
    const stored = await api.accounts.load();
    if (!stored) return null;

    const account = stored.accounts.find((entry) =>
      isSameSessionAccount(entry, selectedAccount, authData.sub),
    );
    const decoded = decodeAuthData(account?.accessToken);

    if (!account || !decoded || decoded.sub !== authData.sub) return null;

    return {
      account,
      accounts: stored.accounts,
      authData: decoded,
    };
  } catch {
    return null;
  }
}

async function refreshAccountToken(
  account: ILocalAccount,
  authData: IAuth,
): Promise<IRefreshTokenResponse | null> {
  const refreshToken = account.refreshToken;
  if (!refreshToken || !authData.sub) return null;

  if (account.type === "microsoft") {
    return await api.auth.microsoftRefresh(refreshToken, authData.sub);
  }

  if (account.type === "elyby") {
    return await api.auth.elybyRefresh(refreshToken, authData.sub);
  }

  if (account.type === "discord") {
    return await api.auth.discordRefresh(refreshToken, authData.sub);
  }

  if (account.type === "littleskin") {
    return await api.auth.littleskinRefresh(refreshToken, authData.sub);
  }

  if (account.type === "yggdrasil") {
    return await api.auth.yggdrasilRefresh(refreshToken, authData.sub);
  }

  return null;
}

export async function ensureAccountSession(
  params: EnsureAccountSessionParams,
): Promise<EnsureAccountSessionResult> {
  const {
    accounts,
    authData,
    selectedAccount,
    setAccounts,
    setSelectedAccount,
  } = params;

  if (
    !selectedAccount.accessToken ||
    selectedAccount.type === "plain" ||
    !authData?.auth
  ) {
    return {
      account: selectedAccount,
      accounts,
      refreshed: false,
    };
  }

  const shouldRefresh = isJwtExpired(authData) || isProviderExpired(authData);
  if (!shouldRefresh || isOffline()) {
    return {
      account: selectedAccount,
      accounts,
      refreshed: false,
    };
  }

  let accountForRefresh = selectedAccount;
  let accountsForRefresh = accounts;
  let authDataForRefresh = authData;

  const storedSession = await loadStoredSession(selectedAccount, authData);
  if (storedSession) {
    if (storedSession.account.accessToken !== selectedAccount.accessToken) {
      if (!shouldRefreshAuth(storedSession.authData)) {
        setSelectedAccount(storedSession.account);
        setAccounts(storedSession.accounts);

        return {
          account: storedSession.account,
          accounts: storedSession.accounts,
          refreshed: true,
        };
      }
    }

    accountForRefresh = storedSession.account;
    accountsForRefresh = storedSession.accounts;
    authDataForRefresh = storedSession.authData;
  }

  let authUser: IRefreshTokenResponse | null = null;
  let refreshError: unknown;
  try {
    authUser = await refreshAccountToken(accountForRefresh, authDataForRefresh);
  } catch (error) {
    refreshError = error;
  }
  if (!authUser?.accessToken) {
    const fallbackSession = await loadStoredSession(
      accountForRefresh,
      authDataForRefresh,
    );
    if (
      fallbackSession &&
      fallbackSession.account.accessToken !== accountForRefresh.accessToken &&
      !shouldRefreshAuth(fallbackSession.authData)
    ) {
      setSelectedAccount(fallbackSession.account);
      setAccounts(fallbackSession.accounts);

      return {
        account: fallbackSession.account,
        accounts: fallbackSession.accounts,
        refreshed: true,
      };
    }

    if (isOffline()) {
      return {
        account: accountForRefresh,
        accounts: accountsForRefresh,
        refreshed: false,
      };
    }

    if (refreshError) {
      const failure = classifyRefreshFailure(refreshError);
      if (
        params.keepSessionOnOutage &&
        (failure === "providerDown" || failure === "serviceDown")
      ) {
        return {
          account: accountForRefresh,
          accounts: accountsForRefresh,
          refreshed: false,
          stale: failure,
        };
      }
      if (failure !== "expired") throw refreshError;
    }
    throw new AccountSessionRefreshError(accountForRefresh.type, refreshError);
  }

  const nextAccount: ILocalAccount = withSessionNickname({
    ...accountForRefresh,
    accessToken: authUser.accessToken,
    refreshToken: authUser.refreshToken || accountForRefresh.refreshToken,
  });

  const nextAccounts = accountsForRefresh.map((account) =>
    isSameSessionAccount(account, accountForRefresh, authDataForRefresh.sub)
      ? nextAccount
      : account,
  );

  setSelectedAccount(nextAccount);
  setAccounts(nextAccounts);

  await api.accounts.save(nextAccounts, accountIdentity(nextAccount));

  return {
    account: nextAccount,
    accounts: nextAccounts,
    refreshed: true,
  };
}

export async function ensureOtherAccountToken(params: {
  account: ILocalAccount;
  accounts: ILocalAccount[];
  selectedAccount: ILocalAccount | null;
  setAccounts: (accounts: ILocalAccount[]) => void;
}): Promise<string | null> {
  const { account } = params;
  const authData = decodeAuthData(account.accessToken);
  if (!account.accessToken || !authData) return null;
  if (
    account.type === "plain" ||
    !authData.auth ||
    !isJwtExpiringSoon(authData)
  ) {
    return account.accessToken;
  }

  let refreshed: Awaited<ReturnType<typeof refreshAccountToken>>;
  try {
    refreshed = await refreshAccountToken(account, authData);
  } catch {
    return null;
  }
  if (!refreshed?.accessToken) return null;

  const nextAccount = withSessionNickname({
    ...account,
    accessToken: refreshed.accessToken,
    refreshToken: refreshed.refreshToken || account.refreshToken,
  });
  const nextAccounts = params.accounts.map((entry) =>
    isSameSessionAccount(entry, account, authData.sub) ? nextAccount : entry,
  );

  params.setAccounts(nextAccounts);
  await api.accounts.save(
    nextAccounts,
    params.selectedAccount ? accountIdentity(params.selectedAccount) : null,
  );

  return nextAccount.accessToken ?? null;
}
