import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AgentStoredChat, AgentStreamEvent } from "@/types/Agent";

const h = vi.hoisted(() => {
  const chats = new Map<string, unknown>();
  const listeners = new Set<(event: unknown) => void>();
  const started: { runId: string; messages: { content?: string }[] }[] = [];
  const aborted: string[] = [];
  const delays: number[] = [];

  (globalThis as unknown as { window: unknown }).window = {
    api: {
      events: {
        onAgentStream: (listener: (event: unknown) => void) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      },
      agent: {
        chat: {
          start: async (
            runId: string,
            request: { messages: { content?: string }[] },
          ) => {
            started.push({ runId, messages: request.messages });
            await new Promise<void>((resolve) => {
              const listener = (event: unknown) => {
                const { runId: id, type } = event as {
                  runId: string;
                  type: string;
                };
                if (id === runId && type === "done") resolve();
              };
              listeners.add(listener);
            });
          },
          abort: async (runId: string) => {
            aborted.push(runId);
          },
        },
        chats: {
          read: async (id: string) => chats.get(id) ?? null,
          write: async (chat: { id: string }) => {
            const copy = structuredClone(chat);
            await new Promise((resolve) =>
              setTimeout(resolve, delays.shift() ?? 0),
            );
            chats.set(chat.id, copy);
          },
          list: async () => [],
          remove: async (id: string) => {
            chats.delete(id);
          },
        },
      },
    },
  };

  return { chats, listeners, started, aborted, delays };
});

vi.mock("./context", () => ({ buildSystemPrompt: async () => "system" }));
vi.mock("./tools", () => ({
  buildToolList: () => [],
  findTool: () => undefined,
  toolSpecs: () => [],
}));

const { getDefaultStore } = await import("jotai");
const { leaveRunningChat, sendAgentMessage } = await import("./loop");
const { deleteChat, openChat, startNewChat } = await import("./history");
const { agentChatAtom, discardChatRun } = await import("./store");

const store = getDefaultStore();

function emit(event: Partial<AgentStreamEvent> & { runId: string }) {
  for (const listener of [...h.listeners]) listener(event);
}

function finish(runId: string, text: string) {
  emit({ runId, type: "text", delta: text } as never);
  emit({ runId, type: "done", finishReason: "stop" } as never);
}

function texts(id: string): (string | undefined)[] {
  const chat = h.chats.get(id) as AgentStoredChat | undefined;
  return (chat?.messages ?? []).map(
    (message) => (message as { content?: string }).content,
  );
}

const started = (count: number) =>
  vi.waitFor(() => expect(h.started).toHaveLength(count));

beforeEach(() => {
  h.chats.clear();
  h.listeners.clear();
  h.started.length = 0;
  h.aborted.length = 0;
  h.delays.length = 0;
});

describe("leaving a chat while the assistant answers", () => {
  it("keeps both conversations apart", async () => {
    const first = startNewChat();
    const firstRun = sendAgentMessage("p", "first question");
    await started(1);

    void leaveRunningChat();
    const second = startNewChat();
    expect(store.get(agentChatAtom).running).toBe(false);
    expect(h.aborted).toEqual([h.started[0].runId]);

    const secondRun = sendAgentMessage("p", "second question");
    await started(2);
    expect(h.started[1].messages.map((message) => message.content)).toEqual([
      "system",
      "second question",
    ]);

    finish(h.started[0].runId, "late words");
    await firstRun;
    expect(store.get(agentChatAtom).running).toBe(true);
    expect(texts(first)).toEqual(["system", "first question", "late words"]);

    finish(h.started[1].runId, "second answer");
    await secondRun;
    expect(texts(second)).toEqual([
      "system",
      "second question",
      "second answer",
    ]);
    expect(texts(first)).toEqual(["system", "first question", "late words"]);
  });

  it("shows the live state when the player comes back", async () => {
    const first = startNewChat();
    const run = sendAgentMessage("p", "question");
    await started(1);

    void leaveRunningChat();
    startNewChat();
    await openChat(first);
    expect(store.get(agentChatAtom)).toMatchObject({
      running: true,
      stopping: true,
    });

    finish(h.started[0].runId, "tail");
    await run;
    expect(store.get(agentChatAtom)).toMatchObject({ running: false });
    expect(texts(first)).toEqual(["system", "question", "tail"]);
  });

  it("keeps the last words even when the first save is slow", async () => {
    h.delays.push(40, 0);
    const chat = startNewChat();
    const run = sendAgentMessage("p", "question");
    await started(1);

    const left = leaveRunningChat();
    finish(h.started[0].runId, "tail");
    await Promise.all([left, run]);

    expect(texts(chat)).toEqual(["system", "question", "tail"]);
  });

  it("does not bring a deleted chat back", async () => {
    const chat = startNewChat();
    const run = sendAgentMessage("p", "question");
    await started(1);

    await discardChatRun(chat);
    await deleteChat(chat);
    finish(h.started[0].runId, "tail");
    await run;

    expect(h.chats.has(chat)).toBe(false);
  });

  it("opens the chat that was clicked last", async () => {
    const first = startNewChat();
    const second = startNewChat();
    const slow = openChat(first);
    const fast = openChat(second);
    await Promise.all([slow, fast]);

    const { agentCurrentChatAtom } = await import("./store");
    expect(store.get(agentCurrentChatAtom)).toBe(second);
  });
});
