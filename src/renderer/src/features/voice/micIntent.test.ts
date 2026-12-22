import { describe, expect, it } from "vitest";
import {
  intentFlags,
  OPEN_VOICE_INTENT,
  shouldRetryMic,
  shouldTransmit,
  withDeafened,
  withMicMuted,
} from "./micIntent";

const OPEN_MIC = { enabled: false, pressed: false };

describe("voice intent", () => {
  it("returns to the mic choice made before deafening", () => {
    const muted = withMicMuted(OPEN_VOICE_INTENT, true);
    const deafened = withDeafened(muted, true);

    expect(intentFlags(withDeafened(deafened, false), "none")).toEqual({
      isMicMuted: true,
      isDeafened: false,
    });
    expect(
      intentFlags(
        withDeafened(withDeafened(OPEN_VOICE_INTENT, true), false),
        "none",
      ),
    ).toEqual({ isMicMuted: false, isDeafened: false });
  });

  it("brings the sound back when the mic is opened while deafened", () => {
    const deafened = withDeafened(OPEN_VOICE_INTENT, true);

    expect(withMicMuted(deafened, false)).toEqual(OPEN_VOICE_INTENT);
    expect(withMicMuted(deafened, true)).toEqual({
      micMuted: true,
      deafened: true,
    });
  });

  it("shows the mic as off while deafened or broken", () => {
    expect(
      intentFlags(withDeafened(OPEN_VOICE_INTENT, true), "none").isMicMuted,
    ).toBe(true);
    expect(intentFlags(OPEN_VOICE_INTENT, "missing")).toEqual({
      isMicMuted: true,
      isDeafened: false,
    });
  });
});

describe("shouldTransmit", () => {
  it("keeps a push-to-talk mic closed until the key is held", () => {
    const flags = intentFlags(OPEN_VOICE_INTENT, "none");

    expect(shouldTransmit(flags, OPEN_MIC)).toBe(true);
    expect(shouldTransmit(flags, { enabled: true, pressed: false })).toBe(
      false,
    );
    expect(shouldTransmit(flags, { enabled: true, pressed: true })).toBe(true);
  });

  it("never opens a muted or deafened mic", () => {
    const held = { enabled: true, pressed: true };

    expect(
      shouldTransmit(
        intentFlags(withMicMuted(OPEN_VOICE_INTENT, true), "none"),
        held,
      ),
    ).toBe(false);
    expect(
      shouldTransmit(
        intentFlags(withDeafened(OPEN_VOICE_INTENT, true), "none"),
        OPEN_MIC,
      ),
    ).toBe(false);
  });
});

describe("shouldRetryMic", () => {
  it("retries only a broken mic the player wants open", () => {
    expect(shouldRetryMic(OPEN_VOICE_INTENT, "missing", 1)).toBe(true);
    expect(shouldRetryMic(OPEN_VOICE_INTENT, "none", 1)).toBe(false);
    expect(shouldRetryMic(OPEN_VOICE_INTENT, "missing", 0)).toBe(false);
    expect(
      shouldRetryMic(withMicMuted(OPEN_VOICE_INTENT, true), "missing", 1),
    ).toBe(false);
    expect(
      shouldRetryMic(withDeafened(OPEN_VOICE_INTENT, true), "missing", 1),
    ).toBe(false);
  });
});
