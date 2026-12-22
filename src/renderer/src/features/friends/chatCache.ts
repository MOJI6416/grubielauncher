import type { ChatEntry } from "./chatEntries";
import { readChatDraft } from "./chatDrafts";
import { CHAT_PAGE_SIZE } from "./chatPaging";

const CACHED_CHATS = 24;

const chats = new Map<string, ChatEntry[]>();

function cacheKey(
  accountKey: string | undefined,
  chatId: string | undefined,
): string {
  return accountKey && chatId ? `${accountKey}:${chatId}` : "";
}

export function readChatCache(
  accountKey: string | undefined,
  chatId: string | undefined,
): ChatEntry[] {
  return chats.get(cacheKey(accountKey, chatId)) ?? [];
}

export function writeChatCache(
  accountKey: string | undefined,
  chatId: string | undefined,
  entries: ChatEntry[],
): void {
  const key = cacheKey(accountKey, chatId);
  if (!key) return;

  const sent = entries.filter(
    (entry) => entry.status === "sent" && entry.message.id,
  );
  chats.delete(key);
  if (sent.length === 0) return;

  chats.set(key, sent.slice(-CHAT_PAGE_SIZE));
  while (chats.size > CACHED_CHATS) {
    const oldest = chats.keys().next().value;
    if (oldest === undefined) break;
    chats.delete(oldest);
  }
}

export function openingEntries(
  accountKey: string | undefined,
  chatId: string | undefined,
  hasUnread: boolean,
): ChatEntry[] {
  const cached = hasUnread ? [] : readChatCache(accountKey, chatId);
  return [...cached, ...readChatDraft(accountKey, chatId).unsent];
}

export function forgetChatCache(): void {
  chats.clear();
}
