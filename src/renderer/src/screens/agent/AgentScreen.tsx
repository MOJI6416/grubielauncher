import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getDefaultStore, useAtom, useAtomValue } from "jotai";
import {
  ClipboardCopy,
  CircleAlert,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  RotateCcw,
  KeyRound,
  Sparkles,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Hint } from "@renderer/components/Hint";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import {
  leaveRunningChat,
  retryLastTurn,
  sendAgentMessage,
} from "@renderer/agent/loop";
import { chatToMarkdown } from "@renderer/agent/transcript";
import {
  openChat,
  refreshChats,
  startNewChat,
  syncChats,
} from "@renderer/agent/history";
import {
  agentChatAtom,
  agentChatsAtom,
  agentCurrentChatAtom,
  agentDraftAtom,
  agentModelAtom,
  agentProvidersAtom,
} from "@renderer/agent/store";
import { buildToolList } from "@renderer/agent/tools";
import {
  accountAtom,
  internetAtom,
  versionsAtom,
} from "@renderer/stores/atoms";
import { goBack, navigate } from "@renderer/navigation/navigate";
import { historyAtom } from "@renderer/navigation/store";
import {
  isSameRoute,
  type AgentView,
  type Route,
} from "@renderer/navigation/routes";
import { openConnectivityCheck } from "@renderer/features/install/installUi";
import { pendingInteraction } from "@renderer/features/agent/timelineGroups";
import type { AgentErrorRecovery } from "@renderer/features/agent/providerErrors";
import {
  useRailPreference,
} from "@renderer/features/agent/railPreference";
import { AgentTimeline } from "@renderer/features/agent/AgentTimeline";
import { AgentComposer } from "@renderer/features/agent/AgentComposer";
import { AgentHistoryRail } from "@renderer/features/agent/AgentHistoryRail";
import { AgentContextRail } from "@renderer/features/agent/AgentContextRail";
import { AgentProvidersView } from "@renderer/features/agent/AgentProvidersView";
import { AgentEmptyState } from "@renderer/features/agent/AgentEmptyState";
import {
  isBuiltinLocked,
  useBuiltinStatus,
} from "@renderer/features/agent/builtinStatus";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

export function AgentScreen({
  chatId,
  view,
}: {
  chatId?: string;
  view?: AgentView;
}) {
  const { t } = useTranslation();
  const chat = useAtomValue(agentChatAtom);
  const [providers, setProviders] = useAtom(agentProvidersAtom);
  const currentChatId = useAtomValue(agentCurrentChatAtom);
  const model = useAtomValue(agentModelAtom);
  const [pendingDraft, setPendingDraft] = useAtom(agentDraftAtom);
  const isOnline = useAtomValue(internetAtom);
  const account = useAtomValue(accountAtom);
  const versions = useAtomValue(versionsAtom);
  const chats = useAtomValue(agentChatsAtom);
  const [draft, setDraft] = useState("");
  const [providersFailed, setProvidersFailed] = useState(false);
  const [isRailOpen, toggleRail] = useRailPreference();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const openedRef = useRef<string | null>(null);

  const toolNames = useMemo(
    () => buildToolList().map((tool) => tool.name),
    [isOnline, account],
  );

  const loadProviders = useCallback(async () => {
    const next = await api.agent.providers.list();
    setProvidersFailed(next === null);
    if (next) setProviders(next);
  }, [setProviders]);

  useEffect(() => {
    if (providers) return;
    void loadProviders();
  }, [providers, loadProviders]);

  useEffect(() => {
    void refreshChats().then(() => syncChats());
  }, []);

  useEffect(() => {
    if (!chatId || chatId === currentChatId) return;
    if (openedRef.current === chatId) return;

    openedRef.current = chatId;
    void leaveRunningChat(true).then(() => openChat(chatId));
  }, [chatId, currentChatId]);

  useEffect(() => {
    if (pendingDraft === null) return;

    startNewChat();
    setDraft(pendingDraft);
    setPendingDraft(null);
    inputRef.current?.focus();
  }, [pendingDraft, setPendingDraft]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const active = providers?.providers.find(
    (provider) => provider.id === providers.selectedId,
  );

  const builtinStatus = useBuiltinStatus(
    Boolean(active?.builtin),
    chat.running,
  );
  const canUse =
    Boolean(active?.hasKey) && !isBuiltinLocked(active?.builtin, builtinStatus);

  const blocked = pendingInteraction(chat.timeline) !== null;

  const chatTitle =
    chats.find((entry) => entry.id === currentChatId)?.title ??
    t("agent.newChat");

  const openProviders = useCallback(() => {
    navigate({ name: "agent", chatId, view: "providers" });
  }, [chatId]);

  const closeProviders = useCallback(() => {
    const target: Route = { name: "agent", chatId };
    const history = getDefaultStore().get(historyAtom);
    const previous = history.entries[history.index - 1]?.route;
    if (previous && isSameRoute(previous, target)) goBack();
    else navigate(target, { replace: true });
  }, [chatId]);

  const submit = useCallback(async () => {
    if (!active || !canUse || chat.running || draft.trim() === "") return;

    if (!currentChatId) startNewChat();

    countFeature("agent.send");
    const text = draft;
    setDraft("");
    await sendAgentMessage(active.id, text, model);
  }, [active, canUse, chat.running, currentChatId, draft, model]);

  const reply = useCallback(
    (text: string) => {
      if (!active || !canUse || chat.running) return;
      countFeature("agent.send");
      void sendAgentMessage(active.id, text, model);
    },
    [active, canUse, chat.running, model],
  );

  const newChat = useCallback(async () => {
    countFeature("agent.newChat");
    await leaveRunningChat(true);
    startNewChat();
    setDraft("");
    openedRef.current = null;
    navigate({ name: "agent" }, { replace: true });
    inputRef.current?.focus();
  }, []);

  const recover = useCallback(
    (recovery: AgentErrorRecovery) => {
      if (recovery === "providers") {
        openProviders();
        return;
      }
      if (recovery === "connectivity") {
        openConnectivityCheck();
        return;
      }
      if (recovery === "compact") {
        const lastCompaction = chat.timeline.findLast(
          (item) => item.kind === "compacted",
        );
        if (
          lastCompaction?.kind === "compacted" &&
          lastCompaction.status === "failed"
        ) {
          void newChat();
          return;
        }
        if (active)
          void retryLastTurn(active.id, model, { forceCompact: true });
        return;
      }
      if (recovery === "newChat") {
        void newChat();
        return;
      }
      if (recovery === "retry" || recovery === "continue") {
        if (active) void retryLastTurn(active.id, model);
        return;
      }
      if (recovery === "model") {
        document
          .querySelector<HTMLButtonElement>("#agent-model-picker button")
          ?.click();
      }
    },
    [active, chat.timeline, model, newChat, openProviders],
  );


  if (view === "providers") {
    return (
      <AgentProvidersView onBack={closeProviders} onChange={setProviders} />
    );
  }

  const header = (
    <PageHeader
      title={t("agent.title")}
      actions={
        <>
          <Button variant="outline" size="sm" onClick={openProviders}>
            <KeyRound />
            {t("agent.providers.title")}
          </Button>
          <Hint content={t("agent.rail.toggle")}>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={t("agent.rail.toggle")}
              aria-pressed={isRailOpen}
              onClick={toggleRail}
            >
              {isRailOpen ? <PanelRightClose /> : <PanelRightOpen />}
            </Button>
          </Hint>
        </>
      }
    />
  );

  if (!providers) {
    if (providersFailed) {
      return (
        <div className="flex h-full min-h-0 flex-col gap-3">
          {header}
          <Empty className="surface-lit min-h-0 flex-1 rounded-xl bg-surface-2">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CircleAlert />
              </EmptyMedia>
              <EmptyTitle>{t("agent.providers.loadFailed")}</EmptyTitle>
              <EmptyDescription>
                {t("agent.providers.loadFailedHint")}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setProvidersFailed(false);
                  void loadProviders();
                }}
              >
                <RefreshCw />
                {t("common.retry")}
              </Button>
            </EmptyContent>
          </Empty>
        </div>
      );
    }

    return (
      <div className="flex h-full min-h-0 flex-col gap-3">
        {header}
        <div className="flex min-h-0 flex-1 gap-3">
          <Skeleton className="h-full w-52 rounded-xl" />
          <Skeleton className="h-full flex-1 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      {header}

      <div className="flex min-h-0 flex-1 gap-3">
        <AgentHistoryRail
          onNewChat={() => void newChat()}
          onOpenChat={(id) => navigate({ name: "agent", chatId: id })}
        />

        <section className="surface-lit flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-surface-2">
          <header className="flex h-10 shrink-0 items-center gap-2 px-4">
            <Sparkles className="size-4 shrink-0 text-muted-foreground" />
            <Hint content={chatTitle} variant="text" truncatedOnly>
              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                {chatTitle}
              </span>
            </Hint>

            {chat.timeline.length > 0 && !chat.running && (
              <>
                <Hint content={t("agent.retry")}>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("agent.retry")}
                    onClick={() => {
                      if (active) void retryLastTurn(active.id, model);
                    }}
                  >
                    <RotateCcw />
                  </Button>
                </Hint>
                <Hint content={t("agent.copyTranscript")}>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("agent.copyTranscript")}
                    onClick={async () => {
                      await copyWithFeedback(
                        chatToMarkdown(t("agent.title"), chat.timeline),
                      );
                    }}
                  >
                    <ClipboardCopy />
                  </Button>
                </Hint>
              </>
            )}
          </header>

          {chat.timeline.length === 0 ? (
            <AgentEmptyState
              disabled={!canUse}
              instanceCount={versions.length}
              toolCount={toolNames.length}
              onPickSuggestion={(text) => {
                setDraft(text);
                inputRef.current?.focus();
              }}
            />
          ) : (
            <AgentTimeline
              items={chat.timeline}
              onRecover={recover}
              running={chat.running}
              onReply={reply}
            />
          )}

          <AgentComposer
            draft={draft}
            onDraftChange={setDraft}
            onSubmit={() => void submit()}
            onOpenProviders={openProviders}
            inputRef={inputRef}
            provider={active}
            blocked={blocked}
            toolCount={toolNames.length}
          />
        </section>

        {isRailOpen && (
          <AgentContextRail
            toolNames={toolNames}
            isOnline={isOnline}
            hasAccount={Boolean(account)}
          />
        )}
      </div>
    </div>
  );
}
