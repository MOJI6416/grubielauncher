export interface ChatTarget {
  friendId?: string;
  groupId?: string;
}

export function isSameChat(
  target: ChatTarget,
  data: { friendId?: string; groupId?: string } | null | undefined,
): boolean {
  if (target.groupId) return data?.groupId === target.groupId;
  return Boolean(target.friendId) && data?.friendId === target.friendId;
}
