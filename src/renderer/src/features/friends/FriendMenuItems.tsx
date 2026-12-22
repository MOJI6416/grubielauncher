import { useAtomValue } from "jotai";
import type { TFunction } from "i18next";
import {
  Ban,
  BellOff,
  BellRing,
  CalendarClock,
  Copy,
  Headphones,
  PhoneCall,
  Pin,
  PinOff,
  Send,
  User,
  UserMinus,
  Volume,
  VolumeX,
} from "@/components/icons";
import {
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { formatDate } from "@renderer/utilities/date";
import { askToBlock, canBlockAtom } from "./blockedUsers";
import type { FriendEntry } from "./friendsList";
import { isDmRoomWith } from "./voiceRoom";

export interface FriendMenuActions {
  onInvite: (friendId: string) => void;
  onStartCall: (friendId: string) => void;
  onInviteToVoice?: (friendId: string) => void;
  onViewProfile: (friendId: string) => void;
  onToggleMute: (friendId: string) => void;
  onTogglePin: (friendId: string) => void;
  onToggleWatch: (friendId: string) => void;
  isWatched: (friendId: string) => boolean;
  onCopyNickname: (friendId: string) => void;
  onRemove: (friendId: string) => void;
}

export function FriendMenuItems({
  menu,
  entry,
  isCallBusy,
  ownUserId,
  voiceRoomId,
  actions,
  t,
}: {
  menu: "dropdown" | "context";
  entry: FriendEntry;
  isCallBusy: boolean;
  ownUserId?: string;
  voiceRoomId?: string;
  actions: FriendMenuActions;
  t: TFunction;
}) {
  const Item = menu === "context" ? ContextMenuItem : DropdownMenuItem;
  const Separator =
    menu === "context" ? ContextMenuSeparator : DropdownMenuSeparator;
  const { friend, presence, isMuted, isPinned } = entry;
  const id = friend.user._id;
  const canBlock = useAtomValue(canBlockAtom);
  const isWatched = actions.isWatched(id);
  const isCallDisabled = isCallBusy || isDmRoomWith(voiceRoomId, ownUserId, id);
  const lastSeen = presence.lastActiveAt
    ? formatDate(new Date(presence.lastActiveAt))
    : "";

  return (
    <>
      {presence.kind === "offline" && lastSeen && (
        <>
          <Item disabled>
            <CalendarClock />
            {t("friends.lastSeen", { value: lastSeen })}
          </Item>
          <Separator />
        </>
      )}

      <Item disabled={!friend.isOnline} onSelect={() => actions.onInvite(id)}>
        <Send />
        {t("friends.invite")}
      </Item>

      <Item
        disabled={!friend.isOnline || isCallDisabled}
        onSelect={() => actions.onStartCall(id)}
      >
        <PhoneCall />
        {t("voiceCall.start")}
      </Item>

      {actions.onInviteToVoice && (
        <Item
          disabled={!friend.isOnline}
          onSelect={() => actions.onInviteToVoice?.(id)}
        >
          <Headphones />
          {t("groups.inviteToVoice")}
        </Item>
      )}

      <Separator />

      <Item onSelect={() => actions.onViewProfile(id)}>
        <User />
        {t("friends.openProfile")}
      </Item>

      <Item onSelect={() => actions.onCopyNickname(id)}>
        <Copy />
        {t("friends.copyNickname")}
      </Item>

      <Item onSelect={() => actions.onTogglePin(id)}>
        {isPinned ? <PinOff /> : <Pin />}
        {isPinned ? t("friends.unpin") : t("friends.pin")}
      </Item>

      {(!friend.isOnline || isWatched) && (
        <Item onSelect={() => actions.onToggleWatch(id)}>
          {isWatched ? <BellOff /> : <BellRing />}
          {isWatched ? t("friends.watchOff") : t("friends.watchOn")}
        </Item>
      )}

      <Item onSelect={() => actions.onToggleMute(id)}>
        {isMuted ? <Volume /> : <VolumeX />}
        {isMuted
          ? t("friends.enableNotifications")
          : t("friends.disableNotifications")}
      </Item>

      <Separator />

      <Item variant="destructive" onSelect={() => actions.onRemove(id)}>
        <UserMinus />
        {t("friends.deleteAction")}
      </Item>

      {canBlock && (
        <Item
          variant="destructive"
          onSelect={() => askToBlock({ id, nickname: friend.user.nickname })}
        >
          <Ban />
          {t("friends.block.action")}
        </Item>
      )}
    </>
  );
}
