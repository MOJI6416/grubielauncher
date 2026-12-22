import { beforeEach, describe, expect, it, vi } from "vitest";

const start = vi.fn();
const stop = vi.fn();
const trusted = vi.fn((_prompt: boolean) => true);
const send = vi.fn();
const hook = vi.hoisted(
  () => new Map<string, (event: Record<string, number>) => void>(),
);

vi.mock("electron", () => ({
  BrowserWindow: {
    getAllWindows: () => [
      {
        isDestroyed: () => false,
        webContents: { send: (...args: unknown[]) => send(...args) },
      },
    ],
  },
  systemPreferences: {
    isTrustedAccessibilityClient: (prompt: boolean) => trusted(prompt),
  },
}));

vi.mock("uiohook-napi", () => ({
  uIOhook: {
    on: (name: string, listener: (event: Record<string, number>) => void) =>
      hook.set(name, listener),
    start: (...args: unknown[]) => start(...args),
    stop: (...args: unknown[]) => stop(...args),
  },
  UiohookKey: { KeyA: 30 },
}));

import { capturePttBind, setPttBind, setVoiceHotkeys } from "./PushToTalk";

beforeEach(() => {
  vi.clearAllMocks();
  trusted.mockReturnValue(true);
  setPttBind(null);
  setVoiceHotkeys({ mute: null, deafen: null });
  start.mockReset();
  stop.mockReset();
});

function onPlatform(platform: NodeJS.Platform, run: () => Promise<void>) {
  const original = Object.getOwnPropertyDescriptor(process, "platform")!;
  Object.defineProperty(process, "platform", { value: platform });
  return run().finally(() => Object.defineProperty(process, "platform", original));
}

describe("setPttBind", () => {
  it("reports success when the global hook starts", () => {
    expect(setPttBind({ type: "key", code: 30 })).toBe(true);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("reports failure when the hook cannot start", () => {
    start.mockImplementation(() => {
      throw new Error("hook unavailable");
    });

    expect(setPttBind({ type: "key", code: 30 })).toBe(false);
  });

  it("does not restart the hook when the same bind is re-applied", () => {
    expect(setPttBind({ type: "key", code: 30 })).toBe(true);
    start.mockClear();

    expect(setPttBind({ type: "key", code: 30 })).toBe(true);
    expect(start).not.toHaveBeenCalled();
  });

  it("switches the bind without tearing the running hook down", () => {
    setPttBind({ type: "key", code: 30 });
    start.mockClear();

    expect(setPttBind({ type: "mouse", code: 4 })).toBe(true);
    expect(start).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
  });

  it("stops the hook when push-to-talk is turned off", () => {
    setPttBind({ type: "key", code: 30 });

    expect(setPttBind(null)).toBe(true);
    expect(stop).toHaveBeenCalledTimes(1);
  });
});

describe("setVoiceHotkeys", () => {
  const MUTE = { type: "key" as const, code: 50 };
  const DEAFEN = { type: "mouse" as const, code: 4 };

  it("fires once per press, however long the key is held", () => {
    expect(setVoiceHotkeys({ mute: MUTE, deafen: DEAFEN })).toBe(true);

    hook.get("keydown")!({ keycode: 50 });
    hook.get("keydown")!({ keycode: 50 });
    expect(send.mock.calls).toEqual([["voice:hotkey", "mute"]]);

    hook.get("keyup")!({ keycode: 50 });
    hook.get("keydown")!({ keycode: 50 });
    hook.get("mousedown")!({ button: 4 });
    expect(send.mock.calls.slice(1)).toEqual([
      ["voice:hotkey", "mute"],
      ["voice:hotkey", "deafen"],
    ]);
  });

  it("stays silent for other keys and once cleared", () => {
    setVoiceHotkeys({ mute: MUTE, deafen: null });
    hook.get("keydown")!({ keycode: 51 });
    setVoiceHotkeys({ mute: null, deafen: null });
    hook.get("keydown")!({ keycode: 50 });

    expect(send).not.toHaveBeenCalled();
  });

  it("keeps the hook running until nothing needs it", () => {
    setPttBind({ type: "key", code: 30 });
    setVoiceHotkeys({ mute: MUTE, deafen: null });

    setPttBind(null);
    expect(stop).not.toHaveBeenCalled();
    setVoiceHotkeys({ mute: null, deafen: null });
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("reports failure when the hook cannot start", () => {
    start.mockImplementation(() => {
      throw new Error("hook unavailable");
    });

    expect(setVoiceHotkeys({ mute: MUTE, deafen: null })).toBe(false);
  });
});

describe("capturePttBind on macOS", () => {
  it("asks for Accessibility instead of starting a hook that cannot see keys", () =>
    onPlatform("darwin", async () => {
      trusted.mockReturnValue(false);

      await expect(capturePttBind()).resolves.toEqual({
        reason: "permission",
        bind: null,
      });
      expect(trusted).toHaveBeenCalledWith(true);
      expect(start).not.toHaveBeenCalled();
    }));

  it("hooks keys once Accessibility is granted", () =>
    onPlatform("darwin", async () => {
      expect(setPttBind({ type: "key", code: 30 })).toBe(true);
      expect(start).toHaveBeenCalledTimes(1);
    }));
});
