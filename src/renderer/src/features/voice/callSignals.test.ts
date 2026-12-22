import { describe, expect, it } from "vitest";
import { INITIAL_VOICE_CALL, type IVoiceCallState } from "@/types/Voice";
import {
  failedCallStep,
  outlivesCallError,
  withdrawEvent,
} from "./callSignals";

const ringing: IVoiceCallState = {
  status: "incoming",
  callId: "call-1",
  peer: { _id: "friend", nickname: "Friend" },
};

describe("outlivesCallError", () => {
  it("keeps the ringing call when only a second request was refused", () => {
    expect(outlivesCallError(ringing, "busy")).toBe(true);
    expect(outlivesCallError(ringing, "too_soon")).toBe(true);
  });

  it("drops the call the server no longer knows", () => {
    expect(outlivesCallError(ringing, "call_not_found")).toBe(false);
  });

  it("has nothing to keep without a call", () => {
    expect(outlivesCallError(INITIAL_VOICE_CALL, "busy")).toBe(false);
    expect(outlivesCallError({ ...ringing, callId: "" }, "busy")).toBe(false);
  });
});

describe("withdrawEvent", () => {
  it("declines an incoming call and cancels an outgoing one", () => {
    expect(withdrawEvent("incoming")).toBe("voiceCallDecline");
    expect(withdrawEvent("outgoing")).toBe("voiceCallCancel");
  });
});

describe("failedCallStep", () => {
  it("reports a failed request only while it is still pending", () => {
    expect(failedCallStep(INITIAL_VOICE_CALL, true, "voiceCallRequest")).toBe(
      "request",
    );
    expect(failedCallStep(ringing, false, "voiceCallRequest")).toBe("none");
  });

  it("reports a failed answer only for a live call", () => {
    expect(failedCallStep(ringing, false, "voiceCallAccept")).toBe("answer");
    expect(failedCallStep(ringing, false, "voiceCallDecline")).toBe("answer");
    expect(failedCallStep(INITIAL_VOICE_CALL, false, "voiceCallAccept")).toBe(
      "none",
    );
  });

  it("ignores failures of other features", () => {
    expect(failedCallStep(ringing, true, "sendMessage")).toBe("none");
    expect(failedCallStep(ringing, true, undefined)).toBe("none");
  });
});
