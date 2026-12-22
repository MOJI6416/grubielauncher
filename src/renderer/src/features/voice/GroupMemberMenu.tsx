import type { TFunction } from "i18next";
import {
  Ban,
  Crown,
  MessageSquare,
  PhoneCall,
  ShieldCheck,
  ShieldOff,
  User,
  UserPlus,
  UserX,
} from "@/components/icons";
import {
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { MemberAction, MemberContact } from "./permissions";

const CONTACT_ITEMS = {
  message: { icon: MessageSquare, label: "friends.chat" },
  call: { icon: PhoneCall, label: "voiceCall.start" },
  addFriend: { icon: UserPlus, label: "groups.addFriend" },
  profile: { icon: User, label: "friends.openProfile" },
  block: { icon: Ban, label: "friends.block.action" },
  unblock: { icon: ShieldCheck, label: "friends.block.undo" },
} as const;

const ACTION_ITEMS = {
  transferOwner: { icon: Crown, label: "groups.transferOwner" },
  kick: { icon: UserX, label: "groups.kick" },
  ban: { icon: ShieldOff, label: "groups.ban" },
} as const;

export function GroupMemberMenuItems({
  menu,
  contacts,
  actions,
  isCallDisabled,
  onContact,
  onAction,
  t,
}: {
  menu: "dropdown" | "context";
  contacts: MemberContact[];
  actions: MemberAction[];
  isCallDisabled: boolean;
  onContact: (contact: MemberContact) => void;
  onAction: (action: MemberAction) => void;
  t: TFunction;
}) {
  const Item = menu === "context" ? ContextMenuItem : DropdownMenuItem;
  const Separator =
    menu === "context" ? ContextMenuSeparator : DropdownMenuSeparator;

  return (
    <>
      {contacts.map((contact) => {
        const { icon: Icon, label } = CONTACT_ITEMS[contact];
        return (
          <Item
            key={contact}
            variant={contact === "block" ? "destructive" : "default"}
            disabled={contact === "call" && isCallDisabled}
            onSelect={() => onContact(contact)}
          >
            <Icon />
            {t(label)}
          </Item>
        );
      })}

      {actions.length > 0 && <Separator />}

      {actions.map((action) => {
        const { icon: Icon, label } = ACTION_ITEMS[action];
        return (
          <Item
            key={action}
            variant={action === "ban" ? "destructive" : "default"}
            onSelect={() => onAction(action)}
          >
            <Icon />
            {t(label)}
          </Item>
        );
      })}
    </>
  );
}
