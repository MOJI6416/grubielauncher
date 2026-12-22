import type { IGroup, IGroupInvite } from "@/types/Voice";

export function lostGroups(
  previous: IGroup[],
  next: IGroup[],
  expected: ReadonlySet<string>,
): IGroup[] {
  const kept = new Set(next.map((group) => group._id));
  return previous.filter(
    (group) => !kept.has(group._id) && !expected.has(group._id),
  );
}

export function dropJoinedInvites(
  invites: IGroupInvite[],
  groups: IGroup[],
): IGroupInvite[] {
  const joined = new Set(groups.map((group) => group._id));
  const kept = invites.filter((invite) => !joined.has(invite.group._id));
  return kept.length === invites.length ? invites : kept;
}

export const GROUP_NOTICE_GAP_MS = 10_000;

export function shouldNotifyGroup(
  lastAt: number | undefined,
  now: number,
): boolean {
  return lastAt === undefined || now - lastAt >= GROUP_NOTICE_GAP_MS;
}

const CLOSED_INVITE_CODES = new Set([
  "banned",
  "group_not_found",
  "invite_not_found",
]);

export function isInviteClosed(answer: {
  accepted: boolean;
  code?: string;
}): boolean {
  return (
    answer.accepted || !answer.code || CLOSED_INVITE_CODES.has(answer.code)
  );
}
