import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Radio,
  Search,
  Server as ServerIcon,
  Shield,
  Square,
  UserCheck,
  Users,
  X,
} from "@/components/icons";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Hint } from "@renderer/components/Hint";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import type {
  ShareAccessMode,
  ShareMember,
  ShareVisibility,
} from "@/types/Share";
import type { GameInviteResult } from "@/types/GameInvite";
import {
  accountAtom,
  consolesMetaAtom,
  friendSocketAtom,
  friendsAtom,
  internetAtom,
  isFriendsConnectedAtom,
  networkAtom,
  ownPresenceAtom,
  shareOwnerAccountKeyAtom,
  sharePeersAtom,
  shareStateAtom,
} from "@renderer/stores/atoms";
import {
  claimGameInviteResults,
  releaseGameInviteResults,
} from "@renderer/features/friends/gameInvite";
import { canCurrentAccountManageShare } from "@renderer/utilities/shareAccount";
import {
  getShareErrorDetails,
  getShareErrorText,
} from "@renderer/utilities/share";
import { showErrorToast } from "@renderer/utilities/errorToast";
import { buildGuestRows, guestUserIds } from "./guests";
import { buildInviteCandidates, countInvitable } from "./invites";
import { parseShareAddress } from "./shareAddress";
import {
  canGuestsJoin,
  elapsedSince,
  formatShareUptime,
  getShareHealth,
  getShareHint,
  getSharePrimaryKind,
  getShareSteps,
  getShareTone,
  isShareLive,
  isSharePhaseBusy,
  resolveShareStage,
  shareEntryStage,
  resolveVisibilityView,
  shouldShowStreamDiagnostic,
  type ShareHint,
  type ShareStage,
} from "./shareModel";
import { ShareGuestList } from "./ShareGuestList";
import { ShareInviteList } from "./ShareInviteList";
import { ShareMemberList, ShareSeatLimit } from "./ShareHostControls";
import {
  accessTarget,
  guestRefOf,
  isServerTarget,
  withMember,
  withoutMember,
} from "./hostModel";
import type { ShareGuestRow } from "./guests";
import { showUndoToast } from "@renderer/utilities/undoToast";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import { ShareStatus } from "./ShareStatus";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

const SENT_INVITE_RESET_MS = 12_000;
const INVITE_ANSWER_TIMEOUT_MS = 15_000;

function Section({
  icon,
  title,
  count,
  action,
  children,
  className,
}: {
  icon: React.ReactNode;
  title: string;
  count?: number;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex min-h-0 flex-col gap-1.5", className)}>
      <div className="flex h-5 shrink-0 items-center gap-2">
        <span className="shrink-0 text-faint">{icon}</span>
        <span className="text-3xs font-semibold tracking-[0.09em] text-faint uppercase">
          {title}
        </span>
        {typeof count === "number" && (
          <span className="font-mono text-3xs tabular-nums text-faint">
            {count}
          </span>
        )}
        {action && <span className="ml-auto flex items-center">{action}</span>}
      </div>
      {children}
    </section>
  );
}

export function LanShareModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const shareState = useAtomValue(shareStateAtom);
  const sharePeers = useAtomValue(sharePeersAtom);
  const friends = useAtomValue(friendsAtom);
  const selectedAccount = useAtomValue(accountAtom);
  const shareOwnerAccountKey = useAtomValue(shareOwnerAccountKeyAtom);
  const friendSocket = useAtomValue(friendSocketAtom);
  const isFriendsConnected = useAtomValue(isFriendsConnectedAtom);
  const ownPresence = useAtomValue(ownPresenceAtom);
  const isInternetOnline = useAtomValue(internetAtom);
  const isBackendOnline = useAtomValue(networkAtom);
  const isGameRunning = useAtomValue(consolesMetaAtom).some(
    (meta) => meta.status === "running",
  );
  const { t } = useTranslation();
  const redact = useRedact();

  const [pendingAction, setPendingAction] = useState<
    "start" | "stop" | "visibility" | null
  >(null);
  const [draftVisibility, setDraftVisibility] =
    useState<ShareVisibility>("friends");
  const [draftInviteOnly, setDraftInviteOnly] = useState(false);
  const [isAddressRevealed, setIsAddressRevealed] = useState(false);
  const [isConfirmingStop, setIsConfirmingStop] = useState(false);
  const [inviteQuery, setInviteQuery] = useState("");
  const [sendingInviteIds, setSendingInviteIds] = useState<string[]>([]);
  const [sentInviteIds, setSentInviteIds] = useState<string[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const sentTimersRef = useRef<number[]>([]);
  const answerTimersRef = useRef(new Map<string, number>());

  const isAccountEligible =
    !!selectedAccount && selectedAccount.type !== "plain";
  const isOnline = isInternetOnline && isBackendOnline;
  const context = useMemo(
    () => ({ isAccountEligible, isOnline }),
    [isAccountEligible, isOnline],
  );

  const stage = shareEntryStage(
    resolveShareStage(shareState, context),
    isGameRunning,
  );
  const tone = getShareTone(stage);
  const steps = useMemo(() => getShareSteps(shareState), [shareState]);
  const primaryKind = getSharePrimaryKind(shareState, context);
  const isOpenForGuests = canGuestsJoin(shareState);
  const isBusy = isSharePhaseBusy(shareState.phase);
  const health = getShareHealth(shareState);
  const address = useMemo(
    () => parseShareAddress(shareState.publicAddress),
    [shareState.publicAddress],
  );
  const diagnostic = shouldShowStreamDiagnostic(
    shareState.lastStreamDiagnostic,
    stage,
  )
    ? shareState.lastStreamDiagnostic
    : undefined;

  useEffect(() => {
    if (shareState.visibility) setDraftVisibility(shareState.visibility);
  }, [shareState.visibility]);

  const hostInviteOnly = shareState.host?.inviteOnly;
  useEffect(() => {
    if (typeof hostInviteOnly === "boolean") setDraftInviteOnly(hostInviteOnly);
  }, [hostInviteOnly]);

  const host = shareState.host;
  const hostRef = useLatestRef(host);
  const hasTarget = !!(shareState.target ?? shareState.candidate);
  const isServer = isServerTarget(shareState);
  const sharedServerPath = isServer
    ? (shareState.target ?? shareState.candidate)?.serverPath
    : undefined;
  const [serverAllowlistOn, setServerAllowlistOn] = useState(false);

  useEffect(() => {
    if (!isOpen || !sharedServerPath) {
      setServerAllowlistOn(false);
      return;
    }
    let cancelled = false;
    const target = sharedServerPath.toLowerCase();
    void api.server.admin.snapshot(sharedServerPath).then((snapshot) => {
      if (!cancelled) setServerAllowlistOn(snapshot?.allowlistEnabled === true);
    });
    const off = api.server.admin.onEvent((event) => {
      if (event.serverPath.toLowerCase() !== target) return;
      setServerAllowlistOn(event.snapshot.allowlistEnabled === true);
    });
    return () => {
      cancelled = true;
      off();
    };
  }, [isOpen, sharedServerPath]);
  const accessMode: ShareAccessMode =
    draftVisibility === "public"
      ? "public"
      : draftInviteOnly
        ? "invite"
        : "friends";

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  useEffect(() => {
    if (isOpenForGuests) return;
    setIsAddressRevealed(false);
    setIsConfirmingStop(false);
  }, [isOpenForGuests]);

  useEffect(() => {
    const timers = sentTimersRef.current;
    const answerTimers = answerTimersRef.current;
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
      for (const timer of answerTimers.values()) window.clearTimeout(timer);
      releaseGameInviteResults([...answerTimers.keys()]);
      answerTimers.clear();
    };
  }, []);

  const accountNameById = useMemo(() => {
    const byId = new Map<string, string>();
    for (const friend of friends) {
      if (friend.user?._id) byId.set(friend.user._id, friend.user.nickname);
    }
    return byId;
  }, [friends]);

  const guestRows = useMemo(
    () => buildGuestRows(sharePeers, accountNameById),
    [accountNameById, sharePeers],
  );

  const joinedUserIds = useMemo(() => guestUserIds(guestRows), [guestRows]);

  const inviteCandidates = useMemo(
    () =>
      buildInviteCandidates({
        friends,
        joinedUserIds,
        sentIds: new Set(sentInviteIds),
        sendingIds: new Set(sendingInviteIds),
        query: inviteQuery,
      }),
    [friends, inviteQuery, joinedUserIds, sendingInviteIds, sentInviteIds],
  );

  const invitableCount = countInvitable(inviteCandidates);

  const reportError = useCallback(
    (error: Parameters<typeof getShareErrorText>[1]) => {
      showErrorToast(
        getShareErrorText(t, error),
        getShareErrorDetails(t, error),
        t("common.copy"),
      );
    },
    [t],
  );

  const handleStart = useCallback(async () => {
    setPendingAction("start");
    try {
      if ((hostRef.current?.inviteOnly ?? false) !== draftInviteOnly) {
        const prepared = await api.share.updateHost({
          inviteOnly: draftInviteOnly,
        });
        if (!prepared.ok) {
          reportError(prepared.error);
          return;
        }
      }
      const result = await api.share.startShare(draftVisibility);
      if (!result.ok) {
        reportError(result.error);
      } else {
        countFeature("share.start");
        if (draftInviteOnly) countFeature("share.inviteOnly");
      }
    } finally {
      setPendingAction(null);
    }
  }, [draftInviteOnly, draftVisibility, hostRef, reportError]);

  const handleStop = useCallback(async () => {
    setPendingAction("stop");
    try {
      const result = await api.share.stopShare();
      if (!result.ok) reportError(result.error);
      else setIsConfirmingStop(false);
    } finally {
      setPendingAction(null);
    }
  }, [reportError]);

  const handleAccess = useCallback(
    async (mode: ShareAccessMode) => {
      const target = accessTarget(mode);
      const previousVisibility = draftVisibility;
      const previousInviteOnly = draftInviteOnly;
      const revert = () => {
        setDraftVisibility(previousVisibility);
        setDraftInviteOnly(previousInviteOnly);
      };
      setDraftVisibility(target.visibility);
      setDraftInviteOnly(target.inviteOnly);
      if (!hasTarget) return;

      setPendingAction("visibility");
      try {
        if ((hostRef.current?.inviteOnly ?? false) !== target.inviteOnly) {
          const hostResult = await api.share.updateHost({
            inviteOnly: target.inviteOnly,
          });
          if (!hostResult.ok) {
            revert();
            reportError(hostResult.error);
            return;
          }
        }

        if (
          shareState.sessionId &&
          shareState.visibility !== target.visibility
        ) {
          const result = await api.share.updateShareVisibility(
            target.visibility,
          );
          if (!result.ok) {
            revert();
            reportError(result.error);
          }
        }
      } finally {
        setPendingAction(null);
      }
    },
    [
      draftInviteOnly,
      draftVisibility,
      hasTarget,
      hostRef,
      reportError,
      shareState.sessionId,
      shareState.visibility,
    ],
  );

  const updateHost = useCallback(
    async (patch: Parameters<typeof api.share.updateHost>[0]) => {
      const result = await api.share.updateHost(patch);
      if (!result.ok) reportError(result.error);
      return result.ok;
    },
    [reportError],
  );

  const handleRemoveMember = useCallback(
    async (member: ShareMember) => {
      const members = hostRef.current?.members ?? [];
      if (!(await updateHost({ members: withoutMember(members, member.userId) }))) {
        return;
      }
      showUndoToast(
        t("share.panel.members.removed", { name: member.nickname }),
        async () => {
          await updateHost({
            members: withMember(hostRef.current?.members ?? [], member),
          });
        },
      );
    },
    [hostRef, t, updateHost],
  );

  const handleKick = useCallback(
    async (row: ShareGuestRow, name: string) => {
      countFeature("share.kick");
      const guest = { ...guestRefOf(row), nickname: name };
      const result = await api.share.kickGuest(guest);
      if (!result.ok) {
        reportError(result.error);
        return;
      }
      showUndoToast(
        t("share.panel.guests.kicked", { name }),
        async () => {
          const restored = await api.share.restoreGuest(guest);
          if (!restored.ok) reportError(restored.error);
        },
      );
    },
    [reportError, t],
  );

  const handleCopyAddress = useCallback(async () => {
    if (!address) return;
    await copyWithFeedback(address.raw);
  }, [address, t]);

  const inviteReason = useCallback(
    (code: string | undefined) => {
      if (code === "offline") return t("friends.operationErrors.offline");
      if (code === "timeout") return t("friends.operationErrors.timeout");
      const key = `friends.inviteErrors.${code || "unknown"}`;
      const message = t(key);
      return message === key ? t("friends.inviteErrors.unknown") : message;
    },
    [t],
  );

  const settleInvite = useCallback((recipientId: string) => {
    const timer = answerTimersRef.current.get(recipientId);
    if (timer !== undefined) window.clearTimeout(timer);
    answerTimersRef.current.delete(recipientId);
    releaseGameInviteResults([recipientId]);
    setSendingInviteIds((prev) => prev.filter((id) => id !== recipientId));
  }, []);

  const markInviteSent = useCallback((recipientId: string) => {
    setSentInviteIds((prev) =>
      prev.includes(recipientId) ? prev : [...prev, recipientId],
    );

    const timer = window.setTimeout(() => {
      setSentInviteIds((prev) => prev.filter((id) => id !== recipientId));
    }, SENT_INVITE_RESET_MS);
    sentTimersRef.current.push(timer);
  }, []);

  useEffect(() => {
    if (!friendSocket) return;

    const handleResult = (result: GameInviteResult) => {
      const recipientId = result?.recipientId;
      if (!recipientId || !answerTimersRef.current.has(recipientId)) return;

      settleInvite(recipientId);

      if (result.ok) {
        markInviteSent(recipientId);
        return;
      }

      if (result.notified === "telegram") {
        toast.success(t("friends.inviteNotifiedTelegram"));
        return;
      }

      toast.warning(inviteReason(result.code));
    };

    const handleDisconnect = () => {
      const waiting = [...answerTimersRef.current.keys()];
      if (waiting.length === 0) return;
      for (const recipientId of waiting) settleInvite(recipientId);
      toast.warning(inviteReason("offline"));
    };

    friendSocket.on("gameInviteResult", handleResult);
    friendSocket.on("disconnect", handleDisconnect);

    return () => {
      friendSocket.off("gameInviteResult", handleResult);
      friendSocket.off("disconnect", handleDisconnect);
    };
  }, [friendSocket, inviteReason, markInviteSent, settleInvite, t]);

  const handleInvite = useCallback(
    async (recipientId: string) => {
      countFeature("share.invite");
      if (accessMode === "invite") {
        const members = hostRef.current?.members ?? [];
        const nickname =
          friends.find((friend) => friend.user?._id === recipientId)?.user
            .nickname ?? "";
        if (!members.some((member) => member.userId === recipientId)) {
          const added = await updateHost({
            members: withMember(members, { userId: recipientId, nickname }),
          });
          if (!added) return;
        }
        if (!isOpenForGuests) {
          toast.success(t("share.panel.members.added", { name: nickname }));
          return;
        }
      }

      if (!friendSocket || !isOpenForGuests) return;
      if (!shareState.slug || !shareState.sessionId) return;
      if (answerTimersRef.current.has(recipientId)) return;

      if (!friendSocket.connected) {
        toast.warning(t("friends.operationErrors.offline"));
        return;
      }

      if (!isServer && !ownPresence.versionCode) {
        toast.warning(inviteReason("unpublished_version"));
        return;
      }

      claimGameInviteResults([recipientId]);
      answerTimersRef.current.set(
        recipientId,
        window.setTimeout(() => {
          settleInvite(recipientId);
          toast.warning(inviteReason("timeout"));
        }, INVITE_ANSWER_TIMEOUT_MS),
      );
      setSendingInviteIds((prev) =>
        prev.includes(recipientId) ? prev : [...prev, recipientId],
      );

      friendSocket.emit("gameInvite", {
        recipientId,
        target: {
          type: "world",
          slug: shareState.slug,
          sessionId: shareState.sessionId,
          publicAddress: shareState.publicAddress,
          visibility: shareState.visibility,
        },
      });
    },
    [
      accessMode,
      friendSocket,
      friends,
      hostRef,
      inviteReason,
      isOpenForGuests,
      isServer,
      ownPresence.versionCode,
      settleInvite,
      shareState.publicAddress,
      shareState.sessionId,
      shareState.slug,
      shareState.visibility,
      t,
      updateHost,
    ],
  );

  if (!isOpen) return null;
  if (!canCurrentAccountManageShare(shareOwnerAccountKey, selectedAccount)) {
    return null;
  }

  const stageCopy = (): { title: string; description: string } => {
    switch (stage) {
      case "accountUnsupported":
        return {
          title: t("share.panel.stage.accountUnsupported.title"),
          description: t("share.panel.stage.accountUnsupported.description"),
        };
      case "offline":
        return {
          title: t("share.panel.stage.offline.title"),
          description: t("share.panel.stage.offline.description"),
        };
      case "noGame":
        return {
          title: t("share.panel.stage.noGame.title"),
          description: t("share.panel.stage.noGame.description"),
        };
      case "needsWorld":
        return {
          title: t("share.panel.stage.needsWorld.title"),
          description: t("share.panel.stage.needsWorld.description"),
        };
      case "ready":
        return isServer
          ? {
              title: t("share.panel.stage.serverReady.title"),
              description: t("share.panel.stage.serverReady.description"),
            }
          : {
              title: t("share.panel.stage.ready.title"),
              description: t("share.panel.stage.ready.description"),
            };
      case "starting":
        return {
          title: t("share.panel.stage.starting.title"),
          description: t("share.panel.stage.starting.description"),
        };
      case "open":
        return {
          title: t("share.panel.stage.open.title"),
          description:
            shareState.visibility === "public"
              ? t("share.panel.stage.open.descriptionPublic")
              : t("share.panel.stage.open.description"),
        };
      case "recovering":
        return {
          title: t("share.panel.stage.recovering.title"),
          description: t("share.panel.stage.recovering.description"),
        };
      case "conflict":
        return {
          title: t("share.panel.stage.conflict.title"),
          description: t("share.panel.stage.conflict.description"),
        };
      default:
        return {
          title: t("share.panel.stage.failed.title"),
          description:
            getShareErrorText(t, shareState.lastError) ||
            t("share.panel.stage.failed.description"),
        };
    }
  };

  const hintText = (hint: ShareHint): string => {
    switch (hint) {
      case "openToLan":
        return t("share.panel.hint.openToLan");
      case "startGame":
        return t("share.panel.hint.startGame");
      case "signIn":
        return t("share.panel.hint.signIn");
      case "checkInternet":
        return t("share.panel.hint.checkInternet");
      case "stopOtherSession":
        return t("share.panel.hint.stopOtherSession");
      case "updateLauncher":
        return t("share.panel.hint.updateLauncher");
      case "closeAndReopen":
        return t("share.panel.hint.closeAndReopen");
      case "retry":
        return t("share.panel.hint.retry");
      default:
        return "";
    }
  };

  const { title, description } = stageCopy();
  const hint = hintText(
    getShareHint(stage, shareState.lastError?.code, isShareLive(shareState)),
  );
  const showHowTo: ShareStage[] = ["noGame", "needsWorld"];
  const isFriendsReachable = !!friendSocket && isFriendsConnected;
  const hasPresenceCode = isServer || !!ownPresence.versionCode;
  const isCollectingMembers = accessMode === "invite" && !isOpenForGuests;
  const canInvite = isCollectingMembers
    ? hasTarget && pendingAction === null
    : isOpenForGuests && isFriendsReachable && hasPresenceCode;
  const inviteNote = isCollectingMembers
    ? t("share.panel.members.collectHint")
    : !isOpenForGuests
      ? isBusy
        ? t("share.panel.invite.waiting")
        : t("share.panel.invite.notOpen")
      : !isFriendsReachable
        ? t("share.panel.invite.offlineSocket")
        : !hasPresenceCode
          ? t("friends.inviteErrors.unpublished_version")
          : "";
  const targetEntry = shareState.target ?? shareState.candidate;
  const targetLabel = targetEntry
    ? isServer
      ? t("share.panel.target.server", { name: targetEntry.versionName })
      : `${targetEntry.versionName} #${targetEntry.instance}`
    : null;
  const members = host?.members ?? [];
  const removedGuests = host?.removed ?? [];
  const targetPort =
    shareState.target?.localPort ?? shareState.candidate?.localPort;

  const uptime =
    isOpenForGuests && shareState.lastAuthOkAt
      ? formatShareUptime(elapsedSince(shareState.lastAuthOkAt, nowMs))
      : undefined;

  const isVisibilityLocked =
    pendingAction !== null || isBusy || !isAccountEligible;
  const visibility = resolveVisibilityView(shareState, draftVisibility);
  const effectiveAccessLabel =
    visibility.effective === "public"
      ? t("share.panel.access.public")
      : host?.inviteOnly
        ? t("share.panel.access.invite")
        : t("share.panel.access.friends");

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="grid h-auto max-h-none w-[26rem] max-w-none grid-rows-[auto_minmax(0,1fr)_auto] gap-0 rounded-none rounded-l-2xl border-l border-border bg-surface-1 p-0 ring-0 sm:max-w-none"
        style={{
          top: "env(titlebar-area-height, 0px)",
          left: "auto",
          right: 0,
          bottom: 0,
        }}
      >
        <DialogHeader className="flex-row items-center gap-2 border-b border-border px-4 py-2.5">
          <Radio className="size-4 shrink-0 text-faint" />
          <Hint content={t("share.title")} variant="text" truncatedOnly>
            <DialogTitle className="min-w-0 flex-1 truncate pr-0 text-sm">
              {t("share.title")}
            </DialogTitle>
          </Hint>
          <Hint content={t("share.panel.close")}>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("share.panel.close")}
              onClick={onClose}
            >
              <X />
            </Button>
          </Hint>
        </DialogHeader>

        <div className="flex min-h-0 flex-col">
          <div className="border-b border-border bg-surface-2">
            <ShareStatus
              tone={tone}
              title={title}
              description={description}
              steps={steps}
              isBusy={isBusy}
              meta={uptime}
              isServer={isServer}
            />
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 py-3">
            {targetLabel && (
              <div className="flex h-10 shrink-0 items-center gap-2 rounded-lg border border-border bg-surface-2 px-2.5">
                {isServer ? (
                  <ServerIcon className="size-3.5 shrink-0 text-faint" />
                ) : (
                  <Users className="size-3.5 shrink-0 text-faint" />
                )}
                <Hint content={targetLabel} variant="text" truncatedOnly>
                  <span className="min-w-0 flex-1 truncate text-xs">
                    {targetLabel}
                  </span>
                </Hint>
                {typeof targetPort === "number" && (
                  <span className="shrink-0 font-mono text-2xs tabular-nums text-faint">
                    :{targetPort}
                  </span>
                )}
              </div>
            )}

            {showHowTo.includes(stage) && (
              <div className="shrink-0 rounded-lg border border-border bg-surface-2 p-2.5">
                <p className="mb-1.5 text-xs font-medium">
                  {t("share.panel.howTo.title")}
                </p>
                <ol className="grid gap-1 text-xs leading-4 text-muted-foreground">
                  <li className="flex gap-2">
                    <span className="shrink-0 font-mono text-faint">1</span>
                    {t("share.panel.howTo.one")}
                  </li>
                  <li className="flex gap-2">
                    <span className="shrink-0 font-mono text-faint">2</span>
                    {t("share.panel.howTo.two")}
                  </li>
                  <li className="flex gap-2">
                    <span className="shrink-0 font-mono text-faint">3</span>
                    {t("share.panel.howTo.three")}
                  </li>
                </ol>
              </div>
            )}

            <Section
              className="shrink-0"
              icon={<Shield className="size-3.5" />}
              title={t("share.panel.access.title")}
            >
              <SegmentedControl
                value={accessMode}
                stretch
                disabled={isVisibilityLocked}
                ariaLabel={t("share.panel.access.title")}
                options={(["friends", "invite", "public"] as ShareAccessMode[]).map(
                  (value) => ({
                    value,
                    label:
                      value === "public"
                        ? t("share.panel.access.publicShort")
                        : t(`share.panel.access.${value}`),
                  }),
                )}
                onChange={(value) => void handleAccess(value)}
              />
              <p
                className={cn(
                  "text-xs leading-4",
                  visibility.effective === "public"
                    ? "text-warning"
                    : "text-muted-foreground",
                )}
              >
                {visibility.isApplying
                  ? t("share.panel.access.applying", {
                      access: effectiveAccessLabel,
                    })
                  : visibility.effective === "public"
                    ? t("share.panel.access.publicHint")
                    : accessMode === "invite"
                      ? t("share.panel.access.inviteHint")
                      : t("share.panel.access.friendsHint")}
              </p>
              <ShareSeatLimit
                value={host?.maxGuests ?? 0}
                disabled={isVisibilityLocked || !hasTarget}
                onChange={(maxGuests) => {
                  countFeature("share.seats");
                  void updateHost({ maxGuests });
                }}
              />
              {serverAllowlistOn && (
                <p className="text-xs leading-4 text-warning">
                  {t("share.panel.target.allowlistOn")}
                </p>
              )}
            </Section>

            {accessMode === "invite" && (
              <Section
                className="shrink-0"
                icon={<UserCheck className="size-3.5" />}
                title={t("share.panel.members.title")}
                count={members.length}
              >
                <ScrollArea className="max-h-[6.5rem]">
                  <ShareMemberList
                    members={members}
                    friends={friends}
                    joinedIds={joinedUserIds}
                    disabled={pendingAction !== null || !hasTarget}
                    onRemove={(member) => void handleRemoveMember(member)}
                  />
                </ScrollArea>
                {host?.apiSynced === false && (
                  <p className="text-xs leading-4 text-warning">
                    {t("share.panel.members.localOnly")}
                  </p>
                )}
              </Section>
            )}

            {isOpenForGuests && accessMode !== "invite" && (
              <Section
                className="shrink-0"
                icon={<Globe className="size-3.5" />}
                title={
                  isServer
                    ? t("share.panel.address.titleServer")
                    : t("share.panel.address.title")
                }
                action={
                  address &&
                  visibility.effective === "public" && (
                    <span className="flex items-center gap-1">
                      {!redact.active && (
                        <Hint
                          content={
                            isAddressRevealed
                              ? t("share.panel.address.hide")
                              : t("share.panel.address.reveal")
                          }
                        >
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label={
                              isAddressRevealed
                                ? t("share.panel.address.hide")
                                : t("share.panel.address.reveal")
                            }
                            onClick={() =>
                              setIsAddressRevealed((prev) => !prev)
                            }
                          >
                            {isAddressRevealed ? <EyeOff /> : <Eye />}
                          </Button>
                        </Hint>
                      )}
                      <Hint content={t("share.panel.address.copy")}>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={t("share.panel.address.copy")}
                          onClick={() => void handleCopyAddress()}
                        >
                          <Copy />
                        </Button>
                      </Hint>
                    </span>
                  )
                }
              >
                {visibility.effective === "public" && address ? (
                  <Hint
                    content={
                      isAddressRevealed && !redact.active
                        ? address.raw
                        : address.masked
                    }
                    variant="text"
                    truncatedOnly
                  >
                    <p className="truncate rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 font-mono text-xs text-muted-foreground">
                      {isAddressRevealed && !redact.active
                        ? address.raw
                        : address.masked}
                    </p>
                  </Hint>
                ) : (
                  <p className="text-xs leading-4 text-muted-foreground">
                    {t("share.panel.address.friends")}
                  </p>
                )}
              </Section>
            )}

            {(health.isDegraded || health.isHeartbeatLost || diagnostic) && (
              <Hint
                content={
                  diagnostic
                    ? t(`share.streamDiagnostic.reasons.${diagnostic.reason}`, {
                        defaultValue: diagnostic.reason.replace(/[_-]+/g, " "),
                      })
                    : undefined
                }
                className="max-w-64"
              >
                <div className="flex shrink-0 items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-2.5 py-2 text-left">
                  <AlertTriangle className="mt-px size-3.5 shrink-0 text-warning" />
                  <p className="min-w-0 text-xs leading-4 text-warning">
                    {health.isHeartbeatLost
                      ? t("share.panel.health.heartbeatLost")
                      : health.isDegraded
                        ? t("share.panel.health.degraded")
                        : t("share.panel.health.streamDropped")}
                  </p>
                </div>
              </Hint>
            )}

            {(isOpenForGuests ||
              guestRows.length > 0 ||
              removedGuests.length > 0) && (
              <Section
                className="shrink-0"
                icon={<Users className="size-3.5" />}
                title={t("share.panel.guests.title")}
                count={guestRows.length}
                action={
                  host && host.maxGuests > 0 ? (
                    <span className="font-mono text-3xs whitespace-nowrap tabular-nums text-faint">
                      {t("share.panel.seats.taken", {
                        taken: guestRows.length,
                        total: host.maxGuests,
                      })}
                    </span>
                  ) : undefined
                }
              >
                <ScrollArea className="max-h-[7.5rem]">
                  <ShareGuestList
                    rows={guestRows}
                    removed={removedGuests}
                    nowMs={nowMs}
                    isOpenForGuests={isOpenForGuests}
                    disabled={!shareState.sessionId}
                    onKick={(row, name) => void handleKick(row, name)}
                    onRestore={(guest) =>
                      void api.share.restoreGuest(guest).then((result) => {
                        if (!result.ok) reportError(result.error);
                      })
                    }
                  />
                </ScrollArea>
              </Section>
            )}

            <Section
              className={
                inviteCandidates.length === 0 ? "shrink-0" : "min-h-36 flex-1"
              }
              icon={<Users className="size-3.5" />}
              title={t("share.panel.invite.title")}
              count={invitableCount}
              action={
                friends.length > 6 ? (
                  <span className="relative flex items-center">
                    <Search className="pointer-events-none absolute left-2 size-3 text-faint" />
                    <Input
                      value={inviteQuery}
                      onChange={(event) => setInviteQuery(event.target.value)}
                      placeholder={t("share.panel.invite.search")}
                      className="h-6 w-32 pl-6 text-xs"
                    />
                  </span>
                ) : undefined
              }
            >
              {inviteNote && (
                <p className="shrink-0 px-1 text-xs leading-4 text-faint">
                  {inviteNote}
                </p>
              )}

              {inviteCandidates.length === 0 ? (
                <Empty className="gap-2 border-0 bg-transparent p-3">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Users />
                    </EmptyMedia>
                    <EmptyDescription>
                      {friends.length === 0
                        ? t("share.panel.invite.empty")
                        : t("share.panel.invite.notFound")}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <ScrollArea className="min-h-0 flex-1">
                  <ShareInviteList
                    candidates={inviteCandidates}
                    disabled={!canInvite}
                    onInvite={(id) => void handleInvite(id)}
                    includeOffline={accessMode === "invite"}
                    actionLabel={
                      isCollectingMembers
                        ? t("share.panel.members.add")
                        : undefined
                    }
                  />
                </ScrollArea>
              )}
            </Section>
          </div>
        </div>

        <div className="grid gap-2 border-t border-border bg-surface-2 px-4 py-3">
          {hint && !showHowTo.includes(stage) && (
            <p className="text-xs leading-4 text-muted-foreground">{hint}</p>
          )}

          {primaryKind === "stop" ? (
            isConfirmingStop ? (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  className="h-11"
                  disabled={pendingAction !== null}
                  onClick={() => setIsConfirmingStop(false)}
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  variant="destructive"
                  className="h-11"
                  disabled={pendingAction !== null}
                  onClick={() => void handleStop()}
                >
                  {pendingAction === "stop" ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Check />
                  )}
                  {t("share.panel.stopConfirm")}
                </Button>
              </div>
            ) : (
              <Button
                variant="destructive"
                className="h-11 w-full"
                disabled={pendingAction !== null}
                onClick={() => {
                  if (guestRows.length > 0) {
                    setIsConfirmingStop(true);
                    return;
                  }
                  void handleStop();
                }}
              >
                {pendingAction === "stop" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Square />
                )}
                {t("share.panel.stop")}
              </Button>
            )
          ) : (
            <Button
              className="h-11 w-full"
              disabled={primaryKind !== "start" || pendingAction !== null}
              onClick={() => void handleStart()}
            >
              {pendingAction === "start" || primaryKind === "busy" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Radio />
              )}
              {primaryKind === "busy"
                ? t("share.panel.starting")
                : t("share.panel.start")}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
