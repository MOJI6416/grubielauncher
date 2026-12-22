import { useEffect } from "react";
import { atom, getDefaultStore, useAtom, useAtomValue } from "jotai";
import type { Socket } from "socket.io-client";
import type { IMessage } from "@/types/IMessage";
import { friendsAtom } from "@renderer/stores/atoms";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import { normalizeChatsSummary } from "./chatSummary";
import { unreadFromSummary } from "./peopleHub";
import {
  bumpUnread,
  dropUnknownFriends,
  isRepeatedSeq,
  loadUnread,
  saveUnread,
  totalUnread,
  type UnreadCounts,
} from "./unread";

export const friendUnreadAtom = atom<UnreadCounts>({});

export const isPeopleLiveAtom = atom(false);

export const isFriendsListKnownAtom = atom(false);

export const isFriendsLinkReplacedAtom = atom(false);

export const SUMMARY_REFRESH_MS = 1000;

function knownFriendIds(): string[] | null {
  const store = getDefaultStore();
  if (!store.get(isFriendsListKnownAtom)) return null;
  return store.get(friendsAtom).map((friend) => friend.user._id);
}

export function useFriendUnreadTracker({
  socket,
  accountKey,
  ownUserId,
}: {
  socket?: Socket;
  accountKey: string;
  ownUserId?: string;
}) {
  const [unread, setUnread] = useAtom(friendUnreadAtom);
  const isPeopleLive = useAtomValue(isPeopleLiveAtom);
  const liveRef = useLatestRef(isPeopleLive);
  const ownRef = useLatestRef(ownUserId);
  const accountKeyRef = useLatestRef(accountKey);
  const unreadRef = useLatestRef(unread);

  useEffect(() => {
    setUnread(loadUnread(accountKey));
  }, [accountKey, setUnread]);

  useEffect(() => {
    saveUnread(accountKeyRef.current, unread);
  }, [accountKeyRef, unread]);

  useEffect(() => {
    if (!socket) return;

    let summaryTimer: number | undefined;
    const lastSeqs = new Map<string, number>();

    const onSummary = (payload: unknown) => {
      if (liveRef.current) return;
      const summaries = normalizeChatsSummary(payload);
      const known = knownFriendIds();
      setUnread((prev) => {
        const next = unreadFromSummary(summaries, prev);
        return known ? dropUnknownFriends(next, known) : next;
      });
    };

    const onFriends = (data: { friends?: { user: { _id: string } }[] }) => {
      if (liveRef.current || !Array.isArray(data?.friends)) return;
      const known = data.friends.map((friend) => friend.user._id);
      setUnread((prev) => dropUnknownFriends(prev, known));
    };

    const onMessageRemoved = () => {
      if (liveRef.current || totalUnread(unreadRef.current) === 0) return;
      window.clearTimeout(summaryTimer);
      summaryTimer = window.setTimeout(() => {
        if (socket.connected) socket.emit("getChatsSummary");
      }, SUMMARY_REFRESH_MS);
    };

    const onMessage = (message: IMessage & { friendId?: string }) => {
      const sender = message?.sender;
      if (!sender || sender === ownRef.current) return;

      const isRepeated = isRepeatedSeq(lastSeqs.get(sender), message.seq);
      if (typeof message.seq === "number" && !isRepeated) {
        lastSeqs.set(sender, message.seq);
      }
      if (liveRef.current || isRepeated) return;

      const isFriend = getDefaultStore()
        .get(friendsAtom)
        .some((friend) => friend.user._id === sender);
      if (!isFriend) return;
      setUnread((prev) => bumpUnread(prev, sender));
    };

    socket.on("chatsSummary", onSummary);
    socket.on("sendMessage", onMessage);
    socket.on("friends", onFriends);
    socket.on("deleteMessage", onMessageRemoved);

    return () => {
      socket.off("chatsSummary", onSummary);
      socket.off("sendMessage", onMessage);
      socket.off("friends", onFriends);
      socket.off("deleteMessage", onMessageRemoved);
      window.clearTimeout(summaryTimer);
    };
  }, [liveRef, ownRef, setUnread, socket, unreadRef]);
}
