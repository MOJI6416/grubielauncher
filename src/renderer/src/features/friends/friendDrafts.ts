import { chatDraftFriendIds, readChatDraft } from "./chatDrafts";
import type { FriendDraft } from "./friendsList";

export function readFriendDrafts(
  accountKey: string | undefined,
): Map<string, FriendDraft> {
  const drafts = new Map<string, FriendDraft>();

  for (const friendId of chatDraftFriendIds(accountKey)) {
    const draft = readChatDraft(accountKey, friendId);
    if (draft.unsent.length > 0) {
      drafts.set(friendId, { kind: "unsent", text: "" });
      continue;
    }

    const text = draft.text.replace(/\s+/g, " ").trim();
    if (text) drafts.set(friendId, { kind: "text", text });
  }

  return drafts;
}
