import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { toast } from "@renderer/utilities/toast";
import {
  ArrowLeft,
  BellOff,
  Copy,
  Crown,
  EllipsisVertical,
  Headphones,
  Link2,
  Loader2,
  MessageSquare,
  RotateCcw,
  UserPlus,
} from "@/components/icons";
import {
  AccountHead,
  HeadDot,
  PlayerHead,
  type HeadFace,
} from "@renderer/features/accounts/AccountHead";
import { useFaceLookup } from "@renderer/features/accounts/faceDirectory";
import { Hint } from "@renderer/components/Hint";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import type { IGroup, IGroupUser } from "@/types/Voice";
import {
  accountAtom,
  authDataAtom,
  friendRequestsAtom,
  friendSocketAtom,
  friendsAtom,
  openGroupChatIdAtom,
  voiceCallAtom,
  voiceSessionMetaAtom,
} from "@renderer/stores/atoms";
import { expectGroupLoss, loadGroups } from "@renderer/features/friends/groups";
import { openFriendChat } from "@renderer/features/friends/ServerFriends";
import { isDmRoomWith } from "@renderer/features/friends/voiceRoom";
import {
  requestVoiceCall,
  voiceDialingAtom,
} from "@renderer/features/voice/dialing";
import {
  groupInitials,
  sortGroupMembers,
} from "@renderer/features/voice/groupList";
import {
  groupPermissions,
  invitableFriends,
  memberActions,
  memberContacts,
  type MemberAction,
  type MemberContact,
} from "@renderer/features/voice/permissions";
import {
  groupConfirmCopy,
  type GroupConfirmKind,
} from "@renderer/features/voice/groupConfirmations";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import {
  consumeRecentFailure,
  showFailureToast,
} from "@renderer/utilities/failures";
import { isMemberLimitFailure } from "@renderer/utilities/groupJoin";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { buildGroupInviteUrl } from "@renderer/utilities/packShare";
import { GroupPack } from "./GroupPack";
import { GroupMemberMenuItems } from "./GroupMemberMenu";
import { GroupMenuItems, type GroupMenuIntent } from "./GroupMenuItems";
import { VoiceJoinButton } from "./VoiceRooms";
import {
  askToBlock,
  blockedIdsAtom,
  canBlockAtom,
  unblockUser,
} from "@renderer/features/friends/blockedUsers";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { countFeature } from "@renderer/features/usage/usage";
import { navigate } from "@renderer/navigation/navigate";

const api = window.api;
const INVITE_TIMEOUT_MS = 15000;

function SectionLabel({
  children,
  count,
  action,
}: {
  children: string;
  count?: number;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex h-6 shrink-0 items-center gap-1.5 px-1">
      <span className="text-xs font-medium text-muted-foreground">
        {children}
      </span>
      {count !== undefined && (
        <span className="text-xs text-faint tabular-nums">{count}</span>
      )}
      {action && <span className="ml-auto flex items-center">{action}</span>}
    </div>
  );
}

function MemberRow({
  member,
  face,
  isOwner,
  isSelf,
  isOnline,
  isInVoice,
  isBlocked,
  contacts,
  actions,
  isCallDisabled,
  onContact,
  onAction,
  t,
}: {
  member: IGroupUser;
  face: HeadFace;
  isOwner: boolean;
  isSelf: boolean;
  isOnline: boolean;
  isInVoice: boolean;
  isBlocked: boolean;
  contacts: MemberContact[];
  actions: MemberAction[];
  isCallDisabled: boolean;
  onContact: (contact: MemberContact) => void;
  onAction: (action: MemberAction) => void;
  t: TFunction;
}) {
  const menu = { contacts, actions, isCallDisabled, onContact, onAction, t };
  const note = isBlocked
    ? t("friends.block.badge")
    : isInVoice
      ? t("voice.inVoiceNow")
      : isSelf
        ? t("voice.you")
        : "";

  const row = (
    <div className="group flex h-11 min-w-0 items-center gap-2 rounded-lg px-2 transition-colors hover:bg-row-hover has-[[data-state=open]]:bg-row-hover">
      <AccountHead
        account={face}
        size={28}
        badge={
          <HeadDot
            className={cn(
              "ring-surface-2",
              isOnline ? "bg-success" : "bg-faint",
            )}
          />
        }
      />

      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <Hint content={member.nickname} variant="text" truncatedOnly>
            <span className="min-w-0 truncate text-sm">{member.nickname}</span>
          </Hint>
          {isOwner && <Crown className="size-3 shrink-0 text-warning" />}
        </span>
        {note && (
          <Hint content={note} variant="text" truncatedOnly>
            <span className="block truncate text-xs text-muted-foreground">
              {note}
            </span>
          </Hint>
        )}
      </span>

      <DropdownMenu>
        <Hint content={t("groups.memberActions")}>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-7 shrink-0 text-muted-foreground opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
              aria-label={t("groups.memberActions")}
            >
              <EllipsisVertical className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
        </Hint>
        <DropdownMenuContent align="end">
          <GroupMemberMenuItems menu="dropdown" {...menu} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      <ContextMenuContent>
        <GroupMemberMenuItems menu="context" {...menu} />
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function GroupPanel({
  group,
  isActiveRoom,
  isBusy,
  voiceIdentities,
  isMuted,
  canInviteToGame,
  onBack,
  onJoinVoice,
  onLeaveVoice,
  onToggleMute,
  onInviteToGame,
  initialIntent,
}: {
  group: IGroup;
  isActiveRoom: boolean;
  isBusy: boolean;
  voiceIdentities: string[];
  isMuted: boolean;
  canInviteToGame: boolean;
  onBack: () => void;
  onJoinVoice: () => void;
  onLeaveVoice: () => void;
  onToggleMute: () => void;
  onInviteToGame: () => void;
  initialIntent?: GroupMenuIntent;
}) {
  const account = useAtomValue(accountAtom);
  const authData = useAtomValue(authDataAtom);
  const friends = useAtomValue(friendsAtom);
  const friendRequests = useAtomValue(friendRequestsAtom);
  const voiceCall = useAtomValue(voiceCallAtom);
  const dialing = useAtomValue(voiceDialingAtom);
  const voiceSession = useAtomValue(voiceSessionMetaAtom);
  const blockedIds = useAtomValue(blockedIdsAtom);
  const canBlock = useAtomValue(canBlockAtom);
  const socket = useAtomValue(friendSocketAtom);
  const setChatGroupId = useSetAtom(openGroupChatIdAtom);
  const { t } = useTranslation();
  const redact = useRedact();

  const [renameValue, setRenameValue] = useState<string | null>(
    initialIntent === "rename" ? group.name : null,
  );
  const [isRenaming, setRenaming] = useState(false);
  const [confirm, setConfirm] = useState<{
    kind: GroupConfirmKind;
    member?: IGroupUser;
  } | null>(
    initialIntent === "leave" || initialIntent === "delete"
      ? { kind: initialIntent }
      : null,
  );
  const [isInviteOpen, setInviteOpen] = useState(false);
  const [inviteStates, setInviteStates] = useState<
    Record<string, "sending" | "sent">
  >({});
  const inviteTimersRef = useRef(new Map<string, number>());

  const accessToken = account?.accessToken || "";
  const selfId = authData?.sub || "";
  const permissions = groupPermissions(group);
  const faceOf = useFaceLookup();

  const clearInviteTimer = useCallback((recipientId: string) => {
    const timer = inviteTimersRef.current.get(recipientId);
    if (timer === undefined) return;
    window.clearTimeout(timer);
    inviteTimersRef.current.delete(recipientId);
  }, []);

  useEffect(() => {
    const timers = inviteTimersRef.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (!socket) return;

    const onResult = (result: {
      ok?: boolean;
      code?: string;
      recipientId?: string;
    }) => {
      const recipientId = result?.recipientId;
      if (!recipientId || !inviteTimersRef.current.has(recipientId)) return;

      clearInviteTimer(recipientId);
      const delivered = result.ok === true || result.code === "invite_exists";

      setInviteStates((prev) => {
        if (prev[recipientId] === undefined) return prev;

        const next = { ...prev };
        if (delivered) next[recipientId] = "sent";
        else delete next[recipientId];

        return next;
      });
    };

    const onDisconnect = () => {
      const waiting = [...inviteTimersRef.current.keys()];
      if (waiting.length === 0) return;
      for (const recipientId of waiting) clearInviteTimer(recipientId);
      setInviteStates((prev) =>
        Object.fromEntries(
          Object.entries(prev).filter(([, state]) => state === "sent"),
        ),
      );
      toast.warning(t("friends.toastErrors.offline"));
    };

    socket.on("groupInviteResult", onResult);
    socket.on("disconnect", onDisconnect);

    return () => {
      socket.off("groupInviteResult", onResult);
      socket.off("disconnect", onDisconnect);
    };
  }, [clearInviteTimer, socket, t]);

  const startInvite = (recipientId: string, nickname: string) => {
    if (inviteTimersRef.current.has(recipientId)) return;

    socket?.emit("groupInvite", { recipientId, groupId: group._id });
    setInviteStates((prev) => ({ ...prev, [recipientId]: "sending" }));
    inviteTimersRef.current.set(
      recipientId,
      window.setTimeout(() => {
        inviteTimersRef.current.delete(recipientId);
        setInviteStates((prev) => {
          if (prev[recipientId] !== "sending") return prev;
          const next = { ...prev };
          delete next[recipientId];
          return next;
        });
        toast.warning(t("groups.inviteTimeout"), {
          subject: nickname,
          description: t("friends.toastErrors.timeout"),
        });
      }, INVITE_TIMEOUT_MS),
    );
  };

  const onlineIds = useMemo(
    () =>
      new Set(
        friends
          .filter((friend) => friend.isOnline)
          .map((friend) => friend.user._id),
      ),
    [friends],
  );

  const members = useMemo(
    () =>
      sortGroupMembers(group.members, {
        ownerId: group.owner._id,
        selfId,
        onlineIds,
        inVoice: voiceIdentities,
      }),
    [group.members, group.owner._id, onlineIds, selfId, voiceIdentities],
  );

  const invitees = useMemo(
    () => invitableFriends(friends, group),
    [friends, group],
  );

  const friendIds = useMemo(
    () => new Set(friends.map((friend) => friend.user._id)),
    [friends],
  );
  const requestedIds = useMemo(
    () => new Set(friendRequests.map((request) => request.user._id)),
    [friendRequests],
  );

  const handleContact = (contact: MemberContact, member: IGroupUser) => {
    const memberId = member._id;
    if (contact === "block") {
      askToBlock({ id: memberId, nickname: member.nickname });
      return;
    }
    if (contact === "unblock") {
      unblockUser({ id: memberId, nickname: member.nickname });
      return;
    }
    if (contact === "profile") {
      navigate({ name: "profile", userId: memberId });
      return;
    }
    if (contact === "message") {
      openFriendChat(memberId);
      return;
    }
    if (!socket?.connected) {
      toast.warning(t("friends.toastErrors.offline"));
      return;
    }
    if (contact === "call") {
      if (requestVoiceCall(memberId)) countFeature("voice.call");
      return;
    }
    countFeature("friends.add");
    socket.emit("friendRequest", { friendId: memberId });
  };

  const memberKeys = useMemo(
    () => new Set(group.members.map((member) => member._id)),
    [group.members],
  );
  const bannedKeys = useMemo(
    () => new Set(group.banned.map((banned) => banned._id)),
    [group.banned],
  );

  const voiceMembers = voiceIdentities
    .map((identity) => group.members.find((member) => member._id === identity))
    .filter((member): member is IGroupUser => Boolean(member));

  const voiceCount = Math.max(
    group.participantCount ?? 0,
    voiceIdentities.length,
  );
  const voiceUnnamed = Math.max(0, voiceCount - voiceMembers.length);

  const runAction = async (
    promise: Promise<unknown>,
    channel: string,
    successKey?: string,
  ) => {
    const result = await promise;
    if (!result) {
      showFailureToast(t("groups.actionError"), undefined, {
        channels: [channel],
      });
      return false;
    }
    void loadGroups();
    if (successKey) toast.success(t(successKey));
    return true;
  };

  const handleCopy = (value: string) => void copyWithFeedback(value);

  const handleRename = async () => {
    if (isRenaming) return;

    const name = (renameValue ?? "").trim();
    if (!name) return;

    if (name === group.name) {
      setRenameValue(null);
      return;
    }

    setRenaming(true);
    try {
      const ok = await runAction(
        api.backend.groupRename(accessToken, group._id, name),
        "backend:groupRename",
      );
      if (ok) setRenameValue(null);
    } finally {
      setRenaming(false);
    }
  };

  const runConfirmed = async (kind: GroupConfirmKind, memberId: string) => {
    if (kind === "delete" || kind === "leave") {
      const isDelete = kind === "delete";
      const forgetLoss = expectGroupLoss(group._id);
      const ok = await runAction(
        isDelete
          ? api.backend.groupDelete(accessToken, group._id)
          : api.backend.groupLeave(accessToken, group._id),
        isDelete ? "backend:groupDelete" : "backend:groupLeave",
      );

      if (!ok) {
        forgetLoss();
        return;
      }
      if (isActiveRoom) onLeaveVoice();
      onBack();
      return;
    }

    if (kind === "resetCode") {
      await runAction(
        api.backend.groupResetCode(accessToken, group._id),
        "backend:groupResetCode",
        "groups.codeReset",
      );
      return;
    }

    if (kind === "transfer") {
      const channels = ["backend:groupTransferOwner"];
      const transferred = await api.backend.groupTransferOwner(
        accessToken,
        group._id,
        memberId,
      );
      if (transferred) {
        void loadGroups();
        return;
      }

      const conflict = consumeRecentFailure({ channels, status: 409 });
      if (isMemberLimitFailure(conflict?.message)) {
        toast.warning(t("groups.memberLimitReached"), {
          description: t("groups.memberLimitReachedHint"),
        });
        return;
      }
      showFailureToast(t("groups.actionError"), undefined, { channels });
      return;
    }

    if (kind === "kick") {
      await runAction(
        api.backend.groupKickMember(accessToken, group._id, memberId),
        "backend:groupKickMember",
        "groups.kicked",
      );
      return;
    }

    await runAction(
      api.backend.groupBanMember(accessToken, group._id, memberId),
      "backend:groupBanMember",
      "groups.banApplied",
    );
  };

  const handleConfirm = async () => {
    if (!confirm) return;

    try {
      await runConfirmed(confirm.kind, confirm.member?._id ?? "");
    } finally {
      setConfirm(null);
    }
  };

  const copy = confirm ? groupConfirmCopy(confirm.kind) : null;
  const copyValues = {
    name: group.name,
    group: group.name,
    nickname: confirm?.member?.nickname ?? "",
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex shrink-0 items-center gap-2">
        <Hint content={t("shell.back")}>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7 shrink-0"
            onClick={onBack}
            aria-label={t("shell.back")}
          >
            <ArrowLeft className="size-4" />
          </Button>
        </Hint>

        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-xs font-semibold text-muted-foreground">
          {groupInitials(group.name)}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            <Hint content={group.name} variant="text" truncatedOnly>
              <span className="min-w-0 truncate text-sm font-medium">
                {group.name}
              </span>
            </Hint>
            {isMuted && <BellOff className="size-3 shrink-0 text-faint" />}
          </span>
          <Hint
            content={
              group.isOwner ? t("groups.youAreOwner") : t("groups.youAreMember")
            }
            variant="text"
            truncatedOnly
          >
            <span className="block truncate text-xs text-muted-foreground">
              {group.isOwner
                ? t("groups.youAreOwner")
                : t("groups.youAreMember")}
            </span>
          </Hint>
        </span>

        <Hint content={t("groups.chat")}>
          <Button
            size="icon-sm"
            variant="ghost"
            className="size-7 shrink-0"
            onClick={() => setChatGroupId(group._id)}
            aria-label={t("groups.chat")}
          >
            <MessageSquare className="size-4" />
          </Button>
        </Hint>

        <DropdownMenu>
          <Hint content={t("groups.groupActions")}>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-7 shrink-0"
                aria-label={t("groups.groupActions")}
              >
                <EllipsisVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="end" className="min-w-56">
            <GroupMenuItems
              menu="dropdown"
              group={group}
              isActiveRoom={isActiveRoom}
              isBusy={isBusy}
              isMuted={isMuted}
              canInviteToGame={canInviteToGame}
              actions={{
                onOpenChat: () => setChatGroupId(group._id),
                onJoinVoice,
                onLeaveVoice,
                onToggleMute,
                onInviteToGame,
                onIntent: (intent) => {
                  if (intent === "rename") setRenameValue(group.name);
                  else setConfirm({ kind: intent });
                },
              }}
              t={t}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div
        className={cn(
          "flex shrink-0 flex-col gap-2 rounded-lg border p-2",
          isActiveRoom
            ? "border-success/40 bg-success/10"
            : "border-border bg-surface-2",
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Headphones
            className={cn(
              "size-4 shrink-0",
              voiceCount > 0 ? "text-success" : "text-faint",
            )}
          />
          <Hint
            content={
              voiceCount > 0
                ? t("voice.inVoiceCount", { count: voiceCount })
                : t("voice.nobodyInVoice")
            }
            variant="text"
            truncatedOnly
          >
            <span className="min-w-0 flex-1 truncate text-sm">
              {voiceCount > 0
                ? t("voice.inVoiceCount", { count: voiceCount })
                : t("voice.nobodyInVoice")}
            </span>
          </Hint>
        </div>

        {voiceCount > 0 && (
          <div className="flex min-w-0 flex-wrap gap-1">
            {voiceMembers.map((member) => (
              <span
                key={member._id}
                className="flex min-w-0 max-w-full items-center gap-1 rounded-md bg-surface-3 py-0.5 pr-1.5 pl-0.5"
              >
                <AccountHead account={faceOf(member)} size={16} />
                <Hint content={member.nickname} variant="text" truncatedOnly>
                  <span className="min-w-0 truncate text-xs">
                    {member.nickname}
                  </span>
                </Hint>
              </span>
            ))}
            {voiceUnnamed > 0 && (
              <span className="flex shrink-0 items-center rounded-md bg-surface-3 px-1.5 py-0.5 text-xs text-muted-foreground">
                {t("voice.moreParticipants", { count: voiceUnnamed })}
              </span>
            )}
          </div>
        )}

        <VoiceJoinButton
          isActiveRoom={isActiveRoom}
          isBusy={isBusy}
          onJoin={onJoinVoice}
          className="w-full"
          t={t}
        />
      </div>

      <div className="shrink-0">
        <SectionLabel>{t("groups.inviteCode")}</SectionLabel>
        <div className="flex items-center gap-1 rounded-lg bg-surface-3 py-1 pr-1 pl-3">
          <Hint content={redact.value(group.code)} variant="text" truncatedOnly>
            <span className="min-w-0 flex-1 truncate font-mono text-sm select-all">
              {redact.value(group.code)}
            </span>
          </Hint>
          <Hint content={t("groups.copyCode")}>
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-7 shrink-0"
              onClick={() => handleCopy(group.code)}
              aria-label={t("groups.copyCode")}
            >
              <Copy className="size-3.5" />
            </Button>
          </Hint>
          <Hint content={t("groups.copyLink")}>
            <Button
              size="icon-sm"
              variant="ghost"
              className="size-7 shrink-0"
              onClick={() => handleCopy(buildGroupInviteUrl(group.code))}
              aria-label={t("groups.copyLink")}
            >
              <Link2 className="size-3.5" />
            </Button>
          </Hint>
          {permissions.canResetCode && (
            <Hint content={t("groups.resetCode")}>
              <Button
                size="icon-sm"
                variant="ghost"
                className="size-7 shrink-0"
                onClick={() => setConfirm({ kind: "resetCode" })}
                aria-label={t("groups.resetCode")}
              >
                <RotateCcw className="size-3.5" />
              </Button>
            </Hint>
          )}
        </div>
      </div>

      {group.packCode !== undefined && (group.packCode || group.isOwner) && (
        <div className="shrink-0">
          <SectionLabel>{t("groups.pack.title")}</SectionLabel>
          <GroupPack group={group} accessToken={accessToken} />
        </div>
      )}

      <SectionLabel count={group.members.length}>
        {t("groups.members")}
      </SectionLabel>

      <ScrollArea className="-mx-1 min-h-0 flex-1 px-1">
        <div className="flex flex-col">
          <RemovalList sourceKeys={memberKeys}>
            {members.map((member) => (
              <RemovalItem key={member._id} itemKey={member._id}>
                <MemberRow
                  member={member}
                  face={faceOf(member)}
                  isOwner={member._id === group.owner._id}
                  isSelf={member._id === selfId}
                  isOnline={onlineIds.has(member._id) || member._id === selfId}
                  isInVoice={voiceIdentities.includes(member._id)}
                  isBlocked={blockedIds.has(member._id)}
                  contacts={memberContacts({
                    isSelf: member._id === selfId,
                    isFriend: friendIds.has(member._id),
                    hasRequest: requestedIds.has(member._id),
                    canBlock,
                    isBlocked: blockedIds.has(member._id),
                  })}
                  actions={memberActions(group, member._id, selfId)}
                  isCallDisabled={
                    !onlineIds.has(member._id) ||
                    voiceCall.status !== "idle" ||
                    dialing !== null ||
                    isDmRoomWith(voiceSession.roomId, selfId, member._id)
                  }
                  onContact={(contact) => handleContact(contact, member)}
                  onAction={(action) =>
                    setConfirm({
                      kind: action === "transferOwner" ? "transfer" : action,
                      member,
                    })
                  }
                  t={t}
                />
              </RemovalItem>
            ))}
          </RemovalList>

          {permissions.canModerate && group.banned.length > 0 && (
            <>
              <SectionLabel count={group.banned.length}>
                {t("groups.bannedSection")}
              </SectionLabel>
              <RemovalList sourceKeys={bannedKeys}>
                {group.banned.map((banned) => (
                  <RemovalItem key={banned._id} itemKey={banned._id}>
                    <div className="flex h-11 min-w-0 items-center gap-2 rounded-lg px-2">
                      <AccountHead
                        account={faceOf(banned)}
                        size={28}
                        className="opacity-60"
                      />
                      <Hint
                        content={banned.nickname}
                        variant="text"
                        truncatedOnly
                      >
                        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                          {banned.nickname}
                        </span>
                      </Hint>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 shrink-0 text-xs"
                        onClick={() =>
                          void runAction(
                            api.backend.groupUnbanMember(
                              accessToken,
                              group._id,
                              banned._id,
                            ),
                            "backend:groupUnbanMember",
                          )
                        }
                      >
                        {t("groups.unban")}
                      </Button>
                    </div>
                  </RemovalItem>
                ))}
              </RemovalList>
            </>
          )}
        </div>
      </ScrollArea>

      <Button
        size="sm"
        variant="secondary"
        className="h-8 shrink-0"
        onClick={() => setInviteOpen(true)}
      >
        <UserPlus className="size-3.5" />
        {t("groups.inviteFriend")}
      </Button>

      <Dialog
        open={renameValue !== null}
        onOpenChange={(open) => {
          if (open || isRenaming) return;
          setRenameValue(null);
        }}
      >
        <DialogContent className="sm:w-min sm:max-w-md sm:min-w-sm">
          <DialogHeader>
            <DialogTitle>{t("groups.renameTitle")}</DialogTitle>
            <DialogDescription>{t("groups.renameHint")}</DialogDescription>
          </DialogHeader>

          <Input
            value={renameValue ?? ""}
            onChange={(event) => setRenameValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void handleRename();
            }}
            disabled={isRenaming}
            maxLength={48}
            autoFocus
          />

          <DialogFooter>
            <Button
              variant="outline"
              disabled={isRenaming}
              onClick={() => setRenameValue(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              disabled={isRenaming || !(renameValue ?? "").trim()}
              onClick={() => void handleRename()}
            >
              {isRenaming && <Loader2 className="size-3.5 animate-spin" />}
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isInviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent
          framed
          className="max-h-[min(36rem,calc(100%-2rem))] sm:max-w-sm"
        >
          <DialogHeader>
            <DialogTitle>
              {t("groups.inviteTitle", { group: group.name })}
            </DialogTitle>
            <DialogDescription>{t("groups.inviteHint")}</DialogDescription>
          </DialogHeader>

          <DialogBody className="pb-5">
            {invitees.length === 0 ? (
              <Empty className="flex-none gap-2 p-4">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <UserPlus />
                  </EmptyMedia>
                  <EmptyDescription className="text-xs leading-5">
                    {t("groups.noInvitableFriends")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="-mx-2 flex flex-col gap-0.5">
                {invitees.map((friend) => {
                  const inviteState = inviteStates[friend.user._id];

                  return (
                    <div
                      key={friend.user._id}
                      className="flex h-11 min-w-0 items-center gap-3 rounded-lg px-2 hover:bg-row-hover"
                    >
                      <PlayerHead
                        user={friend.user}
                        size={28}
                        badge={
                          <HeadDot
                            className={cn(
                              "ring-popover",
                              friend.isOnline ? "bg-success" : "bg-faint",
                            )}
                          />
                        }
                      />
                      <Hint
                        content={friend.user.nickname}
                        variant="text"
                        truncatedOnly
                      >
                        <span className="min-w-0 flex-1 truncate text-sm">
                          {friend.user.nickname}
                        </span>
                      </Hint>
                      <Button
                        size="sm"
                        variant={inviteState ? "ghost" : "secondary"}
                        className="h-7 shrink-0 text-xs"
                        disabled={Boolean(inviteState) || !socket?.connected}
                        onClick={() =>
                          startInvite(friend.user._id, friend.user.nickname)
                        }
                      >
                        {inviteState === "sending" && (
                          <Loader2 className="size-3 animate-spin" />
                        )}
                        {inviteState === "sent"
                          ? t("groups.inviteSentShort")
                          : inviteState === "sending"
                            ? t("groups.inviteSending")
                            : t("groups.invite")}
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>

      {confirm && copy && (
        <Confirmation
          title={t(copy.titleKey, copyValues)}
          reversible={copy.reversible}
          content={copy.lineKeys.map((key) => ({ text: t(key, copyValues) }))}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setConfirm(null),
            },
            {
              text: t(copy.actionKey),
              color: copy.actionColor,
              onClick: handleConfirm,
            },
          ]}
          onClose={() => setConfirm(null)}
        />
      )}
    </div>
  );
}
