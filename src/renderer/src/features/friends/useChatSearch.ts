import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAtomValue } from "jotai";
import type { Socket } from "socket.io-client";
import { useTranslation } from "react-i18next";
import type { IMessage } from "@/types/IMessage";
import { operationErrorMessage } from "@renderer/features/voice/useVoicePing";
import { blockedIdsAtom } from "./blockedUsers";
import { isSameChat, type ChatTarget } from "./chatTarget";
import { hasChatToolsAtom } from "./serverFeatures";

const SEARCH_DELAY_MS = 350;
const SEARCH_TIMEOUT_MS = 15_000;

export const SEARCH_QUERY_MIN = 2;
export const SEARCH_QUERY_LIMIT = 100;

export type ChatSearchStatus = "idle" | "loading" | "ready" | "failed";

export interface ChatSearch {
  isAvailable: boolean;
  isOpen: boolean;
  isListOpen: boolean;
  query: string;
  results: IMessage[];
  status: ChatSearchStatus;
  isLoadingMore: boolean;
  hasMore: boolean;
  error: string;
  open: () => void;
  close: () => void;
  toggle: () => void;
  showList: () => void;
  hideList: () => void;
  setQuery: (query: string) => void;
  loadMore: () => void;
  retry: () => void;
}

interface FoundPage extends ChatTarget {
  requestId?: string;
  messages?: IMessage[];
  hasMore?: boolean;
  cursor?: number | null;
}

let requestCounter = 0;

function nextRequestId(): string {
  requestCounter += 1;
  return `search-${requestCounter}`;
}

export function mergeFound(
  previous: IMessage[],
  incoming: IMessage[],
): IMessage[] {
  const known = new Set(previous.map((message) => message.id));
  return [...previous, ...incoming.filter((message) => !known.has(message.id))];
}

export function useChatSearch({
  friendId,
  groupId,
  socket,
  isConnected,
}: ChatTarget & { socket?: Socket; isConnected: boolean }): ChatSearch {
  const { t } = useTranslation();
  const isAvailable = useAtomValue(hasChatToolsAtom);
  const blockedIds = useAtomValue(blockedIdsAtom);

  const [isOpen, setIsOpen] = useState(false);
  const [isListOpen, setIsListOpen] = useState(false);
  const [query, setQueryText] = useState("");
  const [found, setFound] = useState<IMessage[]>([]);
  const [status, setStatus] = useState<ChatSearchStatus>("idle");
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const [errorCode, setErrorCode] = useState("");
  const [attempt, setAttempt] = useState(0);

  const requestRef = useRef<{ id: string; isMore: boolean } | null>(null);
  const timerRef = useRef<number | null>(null);

  const forgetRequest = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    requestRef.current = null;
  }, []);

  const fail = useCallback(
    (code: string) => {
      forgetRequest();
      setIsLoadingMore(false);
      setErrorCode(code);
      setStatus("failed");
    },
    [forgetRequest],
  );

  const ask = useCallback(
    (text: string, before?: number) => {
      forgetRequest();
      if (!socket?.connected) {
        fail("offline");
        return;
      }

      const id = nextRequestId();
      requestRef.current = { id, isMore: before !== undefined };
      timerRef.current = window.setTimeout(
        () => fail("timeout"),
        SEARCH_TIMEOUT_MS,
      );
      socket.emit("searchMessages", {
        ...(groupId ? { groupId } : { friendId }),
        query: text,
        requestId: id,
        ...(before === undefined ? {} : { before }),
      });
    },
    [fail, forgetRequest, friendId, groupId, socket],
  );

  const reset = useCallback(() => {
    forgetRequest();
    setQueryText("");
    setFound([]);
    setCursor(null);
    setErrorCode("");
    setStatus("idle");
    setIsLoadingMore(false);
    setIsListOpen(false);
  }, [forgetRequest]);

  const close = useCallback(() => {
    reset();
    setIsOpen(false);
  }, [reset]);

  useEffect(() => close, [close, friendId, groupId]);

  const wanted = query.trim();

  useEffect(() => {
    if (!isOpen) return;

    forgetRequest();
    setIsLoadingMore(false);
    if (wanted.length < SEARCH_QUERY_MIN) {
      setFound([]);
      setCursor(null);
      setStatus("idle");
      return;
    }

    setStatus("loading");
    const timer = window.setTimeout(() => ask(wanted), SEARCH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [ask, attempt, forgetRequest, isConnected, isOpen, wanted]);

  useEffect(() => {
    if (!socket) return;

    const target = { friendId, groupId };

    const onFound = (page: FoundPage) => {
      const request = requestRef.current;
      if (!request || page?.requestId !== request.id) return;
      if (!isSameChat(target, page)) return;

      forgetRequest();
      const messages = Array.isArray(page.messages) ? page.messages : [];
      setFound((previous) =>
        request.isMore ? mergeFound(previous, messages) : messages,
      );
      setCursor(page.hasMore && page.cursor ? page.cursor : null);
      setErrorCode("");
      setStatus("ready");
      setIsLoadingMore(false);
    };

    const onError = (
      error: {
        operation?: string;
        code?: string;
        requestId?: string;
      } & ChatTarget,
    ) => {
      if (error?.operation !== "searchMessages") return;
      if (!requestRef.current || !isSameChat(target, error)) return;
      if (error.requestId && error.requestId !== requestRef.current.id) return;
      fail(error.code || "unknown");
    };

    const onEdited = (data: {
      messageId?: string;
      message?: IMessage["message"];
    }) => {
      if (!data?.messageId || !data.message) return;
      const { messageId, message } = data;
      setFound((previous) =>
        previous.map((item) =>
          item.id === messageId ? { ...item, message } : item,
        ),
      );
    };

    const onDeleted = (data: { messageId?: string }) => {
      if (!data?.messageId) return;
      setFound((previous) =>
        previous.filter((item) => item.id !== data.messageId),
      );
    };

    const editedEvent = groupId ? "groupMessageEdited" : "messageEdited";
    const deletedEvent = groupId ? "groupMessageDeleted" : "deleteMessage";
    socket.on("messagesFound", onFound);
    socket.on("operationError", onError);
    socket.on(editedEvent, onEdited);
    socket.on(deletedEvent, onDeleted);

    return () => {
      socket.off("messagesFound", onFound);
      socket.off("operationError", onError);
      socket.off(editedEvent, onEdited);
      socket.off(deletedEvent, onDeleted);
    };
  }, [fail, forgetRequest, friendId, groupId, socket]);

  const open = useCallback(() => {
    setIsOpen(true);
    setIsListOpen(true);
  }, []);

  const toggle = useCallback(() => {
    if (isOpen) close();
    else open();
  }, [close, isOpen, open]);

  const setQuery = useCallback((text: string) => {
    setQueryText(text);
    setIsListOpen(true);
  }, []);

  const loadMore = useCallback(() => {
    if (cursor === null || requestRef.current) return;
    setIsLoadingMore(true);
    ask(wanted, cursor);
  }, [ask, cursor, wanted]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  const showList = useCallback(() => setIsListOpen(true), []);
  const hideList = useCallback(() => setIsListOpen(false), []);

  const results = useMemo(
    () => found.filter((message) => !blockedIds.has(message.sender)),
    [blockedIds, found],
  );

  return useMemo(
    () => ({
      isAvailable,
      isOpen,
      isListOpen: isOpen && isListOpen,
      query,
      results,
      status,
      isLoadingMore,
      hasMore: cursor !== null,
      error: errorCode ? operationErrorMessage(t, errorCode) : "",
      open,
      close,
      toggle,
      showList,
      hideList,
      setQuery,
      loadMore,
      retry,
    }),
    [
      close,
      cursor,
      errorCode,
      hideList,
      isAvailable,
      isListOpen,
      isLoadingMore,
      isOpen,
      loadMore,
      open,
      query,
      results,
      retry,
      setQuery,
      showList,
      status,
      t,
      toggle,
    ],
  );
}
