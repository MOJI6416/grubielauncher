import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { toast } from "@renderer/utilities/toast";
import {
  ArrowDown,
  Check,
  CircleAlert,
  ImagePlus,
  Loader2,
  MessageSquareDashed,
  Package,
  Paperclip,
  PencilLine,
  Reply,
  RotateCw,
  SendHorizontal,
  UserPlus,
  Users,
  X,
} from "@/components/icons";
import {
  AccountHead,
  type HeadFace,
} from "@renderer/features/accounts/AccountHead";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { DropVeil } from "@renderer/components/DropVeil";
import { Hint } from "@renderer/components/Hint";
import { useFileDrop } from "@renderer/utilities/useDropZone";
import { ChatMessagesSkeleton } from "./ChatSkeleton";
import type { MediaViewerItem } from "@renderer/components/mediaViewer/MediaViewer";
import { cn } from "@/lib/utils";
import { authDataAtom } from "@renderer/stores/atoms";
import { hasOpenWindow } from "@renderer/utilities/openLayer";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import {
  findSticker,
  stickerValue,
  type StickerItem,
} from "@renderer/features/stickers/catalog";
import type { IModpack } from "@/types/Backend";
import type { Version } from "@renderer/classes/Version";
import type { IGroup } from "@/types/Voice";
import type { IMessage } from "@/types/IMessage";
import { blockedIdsAtom } from "./blockedUsers";
import { buildChatRows } from "./chatTimeline";
import {
  appendedEntries,
  firstUnreadKey,
  lastEditableMessage,
  quoteMessage,
  type ChatEntry,
} from "./chatEntries";
import { insertAtCursor } from "./chatEmoji";
import { isTrustedImageUrl } from "./chatLinks";
import {
  ChatMentionList,
  MENTION_LIST_ID,
  mentionOptionId,
} from "./ChatMentionList";
import type { MentionCandidate } from "./chatMentions";
import { ChatMessageList } from "./ChatMessageList";
import { ChatSearchBar, ChatSearchResults } from "./ChatSearch";
import { hasChatToolsAtom } from "./serverFeatures";
import type { ChatSearch } from "./useChatSearch";
import { useChatScroll } from "./useChatScroll";
import { useMentionPicker } from "./useMentionPicker";
import type { ChatEditor } from "./useMessageEdit";
import {
  MAX_PENDING_IMAGES,
  isChatImageFile,
  pickChatImages,
} from "./chatAttachments";
import { AttachmentTray, type PendingImage } from "./AttachmentTray";
import { useChatHandoff } from "./chatHandoff";
import { ExpressionPicker } from "./ExpressionPicker";
import { ChatImageViewer } from "./ChatImageViewer";

const api = window.api;

const UNREAD_ANCHOR_OFFSET = 44;
const EARLIER_LOAD_THRESHOLD = 160;
const MESSAGE_LIMIT = 4000;
const COUNTER_FROM = 3500;
const JUMP_PAGE_SIZE = 200;
const JUMP_PAGE_LIMIT = 10;

let pendingImageCounter = 0;

export type SenderView = HeadFace;

interface PendingJump {
  id: string;
  pages: number;
  count: number;
}

export interface ChatSurfaceProps {
  entries: ChatEntry[];
  header: ReactNode;
  resolveSender: (senderId: string) => SenderView;
  isLoadingHistory: boolean;
  isLoadingEarlier?: boolean;
  hasMoreHistory?: boolean;
  historyError?: string | null;
  onReloadHistory?: () => void;
  onLoadEarlier?: (limit?: number) => boolean | void;
  readReceiptKey?: string;
  isSending: boolean;
  isOffline?: boolean;
  unreadCount?: number;
  messageText: string;
  replyMessage?: IMessage | null;
  imageUploadProgress?: number | null;
  modpacks: Map<string, IModpack>;
  failedModpacks: Set<string>;
  goneModpacks?: Set<string>;
  versionsByShareCode: Map<string, Version>;
  canAttachImage: boolean;
  attachBuilds: Version[];
  attachGroups?: IGroup[];
  emptyHint?: string;
  onMessageChange: (text: string) => void;
  onSend: () => void;
  onSendImageFile: (file: File) => Promise<boolean>;
  onCancelImageUpload?: () => void;
  onSendSticker?: (value: string) => void;
  onReply: (message: IMessage) => void;
  onCancelReply: () => void;
  onDeleteMessage: (message: IMessage) => void;
  onToggleReaction: (message: IMessage, emoji: string) => void;
  onAttachBuild: (code: string) => void;
  onAttachGroup?: (group: IGroup) => void;
  onAcceptGroupInvite?: (code: string) => void | Promise<void>;
  onPlayModpack: (modpack: IModpack, version?: Version) => void;
  onRetryModpack?: (modpackId: string) => void;
  onRetry?: (localId: string) => void;
  onDiscard?: (localId: string) => void;
  handoffKey?: string;
  canDeleteAny?: boolean;
  editor: ChatEditor;
  search: ChatSearch;
  mentionCandidates?: MentionCandidate[];
}

function ChatSurfaceComponent({
  entries,
  header,
  resolveSender,
  isLoadingHistory,
  isLoadingEarlier = false,
  hasMoreHistory = false,
  historyError,
  onReloadHistory,
  onLoadEarlier,
  readReceiptKey,
  isSending,
  isOffline,
  unreadCount = 0,
  messageText,
  replyMessage,
  imageUploadProgress,
  modpacks,
  failedModpacks,
  goneModpacks,
  versionsByShareCode,
  canAttachImage,
  attachBuilds,
  attachGroups,
  emptyHint,
  onMessageChange,
  onSend,
  onSendImageFile,
  onCancelImageUpload,
  onSendSticker,
  onReply,
  onCancelReply,
  onDeleteMessage,
  onToggleReaction,
  onAttachBuild,
  onAttachGroup,
  onAcceptGroupInvite,
  onPlayModpack,
  onRetryModpack,
  onRetry,
  onDiscard,
  handoffKey,
  canDeleteAny = false,
  editor,
  search,
  mentionCandidates,
}: ChatSurfaceProps) {
  const { t, i18n } = useTranslation();
  const authData = useAtomValue(authDataAtom);
  const ownUserId = authData?.sub;
  const blockedIds = useAtomValue(blockedIdsAtom);
  const canEdit = useAtomValue(hasChatToolsAtom);
  const {
    message: editedMessage,
    text: editedText,
    isSaving: isSavingEdit,
    setText: setEditedText,
    start: startEdit,
    cancel: cancelEdit,
    save: saveEdit,
  } = editor;
  const isEditing = editedMessage !== null;
  const composerText = isEditing ? editedText : messageText;
  const changeComposer = isEditing ? setEditedText : onMessageChange;

  const [viewerKey, setViewerKey] = useState<string | null>(null);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [pendingLink, setPendingLink] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<IMessage | null>(null);
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const [pendingJump, setPendingJump] = useState<PendingJump | null>(null);
  const [missedCount, setMissedCount] = useState(0);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const [brokenImages, setBrokenImages] = useState<Set<string>>(new Set());
  const [imageAttempts, setImageAttempts] = useState<Record<string, number>>(
    {},
  );
  const pendingImagesRef = useLatestRef(pendingImages);
  const onSendRef = useLatestRef(onSend);
  const entriesRef = useLatestRef(entries);
  const sendingQueueRef = useRef(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const messageAreaRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nodeRefs = useRef(new Map<string, HTMLElement>());
  const highlightTimerRef = useRef<number | null>(null);

  const unreadAnchorRef = useRef<string | null>(null);
  const unreadCandidate = useMemo(
    () => firstUnreadKey(entries, ownUserId, unreadCount, blockedIds),
    [blockedIds, entries, ownUserId, unreadCount],
  );

  if (
    unreadAnchorRef.current === null &&
    unreadCandidate &&
    !isLoadingHistory
  ) {
    unreadAnchorRef.current = unreadCandidate;
  }

  const unreadKey = unreadAnchorRef.current ?? undefined;

  const historyErrorText = useMemo(() => {
    if (!historyError) return "";
    const key = `friends.operationErrors.${historyError}`;
    const message = t(key);
    return message === key ? t("friends.operationErrors.unknown") : message;
  }, [historyError, t]);

  const isHidden = useCallback(
    (entry: ChatEntry) =>
      blockedIds.has(entry.message.sender) && !revealed.has(entry.key),
    [blockedIds, revealed],
  );

  const revealHidden = useCallback((keys: string[]) => {
    setRevealed((current) => new Set([...current, ...keys]));
  }, []);

  const rows = useMemo(
    () =>
      buildChatRows(
        entries.map((entry) => ({
          key: entry.key,
          sender: entry.message.sender,
          time: entry.message.time,
          hasReply: Boolean(entry.message.replyTo),
          isSystem: entry.message.message?._type === "system",
          isHidden: isHidden(entry),
          entry,
        })),
        { unreadKey },
      ),
    [entries, isHidden, unreadKey],
  );

  const canLoadEarlierRef = useLatestRef(
    Boolean(onLoadEarlier) &&
      hasMoreHistory &&
      !isLoadingEarlier &&
      !isLoadingHistory &&
      !historyError,
  );
  const onLoadEarlierRef = useLatestRef(onLoadEarlier);
  const isJumpingRef = useRef<() => boolean>(() => false);

  const loadEarlierNearTop = useCallback(
    (viewport: HTMLDivElement) => {
      if (viewport.scrollTop > EARLIER_LOAD_THRESHOLD) return;
      if (!canLoadEarlierRef.current || isJumpingRef.current()) return;
      onLoadEarlierRef.current?.();
    },
    [canLoadEarlierRef, onLoadEarlierRef],
  );

  const {
    isAtBottom,
    setContent,
    scrollToBottom,
    placeNode,
    jumpToNode,
    isJumping,
    isPinned,
  } = useChatScroll({
    onScroll: loadEarlierNearTop,
    onWheelUp: loadEarlierNearTop,
  });
  isJumpingRef.current = isJumping;

  const isPlacedRef = useRef(false);
  const seenEntriesRef = useRef<ChatEntry[]>([]);

  useLayoutEffect(() => {
    if (isLoadingHistory || historyError || isPlacedRef.current) return;
    isPlacedRef.current = true;

    const node = unreadKey ? nodeRefs.current.get(unreadKey) : undefined;
    if (node) placeNode(node, UNREAD_ANCHOR_OFFSET);
  }, [historyError, isLoadingHistory, placeNode, unreadKey]);

  useEffect(() => {
    const previous = seenEntriesRef.current;
    seenEntriesRef.current = entries;
    if (!isPlacedRef.current || isPinned()) return;

    const appended = appendedEntries(previous, entries);
    if (appended.length === 0) return;

    if (appended[appended.length - 1].message.sender === ownUserId) {
      scrollToBottom();
      return;
    }

    const incoming = appended.filter(
      ({ message }) =>
        message.sender !== ownUserId && !blockedIds.has(message.sender),
    ).length;
    if (incoming > 0) setMissedCount((count) => count + incoming);
  }, [blockedIds, entries, isPinned, ownUserId, scrollToBottom]);

  useEffect(() => {
    if (isAtBottom) setMissedCount(0);
  }, [isAtBottom]);

  useEffect(
    () => () => {
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
    },
    [],
  );

  const revealMessage = useCallback(
    (messageId: string) => {
      const node = nodeRefs.current.get(messageId);
      if (!node) return false;

      jumpToNode(node);
      setHighlightedKey(messageId);

      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedKey(null);
        highlightTimerRef.current = null;
      }, 1600);
      return true;
    },
    [jumpToNode],
  );

  const jumpToMessage = useCallback(
    (messageId: string) => {
      if (revealMessage(messageId)) return;

      const known = entriesRef.current.find(
        (entry) => entry.message.id === messageId,
      );
      if (known) revealHidden([known.key]);
      setPendingJump({ id: messageId, pages: JUMP_PAGE_LIMIT, count: -1 });
    },
    [entriesRef, revealHidden, revealMessage],
  );

  useEffect(() => {
    if (!pendingJump || isLoadingEarlier || isLoadingHistory) return;

    if (revealMessage(pendingJump.id)) {
      setPendingJump(null);
      return;
    }

    const isStuck = pendingJump.count === entries.length;
    const canLoad = hasMoreHistory && pendingJump.pages > 0 && !isStuck;
    if (canLoad && onLoadEarlierRef.current?.(JUMP_PAGE_SIZE)) {
      setPendingJump({
        id: pendingJump.id,
        pages: pendingJump.pages - 1,
        count: entries.length,
      });
      return;
    }

    setPendingJump(null);
    if (!hasMoreHistory) toast.info(t("friends.chatQuoteGone"));
    else if (!isStuck) {
      toast.info(t("friends.chatQuoteMissing"), {
        description: t("friends.chatQuoteMissingHint"),
      });
    }
  }, [
    entries,
    hasMoreHistory,
    isLoadingEarlier,
    isLoadingHistory,
    onLoadEarlierRef,
    pendingJump,
    revealMessage,
    t,
  ]);

  const registerNode = useCallback((key: string, node: HTMLElement | null) => {
    if (node) nodeRefs.current.set(key, node);
    else nodeRefs.current.delete(key);
  }, []);

  const previewOf = useCallback(
    (message: IMessage | NonNullable<IMessage["replyTo"]>) => {
      const type = "message" in message ? message.message._type : message.type;
      const value =
        "message" in message ? message.message.value : message.value;

      if (type === "image") return t("friends.chatImage");
      if (type === "sticker") {
        const sticker = findSticker(value);
        return sticker
          ? `${sticker.emoji} ${t("friends.chatSticker")}`
          : t("friends.chatSticker");
      }
      if (type === "modpack") return t("friends.chatAttachModpack");
      if (type === "groupInvite") return t("friends.chatGroupInvite");
      return value;
    },
    [t],
  );

  const resizeComposer = useCallback(() => {
    const node = textareaRef.current;
    if (!node) return;

    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 108)}px`;
  }, []);

  useEffect(() => {
    resizeComposer();
  }, [composerText, resizeComposer]);

  useEffect(() => {
    if (!replyMessage) return;
    textareaRef.current?.focus();
  }, [replyMessage]);

  const editedId = editedMessage?.id;
  useEffect(() => {
    if (!editedId) return;

    const timer = window.setTimeout(() => {
      const node = textareaRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [editedId]);

  const mentions = useMentionPicker({
    text: composerText,
    candidates: mentionCandidates,
    limit: MESSAGE_LIMIT,
    inputRef: textareaRef,
    onChange: changeComposer,
  });

  const { isAvailable: canSearch, open: openSearch } = search;
  useEffect(() => {
    if (!canSearch) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "KeyF" || event.shiftKey || event.altKey) return;
      if (!event.ctrlKey && !event.metaKey) return;
      if (event.defaultPrevented || hasOpenWindow()) return;

      event.preventDefault();
      openSearch();
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canSearch, openSearch]);

  const wasSearchingRef = useRef(search.isOpen);
  useEffect(() => {
    if (wasSearchingRef.current && !search.isOpen) textareaRef.current?.focus();
    wasSearchingRef.current = search.isOpen;
  }, [search.isOpen]);

  const addPendingImages = useCallback(
    (files: File[]) => {
      if (!canAttachImage || isEditing || files.length === 0) return;
      const pick = pickChatImages(files, pendingImagesRef.current.length);

      if (pick.notImage > 0) toast.warning(t("friends.chatDropNotImage"));
      if (pick.tooLarge > 0) {
        toast.warning(
          t("friends.chatImageTooLarge", { count: pick.tooLarge }),
          { description: t("friends.chatImageTooLargeHint") },
        );
      }
      if (pick.overflow > 0) {
        toast.warning(
          t("friends.chatImagesLimit", { count: MAX_PENDING_IMAGES }),
        );
      }
      if (pick.accepted.length === 0) return;

      const added = pick.accepted.map((file) => {
        pendingImageCounter += 1;
        return {
          id: `pending-${pendingImageCounter}`,
          file,
          url: URL.createObjectURL(file),
        };
      });
      setPendingImages((prev) => [...prev, ...added]);
      textareaRef.current?.focus();
    },
    [canAttachImage, isEditing, pendingImagesRef, t],
  );

  useChatHandoff(handoffKey, addPendingImages);

  const removePendingImage = useCallback((id: string) => {
    setPendingImages((prev) => {
      const item = prev.find((entry) => entry.id === id);
      if (item) URL.revokeObjectURL(item.url);
      return prev.filter((entry) => entry.id !== id);
    });
    textareaRef.current?.focus();
  }, []);

  useEffect(
    () => () => {
      for (const item of pendingImagesRef.current)
        URL.revokeObjectURL(item.url);
    },
    [pendingImagesRef],
  );

  const submit = useCallback(async () => {
    if (isEditing) {
      saveEdit();
      return;
    }
    if (sendingQueueRef.current || isSending) return;

    const queue = pendingImagesRef.current;
    if (queue.length === 0) {
      if (messageText.trim()) onSend();
      return;
    }

    sendingQueueRef.current = true;
    try {
      for (const item of queue) {
        setUploadingId(item.id);
        const sent = await onSendImageFile(item.file);
        if (!sent) return;
        URL.revokeObjectURL(item.url);
        setPendingImages((prev) =>
          prev.filter((entry) => entry.id !== item.id),
        );
      }
      onSendRef.current();
    } finally {
      sendingQueueRef.current = false;
      setUploadingId(null);
    }
  }, [
    isEditing,
    isSending,
    messageText,
    onSend,
    onSendImageFile,
    onSendRef,
    pendingImagesRef,
    saveEdit,
  ]);

  const { handleKeyDown: handleMentionKey } = mentions;
  const canEditLast =
    canEdit &&
    !isEditing &&
    !replyMessage &&
    !messageText &&
    pendingImages.length === 0;

  const handleComposerKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
      if (handleMentionKey(event)) return;

      if (event.key === "Escape" && isEditing) {
        event.preventDefault();
        cancelEdit();
        return;
      }

      if (event.key === "ArrowUp" && canEditLast) {
        const last = lastEditableMessage(entriesRef.current, ownUserId);
        if (!last) return;
        event.preventDefault();
        startEdit(last);
        return;
      }

      if (event.key === "Escape" && replyMessage) {
        event.preventDefault();
        onCancelReply();
        return;
      }

      if (
        event.key !== "Enter" ||
        event.shiftKey ||
        event.nativeEvent.isComposing
      ) {
        return;
      }
      event.preventDefault();
      void submit();
    },
    [
      canEditLast,
      cancelEdit,
      entriesRef,
      handleMentionKey,
      isEditing,
      onCancelReply,
      ownUserId,
      replyMessage,
      startEdit,
      submit,
    ],
  );

  const replyTo = useCallback(
    (message: IMessage) => {
      cancelEdit();
      onReply(message);
    },
    [cancelEdit, onReply],
  );

  const handlePaste = useCallback(
    (event: ClipboardEvent<HTMLTextAreaElement>) => {
      const images = Array.from(event.clipboardData.files).filter(
        isChatImageFile,
      );
      if (images.length === 0) return;
      event.preventDefault();
      addPendingImages(images);
    },
    [addPendingImages],
  );

  const insertEmoji = useCallback(
    (emoji: string) => {
      const node = textareaRef.current;
      const next = insertAtCursor(
        composerText,
        emoji,
        node?.selectionStart ?? null,
        node?.selectionEnd ?? null,
        MESSAGE_LIMIT,
      );
      if (!next) return;

      changeComposer(next.value);
      requestAnimationFrame(() => {
        textareaRef.current?.setSelectionRange(next.caret, next.caret);
      });
    },
    [changeComposer, composerText],
  );

  const sendSticker = useCallback(
    (sticker: StickerItem) => onSendSticker?.(stickerValue(sticker)),
    [onSendSticker],
  );

  const { isOver, zone } = useFileDrop({
    enabled: canAttachImage && !isEditing,
    onFiles: addPendingImages,
  });

  const markImageBroken = useCallback((url: string) => {
    setBrokenImages((prev) => (prev.has(url) ? prev : new Set(prev).add(url)));
  }, []);

  const retryImage = useCallback((url: string) => {
    setBrokenImages((prev) => {
      if (!prev.has(url)) return prev;
      const next = new Set(prev);
      next.delete(url);
      return next;
    });
    setImageAttempts((prev) => ({ ...prev, [url]: (prev[url] ?? 0) + 1 }));
  }, []);

  const formatMoment = useCallback(
    (time: string | number | Date) =>
      new Date(time).toLocaleString(i18n.language, {
        day: "numeric",
        month: "long",
        year:
          new Date(time).getFullYear() === new Date().getFullYear()
            ? undefined
            : "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    [i18n.language],
  );

  const viewerItems = useMemo<MediaViewerItem[]>(() => {
    if (!viewerKey) return [];

    return entries.flatMap((entry) => {
      if (isHidden(entry)) return [];

      const message = entry.message;
      const url =
        message.message?._type === "image" ? message.message.value : "";
      if (!url || !isTrustedImageUrl(url) || brokenImages.has(url)) return [];

      const isOwn = Boolean(ownUserId && message.sender === ownUserId);
      const sender = resolveSender(message.sender);
      return [
        {
          key: message.id || entry.key,
          src: url,
          alt: t("friends.chatImage"),
          leading: <AccountHead account={sender} size={28} />,
          title: isOwn ? t("friends.you") : sender.nickname,
          subtitle: formatMoment(message.time),
        },
      ];
    });
  }, [
    brokenImages,
    entries,
    formatMoment,
    isHidden,
    ownUserId,
    resolveSender,
    t,
    viewerKey,
  ]);

  const closeViewer = useCallback(() => setViewerKey(null), []);

  const showInChat = useCallback(
    (key: string) => {
      setViewerKey(null);
      window.setTimeout(() => jumpToMessage(key), 0);
    },
    [jumpToMessage],
  );

  const { hideList: hideSearchList } = search;
  const openFound = useCallback(
    (messageId: string) => {
      hideSearchList();
      jumpToMessage(messageId);
    },
    [hideSearchList, jumpToMessage],
  );

  const focusFound = useCallback(() => {
    messageAreaRef.current
      ?.querySelector<HTMLElement>("[data-search-result]")
      ?.focus();
  }, []);

  const hasDraft = messageText.trim().length > 0 || pendingImages.length > 0;
  const isBusy = isEditing ? isSavingEdit : isSending || uploadingId !== null;
  const canSend =
    !isBusy && (isEditing ? editedText.trim().length > 0 : hasDraft);
  const sendLabel = isEditing ? t("common.save") : t("friends.send");
  const activeMention = mentions.options[mentions.activeIndex];
  const replySender = replyMessage
    ? replyMessage.sender === ownUserId
      ? t("friends.you")
      : resolveSender(replyMessage.sender).nickname
    : "";

  return (
    <section
      className="surface-lit flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-surface-2"
      {...zone}
    >
      {header}
      {search.isOpen && (
        <ChatSearchBar
          search={search}
          inputRef={searchInputRef}
          onFocusResults={focusFound}
        />
      )}

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {isOver && (
          <DropVeil
            icon={ImagePlus}
            label={t("friends.chatDropImage")}
            className="inset-3"
          />
        )}

        <div
          ref={messageAreaRef}
          className="relative min-h-0 min-w-0 flex-1 overflow-hidden px-4 py-3"
        >
          {search.isListOpen && (
            <ChatSearchResults
              search={search}
              ownUserId={ownUserId}
              resolveSender={resolveSender}
              formatMoment={formatMoment}
              onOpen={openFound}
            />
          )}

          <div
            inert={search.isListOpen}
            className={cn("h-full min-w-0", search.isListOpen && "invisible")}
          >
            {isLoadingHistory && entries.length === 0 && !isOffline ? (
              <ChatMessagesSkeleton />
            ) : isLoadingHistory && entries.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <span className="flex size-9 items-center justify-center rounded-lg bg-muted">
                  <CircleAlert className="size-4 text-warning" />
                </span>
                <p className="max-w-xs text-xs leading-5 text-muted-foreground">
                  {t("friends.chatOffline")}
                </p>
              </div>
            ) : historyError && entries.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <span className="flex size-9 items-center justify-center rounded-lg bg-muted">
                  <CircleAlert className="size-4 text-warning" />
                </span>
                <p className="max-w-xs text-xs leading-5 text-muted-foreground">
                  {historyErrorText}
                </p>
                {onReloadHistory && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-7 gap-1.5 text-xs"
                    onClick={onReloadHistory}
                  >
                    <RotateCw className="size-3.5" />
                    {t("common.retry")}
                  </Button>
                )}
              </div>
            ) : entries.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <span className="flex size-9 items-center justify-center rounded-lg bg-muted">
                  <MessageSquareDashed className="size-4 text-muted-foreground" />
                </span>
                <p className="text-sm font-medium">{t("friends.chatEmpty")}</p>
                {emptyHint && (
                  <p className="max-w-xs text-xs leading-5 text-muted-foreground">
                    {emptyHint}
                  </p>
                )}
              </div>
            ) : (
              <ScrollArea className="h-full min-w-0 overflow-hidden">
                <ChatMessageList
                  rows={rows}
                  contentRef={setContent}
                  registerNode={registerNode}
                  ownUserId={ownUserId}
                  resolveSender={resolveSender}
                  previewOf={previewOf}
                  isLoadingHistory={isLoadingHistory}
                  isLoadingEarlier={isLoadingEarlier}
                  hasMoreHistory={hasMoreHistory}
                  historyErrorText={historyErrorText}
                  isOffline={isOffline}
                  readReceiptKey={readReceiptKey}
                  highlightedKey={highlightedKey}
                  brokenImages={brokenImages}
                  imageAttempts={imageAttempts}
                  modpacks={modpacks}
                  failedModpacks={failedModpacks}
                  goneModpacks={goneModpacks}
                  versionsByShareCode={versionsByShareCode}
                  canDeleteAny={canDeleteAny}
                  canEdit={canEdit}
                  hiddenSenders={blockedIds}
                  onRevealHidden={revealHidden}
                  onEdit={startEdit}
                  onReloadHistory={onReloadHistory}
                  onJumpToMessage={jumpToMessage}
                  onOpenImage={setViewerKey}
                  onOpenLink={setPendingLink}
                  onImageBroken={markImageBroken}
                  onRetryImage={retryImage}
                  onReply={replyTo}
                  onRequestDelete={setPendingDelete}
                  onToggleReaction={onToggleReaction}
                  onAcceptGroupInvite={onAcceptGroupInvite}
                  onPlayModpack={onPlayModpack}
                  onRetryModpack={onRetryModpack}
                  onRetry={onRetry}
                  onDiscard={onDiscard}
                />
              </ScrollArea>
            )}
          </div>

          {pendingJump && (
            <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
              <span className="surface-glass flex h-7 items-center gap-1.5 rounded-full px-3 text-xs">
                <Loader2 className="size-3.5 animate-spin" />
                {t("friends.chatQuoteSearching")}
              </span>
            </div>
          )}

          {!isAtBottom && !search.isListOpen && entries.length > 0 && (
            <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center">
              <Button
                size="sm"
                variant="secondary"
                className="pointer-events-auto h-7 gap-1.5 rounded-full border border-border px-3 text-xs shadow-lg"
                onClick={() => scrollToBottom("smooth")}
              >
                <ArrowDown className="size-3.5" />
                {missedCount > 0
                  ? t("friends.chatNewMessages", { count: missedCount })
                  : t("friends.chatJumpToLatest")}
              </Button>
            </div>
          )}
        </div>

        <div className="relative flex shrink-0 flex-col gap-2 border-t border-border bg-surface-1 px-3 py-2.5">
          {typeof imageUploadProgress === "number" && (
            <>
              <div className="absolute inset-x-0 top-0 h-0.5 bg-muted">
                <div
                  className="h-full bg-primary transition-[width]"
                  style={{ width: `${imageUploadProgress}%` }}
                />
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3 shrink-0 animate-spin" />
                {t("friends.chatAttachmentLoading")}
                <span className="tabular-nums">{imageUploadProgress}%</span>
                {onCancelImageUpload && (
                  <button
                    type="button"
                    className="ml-auto underline underline-offset-2 hover:text-foreground"
                    onClick={onCancelImageUpload}
                  >
                    {t("common.cancel")}
                  </button>
                )}
              </div>
            </>
          )}

          {isOffline && (
            <p className="flex items-center gap-1.5 text-xs text-warning">
              <CircleAlert className="size-3 shrink-0" />
              {t("friends.chatOffline")}
            </p>
          )}

          {editedMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-1 px-3 py-1.5 text-xs">
              <PencilLine className="size-3.5 shrink-0 text-muted-foreground" />
              <Hint
                content={editedMessage.message.value}
                variant="text"
                truncatedOnly
              >
                <p className="min-w-0 flex-1 truncate text-muted-foreground">
                  <span className="font-medium text-foreground/80">
                    {t("friends.chatEditing")}:
                  </span>{" "}
                  {editedMessage.message.value}
                </p>
              </Hint>
              <Hint content={t("common.cancel")}>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  className="size-6"
                  aria-label={t("common.cancel")}
                  onClick={cancelEdit}
                >
                  <X className="size-3" />
                </Button>
              </Hint>
            </div>
          )}

          {replyMessage && !isEditing && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface-1 px-3 py-1.5 text-xs">
              <Reply className="size-3.5 shrink-0 text-muted-foreground" />
              <Hint
                content={`${replySender}: ${previewOf(replyMessage)}`}
                variant="text"
                truncatedOnly
              >
                <p className="min-w-0 flex-1 truncate text-muted-foreground">
                  <span className="font-medium text-foreground/80">
                    {replySender}:
                  </span>{" "}
                  {previewOf(replyMessage)}
                </p>
              </Hint>
              <Hint content={t("common.close")}>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  className="size-6"
                  aria-label={t("common.close")}
                  onClick={onCancelReply}
                >
                  <X className="size-3" />
                </Button>
              </Hint>
            </div>
          )}

          {pendingImages.length > 0 && !isEditing && (
            <AttachmentTray
              items={pendingImages}
              uploadingId={uploadingId}
              onRemove={removePendingImage}
            />
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = "";
                addPendingImages(files);
              }}
            />

            <DropdownMenu>
              <Hint content={t("friends.chatAttach")}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="secondary"
                    size="icon"
                    className="size-9 shrink-0"
                    disabled={isEditing}
                    aria-label={t("friends.chatAttach")}
                  >
                    <Paperclip size={18} />
                  </Button>
                </DropdownMenuTrigger>
              </Hint>
              <DropdownMenuContent
                align="start"
                side="top"
                className="min-w-56"
              >
                <DropdownMenuItem
                  disabled={!canAttachImage}
                  onSelect={() =>
                    window.setTimeout(() => fileInputRef.current?.click(), 0)
                  }
                >
                  <ImagePlus />
                  {t("friends.chatAttachImage")}
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger disabled={attachBuilds.length === 0}>
                    <Package />
                    {t("friends.chatAttachModpack")}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="max-h-80 max-w-72 min-w-56 overflow-y-auto">
                    {attachBuilds.map((build) => (
                      <DropdownMenuItem
                        key={build.version.shareCode}
                        onSelect={() =>
                          build.version.shareCode &&
                          onAttachBuild(build.version.shareCode)
                        }
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {build.version.name}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                          {build.version.version.id}
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                {onAttachGroup && attachGroups && attachGroups.length > 0 && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <UserPlus />
                      {t("friends.chatGroupInvite")}
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="max-h-80 max-w-72 min-w-56 overflow-y-auto">
                      {attachGroups.map((group) => (
                        <DropdownMenuItem
                          key={group._id}
                          onSelect={() => onAttachGroup(group)}
                        >
                          <span className="min-w-0 flex-1 truncate">
                            {group.name}
                          </span>
                          <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums">
                            <Users className="size-3.5" />
                            {group.members.length}
                          </span>
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <div className="relative flex min-w-0 flex-1">
              {mentions.options.length > 0 && (
                <ChatMentionList
                  options={mentions.options}
                  activeIndex={mentions.activeIndex}
                  resolveSender={resolveSender}
                  onActivate={mentions.setActive}
                  onPick={mentions.pick}
                />
              )}
              <textarea
                ref={textareaRef}
                rows={1}
                value={composerText}
                readOnly={isSavingEdit}
                maxLength={MESSAGE_LIMIT}
                aria-controls={activeMention ? MENTION_LIST_ID : undefined}
                aria-activedescendant={
                  activeMention ? mentionOptionId(activeMention.id) : undefined
                }
                placeholder={t("friends.chatPlaceholder")}
                aria-label={t("friends.chatPlaceholder")}
                className={cn(
                  "max-h-28 min-h-9 min-w-0 flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-xs leading-5 outline-none [scrollbar-width:none] placeholder:text-faint focus-visible:border-ring [&::-webkit-scrollbar]:hidden",
                  composerText.length >= COUNTER_FROM && "pb-5",
                )}
                onChange={(event) => {
                  changeComposer(event.target.value);
                  mentions.trackCaret();
                }}
                onSelect={mentions.trackCaret}
                onBlur={mentions.dismiss}
                onKeyDown={handleComposerKeyDown}
                onPaste={handlePaste}
              />
              {composerText.length >= COUNTER_FROM && (
                <span
                  className={cn(
                    "pointer-events-none absolute right-2 bottom-0.5 text-xs tabular-nums",
                    composerText.length >= MESSAGE_LIMIT
                      ? "text-warning"
                      : "text-faint",
                  )}
                >
                  {composerText.length}/{MESSAGE_LIMIT}
                </span>
              )}
            </div>

            <ExpressionPicker
              canSendSticker={
                Boolean(onSendSticker) && !isOffline && !isEditing
              }
              onEmoji={insertEmoji}
              onSticker={sendSticker}
              onClosed={() => textareaRef.current?.focus()}
            />

            <Hint content={canSend ? sendLabel : undefined}>
              <Button
                size="icon"
                variant="secondary"
                className="size-9 shrink-0"
                disabled={!canSend}
                aria-label={sendLabel}
                onClick={() => void submit()}
              >
                {isBusy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : isEditing ? (
                  <Check size={18} />
                ) : (
                  <SendHorizontal size={18} />
                )}
              </Button>
            </Hint>
          </div>
        </div>
      </div>

      {pendingLink && (
        <Confirmation
          title={t("friends.chatExternalLinkQuestion")}
          onClose={() => setPendingLink(null)}
          content={[
            { text: t("friends.chatExternalLinkWarning"), color: "warning" },
          ]}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setPendingLink(null),
            },
            {
              text: t("friends.chatExternalLinkOpen"),
              color: "danger",
              onClick: () => {
                void api.shell.openExternal(pendingLink);
                setPendingLink(null);
              },
            },
          ]}
        >
          <p className="rounded-lg border border-border bg-surface-1 px-2.5 py-2 text-xs wrap-anywhere text-foreground">
            {pendingLink}
          </p>
        </Confirmation>
      )}

      {pendingDelete && (
        <Confirmation
          title={t("friends.chatDeleteMessageQuestion")}
          reversible={false}
          content={[{ text: t("friends.chatDeleteConfirm") }]}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setPendingDelete(null),
            },
            {
              text: t("common.delete"),
              color: "danger",
              onClick: () => {
                onDeleteMessage(pendingDelete);
                setPendingDelete(null);
              },
            },
          ]}
          onClose={() => setPendingDelete(null)}
        >
          {quoteMessage(previewOf(pendingDelete)) && (
            <p className="rounded-md border-l-2 border-border bg-surface-1 px-2.5 py-1.5 text-xs leading-4.5 wrap-anywhere text-muted-foreground">
              {quoteMessage(previewOf(pendingDelete))}
            </p>
          )}
        </Confirmation>
      )}

      {viewerKey && (
        <ChatImageViewer
          items={viewerItems}
          activeKey={viewerKey}
          onActiveKeyChange={setViewerKey}
          onClose={closeViewer}
          onShowInChat={showInChat}
        />
      )}
    </section>
  );
}

export const ChatSurface = memo(ChatSurfaceComponent);
