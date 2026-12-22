export type NotificationClickAction =
  | {
      type: "friend_message";
      friendId: string;
    }
  | {
      type: "game_invite";
      inviteId: string;
    }
  | {
      type: "group_chat";
      groupId: string;
    }
  | {
      type: "share_open";
    };
