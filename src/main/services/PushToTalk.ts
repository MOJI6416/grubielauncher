import { BrowserWindow, systemPreferences } from "electron";
import { uIOhook, UiohookKey } from "uiohook-napi";
import { VoicePttCapture } from "@/types/Settings";
import type { VoiceHotkey } from "@/types/Voice";

type PttInput = {
  type: "key" | "mouse";
  code: number;
};

const CAPTURE_TIMEOUT_MS = 10_000;
const MIN_CAPTURE_MOUSE_BUTTON = 3;

const KEY_LABELS = new Map<number, string>(
  Object.entries(UiohookKey).map(([name, code]) => [code as number, name]),
);

let listenersAttached = false;
let hookStarted = false;
let inputAccessDenied = false;
let activeBind: PttInput | null = null;
let acceptBind: PttInput | null = null;
let isAcceptPressed = false;
let isPressed = false;
let hotkeys: Record<VoiceHotkey, PttInput | null> = {
  mute: null,
  deafen: null,
};
const pressedHotkeys = new Set<VoiceHotkey>();
let captureResolve: ((result: VoicePttCapture) => void) | null = null;
let captureTimeout: NodeJS.Timeout | null = null;

function labelFor(input: PttInput): string {
  if (input.type === "mouse") return `Mouse ${input.code}`;
  return KEY_LABELS.get(input.code) || `Key ${input.code}`;
}

function matchesBind(input: PttInput): boolean {
  return (
    !!activeBind &&
    activeBind.type === input.type &&
    activeBind.code === input.code
  );
}

function matchesAccept(input: PttInput): boolean {
  return (
    !!acceptBind &&
    acceptBind.type === input.type &&
    acceptBind.code === input.code
  );
}

function hotkeysFor(input: PttInput): VoiceHotkey[] {
  return (["mute", "deafen"] as const).filter((action) => {
    const bind = hotkeys[action];
    return bind?.type === input.type && bind.code === input.code;
  });
}

function broadcast(channel: string, ...args: unknown[]) {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send(channel, ...args);
  }
}

function finishCapture(result: VoicePttCapture) {
  const resolve = captureResolve;
  captureResolve = null;
  if (captureTimeout) {
    clearTimeout(captureTimeout);
    captureTimeout = null;
  }
  resolve?.(result);
  maybeStopHook();
}

function handleDown(input: PttInput) {
  if (captureResolve) {
    if (input.type === "key" && input.code === UiohookKey.Escape) {
      finishCapture({ reason: "cancelled", bind: null });
      return;
    }
    if (input.type === "mouse" && input.code < MIN_CAPTURE_MOUSE_BUTTON) {
      return;
    }

    finishCapture({
      reason: "captured",
      bind: {
        type: input.type,
        code: input.code,
        label: labelFor(input),
      },
    });
    return;
  }

  if (matchesAccept(input) && !isAcceptPressed) {
    isAcceptPressed = true;
    broadcast("overlay:accept");
  }

  for (const action of hotkeysFor(input)) {
    if (pressedHotkeys.has(action)) continue;
    pressedHotkeys.add(action);
    broadcast("voice:hotkey", action);
  }

  if (matchesBind(input) && !isPressed) {
    isPressed = true;
    broadcast("voice:pttDown");
  }
}

function handleUp(input: PttInput) {
  if (matchesAccept(input)) isAcceptPressed = false;
  for (const action of hotkeysFor(input)) pressedHotkeys.delete(action);

  if (matchesBind(input) && isPressed) {
    isPressed = false;
    broadcast("voice:pttUp");
  }
}

export function pushToTalkFromGame(down: boolean) {
  if (!activeBind) return;
  if (down && !isPressed) {
    isPressed = true;
    broadcast("voice:pttDown");
  } else if (!down && isPressed) {
    isPressed = false;
    broadcast("voice:pttUp");
  }
}

function attachListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  uIOhook.on("keydown", (event) => {
    handleDown({ type: "key", code: event.keycode });
  });
  uIOhook.on("keyup", (event) => {
    handleUp({ type: "key", code: event.keycode });
  });
  uIOhook.on("mousedown", (event) => {
    handleDown({ type: "mouse", code: event.button as number });
  });
  uIOhook.on("mouseup", (event) => {
    handleUp({ type: "mouse", code: event.button as number });
  });
}

function hasInputAccess(): boolean {
  inputAccessDenied = false;
  if (process.platform !== "darwin") return true;
  if (systemPreferences.isTrustedAccessibilityClient(false)) return true;
  systemPreferences.isTrustedAccessibilityClient(true);
  inputAccessDenied = true;
  return false;
}

function ensureHook(): boolean {
  if (hookStarted) return true;
  if (!hasInputAccess()) return false;
  attachListeners();

  try {
    uIOhook.start();
    hookStarted = true;
    return true;
  } catch (error) {
    console.error("[PushToTalk] Failed to start input hook:", error);
    return false;
  }
}

function maybeStopHook() {
  if (activeBind || acceptBind || captureResolve || !hookStarted) return;
  if (hotkeys.mute || hotkeys.deafen) return;

  try {
    uIOhook.stop();
  } catch (error) {
    console.error("[PushToTalk] Failed to stop input hook:", error);
  }
  hookStarted = false;
}

export function setPttBind(bind: PttInput | null): boolean {
  const isSameBind =
    (!bind && !activeBind) ||
    (!!bind &&
      !!activeBind &&
      bind.type === activeBind.type &&
      bind.code === activeBind.code);

  if (isSameBind) return !bind || hookStarted;

  if (isPressed) {
    isPressed = false;
    broadcast("voice:pttUp");
  }

  activeBind = bind ? { type: bind.type, code: bind.code } : null;

  if (!activeBind) {
    maybeStopHook();
    return true;
  }

  return ensureHook();
}

function lacksInputAccess(): boolean {
  return (
    process.platform === "darwin" &&
    !hookStarted &&
    !systemPreferences.isTrustedAccessibilityClient(false)
  );
}

export function setOverlayAcceptBind(bind: PttInput | null): boolean {
  isAcceptPressed = false;
  acceptBind = bind ? { type: bind.type, code: bind.code } : null;

  if (!acceptBind) {
    maybeStopHook();
    return true;
  }

  if (lacksInputAccess()) {
    acceptBind = null;
    return false;
  }

  return ensureHook();
}

export function setVoiceHotkeys(
  binds: Record<VoiceHotkey, PttInput | null>,
): boolean {
  pressedHotkeys.clear();
  hotkeys = { mute: binds.mute, deafen: binds.deafen };

  if (!hotkeys.mute && !hotkeys.deafen) {
    maybeStopHook();
    return true;
  }

  if (!lacksInputAccess() && ensureHook()) return true;
  hotkeys = { mute: null, deafen: null };
  return false;
}

export function capturePttBind(): Promise<VoicePttCapture> {
  if (captureResolve) finishCapture({ reason: "cancelled", bind: null });

  if (!ensureHook()) {
    return Promise.resolve({
      reason: inputAccessDenied ? "permission" : "unavailable",
      bind: null,
    });
  }

  return new Promise((resolve) => {
    captureResolve = resolve;
    captureTimeout = setTimeout(
      () => finishCapture({ reason: "timeout", bind: null }),
      CAPTURE_TIMEOUT_MS,
    );
  });
}

export function disposePushToTalk() {
  if (captureResolve) finishCapture({ reason: "cancelled", bind: null });
  activeBind = null;
  acceptBind = null;
  isPressed = false;
  isAcceptPressed = false;
  hotkeys = { mute: null, deafen: null };
  pressedHotkeys.clear();

  if (hookStarted) {
    try {
      uIOhook.stop();
    } catch (error) {
      console.error("[PushToTalk] Failed to stop input hook:", error);
    }
    hookStarted = false;
  }
}
