import { useCallback, useEffect, useMemo, useState } from "react";
import { getDefaultStore, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import { Settings2, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";
import type { IGroup, IGroupUser } from "@/types/Voice";
import type { IModpack } from "@/types/Backend";
import type { Version } from "@renderer/classes/Version";
import {
  accountAtom,
  authDataAtom,
  friendSocketAtom,
  groupUnreadsAtom,
  groupsAtom,
  isFriendsConnectedAtom,
  openGroupChatIdAtom,
  versionsAtom,
  voiceSessionMetaAtom,
} from "@renderer/stores/atoms";
import { useFaceLookup } from "@renderer/features/accounts/faceDirectory";
import {
  ChatSurface,
  type SenderView,
} from "@renderer/features/friends/ChatSurface";
import { ChatSearchButton } from "@renderer/features/friends/ChatSearch";
import { blockedIdsAtom } from "@renderer/features/friends/blockedUsers";
import { readGroup } from "@renderer/features/friends/groupUnreads";
import { useChatSearch } from "@renderer/features/friends/useChatSearch";
import { groupInitials } from "@renderer/features/voice/groupList";
import { groupPanelIdAtom } from "@renderer/features/voice/state";
import { useGroupChat } from "@renderer/features/voice/useGroupChat";
import {
  isPackCode,
  parseGroupJoinCode,
  parsePackShareCode,
} from "@renderer/utilities/packShare";
import { joinGroupByCode } from "@renderer/utilities/groupJoin";
import {
  joinGroupVoice,
  VoiceJoinButton,
} from "@renderer/features/voice/VoiceRooms";
import { VoiceCallBar } from "@renderer/features/voice/VoiceCallBar";

const PACK_CODE_PATTERN = /^[a-fA-F0-9]{24}$/;

export function GroupChatModal({
  group,
  onPlayModpack,
  onClose,
}: {
  group: IGroup;
  onPlayModpack: (modpack: IModpack, version?: Version) => void | Promise<void>;
  onClose: () => void;
}) {
  const account = useAtomValue(accountAtom);
  const authData = useAtomValue(authDataAtom);
  const socket = useAtomValue(friendSocketAtom);
  const isConnected = useAtomValue(isFriendsConnectedAtom);
  const versions = useAtomValue(versionsAtom);
  const groups = useAtomValue(groupsAtom);
  const session = useAtomValue(voiceSessionMetaAtom);
  const setPanelGroupId = useSetAtom(groupPanelIdAtom);
  const setOpenGroupChatId = useSetAtom(openGroupChatIdAtom);
  const { t } = useTranslation();

  const [isJoiningVoice, setJoiningVoice] = useState(false);
  const [unreadAtOpen] = useState(
    () => getDefaultStore().get(groupUnreadsAtom)[group._id] || 0,
  );

  const chat = useGroupChat({
    groupId: group._id,
    socket,
    account,
    ownUserId: authData?.sub,
    isConnected,
    hasUnread: unreadAtOpen > 0,
  });

  const search = useChatSearch({ groupId: group._id, socket, isConnected });

  useEffect(
    () => () => {
      setOpenGroupChatId((current) => (current === group._id ? null : current));
    },
    [group._id, setOpenGroupChatId],
  );

  useEffect(() => {
    const clear = () => {
      if (!document.hasFocus()) return;
      readGroup(group._id);
    };
    clear();

    window.addEventListener("focus", clear);
    return () => window.removeEventListener("focus", clear);
  }, [group._id, chat.entries.length]);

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

  const membersById = useMemo(() => {
    const map = new Map<string, IGroupUser>();
    for (const member of group.members) map.set(member._id, member);
    for (const banned of group.banned) {
      if (!map.has(banned._id)) map.set(banned._id, banned);
    }
    return map;
  }, [group.banned, group.members]);

  const blockedIds = useAtomValue(blockedIdsAtom);
  const mentionCandidates = useMemo(
    () =>
      group.members
        .filter(
          (member) =>
            member._id !== authData?.sub && !blockedIds.has(member._id),
        )
        .map((member) => ({ id: member._id, nickname: member.nickname })),
    [authData?.sub, blockedIds, group.members],
  );

  const faceOf = useFaceLookup();

  const resolveSender = useCallback(
    (senderId: string): SenderView => {
      const member = membersById.get(senderId);
      return faceOf({
        _id: senderId,
        nickname: member?.nickname || t("groups.formerMember"),
      });
    },
    [faceOf, membersById, t],
  );

  const isActiveRoom =
    session.state !== "disconnected" && session.roomId === group._id;
  const voiceCount = Math.max(
    group.participantCount ?? 0,
    group.voiceParticipants?.length ?? 0,
  );

  const handleJoinVoice = async () => {
    setJoiningVoice(true);
    try {
      await joinGroupVoice(group, t);
    } finally {
      setJoiningVoice(false);
    }
  };

  const handleSend = useCallback(() => {
    const text = chat.messageText.trim();
    if (!text) return;

    const joinCode = parseGroupJoinCode(text);
    if (joinCode) {
      const sent = chat.sendBody({
        _type: "groupInvite",
        value: JSON.stringify({
          code: joinCode,
          name: groups.find((item) => item.code === joinCode)?.name ?? "",
        }),
      });
      if (sent) chat.setMessageText("");
      return;
    }

    const shareCode = parsePackShareCode(text);
    const isPack =
      PACK_CODE_PATTERN.test(shareCode) ||
      (shareCode !== text && isPackCode(shareCode));

    const sent = chat.sendBody({
      _type: isPack ? "modpack" : "text",
      value: isPack ? shareCode : chat.messageText,
    });
    if (sent) chat.setMessageText("");
  }, [chat, groups]);

  const handleAcceptGroupInvite = useCallback(
    async (code: string) => {
      await joinGroupByCode(code, t);
    },
    [t],
  );

  const sendOrWarn = (body: {
    _type: "modpack" | "groupInvite";
    value: string;
  }) => {
    if (chat.sendBody(body)) return;
    toast.error(t("friends.chatFailed"), {
      description: t("friends.serverOffline"),
    });
  };

  const header = (
    <>
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-xs font-semibold text-muted-foreground">
          {groupInitials(group.name)}
        </span>

        <div className="flex min-w-0 flex-1 flex-col">
          <Hint content={group.name} variant="text" truncatedOnly>
            <p className="min-w-0 truncate text-sm font-medium">{group.name}</p>
          </Hint>
          <Hint
            content={[
              t("groups.membersCount", { count: group.members.length }),
              voiceCount > 0
                ? t("voice.inVoiceCount", { count: voiceCount })
                : "",
            ]
              .filter(Boolean)
              .join(" · ")}
            variant="text"
            truncatedOnly
          >
            <p className="flex min-w-0 items-center gap-1 truncate text-xs text-muted-foreground">
              <span>
                {t("groups.membersCount", { count: group.members.length })}
              </span>
              {voiceCount > 0 && (
                <>
                  <span className="text-faint">·</span>
                  <span className="text-success">
                    {t("voice.inVoiceCount", { count: voiceCount })}
                  </span>
                </>
              )}
            </p>
          </Hint>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <VoiceJoinButton
            isActiveRoom={isActiveRoom}
            isBusy={isJoiningVoice}
            onJoin={() => void handleJoinVoice()}
            className="h-8"
            t={t}
          />

          <ChatSearchButton search={search} />

          <Hint content={t("groups.manage")}>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("groups.manage")}
              onClick={() => setPanelGroupId(group._id)}
            >
              <Settings2 className="size-4" />
            </Button>
          </Hint>

          <Hint content={t("common.close")}>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("common.close")}
              onClick={onClose}
            >
              <X className="size-4" />
            </Button>
          </Hint>
        </div>
      </div>
      {isActiveRoom && <VoiceCallBar />}
    </>
  );

  return (
    <ChatSurface
      entries={chat.entries}
      header={header}
      resolveSender={resolveSender}
      isLoadingHistory={chat.isLoadingHistory}
      isLoadingEarlier={chat.isLoadingEarlier}
      hasMoreHistory={chat.hasMoreHistory}
      historyError={chat.historyError}
      onReloadHistory={chat.reloadHistory}
      onLoadEarlier={chat.loadEarlier}
      isSending={chat.isUploading}
      isOffline={!isConnected}
      unreadCount={unreadAtOpen}
      canDeleteAny={group.isOwner}
      messageText={chat.messageText}
      replyMessage={chat.replyMessage}
      imageUploadProgress={chat.imageUploadProgress}
      modpacks={chat.modpacks}
      failedModpacks={chat.failedModpacks}
      goneModpacks={chat.goneModpacks}
      onRetryModpack={chat.retryModpack}
      versionsByShareCode={versionsByShareCode}
      canAttachImage={Boolean(account?.accessToken)}
      attachBuilds={shareableVersions}
      attachGroups={groups}
      emptyHint={t("groups.chatEmptyHint", { name: group.name })}
      onMessageChange={chat.setMessageText}
      onSend={handleSend}
      onSendImageFile={chat.sendImageFile}
      handoffKey={`group:${group._id}`}
      onCancelImageUpload={chat.cancelImageUpload}
      onSendSticker={(value) => chat.sendBody({ _type: "sticker", value })}
      onReply={chat.setReplyMessage}
      onCancelReply={() => chat.setReplyMessage(null)}
      onDeleteMessage={chat.deleteMessage}
      onToggleReaction={chat.toggleReaction}
      onAttachBuild={(code) => sendOrWarn({ _type: "modpack", value: code })}
      onAttachGroup={(item) =>
        sendOrWarn({
          _type: "groupInvite",
          value: JSON.stringify({ code: item.code, name: item.name }),
        })
      }
      onAcceptGroupInvite={handleAcceptGroupInvite}
      onPlayModpack={onPlayModpack}
      onRetry={chat.retry}
      onDiscard={chat.discard}
      editor={chat.editor}
      search={search}
      mentionCandidates={mentionCandidates}
    />
  );
}
