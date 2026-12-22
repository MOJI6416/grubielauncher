import type { IVoiceSessionState, VoiceMicIssue } from "@/types/Voice";

export interface VoiceIntent {
  micMuted: boolean;
  deafened: boolean;
}

export const OPEN_VOICE_INTENT: VoiceIntent = {
  micMuted: false,
  deafened: false,
};

export function withMicMuted(intent: VoiceIntent, muted: boolean): VoiceIntent {
  return { micMuted: muted, deafened: muted && intent.deafened };
}

export function withDeafened(
  intent: VoiceIntent,
  deafened: boolean,
): VoiceIntent {
  return { ...intent, deafened };
}

type VoiceFlags = Pick<IVoiceSessionState, "isMicMuted" | "isDeafened">;

export function intentFlags(
  intent: VoiceIntent,
  micIssue: VoiceMicIssue,
): VoiceFlags {
  return {
    isDeafened: intent.deafened,
    isMicMuted: intent.micMuted || intent.deafened || micIssue !== "none",
  };
}

export function shouldTransmit(
  flags: VoiceFlags,
  ptt: { enabled: boolean; pressed: boolean },
): boolean {
  return (
    !flags.isMicMuted && !flags.isDeafened && (!ptt.enabled || ptt.pressed)
  );
}

export function shouldRetryMic(
  intent: VoiceIntent,
  micIssue: VoiceMicIssue,
  microphoneCount: number,
): boolean {
  return (
    micIssue !== "none" &&
    !intent.micMuted &&
    !intent.deafened &&
    microphoneCount > 0
  );
}
