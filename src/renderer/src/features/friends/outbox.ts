import { getDefaultStore } from "jotai";
import type { Socket } from "socket.io-client";
import type { IMessage } from "@/types/IMessage";
import {
  openGroupChatIdAtom,
  selectedFriendAtom,
} from "@renderer/stores/atoms";
import {
  chatDraftFriendIds,
  chatDraftGroupIds,
  groupDraftKey,
  readChatDraft,
  writeChatDraft,
} from "./chatDrafts";
import { toChatEntries, type ChatEntry } from "./chatEntries";
import {
  CHAT_PAGE_SIZE,
  dropEchoedDrafts,
  NEWEST_PAGE_CURSOR,
} from "./chatPaging";
import { outgoingRecipient, rememberOutgoing } from "./outgoingSends";

export const PROBE_TIMEOUT_MS = 15_000;
export const PROBE_ATTEMPTS = 3;
export const RESEND_WINDOW_MS = 12_000;
export const GROUP_SENDS_PER_WINDOW = 6;
export const GROUP_SEND_WINDOW_MS = 10_000;
export const GROUP_ANSWER_TIMEOUT_MS = 12_000;
export const GROUP_LIMIT_RETRIES = 3;
export const DIRECT_FIRST_MS = 1_500;

interface Probe {
  timer: ReturnType<typeof setTimeout>;
  attempt: number;
}

interface QueuedGroupMessage {
  groupId: string;
  localId: string;
}

interface GroupRefusal {
  operation?: string;
  code?: string;
  groupId?: string;
  clientMessageId?: string;
}

const asked = new Map<string, Probe>();
let session: { socket: Socket; accountKey: string } | null = null;
let resentAt = 0;
let sentAt: number[] = [];
let groupQueue: QueuedGroupMessage[] = [];
let groupTimer: ReturnType<typeof setTimeout> | null = null;
let groupRetries = 0;

export function forgetChatOutbox(): void {
  for (const probe of asked.values()) clearTimeout(probe.timer);
  asked.clear();
  session = null;
  resentAt = 0;
  sentAt = [];
  groupQueue = [];
  groupRetries = 0;
  stopGroupTimer();
}

export function hasPendingReconcile(): boolean {
  return asked.size > 0;
}

export function hasPendingResend(now: number = Date.now()): boolean {
  return resentAt > 0 && now - resentAt < RESEND_WINDOW_MS;
}

function noteSend(at: number): void {
  sentAt = [...sentAt, at].slice(-GROUP_SENDS_PER_WINDOW);
}

function emitDraft(
  socket: Socket,
  friendId: string,
  entries: ChatEntry[],
): void {
  if (entries.length === 0) return;

  resentAt = Date.now();
  for (const entry of entries) {
    noteSend(resentAt);
    rememberOutgoing(friendId, entry.message.message);
    // Carrying the key is what makes this resend safe: a draft that did reach
    // the server before the socket dropped resolves to the stored message
    // instead of arriving twice.
    socket.emit("sendMessage", {
      message: entry.message,
      recipient: friendId,
      ...(entry.localId ? { clientMessageId: entry.localId } : {}),
    });
  }
}

function stillQueued(accountKey: string, friendId: string): boolean {
  if (getDefaultStore().get(selectedFriendAtom) === friendId) return false;
  return readChatDraft(accountKey, friendId).unsent.length > 0;
}

function askForTail(friendId: string, attempt: number): void {
  const current = session;
  if (!current?.socket.connected) return;

  const timer = setTimeout(() => {
    asked.delete(friendId);
    if (attempt >= PROBE_ATTEMPTS) return;
    if (!stillQueued(current.accountKey, friendId)) return;
    askForTail(friendId, attempt + 1);
  }, PROBE_TIMEOUT_MS);

  asked.set(friendId, { timer, attempt });
  current.socket.emit("getMessages", {
    friendId,
    before: NEWEST_PAGE_CURSOR,
    limit: CHAT_PAGE_SIZE,
  });
}

export function flushChatDrafts(
  socket: Socket,
  accountKey: string | undefined,
  openFriendId?: string,
): number {
  if (!accountKey || !socket.connected) return 0;

  session = { socket, accountKey };
  let requested = 0;

  for (const friendId of chatDraftFriendIds(accountKey)) {
    if (!friendId || friendId === openFriendId) continue;
    if (readChatDraft(accountKey, friendId).unsent.length === 0) continue;

    if (asked.has(friendId)) continue;

    askForTail(friendId, 1);
    requested += 1;
  }

  return requested;
}

export function confirmChatDraft(
  accountKey: string | undefined,
  friendId: string,
  body: IMessage["message"],
  clientMessageId?: string,
): boolean {
  if (!accountKey || !friendId || !body) return false;

  const draft = readChatDraft(accountKey, friendId);
  if (draft.unsent.length === 0) return false;

  const index = clientMessageId
    ? draft.unsent.findIndex((entry) => entry.localId === clientMessageId)
    : draft.unsent.findIndex(
        (entry) =>
          entry.message.message._type === body._type &&
          entry.message.message.value === body.value,
      );
  if (index === -1) return false;

  const unsent = [...draft.unsent];
  unsent.splice(index, 1);

  writeChatDraft(accountKey, friendId, {
    text: draft.text,
    unsent,
    seen: draft.seen,
  });

  return true;
}

function resendReconciledDraft(
  socket: Socket,
  accountKey: string | undefined,
  friendId: string,
  messages: IMessage[],
): void {
  if (!accountKey || !friendId) return;

  const draft = readChatDraft(accountKey, friendId);
  if (draft.unsent.length === 0) return;

  const pending = dropEchoedDrafts(
    toChatEntries(messages),
    draft.unsent,
    new Set(draft.seen),
  );

  if (pending.length !== draft.unsent.length) {
    writeChatDraft(accountKey, friendId, {
      text: draft.text,
      unsent: pending,
      seen: draft.seen,
    });
  }

  if (!socket.connected) return;
  emitDraft(socket, friendId, pending);
}

export function sendDelay(
  sent: readonly number[],
  now: number,
  limit = GROUP_SENDS_PER_WINDOW,
  windowMs = GROUP_SEND_WINDOW_MS,
): number {
  const recent = sent.filter((at) => now - at < windowMs);
  if (recent.length < limit) return 0;
  return recent[recent.length - limit] + windowMs - now;
}

function stopGroupTimer(): void {
  if (groupTimer) clearTimeout(groupTimer);
  groupTimer = null;
}

function skipGroup(groupId: string): void {
  groupQueue = groupQueue.filter((item) => item.groupId !== groupId);
}

function queuedEntry(
  accountKey: string,
  item: QueuedGroupMessage,
): ChatEntry | undefined {
  if (getDefaultStore().get(openGroupChatIdAtom) === item.groupId) {
    return undefined;
  }
  return readChatDraft(accountKey, groupDraftKey(item.groupId)).unsent.find(
    (entry) => entry.localId === item.localId,
  );
}

function sendNextGroupMessage(socket: Socket, accountKey: string): void {
  stopGroupTimer();
  if (!socket.connected) return;

  while (groupQueue.length > 0) {
    const item = groupQueue[0];
    const entry = queuedEntry(accountKey, item);
    if (!entry) {
      groupQueue.shift();
      groupRetries = 0;
      continue;
    }

    const now = Date.now();
    const delay = hasPendingReconcile()
      ? DIRECT_FIRST_MS
      : sendDelay(sentAt, now);
    if (delay > 0) {
      groupTimer = setTimeout(
        () => sendNextGroupMessage(socket, accountKey),
        delay,
      );
      return;
    }

    noteSend(now);
    socket.emit("sendGroupMessage", {
      groupId: item.groupId,
      message: entry.message,
      clientMessageId: item.localId,
    });
    groupTimer = setTimeout(() => {
      skipGroup(item.groupId);
      sendNextGroupMessage(socket, accountKey);
    }, GROUP_ANSWER_TIMEOUT_MS);
    return;
  }
}

export function flushGroupDrafts(
  socket: Socket,
  accountKey: string | undefined,
): number {
  if (!accountKey || !socket.connected) return 0;

  groupRetries = 0;
  groupQueue = chatDraftGroupIds(accountKey).flatMap((groupId) =>
    readChatDraft(accountKey, groupDraftKey(groupId)).unsent.flatMap((entry) =>
      entry.localId ? [{ groupId, localId: entry.localId }] : [],
    ),
  );

  const queued = groupQueue.length;
  sendNextGroupMessage(socket, accountKey);
  return queued;
}

function dropUnsent(accountKey: string, groupId: string): void {
  const draft = readChatDraft(accountKey, groupDraftKey(groupId));
  writeChatDraft(accountKey, groupDraftKey(groupId), { ...draft, unsent: [] });
}

function settleGroupRefusal(
  socket: Socket,
  accountKey: string,
  refusal: GroupRefusal,
): void {
  const item = groupQueue[0];
  if (refusal?.operation !== "sendGroupMessage" || !item) return;
  if (refusal.clientMessageId !== item.localId) return;

  if (refusal.code === "rate_limited" && groupRetries < GROUP_LIMIT_RETRIES) {
    groupRetries += 1;
    stopGroupTimer();
    groupTimer = setTimeout(
      () => sendNextGroupMessage(socket, accountKey),
      GROUP_SEND_WINDOW_MS,
    );
    return;
  }

  if (refusal.code === "invalid_message") {
    groupQueue.shift();
  } else {
    if (refusal.code === "not_member") dropUnsent(accountKey, item.groupId);
    skipGroup(item.groupId);
  }

  groupRetries = 0;
  sendNextGroupMessage(socket, accountKey);
}

export function bindChatOutbox(
  socket: Socket,
  accountKey: string | undefined,
): () => void {
  const onEcho = (message: IMessage & { friendId?: string }) => {
    if (!accountKey || message?.sender !== accountKey) return;

    const recipient =
      message.friendId || outgoingRecipient(message.message, message.id);
    if (!recipient) return;

    confirmChatDraft(
      accountKey,
      recipient,
      message.message,
      message.clientMessageId,
    );
  };

  const onHistory = (data: { friendId?: string; messages?: unknown }) => {
    const friendId = typeof data?.friendId === "string" ? data.friendId : "";
    const probe = friendId ? asked.get(friendId) : undefined;
    if (!probe) return;

    clearTimeout(probe.timer);
    asked.delete(friendId);
    if (getDefaultStore().get(selectedFriendAtom) === friendId) return;

    resendReconciledDraft(
      socket,
      accountKey,
      friendId,
      Array.isArray(data?.messages) ? (data.messages as IMessage[]) : [],
    );
  };

  const onConnect = () => {
    stopGroupTimer();
    groupTimer = setTimeout(
      () => flushGroupDrafts(socket, accountKey),
      DIRECT_FIRST_MS,
    );
  };

  const onGroupEcho = (data: { groupId?: string; message?: IMessage }) => {
    const message = data?.message;
    if (!accountKey || !data?.groupId || message?.sender !== accountKey) return;

    confirmChatDraft(
      accountKey,
      groupDraftKey(data.groupId),
      message.message,
      message.clientMessageId,
    );

    const item = groupQueue[0];
    if (item?.groupId !== data.groupId) return;
    if (queuedEntry(accountKey, item)) return;

    groupRetries = 0;
    sendNextGroupMessage(socket, accountKey);
  };

  const onRefusal = (refusal: GroupRefusal) => {
    if (accountKey) settleGroupRefusal(socket, accountKey, refusal);
  };

  socket.on("connect", onConnect);
  socket.on("sendMessage", onEcho);
  socket.on("getMessages", onHistory);
  socket.on("groupMessage", onGroupEcho);
  socket.on("friendOperationError", onRefusal);
  socket.on("disconnect", forgetChatOutbox);

  return () => {
    socket.off("connect", onConnect);
    socket.off("sendMessage", onEcho);
    socket.off("getMessages", onHistory);
    socket.off("groupMessage", onGroupEcho);
    socket.off("friendOperationError", onRefusal);
    socket.off("disconnect", forgetChatOutbox);
    forgetChatOutbox();
  };
}
