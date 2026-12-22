import { getDefaultStore } from "jotai";
import type { IGroup } from "@/types/Voice";
import { accountIdentity } from "@renderer/features/accounts/identity";
import { openGroupChat } from "@renderer/features/friends/chatHandoff";
import {
  groupsSettledForAtom,
  loadGroups,
} from "@renderer/features/friends/groups";
import { accountAtom, groupsAtom } from "@renderer/stores/atoms";
import { toast } from "@renderer/utilities/toast";
import { showFailureToast } from "./failures";

const api = window.api;

export type GroupJoinError =
  | "banned"
  | "group_full"
  | "rate_limited"
  | "not_found"
  | "invalid_code"
  | null;

export function groupJoinErrorKey(result: GroupJoinError): string {
  if (result === "banned") return "groups.bannedToast";
  if (result === "group_full") return "groups.fullToast";
  if (result === "rate_limited") return "groups.rateLimitedToast";
  return "groups.codeNotFound";
}

function reportGroupJoinFailure(
  result: GroupJoinError,
  translate: (key: string) => string,
): void {
  if (result !== null) {
    toast.error(translate(groupJoinErrorKey(result)));
    return;
  }

  showFailureToast(translate("groups.joinCodeError"), undefined, {
    channels: ["backend:groupJoinByCode"],
    fallbackDescription: translate("groups.codeNotFound"),
  });
}

const plainCode = (code: string) =>
  code.replace(/[^a-z0-9]/gi, "").toUpperCase();

export function findGroupByCode(
  groups: IGroup[],
  code: string | undefined,
): IGroup | undefined {
  const wanted = plainCode(code ?? "");
  if (!wanted) return undefined;
  return groups.find((group) => plainCode(group.code ?? "") === wanted);
}

function openJoinedGroup(group: IGroup, translate: (key: string) => string) {
  toast.info(translate("groups.alreadyJoined"), { subject: group.name });
  openGroupChat(group._id);
}

export function acceptGroupInvite(
  socket: { emit: (event: string, data: { inviteId: string }) => unknown },
  invite: { _id: string; group: { _id: string } },
  translate: (key: string) => string,
): void {
  const joined = getDefaultStore()
    .get(groupsAtom)
    .find((group) => group._id === invite.group._id);

  if (!joined) {
    socket.emit("acceptGroupInvite", { inviteId: invite._id });
    return;
  }

  socket.emit("declineGroupInvite", { inviteId: invite._id });
  openJoinedGroup(joined, translate);
}

export async function joinGroupByCode(
  code: string,
  translate: (key: string) => string,
): Promise<{ group: IGroup; wasMember: boolean } | null> {
  const store = getDefaultStore();
  const account = store.get(accountAtom);
  const token = account?.accessToken;
  if (!account || !token) {
    toast.error(translate("groups.joinCodeError"), {
      description: translate("friends.sessionLost"),
    });
    return null;
  }

  if (store.get(groupsSettledForAtom) !== accountIdentity(account)) {
    await loadGroups();
  }
  const known = store.get(groupsAtom);
  const joined = findGroupByCode(known, code);
  if (joined) {
    openJoinedGroup(joined, translate);
    return { group: joined, wasMember: true };
  }
  const joinedBefore = new Set(known.map((item) => item._id));

  const group = await api.backend.groupJoinByCode(token, code);
  if (!group || typeof group === "string") {
    reportGroupJoinFailure(group ?? null, translate);
    return null;
  }

  void loadGroups();

  const wasMember = joinedBefore.has(group._id);
  if (wasMember) {
    openJoinedGroup(group, translate);
  } else {
    toast.success(translate("groups.joined"), { subject: group.name });
  }
  return { group, wasMember };
}

export function isGroupLimitFailure(message: string | undefined): boolean {
  return /\bgroup_limit\b/.test(message ?? "");
}

export function isMemberLimitFailure(message: string | undefined): boolean {
  return /\bmember_group_limit\b/.test(message ?? "");
}

const INVITE_REASONS: Record<string, string> = {
  banned: "groups.inviteBanned",
  not_friend: "friends.inviteErrors.not_friend",
  user_not_found: "friends.inviteErrors.user_not_found",
  invalid_recipient: "friends.toastErrors.invalid_recipient",
  not_member: "friends.toastErrors.not_member",
  group_not_found: "friends.toastErrors.not_member",
  rate_limited: "friends.inviteErrors.rate_limited",
  server_error: "friends.toastErrors.server_error",
};

export function groupInviteReasonKey(code: string | undefined): string | null {
  return (code && INVITE_REASONS[code]) || null;
}
