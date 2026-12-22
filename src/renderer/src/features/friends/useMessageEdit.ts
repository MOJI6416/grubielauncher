import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { Socket } from "socket.io-client";
import { useTranslation } from "react-i18next";
import type { IMessage } from "@/types/IMessage";
import { operationErrorMessage } from "@renderer/features/voice/useVoicePing";
import { toast } from "@renderer/utilities/toast";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import {
  applyEdit,
  editedMessage,
  type ChatEntry,
  type MessageEdit,
} from "./chatEntries";
import { isSameChat, type ChatTarget } from "./chatTarget";

const EDIT_TIMEOUT_MS = 15_000;

export interface ChatEditor {
  message: IMessage | null;
  text: string;
  isSaving: boolean;
  setText: (text: string) => void;
  start: (message: IMessage) => void;
  cancel: () => void;
  save: () => void;
}

export function useMessageEdit({
  friendId,
  groupId,
  socket,
  setEntries,
  setReplyMessage,
}: ChatTarget & {
  socket?: Socket;
  setEntries: Dispatch<SetStateAction<ChatEntry[]>>;
  setReplyMessage: Dispatch<SetStateAction<IMessage | null>>;
}): ChatEditor {
  const { t } = useTranslation();
  const tRef = useLatestRef(t);

  const [message, setMessage] = useState<IMessage | null>(null);
  const [text, setText] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const messageRef = useLatestRef(message);
  const textRef = useLatestRef(text);
  const timerRef = useRef<number | null>(null);

  const settle = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    setIsSaving(false);
  }, []);

  const cancel = useCallback(() => {
    settle();
    setMessage(null);
    setText("");
  }, [settle]);

  const start = useCallback(
    (next: IMessage) => {
      settle();
      setReplyMessage(null);
      setMessage(next);
      setText(next.message.value);
    },
    [setReplyMessage, settle],
  );

  useEffect(() => cancel, [cancel, friendId, groupId]);

  const save = useCallback(() => {
    const edited = messageRef.current;
    const value = textRef.current.trim();
    if (!socket || !edited?.id || !value || timerRef.current !== null) return;

    if (value === edited.message.value.trim()) {
      cancel();
      return;
    }
    if (!socket.connected) {
      toast.warning(tRef.current("friends.toastErrors.offline"));
      return;
    }

    setIsSaving(true);
    timerRef.current = window.setTimeout(() => {
      settle();
      toast.warning(tRef.current("friends.toastErrors.timeout"));
    }, EDIT_TIMEOUT_MS);

    if (groupId) {
      socket.emit("editGroupMessage", {
        groupId,
        messageId: edited.id,
        text: value,
      });
      return;
    }
    socket.emit("editMessage", {
      recipient: friendId,
      messageId: edited.id,
      text: value,
    });
  }, [cancel, friendId, groupId, messageRef, settle, socket, tRef, textRef]);

  useEffect(() => {
    if (!socket) return;

    const target = { friendId, groupId };
    const editedEvent = groupId ? "groupMessageEdited" : "messageEdited";
    const deletedEvent = groupId ? "groupMessageDeleted" : "deleteMessage";
    const operation = groupId ? "editGroupMessage" : "editMessage";

    const onEdited = (data: MessageEdit & ChatTarget) => {
      if (!isSameChat(target, data) || !data.message) return;

      setEntries((prev) => applyEdit(prev, data));
      setReplyMessage((current) =>
        current?.id === data.messageId ? editedMessage(current, data) : current,
      );
      if (messageRef.current?.id !== data.messageId) return;

      const isMine =
        timerRef.current !== null ||
        data.message.value === textRef.current.trim();
      if (isMine) cancel();
      else setMessage((current) => current && editedMessage(current, data));
    };

    const onDeleted = (data: { messageId?: string }) => {
      if (data?.messageId && messageRef.current?.id === data.messageId) {
        cancel();
      }
    };

    const onError = (
      error: { operation?: string; code?: string } & ChatTarget,
    ) => {
      if (error?.operation !== operation || !isSameChat(target, error)) return;
      settle();
      toast.warning(operationErrorMessage(tRef.current, error.code));
    };

    socket.on(editedEvent, onEdited);
    socket.on(deletedEvent, onDeleted);
    socket.on("operationError", onError);

    return () => {
      socket.off(editedEvent, onEdited);
      socket.off(deletedEvent, onDeleted);
      socket.off("operationError", onError);
    };
  }, [
    cancel,
    friendId,
    groupId,
    messageRef,
    setEntries,
    setReplyMessage,
    settle,
    socket,
    tRef,
    textRef,
  ]);

  return { message, text, isSaving, setText, start, cancel, save };
}
