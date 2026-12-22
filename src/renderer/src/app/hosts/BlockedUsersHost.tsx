import { useEffect } from "react";
import { useAtom, useAtomValue, useSetAtom, useStore } from "jotai";
import { useTranslation } from "react-i18next";
import {
  blockedIdsAtom,
  blockTargetAtom,
  blockUser,
  pendingBlocksAtom,
  receiveBlockedUsers,
  refuseBlock,
} from "@renderer/features/friends/blockedUsers";
import { hasChatToolsAtom } from "@renderer/features/friends/serverFeatures";
import { isDmRoomWith } from "@renderer/features/friends/voiceRoom";
import { operationErrorMessage } from "@renderer/features/voice/useVoicePing";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { currentRouteAtom } from "@renderer/navigation/store";
import { navigate } from "@renderer/navigation/navigate";
import {
  authDataAtom,
  friendSocketAtom,
  voiceSessionMetaAtom,
} from "@renderer/stores/atoms";
import { toast } from "@renderer/utilities/toast";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import {
  voiceDisconnect,
  voiceSetBlocked,
} from "@renderer/utilities/voiceClient";

const BLOCK_OPERATIONS = new Set(["blockUser", "unblockUser"]);

export function BlockedUsersHost() {
  const { t } = useTranslation();
  const tRef = useLatestRef(t);
  const store = useStore();
  const socket = useAtomValue(friendSocketAtom);
  const blockedIds = useAtomValue(blockedIdsAtom);
  const pending = useAtomValue(pendingBlocksAtom);
  const [target, setTarget] = useAtom(blockTargetAtom);
  const setHasChatTools = useSetAtom(hasChatToolsAtom);

  useEffect(() => voiceSetBlocked(blockedIds), [blockedIds]);

  useEffect(() => {
    if (!socket) return;

    const ask = () => socket.emit("getBlockedUsers");

    const leave = (userId: string) => {
      const route = store.get(currentRouteAtom);
      if (route.name === "people" && route.peerId === userId) {
        navigate({ name: "people", section: "friends" }, { replace: true });
      }

      const ownUserId = store.get(authDataAtom)?.sub;
      const { roomId } = store.get(voiceSessionMetaAtom);
      if (isDmRoomWith(roomId, ownUserId, userId)) void voiceDisconnect();
    };

    const onBlockedUsers = (payload: unknown) => {
      setHasChatTools(true);

      for (const { id, nickname, action } of receiveBlockedUsers(payload)) {
        socket.emit("getGroupsSummary");

        if (action === "unblock") {
          toast.success(tRef.current("friends.block.lifted"), {
            subject: nickname,
            description: tRef.current("friends.block.liftedHint"),
          });
          continue;
        }

        setTarget((current) => (current?.id === id ? null : current));
        leave(id);
        toast.success(tRef.current("friends.block.done"), {
          subject: nickname,
          description: tRef.current("friends.block.doneHint"),
        });
      }
    };

    const onError = (error: {
      operation?: string;
      code?: string;
      userId?: string;
    }) => {
      if (!error?.operation || !BLOCK_OPERATIONS.has(error.operation)) return;
      refuseBlock(error.userId);
      toast.warning(operationErrorMessage(tRef.current, error.code));
    };

    socket.on("connect", ask);
    socket.on("blockedUsers", onBlockedUsers);
    socket.on("operationError", onError);
    if (socket.connected) ask();

    return () => {
      socket.off("connect", ask);
      socket.off("blockedUsers", onBlockedUsers);
      socket.off("operationError", onError);
    };
  }, [setHasChatTools, setTarget, socket, store, tRef]);

  if (!target) return null;

  return (
    <Confirmation
      title={t("friends.block.question", { nickname: target.nickname })}
      content={[
        { text: t("friends.block.loss") },
        { text: t("friends.block.groups") },
      ]}
      buttons={[
        {
          text: t("common.cancel"),
          color: "secondary",
          onClick: () => setTarget(null),
        },
        {
          text: t("friends.block.action"),
          color: "danger",
          loading: pending[target.id] === "block",
          onClick: () => void blockUser(target),
        },
      ]}
      onClose={() => setTarget(null)}
    />
  );
}
