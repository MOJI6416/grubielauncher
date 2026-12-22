import type { IFriendRequest } from "@/types/IFriend";

export function isWithdrawnRequest(
  request: IFriendRequest | undefined,
  removal: { type: "accept" | "reject"; actorId: string },
  ownUserId: string | undefined,
): boolean {
  if (!request || removal.type !== "reject") return false;

  const requesterId =
    request.type === "requester" ? ownUserId : request.user._id;
  return removal.actorId === requesterId;
}
