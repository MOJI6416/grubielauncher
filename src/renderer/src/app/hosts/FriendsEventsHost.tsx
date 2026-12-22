import { useEffect } from "react";
import { getDefaultStore, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import type { IFriendRequest } from "@/types/IFriend";
import { IUser } from "@/types/IUser";
import { IGroup, IGroupInvite, IVoiceCallPeer } from "@/types/Voice";
import type { IMessage } from "@/types/IMessage";
import { blockedIdsAtom } from "@renderer/features/friends/blockedUsers";
import type { MessageEdit } from "@renderer/features/friends/chatEntries";
import { isMentioned } from "@renderer/features/friends/chatMentions";
import { openGroupChat } from "@renderer/features/friends/chatHandoff";
import { isWithdrawnRequest } from "@renderer/features/friends/friendRequests";
import {
  isInviteClosed,
  shouldNotifyGroup,
} from "@renderer/features/friends/groupChanges";
import { groupPreviewOf } from "@renderer/features/friends/groupSummary";
import {
  bumpGroupUnread,
  dropGroupPreview,
  editGroupPreview,
  openGroupUnreads,
  receiveGroupsSummary,
  rememberGroupMessage,
} from "@renderer/features/friends/groupUnreads";
import { loadGroups } from "@renderer/features/friends/groups";
import { hasChatToolsAtom } from "@renderer/features/friends/serverFeatures";
import { isRepeatedSeq } from "@renderer/features/friends/unread";
import {
  accountAtom,
  authDataAtom,
  friendRequestsAtom,
  friendSocketAtom,
  groupInvitesAtom,
  groupUnreadsAtom,
  groupsAtom,
  localFriendsAtom,
  mutedGroupsAtom,
  openGroupChatIdAtom,
  selectedFriendAtom,
} from "@renderer/stores/atoms";
import { showErrorToast } from "@renderer/utilities/errorToast";
import {
  acceptGroupInvite,
  groupInviteReasonKey,
} from "@renderer/utilities/groupJoin";
import { showFailureToast } from "@renderer/utilities/failures";
import { playSound } from "@renderer/utilities/sound";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import { voiceConnect } from "@renderer/utilities/voiceClient";
import { showOverlayToast } from "@renderer/features/overlay/overlayToasts";
import { openFriendChat } from "@renderer/features/friends/ServerFriends";
import {
  SUMMARY_REFRESH_MS,
  useFriendUnreadTracker,
} from "@renderer/features/friends/unreadStore";
import { accountIdentity } from "@renderer/features/accounts/identity";
import { navigate } from "@renderer/navigation/navigate";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

export function FriendsEventsHost() {
  const { t } = useTranslation();
  const tRef = useLatestRef(t);
  const friendSocket = useAtomValue(friendSocketAtom);
  const setFriendRequests = useSetAtom(friendRequestsAtom);
  const setGroups = useSetAtom(groupsAtom);
  const setGroupInvites = useSetAtom(groupInvitesAtom);
  const localFriends = useAtomValue(localFriendsAtom);
  const localFriendsRef = useLatestRef(localFriends);
  const openGroupChatId = useAtomValue(openGroupChatIdAtom);
  const openGroupChatIdRef = useLatestRef(openGroupChatId);
  const mutedGroups = useAtomValue(mutedGroupsAtom);
  const mutedGroupsRef = useLatestRef(mutedGroups);
  const account = useAtomValue(accountAtom);
  const authData = useAtomValue(authDataAtom);
  const accountKey = account ? accountIdentity(account) : "";

  useFriendUnreadTracker({
    socket: friendSocket,
    accountKey,
    ownUserId: authData?.sub,
  });

  useEffect(() => openGroupUnreads(accountKey), [accountKey]);

  useEffect(() => {
    if (!friendSocket) return;

    const store = getDefaultStore();
    const lastGroupSeqs = new Map<string, number>();
    const groupNotifiedAt = new Map<string, number>();
    let summaryTimer: number | undefined;

    const readingGroupId = () =>
      document.hasFocus() ? openGroupChatIdRef.current : null;

    const askGroupsSummary = () => friendSocket.emit("getGroupsSummary");

    const refreshGroupsSummary = () => {
      if (!store.get(hasChatToolsAtom)) return;
      window.clearTimeout(summaryTimer);
      summaryTimer = window.setTimeout(() => {
        if (friendSocket.connected) askGroupsSummary();
      }, SUMMARY_REFRESH_MS);
    };

    const onGroupsSummary = (payload: unknown) => {
      if (!receiveGroupsSummary(payload, readingGroupId())) return;
      store.set(hasChatToolsAtom, true);
    };

    const onGroupMessageEdited = (data: MessageEdit & { groupId?: string }) => {
      if (!data?.messageId || !data.message) return;
      editGroupPreview(data.messageId, data.message);

      const isMine = isMentioned(data.mentions, store.get(authDataAtom)?.sub);
      if (isMine && data.groupId !== readingGroupId()) refreshGroupsSummary();
    };

    const onGroupMessageDeleted = (data: {
      groupId?: string;
      messageId?: string;
    }) => {
      const wasLast = dropGroupPreview(data?.messageId ?? "");
      const unread = store.get(groupUnreadsAtom)[data?.groupId ?? ""] || 0;
      if (wasLast || unread > 0) refreshGroupsSummary();
    };

    const onFriendRequest = async (data: IFriendRequest) => {
      setFriendRequests((prev) =>
        prev.some((request) => request.requestId === data.requestId)
          ? prev
          : [...prev, data],
      );

      if (data.type == "recipient") {
        toast.info(tRef.current("friends.newRequest"), {
          sound: "request",
          subject: data.user.nickname,
          action: {
            label: tRef.current("friends.openRequests"),
            onClick: () => navigate({ name: "people", section: "requests" }),
          },
        });
        await api.other.notify({
          title: tRef.current("friends.newRequest"),
          body: tRef.current("friends.sentRequest", {
            nickname: data.user.nickname,
          }),
          icon: data.user.image || "",
        });
      }

      if (data.type == "requester") {
        toast.success(tRef.current("friends.requestSent"));
      }
    };

    const onFriendRequestRemove = async (data: {
      requestId: string;
      type: "accept" | "reject";
      user: IUser;
    }) => {
      const { requestId, type, user } = data;
      const ownUserId = store.get(authDataAtom)?.sub;
      const isWithdrawn = isWithdrawnRequest(
        store.get(friendRequestsAtom).find((r) => r.requestId === requestId),
        { type, actorId: user._id },
        ownUserId,
      );

      setFriendRequests((prev) => prev.filter((r) => r.requestId != requestId));

      if (isWithdrawn) {
        if (user._id === ownUserId) {
          toast.success(tRef.current("friends.requestWithdrawn"));
        }
        return;
      }

      if (user._id != store.get(authDataAtom)?.sub) {
        const show = type == "accept" ? toast.success : toast.info;
        show(
          tRef.current(
            type == "accept"
              ? "friends.requestAccepted"
              : "friends.requestDeclined",
          ),
          {
            subject: user.nickname,
            sound: type == "accept" ? "request" : undefined,
          },
        );
        await api.other.notify({
          title: tRef.current(
            type == "accept"
              ? "friends.requestAccepted"
              : "friends.requestDeclined",
          ),
          body: tRef.current(
            type == "accept"
              ? "friends.acceptedRequest"
              : "friends.declinedRequest",
            { nickname: user.nickname },
          ),
          icon: user.image || "",
        });
      } else {
        toast.success(
          tRef.current(
            type == "accept"
              ? "friends.requestAccepted"
              : "friends.requestDeclined",
          ),
        );
      }
    };

    const onMessageNotification = async (user: IUser) => {
      const lf = localFriendsRef.current.find((x) => x.id == user._id);
      if (lf?.isMuted) return;

      if (user._id == store.get(selectedFriendAtom) && document.hasFocus()) {
        return;
      }
      playSound("message");

      const shown = await showOverlayToast({
        id: `message:${user._id}`,
        kind: "message",
        title: user.nickname,
        body: (count) => tRef.current("overlay.messages", { count }),
        face: { _id: user._id, nickname: user.nickname },
      });
      if (!shown) {
        await api.other.notify(
          {
            title: tRef.current("friends.newMessage"),
            body: tRef.current("friends.sentMessage", {
              nickname: user.nickname,
            }),
            icon: user.image || "",
          },
          { type: "friend_message", friendId: user._id },
        );
      }
      toast.info(tRef.current("friends.newMessage"), {
        sound: null,
        id: `message:${user._id}`,
        subject: user.nickname,
        action: {
          label: tRef.current("friends.openChat"),
          onClick: () => {
            countFeature("friends.toastChat");
            openFriendChat(user._id);
          },
        },
      });
    };

    const onGroupsUpdated = () => {
      void loadGroups();
      refreshGroupsSummary();
    };

    const onGroupVoiceCount = (data: {
      groupId: string;
      count: number;
      participants?: string[];
    }) => {
      if (typeof data?.groupId !== "string") return;
      setGroups((prev) =>
        prev.map((group) =>
          group._id === data.groupId
            ? {
                ...group,
                participantCount: data.count || 0,
                voiceParticipants: Array.isArray(data.participants)
                  ? data.participants
                  : [],
              }
            : group,
        ),
      );
    };

    const onGroupInvites = (data: { invites: IGroupInvite[] }) => {
      setGroupInvites(Array.isArray(data?.invites) ? data.invites : []);
    };

    const onGroupInviteReceived = async (invite: IGroupInvite) => {
      setGroupInvites((prev) =>
        prev.some((item) => item._id === invite._id) ? prev : [...prev, invite],
      );

      const lf = localFriendsRef.current.find(
        (x) => x.id == invite.inviter._id,
      );
      if (lf?.isMuted) return;
      playSound("request");

      const description = tRef.current("groupInvite.body", {
        nickname: invite.inviter.nickname,
        group: invite.group.name,
      });

      const shown = await showOverlayToast({
        id: `groupInvite:${invite._id}`,
        kind: "invite",
        title: invite.inviter.nickname,
        body: () => description,
        face: { _id: invite.inviter._id, nickname: invite.inviter.nickname },
        accept: () => acceptGroupInvite(friendSocket, invite, tRef.current),
      });

      toast.info(tRef.current("groupInvite.title"), {
        sound: null,
        subject: invite.group.name,
        description: tRef.current("groupInvite.from", {
          nickname: invite.inviter.nickname,
        }),
        action: {
          label: tRef.current("groupInvite.accept"),
          onClick: () =>
            acceptGroupInvite(friendSocket, invite, tRef.current),
        },
      });

      if (shown) return;
      await api.other.notify({
        title: tRef.current("groupInvite.title"),
        body: description,
        icon: invite.inviter.image || "",
      });
    };

    const onGroupInviteResolved = (data: {
      inviteId: string;
      accepted: boolean;
      code?: string;
      group?: IGroup;
    }) => {
      setGroupInvites((prev) =>
        prev.filter((item) => item._id !== data.inviteId),
      );
      if (!isInviteClosed(data)) friendSocket.emit("getGroupInvites");

      if (data.accepted) {
        if (data.group) {
          toast.success(tRef.current("groupInvite.joined"), {
            subject: data.group.name,
          });
        }
        void loadGroups();
        return;
      }

      if (!data.code) return;

      if (data.code === "banned") {
        toast.error(tRef.current("groups.bannedToast"));
        return;
      }

      if (data.code === "group_full") {
        toast.error(tRef.current("groups.fullToast"));
        return;
      }

      if (
        data.code === "invite_not_found" ||
        data.code === "group_not_found"
      ) {
        toast.error(tRef.current("groupInvite.gone"));
        return;
      }

      showErrorToast(tRef.current("groupInvite.acceptFailed"), {
        details: tRef.current("errors.serverCode", { code: data.code }),
      });
    };

    const onGroupMessage = async (data: {
      groupId?: string;
      message?: IMessage;
    }) => {
      const groupId = typeof data?.groupId === "string" ? data.groupId : "";
      const message = data?.message;
      if (!groupId || !message) return;

      const ownUserId = store.get(authDataAtom)?.sub;
      const senderId = message.sender;
      if (senderId === "system") return;
      if (store.get(blockedIdsAtom).has(senderId)) return;

      const group = store.get(groupsAtom).find((entry) => entry._id === groupId);
      const nickname = group?.members.find(
        (member) => member._id === senderId,
      )?.nickname;
      rememberGroupMessage(groupId, groupPreviewOf(message, nickname ?? ""));
      if (senderId === ownUserId) return;

      if (isRepeatedSeq(lastGroupSeqs.get(groupId), message.seq)) return;
      if (typeof message.seq === "number") {
        lastGroupSeqs.set(groupId, message.seq);
      }

      if (readingGroupId() === groupId) return;

      const isMention = isMentioned(message.mentions, ownUserId);
      bumpGroupUnread(groupId, isMention);

      const lf = localFriendsRef.current.find((x) => x.id == senderId);
      if (lf?.isMuted) return;
      if (!isMention && mutedGroupsRef.current.includes(groupId)) return;
      playSound("message");
      if (!group) return;

      const title = tRef.current(
        isMention ? "friends.mentioned" : "friends.newMessage",
      );
      const noticeId = `${isMention ? "mention" : "group"}:${groupId}`;

      toast.info(title, {
        sound: null,
        id: noticeId,
        subject: group.name,
        description: nickname
          ? tRef.current("groupInvite.from", { nickname })
          : undefined,
        action: {
          label: tRef.current("friends.openChat"),
          onClick: () => {
            countFeature("friends.toastChat");
            openGroupChat(groupId);
          },
        },
      });

      const shown = await showOverlayToast({
        id: noticeId,
        kind: "message",
        title: group.name,
        body: (count) =>
          isMention
            ? title
            : tRef.current("overlay.groupMessages", { count }),
        face: null,
      });
      if (shown) return;

      const now = Date.now();
      const lastAt = groupNotifiedAt.get(groupId);
      if (!isMention && !shouldNotifyGroup(lastAt, now)) return;
      groupNotifiedAt.set(groupId, now);
      await api.other.notify(
        {
          title,
          body: nickname
            ? tRef.current("groups.messageFrom", {
                nickname,
                group: group.name,
              })
            : group.name,
        },
        { type: "group_chat", groupId },
      );
    };

    const onGroupVoicePinged = async (data: {
      sender?: IVoiceCallPeer;
      group?: { _id: string; name: string };
    }) => {
      const sender = data?.sender;
      const group = data?.group;
      if (!sender?._id || !group?._id) return;

      const lf = localFriendsRef.current.find((x) => x.id == sender._id);
      if (lf?.isMuted) return;
      if (mutedGroupsRef.current.includes(group._id)) return;

      const joinVoice = async () => {
        const token = store.get(accountAtom)?.accessToken;
        if (!token) return;
        const grant = await api.backend.groupJoinVoice(token, group._id);
        if (!grant) {
          showFailureToast(tRef.current("groups.joinError"), undefined, {
            channels: ["backend:groupJoinVoice"],
          });
          return;
        }
        try {
          await voiceConnect(grant, {
            roomId: group._id,
            roomName: group.name,
            isRoomOwner: false,
          });
        } catch (error) {
          showFailureToast(tRef.current("groups.joinError"), error, {
            context: { side: "grubie" },
          });
        }
      };
      const description = tRef.current("groups.voicePingBody", {
        nickname: sender.nickname,
        group: group.name,
      });

      toast.info(tRef.current("groups.voicePingTitle"), {
        sound: null,
        subject: group.name,
        description: tRef.current("groups.voicePingFrom", {
          nickname: sender.nickname,
        }),
        action: {
          label: tRef.current("groups.voicePingJoin"),
          onClick: () => void joinVoice(),
        },
      });
      playSound("invite");
      const shown = await showOverlayToast({
        id: `voicePing:${group._id}`,
        kind: "invite",
        title: sender.nickname,
        body: () => description,
        face: { _id: sender._id, nickname: sender.nickname },
        accept: () => void joinVoice(),
      });
      if (shown) return;

      await api.other.notify(
        {
          title: tRef.current("groups.voicePingTitle"),
          body: description,
        },
        { type: "group_chat", groupId: group._id },
      );
    };

    const onGroupInviteResult = (result: { ok: boolean; code?: string }) => {
      if (result.ok) {
        toast.success(tRef.current("groups.inviteSent"));
      } else if (result.code === "invite_exists") {
        toast.info(tRef.current("groups.inviteExists"));
      } else if (result.code === "already_member") {
        toast.info(tRef.current("groups.alreadyMember"));
      } else {
        const reasonKey = groupInviteReasonKey(result.code);
        if (reasonKey) {
          toast.warning(tRef.current("friends.inviteErrors.unknown"), {
            description: tRef.current(reasonKey),
          });
          return;
        }
        showErrorToast(tRef.current("friends.inviteErrors.unknown"), {
          details: tRef.current("errors.serverCode", {
            code: result.code || "unknown",
          }),
        });
      }
    };

    friendSocket.on("friendRequest", onFriendRequest);
    friendSocket.on("friendRequestRemove", onFriendRequestRemove);
    friendSocket.on("messageNotification", onMessageNotification);
    friendSocket.on("groupsUpdated", onGroupsUpdated);
    friendSocket.on("groupVoiceCount", onGroupVoiceCount);
    friendSocket.on("groupInvites", onGroupInvites);
    friendSocket.on("groupInviteReceived", onGroupInviteReceived);
    friendSocket.on("groupInviteResolved", onGroupInviteResolved);
    friendSocket.on("groupInviteResult", onGroupInviteResult);
    friendSocket.on("groupMessage", onGroupMessage);
    friendSocket.on("groupMessageEdited", onGroupMessageEdited);
    friendSocket.on("groupMessageDeleted", onGroupMessageDeleted);
    friendSocket.on("groupsSummary", onGroupsSummary);
    friendSocket.on("connect", askGroupsSummary);
    friendSocket.on("groupVoicePinged", onGroupVoicePinged);
    if (friendSocket.connected) askGroupsSummary();

    return () => {
      window.clearTimeout(summaryTimer);
      friendSocket.off("friendRequest", onFriendRequest);
      friendSocket.off("friendRequestRemove", onFriendRequestRemove);
      friendSocket.off("messageNotification", onMessageNotification);
      friendSocket.off("groupsUpdated", onGroupsUpdated);
      friendSocket.off("groupVoiceCount", onGroupVoiceCount);
      friendSocket.off("groupInvites", onGroupInvites);
      friendSocket.off("groupInviteReceived", onGroupInviteReceived);
      friendSocket.off("groupInviteResolved", onGroupInviteResolved);
      friendSocket.off("groupInviteResult", onGroupInviteResult);
      friendSocket.off("groupMessage", onGroupMessage);
      friendSocket.off("groupMessageEdited", onGroupMessageEdited);
      friendSocket.off("groupMessageDeleted", onGroupMessageDeleted);
      friendSocket.off("groupsSummary", onGroupsSummary);
      friendSocket.off("connect", askGroupsSummary);
      friendSocket.off("groupVoicePinged", onGroupVoicePinged);
    };
  }, [
    friendSocket,
    localFriendsRef,
    mutedGroupsRef,
    openGroupChatIdRef,
    setFriendRequests,
    setGroupInvites,
    setGroups,
    tRef,
  ]);

  return null;
}
