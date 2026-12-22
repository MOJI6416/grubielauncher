import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { useAtom, useAtomValue } from "jotai";
import { toast } from "@renderer/utilities/toast";
import {
  BadgeCheck,
  BellOff,
  ExternalLink,
  Link2,
  Loader2,
  Lock,
  ChevronRight,
  DiscordLogo,
  Plug,
  TelegramLogo,
  TriangleAlert,
  Unlink,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { INotificationPrefs, IUser } from "@/types/IUser";
import { networkAtom } from "@renderer/stores/atoms";
import {
  describeFailure,
  showFailureToast,
} from "@renderer/utilities/failures";
import { DISCORD_CLIENT_ID } from "@/shared/config";
import {
  connectionsSummary,
  DEFAULT_NOTIFICATION_PREFS,
  NOTIFICATION_EVENTS,
  type ConnectionsSummary,
  type NotificationEvent,
} from "./notificationPrefs";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import {
  describeAuthFailure,
  readOAuthCallback,
} from "@renderer/features/accounts/authErrors";
import { formatClock } from "@renderer/utilities/duration";
import { countFeature } from "@renderer/features/usage/usage";
import { connectionsRequestedAtom } from "./connectionsRequest";

const api = window.api;

type ProviderKey = "discord" | "telegram";

const OAUTH_REDIRECT = encodeURIComponent("http://localhost:53213/callback");
const OAUTH_WINDOW_MS = 10 * 60 * 1000;
const TELEGRAM_POLL_INTERVAL_MS = 2500;
const TELEGRAM_POLL_ATTEMPTS = 48;

interface PendingLink {
  key: ProviderKey;
  url: string;
  deadline: number;
}

interface RowError {
  key: ProviderKey;
  text: string;
}

export function ProfileConnections({
  user,
  isOwner,
  accessToken,
}: {
  user: IUser;
  isOwner: boolean;
  accessToken?: string;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const isBackendOnline = useAtomValue(networkAtom);

  const [discordId, setDiscordId] = useState<string | null>(
    user.discordId ?? null,
  );
  const [discordUsername, setDiscordUsername] = useState<string | null>(
    user.discordUsername ?? null,
  );
  const [telegram, setTelegram] = useState(
    user.linkedSocials?.telegram ?? null,
  );
  const [prefs, setPrefs] = useState<INotificationPrefs>(
    user.notifications ?? DEFAULT_NOTIFICATION_PREFS,
  );
  const [savingPref, setSavingPref] = useState<keyof INotificationPrefs | null>(
    null,
  );

  const [unlinking, setUnlinking] = useState<ProviderKey | null>(null);
  const [pending, setPending] = useState<PendingLink | null>(null);
  const [error, setError] = useState<RowError | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [isManageOpen, setManageOpen] = useState(false);
  const [isRequested, setRequested] = useAtom(connectionsRequestedAtom);

  const isMountedRef = useRef(true);
  const attemptRef = useRef(0);
  const savingRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!pending) return;

    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [pending]);

  const openExternal = useCallback((url: string) => {
    void api.shell.openExternal(url).catch(ignoreFailure);
  }, []);

  const isCurrent = (attempt: number) =>
    isMountedRef.current && attemptRef.current === attempt;

  const failRow = (
    key: ProviderKey,
    title: string,
    cause: unknown,
    channels: string[],
    fallback?: string,
    toastFallback?: string,
  ) => {
    const info = showFailureToast(title, cause, {
      channels,
      fallbackDescription: toastFallback ?? fallback,
    });
    const described = info ? describeFailure(info) : null;
    const text = described
      ? [described.reason, described.hint].filter(Boolean).join(" ")
      : "";
    setError({ key, text: text || fallback || title });
  };

  const cancelPending = useCallback(() => {
    attemptRef.current += 1;
    setPending(null);
    void api.auth.stopServer().catch(ignoreFailure);
  }, []);

  const runDiscordLink = async () => {
    if (!accessToken) return;
    countFeature("accounts.discordLink");

    const attempt = ++attemptRef.current;
    setError(null);

    const state = `discord:${crypto.randomUUID()}`;
    const authUrl = `https://discord.com/oauth2/authorize?client_id=${DISCORD_CLIENT_ID}&response_type=code&redirect_uri=${OAUTH_REDIRECT}&scope=identify+guilds.join&state=${encodeURIComponent(state)}`;

    setPending({
      key: "discord",
      url: authUrl,
      deadline: Date.now() + OAUTH_WINDOW_MS,
    });

    try {
      const wait = api.auth.startServer(state);
      openExternal(authUrl);
      const { code } = readOAuthCallback(await wait);
      if (!isCurrent(attempt)) return;

      const result = await api.backend.discordLink(accessToken, code);
      if (!isCurrent(attempt)) return;
      if (!result) throw new Error("link failed");

      setDiscordId(result.discordId);
      setDiscordUsername(result.username || null);
      toast.success(t("connections.discordLinked"));
    } catch (cause) {
      if (!isCurrent(attempt)) return;
      if (describeAuthFailure(cause, "discord").silent) return;

      failRow(
        "discord",
        t("connections.discordLinkFailed"),
        cause,
        ["backend:discordLink", "service:auth"],
        t("connections.linkNotConfirmed"),
        t("connections.linkNotConfirmedToast"),
      );
    } finally {
      if (isCurrent(attempt)) setPending(null);
    }
  };

  const runTelegramLink = async () => {
    if (!accessToken) return;
    countFeature("accounts.telegramLink");

    const attempt = ++attemptRef.current;
    setError(null);
    setPending({ key: "telegram", url: "", deadline: 0 });

    try {
      const start = await api.backend.telegramLinkStart(accessToken);
      if (!isCurrent(attempt)) return;
      if (!start) throw new Error("start failed");

      const expiresAt = Date.parse(start.expiresAt);
      setPending({
        key: "telegram",
        url: start.botUrl,
        deadline: Number.isFinite(expiresAt)
          ? expiresAt
          : Date.now() + TELEGRAM_POLL_INTERVAL_MS * TELEGRAM_POLL_ATTEMPTS,
      });
      openExternal(start.botUrl);

      for (let poll = 0; poll < TELEGRAM_POLL_ATTEMPTS; poll++) {
        await new Promise((resolve) =>
          setTimeout(resolve, TELEGRAM_POLL_INTERVAL_MS),
        );
        if (!isCurrent(attempt)) return;

        const fresh = await api.backend.getUser(accessToken, user._id);
        if (!isCurrent(attempt)) return;

        const linked = fresh?.linkedSocials?.telegram;
        if (linked) {
          setTelegram(linked);
          setPrefs(fresh?.notifications ?? DEFAULT_NOTIFICATION_PREFS);
          toast.success(t("connections.telegramLinked"));
          return;
        }
      }

      throw new Error("link timed out");
    } catch (cause) {
      if (!isCurrent(attempt)) return;

      failRow(
        "telegram",
        t("connections.telegramLinkFailed"),
        cause,
        ["backend:telegramLinkStart", "backend:getUser"],
        t("connections.providerLinkTimeoutHint"),
        t("connections.linkTimeoutToast"),
      );
    } finally {
      if (isCurrent(attempt)) setPending(null);
    }
  };

  const unlink = async (key: ProviderKey) => {
    if (!accessToken) return;

    setError(null);
    setUnlinking(key);
    try {
      if (key === "discord") {
        const result = await api.backend.discordUnlink(accessToken);
        if (!result) throw new Error("unlink failed");

        setDiscordId(null);
        setDiscordUsername(null);
        toast.success(t("connections.discordUnlinked"));
      } else {
        const result = await api.backend.telegramUnlink(accessToken);
        if (!result) throw new Error("unlink failed");

        setTelegram(null);
        toast.success(t("connections.telegramUnlinked"));
      }
    } catch (cause) {
      failRow(
        key,
        key === "discord"
          ? t("connections.discordUnlinkFailed")
          : t("connections.telegramUnlinkFailed"),
        cause,
        key === "discord"
          ? ["backend:discordUnlink"]
          : ["backend:telegramUnlink"],
      );
    } finally {
      if (isMountedRef.current) setUnlinking(null);
    }
  };

  const togglePref = async (field: keyof INotificationPrefs, next: boolean) => {
    if (!accessToken) return;

    const previous = prefs;
    setPrefs({ ...prefs, [field]: next });
    setSavingPref(field);
    savingRef.current = true;
    try {
      const updated = await api.backend.updateNotifications(
        accessToken,
        user._id,
        { [field]: next },
      );
      if (!updated?.notifications) throw new Error("save failed");

      setPrefs(updated.notifications);
    } catch (cause) {
      setPrefs(previous);
      showFailureToast(t("connections.saveError"), cause, {
        channels: ["backend:updateNotifications"],
      });
    } finally {
      savingRef.current = false;
      if (isMountedRef.current) setSavingPref(null);
    }
  };

  const refreshPrefs = async () => {
    if (!accessToken) return;

    const fresh = await api.backend
      .getUser(accessToken, user._id)
      .catch(ignoreFailure);
    if (!isMountedRef.current || savingRef.current) return;
    if (fresh?.notifications) setPrefs(fresh.notifications);
  };

  const openManage = () => {
    setError(null);
    setManageOpen(true);
    if (telegram) void refreshPrefs();
  };

  useEffect(() => {
    if (!isRequested || !isOwner) return;
    setRequested(false);
    setError(null);
    setManageOpen(true);
  }, [isRequested, isOwner, setRequested]);

  const rows: {
    key: ProviderKey;
    icon: ReactNode;
    name: string;
    benefit: string;
    handle: string | null;
    url: string | null;
    isSignIn: boolean;
    onLink: () => void;
  }[] = [
    {
      key: "discord",
      icon: <DiscordLogo className="size-4" />,
      name: "Discord",
      benefit: t("connections.discordBenefit"),
      handle: discordId
        ? discordUsername
          ? redact.value(discordUsername)
          : t("connections.linked")
        : null,
      url: discordId ? `https://discord.com/users/${discordId}` : null,
      isSignIn: user.platform === "discord",
      onLink: () => void runDiscordLink(),
    },
    {
      key: "telegram",
      icon: <TelegramLogo className="size-4" />,
      name: "Telegram",
      benefit: t("connections.telegramBenefit"),
      handle: telegram
        ? telegram.username
          ? redact.value(`@${telegram.username}`)
          : t("connections.linked")
        : null,
      url: null,
      isSignIn: false,
      onLink: () => void runTelegramLink(),
    },
  ];

  const blocker = !accessToken
    ? t("connections.needsAccount")
    : !isBackendOnline
      ? t("app.backendUnavailable")
      : null;

  if (!isOwner) {
    if (!discordId) return null;

    return (
      <button
        type="button"
        onClick={() => openExternal(`https://discord.com/users/${discordId}`)}
        className="flex h-9 w-full min-w-0 items-center gap-2 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-row-hover hover:text-foreground"
      >
        <DiscordLogo className="size-4 shrink-0" />
        <Hint
          content={discordUsername || "Discord"}
          variant="text"
          truncatedOnly
        >
          <span className="min-w-0 flex-1 truncate text-left">
            {discordUsername || "Discord"}
          </span>
        </Hint>
        <ExternalLink className="size-3.5 shrink-0 text-faint" />
      </button>
    );
  }

  const summaryText = (kind: ConnectionsSummary) => {
    switch (kind) {
      case "telegramOffer":
        return t("connections.summaryTelegramOffer");
      case "notifications":
        return t("connections.summaryNotifications");
      case "muted":
        return t("connections.summaryMuted");
      default:
        return t("connections.summaryEmpty");
    }
  };

  const summaryKind = connectionsSummary({
    hasDiscord: Boolean(discordId),
    hasTelegram: Boolean(telegram),
    prefs,
  });
  const isMuted = summaryKind === "muted";
  const summary = summaryText(summaryKind);

  return (
    <>
      <button
        type="button"
        onClick={openManage}
        className="flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-row-hover"
      >
        {isMuted ? (
          <BellOff className="size-4 shrink-0 text-warning" />
        ) : (
          <Plug className="size-4 shrink-0 text-muted-foreground" />
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm text-foreground">
            {t("connections.title")}
          </span>
          <Hint content={summary} variant="text" truncatedOnly>
            <span className="line-clamp-2 text-xs text-muted-foreground">
              {summary}
            </span>
          </Hint>
        </span>
        <ChevronRight className="size-4 shrink-0 text-faint" />
      </button>

      <Dialog
        open={isManageOpen}
        onOpenChange={(open) => {
          if (!open) cancelPending();
          setManageOpen(open);
        }}
      >
        <DialogContent
          framed
          aria-describedby={undefined}
          className="sm:max-w-lg"
        >
          <DialogHeader>
            <DialogTitle>{t("connections.title")}</DialogTitle>
          </DialogHeader>

          <DialogBody className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              {rows.map((row) => {
                const isLinked = Boolean(row.handle);
                const isPending = pending?.key === row.key;
                const isUnlinking = unlinking === row.key;
                const rowError = error?.key === row.key ? error.text : null;

                return (
                  <div
                    key={row.key}
                    className="flex flex-col gap-2 rounded-xl bg-surface-2 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-3",
                          rowError
                            ? "text-destructive"
                            : isLinked
                              ? "text-foreground"
                              : "text-faint",
                        )}
                      >
                        {row.icon}
                      </span>

                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-sm font-medium text-foreground">
                          {row.name}
                        </span>
                        {isLinked ? (
                          <span className="flex min-w-0 items-center gap-1 text-xs text-success">
                            <BadgeCheck className="size-3.5 shrink-0" />
                            {row.url ? (
                              <Hint
                                content={row.handle}
                                variant="text"
                                truncatedOnly
                              >
                                <button
                                  type="button"
                                  className="min-w-0 truncate hover:underline"
                                  onClick={() => openExternal(row.url!)}
                                >
                                  {row.handle}
                                </button>
                              </Hint>
                            ) : (
                              <Hint
                                content={row.handle}
                                variant="text"
                                truncatedOnly
                              >
                                <span className="truncate">{row.handle}</span>
                              </Hint>
                            )}
                          </span>
                        ) : (
                          <Hint
                            content={row.benefit}
                            variant="text"
                            truncatedOnly
                          >
                            <span className="truncate text-xs text-muted-foreground">
                              {row.benefit}
                            </span>
                          </Hint>
                        )}
                      </span>

                      {isPending ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={cancelPending}
                        >
                          {t("common.cancel")}
                        </Button>
                      ) : row.isSignIn && isLinked ? (
                        <Hint content={t("connections.signInProviderHint")}>
                          <span className="flex h-6 shrink-0 items-center gap-1 rounded-md bg-surface-3 px-2 text-xs text-muted-foreground">
                            <Lock className="size-3.5 shrink-0" />
                            {t("connections.signInProvider")}
                          </span>
                        </Hint>
                      ) : isLinked ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-muted-foreground hover:text-destructive"
                          disabled={Boolean(blocker) || isUnlinking}
                          onClick={() => void unlink(row.key)}
                        >
                          {isUnlinking ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <Unlink />
                          )}
                          {t("connections.unlink")}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={Boolean(blocker) || Boolean(pending)}
                          onClick={row.onLink}
                        >
                          <Link2 />
                          {t("connections.link")}
                        </Button>
                      )}
                    </div>

                    {isPending && (
                      <div className="flex min-w-0 flex-col gap-2 rounded-lg bg-surface-3 px-3 py-2">
                        <p className="flex items-start gap-1.5 text-xs leading-4 text-muted-foreground">
                          <Loader2 className="size-3.5 shrink-0 animate-spin" />
                          <span className="min-w-0">
                            {row.key === "telegram"
                              ? t("connections.waitingTelegramHint")
                              : t("connections.waitingBrowserHint")}
                          </span>
                        </p>
                        <div className="flex items-center gap-2">
                          <Button
                            size="xs"
                            variant="outline"
                            disabled={!pending?.url}
                            onClick={() =>
                              pending?.url && openExternal(pending.url)
                            }
                          >
                            <ExternalLink />
                            {t("connections.reopen")}
                          </Button>
                          {pending?.deadline ? (
                            <Hint content={t("connections.timeLeft")}>
                              <span className="ml-auto shrink-0 text-xs tabular-nums text-faint">
                                {formatClock(pending.deadline - now)}
                              </span>
                            </Hint>
                          ) : null}
                        </div>
                      </div>
                    )}

                    {rowError && (
                      <p className="flex items-start gap-1.5 text-xs leading-4 text-destructive">
                        <TriangleAlert className="size-3.5 shrink-0" />
                        <span className="min-w-0">{rowError}</span>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {telegram && (
              <section className="flex flex-col gap-1">
                <div className="flex min-w-0 items-center gap-3 px-1 py-1">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm font-semibold text-foreground">
                      {t("connections.notificationsTitle")}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {t("connections.notificationsWhen")}
                    </span>
                  </span>
                  <Switch
                    checked={prefs.enabled}
                    disabled={Boolean(blocker) || savingPref !== null}
                    onCheckedChange={(value) =>
                      void togglePref("enabled", value)
                    }
                    aria-label={t("connections.notificationsTitle")}
                  />
                </div>

                <div className="flex flex-col rounded-xl bg-surface-2 p-1">
                  {NOTIFICATION_EVENTS.map((event: NotificationEvent) => (
                    <label
                      key={event}
                      className="flex h-9 min-w-0 items-center gap-3 rounded-lg px-2 transition-colors hover:bg-row-hover"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                        {t(`connections.event.${event}`)}
                      </span>
                      <Switch
                        checked={prefs[event]}
                        disabled={
                          Boolean(blocker) ||
                          !prefs.enabled ||
                          savingPref !== null
                        }
                        onCheckedChange={(value) =>
                          void togglePref(event, value)
                        }
                        aria-label={t(`connections.event.${event}`)}
                      />
                    </label>
                  ))}
                </div>

                <p className="px-1 pt-1 text-xs leading-4 text-faint">
                  {t("connections.notificationsStopHint")}
                </p>
              </section>
            )}

            {blocker && (
              <p className="text-xs leading-4 text-warning">{blocker}</p>
            )}
          </DialogBody>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                cancelPending();
                setManageOpen(false);
              }}
            >
              {t("common.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
