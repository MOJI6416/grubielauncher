import { useEffect } from "react";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { GameInvite } from "@/types/GameInvite";
import { GameInviteDialog } from "@renderer/features/friends/GameInviteDialog";
import {
  describeInviteNotification,
  incomingInvitesAtom,
  withInvite,
  withoutInvite,
} from "@renderer/features/friends/gameInvite";
import { friendSocketAtom, localFriendsAtom } from "@renderer/stores/atoms";
import { playSound } from "@renderer/utilities/sound";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import { isStreamerActive } from "@renderer/features/streamer/streamerMode";
import { showOverlayToast } from "@renderer/features/overlay/overlayToasts";
import { acceptGameInvite } from "@renderer/features/friends/acceptGameInvite";

const api = window.api;

export function GameInviteHost() {
  const { t } = useTranslation();
  const tRef = useLatestRef(t);
  const friendSocket = useAtomValue(friendSocketAtom);
  const localFriends = useAtomValue(localFriendsAtom);
  const localFriendsRef = useLatestRef(localFriends);
  const [invites, setInvites] = useAtom(incomingInvitesAtom);

  useEffect(() => {
    if (!friendSocket) return;

    const onGameInvite = async (incoming: GameInvite) => {
      const lf = localFriendsRef.current.find(
        (x) => x.id == incoming.sender._id,
      );
      if (lf?.isMuted) return;

      setInvites((list) => withInvite(list, incoming));
      playSound("invite");

      const notification = describeInviteNotification(
        incoming,
        isStreamerActive(),
      );
      const shown = await showOverlayToast({
        id: `gameInvite:${incoming.inviteId}`,
        kind: "invite",
        title: incoming.sender.nickname,
        body: () => tRef.current(notification.messageKey, notification.params),
        face: { _id: incoming.sender._id, nickname: incoming.sender.nickname },
        accept: () => {
          setInvites((list) => withoutInvite(list, incoming.inviteId));
          void acceptGameInvite(incoming);
        },
      });
      if (shown) return;

      await api.other.notify(
        {
          title: tRef.current("friends.gameInviteNotificationTitle"),
          body: tRef.current(notification.messageKey, notification.params),
          icon: incoming.sender.image || "",
        },
        { type: "game_invite", inviteId: incoming.inviteId },
      );
    };

    friendSocket.on("gameInvite", onGameInvite);

    return () => {
      friendSocket.off("gameInvite", onGameInvite);
    };
  }, [friendSocket, localFriendsRef, setInvites, tRef]);

  const invite = invites[0];
  if (!invite) return null;

  return (
    <GameInviteDialog
      key={invite.inviteId}
      invite={invite}
      onClose={() =>
        setInvites((list) => withoutInvite(list, invite.inviteId))
      }
    />
  );
}
