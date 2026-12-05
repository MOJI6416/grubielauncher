import type { IVoiceParticipantState, IVoiceSessionState } from "@/types/Voice";

export function shouldShowVoiceMiniPanel(
  session: Pick<IVoiceSessionState, "state">,
): boolean {
  return session.state !== "disconnected";
}

export function dmPeerId(
  roomId: string | undefined,
  ownUserId: string | undefined,
): string | undefined {
  if (!roomId?.startsWith("dm_") || !ownUserId) return undefined;
  const ids = roomId.slice(3).split("_");
  if (ids.length !== 2 || !ids.includes(ownUserId)) return undefined;
  return ids[0] === ownUserId ? ids[1] : ids[0];
}

export function speakingCount(participants: IVoiceParticipantState[]): number {
  return participants.filter(
    (participant) => participant.isSpeaking && !participant.isMuted,
  ).length;
}

export function voiceMiniTone(
  session: Pick<IVoiceSessionState, "state" | "micIssue">,
): "live" | "warning" {
  if (session.micIssue !== "none") return "warning";
  return session.state === "connected" ? "live" : "warning";
}
