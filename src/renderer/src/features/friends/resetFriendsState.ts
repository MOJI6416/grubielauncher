import { getDefaultStore } from "jotai";
import {
  activeFriendSharesAtom,
  friendRequestsAtom,
  friendsAtom,
  groupInvitesAtom,
  groupsAtom,
  groupsLoadFailedAtom,
  localFriendsAtom,
  openGroupChatIdAtom,
  pendingFriendChatAtom,
  pendingFriendRequestAtom,
  selectedFriendAtom,
} from "@renderer/stores/atoms";
import { forgetBlocks } from "./blockedUsers";
import { forgetChatCache } from "./chatCache";
import { forgetChatDrafts } from "./chatDrafts";
import { resetFriendShareWatch } from "./friendShareWatch";
import { groupMentionsAtom, groupPreviewsAtom } from "./groupUnreads";
import { groupsSettledForAtom } from "./groups";
import { clearOutgoing } from "./outgoingSends";
import { incomingInvitesAtom } from "./gameInvite";
import { groupPanelIdAtom } from "@renderer/features/voice/state";
import { hasChatToolsAtom } from "./serverFeatures";
import {
  isFriendsLinkReplacedAtom,
  isFriendsListKnownAtom,
} from "./unreadStore";

export function resetFriendsState(): void {
  const store = getDefaultStore();

  store.set(friendsAtom, []);
  store.set(isFriendsListKnownAtom, false);
  store.set(isFriendsLinkReplacedAtom, false);
  store.set(friendRequestsAtom, []);
  store.set(localFriendsAtom, []);
  store.set(activeFriendSharesAtom, []);
  store.set(groupsAtom, []);
  store.set(groupsLoadFailedAtom, false);
  store.set(groupsSettledForAtom, null);
  store.set(groupPanelIdAtom, null);
  store.set(groupInvitesAtom, []);
  store.set(groupMentionsAtom, {});
  store.set(groupPreviewsAtom, {});
  store.set(hasChatToolsAtom, false);
  store.set(selectedFriendAtom, undefined);
  store.set(openGroupChatIdAtom, null);
  store.set(incomingInvitesAtom, []);
  store.set(pendingFriendChatAtom, null);
  store.set(pendingFriendRequestAtom, null);

  forgetBlocks();
  forgetChatDrafts();
  forgetChatCache();
  clearOutgoing();
  resetFriendShareWatch();
}
