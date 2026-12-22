import type { IGroup } from "@/types/Voice";

export type MemberAction = "transferOwner" | "kick" | "ban";

export interface GroupPermissions {
  canRename: boolean;
  canResetCode: boolean;
  canDelete: boolean;
  canLeave: boolean;
  canInvite: boolean;
  canModerate: boolean;
}

export function groupPermissions(group: IGroup): GroupPermissions {
  return {
    canRename: group.isOwner,
    canResetCode: group.isOwner,
    canDelete: group.isOwner,
    canLeave: !group.isOwner,
    canInvite: true,
    canModerate: group.isOwner,
  };
}

export function memberActions(
  group: IGroup,
  memberId: string,
  viewerId: string,
): MemberAction[] {
  if (!group.isOwner) return [];
  if (memberId === viewerId) return [];
  if (memberId === group.owner._id) return [];
  return ["transferOwner", "kick", "ban"];
}

export type MemberContact =
  | "profile"
  | "message"
  | "call"
  | "addFriend"
  | "block"
  | "unblock";

export function memberContacts(input: {
  isSelf: boolean;
  isFriend: boolean;
  hasRequest: boolean;
  canBlock?: boolean;
  isBlocked?: boolean;
}): MemberContact[] {
  if (input.isSelf) return ["profile"];
  if (input.isBlocked) return ["profile", "unblock"];

  const block: MemberContact[] = input.canBlock ? ["block"] : [];
  if (input.isFriend) return ["message", "call", "profile", ...block];
  if (input.hasRequest) return ["profile", ...block];
  return ["addFriend", "profile", ...block];
}

export function invitableFriends<T extends { user: { _id: string } }>(
  friends: T[],
  group: Pick<IGroup, "members" | "banned">,
): T[] {
  const excluded = new Set(
    [...group.members, ...group.banned].map((user) => user._id),
  );
  return friends.filter((friend) => !excluded.has(friend.user._id));
}

export function canKickFromVoice(
  group: IGroup | undefined,
  identity: string,
  viewerId: string,
): boolean {
  if (!group?.isOwner) return false;
  if (identity === viewerId) return false;
  return identity !== group.owner._id;
}
