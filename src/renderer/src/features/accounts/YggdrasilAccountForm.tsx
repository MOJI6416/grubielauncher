import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Loader2,
  LogIn,
  X,
} from "@/components/icons";
import type {
  ILittleSkinProfile,
  ILittleSkinSession,
  IYggdrasilServer,
} from "@/types/Auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormErrorMessage } from "@/components/ui/form-error-message";
import { AccountHead } from "./AccountHead";
import { ProviderIcon } from "./ProviderMark";
import { describeAuthFailure } from "./authErrors";
import type { LittleSkinSignInStep } from "./useAccountsController";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { Hint } from "@renderer/components/Hint";

const api = window.api;

const ERROR_KEYS: [string, string][] = [
  ["yggdrasil_invalid_address", "invalidAddress"],
  ["yggdrasil_not_a_server", "notAServer"],
  ["yggdrasil_unreachable", "unreachable"],
  ["yggdrasil_insecure", "insecure"],
  ["yggdrasil_use_littleskin", "useLittleskin"],
  ["yggdrasil_use_elyby", "useElyby"],
  ["yggdrasil_unsupported", "unsupported"],
  ["yggdrasil_invalid_credentials", "invalidCredentials"],
  ["yggdrasil_no_profiles", "noProfiles"],
];

function describeError(error: unknown, t: TFunction): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const known = ERROR_KEYS.find(([code]) => message.includes(code));
  if (known) return t(`accounts.yggdrasilForm.${known[1]}`);

  const failure = describeAuthFailure(error, "yggdrasil");
  return `${t(`accounts.authError.${failure.reason}`)} ${t(`accounts.authFix.${failure.reason}`)}`;
}

function openExternal(url: string) {
  void api.shell.openExternal(url).catch(ignoreFailure);
}

export function YggdrasilAccountForm({
  initialServer = "",
  initialLogin = "",
  onCancel,
  onResolve,
  onSignIn,
  onChooseProfile,
  onDone,
}: {
  initialServer?: string;
  initialLogin?: string;
  onCancel: () => void;
  onResolve: (address: string) => Promise<IYggdrasilServer>;
  onSignIn: (
    server: string,
    login: string,
    password: string,
  ) => Promise<LittleSkinSignInStep>;
  onChooseProfile: (
    server: string,
    session: ILittleSkinSession,
    profile: ILittleSkinProfile,
  ) => Promise<boolean>;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [address, setAddress] = useState(initialServer);
  const [server, setServer] = useState<IYggdrasilServer | null>(null);
  const [login, setLogin] = useState(initialLogin);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [credentialsRefused, setCredentialsRefused] = useState(false);
  const [choice, setChoice] = useState<{
    session: ILittleSkinSession;
    profiles: ILittleSkinProfile[];
  } | null>(null);
  const resolveRef = useRef(0);

  const resolve = async (value: string) => {
    if (!value.trim()) return;
    const attempt = ++resolveRef.current;
    setPending("resolve");
    setError(null);
    try {
      const resolved = await onResolve(value.trim());
      if (resolveRef.current !== attempt) return;
      setServer(resolved);
    } catch (failure) {
      if (resolveRef.current !== attempt) return;
      setError(describeError(failure, t));
    } finally {
      if (resolveRef.current === attempt) setPending(null);
    }
  };

  useEffect(() => {
    if (initialServer) void resolve(initialServer);
  }, []);

  const canSubmit =
    server !== null &&
    login.trim() !== "" &&
    password !== "" &&
    pending === null;

  const submit = async () => {
    if (!canSubmit || !server) return;
    setPending("credentials");
    setError(null);
    setCredentialsRefused(false);
    try {
      const step = await onSignIn(server.url, login.trim(), password);
      if (step.status === "chooseProfile") {
        setChoice({ session: step.session, profiles: step.profiles });
        return;
      }
      if (step.saved) onDone();
    } catch (failure) {
      setCredentialsRefused(true);
      setError(describeError(failure, t));
    } finally {
      setPending(null);
    }
  };

  const choose = async (profile: ILittleSkinProfile) => {
    if (!choice || !server || pending !== null) return;
    setPending(profile.id);
    setError(null);
    try {
      if (await onChooseProfile(server.url, choice.session, profile)) onDone();
    } catch (failure) {
      setError(describeError(failure, t));
    } finally {
      setPending(null);
    }
  };

  const changeServer = () => {
    resolveRef.current++;
    setServer(null);
    setChoice(null);
    setPassword("");
    setError(null);
    setCredentialsRefused(false);
    setPending(null);
  };

  const host = server ? new URL(server.url).host : "";
  const title = choice
    ? "accounts.yggdrasilForm.chooseTitle"
    : "accounts.yggdrasilForm.title";

  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-4 overflow-y-auto px-6">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-3 text-foreground">
        <ProviderIcon type="yggdrasil" size={24} />
      </span>

      <div className="grid max-w-md gap-1 text-center">
        <h2 className="text-base font-semibold">{t(title)}</h2>
        <p className="text-body text-muted-foreground">
          {choice
            ? t("accounts.yggdrasilForm.chooseHint")
            : server
              ? t("accounts.yggdrasilForm.credentialsHint", { host })
              : t("accounts.yggdrasilForm.hint")}
        </p>
      </div>

      {choice ? (
        <div className="grid w-full max-w-sm gap-1.5">
          <div className="grid max-h-56 gap-0.5 overflow-y-auto rounded-xl bg-surface-3 p-1">
            {choice.profiles.map((profile) => (
              <button
                key={profile.id}
                type="button"
                disabled={pending !== null}
                onClick={() => void choose(profile)}
                className="flex h-10 min-w-0 items-center gap-2.5 rounded-lg px-2 text-left text-sm transition-colors hover:bg-row-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                <AccountHead
                  account={{
                    type: "yggdrasil",
                    nickname: profile.name,
                    uuid: profile.id,
                  }}
                  size={28}
                />
                <Hint content={profile.name} variant="text" truncatedOnly>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {profile.name}
                  </span>
                </Hint>
                {pending === profile.id && (
                  <Loader2 className="size-4 shrink-0 animate-spin text-faint" />
                )}
              </button>
            ))}
          </div>
          <FormErrorMessage show={error !== null} id="yggdrasil-error">
            {error}
          </FormErrorMessage>
        </div>
      ) : server ? (
        <div className="grid w-full max-w-sm gap-3">
          <div className="flex min-w-0 items-center gap-2.5 rounded-lg bg-surface-3 px-3 py-2">
            <div className="flex min-w-0 flex-1 flex-col">
              <Hint content={server.name} variant="text" truncatedOnly>
                <span className="truncate text-sm font-medium">
                  {server.name}
                </span>
              </Hint>
              <Hint content={host} variant="text" truncatedOnly>
                <span className="truncate text-xs text-faint">{host}</span>
              </Hint>
            </div>
            <Button
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              disabled={pending !== null}
              onClick={changeServer}
            >
              {t("accounts.yggdrasilForm.changeServer")}
            </Button>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="yggdrasil-login">
              {t(
                server.nonEmailLogin
                  ? "accounts.yggdrasilForm.loginOrName"
                  : "accounts.yggdrasilForm.login",
              )}
            </Label>
            <Input
              id="yggdrasil-login"
              autoFocus={initialLogin === ""}
              autoComplete="username"
              spellCheck={false}
              maxLength={256}
              value={login}
              onChange={(event) => setLogin(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void submit();
              }}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="yggdrasil-password">
              {t("accounts.yggdrasilForm.password")}
            </Label>
            <Input
              id="yggdrasil-password"
              type="password"
              autoFocus={initialLogin !== ""}
              autoComplete="current-password"
              maxLength={1024}
              value={password}
              aria-invalid={credentialsRefused}
              aria-describedby={error !== null ? "yggdrasil-error" : undefined}
              onChange={(event) => setPassword(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void submit();
              }}
            />
            <FormErrorMessage show={error !== null} id="yggdrasil-error">
              {error}
            </FormErrorMessage>
          </div>
        </div>
      ) : (
        <div className="grid w-full max-w-sm gap-2">
          <Label htmlFor="yggdrasil-address">
            {t("accounts.yggdrasilForm.address")}
          </Label>
          <Input
            id="yggdrasil-address"
            autoFocus
            spellCheck={false}
            maxLength={2048}
            placeholder="skin.example.com"
            value={address}
            disabled={pending === "resolve"}
            aria-invalid={error !== null}
            aria-describedby={error !== null ? "yggdrasil-error" : undefined}
            onChange={(event) => setAddress(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void resolve(address);
            }}
          />
          <FormErrorMessage show={error !== null} id="yggdrasil-error">
            {error}
          </FormErrorMessage>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2">
        {choice ? (
          <Button
            variant="ghost"
            disabled={pending !== null}
            onClick={() => {
              setChoice(null);
              setError(null);
            }}
          >
            <ArrowLeft />
            {t("accounts.yggdrasilForm.back")}
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onCancel}>
              <X />
              {t("common.cancel")}
            </Button>
            {server ? (
              <Button disabled={!canSubmit} onClick={() => void submit()}>
                {pending === "credentials" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <LogIn />
                )}
                {t("accounts.yggdrasilForm.submit")}
              </Button>
            ) : (
              <Button
                disabled={!address.trim() || pending !== null}
                onClick={() => void resolve(address)}
              >
                {pending === "resolve" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <ArrowRight />
                )}
                {t("accounts.yggdrasilForm.next")}
              </Button>
            )}
          </>
        )}
      </div>

      {server && !choice && (server.register || server.homepage) && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {server.register && (
            <Button
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              onClick={() => openExternal(server.register as string)}
            >
              <ExternalLink />
              {t("accounts.yggdrasilForm.register")}
            </Button>
          )}
          {server.homepage && (
            <Button
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              onClick={() => openExternal(server.homepage as string)}
            >
              <ExternalLink />
              {t("accounts.yggdrasilForm.openSite")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
