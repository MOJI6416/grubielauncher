import type { TFunction } from "i18next";
import {
  CalendarClock,
  Copy,
  Headphones,
  PhoneCall,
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
import type { FriendEntry } from "./friendsList";
import { isDmRoomWith } from "./voiceRoom";

export interface FriendMenuActions {
  onInvite: (friendId: string) => void;
  onStartCall: (friendId: string) => void;
  onInviteToVoice?: (friendId: string) => void;
  onViewProfile: (friendId: string) => void;
  onToggleMute: (friendId: string) => void;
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
  const { friend, presence, isMuted } = entry;
  const id = friend.user._id;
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
    </>
  );
}
