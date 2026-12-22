import { atom } from "jotai";
import { GameInvite } from "@/types/GameInvite";
import { maskValue } from "@renderer/features/streamer/redact";

export const incomingInvitesAtom = atom<GameInvite[]>([]);

export function withInvite(
  invites: GameInvite[],
  incoming: GameInvite,
): GameInvite[] {
  return [
    ...invites.filter((invite) => invite.sender._id !== incoming.sender._id),
    incoming,
  ];
}

export function withoutInvite(
  invites: GameInvite[],
  inviteId: string,
): GameInvite[] {
  return invites.filter((invite) => invite.inviteId !== inviteId);
}

export interface InviteText {
  messageKey: string;
  params: Record<string, string>;
}

export function describeIncomingInvite(
  invite: GameInvite,
  streamer = false,
): InviteText {
  if (invite.target.type === "server") {
    return {
      messageKey: "friends.gameInviteServerBody",
      params: {
        nickname: invite.sender.nickname,
        version: invite.versionName,
        address: streamer
          ? maskValue(invite.target.address)
          : invite.target.address,
      },
    };
  }

  return {
    messageKey: "friends.gameInviteWorldBody",
    params: {
      nickname: invite.sender.nickname,
      version: invite.versionName,
    },
  };
}

export function describeInviteNotification(
  invite: GameInvite,
  streamer = false,
): InviteText {
  if (invite.target.type === "server") {
    return {
      messageKey: "friends.gameInviteNotificationServer",
      params: {
        nickname: invite.sender.nickname,
        version: invite.versionName,
        address: streamer
          ? maskValue(invite.target.address)
          : invite.target.address,
      },
    };
  }

  return {
    messageKey: "friends.gameInviteNotificationWorld",
    params: {
      nickname: invite.sender.nickname,
      version: invite.versionName,
    },
  };
}

const batchedRecipients = new Set<string>();

export function claimGameInviteResults(recipientIds: string[]) {
  for (const id of recipientIds) batchedRecipients.add(id);
}

export function releaseGameInviteResults(recipientIds: string[]) {
  for (const id of recipientIds) batchedRecipients.delete(id);
}

export function takeGameInviteResult(recipientId?: string): boolean {
  if (!recipientId) return false;
  return batchedRecipients.delete(recipientId);
}
