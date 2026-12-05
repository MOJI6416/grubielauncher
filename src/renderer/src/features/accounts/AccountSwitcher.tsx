import { useCallback, useEffect, useMemo, useRef } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import {
  Check,
  ChevronsUpDown,
  LogIn,
  Settings2,
  UserPlus,
} from "@/components/icons";
import type { ILocalAccount } from "@/types/Account";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  accountAtom,
  accountsAtom,
  accountsUnreadableAtom,
  authDataAtom,
  isRunningAtom,
  pendingSkinDeepLinkAtom,
} from "@renderer/stores/atoms";
import { navigate } from "@renderer/navigation/navigate";
import { currentRouteAtom } from "@renderer/navigation/store";
import { OWN_PROFILE_ID } from "@renderer/features/profile/loadProfileUser";
import { AccountHead } from "./AccountHead";
import { ProviderIcon, providerName } from "./ProviderMark";
import { SessionDot } from "./SessionMark";
import { accountIdentity, decodeAccountToken } from "./identity";
import { duplicateNicknames, isAmbiguousNickname, sortAccounts } from "./list";
import { countBrokenSessions, readAccountSession } from "./session";
import { switchAccount } from "./switchAccount";
import { openAccounts, openAddAccount } from "./addAccountRequest";
import { showFailureToast } from "@renderer/utilities/failures";
import { MOD_KEY } from "@renderer/utilities/platform";
import { Hint } from "@renderer/components/Hint";

export function AccountSwitcher({
  collapsed = false,
}: {
  collapsed?: boolean;
}) {
  const { t } = useTranslation();
  const selectedAccount = useAtomValue(accountAtom);
  const accounts = useAtomValue(accountsAtom);
  const accountsUnreadable = useAtomValue(accountsUnreadableAtom);
  const isRunning = useAtomValue(isRunningAtom);
  const route = useAtomValue(currentRouteAtom);
  const setAuthData = useSetAtom(authDataAtom);
  const pendingSkinDeepLink = useAtomValue(pendingSkinDeepLinkAtom);

  const selectedIdentity = selectedAccount
    ? accountIdentity(selectedAccount)
    : null;

  const ordered = useMemo(() => sortAccounts(accounts), [accounts]);
  const duplicates = useMemo(() => duplicateNicknames(accounts), [accounts]);
  const broken = useMemo(() => countBrokenSessions(accounts), [accounts]);

  useEffect(() => {
    setAuthData(decodeAccountToken(selectedAccount?.accessToken));
  }, [selectedAccount, setAuthData]);

  const handledSkinDeepLinkRef = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingSkinDeepLink) {
      handledSkinDeepLinkRef.current = null;
      return;
    }
    if (handledSkinDeepLinkRef.current === pendingSkinDeepLink) return;
    handledSkinDeepLinkRef.current = pendingSkinDeepLink;

    if (!selectedAccount || selectedAccount.type === "plain") return;
    navigate({ name: "wardrobe", view: "catalog" });
  }, [pendingSkinDeepLink, selectedAccount]);

  const switchTo = useCallback(
    async (account: ILocalAccount) => {
      if ((await switchAccount(account)) === "failed") {
        showFailureToast(t("accounts.switchFailed"), undefined, {
          channels: ["accounts:save"],
          fallbackDescription: t("accounts.saveFailedHint"),
        });
      }
    },
    [t],
  );

  const shortcutOrderRef = useRef(ordered);
  useEffect(() => {
    shortcutOrderRef.current = ordered;
  }, [ordered]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.altKey || event.shiftKey) return;
      if (!/^[1-9]$/.test(event.key)) return;

      const account = shortcutOrderRef.current[Number(event.key) - 1];
      if (!account) return;

      event.preventDefault();
      void switchTo(account);
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [switchTo]);

  if (!selectedAccount) {
    if (collapsed) {
      return (
        <Hint content={t("accounts.signIn")} side="right">
          <Button
            variant="outline"
            size="icon-lg"
            className="mx-auto"
            aria-label={t("accounts.signIn")}
            onClick={() =>
              accounts.length === 0 && !accountsUnreadable
                ? openAddAccount()
                : openAccounts()
            }
          >
            <LogIn className="size-4" />
          </Button>
        </Hint>
      );
    }

    return (
      <Button
        variant="outline"
        className="w-full justify-start"
        onClick={() =>
          accounts.length === 0 && !accountsUnreadable
            ? openAddAccount()
            : openAccounts()
        }
      >
        <LogIn />
        {t("accounts.signIn")}
      </Button>
    );
  }

  const canOpenProfile = selectedAccount.type !== "plain";
  const isOwnProfile =
    route.name === "profile" && route.userId === OWN_PROFILE_ID;

  const avatar = (
    <span className="relative shrink-0">
      <AccountHead account={selectedAccount} size={32} />
      {broken > 0 && (
        <SessionDot
          state="expired"
          className="absolute -right-0.5 -bottom-0.5"
        />
      )}
    </span>
  );

  const identity = (
    <>
      {avatar}

      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="truncate text-sm leading-4 font-medium">
          {selectedAccount.nickname}
        </span>
        <span className="truncate text-xs leading-4 text-faint">
          {providerName(selectedAccount.type, t)}
        </span>
      </span>
    </>
  );

  const accountsTrigger = (
    <Hint content={t("accounts.accounts")} side={collapsed ? "right" : "top"}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t("accounts.accounts")}
          className={cn(
            "flex shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-expanded:bg-sidebar-accent aria-expanded:text-foreground",
            collapsed ? "h-5 w-full" : "h-11 w-7",
          )}
        >
          <ChevronsUpDown className="size-3.5" />
        </button>
      </DropdownMenuTrigger>
    </Hint>
  );

  return (
    <DropdownMenu>
      {collapsed ? (
        <div className="flex w-full flex-col items-center gap-0.5">
          <Hint
            content={`${t("accounts.playingAs")} ${selectedAccount.nickname}`}
            side="right"
          >
            <button
              type="button"
              aria-current={canOpenProfile && isOwnProfile ? "page" : undefined}
              aria-label={selectedAccount.nickname}
              onClick={() =>
                canOpenProfile &&
                navigate({ name: "profile", userId: OWN_PROFILE_ID })
              }
              className={cn(
                "flex size-11 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-[current=page]:bg-row-selected",
                canOpenProfile
                  ? "not-aria-[current=page]:hover:bg-sidebar-accent"
                  : "cursor-default",
              )}
            >
              {avatar}
            </button>
          </Hint>
          {accountsTrigger}
        </div>
      ) : canOpenProfile ? (
        <div className="flex h-11 w-full items-center gap-0.5">
          <Hint
            content={`${t("shell.nav.profile")} · ${selectedAccount.nickname}`}
            side="top"
          >
            <button
              type="button"
              aria-current={isOwnProfile ? "page" : undefined}
              onClick={() =>
                navigate({ name: "profile", userId: OWN_PROFILE_ID })
              }
              className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 text-left transition-colors not-aria-[current=page]:hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-[current=page]:bg-row-selected"
            >
              {identity}
            </button>
          </Hint>

          {accountsTrigger}
        </div>
      ) : (
        <Hint
          content={selectedAccount.nickname}
          variant="text"
          side="top"
          truncatedOnly
        >
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={t("accounts.accounts")}
              className="flex h-11 w-full items-center gap-2.5 rounded-lg px-1.5 text-left transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {identity}
              <ChevronsUpDown className="size-3.5 shrink-0 text-faint" />
            </button>
          </DropdownMenuTrigger>
        </Hint>
      )}

      <DropdownMenuContent
        align={canOpenProfile && !collapsed ? "end" : "start"}
        side={collapsed ? "right" : "top"}
        className="min-w-60 max-w-80"
      >
        <DropdownMenuLabel className="text-faint">
          {t("accounts.accounts")}
        </DropdownMenuLabel>

        {ordered.map((account, shortcutIndex) => {
          const identity = accountIdentity(account);
          const session = readAccountSession(account);
          const isActive = identity === selectedIdentity;

          return (
            <DropdownMenuItem
              key={identity}
              onSelect={() => void switchTo(account)}
            >
              <AccountHead account={account} size={20} />

              <span className="flex min-w-0 flex-1 flex-col">
                <Hint content={account.nickname} variant="text" truncatedOnly>
                  <span className="truncate leading-4">{account.nickname}</span>
                </Hint>
                {isAmbiguousNickname(account, duplicates) && (
                  <span className="flex items-center gap-1 text-xs leading-4 text-faint">
                    <ProviderIcon type={account.type} size={12} />
                    {providerName(account.type, t)}
                  </span>
                )}
              </span>

              <SessionDot state={session.state} className="ring-0" />

              {shortcutIndex < 9 && (
                <kbd className="shrink-0 text-xs text-faint">
                  {MOD_KEY} {shortcutIndex + 1}
                </kbd>
              )}

              {isActive && (
                <Check className="size-3.5 shrink-0 text-foreground" />
              )}
            </DropdownMenuItem>
          );
        })}

        <DropdownMenuSeparator />

        <DropdownMenuItem
          aria-current={route.name === "accounts" ? "page" : undefined}
          onSelect={() => openAccounts()}
        >
          <Settings2 />
          {t("accounts.manage")}
          {broken > 0 && (
            <span className="ml-auto text-xs text-destructive tabular-nums">
              {broken}
            </span>
          )}
        </DropdownMenuItem>

        <DropdownMenuItem
          disabled={isRunning}
          onSelect={() => openAddAccount()}
        >
          <UserPlus />
          {t("accounts.addAccount")}
          {isRunning && (
            <span className="ml-auto text-xs text-faint">
              {t("shell.palette.blockedRunning")}
            </span>
          )}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
