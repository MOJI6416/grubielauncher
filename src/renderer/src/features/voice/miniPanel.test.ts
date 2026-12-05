import { describe, expect, it } from "vitest";
import { INITIAL_VOICE_SESSION, IVoiceParticipantState } from "@/types/Voice";
import {
  dmPeerId,
  shouldShowVoiceMiniPanel,
  speakingCount,
  voiceMiniTone,
} from "./miniPanel";

function participant(
  overrides: Partial<IVoiceParticipantState>,
): IVoiceParticipantState {
  return {
    identity: "a",
    name: "A",
    isLocal: false,
    isSpeaking: false,
    isMuted: false,
    volume: 1,
    isLocallyMuted: false,
    quality: "good",
    ...overrides,
  };
}

describe("voice mini panel", () => {
  it("stays hidden while disconnected", () => {
    expect(shouldShowVoiceMiniPanel({ state: "disconnected" })).toBe(false);
  });

  it("shows on every screen while in a room", () => {
    expect(shouldShowVoiceMiniPanel({ state: "connected" })).toBe(true);
    expect(shouldShowVoiceMiniPanel({ state: "connecting" })).toBe(true);
    expect(shouldShowVoiceMiniPanel({ state: "reconnecting" })).toBe(true);
  });

  it("finds the other person in a direct call room", () => {
    expect(dmPeerId("dm_a1_b2", "a1")).toBe("b2");
    expect(dmPeerId("dm_a1_b2", "b2")).toBe("a1");
    expect(dmPeerId("dm_a1_b2", "c3")).toBeUndefined();
    expect(dmPeerId("group123", "a1")).toBeUndefined();
    expect(dmPeerId(undefined, "a1")).toBeUndefined();
  });

  it("counts only unmuted speakers", () => {
    expect(
      speakingCount([
        participant({ identity: "a", isSpeaking: true }),
        participant({ identity: "b", isSpeaking: true, isMuted: true }),
        participant({ identity: "c" }),
      ]),
    ).toBe(1);
  });

  it("warns while connecting or when the microphone broke", () => {
    expect(
      voiceMiniTone({ ...INITIAL_VOICE_SESSION, state: "connected" }),
    ).toBe("live");
    expect(
      voiceMiniTone({ ...INITIAL_VOICE_SESSION, state: "reconnecting" }),
    ).toBe("warning");
    expect(
      voiceMiniTone({
        ...INITIAL_VOICE_SESSION,
        state: "connected",
        micIssue: "denied",
      }),
    ).toBe("warning");
  });
});
