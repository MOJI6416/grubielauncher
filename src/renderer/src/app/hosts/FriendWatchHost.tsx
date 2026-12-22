import { useEffect } from "react";
import { useAtomValue, useSetAtom, useStore } from "jotai";
import { useTranslation } from "react-i18next";
import type { IFriend } from "@/types/IFriend";
import { accountIdentity } from "@renderer/features/accounts/identity";
import {
  arrivedFriends,
  loadFriendMarks,
  pinnedFriendsAtom,
  saveFriendMarks,
  watchedFriendsAtom,
} from "@renderer/features/friends/friendMarks";
import { openFriendChat } from "@renderer/features/friends/ServerFriends";
import { showOverlayToast } from "@renderer/features/overlay/overlayToasts";
import { accountAtom, friendSocketAtom } from "@renderer/stores/atoms";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { toast } from "@renderer/utilities/toast";
import { useLatestRef } from "@renderer/utilities/useLatestRef";

const api = window.api;

export function FriendWatchHost() {
  const { t } = useTranslation();
  const tRef = useLatestRef(t);
  const store = useStore();
  const socket = useAtomValue(friendSocketAtom);
  const account = useAtomValue(accountAtom);
  const accountKey = account ? accountIdentity(account) : "";
  const setPinned = useSetAtom(pinnedFriendsAtom);
  const setWatched = useSetAtom(watchedFriendsAtom);

  useEffect(() => {
    setPinned(loadFriendMarks("pinned", accountKey));
    setWatched(loadFriendMarks("watched", accountKey));
  }, [accountKey, setPinned, setWatched]);

  useEffect(() => {
    if (!socket) return;

    const announce = async ({ user }: IFriend) => {
      const title = tRef.current("friends.cameOnline");
      const id = `online:${user._id}`;

      toast.info(title, {
        id,
        subject: user.nickname,
        action: {
          label: tRef.current("friends.openChat"),
          onClick: () => openFriendChat(user._id),
        },
      });

      const shown = await showOverlayToast({
        id,
        kind: "message",
        title: user.nickname,
        body: () => tRef.current("friends.cameOnline"),
        face: { _id: user._id, nickname: user.nickname },
      });
      if (shown) return;

      await api.other.notify(
        { title: user.nickname, body: title, icon: user.image || "" },
        { type: "friend_message", friendId: user._id },
      );
    };

    const check = (friends: IFriend[]) => {
      const watched = store.get(watchedFriendsAtom);
      const arrived = arrivedFriends(watched, friends);
      if (arrived.length === 0) return;

      const done = new Set(arrived.map((friend) => friend.user._id));
      const next = watched.filter((id) => !done.has(id));
      setWatched(next);
      saveFriendMarks("watched", accountKey, next);

      for (const friend of arrived) void announce(friend).catch(ignoreFailure);
    };

    const onFriends = (data: { friends?: IFriend[] }) =>
      check(Array.isArray(data?.friends) ? data.friends : []);
    const onUpdate = (friend: IFriend) => check(friend?.user ? [friend] : []);

    socket.on("friends", onFriends);
    socket.on("friendUpdate", onUpdate);

    return () => {
      socket.off("friends", onFriends);
      socket.off("friendUpdate", onUpdate);
    };
  }, [accountKey, setWatched, socket, store, tRef]);

  return null;
}
