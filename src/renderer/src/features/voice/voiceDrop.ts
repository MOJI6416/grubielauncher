import { getDefaultStore } from "jotai";
import type { TFunction } from "i18next";
import type { VoiceDrop } from "@renderer/utilities/voiceClient";
import { friendSocketAtom } from "@renderer/stores/atoms";
import { toast } from "@renderer/utilities/toast";
import { requestVoiceCall } from "./dialing";
import { dmPeerId } from "./miniPanel";
import { voiceRoomKind } from "./roomModel";
import { joinGroupVoice } from "./VoiceRooms";

const DROP_TOAST_ID = "voice-drop";
const REJOIN_OFFER_MS = 60_000;

export function dismissVoiceDrop() {
  toast.dismiss(DROP_TOAST_ID);
}

function rejoinAction(drop: VoiceDrop, t: TFunction) {
  if (voiceRoomKind(drop.roomId) === "group") {
    return {
      label: t("voice.rejoin"),
      onClick: () =>
        void joinGroupVoice(
          { _id: drop.roomId, name: drop.roomName, isOwner: drop.isRoomOwner },
          t,
          drop.intent,
        ),
    };
  }

  const peerId = dmPeerId(drop.roomId, drop.selfId);
  if (!peerId) return undefined;
  return {
    label: t("voice.callBack"),
    onClick: () => {
      if (requestVoiceCall(peerId)) return;
      if (getDefaultStore().get(friendSocketAtom)?.connected) return;
      toast.warning(t("friends.serverOffline"));
    },
  };
}

export function showVoiceDrop(drop: VoiceDrop, t: TFunction) {
  const base = { id: DROP_TOAST_ID, subject: drop.roomName };

  switch (drop.kind) {
    case "network":
      toast.error(t("voice.dropNetwork"), {
        ...base,
        description: t("voice.dropNetworkHint"),
        duration: REJOIN_OFFER_MS,
        action: rejoinAction(drop, t),
      });
      break;
    case "duplicate":
      toast.warning(t("voice.dropDuplicate"), {
        ...base,
        description: t("voice.dropDuplicateHint"),
      });
      break;
    case "removed":
      toast.warning(t("voice.dropRemoved"), base);
      break;
    case "closed":
      toast.info(t("voice.dropClosed"), base);
      break;
    default:
      break;
  }
}
