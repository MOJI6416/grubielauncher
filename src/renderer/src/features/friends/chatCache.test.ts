import { beforeEach, describe, expect, it } from "vitest";
import type { IMessage } from "@/types/IMessage";
import {
  forgetChatCache,
  openingEntries,
  readChatCache,
  writeChatCache,
} from "./chatCache";
import { forgetChatDrafts, writeChatDraft } from "./chatDrafts";
import { createPendingEntry, toChatEntries } from "./chatEntries";
import { CHAT_PAGE_SIZE } from "./chatPaging";

function message(seq: number): IMessage {
  return {
    id: `m${seq}`,
    sender: "peer",
    seq,
    message: { _type: "text", value: `#${seq}` },
    time: new Date(2026, 7, 17, 10, 0, seq),
  };
}

const history = (count: number) =>
  toChatEntries(
    Array.from({ length: count }, (_, index) => message(index + 1)),
  );

const unsent = createPendingEntry("local-1", {
  sender: "me",
  message: { _type: "text", value: "later" },
  time: new Date(2026, 7, 17, 11),
});

describe("chatCache", () => {
  beforeEach(() => {
    forgetChatCache();
    forgetChatDrafts();
  });

  it("opens a chat with the newest page it already had", () => {
    writeChatCache("me", "a", history(CHAT_PAGE_SIZE + 5));

    const cached = readChatCache("me", "a");
    expect(cached).toHaveLength(CHAT_PAGE_SIZE);
    expect(cached.at(-1)?.key).toBe(`m${CHAT_PAGE_SIZE + 5}`);
  });

  it("keeps chats of different accounts apart", () => {
    writeChatCache("me", "a", history(3));
    expect(readChatCache("other", "a")).toEqual([]);
    expect(readChatCache(undefined, "a")).toEqual([]);
  });

  it("stores only messages the server has", () => {
    writeChatCache("me", "a", [...history(2), unsent]);
    expect(readChatCache("me", "a").map((entry) => entry.key)).toEqual([
      "m1",
      "m2",
    ]);
  });

  it("forgets a chat that became empty", () => {
    writeChatCache("me", "a", history(2));
    writeChatCache("me", "a", []);
    expect(readChatCache("me", "a")).toEqual([]);
  });

  it("drops the chat that was left longest ago", () => {
    for (let index = 0; index < 25; index += 1) {
      writeChatCache("me", `chat-${index}`, history(1));
    }
    expect(readChatCache("me", "chat-0")).toEqual([]);
    expect(readChatCache("me", "chat-24")).toHaveLength(1);
  });

  it("adds unsent messages and waits for the server when there is unread", () => {
    writeChatCache("me", "a", history(2));
    writeChatDraft("me", "a", { text: "", unsent: [unsent], seen: [] });

    expect(openingEntries("me", "a", false).map((entry) => entry.key)).toEqual([
      "m1",
      "m2",
      "local-1",
    ]);
    expect(openingEntries("me", "a", true).map((entry) => entry.key)).toEqual([
      "local-1",
    ]);
  });
});
