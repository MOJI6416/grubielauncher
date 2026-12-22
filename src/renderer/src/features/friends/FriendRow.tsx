import { memo } from "react";
import type { TFunction } from "i18next";
import { Play, Send, VolumeX } from "@/components/icons";
import { HeadDot, PlayerHead } from "@renderer/features/accounts/AccountHead";
import { LiveHead } from "@renderer/features/skins/LiveHead";
import { useHoverIntent } from "@renderer/features/skins/useHoverIntent";
import { Hint } from "@renderer/components/Hint";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { cn } from "@/lib/utils";
import { formatRelative } from "@renderer/utilities/date";
import { describePreview } from "./chatSummary";
import { friendRowDetail, type FriendEntry } from "./friendsList";
import { canJoinFriend, joinBlockReason, presenceDotColor } from "./presence";
import { FriendMenuItems, type FriendMenuActions } from "./FriendMenuItems";
import { PlatformIcon } from "./PlatformIcon";
import { maskValue } from "@renderer/features/streamer/redact";
import type { ShareGuestLink } from "@/types/Share";
import { TransportBadge } from "@renderer/features/share/TransportBadge";
import { useRedact } from "@renderer/features/streamer/streamerMode";

export interface FriendRowActions extends FriendMenuActions {
  onOpenChat: (friendId: string) => void;
  onJoin: (friendId: string) => void;
}

interface FriendRowProps extends FriendRowActions {
  entry: FriendEntry;
  isActive: boolean;
  isGameRunning: boolean;
  isCallBusy: boolean;
  ownUserId?: string;
  voiceRoomId?: string;
  guestLink?: ShareGuestLink;
  t: TFunction;
}

export function describePresence(
  entry: FriendEntry,
  t: TFunction,
  streamer = false,
) {
  const { presence } = entry;

  if (presence.kind === "offline") {
    const value = presence.lastActiveAt
      ? formatRelative(new Date(presence.lastActiveAt))
      : "";
    return value ? t("friends.lastSeen", { value }) : t("friends.offline");
  }

  const place =
    presence.place?.kind === "server"
      ? streamer
        ? maskValue(presence.place.address)
        : presence.place.address
      : presence.place?.kind === "sharedWorld"
        ? t("friends.sharedWorld")
        : presence.place?.kind === "world"
          ? presence.place.address
          : "";

  const parts = [presence.versionName, place].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : t("friends.online");
}

export function describeJoinBlock(
  entry: FriendEntry,
  isGameRunning: boolean,
  t: TFunction,
  length: "short" | "long",
): string {
  const reason = joinBlockReason(entry.presence, isGameRunning);
  if (!reason) return "";
  return t(
    length === "short"
      ? `friends.joinReasonShort.${reason}`
      : `friends.joinReason.${reason}`,
  );
}

export function describeRowDetail(
  entry: FriendEntry,
  ownUserId: string | undefined,
  t: TFunction,
  streamer = false,
): string {
  const detail = friendRowDetail(entry);
  if (detail === "typing") return t("friends.chatTyping");

  if (detail === "unsent") return t("friends.chatFailed");
  if (detail === "preview" && streamer) return t("streamer.messageHidden");
  if (detail === "draft") {
    return streamer
      ? t("friends.draft")
      : t("friends.draftText", { text: entry.draft?.text ?? "" });
  }

  if (detail === "preview") {
    const preview = describePreview(entry.preview, ownUserId);
    if (preview) {
      const body = preview.labelKey ? t(preview.labelKey) : preview.text;
      return preview.isOwn ? `${t("friends.you")}: ${body}` : body;
    }
  }

  return describePresence(entry, t, streamer);
}

function FriendRowComponent({
  entry,
  isActive,
  isGameRunning,
  isCallBusy,
  ownUserId,
  voiceRoomId,
  guestLink,
  t,
  onOpenChat,
  ...actions
}: FriendRowProps) {
  const { friend, presence, unread, isMuted } = entry;
  const id = friend.user._id;
  const canJoin = canJoinFriend(presence, isGameRunning);
  const { isHovered, handlers } = useHoverIntent();
  const canInvite = friend.isOnline && isGameRunning;
  const detailKind = friendRowDetail(entry);
  const streamer = useRedact().active;
  const blocked =
    detailKind === "presence"
      ? describeJoinBlock(entry, false, t, "short")
      : "";
  const detail = [describeRowDetail(entry, ownUserId, t, streamer), blocked]
    .filter(Boolean)
    .join(" · ");

  const presenceLabel =
    presence.kind === "offline"
      ? t("friends.offline")
      : presence.kind === "playing"
        ? t("friends.playing")
        : t("friends.online");

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          {...handlers}
          className={cn(
            "group flex h-13 w-full min-w-0 items-center gap-1 rounded-xl pr-2 transition-colors",
            isActive ? "bg-row-selected" : "hover:bg-row-hover",
            "has-[[data-state=open]]:bg-row-hover",
          )}
        >
          <button
            type="button"
            aria-current={isActive ? "true" : undefined}
            className="flex h-full min-w-0 flex-1 items-center gap-3 rounded-xl pl-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            onClick={() => onOpenChat(id)}
          >
            <span className="relative flex shrink-0">
              <LiveHead owner={friend.user} active={isHovered}>
                <PlayerHead
                  user={friend.user}
                  size={36}
                  className="rounded-lg"
                />
              </LiveHead>
              <HeadDot
                label={presenceLabel}
                className={presenceDotColor(presence.kind)}
              />
            </span>

            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex min-w-0 items-center gap-1.5">
                <Hint
                  content={friend.user.nickname}
                  variant="text"
                  truncatedOnly
                >
                  <span
                    className={cn(
                      "min-w-0 truncate text-sm text-foreground",
                      unread > 0 ? "font-semibold" : "font-medium",
                    )}
                  >
                    {friend.user.nickname}
                  </span>
                </Hint>
                <span className="shrink-0 text-faint">
                  <PlatformIcon platform={friend.user.platform} />
                </span>
                {isMuted && (
                  <VolumeX
                    className="size-3.5 shrink-0 text-faint"
                    aria-label={t("friends.notificationDisabled")}
                  />
                )}
              </span>

              <Hint content={detail} variant="text" truncatedOnly>
                <span
                  className={cn(
                    "min-w-0 truncate text-xs",
                    detailKind === "typing" ||
                      (detailKind === "preview" && unread > 0)
                      ? "text-foreground"
                      : detailKind === "unsent"
                        ? "text-destructive"
                        : "text-muted-foreground",
                  )}
                >
                  {detail}
                </span>
              </Hint>
            </span>
          </button>

          {guestLink && (
            <TransportBadge
              transport={guestLink.transport}
              rttMs={guestLink.rttMs}
              t={t}
            />
          )}
          {canJoin && (
            <Hint content={t("friends.join")}>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`${t("friends.join")} — ${friend.user.nickname}`}
                onClick={() => actions.onJoin(id)}
              >
                <Play />
              </Button>
            </Hint>
          )}
          {!canJoin && canInvite && (
            <Hint content={t("friends.invite")}>
              <Button
                variant="ghost"
                size="icon-sm"
                className="opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                aria-label={`${t("friends.invite")} — ${friend.user.nickname}`}
                onClick={() => actions.onInvite(id)}
              >
                <Send />
              </Button>
            </Hint>
          )}
          {unread > 0 && (
            <span
              className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-info/15 px-1.5 text-xs text-info tabular-nums"
              aria-label={t("friends.newMessage")}
            >
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent className="min-w-60">
        <FriendMenuItems
          menu="context"
          entry={entry}
          isCallBusy={isCallBusy}
          ownUserId={ownUserId}
          voiceRoomId={voiceRoomId}
          actions={actions}
          t={t}
        />
      </ContextMenuContent>
    </ContextMenu>
  );
}

export const FriendRow = memo(FriendRowComponent);
