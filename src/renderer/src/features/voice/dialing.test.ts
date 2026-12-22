import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toastError = vi.hoisted(() => vi.fn());

vi.hoisted(() => {
  (globalThis as any).window = { api: {} };
});
vi.mock("@renderer/i18n", () => ({ default: { t: (key: string) => key } }));
vi.mock("@renderer/utilities/toast", () => ({ toast: { error: toastError } }));

import { getDefaultStore } from "jotai";
import { INITIAL_VOICE_CALL } from "@/types/Voice";
import { friendSocketAtom, voiceCallAtom } from "@renderer/stores/atoms";
import { endDialing, requestVoiceCall, voiceDialingAtom } from "./dialing";

const store = getDefaultStore();
const emit = vi.fn();

function connect(connected: boolean) {
  store.set(friendSocketAtom, { connected, emit } as never);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  store.set(voiceCallAtom, INITIAL_VOICE_CALL);
  connect(true);
});

afterEach(() => {
  endDialing();
  vi.useRealTimers();
});

describe("requestVoiceCall", () => {
  it("sends one request however often the button is clicked", () => {
    expect(requestVoiceCall("friend")).toBe(true);
    expect(requestVoiceCall("friend")).toBe(false);
    expect(requestVoiceCall("other")).toBe(false);

    expect(emit.mock.calls).toEqual([
      ["voiceCallRequest", { recipientId: "friend" }],
    ]);
    expect(store.get(voiceDialingAtom)).toBe("friend");
  });

  it("does not dial over a call that is already ringing", () => {
    store.set(voiceCallAtom, {
      status: "incoming",
      callId: "call",
      peer: { _id: "friend", nickname: "Friend" },
    });

    expect(requestVoiceCall("friend")).toBe(false);
    expect(emit).not.toHaveBeenCalled();
  });

  it("does not dial while offline", () => {
    connect(false);

    expect(requestVoiceCall("friend")).toBe(false);
    expect(store.get(voiceDialingAtom)).toBeNull();
  });

  it("gives up when the server never answers", () => {
    requestVoiceCall("friend");
    vi.advanceTimersByTime(10_000);

    expect(store.get(voiceDialingAtom)).toBeNull();
    expect(toastError).toHaveBeenCalledWith("voiceCall.error");
    expect(requestVoiceCall("friend")).toBe(true);
  });

  it("stays quiet once the server has answered", () => {
    requestVoiceCall("friend");
    endDialing();
    vi.advanceTimersByTime(10_000);

    expect(toastError).not.toHaveBeenCalled();
  });
});
