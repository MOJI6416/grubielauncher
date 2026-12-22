import type { IVoiceCallState, VoiceCallStatus } from "@/types/Voice";

export const CALL_GRACE_MS = 8000;
export const CALL_RING_LIMIT_MS = 35_000;

export function outlivesCallError(
  call: IVoiceCallState,
  code: string | undefined,
): boolean {
  return call.status !== "idle" && !!call.callId && code !== "call_not_found";
}

export function withdrawEvent(
  status: VoiceCallStatus,
): "voiceCallCancel" | "voiceCallDecline" {
  return status === "incoming" ? "voiceCallDecline" : "voiceCallCancel";
}

export type CallFailure = "none" | "request" | "answer";

export function failedCallStep(
  call: IVoiceCallState,
  isDialing: boolean,
  operation: string | undefined,
): CallFailure {
  if (operation === "voiceCallRequest") return isDialing ? "request" : "none";
  if (call.status === "idle") return "none";
  return operation === "voiceCallAccept" ||
    operation === "voiceCallDecline" ||
    operation === "voiceCallCancel"
    ? "answer"
    : "none";
}
