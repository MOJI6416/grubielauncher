import { useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Plus, ShieldCheck, Sparkles, Wrench } from "@/components/icons";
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
import { cn } from "@/lib/utils";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import { goBack } from "@renderer/navigation/navigate";
import type { AgentView } from "@renderer/navigation/routes";
import { versionsAtom } from "@renderer/stores/atoms";
import { readRailPreference } from "@renderer/features/agent/railPreference";
import { AgentProvidersSkeleton } from "@renderer/features/agent/AgentProvidersSkeleton";
import { ChatListSkeleton } from "@renderer/features/agent/ChatListSkeleton";

const SUGGESTION_WIDTHS = ["w-3/5", "w-2/3", "w-1/2", "w-3/5"];
const TOOL_GROUP_WIDTHS = [
  "w-20",
  "w-16",
  "w-14",
  "w-24",
  "w-12",
  "w-16",
  "w-20",
];

function HistoryRailSkeleton() {
  const { t } = useTranslation();

  return (
    <div className="surface-lit flex h-full min-h-0 w-52 shrink-0 flex-col rounded-xl bg-surface-2">
      <div className="space-y-2 p-2">
        <Button
          variant="outline"
          size="sm"
          tabIndex={-1}
          aria-hidden
          className="pointer-events-none w-full justify-start"
        >
          <Plus className="size-3.5" />
          {t("agent.newChat")}
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden p-1.5">
        <ChatListSkeleton />
      </div>
    </div>
  );
}

function ChatAreaSkeleton() {
  const { t } = useTranslation();
  const versions = useAtomValue(versionsAtom);
  const suggestions = SUGGESTION_WIDTHS.slice(0, versions.length > 1 ? 4 : 3);

  return (
    <section className="surface-lit flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-surface-2">
      <header className="flex h-10 shrink-0 items-center gap-2 px-4">
        <Sparkles className="size-4 shrink-0 text-muted-foreground" />
        <Skeleton className="h-3.5 w-28 rounded" />
      </header>

      <Empty className="min-h-0 gap-3 px-8">
        <EmptyHeader className="max-w-md">
          <EmptyMedia variant="icon">
            <Sparkles />
          </EmptyMedia>
          <EmptyTitle className="text-base">{t("agent.emptyTitle")}</EmptyTitle>
          <EmptyDescription className="text-xs leading-5">
            {t("agent.emptyHint")}
          </EmptyDescription>
        </EmptyHeader>

        <EmptyContent className="grid max-w-md grid-cols-1 gap-1.5">
          {suggestions.map((width, index) => (
            <div
              key={index}
              className="flex h-11 items-center gap-2.5 rounded-xl bg-surface-3 px-3"
            >
              <Skeleton className="size-4 shrink-0 rounded" />
              <Skeleton className={cn("h-2.5 rounded", width)} />
            </div>
          ))}
        </EmptyContent>

        <div className="flex h-4 items-center">
          <Skeleton className="h-2.5 w-48 rounded" />
        </div>
      </Empty>

      <div className="shrink-0 border-t border-border px-4 py-2.5">
        <div className="flex items-end gap-2">
          <Skeleton className="h-9 min-w-0 flex-1 rounded-lg" />
          <Skeleton className="size-11 shrink-0 rounded-lg" />
        </div>
        <div className="mt-1.5 flex h-8 items-center gap-2">
          <Skeleton className="h-8 w-44 shrink-0 rounded-lg" />
          <span className="flex shrink-0 items-center gap-1 text-faint">
            <Wrench className="size-3.5" />
            <Skeleton className="h-2.5 w-3 rounded" />
          </span>
          <span className="ml-auto min-w-0 truncate text-xs text-faint">
            {t("agent.sendHint")}
          </span>
        </div>
      </div>
    </section>
  );
}

function ContextRailSkeleton() {
  const { t } = useTranslation();

  return (
    <aside className="surface-lit flex h-full min-h-0 w-60 shrink-0 flex-col gap-2.5 overflow-hidden rounded-xl bg-surface-2 p-2.5">
      <div>
        <div className="flex items-center gap-2 px-1 pb-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t("agent.rail.tools")}
          </span>
          <Skeleton className="ml-auto h-2.5 w-8 rounded" />
        </div>
        <div className="space-y-0.5">
          {TOOL_GROUP_WIDTHS.map((width, index) => (
            <div key={index} className="flex h-7 items-center gap-2 px-1.5">
              <Skeleton className={cn("h-2.5 rounded", width)} />
              <Skeleton className="ml-auto h-2.5 w-3 rounded" />
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center gap-2 px-1 pb-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t("agent.rail.permissions")}
          </span>
        </div>
        <p className="flex items-start gap-1.5 px-1 text-xs text-faint">
          <ShieldCheck className="mt-px size-3.5 shrink-0" />
          {t("agent.rail.permissionsEmpty")}
        </p>
      </div>
    </aside>
  );
}

export function AgentBodySkeleton() {
  const [isRailOpen] = useState(() => readRailPreference());

  return (
    <div aria-busy className="flex min-h-0 flex-1 gap-3">
      <HistoryRailSkeleton />
      <ChatAreaSkeleton />
      {isRailOpen && <ContextRailSkeleton />}
    </div>
  );
}

export function AgentSkeleton({ view }: { view?: AgentView }) {
  const { t } = useTranslation();

  if (view === "providers") {
    return (
      <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
        <PageHeader
          title={t("agent.providers.title")}
          onBack={() => goBack()}
        />
        <div className="-mr-1 min-h-0 flex-1 overflow-hidden pr-1">
          <div className="flex w-full max-w-2xl min-w-0 flex-col gap-3">
            <AgentProvidersSkeleton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <PageHeader
        title={t("agent.title")}
        actions={
          <>
            <Skeleton className="h-8 w-32 rounded-lg" />
            <Skeleton className="size-8 rounded-lg" />
          </>
        }
      />
      <AgentBodySkeleton />
    </div>
  );
}
