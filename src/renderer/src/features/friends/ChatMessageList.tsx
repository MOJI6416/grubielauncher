import {
  Fragment,
  memo,
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from "react";
import { useTranslation } from "react-i18next";
import {
  CheckCheck,
  CircleAlert,
  Clock3,
  Copy,
  Download,
  Expand,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  PencilLine,
  Play,
  Reply,
  RotateCw,
  SmilePlus,
  Trash2,
} from "@/components/icons";
import {
  AccountHead,
  type HeadFace,
} from "@renderer/features/accounts/AccountHead";
import { Button } from "@/components/ui/button";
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
import { Hint } from "@renderer/components/Hint";
import { cn } from "@/lib/utils";
import { formatClock } from "@renderer/utilities/date";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import {
  copyRemoteImage,
  saveRemoteImage,
} from "@renderer/utilities/remoteImage";
import { findSticker } from "@renderer/features/stickers/catalog";
import { StickerView } from "@renderer/features/stickers/StickerView";
import { packIdentityKeys } from "@renderer/features/instances/shareIdentity";
import type { IModpack } from "@/types/Backend";
import type { Version } from "@renderer/classes/Version";
import {
  parseGroupInviteMessage,
  parseSystemMessage,
  type IMessage,
  type IMessageMention,
} from "@/types/IMessage";
import { ChatImage } from "./ChatImage";
import { chatImageFileName } from "./ChatImageViewer";
import { EMOJI_FONT_FAMILY, jumboEmojiCount } from "./chatEmoji";
import { canEditMessage, type ChatEntry } from "./chatEntries";
import { LINK_PATTERN, isTrustedImageUrl, isTrustedLink } from "./chatLinks";
import { GroupInviteCard } from "./GroupInviteCard";
import { isMentioned, splitMentions } from "./chatMentions";
import { getDayLabel, type ChatRow, type ChatRowSource } from "./chatTimeline";

const api = window.api;

const EMOJI_FONT_STYLE: CSSProperties = {
  fontFamily: EMOJI_FONT_FAMILY,
  lineHeight: 1,
};

const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];
const REACTION_NAMES_LIMIT = 8;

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

export interface ChatTimelineEntry extends ChatRowSource {
  entry: ChatEntry;
}

export interface ChatMessageListProps {
  rows: ChatRow<ChatTimelineEntry>[];
  contentRef: Ref<HTMLDivElement>;
  registerNode: (key: string, node: HTMLElement | null) => void;
  ownUserId?: string;
  resolveSender: (senderId: string) => HeadFace;
  previewOf: (message: IMessage | NonNullable<IMessage["replyTo"]>) => string;
  isLoadingHistory: boolean;
  isLoadingEarlier: boolean;
  hasMoreHistory: boolean;
  historyErrorText: string;
  isOffline?: boolean;
  readReceiptKey?: string;
  highlightedKey: string | null;
  brokenImages: Set<string>;
  imageAttempts: Record<string, number>;
  modpacks: Map<string, IModpack>;
  failedModpacks: Set<string>;
  goneModpacks?: Set<string>;
  versionsByShareCode: Map<string, Version>;
  canDeleteAny: boolean;
  canEdit: boolean;
  hiddenSenders: ReadonlySet<string>;
  onRevealHidden: (keys: string[]) => void;
  onEdit: (message: IMessage) => void;
  onReloadHistory?: () => void;
  onJumpToMessage: (messageId: string) => void;
  onOpenImage: (key: string) => void;
  onOpenLink: (url: string) => void;
  onImageBroken: (url: string) => void;
  onRetryImage: (url: string) => void;
  onReply: (message: IMessage) => void;
  onRequestDelete: (message: IMessage) => void;
  onToggleReaction: (message: IMessage, emoji: string) => void;
  onAcceptGroupInvite?: (code: string) => void | Promise<void>;
  onPlayModpack: (modpack: IModpack, version?: Version) => void;
  onRetryModpack?: (modpackId: string) => void;
  onRetry?: (localId: string) => void;
  onDiscard?: (localId: string) => void;
}

function ChatMessageListComponent({
  rows,
  contentRef,
  registerNode,
  ownUserId,
  resolveSender,
  previewOf,
  isLoadingHistory,
  isLoadingEarlier,
  hasMoreHistory,
  historyErrorText,
  isOffline,
  readReceiptKey,
  highlightedKey,
  brokenImages,
  imageAttempts,
  modpacks,
  failedModpacks,
  goneModpacks,
  versionsByShareCode,
  canDeleteAny,
  canEdit,
  hiddenSenders,
  onRevealHidden,
  onEdit,
  onReloadHistory,
  onJumpToMessage,
  onOpenImage,
  onOpenLink,
  onImageBroken,
  onRetryImage,
  onReply,
  onRequestDelete,
  onToggleReaction,
  onAcceptGroupInvite,
  onPlayModpack,
  onRetryModpack,
  onRetry,
  onDiscard,
}: ChatMessageListProps) {
  const { t, i18n } = useTranslation();
  const [joiningInvite, setJoiningInvite] = useState<string | null>(null);
  const joiningInviteRef = useRef(false);
  const menuSelectionRef = useRef("");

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

  const renderText = useCallback(
    (value: string, mentions?: IMessageMention[]) => {
      const parts = value.split(LINK_PATTERN).filter((part) => part.length > 0);

      return parts.map((part, index) => {
        if (!/^https?:\/\//i.test(part)) {
          return (
            <Fragment key={index}>
              {splitMentions(part, mentions).map((piece, position) =>
                piece.ids.length === 0 ? (
                  <Fragment key={position}>{piece.text}</Fragment>
                ) : (
                  <span
                    key={position}
                    className={cn(
                      "font-medium text-info",
                      ownUserId &&
                        piece.ids.includes(ownUserId) &&
                        "rounded-sm bg-info/15 px-0.5",
                    )}
                  >
                    {piece.text}
                  </span>
                ),
              )}
            </Fragment>
          );
        }

        return (
          <button
            key={`${part}-${index}`}
            type="button"
            className="break-all text-primary underline underline-offset-4 hover:text-primary/85"
            onClick={(event) => {
              event.stopPropagation();
              if (isTrustedLink(part)) void api.shell.openExternal(part);
              else onOpenLink(part);
            }}
          >
            {part}
          </button>
        );
      });
    },
    [onOpenLink, ownUserId],
  );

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

  return (
    <div ref={contentRef} className="flex min-w-0 flex-col pr-3 pb-1">
      <div
        data-no-anchor
        className="mb-2 flex min-h-7 items-center justify-center"
      >
        {isLoadingHistory ? (
          <Loader2 className="my-1.5 size-3.5 animate-spin text-muted-foreground" />
        ) : historyErrorText ? (
          <div className="flex max-w-full items-center gap-1.5 rounded-lg border border-border bg-surface-3 px-2 py-1">
            <CircleAlert className="size-3.5 shrink-0 text-warning" />
            <Hint content={historyErrorText} variant="text" truncatedOnly>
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
          <p className="text-xs text-faint">{t("friends.chatHistoryStart")}</p>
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
            <div key={row.key} className="mt-4 flex items-center gap-3">
              <span className="h-px flex-1 bg-info/50" />
              <span className="text-xs text-info">
                {t("friends.chatUnreadDivider")}
              </span>
              <span className="h-px flex-1 bg-info/50" />
            </div>
          );
        }

        if (row.kind === "hidden") {
          return (
            <p
              key={row.key}
              className="my-1.5 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"
            >
              <EyeOff className="size-3.5 shrink-0 text-faint" />
              {t("friends.chatHiddenMessages", { count: row.entries.length })}
              <button
                type="button"
                className="underline underline-offset-2 hover:text-foreground"
                onClick={() =>
                  onRevealHidden(row.entries.map((item) => item.key))
                }
              >
                {t("friends.chatHiddenShow")}
              </button>
            </p>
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

        const isOwn = Boolean(ownUserId && message.sender === ownUserId);
        const sender = resolveSender(message.sender);
        const isModpack = message.message._type === "modpack";
        const modpackId = isModpack ? String(message.message.value) : "";
        const modpack = isModpack ? modpacks.get(modpackId) : undefined;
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
        const jumbo = body._type === "text" ? jumboEmojiCount(body.value) : 0;
        const sticker =
          body._type === "sticker" ? findSticker(body.value) : null;
        const canDelete = isOwn || canDeleteAny;
        const isEditable = canEdit && canEditMessage(message, ownUserId);
        const isForMe = !isOwn && isMentioned(message.mentions, ownUserId);
        const quotePreview = !message.replyTo
          ? ""
          : hiddenSenders.has(message.replyTo.sender ?? "")
            ? t("friends.chatHiddenQuote")
            : previewOf(message.replyTo);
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
                ref={(node) => registerNode(rowKey, node)}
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
                  <span className="w-8 shrink-0 pt-0.5 text-center text-xs text-faint tabular-nums opacity-0 transition-opacity group-hover/row:opacity-100">
                    {formatClock(new Date(message.time))}
                  </span>
                ) : (
                  <AccountHead account={sender} size={32} />
                )}

                <div className="flex min-w-0 max-w-[82%] flex-col">
                  {!row.grouped && (
                    <p className="mb-0.5 flex min-w-0 items-baseline gap-2 px-1 leading-4">
                      <Hint
                        content={isOwn ? t("friends.you") : sender.nickname}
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
                      onClick={() => onJumpToMessage(message.replyTo!.id)}
                    >
                      <Reply className="size-2.5 shrink-0" />
                      <span className="shrink-0 font-medium text-foreground/70">
                        {message.replyTo.sender === ownUserId
                          ? t("friends.you")
                          : resolveSender(message.replyTo.sender ?? "")
                              .nickname}
                      </span>
                      {message.replyTo.type === "image" && (
                        <ImageIcon className="size-2.5 shrink-0 self-center" />
                      )}
                      <Hint content={quotePreview} variant="text" truncatedOnly>
                        <span className="min-w-0 truncate">{quotePreview}</span>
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
                            : isForMe
                              ? "border-info/50 bg-surface-3"
                              : "border-border bg-surface-3",
                          entry.status === "failed" &&
                            "border-destructive/40 bg-surface-3",
                        )}
                      >
                        {renderText(body.value, message.mentions)}
                      </div>
                    ))}

                  {body._type === "text" && message.editedAt && (
                    <p className="mt-0.5 px-1 text-xs text-faint">
                      {t("friends.chatEdited")}
                    </p>
                  )}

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
                            content={t("friends.chatAttachmentLoadError")}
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
                            onClick={() => onRetryImage(message.message.value)}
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
                          onClick={() => onOpenImage(rowKey)}
                        >
                          <ChatImage
                            key={`${message.message.value}-${imageAttempts[message.message.value] ?? 0}`}
                            src={message.message.value}
                            alt={t("friends.chatImage")}
                            onError={() => onImageBroken(message.message.value)}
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

                  {message.message._type === "groupInvite" && (
                    <GroupInviteCard
                      invite={parseGroupInviteMessage(message.message.value)}
                      joiningCode={joiningInvite}
                      onAccept={
                        onAcceptGroupInvite
                          ? (code) => void acceptGroupInvite(code)
                          : undefined
                      }
                    />
                  )}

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
                      <div className="flex min-h-12.5 w-fit max-w-full items-center gap-2 rounded-lg border border-border bg-surface-3 px-3 py-2 text-xs">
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
                      <div className="flex min-h-12.5 w-fit max-w-full items-center gap-2 rounded-lg border border-border bg-surface-3 px-3 py-2 text-xs">
                        <CircleAlert className="size-4 shrink-0 text-warning" />
                        <Hint
                          content={t("friends.chatAttachmentLoadError")}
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
                      <div className="flex min-h-12.5 w-fit max-w-full items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" />
                        <p>{t("friends.chatAttachmentLoading")}</p>
                      </div>
                    ))}

                  {reactions.length > 0 && (
                    <div className="mt-1 flex max-w-full flex-wrap gap-1">
                      {reactions.map((reaction) => {
                        const isSelected = Boolean(
                          ownUserId && reaction.users.includes(ownUserId),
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
                                onToggleReaction(message, reaction.emoji)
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

                  {entry.status === "sent" && readReceiptKey === entry.key && (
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
                              onClick={() => onDiscard(entry.localId!)}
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
                      onPick={(emoji) => onToggleReaction(message, emoji)}
                    />

                    {isEditable && (
                      <Hint content={t("common.edit")}>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          className="size-5 rounded-md text-muted-foreground hover:text-foreground"
                          aria-label={t("common.edit")}
                          onClick={() => onEdit(message)}
                        >
                          <PencilLine className="size-3" />
                        </Button>
                      </Hint>
                    )}

                    {canDelete && (
                      <Hint content={t("friends.chatDeleteMessage")}>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          className="size-5 rounded-md text-muted-foreground hover:text-destructive"
                          aria-label={t("friends.chatDeleteMessage")}
                          onClick={() => onRequestDelete(message)}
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
                          onSelect={() => onToggleReaction(message, emoji)}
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
                  {isEditable && (
                    <ContextMenuItem onSelect={() => onEdit(message)}>
                      <PencilLine />
                      {t("common.edit")}
                    </ContextMenuItem>
                  )}
                </>
              )}

              {body._type === "text" && (
                <ContextMenuItem onSelect={() => copyMessageText(body.value)}>
                  <Copy />
                  {t("friends.chatCopyText")}
                </ContextMenuItem>
              )}

              {imageUrl && (
                <>
                  <ContextMenuItem onSelect={() => onOpenImage(rowKey)}>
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
                        chatImageFileName(imageUrl, t("friends.chatImage")),
                      )
                    }
                  >
                    <Download />
                    {t("mediaViewer.save")}
                  </ContextMenuItem>
                </>
              )}

              {canDelete && message.id && (
                <>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    variant="destructive"
                    onSelect={() => onRequestDelete(message)}
                  >
                    <Trash2 />
                    {t("friends.chatDeleteMessage")}
                  </ContextMenuItem>
                </>
              )}

              {!message.id && body._type !== "text" && !imageUrl && (
                <ContextMenuItem disabled>
                  {entry.status === "failed" ? <CircleAlert /> : <Clock3 />}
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
  );
}

export const ChatMessageList = memo(ChatMessageListComponent);
