import { atom, getDefaultStore } from "jotai";
import { AgentChatSummary, AiModelInfo, AiProvidersState } from "@/types/Agent";
import { stopWaiters } from "./pending";
import {
  AgentChatState,
  AgentRun,
  emptyChatState,
  TimelineItem,
} from "./types";

export const MAX_STEPS = 24;

export const agentChatAtom = atom<AgentChatState>(emptyChatState());
export const agentProvidersAtom = atom<AiProvidersState | null>(null);
export const agentChatsAtom = atom<AgentChatSummary[]>([]);
export const agentChatsLoadedAtom = atom(false);
export const agentCurrentChatAtom = atom<string | null>(null);
export const agentModelsAtom = atom<Record<string, AiModelInfo[]>>({});
export const agentModelAtom = atom<string | null>(null);

export const agentDraftAtom = atom<string | null>(null);
export const agentSyncFailedAtom = atom(false);

let counter = 0;

export function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
}

export function readChat(): AgentChatState {
  return getDefaultStore().get(agentChatAtom);
}

type ChatPatch = (state: AgentChatState) => AgentChatState;

interface RunEntry extends AgentRun {
  state: AgentChatState;
  isDiscarded: boolean;
}

const runs = new Map<string, RunEntry>();

function isOpenChat(chatId: string): boolean {
  return getDefaultStore().get(agentCurrentChatAtom) === chatId;
}

function patchItem(
  id: string,
  patch: (item: TimelineItem) => TimelineItem,
): ChatPatch {
  return (state) => ({
    ...state,
    timeline: state.timeline.map((item) =>
      item.id === id ? patch(item) : item,
    ),
  });
}

export function beginRun(chatId: string): AgentRun {
  const entry: RunEntry = {
    chatId,
    state: isOpenChat(chatId) ? readChat() : emptyChatState(),
    isDiscarded: false,
    read: () => entry.state,
    update: (patch) => {
      entry.state = patch(entry.state);
      if (isOpenChat(chatId)) {
        getDefaultStore().set(agentChatAtom, entry.state);
      }
    },
    pushTimeline: (item) =>
      entry.update((state) => ({
        ...state,
        timeline: [...state.timeline, item],
      })),
    patchTimelineItem: (id, patch) => entry.update(patchItem(id, patch)),
  };

  runs.set(chatId, entry);
  return entry;
}

export function endRun(run: AgentRun): void {
  if (runs.get(run.chatId) === run) runs.delete(run.chatId);
}

export function runningChatState(chatId: string): AgentChatState | null {
  return runs.get(chatId)?.state ?? null;
}

export function isRunDiscarded(run: AgentRun): boolean {
  return runs.get(run.chatId)?.isDiscarded === true;
}

export function updateChat(patch: ChatPatch): void {
  const store = getDefaultStore();
  const chatId = store.get(agentCurrentChatAtom);
  const run = chatId === null ? undefined : runs.get(chatId);
  if (run) {
    run.update(patch);
    return;
  }

  store.set(agentChatAtom, patch(store.get(agentChatAtom)));
}

export function patchTimelineItem(
  id: string,
  patch: (item: TimelineItem) => TimelineItem,
): void {
  updateChat(patchItem(id, patch));
}

async function stopRun(run: RunEntry): Promise<void> {
  if (!run.state.running) return;

  run.update((state) => ({ ...state, stopping: true }));
  stopWaiters(run.chatId);

  const runId = run.state.runId;
  if (runId) await window.api.agent.chat.abort(runId);
}

export async function abortAgentRun(): Promise<void> {
  const chatId = getDefaultStore().get(agentCurrentChatAtom);
  const run = chatId === null ? undefined : runs.get(chatId);
  if (run) await stopRun(run);
}

export async function discardChatRun(chatId: string): Promise<void> {
  const run = runs.get(chatId);
  if (!run) return;

  run.isDiscarded = true;
  await stopRun(run);
}
