import type { IVoiceParticipantState } from "@/types/Voice";

export const MAX_PARTICIPANT_VOLUME = 2;
export const DEFAULT_PARTICIPANT_VOLUME = 1;

export function participantInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "?";
  return [...cleaned].slice(0, 2).join("").toUpperCase();
}

export function sortVoiceParticipants(
  participants: IVoiceParticipantState[],
): IVoiceParticipantState[] {
  return [...participants].sort((a, b) => {
    if (a.isLocal !== b.isLocal) return a.isLocal ? -1 : 1;
    const byName = a.name.localeCompare(b.name, undefined, {
      sensitivity: "base",
    });
    if (byName !== 0) return byName;
    return a.identity.localeCompare(b.identity);
  });
}

export function isAloneInRoom(
  participants: IVoiceParticipantState[],
): boolean {
  return participants.filter((participant) => !participant.isLocal).length === 0;
}

export function splitOverflow<T>(
  items: T[],
  max: number,
): { visible: T[]; hidden: number } {
  if (max <= 0) return { visible: [], hidden: items.length };
  if (items.length <= max) return { visible: items, hidden: 0 };
  return { visible: items.slice(0, max), hidden: items.length - max };
}

export type RosterMode = "full" | "name" | "face";

const ROSTER_CHIP_WIDTH = 120;
const ROSTER_CHIP_GAP = 6;
export const ROSTER_NAME_ROWS = 2;
const ROSTER_FACE_WIDTH = 32;
const ROSTER_FACE_GAP = 4;
const ROSTER_MORE_WIDTH = 44;

export function rosterLayout(
  count: number,
  width: number,
): { mode: RosterMode; limit: number } {
  const columns = Math.max(
    1,
    Math.floor(
      (width + ROSTER_CHIP_GAP) / (ROSTER_CHIP_WIDTH + ROSTER_CHIP_GAP),
    ),
  );
  if (count <= columns) return { mode: "full", limit: count };
  if (count <= columns * ROSTER_NAME_ROWS) return { mode: "name", limit: count };

  const step = ROSTER_FACE_WIDTH + ROSTER_FACE_GAP;
  if (count * step - ROSTER_FACE_GAP <= width) {
    return { mode: "face", limit: count };
  }
  return {
    mode: "face",
    limit: Math.max(1, Math.floor((width - ROSTER_MORE_WIDTH) / step)),
  };
}

export function clampParticipantVolume(volume: number): number {
  if (!Number.isFinite(volume)) return DEFAULT_PARTICIPANT_VOLUME;
  return Math.min(MAX_PARTICIPANT_VOLUME, Math.max(0, volume));
}

export function volumePercent(volume: number): number {
  return Math.round(clampParticipantVolume(volume) * 100);
}

export function splitParticipantVolume(volume: number): {
  level: number;
  boost: number;
} {
  const clamped = clampParticipantVolume(volume);
  return { level: Math.min(1, clamped), boost: Math.max(1, clamped) };
}

export function levelBucket(level: number): number {
  if (!Number.isFinite(level) || level <= 0) return 0;
  return Math.min(4, Math.ceil(Math.min(1, level) * 4));
}

export function pingableMembers<T extends { _id: string }>(
  members: T[],
  inRoom: string[],
  selfId: string,
): T[] {
  const busy = new Set([...inRoom, selfId]);
  return members.filter((member) => !busy.has(member._id));
}
