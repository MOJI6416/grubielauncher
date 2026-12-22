import { atom, getDefaultStore } from "jotai";
import i18n from "@renderer/i18n";
import { friendSocketAtom, voiceCallAtom } from "@renderer/stores/atoms";
import { toast } from "@renderer/utilities/toast";

const DIAL_TIMEOUT_MS = 10_000;

export const voiceDialingAtom = atom<string | null>(null);

let dialTimer: ReturnType<typeof setTimeout> | null = null;

export function endDialing() {
  if (dialTimer) clearTimeout(dialTimer);
  dialTimer = null;
  getDefaultStore().set(voiceDialingAtom, null);
}

export function requestVoiceCall(recipientId: string): boolean {
  const store = getDefaultStore();
  const socket = store.get(friendSocketAtom);

  if (!recipientId || !socket?.connected) return false;
  if (store.get(voiceDialingAtom)) return false;
  if (store.get(voiceCallAtom).status !== "idle") return false;

  store.set(voiceDialingAtom, recipientId);
  dialTimer = setTimeout(() => {
    endDialing();
    toast.error(i18n.t("voiceCall.error"));
  }, DIAL_TIMEOUT_MS);
  socket.emit("voiceCallRequest", { recipientId });
  return true;
}
