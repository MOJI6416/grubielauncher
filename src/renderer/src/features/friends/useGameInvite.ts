import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import type { Socket } from "socket.io-client";
import type { ShareState } from "@/types/Share";
import type { IUpdateStatus } from "@/types/IFriend";
import type { GameInviteResult } from "@/types/GameInvite";
import { countFeature } from "@renderer/features/usage/usage";
import { createInviteTimers } from "./inviteTimers";

const STARTING_PHASES = [
  "share_starting",
  "tunnel_connecting",
  "pending",
  "reconnecting",
];

export interface InviteGuide {
  title: string;
  description: string;
  steps: string[];
  canOpenShare: boolean;
}

export interface GameInviteOptions {
  socket?: Socket;
  ownPresence: Required<IUpdateStatus>;
  shareState: ShareState;
  canManageShare: boolean;
}

export function useGameInvite({
  socket,
  ownPresence,
  shareState,
  canManageShare,
}: GameInviteOptions) {
  const { t } = useTranslation();
  const [inviteGuide, setInviteGuide] = useState<InviteGuide | null>(null);
  const timers = useMemo(
    () =>
      createInviteTimers(() => {
        toast.warning(t("friends.inviteErrors.unknown"), {
          description: t("friends.toastErrors.timeout"),
        });
      }),
    [t],
  );

  useEffect(() => () => timers.clear(), [timers]);

  useEffect(() => {
    if (!socket) return;

    const handleResult = (result: GameInviteResult) =>
      timers.settle(result?.recipientId);
    socket.on("gameInviteResult", handleResult);

    return () => {
      socket.off("gameInviteResult", handleResult);
    };
  }, [socket, timers]);

  const showGuide = useCallback(
    (key: string, canOpenShare = false) => {
      const steps = t(`friends.inviteGuide.${key}Steps`, {
        returnObjects: true,
        defaultValue: [],
      });

      setInviteGuide({
        title: t(`friends.inviteGuide.${key}Title`),
        description: t(`friends.inviteGuide.${key}Description`),
        steps: Array.isArray(steps) ? (steps as string[]) : [],
        canOpenShare,
      });
    },
    [t],
  );

  const invite = useCallback(
    (recipientId: string) => {
      if (!socket) return;

      if (!socket.connected) {
        toast.warning(t("friends.inviteErrors.unknown"), {
          description: t("friends.toastErrors.offline"),
        });
        return;
      }

      if (!ownPresence.versionName) {
        showGuide("noGame");
        return;
      }

      if (!ownPresence.versionCode) {
        showGuide("unpublished");
        return;
      }

      if (ownPresence.serverAddress) {
        countFeature("friends.invite");
        socket.emit("gameInvite", {
          recipientId,
          target: { type: "server" },
        });
        timers.start(recipientId);
        return;
      }

      if (
        canManageShare &&
        shareState.phase === "online" &&
        shareState.slug &&
        shareState.sessionId &&
        shareState.publicAddress
      ) {
        countFeature("friends.invite");
        socket.emit("gameInvite", {
          recipientId,
          target: {
            type: "world",
            slug: shareState.slug,
            sessionId: shareState.sessionId,
            publicAddress: shareState.publicAddress,
            visibility: shareState.visibility,
          },
        });
        timers.start(recipientId);
        return;
      }

      if (canManageShare && STARTING_PHASES.includes(shareState.phase)) {
        showGuide("shareStarting");
        return;
      }

      if (shareState.phase === "lan_ready" || shareState.candidate) {
        showGuide(canManageShare ? "worldReady" : "worldLan", canManageShare);
        return;
      }

      showGuide("worldLan");
    },
    [canManageShare, ownPresence, shareState, showGuide, socket, t, timers],
  );

  const closeGuide = useCallback(() => setInviteGuide(null), []);

  return { inviteGuide, invite, closeGuide };
}
