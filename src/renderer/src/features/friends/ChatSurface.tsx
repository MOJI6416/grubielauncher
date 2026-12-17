import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { toast } from "@renderer/utilities/toast";
import {
  ArrowDown,
  CheckCheck,
  CircleAlert,
  Clock3,
  Copy,
  Download,
  Expand,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  MessageSquareDashed,
  Package,
  Paperclip,
  Play,
  Reply,
  RotateCw,
  SendHorizontal,
  SmilePlus,
  Trash2,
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
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { Hint } from "@renderer/components/Hint";
import { ListSkeleton } from "@renderer/components/ListSkeleton";
import type { MediaViewerItem } from "@renderer/components/mediaViewer/MediaViewer";
import { cn } from "@/lib/utils";
import { formatClock } from "@renderer/utilities/date";
import { authDataAtom } from "@renderer/stores/atoms";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import {
  copyRemoteImage,
  saveRemoteImage,
} from "@renderer/utilities/remoteImage";
import {
  findSticker,
  stickerValue,
  type StickerItem,
} from "@renderer/features/stickers/catalog";
import { StickerView } from "@renderer/features/stickers/StickerView";
import type { IModpack } from "@/types/Backend";
import type { Version } from "@renderer/classes/Version";
import type { IGroup } from "@/types/Voice";
import {
  parseGroupInviteMessage,
  parseSystemMessage,
  type IMessage,
} from "@/types/IMessage";
import { packIdentityKeys } from "@renderer/features/instances/shareIdentity";
import { buildChatRows, getDayLabel } from "./chatTimeline";
import {
  appendedEntries,
  firstUnreadKey,
  quoteMessage,
  type ChatEntry,
} from "./chatEntries";
import {
  EMOJI_FONT_FAMILY,
  insertAtCursor,
  jumboEmojiCount,
} from "./chatEmoji";
import {
  MAX_PENDING_IMAGES,
  isChatImageFile,
  pickChatImages,
} from "./chatAttachments";
import { AttachmentTray, type PendingImage } from "./AttachmentTray";
import { useChatHandoff } from "./chatHandoff";
import { ExpressionPicker } from "./ExpressionPicker";
import { ChatImageViewer, chatImageFileName } from "./ChatImageViewer";
import { useRedact } from "@renderer/features/streamer/streamerMode";

const api = window.api;

const UNREAD_ANCHOR_OFFSET = 44;
const EARLIER_LOAD_THRESHOLD = 160;
const LINK_PATTERN = /(https?:\/\/[^\s]+)/gi;
const TRUSTED_LINK_HOSTS = ["grubielauncher.com"];
const MESSAGE_LIMIT = 4000;
const COUNTER_FROM = 3500;
const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];
const REACTION_NAMES_LIMIT = 8;

const EMOJI_FONT_STYLE: CSSProperties = {
  fontFamily: EMOJI_FONT_FAMILY,
  lineHeight: 1,
};

let pendingImageCounter = 0;

const REACTION_EMOJIS = [
  "👍",
  "👎",
  "❤️",
  "😂",
  "😮",
  "😢",
  "🎉",
  "🔥",
  "👏",
  "🙏",
  "😍",
  "😭",
  "🤔",
  "👀",
  "💀",
  "✨",
];

export type SenderView = HeadFace;

function ReactionPicker({
  label,
  onPick,
}: {
  label: string;
  onPick: (emoji: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <Hint content={label}>
        <PopoverTrigger asChild>
          <Button
            size="icon-xs"
            variant="ghost"
            className="size-5 rounded-md text-muted-foreground hover:text-foreground"
            aria-label={label}
          >
            <SmilePlus className="size-3" />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent
        align="end"
        side="top"
        collisionPadding={8}
        className="w-auto max-w-72 p-1"
      >
        <div className="flex flex-wrap gap-0.5">
          {REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="flex size-7 shrink-0 items-center justify-center rounded-md text-base transition-colors hover:bg-accent"
              style={EMOJI_FONT_STYLE}
              aria-label={`${label} ${emoji}`}
              onClick={() => {
                setIsOpen(false);
                onPick(emoji);
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function isTrustedHost(host: string) {
  return TRUSTED_LINK_HOSTS.some(
    (trusted) => host === trusted || host.endsWith(`.${trusted}`),
  );
}

function isTrustedLink(rawUrl: string) {
  try {
    return isTrustedHost(new URL(rawUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isTrustedImageUrl(rawUrl: string) {
  try {
    const url = new URL(rawUrl);
    return (
      url.protocol === "https:" && isTrustedHost(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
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
  onLoadEarlier?: () => boolean | void;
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
}: ChatSurfaceProps) {
  const { t, i18n } = useTranslation();
  const redact = useRedact();
  const authData = useAtomValue(authDataAtom);
  const ownUserId = authData?.sub;

  const [viewerKey, setViewerKey] = useState<string | null>(null);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [pendingLink, setPendingLink] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<IMessage | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [highlightedKey, setHighlightedKey] = useState<string | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [missedCount, setMissedCount] = useState(0);
  const [joiningInvite, setJoiningInvite] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Set<string>>(new Set());
  const [imageAttempts, setImageAttempts] = useState<Record<string, number>>(
    {},
  );
  const pendingImagesRef = useLatestRef(pendingImages);
  const onSendRef = useLatestRef(onSend);
  const sendingQueueRef = useRef(false);
  const menuSelectionRef = useRef("");

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nodeRefs = useRef(new Map<string, HTMLDivElement>());
  const dragDepthRef = useRef(0);
  const joiningInviteRef = useRef(false);
  const atBottomRef = useRef(true);
  const highlightTimerRef = useRef<number | null>(null);
  const jumpUntilRef = useRef(0);
  const detachRef = useRef<(() => void) | null>(null);
  const anchorRef = useRef<{
    key?: string;
    top: number | null;
    bottom: number;
    count: number;
  } | null>(null);

  const unreadAnchorRef = useRef<string | null>(null);
  const unreadCandidate = useMemo(
    () => firstUnreadKey(entries, ownUserId, unreadCount),
    [entries, ownUserId, unreadCount],
  );

  if (unreadAnchorRef.current === null && unreadCandidate) {
    unreadAnchorRef.current = unreadCandidate;
  }

  const unreadKey = unreadAnchorRef.current ?? undefined;

  const historyErrorText = useMemo(() => {
    if (!historyError) return "";
    const key = `friends.operationErrors.${historyError}`;
    const message = t(key);
    return message === key ? t("friends.operationErrors.unknown") : message;
  }, [historyError, t]);

  const rows = useMemo(
    () =>
      buildChatRows(
        entries.map((entry) => ({
          key: entry.key,
          sender: entry.message.sender,
          time: entry.message.time,
          hasReply: Boolean(entry.message.replyTo),
          isSystem: entry.message.message?._type === "system",
          entry,
        })),
        { unreadKey },
      ),
    [entries, unreadKey],
  );

  const showEarlier = useCallback(() => {
    if (!onLoadEarlier) return;

    const viewport = viewportRef.current;
    const first = entries[0];
    const key = first ? first.message.id || first.key : undefined;
    const node = key ? nodeRefs.current.get(key) : undefined;

    const anchor = {
      key,
      top:
        node && viewport
          ? node.getBoundingClientRect().top -
            viewport.getBoundingClientRect().top
          : null,
      bottom: viewport ? viewport.scrollHeight - viewport.scrollTop : 0,
      count: entries.length,
    };

    if (onLoadEarlier() === false) return;
    anchorRef.current = anchor;
  }, [entries, onLoadEarlier]);

  const showEarlierRef = useLatestRef(showEarlier);
  const canLoadEarlierRef = useLatestRef(
    Boolean(onLoadEarlier) &&
      hasMoreHistory &&
      !isLoadingEarlier &&
      !isLoadingHistory &&
      !historyError,
  );

  const setViewport = useCallback(
    (node: HTMLDivElement | null) => {
      const viewport =
        node?.querySelector<HTMLDivElement>(
          '[data-slot="scroll-area-viewport"]',
        ) ?? null;
      if (!viewport || viewport === viewportRef.current) return;

      detachRef.current?.();
      detachRef.current = null;
      viewportRef.current = viewport;

      const handleScroll = () => {
        const distance =
          viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
        const atBottom = distance < 48;

        atBottomRef.current = atBottom;
        setIsAtBottom(atBottom);
        if (atBottom) setMissedCount(0);
      };

      const loadEarlierNearTop = () => {
        if (viewport.scrollTop > EARLIER_LOAD_THRESHOLD) return;
        if (!canLoadEarlierRef.current) return;
        if (Date.now() < jumpUntilRef.current) return;
        showEarlierRef.current();
      };

      const handleUserScroll = () => {
        handleScroll();
        loadEarlierNearTop();
      };

      const handleWheel = (event: WheelEvent) => {
        if (event.deltaY < 0) loadEarlierNearTop();
      };

      viewport.addEventListener("scroll", handleUserScroll, { passive: true });
      viewport.addEventListener("wheel", handleWheel, { passive: true });
      detachRef.current = () => {
        viewport.removeEventListener("scroll", handleUserScroll);
        viewport.removeEventListener("wheel", handleWheel);
      };

      if (atBottomRef.current) viewport.scrollTop = viewport.scrollHeight;
      handleScroll();

      requestAnimationFrame(() => {
        if (!atBottomRef.current) return;
        viewport.scrollTop = viewport.scrollHeight;
        handleScroll();
      });
    },
    [canLoadEarlierRef, showEarlierRef],
  );

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    atBottomRef.current = true;
    setIsAtBottom(true);
    setMissedCount(0);

    requestAnimationFrame(() => {
      viewport.scrollTo({ top: viewport.scrollHeight, behavior });
    });
  }, []);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor || entries.length === anchor.count) return;

    anchorRef.current = null;
    if (entries.length < anchor.count) return;

    const viewport = viewportRef.current;
    if (!viewport) return;

    const node = anchor.key ? nodeRefs.current.get(anchor.key) : undefined;
    if (node && anchor.top !== null) {
      const top =
        node.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
      viewport.scrollTop += top - anchor.top;
      return;
    }

    viewport.scrollTop = viewport.scrollHeight - anchor.bottom;
  }, [entries]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !atBottomRef.current || anchorRef.current) return;
    if (Date.now() < jumpUntilRef.current) return;
    viewport.scrollTop = viewport.scrollHeight;
  });

  useEffect(() => {
    if (isLoadingEarlier) return;
    anchorRef.current = null;
  }, [isLoadingEarlier]);

  const lastEntry = entries[entries.length - 1];
  const isLastOwnRef = useRef(false);
  isLastOwnRef.current = Boolean(
    ownUserId && lastEntry && lastEntry.message.sender === ownUserId,
  );

  const isPlacedRef = useRef(false);
  const wasPlacedOnceRef = useRef(false);
  const seenEntriesRef = useRef<ChatEntry[]>([]);

  useEffect(() => {
    const previous = seenEntriesRef.current;
    seenEntriesRef.current = entries;
    if (!isPlacedRef.current) return;

    const appended = appendedEntries(previous, entries);
    if (appended.length === 0) return;

    if (atBottomRef.current || isLastOwnRef.current) {
      scrollToBottom();
      return;
    }

    const incoming = appended.filter(
      (entry) => entry.message.sender !== ownUserId,
    ).length;
    if (incoming > 0) setMissedCount((count) => count + incoming);
  }, [entries, ownUserId, scrollToBottom]);

  useEffect(() => {
    if (isLoadingHistory) {
      isPlacedRef.current = false;
      return;
    }

    if (isPlacedRef.current) return;
    isPlacedRef.current = true;

    if (wasPlacedOnceRef.current) {
      if (atBottomRef.current) scrollToBottom();
      return;
    }
    wasPlacedOnceRef.current = true;

    const viewport = viewportRef.current;
    const node = unreadKey ? nodeRefs.current.get(unreadKey) : undefined;
    if (!viewport || !node) {
      scrollToBottom();
      return;
    }

    atBottomRef.current = false;
    setIsAtBottom(false);

    requestAnimationFrame(() => {
      const top =
        node.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
      viewport.scrollTop += top - UNREAD_ANCHOR_OFFSET;
    });
  }, [isLoadingHistory, unreadKey, scrollToBottom]);

  useEffect(
    () => () => {
      detachRef.current?.();
      detachRef.current = null;
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
    },
    [],
  );

  const jumpToMessage = useCallback(
    (messageId: string) => {
      const node = nodeRefs.current.get(messageId);
      if (!node) {
        toast.info(
          t(
            hasMoreHistory
              ? "friends.chatQuoteMissing"
              : "friends.chatQuoteGone",
          ),
          {
            description: hasMoreHistory
              ? t("friends.chatQuoteMissingHint")
              : undefined,
          },
        );
        return;
      }

      jumpUntilRef.current = Date.now() + 1200;
      atBottomRef.current = false;
      setIsAtBottom(false);
      node.scrollIntoView({ block: "center", behavior: "smooth" });
      setHighlightedKey(messageId);

      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedKey(null);
        highlightTimerRef.current = null;
      }, 1600);
    },
    [hasMoreHistory, t],
  );

  const setNodeRef = useCallback(
    (key: string) => (node: HTMLDivElement | null) => {
      if (node) nodeRefs.current.set(key, node);
      else nodeRefs.current.delete(key);
    },
    [],
  );

  const formatDayLabel = useCallback(
    (time: string | number | Date) => {
      const label = getDayLabel(time);
      if (label.kind === "today") return t("friends.chatToday");
      if (label.kind === "yesterday") return t("friends.chatYesterday");

      return label.date.toLocaleDateString(i18n.language, {
        day: "numeric",
        month: "long",
        year:
          label.date.getFullYear() === new Date().getFullYear()
            ? undefined
            : "numeric",
      });
    },
    [i18n.language, t],
  );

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
  }, [messageText, resizeComposer]);

  useEffect(() => {
    if (!replyMessage) return;
    textareaRef.current?.focus();
  }, [replyMessage]);

  const addPendingImages = useCallback(
    (files: File[]) => {
      if (!canAttachImage || files.length === 0) return;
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
    [canAttachImage, pendingImagesRef, t],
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
    isSending,
    messageText,
    onSend,
    onSendImageFile,
    onSendRef,
    pendingImagesRef,
  ]);

  const handleComposerKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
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
    [onCancelReply, replyMessage, submit],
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
        messageText,
        emoji,
        node?.selectionStart ?? null,
        node?.selectionEnd ?? null,
        MESSAGE_LIMIT,
      );
      if (!next) return;

      onMessageChange(next.value);
      requestAnimationFrame(() => {
        textareaRef.current?.setSelectionRange(next.caret, next.caret);
      });
    },
    [messageText, onMessageChange],
  );

  const sendSticker = useCallback(
    (sticker: StickerItem) => onSendSticker?.(stickerValue(sticker)),
    [onSendSticker],
  );

  const handleDragEnter = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (!canAttachImage) return;
      if (
        !Array.from(event.dataTransfer.items).some(
          (item) => item.kind === "file",
        )
      ) {
        return;
      }
      event.preventDefault();
      dragDepthRef.current += 1;
      setIsDragging(true);
    },
    [canAttachImage],
  );

  const handleDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (!canAttachImage) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    },
    [canAttachImage],
  );

  const handleDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      if (!canAttachImage) return;
      event.preventDefault();
      dragDepthRef.current = 0;
      setIsDragging(false);

      addPendingImages(Array.from(event.dataTransfer.files));
    },
    [addPendingImages, canAttachImage],
  );

  const renderText = useCallback((value: string) => {
    const parts = value.split(LINK_PATTERN).filter((part) => part.length > 0);

    return parts.map((part, index) => {
      if (!/^https?:\/\//i.test(part)) {
        return <Fragment key={index}>{part}</Fragment>;
      }

      return (
        <button
          key={`${part}-${index}`}
          type="button"
          className="break-all text-primary underline underline-offset-4 hover:text-primary/85"
          onClick={(event) => {
            event.stopPropagation();
            if (isTrustedLink(part)) void api.shell.openExternal(part);
            else setPendingLink(part);
          }}
        >
          {part}
        </button>
      );
    });
  }, []);

  const acceptGroupInvite = useCallback(
    async (code: string) => {
      if (!onAcceptGroupInvite || joiningInviteRef.current) return;

      joiningInviteRef.current = true;
      setJoiningInvite(code);
      try {
        await onAcceptGroupInvite(code);
      } finally {
        joiningInviteRef.current = false;
        setJoiningInvite(null);
      }
    },
    [onAcceptGroupInvite],
  );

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

  const reactionNames = useCallback(
    (users: string[]) => {
      const names = users
        .slice(0, REACTION_NAMES_LIMIT)
        .map((id) =>
          id === ownUserId ? t("friends.you") : resolveSender(id).nickname,
        );
      const rest = users.length - names.length;
      return rest > 0
        ? t("friends.chatReactionMore", {
            names: names.join(", "),
            count: rest,
          })
        : names.join(", ");
    },
    [ownUserId, resolveSender, t],
  );

  const copyMessageText = useCallback((text: string) => {
    const selected = menuSelectionRef.current.trim();
    void copyWithFeedback(
      selected && text.includes(selected) ? selected : text,
    );
  }, []);

  const hasDraft = messageText.trim().length > 0 || pendingImages.length > 0;
  const canSend = hasDraft && !isSending && uploadingId === null;
  const replySender = replyMessage
    ? replyMessage.sender === ownUserId
      ? t("friends.you")
      : resolveSender(replyMessage.sender).nickname
    : "";

  return (
    <section
      data-file-drop-zone={canAttachImage ? "" : undefined}
      className="surface-lit flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-surface-2"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {header}

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {isDragging && (
          <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-xl bg-background/90 text-sm font-medium ring-2 ring-primary/60 ring-inset">
            {t("friends.chatDropImage")}
          </div>
        )}

        <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden px-4 py-3">
          {isLoadingHistory && entries.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
              {isOffline ? (
                <>
                  <span className="flex size-9 items-center justify-center rounded-lg bg-muted">
                    <CircleAlert className="size-4 text-warning" />
                  </span>
                  <p className="max-w-xs text-xs leading-5 text-muted-foreground">
                    {t("friends.chatOffline")}
                  </p>
                </>
              ) : (
                <ListSkeleton
                  rows={5}
                  rowClassName="h-14"
                  iconClassName="size-8 rounded-md"
                  className="w-full flex-1 justify-end"
                />
              )}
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
            <ScrollArea
              className="h-full min-w-0 overflow-hidden"
              ref={setViewport}
            >
              <div className="flex min-w-0 flex-col pr-3 pb-1">
                <div className="mb-2 flex justify-center">
                  {isLoadingHistory ? (
                    <Loader2 className="my-1.5 size-3.5 animate-spin text-muted-foreground" />
                  ) : historyError ? (
                    <div className="flex max-w-full items-center gap-1.5 rounded-lg border border-border bg-surface-3 px-2 py-1">
                      <CircleAlert className="size-3.5 shrink-0 text-warning" />
                      <Hint
                        content={historyErrorText}
                        variant="text"
                        truncatedOnly
                      >
                        <span className="min-w-0 truncate text-xs text-muted-foreground">
                          {historyErrorText}
                        </span>
                      </Hint>
                      {onReloadHistory && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 shrink-0 gap-1 px-1.5 text-xs"
                          onClick={onReloadHistory}
                        >
                          <RotateCw className="size-3" />
                          {t("common.retry")}
                        </Button>
                      )}
                    </div>
                  ) : hasMoreHistory ? (
                    <span className="flex h-7 items-center">
                      {isLoadingEarlier && (
                        <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                      )}
                    </span>
                  ) : (
                    <p className="text-xs text-faint">
                      {t("friends.chatHistoryStart")}
                    </p>
                  )}
                </div>

                {rows.map((row) => {
                  if (row.kind === "day") {
                    return (
                      <div
                        key={row.key}
                        className="mt-5 flex items-center gap-3 first:mt-0"
                      >
                        <span className="h-px flex-1 bg-border" />
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatDayLabel(row.time)}
                        </span>
                        <span className="h-px flex-1 bg-border" />
                      </div>
                    );
                  }

                  if (row.kind === "unread") {
                    return (
                      <div
                        key={row.key}
                        className="mt-4 flex items-center gap-3"
                      >
                        <span className="h-px flex-1 bg-info/50" />
                        <span className="text-xs text-info">
                          {t("friends.chatUnreadDivider")}
                        </span>
                        <span className="h-px flex-1 bg-info/50" />
                      </div>
                    );
                  }

                  const entry = row.entry.entry;
                  const message = entry.message;
                  if (!message.message) return null;

                  if (message.message._type === "system") {
                    const system = parseSystemMessage(message.message.value);
                    if (!system) return null;

                    return (
                      <p
                        key={row.key}
                        className="my-1.5 text-center text-xs text-muted-foreground"
                      >
                        {t(`friends.chatSystem.${system.kind}`, {
                          nickname: system.nickname,
                        })}
                      </p>
                    );
                  }

                  const isOwn = Boolean(
                    ownUserId && message.sender === ownUserId,
                  );
                  const sender = resolveSender(message.sender);
                  const isModpack = message.message._type === "modpack";
                  const modpackId = isModpack
                    ? String(message.message.value)
                    : "";
                  const modpack = isModpack
                    ? modpacks.get(modpackId)
                    : undefined;
                  const modpackVersion = modpack
                    ? packIdentityKeys(modpack)
                        .map((key) => versionsByShareCode.get(key))
                        .find(Boolean)
                    : undefined;
                  const reactions = (message.reactions ?? []).filter(
                    (reaction) => reaction.emoji && reaction.users?.length > 0,
                  );
                  const body = message.message;
                  const rowKey = message.id || row.key;
                  const jumbo =
                    body._type === "text" ? jumboEmojiCount(body.value) : 0;
                  const sticker =
                    body._type === "sticker" ? findSticker(body.value) : null;
                  const imageUrl =
                    body._type === "image" &&
                    isTrustedImageUrl(body.value) &&
                    !brokenImages.has(body.value)
                      ? body.value
                      : "";

                  return (
                    <ContextMenu key={row.key}>
                      <ContextMenuTrigger asChild>
                        <div
                          ref={setNodeRef(rowKey)}
                          className={cn(
                            "group/row flex min-w-0 items-start gap-2 rounded-lg transition-colors",
                            row.grouped ? "mt-0.5" : "mt-3 first:mt-0",
                            highlightedKey === rowKey && "bg-primary-soft",
                          )}
                          onContextMenu={() => {
                            menuSelectionRef.current =
                              window.getSelection()?.toString() ?? "";
                          }}
                        >
                          {row.grouped ? (
                            <span className="w-10 shrink-0 pt-0.5 text-center text-xs text-faint tabular-nums opacity-0 transition-opacity group-hover/row:opacity-100">
                              {formatClock(new Date(message.time))}
                            </span>
                          ) : (
                            <AccountHead account={sender} size={32} />
                          )}

                          <div className="flex min-w-0 max-w-[82%] flex-col">
                            {!row.grouped && (
                              <p className="mb-0.5 flex min-w-0 items-baseline gap-2 px-1 leading-4">
                                <Hint
                                  content={
                                    isOwn ? t("friends.you") : sender.nickname
                                  }
                                  variant="text"
                                  truncatedOnly
                                >
                                  <span className="truncate text-xs font-medium">
                                    {isOwn ? t("friends.you") : sender.nickname}
                                  </span>
                                </Hint>
                                <span className="shrink-0 text-xs text-faint tabular-nums">
                                  {formatClock(new Date(message.time))}
                                </span>
                              </p>
                            )}

                            {message.replyTo && (
                              <button
                                type="button"
                                className="mb-1 flex w-fit max-w-full items-baseline gap-1.5 rounded-md border-l-2 border-primary/50 bg-muted/35 px-2 py-1 text-left text-xs text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                                onClick={() =>
                                  jumpToMessage(message.replyTo!.id)
                                }
                              >
                                <Reply className="size-2.5 shrink-0" />
                                <span className="shrink-0 font-medium text-foreground/70">
                                  {message.replyTo.sender === ownUserId
                                    ? t("friends.you")
                                    : resolveSender(
                                        message.replyTo.sender ?? "",
                                      ).nickname}
                                </span>
                                {message.replyTo.type === "image" && (
                                  <ImageIcon className="size-2.5 shrink-0 self-center" />
                                )}
                                <Hint
                                  content={previewOf(message.replyTo)}
                                  variant="text"
                                  truncatedOnly
                                >
                                  <span className="min-w-0 truncate">
                                    {previewOf(message.replyTo)}
                                  </span>
                                </Hint>
                              </button>
                            )}

                            {body._type === "text" &&
                              (jumbo > 0 ? (
                                <p
                                  className={cn(
                                    "w-fit px-0.5 py-0.5 select-text",
                                    entry.status === "failed" && "opacity-60",
                                  )}
                                  style={{
                                    ...EMOJI_FONT_STYLE,
                                    fontSize: jumbo === 1 ? 44 : 34,
                                  }}
                                >
                                  {body.value.trim()}
                                </p>
                              ) : (
                                <div
                                  className={cn(
                                    "w-fit max-w-full rounded-lg border px-3 py-2 text-xs leading-5 whitespace-pre-wrap select-text wrap-anywhere",
                                    isOwn
                                      ? "border-primary/30 bg-primary-soft-raised"
                                      : "border-border bg-surface-3",
                                    entry.status === "failed" &&
                                      "border-destructive/40 bg-surface-3",
                                  )}
                                >
                                  {renderText(body.value)}
                                </div>
                              ))}

                            {body._type === "sticker" &&
                              (sticker ? (
                                <StickerView
                                  sticker={sticker}
                                  size={128}
                                  mode="inline"
                                  playOnAppear
                                  className={cn(
                                    entry.status === "failed" && "opacity-60",
                                  )}
                                />
                              ) : (
                                <div className="w-fit rounded-lg border border-border bg-surface-3 px-3 py-2 text-xs text-muted-foreground">
                                  {t("friends.chatSticker")}
                                </div>
                              ))}

                            {message.message._type === "image" &&
                              (isTrustedImageUrl(message.message.value) ? (
                                brokenImages.has(message.message.value) ? (
                                  <div className="flex w-fit max-w-full items-center gap-2 rounded-lg border border-border bg-surface-3 px-3 py-2 text-xs">
                                    <CircleAlert className="size-4 shrink-0 text-warning" />
                                    <Hint
                                      content={t(
                                        "friends.chatAttachmentLoadError",
                                      )}
                                      variant="text"
                                      truncatedOnly
                                    >
                                      <p className="min-w-0 truncate text-muted-foreground">
                                        {t("friends.chatAttachmentLoadError")}
                                      </p>
                                    </Hint>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-6 shrink-0 gap-1 px-1.5 text-xs"
                                      onClick={() =>
                                        retryImage(message.message.value)
                                      }
                                    >
                                      <RotateCw className="size-3" />
                                      {t("common.retry")}
                                    </Button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    aria-label={t("friends.chatImage")}
                                    className="w-fit max-w-full cursor-zoom-in overflow-hidden rounded-lg border border-border bg-surface-3 p-1 transition-colors hover:bg-accent"
                                    onClick={() => setViewerKey(rowKey)}
                                  >
                                    <img
                                      key={`${message.message.value}-${imageAttempts[message.message.value] ?? 0}`}
                                      src={message.message.value}
                                      className="max-h-56 max-w-full rounded-md object-contain"
                                      alt={t("friends.chatImage")}
                                      loading="lazy"
                                      onError={() =>
                                        markImageBroken(message.message.value)
                                      }
                                      onLoad={() => {
                                        if (atBottomRef.current)
                                          scrollToBottom();
                                      }}
                                    />
                                  </button>
                                )
                              ) : (
                                <div className="w-fit max-w-full rounded-lg border border-border bg-surface-3 px-3 py-2 text-xs leading-5">
                                  <p className="mb-1 flex items-center gap-1.5 text-xs text-warning">
                                    <CircleAlert className="size-3 shrink-0" />
                                    {t("friends.chatImageBlocked")}
                                  </p>
                                  <div className="break-all">
                                    {renderText(message.message.value)}
                                  </div>
                                </div>
                              ))}

                            {message.message._type === "groupInvite" &&
                              (() => {
                                const invite = parseGroupInviteMessage(
                                  message.message.value,
                                );

                                return (
                                  <div className="flex w-fit max-w-full items-center gap-2 rounded-lg border border-border bg-surface-3 px-2 py-2 text-xs">
                                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-info/15">
                                      <Users className="size-4 text-info" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <Hint
                                        content={
                                          invite?.name ||
                                          t("friends.chatGroupInvite")
                                        }
                                        variant="text"
                                        truncatedOnly
                                      >
                                        <p className="truncate">
                                          {invite?.name ||
                                            t("friends.chatGroupInvite")}
                                        </p>
                                      </Hint>
                                      <Hint
                                        content={
                                          invite?.name
                                            ? t("friends.chatGroupInvite")
                                            : redact.value(invite?.code ?? "")
                                        }
                                        variant="text"
                                        truncatedOnly
                                      >
                                        <p className="truncate text-xs text-muted-foreground">
                                          {invite?.name
                                            ? t("friends.chatGroupInvite")
                                            : redact.value(invite?.code ?? "")}
                                        </p>
                                      </Hint>
                                    </div>
                                    {invite && onAcceptGroupInvite && (
                                      <Hint
                                        content={
                                          joiningInvite !== null
                                            ? undefined
                                            : t("friends.chatGroupInviteJoin")
                                        }
                                      >
                                        <Button
                                          size="icon-sm"
                                          variant="outline"
                                          className="shrink-0"
                                          disabled={joiningInvite !== null}
                                          aria-label={t(
                                            "friends.chatGroupInviteJoin",
                                          )}
                                          onClick={() =>
                                            void acceptGroupInvite(invite.code)
                                          }
                                        >
                                          {joiningInvite === invite.code ? (
                                            <Loader2 className="size-4 animate-spin" />
                                          ) : (
                                            <UserPlus size={18} />
                                          )}
                                        </Button>
                                      </Hint>
                                    )}
                                  </div>
                                );
                              })()}

                            {isModpack &&
                              (modpack ? (
                                <div className="flex w-fit max-w-full items-center gap-2 rounded-lg border border-border bg-surface-3 px-2 py-2 text-xs">
                                  {modpack.conf.image && (
                                    <img
                                      src={modpack.conf.image}
                                      className="size-8 shrink-0 rounded-md object-cover"
                                      alt={modpack.conf.name}
                                      loading="lazy"
                                    />
                                  )}
                                  <Hint
                                    content={modpack.conf.name}
                                    variant="text"
                                    truncatedOnly
                                  >
                                    <p className="min-w-0 flex-1 truncate">
                                      {modpack.conf.name}
                                    </p>
                                  </Hint>
                                  <Hint
                                    content={
                                      modpackVersion
                                        ? t("friends.joinFlow.playAction")
                                        : t("common.install")
                                    }
                                  >
                                    <Button
                                      size="icon-sm"
                                      variant="outline"
                                      className="shrink-0"
                                      aria-label={
                                        modpackVersion
                                          ? t("friends.joinFlow.playAction")
                                          : t("common.install")
                                      }
                                      onClick={() =>
                                        onPlayModpack(modpack, modpackVersion)
                                      }
                                    >
                                      <Play size={18} />
                                    </Button>
                                  </Hint>
                                </div>
                              ) : goneModpacks?.has(modpackId) ? (
                                <div className="flex w-fit max-w-full items-center gap-2 rounded-lg border border-border bg-surface-3 px-3 py-2 text-xs">
                                  <CircleAlert className="size-4 shrink-0 text-faint" />
                                  <Hint
                                    content={t("friends.chatModpackGone")}
                                    variant="text"
                                    truncatedOnly
                                  >
                                    <p className="min-w-0 truncate text-muted-foreground">
                                      {t("friends.chatModpackGone")}
                                    </p>
                                  </Hint>
                                </div>
                              ) : failedModpacks.has(modpackId) ? (
                                <div className="flex w-fit max-w-full items-center gap-2 rounded-lg border border-border bg-surface-3 px-3 py-2 text-xs">
                                  <CircleAlert className="size-4 shrink-0 text-warning" />
                                  <Hint
                                    content={t(
                                      "friends.chatAttachmentLoadError",
                                    )}
                                    variant="text"
                                    truncatedOnly
                                  >
                                    <p className="min-w-0 truncate text-muted-foreground">
                                      {t("friends.chatAttachmentLoadError")}
                                    </p>
                                  </Hint>
                                  {onRetryModpack && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-6 shrink-0 gap-1 px-1.5 text-xs"
                                      onClick={() => onRetryModpack(modpackId)}
                                    >
                                      <RotateCw className="size-3" />
                                      {t("common.retry")}
                                    </Button>
                                  )}
                                </div>
                              ) : (
                                <div className="flex w-fit max-w-full items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                                  <Loader2 className="size-4 animate-spin" />
                                  <p>{t("friends.chatAttachmentLoading")}</p>
                                </div>
                              ))}

                            {reactions.length > 0 && (
                              <div className="mt-1 flex max-w-full flex-wrap gap-1">
                                {reactions.map((reaction) => {
                                  const isSelected = Boolean(
                                    ownUserId &&
                                      reaction.users.includes(ownUserId),
                                  );

                                  return (
                                    <Hint
                                      key={reaction.emoji}
                                      content={reactionNames(reaction.users)}
                                    >
                                      <button
                                        type="button"
                                        disabled={!message.id}
                                        className={cn(
                                          "flex h-6 items-center gap-1 rounded-md border px-1.5 text-xs leading-none transition-colors",
                                          isSelected
                                            ? "border-primary/50 bg-primary-soft text-foreground"
                                            : "border-border bg-muted/30 text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                                        )}
                                        aria-label={`${t("friends.chatReaction")} ${reaction.emoji}`}
                                        onClick={() =>
                                          onToggleReaction(
                                            message,
                                            reaction.emoji,
                                          )
                                        }
                                      >
                                        <span
                                          className="flex size-3.5 items-center justify-center"
                                          style={EMOJI_FONT_STYLE}
                                        >
                                          {reaction.emoji}
                                        </span>
                                        <span className="tabular-nums">
                                          {reaction.users.length}
                                        </span>
                                      </button>
                                    </Hint>
                                  );
                                })}
                              </div>
                            )}

                            {entry.status === "sent" &&
                              readReceiptKey === entry.key && (
                                <p className="mt-1 flex items-center gap-1 text-xs text-faint">
                                  <CheckCheck className="size-3" />
                                  {t("friends.chatRead")}
                                </p>
                              )}

                            {entry.status !== "sent" && (
                              <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                                {entry.status === "pending" ? (
                                  <>
                                    <Clock3 className="size-3" />
                                    {t("friends.chatSending")}
                                  </>
                                ) : (
                                  <>
                                    <CircleAlert className="size-3 text-destructive" />
                                    <span className="text-destructive">
                                      {t("friends.chatFailed")}
                                    </span>
                                    {onRetry && entry.localId && !isOffline && (
                                      <button
                                        type="button"
                                        className="underline underline-offset-2 hover:text-foreground"
                                        onClick={() => onRetry(entry.localId!)}
                                      >
                                        {t("friends.chatRetry")}
                                      </button>
                                    )}
                                    {onDiscard && entry.localId && (
                                      <button
                                        type="button"
                                        className="underline underline-offset-2 hover:text-foreground"
                                        onClick={() =>
                                          onDiscard(entry.localId!)
                                        }
                                      >
                                        {t("friends.chatDiscard")}
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            )}
                          </div>

                          {message.id && (
                            <div className="flex shrink-0 items-center gap-0.5 self-start rounded-lg p-0.5 opacity-0 surface-glass transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 has-[[data-state=open]]:opacity-100">
                              <Hint content={t("friends.chatReply")}>
                                <Button
                                  size="icon-xs"
                                  variant="ghost"
                                  className="size-5 rounded-md text-muted-foreground hover:text-foreground"
                                  aria-label={t("friends.chatReply")}
                                  onClick={() => onReply(message)}
                                >
                                  <Reply className="size-3" />
                                </Button>
                              </Hint>

                              <ReactionPicker
                                label={t("friends.chatReaction")}
                                onPick={(emoji) =>
                                  onToggleReaction(message, emoji)
                                }
                              />

                              {isOwn && (
                                <Hint content={t("friends.chatDeleteMessage")}>
                                  <Button
                                    size="icon-xs"
                                    variant="ghost"
                                    className="size-5 rounded-md text-muted-foreground hover:text-destructive"
                                    aria-label={t("friends.chatDeleteMessage")}
                                    onClick={() => setPendingDelete(message)}
                                  >
                                    <Trash2 className="size-3" />
                                  </Button>
                                </Hint>
                              )}
                            </div>
                          )}
                        </div>
                      </ContextMenuTrigger>

                      <ContextMenuContent className="min-w-64">
                        {message.id && (
                          <>
                            <div className="flex items-center justify-between gap-0.5 px-1 py-1">
                              {QUICK_REACTIONS.map((emoji) => {
                                const isSelected = Boolean(
                                  ownUserId &&
                                    reactions.some(
                                      (reaction) =>
                                        reaction.emoji === emoji &&
                                        reaction.users.includes(ownUserId),
                                    ),
                                );

                                return (
                                  <ContextMenuItem
                                    key={emoji}
                                    aria-label={`${t("friends.chatReaction")} ${emoji}`}
                                    className={cn(
                                      "size-8 justify-center p-0 text-lg",
                                      isSelected && "bg-primary-soft",
                                    )}
                                    style={EMOJI_FONT_STYLE}
                                    onSelect={() =>
                                      onToggleReaction(message, emoji)
                                    }
                                  >
                                    {emoji}
                                  </ContextMenuItem>
                                );
                              })}
                            </div>
                            <ContextMenuSeparator />
                            <ContextMenuItem onSelect={() => onReply(message)}>
                              <Reply />
                              {t("friends.chatReply")}
                            </ContextMenuItem>
                          </>
                        )}

                        {body._type === "text" && (
                          <ContextMenuItem
                            onSelect={() => copyMessageText(body.value)}
                          >
                            <Copy />
                            {t("friends.chatCopyText")}
                          </ContextMenuItem>
                        )}

                        {imageUrl && (
                          <>
                            <ContextMenuItem
                              onSelect={() => setViewerKey(rowKey)}
                            >
                              <Expand />
                              {t("friends.chatOpenImage")}
                            </ContextMenuItem>
                            <ContextMenuItem
                              onSelect={() => void copyRemoteImage(imageUrl)}
                            >
                              <Copy />
                              {t("mediaViewer.copy")}
                            </ContextMenuItem>
                            <ContextMenuItem
                              onSelect={() =>
                                void saveRemoteImage(
                                  imageUrl,
                                  chatImageFileName(
                                    imageUrl,
                                    t("friends.chatImage"),
                                  ),
                                )
                              }
                            >
                              <Download />
                              {t("mediaViewer.save")}
                            </ContextMenuItem>
                          </>
                        )}

                        {isOwn && message.id && (
                          <>
                            <ContextMenuSeparator />
                            <ContextMenuItem
                              variant="destructive"
                              onSelect={() => setPendingDelete(message)}
                            >
                              <Trash2 />
                              {t("friends.chatDeleteMessage")}
                            </ContextMenuItem>
                          </>
                        )}

                        {!message.id && body._type !== "text" && !imageUrl && (
                          <ContextMenuItem disabled>
                            {entry.status === "failed" ? (
                              <CircleAlert />
                            ) : (
                              <Clock3 />
                            )}
                            {entry.status === "failed"
                              ? t("friends.chatFailed")
                              : t("friends.chatSending")}
                          </ContextMenuItem>
                        )}
                      </ContextMenuContent>
                    </ContextMenu>
                  );
                })}
              </div>
            </ScrollArea>
          )}

          {!isAtBottom && entries.length > 0 && (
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

          {replyMessage && (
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

          {pendingImages.length > 0 && (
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
              <textarea
                ref={textareaRef}
                rows={1}
                value={messageText}
                maxLength={MESSAGE_LIMIT}
                placeholder={t("friends.chatPlaceholder")}
                aria-label={t("friends.chatPlaceholder")}
                className={cn(
                  "max-h-28 min-h-9 min-w-0 flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-xs leading-5 outline-none [scrollbar-width:none] placeholder:text-faint focus-visible:border-ring [&::-webkit-scrollbar]:hidden",
                  messageText.length >= COUNTER_FROM && "pb-5",
                )}
                onChange={(event) => onMessageChange(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                onPaste={handlePaste}
              />
              {messageText.length >= COUNTER_FROM && (
                <span
                  className={cn(
                    "pointer-events-none absolute right-2 bottom-0.5 text-xs tabular-nums",
                    messageText.length >= MESSAGE_LIMIT
                      ? "text-warning"
                      : "text-faint",
                  )}
                >
                  {messageText.length}/{MESSAGE_LIMIT}
                </span>
              )}
            </div>

            <ExpressionPicker
              canSendSticker={Boolean(onSendSticker) && !isOffline}
              onEmoji={insertEmoji}
              onSticker={sendSticker}
              onClosed={() => textareaRef.current?.focus()}
            />

            <Hint content={canSend ? t("friends.send") : undefined}>
              <Button
                size="icon"
                variant="secondary"
                className="size-9 shrink-0"
                disabled={!canSend}
                aria-label={t("friends.send")}
                onClick={() => void submit()}
              >
                {isSending || uploadingId !== null ? (
                  <Loader2 className="size-4 animate-spin" />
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
