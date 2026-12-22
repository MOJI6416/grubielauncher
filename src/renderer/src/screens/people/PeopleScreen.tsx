import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { ILocalFriend } from "@/types/ILocalFriend";
import type { IModpack } from "@/types/Backend";
import type { Version } from "@renderer/classes/Version";
import type {
  JoinFriendWorldParams,
  JoinOutcome,
  RunGameParams,
} from "@renderer/features/launch/types";
import {
  accountAtom,
  accountsAtom,
  activeFriendSharesAtom,
  authDataAtom,
  friendSocketAtom,
  groupInvitesAtom,
  groupUnreadsAtom,
  groupsAtom,
  groupsLoadFailedAtom,
  isFriendsConnectedAtom,
  isRunningAtom,
  localFriendsAtom,
  mutedGroupsAtom,
  openGroupChatIdAtom,
  ownPresenceAtom,
  pendingFriendChatAtom,
  pendingFriendRequestAtom,
  selectedFriendAtom,
  selectedVersionAtom,
  shareOwnerAccountKeyAtom,
  shareStateAtom,
  versionsAtom,
  voiceCallAtom,
  voiceSessionMetaAtom,
} from "@renderer/stores/atoms";
import { currentRouteAtom } from "@renderer/navigation/store";
import { navigate } from "@renderer/navigation/navigate";
import type { PeopleSection } from "@renderer/navigation/routes";
import {
  accountIdentity,
  isSameAccount,
} from "@renderer/features/accounts/identity";
import { openNewInstance } from "@renderer/features/instances/newInstance";
import { canCurrentAccountManageShare } from "@renderer/utilities/shareAccount";
import { refreshActiveFriendShares } from "@renderer/utilities/friendShares";
import { joinGroupByCode } from "@renderer/utilities/groupJoin";
import {
  groupsSettledForAtom,
} from "@renderer/features/friends/groups";
import { showFailureToast } from "@renderer/utilities/failures";
import {
  lazyWithPreload,
  schedulePreload,
} from "@renderer/utilities/lazyPreload";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import { Panel } from "@renderer/components/layout/Panel";
import { GroupsTab } from "@renderer/features/voice/GroupsTab";
import { ConversationPanel } from "@renderer/features/friends/ConversationPanel";
import { ChatSkeleton } from "@renderer/features/friends/ChatSkeleton";
import { FriendsListPanel } from "@renderer/features/friends/FriendsListPanel";
import { PeopleStartPanel } from "@renderer/features/friends/PeopleStartPanel";
import { RequestsPanel } from "@renderer/features/friends/RequestsPanel";
import { describePresence } from "@renderer/features/friends/FriendRow";
import type { FriendMenuActions } from "@renderer/features/friends/FriendMenuItems";
import {
  AddFriendPopover,
  addFriendOpenAtom,
  type AddFriendFormProps,
} from "@renderer/features/friends/AddFriend";
import {
  requestVoiceCall,
  voiceDialingAtom,
} from "@renderer/features/voice/dialing";
import { GroupsOverview } from "@renderer/features/voice/GroupsOverview";
import { buildGroupList } from "@renderer/features/voice/groupList";
import { peopleLinkState } from "@renderer/features/friends/connectionState";
import { readFriendDrafts } from "@renderer/features/friends/friendDrafts";
import {
  pinnedFriendsAtom,
  saveFriendMarks,
  toggleMark,
  watchedFriendsAtom,
} from "@renderer/features/friends/friendMarks";
import { groupMentionsAtom } from "@renderer/features/friends/groupUnreads";
import { groupUnreadTotal } from "@renderer/features/friends/peopleHub";
import { isFriendsLinkReplacedAtom } from "@renderer/features/friends/unreadStore";
import {
  buildFriendList,
  type FriendFilter,
  type FriendSort,
} from "@renderer/features/friends/friendsList";
import {
  loadPeoplePrefs,
  savePeoplePrefs,
} from "@renderer/features/friends/peoplePrefs";
import {
  normalizeFriendLookup,
  validateFriendLookup,
} from "@renderer/features/friends/friendLookup";
import { sortRequests } from "@renderer/features/friends/friendUpdates";
import { toggleMutedFriend } from "@renderer/features/friends/muteFriend";
import { useVoicePing } from "@renderer/features/voice/useVoicePing";
import { useFriendCode } from "@renderer/features/friends/useFriendCode";
import { useFriendsRealtime } from "@renderer/features/friends/useFriendsRealtime";
import { useGameInvite } from "@renderer/features/friends/useGameInvite";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import type { MsFriend, MsFriendsError } from "@/shared/msFriends";
import { useMsFriends } from "@renderer/features/friends/useMsFriends";
import {
  listMsFriends,
  msLoadError,
} from "@renderer/features/friends/msFriendsModel";
import { shareGuestLinksAtom } from "@renderer/features/share/guestLinks";
import { openPlayTogether } from "@renderer/features/share/togetherRoute";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { countFeature } from "@renderer/features/usage/usage";
import { PeopleTabBar, peopleTabs } from "./PeopleTabBar";
import { TogetherSkeleton } from "./PeopleSkeleton";

const api = window.api;

const LazyPlayTogether = lazyWithPreload(() =>
  import("@renderer/features/share/PlayTogether").then((module) => ({
    default: module.PlayTogether,
  })),
);

const LazyGroupChat = lazyWithPreload(() =>
  import("@renderer/features/voice/GroupChatModal").then((module) => ({
    default: module.GroupChatModal,
  })),
);

export function PeopleScreen({
  runGame,
  joinFriendWorld,
}: {
  runGame: (params: RunGameParams) => Promise<void>;
  joinFriendWorld: (params: JoinFriendWorldParams) => Promise<JoinOutcome>;
}) {
  const { t } = useTranslation();
  const redact = useRedact();

  const route = useAtomValue(currentRouteAtom);
  const [account, setAccount] = useAtom(accountAtom);
  const [accounts, setAccounts] = useAtom(accountsAtom);
  const authData = useAtomValue(authDataAtom);
  const versions = useAtomValue(versionsAtom);
  const isRunning = useAtomValue(isRunningAtom);
  const socket = useAtomValue(friendSocketAtom);
  const isConnected = useAtomValue(isFriendsConnectedAtom);
  const [isReplaced, setIsReplaced] = useAtom(isFriendsLinkReplacedAtom);
  const [pinnedFriends, setPinnedFriends] = useAtom(pinnedFriendsAtom);
  const [watchedFriends, setWatchedFriends] = useAtom(watchedFriendsAtom);
  const activeShares = useAtomValue(activeFriendSharesAtom);
  const ownPresence = useAtomValue(ownPresenceAtom);
  const shareState = useAtomValue(shareStateAtom);
  const guestLinks = useAtomValue(shareGuestLinksAtom);
  const msFriends = useMsFriends(account);
  const [msRemoveTarget, setMsRemoveTarget] = useState<MsFriend | null>(null);
  const shareOwnerAccountKey = useAtomValue(shareOwnerAccountKeyAtom);
  const groups = useAtomValue(groupsAtom);
  const groupsSettledFor = useAtomValue(groupsSettledForAtom);
  const groupsLoadFailed = useAtomValue(groupsLoadFailedAtom);
  const groupInvites = useAtomValue(groupInvitesAtom);
  const groupUnreads = useAtomValue(groupUnreadsAtom);
  const groupMentions = useAtomValue(groupMentionsAtom);
  const mutedGroups = useAtomValue(mutedGroupsAtom);
  const voiceCall = useAtomValue(voiceCallAtom);
  const dialing = useAtomValue(voiceDialingAtom);
  const voiceSession = useAtomValue(voiceSessionMetaAtom);

  const [localFriends, setLocalFriends] = useAtom(localFriendsAtom);
  const [openGroupChatId, setOpenGroupChatId] = useAtom(openGroupChatIdAtom);
  const [pendingFriendChat, setPendingFriendChat] = useAtom(
    pendingFriendChatAtom,
  );
  const [pendingFriendRequest, setPendingFriendRequest] = useAtom(
    pendingFriendRequestAtom,
  );
  const setSelectedFriend = useSetAtom(selectedFriendAtom);
  const setSelectedVersion = useSetAtom(selectedVersionAtom);
  const setAddFriendOpen = useSetAtom(addFriendOpenAtom);

  const section: PeopleSection =
    route.name === "people" ? (route.section ?? "friends") : "friends";
  const routePeerId = route.name === "people" ? route.peerId : undefined;

  const [prefs, setPrefs] = useState(loadPeoplePrefs);
  const [query, setQuery] = useState("");
  const [lookupValue, setLookupValue] = useState("");
  const [removeTargetId, setRemoveTargetId] = useState<string | null>(null);
  const reportMsFailure = useCallback(
    (error: MsFriendsError | null) => {
      if (error) {
        toast.error(t(`friends.microsoft.errors.${error}`), {
          description:
            t(`friends.microsoft.errorHints.${error}`, { defaultValue: "" }) ||
            undefined,
        });
      }
      return !error;
    },
    [t],
  );
  const queuedRequestRef = useRef<string[]>([]);
  const unreadAtOpenRef = useRef<{ id?: string; count: number }>({ count: 0 });

  const accountKey = account ? accountIdentity(account) : "";

  const realtime = useFriendsRealtime({
    socket,
    accountKey,
    ownUserId: authData?.sub,
    openFriendId: routePeerId,
  });

  const {
    friends,
    requests,
    unread,
    previews,
    typingIds,
    markRead,
    sendFriendRequest,
  } = realtime;

  const voicePing = useVoicePing(socket);

  const friendCode = useFriendCode(account?.accessToken, authData ?? undefined);

  const canManageShare = canCurrentAccountManageShare(
    shareOwnerAccountKey,
    account,
  );

  const gameInvite = useGameInvite({
    socket,
    ownPresence,
    shareState,
    canManageShare,
  });

  useEffect(() => {
    return schedulePreload(
      [LazyGroupChat.preload, LazyPlayTogether.preload],
      900,
    );
  }, []);

  useEffect(() => {
    if (!account?.accessToken) return;
    void refreshActiveFriendShares();
  }, [account?.accessToken]);

  const sharesByHost = useMemo(
    () => new Map(activeShares.map((share) => [share.hostUserId, share])),
    [activeShares],
  );

  const mutedIds = useMemo(
    () =>
      new Set(
        localFriends.filter((entry) => entry.isMuted).map((entry) => entry.id),
      ),
    [localFriends],
  );

  const pinnedIds = useMemo(() => new Set(pinnedFriends), [pinnedFriends]);

  const drafts = useMemo(
    () => readFriendDrafts(authData?.sub),
    [authData?.sub, isConnected, previews, routePeerId],
  );

  const list = useMemo(
    () =>
      buildFriendList({
        friends,
        shares: sharesByHost,
        unread,
        muted: mutedIds,
        previews,
        typing: typingIds,
        pinned: pinnedIds,
        drafts,
        activeId: routePeerId,
        query,
        filter: prefs.filter,
        sort: prefs.sort,
      }),
    [
      friends,
      sharesByHost,
      unread,
      mutedIds,
      previews,
      typingIds,
      pinnedIds,
      drafts,
      routePeerId,
      query,
      prefs.filter,
      prefs.sort,
    ],
  );

  const fullList = useMemo(
    () =>
      buildFriendList({
        friends,
        shares: sharesByHost,
        unread,
        muted: mutedIds,
        previews,
        typing: typingIds,
        pinned: pinnedIds,
        query: "",
        filter: "all",
        sort: "activity",
      }),
    [friends, sharesByHost, unread, mutedIds, previews, typingIds, pinnedIds],
  );

  const entryById = useMemo(
    () =>
      new Map(fullList.entries.map((entry) => [entry.friend.user._id, entry])),
    [fullList.entries],
  );

  const activeEntry = routePeerId ? entryById.get(routePeerId) : undefined;

  const voiceRooms = useMemo(
    () =>
      buildGroupList(groups, {
        activeRoomId:
          voiceSession.state === "disconnected"
            ? undefined
            : voiceSession.roomId,
        unreads: groupUnreads,
        mutedIds: mutedGroups,
      }).filter((entry) => entry.voiceCount > 0),
    [groups, groupUnreads, mutedGroups, voiceSession.roomId, voiceSession.state],
  );

  const { incoming, outgoing } = useMemo(
    () => sortRequests(requests),
    [requests],
  );

  const versionsByShareCode = useMemo(() => {
    const map = new Map<string, Version>();
    for (const version of versions) {
      const code = version.version.shareCode;
      if (code) map.set(code, version);
    }
    return map;
  }, [versions]);

  const shareableVersions = useMemo(
    () => versions.filter((version) => version.version.shareCode),
    [versions],
  );

  useEffect(() => {
    setSelectedFriend(routePeerId ?? "");

    return () => setSelectedFriend("");
  }, [routePeerId, setSelectedFriend]);

  if (unreadAtOpenRef.current.id !== routePeerId) {
    unreadAtOpenRef.current = {
      id: routePeerId,
      count: routePeerId ? unread[routePeerId] || 0 : 0,
    };
  }

  const goToSection = useCallback((next: PeopleSection, peerId?: string) => {
    navigate({ name: "people", section: next, peerId });
  }, []);

  const openConversation = useCallback(
    (friendId: string) => {
      unreadAtOpenRef.current = { id: friendId, count: unread[friendId] || 0 };
      markRead(friendId);
      setOpenGroupChatId(null);
      goToSection("friends", friendId);
    },
    [goToSection, markRead, setOpenGroupChatId, unread],
  );

  useEffect(() => {
    if (!pendingFriendChat) return;
    if (!friends.some((friend) => friend.user._id === pendingFriendChat))
      return;

    openConversation(pendingFriendChat);
    setPendingFriendChat(null);
  }, [friends, openConversation, pendingFriendChat, setPendingFriendChat]);

  useEffect(() => {
    if (!pendingFriendRequest || !socket) return;

    if (!isConnected) {
      if (queuedRequestRef.current.includes(pendingFriendRequest)) return;
      queuedRequestRef.current = [
        ...queuedRequestRef.current,
        pendingFriendRequest,
      ];
      goToSection("friends");
      toast.warning(t("friends.requestQueued"), {
        description: t("friends.serverOffline"),
      });
      return;
    }

    const queued = queuedRequestRef.current.filter(
      (id) => id !== pendingFriendRequest,
    );
    if (!sendFriendRequest(pendingFriendRequest)) return;

    queuedRequestRef.current = [];
    for (const id of queued) sendFriendRequest(id);

    setPendingFriendRequest(null);
    goToSection("friends");
    setAddFriendOpen(true);
  }, [
    goToSection,
    isConnected,
    pendingFriendRequest,
    sendFriendRequest,
    setAddFriendOpen,
    setPendingFriendRequest,
    socket,
    t,
  ]);

  const saveLocalFriends = useCallback(
    async (next: ILocalFriend[]) => {
      if (!account) return false;

      const previous = localFriends;
      setLocalFriends(next);

      try {
        const conf = await api.accounts.load();
        if (!conf) throw new Error("accounts:load returned nothing");

        const nextAccounts = accounts.map((entry) =>
          isSameAccount(entry, account) ? { ...entry, friends: next } : entry,
        );

        const saved = await api.accounts.save(
          nextAccounts,
          conf.lastPlayed ?? null,
        );
        if (!saved) throw new Error("accounts:save returned false");

        setAccounts(nextAccounts);
        setAccount((current) =>
          current && isSameAccount(current, account)
            ? { ...current, friends: next }
            : current,
        );

        return true;
      } catch (error) {
        setLocalFriends(previous);
        showFailureToast(t("friends.muteSaveError"), error, {
          channels: ["accounts:"],
        });
        return false;
      }
    },
    [
      account,
      accounts,
      localFriends,
      setAccount,
      setAccounts,
      setLocalFriends,
      t,
    ],
  );

  const handleInvite = useCallback(
    (friendId: string) => {
      if (!entryById.has(friendId)) return;
      gameInvite.invite(friendId);
    },
    [entryById, gameInvite.invite],
  );

  const handleJoin = useCallback(
    (friendId: string) => {
      const entry = entryById.get(friendId);
      if (!entry?.friend.isOnline) return;

      const versionCode = entry.presence.joinVersionCode;
      if (!versionCode) {
        toast.warning(t("friends.buildNotPublished"), {
          description: t("friends.buildNotPublishedHint"),
        });
        return;
      }

      void joinFriendWorld({
        versionCode,
        hostNickname: entry.friend.user.nickname,
        hostUserId: friendId,
        slug: entry.share?.slug,
        address: entry.friend.serverAddress || undefined,
      });
    },
    [entryById, joinFriendWorld, t],
  );

  const { warnIfOffline } = realtime;

  const handleStartCall = useCallback(
    (friendId: string) => {
      if (warnIfOffline()) return;
      if (requestVoiceCall(friendId)) countFeature("voice.call");
    },
    [warnIfOffline],
  );

  const handleViewProfile = useCallback((userId: string) => {
    navigate({ name: "profile", userId });
  }, []);

  const handleToggleMute = useCallback(
    async (friendId: string) => {
      const { next, isMuted } = toggleMutedFriend(localFriends, friendId);
      const saved = await saveLocalFriends(next);
      if (!saved) return;

      toast.success(
        isMuted
          ? t("friends.notificationDisabled")
          : t("friends.notificationEnabled"),
      );
    },
    [localFriends, saveLocalFriends, t],
  );

  const handleTogglePin = useCallback(
    (friendId: string) => {
      const next = toggleMark(pinnedFriends, friendId);
      setPinnedFriends(next);
      saveFriendMarks("pinned", accountKey, next);
    },
    [accountKey, pinnedFriends, setPinnedFriends],
  );

  const isWatched = useCallback(
    (friendId: string) => watchedFriends.includes(friendId),
    [watchedFriends],
  );

  const handleToggleWatch = useCallback(
    (friendId: string) => {
      const next = toggleMark(watchedFriends, friendId);
      setWatchedFriends(next);
      saveFriendMarks("watched", accountKey, next);

      if (!next.includes(friendId)) return;
      toast.success(t("friends.watchSaved"), {
        subject: entryById.get(friendId)?.friend.user.nickname,
      });
    },
    [accountKey, entryById, setWatchedFriends, t, watchedFriends],
  );

  const handleReconnect = useCallback(() => {
    setIsReplaced(false);
    socket?.connect();
  }, [setIsReplaced, socket]);

  const handleCopyNickname = useCallback(
    async (friendId: string) => {
      const entry = entryById.get(friendId);
      if (!entry) return;

      await copyWithFeedback(entry.friend.user.nickname);
    },
    [entryById],
  );

  const handleInviteToVoice = useCallback(
    (friendId: string) => {
      if (!socket || voiceSession.state !== "connected") return;

      const group = groups.find((item) => item._id === voiceSession.roomId);
      if (!group) return;
      if (warnIfOffline()) return;

      if ((group.members ?? []).some((member) => member._id === friendId)) {
        voicePing.ping(friendId, group._id);
        return;
      }

      socket.emit("groupInvite", { recipientId: friendId, groupId: group._id });
    },
    [
      groups,
      socket,
      voicePing,
      voiceSession.roomId,
      voiceSession.state,
      warnIfOffline,
    ],
  );

  const lookupProblem = useMemo(
    () =>
      validateFriendLookup(lookupValue, {
        ownUserId: authData?.sub,
        ownFriendCode: friendCode.code,
        friends: friends.map((friend) => ({
          id: friend.user._id,
          friendCode: friend.user.friendCode,
        })),
        requests: requests.map((request) => ({
          id: request.user._id,
          friendCode: request.user.friendCode,
        })),
      }),
    [authData?.sub, friendCode.code, friends, lookupValue, requests],
  );

  const handleSendRequest = useCallback(() => {
    const normalized = normalizeFriendLookup(lookupValue);
    if (!normalized || lookupProblem) return;

    realtime.sendFriendRequest(normalized);
  }, [lookupProblem, lookupValue, realtime]);

  useEffect(() => {
    if (realtime.sentRequests === 0) return;
    setLookupValue("");
  }, [realtime.sentRequests]);

  const handlePlayModpack = useCallback(
    async (modpack: IModpack, version?: Version) => {
      if (version) {
        setSelectedVersion(version);
        await runGame({ version });
        return;
      }

      openNewInstance({ modpack });
    },
    [runGame, setSelectedVersion],
  );

  const handleAcceptChatGroupInvite = useCallback(
    async (code: string) => {
      await joinGroupByCode(code, t);
    },
    [t],
  );

  const updatePrefs = useCallback(
    (patch: { filter?: FriendFilter; sort?: FriendSort }) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        savePeoplePrefs(next);
        return next;
      });
    },
    [],
  );

  const setFilter = useCallback(
    (filter: FriendFilter) => updatePrefs({ filter }),
    [updatePrefs],
  );

  const setSort = useCallback(
    (sort: FriendSort) => updatePrefs({ sort }),
    [updatePrefs],
  );

  const removeTarget = removeTargetId
    ? entryById.get(removeTargetId)
    : undefined;
  const chatGroup = openGroupChatId
    ? groups.find((group) => group._id === openGroupChatId)
    : undefined;

  const linkState = peopleLinkState({
    hasSocket: Boolean(socket),
    isConnected,
    isReplaced,
  });

  const msVisible = useMemo(
    () =>
      listMsFriends(
        msFriends.snapshot?.friends ?? [],
        friends,
        query,
        prefs.filter,
      ),
    [msFriends.snapshot, friends, query, prefs.filter],
  );
  const msIncomingCount = msFriends.snapshot?.incoming.length ?? 0;
  const requestsBadge =
    incoming.length + groupInvites.length + msIncomingCount;

  const tabs = peopleTabs(t, {
    friends: realtime.unreadTotal,
    groups: groupUnreadTotal(groupUnreads, mutedGroups, groupMentions),
    requests: requestsBadge,
  });

  const addFriendProps: AddFriendFormProps = {
    lookupValue,
    lookupProblem,
    isSending: realtime.isSendingRequest,
    isSignedOut: linkState === "signedOut",
    onLookupChange: setLookupValue,
    onSend: handleSendRequest,
    outgoing,
    pendingRequestIds: realtime.pendingRequestIds,
    onCancelRequest: realtime.rejectRequest,
    onViewProfile: handleViewProfile,
    ms: msFriends.isAvailable
      ? {
          outgoing: msFriends.snapshot?.outgoing ?? [],
          pending: msFriends.pending,
          onRemove: (profileId) =>
            void msFriends.act("remove", { profileId }).then(reportMsFailure),
          onSend: async (name) => {
            const ok = reportMsFailure(await msFriends.act("add", { name }));
            if (ok) {
              toast.success(t("friends.microsoft.sent"), { subject: name });
            }
            return ok;
          },
        }
      : undefined,
    code: friendCode,
    t,
  };

  const openAddFriendForm = () => setAddFriendOpen(true);

  const isFriendsLoading = realtime.isInitialLoading && friends.length === 0;
  const isListVisible =
    friends.length > 0 ||
    realtime.isInitialLoading ||
    (msFriends.snapshot?.friends.length ?? 0) > 0;

  const isCallBusy = voiceCall.status !== "idle" || dialing !== null;
  const isInGroupVoice =
    voiceSession.state === "connected" &&
    groups.some((group) => group._id === voiceSession.roomId);

  const menuActions = useMemo<FriendMenuActions>(
    () => ({
      onInvite: handleInvite,
      onStartCall: handleStartCall,
      onInviteToVoice: isInGroupVoice ? handleInviteToVoice : undefined,
      onViewProfile: handleViewProfile,
      onToggleMute: (id) => void handleToggleMute(id),
      onTogglePin: handleTogglePin,
      onToggleWatch: handleToggleWatch,
      isWatched,
      onCopyNickname: handleCopyNickname,
      onRemove: setRemoveTargetId,
    }),
    [
      handleCopyNickname,
      handleInvite,
      handleInviteToVoice,
      handleStartCall,
      handleToggleMute,
      handleTogglePin,
      handleToggleWatch,
      handleViewProfile,
      isInGroupVoice,
      isWatched,
    ],
  );

  const linkLabel =
    linkState === "online"
      ? t("friends.online")
      : linkState === "connecting"
        ? t("friends.connecting")
        : linkState === "elsewhere"
          ? t("friends.signedInElsewhere")
          : t("friends.sessionLost");

  const hasNoGroups =
    groups.length === 0 &&
    (!account?.accessToken ||
      groupsLoadFailed ||
      groupsSettledFor === accountKey);

  return (
    <>
      <section className="flex h-full min-h-0 flex-col gap-4">
        <div className="flex shrink-0 flex-col gap-1">
          <PageHeader
            title={t("shell.nav.people")}
            meta={
              <span className="flex items-center gap-2">
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    linkState === "online"
                      ? "bg-success"
                      : linkState === "signedOut"
                        ? "bg-destructive"
                        : "bg-warning",
                  )}
                />
                {linkLabel}
                {linkState === "elsewhere" && (
                  <Button size="xs" variant="outline" onClick={handleReconnect}>
                    {t("friends.connectHere")}
                  </Button>
                )}
              </span>
            }
            actions={
              <AddFriendPopover
                {...addFriendProps}
                trigger="button"
                align="end"
              />
            }
          />
          <PeopleTabBar
            tabs={tabs}
            active={section}
            label={t("shell.nav.people")}
            onSelect={(next) => goToSection(next)}
          />
        </div>

        <div role="tabpanel" className="flex min-h-0 flex-1 gap-4">
          {section === "together" ? (
            <Suspense fallback={<TogetherSkeleton />}>
              <LazyPlayTogether />
            </Suspense>
          ) : section === "requests" ? (
            <RequestsPanel
              isLoading={realtime.isInitialLoading}
              isSignedOut={linkState === "signedOut"}
              listError={realtime.listError}
              onReload={realtime.reloadFriends}
              onSignIn={() => navigate({ name: "accounts" })}
              groupInvites={groupInvites}
              incoming={incoming}
              pendingRequestIds={realtime.pendingRequestIds}
              onAddFriend={openAddFriendForm}
              onAccept={realtime.acceptRequest}
              onReject={realtime.rejectRequest}
              onAcceptGroupInvite={realtime.acceptGroupInvite}
              onDeclineGroupInvite={realtime.declineGroupInvite}
              onViewProfile={handleViewProfile}
              ms={
                msFriends.isAvailable
                  ? {
                      incoming: msFriends.snapshot?.incoming ?? [],
                      pending: msFriends.pending,
                      onAccept: (profileId) =>
                        void msFriends
                          .act("accept", { profileId })
                          .then(reportMsFailure),
                      onRemove: (profileId) =>
                        void msFriends
                          .act("remove", { profileId })
                          .then(reportMsFailure),
                    }
                  : undefined
              }
              t={t}
            />
          ) : section === "groups" && hasNoGroups ? (
            <Panel className="flex-1" bodyClassName="flex flex-col p-2">
              <GroupsTab />
            </Panel>
          ) : section === "groups" ? (
            <>
              <Panel className="w-[300px] shrink-0" bodyClassName="flex flex-col p-2">
                <GroupsTab />
              </Panel>

              {chatGroup ? (
                <Suspense fallback={<ChatSkeleton variant="group" />}>
                  <LazyGroupChat
                    key={chatGroup._id}
                    group={chatGroup}
                    onPlayModpack={handlePlayModpack}
                    onClose={() => setOpenGroupChatId(null)}
                  />
                </Suspense>
              ) : (
                <GroupsOverview voiceRooms={voiceRooms} t={t} />
              )}
            </>
          ) : (
            <>
              {isListVisible && (
                <FriendsListPanel
                  list={list}
                  query={query}
                  filter={prefs.filter}
                  sort={prefs.sort}
                  isLoading={isFriendsLoading}
                  activeFriendId={routePeerId}
                  isGameRunning={isRunning}
                  isCallBusy={isCallBusy}
                  ownUserId={authData?.sub}
                  voiceRoomId={
                    voiceSession.state !== "disconnected"
                      ? voiceSession.roomId
                      : undefined
                  }
                  onQueryChange={setQuery}
                  onFilterChange={setFilter}
                  onSortChange={setSort}
                  onOpenChat={openConversation}
                  onJoin={handleJoin}
                  {...menuActions}
                  msFriends={msVisible}
                  msError={
                    query || prefs.filter !== "all"
                      ? undefined
                      : msLoadError(msFriends.snapshot, msFriends.error)
                  }
                  guestLinks={guestLinks}
                  onCopyMsNickname={(name) => void copyWithFeedback(name)}
                  onRemoveMsFriend={setMsRemoveTarget}
                  t={t}
                />
              )}

              {activeEntry ? (
                <ConversationPanel
                  key={activeEntry.friend.user._id}
                  entry={activeEntry}
                  socket={socket}
                  account={account ?? undefined}
                  ownUserId={authData?.sub}
                  isConnected={isConnected}
                  isCallBusy={isCallBusy}
                  voiceRoomId={
                    voiceSession.state !== "disconnected"
                      ? voiceSession.roomId
                      : undefined
                  }
                  unreadAtOpen={unreadAtOpenRef.current.count}
                  groups={groups}
                  shareableVersions={shareableVersions}
                  versionsByShareCode={versionsByShareCode}
                  presenceText={describePresence(
                    activeEntry,
                    t,
                    redact.active,
                  )}
                  isPeerTyping={typingIds.has(activeEntry.friend.user._id)}
                  onTyping={realtime.notifyTyping}
                  onStopTyping={realtime.notifyStopTyping}
                  onStartCall={() =>
                    handleStartCall(activeEntry.friend.user._id)
                  }
                  menuActions={menuActions}
                  onClose={() =>
                    navigate(
                      { name: "people", section: "friends" },
                      { replace: true },
                    )
                  }
                  onPlayModpack={handlePlayModpack}
                  onAcceptGroupInvite={handleAcceptChatGroupInvite}
                  t={t}
                />
              ) : routePeerId && isFriendsLoading ? (
                <ChatSkeleton />
              ) : (
                <PeopleStartPanel
                  entries={fullList.entries}
                  hasFriends={friends.length > 0}
                  isSignedOut={linkState === "signedOut"}
                  isLoading={isFriendsLoading}
                  listError={realtime.listError}
                  onReloadFriends={realtime.reloadFriends}
                  onSignIn={() => navigate({ name: "accounts" })}
                  isGameRunning={isRunning}
                  versionsByShareCode={versionsByShareCode}
                  voiceRooms={voiceRooms}
                  requestCount={requestsBadge}
                  onOpenRequests={() => goToSection("requests")}
                  onAddFriend={openAddFriendForm}
                  t={t}
                />
              )}
            </>
          )}
        </div>
      </section>

      {removeTarget && (
        <Confirmation
          title={t("friends.deleteQuestion", {
            nickname: removeTarget.friend.user.nickname,
          })}
          content={[{ text: t("friends.deleteLoss") }]}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setRemoveTargetId(null),
            },
            {
              text: t("friends.deleteAction"),
              color: "danger",
              loading: realtime.removingFriendId === removeTargetId,
              onClick: () => {
                const id = removeTarget.friend.user._id;
                realtime.removeFriend(id);
                setRemoveTargetId(null);
                if (routePeerId === id) {
                  navigate(
                    { name: "people", section: "friends" },
                    { replace: true },
                  );
                }
              },
            },
          ]}
          onClose={() => setRemoveTargetId(null)}
        />
      )}

      {msRemoveTarget && (
        <Confirmation
          title={t("friends.microsoft.removeQuestion", {
            nickname: msRemoveTarget.name,
          })}
          content={[
            {
              text: t("friends.microsoft.removeAlert", {
                nickname: msRemoveTarget.name,
              }),
            },
          ]}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setMsRemoveTarget(null),
            },
            {
              text: t("friends.deleteAction"),
              color: "danger",
              loading: msFriends.pending.includes(msRemoveTarget.profileId),
              onClick: () => {
                const target = msRemoveTarget;
                void msFriends
                  .act("remove", { profileId: target.profileId })
                  .then((error) => {
                    reportMsFailure(error);
                    setMsRemoveTarget(null);
                  });
              },
            },
          ]}
          onClose={() => setMsRemoveTarget(null)}
        />
      )}

      {gameInvite.inviteGuide && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) gameInvite.closeGuide();
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{gameInvite.inviteGuide.title}</DialogTitle>
              {gameInvite.inviteGuide.steps.length === 0 && (
                <DialogDescription>
                  {gameInvite.inviteGuide.description}
                </DialogDescription>
              )}
            </DialogHeader>
            {gameInvite.inviteGuide.steps.length > 0 && (
              <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-foreground marker:text-faint">
                {gameInvite.inviteGuide.steps.map((step, index) => (
                  <li key={`${index}-${step}`}>{step}</li>
                ))}
              </ol>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={gameInvite.closeGuide}>
                {t("common.close")}
              </Button>
              {gameInvite.inviteGuide.canOpenShare && (
                <Button
                  onClick={() => {
                    gameInvite.closeGuide();
                    countFeature("share.entry");
                    openPlayTogether();
                  }}
                >
                  {t("friends.openSharePanel")}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
