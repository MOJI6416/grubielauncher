import type { KeyboardEvent, Ref } from "react";
import { useTranslation } from "react-i18next";
import {
  CircleAlert,
  Search,
  SearchX,
  type IconComponent,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  AccountHead,
  type HeadFace,
} from "@renderer/features/accounts/AccountHead";
import { Hint } from "@renderer/components/Hint";
import { LoadMoreRow } from "@renderer/components/LoadMoreRow";
import { SearchField } from "@renderer/components/SearchField";
import { searchSnippet } from "./chatSnippet";
import {
  SEARCH_QUERY_LIMIT,
  SEARCH_QUERY_MIN,
  type ChatSearch,
} from "./useChatSearch";

const SKELETON_ROWS = ["w-3/5", "w-2/5", "w-4/5", "w-1/2"];

function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const rows = [
    ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
      "[data-search-result]",
    ),
  ];
  const index = rows.findIndex((row) => row === document.activeElement);
  if (index === -1) return;

  event.preventDefault();
  rows[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
}

export function ChatSearchButton({ search }: { search: ChatSearch }) {
  const { t } = useTranslation();
  if (!search.isAvailable) return null;

  return (
    <Hint content={t("friends.chatSearch")}>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={t("friends.chatSearch")}
        aria-pressed={search.isOpen}
        className={cn(search.isOpen && "bg-row-selected")}
        onClick={search.toggle}
      >
        <Search className="size-4" />
      </Button>
    </Hint>
  );
}

export function ChatSearchBar({
  search,
  inputRef,
  onFocusResults,
}: {
  search: ChatSearch;
  inputRef: Ref<HTMLInputElement>;
  onFocusResults: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
      <SearchField
        ref={inputRef}
        autoFocus
        value={search.query}
        maxLength={SEARCH_QUERY_LIMIT}
        loading={search.status === "loading"}
        placeholder={t("friends.chatSearch")}
        aria-label={t("friends.chatSearch")}
        className="flex-1"
        onValueChange={search.setQuery}
        onFocus={search.showList}
        onClick={search.showList}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !search.query) {
            event.preventDefault();
            search.close();
          }
          if (event.key === "ArrowDown") {
            event.preventDefault();
            onFocusResults();
          }
        }}
      />
      <Button size="sm" variant="ghost" onClick={search.close}>
        {t("common.close")}
      </Button>
    </div>
  );
}

function SearchNote({
  icon: Icon,
  text,
}: {
  icon: IconComponent;
  text: string;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
      <span className="flex size-9 items-center justify-center rounded-lg bg-muted">
        <Icon className="size-4 text-muted-foreground" />
      </span>
      <p className="max-w-xs text-xs leading-5 text-muted-foreground">{text}</p>
    </div>
  );
}

function SearchResultsSkeleton() {
  return (
    <div aria-busy className="flex flex-col px-2 py-2">
      {SKELETON_ROWS.map((width) => (
        <div key={width} className="flex items-start gap-3 px-2 py-2">
          <Skeleton className="size-8 shrink-0 rounded-lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 pt-0.5">
            <Skeleton className="h-2.5 w-28 rounded" />
            <Skeleton className={cn("h-2.5 rounded", width)} />
          </div>
        </div>
      ))}
    </div>
  );
}

function SearchBody({
  search,
  ownUserId,
  resolveSender,
  formatMoment,
  onOpen,
}: ChatSearchResultsProps) {
  const { t } = useTranslation();
  const { results, status } = search;
  const query = search.query.trim();

  if (query.length < SEARCH_QUERY_MIN) {
    return <SearchNote icon={Search} text={t("friends.chatSearchHint")} />;
  }

  if (results.length === 0) {
    if (status === "loading" || status === "idle" || search.isLoadingMore) {
      return <SearchResultsSkeleton />;
    }
    if (status === "failed") {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-1">
          <CircleAlert className="size-4 text-warning" />
          <LoadMoreRow
            isLoading={false}
            failedText={search.error}
            onRetry={search.retry}
          />
        </div>
      );
    }
    if (!search.hasMore) {
      return (
        <SearchNote
          icon={SearchX}
          text={t("friends.chatSearchEmpty", { query })}
        />
      );
    }
  }

  return (
    <ScrollArea className="h-full min-w-0">
      <div className="flex min-w-0 flex-col px-2 py-2" onKeyDown={moveFocus}>
        {results.map((message) => {
          const sender = resolveSender(message.sender);
          return (
            <button
              key={message.id}
              type="button"
              data-search-result
              className="flex w-full min-w-0 items-start gap-3 rounded-lg px-2 py-2 text-left transition-colors outline-none hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              onClick={() => onOpen(message.id ?? "")}
            >
              <AccountHead account={sender} size={32} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex min-w-0 items-baseline gap-2">
                  <span className="min-w-0 truncate text-xs font-medium">
                    {message.sender === ownUserId
                      ? t("friends.you")
                      : sender.nickname}
                  </span>
                  <span className="shrink-0 text-xs text-faint tabular-nums">
                    {formatMoment(message.time)}
                  </span>
                </span>
                <span className="line-clamp-2 text-xs leading-5 wrap-anywhere text-muted-foreground">
                  {searchSnippet(message.message.value, query).map(
                    (part, index) =>
                      part.hit ? (
                        <mark
                          key={index}
                          className="rounded-[2px] bg-primary-soft text-foreground"
                        >
                          {part.text}
                        </mark>
                      ) : (
                        <span key={index}>{part.text}</span>
                      ),
                  )}
                </span>
              </span>
            </button>
          );
        })}

        {status === "failed" || search.isLoadingMore ? (
          <LoadMoreRow
            isLoading={search.isLoadingMore}
            failedText={status === "failed" ? search.error : undefined}
            onRetry={search.retry}
          />
        ) : (
          search.hasMore && (
            <Button
              size="sm"
              variant="ghost"
              className="mx-auto my-1"
              onClick={search.loadMore}
            >
              {t("common.more")}
            </Button>
          )
        )}
      </div>
    </ScrollArea>
  );
}

interface ChatSearchResultsProps {
  search: ChatSearch;
  ownUserId?: string;
  resolveSender: (senderId: string) => HeadFace;
  formatMoment: (time: string | number | Date) => string;
  onOpen: (messageId: string) => void;
}

export function ChatSearchResults(props: ChatSearchResultsProps) {
  return (
    <div className="absolute inset-0 z-10">
      <SearchBody {...props} />
    </div>
  );
}
