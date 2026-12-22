import { useCallback, useMemo } from "react";
import type { TFunction } from "i18next";
import type { Socket } from "socket.io-client";
import { EllipsisVertical, PhoneCall, X } from "@/components/icons";
import {
  HeadDot,
  PlayerHead,
  accountFace,
  userFace,
} from "@renderer/features/accounts/AccountHead";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { ILocalAccount } from "@/types/Account";
import type { IModpack } from "@/types/Backend";
import type { IGroup } from "@/types/Voice";
import type { Version } from "@renderer/classes/Version";
import {
  isPackCode,
  parseGroupJoinCode,
  parsePackShareCode,
} from "@renderer/utilities/packShare";
import { Hint } from "@renderer/components/Hint";
import { VoiceCallBar } from "@renderer/features/voice/VoiceCallBar";
import { ChatSearchButton } from "./ChatSearch";
import { ChatSurface, type SenderView } from "./ChatSurface";
import { useChatSearch } from "./useChatSearch";
import { useDirectChat } from "./useDirectChat";
import { presenceDotColor } from "./presence";
import { FriendMenuItems, type FriendMenuActions } from "./FriendMenuItems";
import { isDmRoomWith } from "./voiceRoom";
import { PlatformIcon } from "./PlatformIcon";
import type { FriendEntry } from "./friendsList";

interface ConversationPanelProps {
  entry: FriendEntry;
  socket?: Socket;
  account?: ILocalAccount;
  ownUserId?: string;
  isConnected: boolean;
  isCallBusy: boolean;
  voiceRoomId?: string;
  unreadAtOpen: number;
  groups: IGroup[];
  shareableVersions: Version[];
  versionsByShareCode: Map<string, Version>;
  presenceText: string;
  isPeerTyping: boolean;
  onTyping: (friendId: string) => void;
  onStopTyping: (friendId: string) => void;
  onStartCall: () => void;
  menuActions: FriendMenuActions;
  onClose: () => void;
  onPlayModpack: (modpack: IModpack, version?: Version) => void;
  onAcceptGroupInvite: (code: string) => void;
  t: TFunction;
}

export function ConversationPanel({
  entry,
  socket,
  account,
  ownUserId,
  isConnected,
  isCallBusy,
  voiceRoomId,
  unreadAtOpen,
  groups,
  shareableVersions,
  versionsByShareCode,
  presenceText,
  isPeerTyping,
  onTyping,
  onStopTyping,
  onStartCall,
  menuActions,
  onClose,
  onPlayModpack,
  onAcceptGroupInvite,
  t,
}: ConversationPanelProps) {
  const { friend, presence } = entry;

  const chat = useDirectChat({
    friendId: friend.user._id,
    socket,
    account,
    ownUserId,
    isConnected,
    hasUnread: unreadAtOpen > 0,
    onTyping,
    onStopTyping,
  });

  const search = useChatSearch({
    friendId: friend.user._id,
    socket,
    isConnected,
  });

  const resolveSender = useCallback(
    (senderId: string): SenderView =>
      senderId === ownUserId && account
        ? accountFace(account)
        : userFace(friend.user),
    [account, friend.user, ownUserId],
  );

  const handleSend = useCallback(() => {
    const text = chat.messageText.trim();
    if (!text) return;

    const groupCode = parseGroupJoinCode(text);
    if (groupCode) {
      const sent = chat.sendBody({
        _type: "groupInvite",
        value: JSON.stringify({
          code: groupCode,
          name: groups.find((group) => group.code === groupCode)?.name ?? "",
        }),
      });
      if (sent) chat.setMessageText("");
      return;
    }

    const parsed = parsePackShareCode(text);
    const isPack = parsed !== text && isPackCode(parsed);

    const sent = chat.sendBody({
      _type: isPack ? "modpack" : "text",
      value: isPack ? parsed : text,
    });
    if (sent) chat.setMessageText("");
  }, [chat, groups]);

  const isInCall = isDmRoomWith(voiceRoomId, ownUserId, friend.user._id);
  const isCallDisabled = isCallBusy || isInCall;

  const header = useMemo(
    () => (
      <>
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-3">
          <PlayerHead
            user={friend.user}
            size={36}
            badge={<HeadDot className={presenceDotColor(presence.kind)} />}
          />

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex min-w-0 items-center gap-1.5">
              <Hint content={friend.user.nickname} variant="text" truncatedOnly>
                <p className="min-w-0 truncate text-sm font-medium">
                  {friend.user.nickname}
                </p>
              </Hint>
              <span className="shrink-0 text-faint">
                <PlatformIcon platform={friend.user.platform} />
              </span>
            </div>
            <Hint
              content={isPeerTyping ? t("friends.chatTyping") : presenceText}
              variant="text"
              truncatedOnly
            >
              <p
                className={cn(
                  "min-w-0 truncate text-xs",
                  isPeerTyping ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {isPeerTyping ? t("friends.chatTyping") : presenceText}
              </p>
            </Hint>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Hint content={t("voiceCall.start")}>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={!friend.isOnline || isCallDisabled}
                aria-label={t("voiceCall.start")}
                onClick={onStartCall}
              >
                <PhoneCall className="size-4" />
              </Button>
            </Hint>

            <ChatSearchButton search={search} />

            <DropdownMenu>
              <Hint content={t("friends.friendActions")}>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t("friends.friendActions")}
                  >
                    <EllipsisVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
              </Hint>
              <DropdownMenuContent align="end" className="min-w-60">
                <FriendMenuItems
                  menu="dropdown"
                  entry={entry}
                  isCallBusy={isCallBusy}
                  ownUserId={ownUserId}
                  voiceRoomId={voiceRoomId}
                  actions={menuActions}
                  t={t}
                />
              </DropdownMenuContent>
            </DropdownMenu>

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
        {isInCall && <VoiceCallBar />}
      </>
    ),
    [
      entry,
      friend.isOnline,
      friend.user,
      isCallBusy,
      isCallDisabled,
      isInCall,
      isPeerTyping,
      menuActions,
      onClose,
      onStartCall,
      ownUserId,
      presence.kind,
      presenceText,
      search,
      t,
      voiceRoomId,
    ],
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
      readReceiptKey={chat.readReceiptKey}
      isSending={chat.isUploading}
      isOffline={!isConnected}
      unreadCount={unreadAtOpen}
      messageText={chat.messageText}
      replyMessage={chat.replyMessage}
      imageUploadProgress={chat.imageUploadProgress}
      modpacks={chat.modpacks}
      failedModpacks={chat.failedModpacks}
      goneModpacks={chat.goneModpacks}
      versionsByShareCode={versionsByShareCode}
      canAttachImage={Boolean(account?.accessToken)}
      attachBuilds={shareableVersions}
      attachGroups={groups}
      emptyHint={t("friends.chatEmptyHint", {
        nickname: friend.user.nickname,
      })}
      onMessageChange={chat.setMessageText}
      onSend={handleSend}
      onSendImageFile={chat.sendImageFile}
      handoffKey={`friend:${friend.user._id}`}
      onCancelImageUpload={chat.cancelImageUpload}
      onSendSticker={(value) => chat.sendBody({ _type: "sticker", value })}
      onReply={chat.setReplyMessage}
      onCancelReply={() => chat.setReplyMessage(null)}
      onDeleteMessage={chat.deleteMessage}
      onToggleReaction={chat.toggleReaction}
      onAttachBuild={(code) => chat.sendBody({ _type: "modpack", value: code })}
      onAttachGroup={(group) =>
        chat.sendBody({
          _type: "groupInvite",
          value: JSON.stringify({ code: group.code, name: group.name }),
        })
      }
      onAcceptGroupInvite={onAcceptGroupInvite}
      onPlayModpack={onPlayModpack}
      onRetryModpack={chat.retryModpack}
      onRetry={chat.retry}
      onDiscard={chat.discard}
      editor={chat.editor}
      search={search}
    />
  );
}
