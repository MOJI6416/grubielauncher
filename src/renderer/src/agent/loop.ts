import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import {
  AgentChatMessage,
  AgentStreamEvent,
  AgentToolCall,
  AgentUsage,
  BUILTIN_AGENT_PROVIDER_ID,
} from "@/types/Agent";
import { accountAtom } from "@renderer/stores/atoms";
import { getDefaultStore } from "jotai";
import {
  abortAgentRun,
  agentCurrentChatAtom,
  agentModelsAtom,
  agentProvidersAtom,
  beginRun,
  endRun,
  isRunDiscarded,
  MAX_STEPS,
  nextId,
  readChat,
  runningChatState,
  updateChat,
} from "./store";
import { buildSystemPrompt } from "./context";
import { buildToolList, findTool, toolSpecs } from "./tools";
import {
  canGrantAlways,
  grantAlways,
  grantScope,
  needsPermission,
} from "./permissions";
import { cancelWaiters, STOP_ANSWER, waitForUser } from "./pending";
import { persistChat, startNewChat, syncChats } from "./history";
import { AgentRun, AgentTool } from "./types";
import { truncate } from "./untrusted";
import { planToolBatches } from "./toolBatches";
import {
  activeCompaction,
  COMPACTION_PROMPT,
  DEFAULT_CONTEXT_TOKENS,
  planCompaction,
  renderTranscript,
  wireMessages,
} from "./compaction";

const MIN_CONTEXT_TOKENS = 4000;

const api = window.api;

const MAX_TOOL_RESULT_CHARS = 8000;
const STREAM_SETTLE_TIMEOUT_MS = 1500;

function builtinAuth(providerId: string): { accessToken?: string } {
  if (providerId !== BUILTIN_AGENT_PROVIDER_ID) return {};
  const accessToken = getDefaultStore().get(accountAtom)?.accessToken;
  return accessToken ? { accessToken } : {};
}

function newRunId(): string {
  return `run${Math.random().toString(36).slice(2, 12)}`;
}

function serializeToolResult(result: {
  ok: boolean;
  data?: unknown;
  error?: string;
}): string {
  if (!result.ok) {
    return JSON.stringify({ error: result.error ?? "Tool failed" });
  }

  return truncate(JSON.stringify(result.data ?? null), MAX_TOOL_RESULT_CHARS);
}

function parseToolInput(raw: string): { ok: true; value: any } | { ok: false } {
  const trimmed = raw.trim();
  if (trimmed === "") return { ok: true, value: {} };

  try {
    return { ok: true, value: JSON.parse(trimmed) };
  } catch {
    return { ok: false };
  }
}

type TurnOutcome = {
  text: string;
  toolCalls: AgentToolCall[];
  reasoningDetails: unknown[];
  finishReason: string | null;
  usage?: AgentUsage;
  error?: { message: string; code?: string };
};

async function streamTurn(
  run: AgentRun,
  providerId: string,
  messages: AgentChatMessage[],
  tools: AgentTool[],
  model: string | null,
): Promise<TurnOutcome> {
  const runId = newRunId();
  const assistantId = nextId("assistant");
  const reasoningId = nextId("reasoning");

  let text = "";
  let reasoning = "";
  let hasAssistantItem = false;
  let hasReasoningItem = false;

  const outcome: TurnOutcome = {
    text: "",
    toolCalls: [],
    reasoningDetails: [],
    finishReason: null,
  };

  let settle: (() => void) | null = null;
  const settled = new Promise<void>((resolve) => {
    settle = resolve;
  });

  const handle = (event: AgentStreamEvent) => {
    if (event.runId !== runId) return;

    switch (event.type) {
      case "text": {
        text += event.delta;
        if (!hasAssistantItem) {
          hasAssistantItem = true;
          run.pushTimeline({
            kind: "assistant",
            id: assistantId,
            text,
            streaming: true,
          });
          return;
        }
        run.patchTimelineItem(assistantId, (item) =>
          item.kind === "assistant" ? { ...item, text } : item,
        );
        return;
      }
      case "reasoning": {
        reasoning += event.delta;
        if (!hasReasoningItem) {
          hasReasoningItem = true;
          run.pushTimeline({
            kind: "reasoning",
            id: reasoningId,
            text: reasoning,
            streaming: true,
          });
          return;
        }
        run.patchTimelineItem(reasoningId, (item) =>
          item.kind === "reasoning" ? { ...item, text: reasoning } : item,
        );
        return;
      }
      case "toolCalls":
        outcome.toolCalls = event.calls;
        return;
      case "reasoningDetails":
        outcome.reasoningDetails = event.details;
        return;
      case "usage":
        outcome.usage = event.usage;
        return;
      case "done":
        outcome.finishReason = event.finishReason;
        settle?.();
        return;
      case "error":
        outcome.error = { message: event.message, code: event.code };
        settle?.();
        return;
    }
  };

  const unsubscribe = api.events.onAgentStream(handle);
  run.update((state) => ({ ...state, runId }));

  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    await api.agent.chat.start(runId, {
      providerId,
      messages,
      tools: toolSpecs(tools),
      ...(model ? { model } : {}),
      ...builtinAuth(providerId),
    });

    await Promise.race([
      settled,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, STREAM_SETTLE_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    unsubscribe();
    run.update((state) => ({
      ...state,
      runId: null,
      timeline: state.timeline.map((item) => {
        if (item.id === assistantId && item.kind === "assistant") {
          return { ...item, streaming: false };
        }
        if (item.id === reasoningId && item.kind === "reasoning") {
          return { ...item, streaming: false };
        }
        return item;
      }),
    }));
  }

  outcome.text = text;
  return outcome;
}

function stoppedToolResult(call: AgentToolCall): AgentChatMessage {
  return {
    role: "tool",
    toolCallId: call.id,
    content: JSON.stringify({ error: "The user stopped the run." }),
  };
}

async function runToolCall(
  run: AgentRun,
  call: AgentToolCall,
  tools: AgentTool[],
): Promise<AgentChatMessage> {
  const tool = findTool(tools, call.name);
  const itemId = nextId("tool");

  if (!tool) {
    run.pushTimeline({
      kind: "tool",
      id: itemId,
      callId: call.id,
      name: call.name,
      label: { key: "agent.tools.unknown", params: { name: call.name } },
      status: "error",
      error: `Unknown tool "${call.name}"`,
    });

    return {
      role: "tool",
      toolCallId: call.id,
      content: JSON.stringify({ error: `Unknown tool "${call.name}"` }),
    };
  }

  const parsed = parseToolInput(call.arguments);
  if (!parsed.ok) {
    run.pushTimeline({
      kind: "tool",
      id: itemId,
      callId: call.id,
      name: call.name,
      label: tool.summarize({}),
      status: "error",
      input: call.arguments,
      error: "Arguments are not valid JSON",
    });

    return {
      role: "tool",
      toolCallId: call.id,
      content: JSON.stringify({
        error: "Arguments were not valid JSON. Send the arguments again.",
      }),
    };
  }

  const label = tool.summarize(parsed.value);

  const scope = grantScope(parsed.value);

  if (needsPermission(tool.name, tool.risk, scope)) {
    const permissionId = nextId("permission");
    const preview = tool.preview
      ? ((await tool.preview(parsed.value).catch(ignoreFailure)) ?? null)
      : null;
    if (run.read().stopping) return stoppedToolResult(call);

    run.pushTimeline({
      kind: "permission",
      id: permissionId,
      name: tool.name,
      risk: tool.risk,
      label,
      input: call.arguments,
      scope,
      preview,
      decision: null,
    });

    const decision = await waitForUser(permissionId, run.chatId);
    const resolved =
      decision === "once" || decision === "always"
        ? decision
        : decision === STOP_ANSWER
          ? "stopped"
          : "deny";

    run.patchTimelineItem(permissionId, (item) =>
      item.kind === "permission" ? { ...item, decision: resolved } : item,
    );

    if (resolved === "stopped") {
      return {
        role: "tool",
        toolCallId: call.id,
        content: JSON.stringify({
          error: "The user stopped the run before this action started.",
        }),
      };
    }

    if (resolved === "deny") {
      return {
        role: "tool",
        toolCallId: call.id,
        content: JSON.stringify({
          error:
            "The user declined this action. Do not retry it. Ask what they would like to do instead.",
        }),
      };
    }

    if (resolved === "always" && canGrantAlways(tool.risk)) {
      grantAlways(tool.name, scope);
    }
  }

  run.pushTimeline({
    kind: "tool",
    id: itemId,
    callId: call.id,
    name: call.name,
    label,
    status: "running",
    input: call.arguments,
  });

  try {
    const result = await tool.run(parsed.value, run);
    const content = serializeToolResult(result);

    run.patchTimelineItem(itemId, (item) =>
      item.kind === "tool"
        ? {
            ...item,
            status: result.ok ? "ok" : "error",
            output: result.ok ? content : undefined,
            error: result.ok ? undefined : result.error,
            ...(result.ok && result.undo ? { undo: result.undo } : {}),
          }
        : item,
    );

    return { role: "tool", toolCallId: call.id, content };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    run.patchTimelineItem(itemId, (item) =>
      item.kind === "tool"
        ? { ...item, status: "error", error: message }
        : item,
    );

    return {
      role: "tool",
      toolCallId: call.id,
      content: JSON.stringify({ error: message }),
    };
  }
}

async function runToolCalls(
  run: AgentRun,
  calls: AgentToolCall[],
  tools: AgentTool[],
): Promise<AgentChatMessage[]> {
  const results: AgentChatMessage[] = [];

  for (const batch of planToolBatches(calls, tools)) {
    if (run.read().stopping) {
      results.push(...batch.map(stoppedToolResult));
      continue;
    }

    results.push(
      ...(await Promise.all(batch.map((call) => runToolCall(run, call, tools)))),
    );
  }

  return results;
}

function contextWindow(providerId: string, model: string | null): number {
  const store = getDefaultStore();
  const id =
    model ??
    store
      .get(agentProvidersAtom)
      ?.providers.find((provider) => provider.id === providerId)?.model ??
    null;
  const info = id
    ? store.get(agentModelsAtom)[providerId]?.find((entry) => entry.id === id)
    : undefined;

  return info?.contextLength && info.contextLength >= MIN_CONTEXT_TOKENS
    ? info.contextLength
    : DEFAULT_CONTEXT_TOKENS;
}

async function completeText(
  run: AgentRun,
  providerId: string,
  model: string | null,
  messages: AgentChatMessage[],
): Promise<string | null> {
  const runId = newRunId();
  let text = "";
  let failed = false;

  let settle: (() => void) | null = null;
  const settled = new Promise<void>((resolve) => {
    settle = resolve;
  });

  const unsubscribe = api.events.onAgentStream((event) => {
    if (event.runId !== runId) return;
    if (event.type === "text") text += event.delta;
    if (event.type === "done") settle?.();
    if (event.type === "error") {
      failed = true;
      settle?.();
    }
  });

  run.update((state) => ({ ...state, runId }));
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    await api.agent.chat.start(runId, {
      providerId,
      messages,
      ...(model ? { model } : {}),
      ...builtinAuth(providerId),
    });
    await Promise.race([
      settled,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, STREAM_SETTLE_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    unsubscribe();
    run.update((state) => ({ ...state, runId: null }));
  }

  const summary = text.trim();
  return failed || summary === "" ? null : summary;
}

async function maybeCompact(
  run: AgentRun,
  providerId: string,
  model: string | null,
  force: boolean,
): Promise<void> {
  const state = run.read();
  const current = activeCompaction(state.timeline, state.messages);
  const plan = planCompaction(
    state.messages,
    current,
    contextWindow(providerId, model),
    force,
  );
  if (!plan) return;

  const itemId = nextId("compacted");
  run.pushTimeline({
    kind: "compacted",
    id: itemId,
    upto: plan.upto,
    summary: "",
    status: "running",
    tokensBefore: plan.tokensBefore,
  });

  const transcript = renderTranscript(
    state.messages.slice(plan.from, plan.upto),
    current?.summary ?? null,
  );
  const summary = await completeText(run, providerId, model, [
    { role: "system", content: COMPACTION_PROMPT },
    { role: "user", content: transcript },
  ]).catch(ignoreFailure);

  run.patchTimelineItem(itemId, (item) =>
    item.kind === "compacted"
      ? summary
        ? { ...item, summary, status: "done" }
        : { ...item, status: "failed" }
      : item,
  );
}

export type SendOptions = { forceCompact?: boolean };

export async function leaveRunningChat(): Promise<void> {
  const chatId = getDefaultStore().get(agentCurrentChatAtom);
  const state = chatId === null ? null : runningChatState(chatId);
  if (!chatId || !state?.running) return;

  void abortAgentRun();
  await persistChat(chatId, state);
}

export async function sendAgentMessage(
  providerId: string,
  userText: string,
  model: string | null = null,
  options: SendOptions = {},
): Promise<void> {
  const text = userText.trim();
  if (text === "" || readChat().running) return;

  const run = beginRun(
    getDefaultStore().get(agentCurrentChatAtom) ?? startNewChat(),
  );

  run.update((state) => ({
    ...state,
    running: true,
    stopping: false,
    steps: 0,
    messages: [
      state.messages.find((message) => message.role === "system") ?? {
        role: "system" as const,
        content: "",
      },
      ...state.messages.filter((message) => message.role !== "system"),
      { role: "user" as const, content: text },
    ],
    timeline: [
      ...state.timeline,
      { kind: "user" as const, id: nextId("user"), text },
    ],
  }));

  try {
    const tools = buildToolList();
    const systemPrompt = await buildSystemPrompt();
    run.update((state) => ({
      ...state,
      messages: [
        { role: "system" as const, content: systemPrompt },
        ...state.messages.filter((message) => message.role !== "system"),
      ],
    }));
    if (run.read().stopping) return;

    for (let step = 0; step < MAX_STEPS; step++) {
      run.update((state) => ({ ...state, steps: step + 1 }));

      await maybeCompact(
        run,
        providerId,
        model,
        step === 0 && options.forceCompact === true,
      );
      if (run.read().stopping) return;

      const current = run.read();
      const outcome = await streamTurn(
        run,
        providerId,
        wireMessages(
          current.messages,
          activeCompaction(current.timeline, current.messages),
        ),
        tools,
        model,
      );

      if (outcome.usage) {
        run.update((state) => ({ ...state, usage: outcome.usage ?? state.usage }));
      }

      const stopped = run.read().stopping;

      if (outcome.error && !stopped) {
        run.pushTimeline({
          kind: "error",
          id: nextId("error"),
          message: outcome.error.message,
          code: outcome.error.code,
        });
        return;
      }

      const assistantMessage: AgentChatMessage = {
        role: "assistant",
        content: outcome.text,
        ...(outcome.toolCalls.length ? { toolCalls: outcome.toolCalls } : {}),
        ...(outcome.reasoningDetails.length
          ? { reasoningDetails: outcome.reasoningDetails }
          : {}),
      };

      if (stopped) {
        if (outcome.text.trim() !== "") {
          run.update((state) => ({
            ...state,
            messages: [
              ...state.messages,
              { role: "assistant", content: outcome.text },
            ],
          }));
        }
        return;
      }

      run.update((state) => ({
        ...state,
        messages: [...state.messages, assistantMessage],
      }));

      if (outcome.toolCalls.length === 0) {
        if (outcome.text.trim() === "") {
          const usedToolsBefore = run.read().messages.some(
            (message) => message.role === "tool",
          );

          run.pushTimeline({
            kind: "error",
            id: nextId("error"),
            message: usedToolsBefore
              ? "emptyTurnMidRun"
              : tools.length > 0
                ? "emptyTurnWithTools"
                : "emptyTurn",
            code: outcome.finishReason
              ? `finish_reason=${outcome.finishReason}`
              : undefined,
          });
        }
        return;
      }

      const results = await runToolCalls(run, outcome.toolCalls, tools);

      run.update((state) => ({
        ...state,
        messages: [...state.messages, ...results],
      }));

      if (run.read().stopping) return;
    }

    run.pushTimeline({
      kind: "error",
      id: nextId("error"),
      message: "stepLimit",
      code: "AGENT-STEPS",
    });
  } finally {
    cancelWaiters(run.chatId);

    if (run.read().stopping) {
      run.pushTimeline({ kind: "stopped", id: nextId("stopped") });
    }

    run.update((state) => ({
      ...state,
      running: false,
      stopping: false,
      runId: null,
    }));

    try {
      if (!isRunDiscarded(run)) {
        await persistChat(run.chatId, run.read());
        void syncChats();
      }
    } finally {
      endRun(run);
    }
  }
}

export async function retryLastTurn(
  providerId: string,
  model: string | null = null,
  options: SendOptions = {},
): Promise<void> {
  const state = readChat();
  if (state.running) return;

  const userIndex = state.messages.findLastIndex(
    (message) => message.role === "user",
  );
  if (userIndex < 0) return;

  const lastUser = state.messages[userIndex];
  if (!("content" in lastUser)) return;

  const timelineIndex = state.timeline.findLastIndex(
    (item) => item.kind === "user" && item.text === lastUser.content,
  );

  updateChat((current) => ({
    ...current,
    messages: current.messages.slice(0, userIndex),
    timeline:
      timelineIndex >= 0
        ? current.timeline.slice(0, timelineIndex)
        : current.timeline,
    planItemId: null,
  }));

  await sendAgentMessage(providerId, lastUser.content, model, options);
}
