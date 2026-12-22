import { useEffect, useRef } from "react";
import { getDefaultStore, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import {
  INITIAL_VOICE_CALL,
  IVoiceCallPeer,
  IVoiceCallState,
  IVoiceTokenResponse,
} from "@/types/Voice";
import { isSameAccount } from "@renderer/features/accounts/identity";
import {
  CALL_GRACE_MS,
  CALL_RING_LIMIT_MS,
  failedCallStep,
  outlivesCallError,
  withdrawEvent,
} from "@renderer/features/voice/callSignals";
import { endDialing, voiceDialingAtom } from "@renderer/features/voice/dialing";
import { VoiceCallToast } from "@renderer/features/voice/VoiceCallToast";
import {
  dismissVoiceDrop,
  showVoiceDrop,
} from "@renderer/features/voice/voiceDrop";
import {
  accountAtom,
  friendSocketAtom,
  localFriendsAtom,
  voiceCallAtom,
  voiceSessionMetaAtom,
} from "@renderer/stores/atoms";
import { showErrorToast } from "@renderer/utilities/errorToast";
import { showFailureToast } from "@renderer/utilities/failures";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import { loopSound, playSound } from "@renderer/utilities/sound";
import {
  onVoiceDropped,
  voiceConnect,
  voiceDisconnect,
} from "@renderer/utilities/voiceClient";

const api = window.api;

let graceTimer: ReturnType<typeof setTimeout> | undefined;
let ringTimer: ReturnType<typeof setTimeout> | undefined;
let lostCall: IVoiceCallState | null = null;
let stopRinging: (() => void) | null = null;

function ring(sound: "call-incoming" | "call-outgoing") {
  stopRinging?.();
  stopRinging = loopSound(sound);
}

function stopRing() {
  stopRinging?.();
  stopRinging = null;
}

function clearCallTimers() {
  clearTimeout(graceTimer);
  clearTimeout(ringTimer);
}

function resetCall() {
  clearCallTimers();
  stopRing();
  getDefaultStore().set(voiceCallAtom, INITIAL_VOICE_CALL);
}

export function VoiceCallHost() {
  const { t } = useTranslation();
  const tRef = useLatestRef(t);
  const friendSocket = useAtomValue(friendSocketAtom);
  const setVoiceCall = useSetAtom(voiceCallAtom);
  const localFriends = useAtomValue(localFriendsAtom);
  const localFriendsRef = useLatestRef(localFriends);
  const account = useAtomValue(accountAtom);
  const accountRef = useRef(account);
  const voiceState = useAtomValue(voiceSessionMetaAtom).state;

  useEffect(
    () => onVoiceDropped((drop) => showVoiceDrop(drop, tRef.current)),
    [tRef],
  );

  useEffect(() => {
    if (voiceState !== "disconnected") dismissVoiceDrop();
  }, [voiceState]);

  useEffect(() => {
    const previous = accountRef.current;
    accountRef.current = account;
    if (!previous || (account && isSameAccount(previous, account))) return;

    lostCall = null;
    endDialing();
    resetCall();
    dismissVoiceDrop();
    if (getDefaultStore().get(voiceSessionMetaAtom).state !== "disconnected") {
      void voiceDisconnect();
    }
  }, [account]);

  useEffect(
    () => () => {
      clearCallTimers();
      stopRing();
    },
    [],
  );

  useEffect(() => {
    if (!friendSocket) return;

    const store = getDefaultStore();

    const watchRing = (callId: string) => {
      clearCallTimers();
      ringTimer = setTimeout(
        () => onVoiceCallEnded({ callId, reason: "timeout" }),
        CALL_RING_LIMIT_MS,
      );
    };

    const onVoiceCallIncoming = async (data: {
      callId: string;
      caller: IVoiceCallPeer;
    }) => {
      if (!data?.callId || !data?.caller) return;

      const lf = localFriendsRef.current.find((x) => x.id == data.caller._id);
      if (lf?.isMuted) {
        friendSocket.emit("voiceCallDecline", { callId: data.callId });
        return;
      }

      setVoiceCall({
        status: "incoming",
        callId: data.callId,
        peer: data.caller,
      });
      watchRing(data.callId);
      ring("call-incoming");

      await api.other.notify({
        title: tRef.current("voiceCall.notificationTitle"),
        body: tRef.current("voiceCall.notificationBody", {
          nickname: data.caller.nickname,
        }),
        icon: data.caller.image || "",
      });
    };

    const onVoiceCallRinging = (data: {
      callId: string;
      recipient: IVoiceCallPeer;
    }) => {
      endDialing();
      if (!data?.callId || !data?.recipient) return;
      setVoiceCall({
        status: "outgoing",
        callId: data.callId,
        peer: data.recipient,
      });
      watchRing(data.callId);
      ring("call-outgoing");
    };

    const onVoiceCallAccepted = async (data: {
      callId: string;
      room: string;
      grant: IVoiceTokenResponse;
      peer: IVoiceCallPeer;
    }) => {
      const current = store.get(voiceCallAtom);
      if (current.status === "idle" || current.callId !== data?.callId) return;
      resetCall();

      try {
        await voiceConnect(data.grant, {
          roomId: data.room,
          roomName: data.peer?.nickname || "",
          isRoomOwner: false,
        });
      } catch (error) {
        showFailureToast(tRef.current("voiceCall.error"), error, {
          context: { side: "grubie" },
        });
      }
    };

    const onVoiceCallEnded = (data: { callId: string; reason?: string }) => {
      const current = store.get(voiceCallAtom);
      if (current.status === "idle" || current.callId !== data?.callId) return;

      resetCall();
      if (data.reason !== "error") playSound("call-end");

      const nickname = current.peer?.nickname || "";
      if (current.status === "outgoing") {
        if (data.reason === "declined") {
          toast.info(tRef.current("voiceCall.declined"), { subject: nickname });
        } else if (data.reason === "timeout") {
          toast.info(tRef.current("voiceCall.noAnswer"), { subject: nickname });
        } else if (data.reason === "error") {
          toast.error(tRef.current("voiceCall.error"));
        }
      } else {
        if (data.reason === "cancelled") {
          toast.info(tRef.current("voiceCall.cancelledByPeer"), {
            subject: nickname,
          });
        } else if (data.reason === "timeout") {
          toast.info(tRef.current("voiceCall.missed"), { subject: nickname });
        } else if (data.reason === "error") {
          toast.error(tRef.current("voiceCall.error"));
        }
      }
    };

    const showCallError = (code: string | undefined) => {
      if (code === "busy") {
        toast.error(tRef.current("voiceCall.busy"), {
          description: tRef.current("voiceCall.busyHint"),
        });
      } else if (code === "recipient_offline") {
        toast.error(tRef.current("voiceCall.offline"));
      } else if (code === "too_soon") {
        toast.warning(tRef.current("voiceCall.tooSoon"));
      } else if (code === "rate_limited") {
        toast.warning(tRef.current("voiceCall.rateLimited"));
      } else if (code === "call_not_found") {
        toast.info(tRef.current("voiceCall.cancelledByPeer"));
      } else {
        showErrorToast(tRef.current("voiceCall.error"), {
          details: tRef.current("errors.serverCode", {
            code: code || "unknown",
          }),
        });
      }
    };

    const onVoiceCallError = (data: { code?: string }) => {
      endDialing();
      if (outlivesCallError(store.get(voiceCallAtom), data?.code)) return;

      resetCall();
      showCallError(data?.code);
    };

    const onOperationError = (data: { operation?: string; code?: string }) => {
      const step = failedCallStep(
        store.get(voiceCallAtom),
        store.get(voiceDialingAtom) !== null,
        data?.operation,
      );
      if (step === "none") return;

      if (step === "request") endDialing();
      else resetCall();
      showCallError(data?.code);
    };

    const onConnect = () => {
      clearTimeout(graceTimer);
      const lost = lostCall;
      lostCall = null;
      if (lost) {
        friendSocket.emit(withdrawEvent(lost.status), { callId: lost.callId });
      }
    };

    const onDisconnect = () => {
      endDialing();
      if (store.get(voiceCallAtom).status === "idle") return;

      clearTimeout(graceTimer);
      graceTimer = setTimeout(() => {
        const current = store.get(voiceCallAtom);
        if (current.status === "idle") return;
        lostCall = current;
        resetCall();
      }, CALL_GRACE_MS);
    };

    friendSocket.on("voiceCallIncoming", onVoiceCallIncoming);
    friendSocket.on("voiceCallRinging", onVoiceCallRinging);
    friendSocket.on("voiceCallAccepted", onVoiceCallAccepted);
    friendSocket.on("voiceCallEnded", onVoiceCallEnded);
    friendSocket.on("voiceCallError", onVoiceCallError);
    friendSocket.on("operationError", onOperationError);
    friendSocket.on("connect", onConnect);
    friendSocket.on("disconnect", onDisconnect);

    return () => {
      friendSocket.off("voiceCallIncoming", onVoiceCallIncoming);
      friendSocket.off("voiceCallRinging", onVoiceCallRinging);
      friendSocket.off("voiceCallAccepted", onVoiceCallAccepted);
      friendSocket.off("voiceCallEnded", onVoiceCallEnded);
      friendSocket.off("voiceCallError", onVoiceCallError);
      friendSocket.off("operationError", onOperationError);
      friendSocket.off("connect", onConnect);
      friendSocket.off("disconnect", onDisconnect);
    };
  }, [friendSocket, localFriendsRef, setVoiceCall, tRef]);

  return <VoiceCallToast />;
}
