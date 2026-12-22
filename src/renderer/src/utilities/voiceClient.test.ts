import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (...args: any[]) => void;

const h = vi.hoisted(() => {
  const storage = new Map<string, string>();
  const calls: Record<string, Handler> = {};
  const api = {
    voice: {
      onPttDown: (cb: Handler) => (calls.pttDown = cb),
      onPttUp: (cb: Handler) => (calls.pttUp = cb),
      onHotkey: (cb: Handler) => (calls.hotkey = cb),
      setPtt: vi.fn(async () => true),
      setHotkeys: vi.fn(async () => true),
      setSessionActive: vi.fn(async () => undefined),
    },
  };
  const mediaListeners = new Set<Handler>();

  (globalThis as any).window = { api };
  (globalThis as any).localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  };
  (globalThis as any).document = { body: { appendChild: vi.fn() } };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      mediaDevices: {
        addEventListener: (_: string, cb: Handler) => mediaListeners.add(cb),
        removeEventListener: (_: string, cb: Handler) =>
          mediaListeners.delete(cb),
      },
    },
  });
  (globalThis as any).MediaStream = class {};
  (globalThis as any).AudioContext = class {
    state = "running";
    sampleRate = 48000;
    currentTime = 0;
    sinks: string[] = [];
    createMediaStreamSource = () => ({ connect: vi.fn(), disconnect: vi.fn() });
    createAnalyser = () => ({
      fftSize: 0,
      getFloatTimeDomainData: vi.fn(),
    });
    setSinkId = async (id: string) => void this.sinks.push(id);
    close = async () => void (this.state = "closed");
  };

  class FakeMic {
    isMuted = false;
    stopped = false;
    mediaStreamTrack = { getSettings: () => ({}) };
    constructor(private readonly owner: FakeRoom) {}
    async mute() {
      this.isMuted = true;
    }
    stop() {
      this.stopped = true;
    }
    lose() {
      this.isMuted = true;
      this.owner.emit(
        "trackMuted",
        this.owner.publication,
        this.owner.localParticipant,
      );
    }
  }

  class FakeRoom {
    static rooms: FakeRoom[] = [];
    static devices: Record<string, { deviceId: string; label: string }[]> = {
      audioinput: [],
      audiooutput: [],
    };
    static micError: Error | null = null;
    static getLocalDevices = async (kind: string) => FakeRoom.devices[kind];

    handlers = new Map<string, Handler>();
    state = "connecting";
    remoteParticipants = new Map<string, any>();
    disconnects = 0;
    published: boolean[] = [];
    switched: [string, unknown][] = [];
    publication: any = null;
    resolveConnect!: () => void;
    rejectConnect!: (error: Error) => void;
    localParticipant: any;

    constructor(public readonly options: any) {
      FakeRoom.rooms.push(this);
      this.localParticipant = {
        identity: "me",
        name: "Me",
        isSpeaking: false,
        connectionQuality: "good",
        get isMicrophoneEnabled() {
          return this.room.publication
            ? !this.room.publication.track.isMuted
            : false;
        },
        room: this,
        getTrackPublication: () => this.publication ?? undefined,
        createTracks: async () => {
          if (FakeRoom.micError) throw FakeRoom.micError;
          return [new FakeMic(this)];
        },
        publishTrack: async (track: FakeMic) => {
          this.published.push(track.isMuted);
          this.publication = { source: "microphone", track };
          this.emit("localTrackPublished");
        },
        setMicrophoneEnabled: async (enabled: boolean) => {
          if (enabled && FakeRoom.micError) throw FakeRoom.micError;
          if (!this.publication) {
            if (enabled) {
              const [track] = await this.localParticipant.createTracks();
              await this.localParticipant.publishTrack(track);
            }
            return;
          }
          this.publication.track.isMuted = !enabled;
        },
      };
    }

    on(event: string, handler: Handler) {
      this.handlers.set(event, handler);
      return this;
    }
    emit(event: string, ...args: any[]) {
      this.handlers.get(event)?.(...args);
    }
    connect() {
      return new Promise<void>((resolve, reject) => {
        this.resolveConnect = () => {
          this.state = "connected";
          resolve();
        };
        this.rejectConnect = reject;
      });
    }
    async disconnect() {
      this.disconnects += 1;
      if (this.state === "connecting") {
        this.rejectConnect?.(new Error("aborted"));
      }
      this.state = "disconnected";
    }
    drop(reason?: number) {
      this.state = "disconnected";
      this.emit("disconnected", reason);
    }
    async switchActiveDevice(kind: string, id: unknown) {
      this.switched.push([kind, id]);
      return true;
    }
    addSpeaker(identity: string) {
      const track = {
        kind: "audio",
        mediaStreamTrack: {},
        attach: vi.fn(() => ({ remove: vi.fn() })),
        detach: vi.fn(() => []),
        setVolume: vi.fn(),
        setSinkId: vi.fn(async () => undefined),
        setWebAudioPlugins: vi.fn(),
      };
      const publication = { kind: "audio", track, setSubscribed: vi.fn() };
      this.remoteParticipants.set(identity, {
        identity,
        name: identity,
        isSpeaking: false,
        isMicrophoneEnabled: true,
        connectionQuality: "good",
        trackPublications: new Map([["t", publication]]),
      });
      return { track, publication };
    }
  }

  const toast = {
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  };
  return { api, calls, storage, mediaListeners, FakeRoom, toast };
});

vi.mock("livekit-client", () => ({
  Room: h.FakeRoom,
  Track: { Source: { Microphone: "microphone" }, Kind: { Audio: "audio" } },
  ConnectionState: { Disconnected: "disconnected" },
  RoomEvent: {
    TrackSubscribed: "trackSubscribed",
    TrackUnsubscribed: "trackUnsubscribed",
    ParticipantConnected: "participantConnected",
    ParticipantDisconnected: "participantDisconnected",
    ConnectionQualityChanged: "connectionQualityChanged",
    ActiveSpeakersChanged: "activeSpeakersChanged",
    TrackMuted: "trackMuted",
    TrackUnmuted: "trackUnmuted",
    LocalTrackPublished: "localTrackPublished",
    MediaDevicesError: "mediaDevicesError",
    Reconnecting: "reconnecting",
    Reconnected: "reconnected",
    Disconnected: "disconnected",
  },
}));
vi.mock("@renderer/i18n", () => ({ default: { t: (key: string) => key } }));
vi.mock("@renderer/utilities/toast", () => ({ toast: h.toast }));
vi.mock("./sounds", () => ({ playVoiceSound: vi.fn() }));
vi.mock("./journal", () => ({
  uiJournal: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("./voiceProcessing", () => ({
  sameProcessingConfig: () => true,
  VoiceTrackProcessor: class {},
}));
vi.mock("@renderer/features/usage/usage", () => ({ countFeature: vi.fn() }));

import { getDefaultStore } from "jotai";
import { settingsAtom, voiceSessionAtom } from "@renderer/stores/atoms";
import { DEFAULT_SETTINGS, type TSettings } from "@/types/Settings";
import {
  onVoiceDropped,
  voiceConnect,
  voiceDisconnect,
  voiceSetDeafened,
  voiceSetMicMuted,
  voiceSwitchDevice,
  type VoiceDrop,
} from "./voiceClient";
import { voiceGetSavedDevice, voiceSaveDevice } from "./voiceDevices";

const store = getDefaultStore();
const GRANT = { token: "token", url: "wss://voice" };
const session = () => store.get(voiceSessionAtom);
const settings = (patch: Partial<TSettings>) =>
  store.set(settingsAtom, { ...DEFAULT_SETTINGS, ...patch });
const flush = async () => {
  for (let i = 0; i < 50; i += 1) await Promise.resolve();
};

async function startJoin(roomId: string) {
  const joined = voiceConnect(GRANT, {
    roomId,
    roomName: roomId,
    isRoomOwner: false,
  });
  joined.catch(() => undefined);
  await vi.dynamicImportSettled();
  await flush();
  return { joined, room: h.FakeRoom.rooms.at(-1)! };
}

async function join(roomId: string) {
  const { joined, room } = await startJoin(roomId);
  room.resolveConnect();
  expect(await joined).toBe(true);
  return room;
}

async function plugDevices(
  devices: Record<string, { deviceId: string; label: string }[]>,
) {
  h.FakeRoom.devices = { audioinput: [], audiooutput: [], ...devices };
  for (const listener of h.mediaListeners) listener();
  await vi.advanceTimersByTimeAsync(600);
  await flush();
}

beforeEach(() => {
  vi.useFakeTimers();
  h.storage.clear();
  h.FakeRoom.rooms = [];
  h.FakeRoom.micError = null;
  h.FakeRoom.devices = { audioinput: [], audiooutput: [] };
  settings({});
});

afterEach(async () => {
  await voiceDisconnect();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("joining a room", () => {
  it("keeps only the last of two overlapping joins", async () => {
    const first = await startJoin("a");
    const second = await startJoin("b");
    second.room.resolveConnect();

    expect(await first.joined).toBe(false);
    expect(await second.joined).toBe(true);
    expect(first.room.disconnects).toBeGreaterThan(0);
    expect(first.room.published).toEqual([]);
    expect(first.room.options.webAudioMix.audioContext.state).toBe("closed");
    expect(session()).toMatchObject({ state: "connected", roomId: "b" });
  });

  it("cancels a join that is still connecting", async () => {
    const { joined, room } = await startJoin("a");
    await voiceDisconnect();

    expect(await joined).toBe(false);
    expect(room.disconnects).toBeGreaterThan(0);
    expect(room.published).toEqual([]);
    expect(session().state).toBe("disconnected");
  });

  it("does not enter a room left at the moment it connected", async () => {
    const { joined, room } = await startJoin("a");
    room.resolveConnect();
    void voiceDisconnect();

    expect(await joined).toBe(false);
    expect(room.published).toEqual([]);
    expect(session().state).toBe("disconnected");
  });

  it("publishes a muted mic when muted while connecting", async () => {
    const { joined, room } = await startJoin("a");
    await voiceSetMicMuted(true);
    expect(session().isMicMuted).toBe(true);
    room.resolveConnect();
    await joined;

    expect(room.published).toEqual([true]);
    expect(session()).toMatchObject({ state: "connected", isMicMuted: true });
  });

  it("publishes a closed mic for push-to-talk", async () => {
    settings({
      voicePtt: true,
      voicePttBind: { type: "key", code: 47, label: "V" },
    });
    const room = await join("a");

    expect(room.published).toEqual([true]);
    expect(session().pttEnabled).toBe(true);

    h.calls.pttDown();
    await flush();
    expect(room.localParticipant.isMicrophoneEnabled).toBe(true);
  });

  it("carries mute and deafen into the next room", async () => {
    await join("a");
    await voiceSetDeafened(true);
    const { joined, room } = await startJoin("b");
    const { publication } = room.addSpeaker("friend");
    room.resolveConnect();
    await joined;

    expect(room.published).toEqual([true]);
    expect(publication.setSubscribed).toHaveBeenCalledWith(false);
    expect(session()).toMatchObject({ isDeafened: true, isMicMuted: true });

    await voiceSetDeafened(false);
    expect(session()).toMatchObject({ isDeafened: false, isMicMuted: false });
  });

  it("starts the next call with an open mic", async () => {
    await join("a");
    await voiceSetMicMuted(true);
    await voiceDisconnect();
    const room = await join("b");

    expect(room.published).toEqual([false]);
    expect(session().isMicMuted).toBe(false);
  });

  it("plays people who were already talking", async () => {
    const { joined, room } = await startJoin("a");
    const { track } = room.addSpeaker("friend");
    room.emit("trackSubscribed", track, {}, { identity: "friend" });
    expect(track.attach).not.toHaveBeenCalled();
    room.resolveConnect();
    await joined;

    expect(track.attach).toHaveBeenCalledTimes(1);
  });

  it("returns to the live room when the next join fails", async () => {
    const first = await join("a");
    const { joined, room } = await startJoin("b");
    await voiceSetMicMuted(true);
    room.rejectConnect(new Error("timeout"));

    await expect(joined).rejects.toThrow("timeout");
    expect(first.disconnects).toBe(0);
    expect(first.localParticipant.isMicrophoneEnabled).toBe(false);
    expect(session()).toMatchObject({
      state: "connected",
      roomId: "a",
      isMicMuted: true,
    });
  });

  it("keeps connecting when the old room drops meanwhile", async () => {
    const dropped = vi.fn();
    const off = onVoiceDropped(dropped);
    const first = await join("a");
    const { joined, room } = await startJoin("b");
    first.drop();
    expect(session()).toMatchObject({ state: "connecting", roomId: "b" });
    room.resolveConnect();

    expect(await joined).toBe(true);
    expect(dropped).not.toHaveBeenCalled();
    off();
  });
});

describe("losing the room", () => {
  it("reports why and what to restore", async () => {
    const drops: VoiceDrop[] = [];
    const off = onVoiceDropped((drop) => drops.push(drop));
    const room = await join("a");
    await voiceSetMicMuted(true);
    room.drop();

    expect(session().state).toBe("disconnected");
    expect(drops).toEqual([
      {
        kind: "network",
        roomId: "a",
        roomName: "a",
        isRoomOwner: false,
        selfId: "me",
        intent: { micMuted: true, deafened: false },
      },
    ]);
    off();
  });
});

describe("devices during a call", () => {
  const HEADSET = { deviceId: "headset", label: "Headset (1234:abcd)" };
  const SYSTEM = { deviceId: "default", label: "Default" };

  it("shows a lost mic and opens it again when it returns", async () => {
    const room = await join("a");
    room.publication.track.lose();
    await vi.advanceTimersByTimeAsync(500);
    expect(session()).toMatchObject({ micIssue: "missing", isMicMuted: true });

    await plugDevices({ audioinput: [SYSTEM] });
    expect(session()).toMatchObject({ micIssue: "none", isMicMuted: false });
    expect(room.localParticipant.isMicrophoneEnabled).toBe(true);
  });

  it("does not call an ordinary mute a lost mic", async () => {
    const room = await join("a");
    await voiceSetMicMuted(true);
    room.publication.track.lose();
    await vi.advanceTimersByTimeAsync(500);

    expect(session().micIssue).toBe("none");
  });

  it("falls back and returns to the chosen device", async () => {
    voiceSaveDevice("audioinput", "headset");
    h.FakeRoom.devices = { audioinput: [SYSTEM, HEADSET], audiooutput: [] };
    const room = await join("a");

    await plugDevices({ audioinput: [SYSTEM] });
    expect(room.switched).toEqual([["audioinput", "default"]]);
    expect(h.toast.warning).toHaveBeenCalledTimes(1);
    expect(voiceGetSavedDevice("audioinput")).toBe("headset");

    await plugDevices({ audioinput: [SYSTEM, HEADSET] });
    expect(room.switched.at(-1)).toEqual(["audioinput", "headset"]);
    expect(h.toast.success).toHaveBeenCalledWith("voice.inputDeviceBack", {
      subject: "Headset",
    });
  });

  it("lets the system keep choosing the default speakers", async () => {
    const room = await join("a");
    const context = room.options.webAudioMix.audioContext;
    await voiceSwitchDevice("audiooutput", "headset");
    await voiceSwitchDevice("audiooutput", "default");

    expect(room.switched).toEqual([["audiooutput", "headset"]]);
    expect(context.sinks).toEqual([""]);
    expect(voiceGetSavedDevice("audiooutput")).toBe("");
  });
});

describe("hotkeys", () => {
  const MUTE = { type: "key" as const, code: 50, label: "M" };

  it("listens only during a call and toggles the mic", async () => {
    settings({ voiceMuteBind: MUTE });
    await flush();
    expect(h.api.voice.setHotkeys).not.toHaveBeenCalled();

    await join("a");
    expect(h.api.voice.setHotkeys).toHaveBeenLastCalledWith({
      mute: MUTE,
      deafen: null,
    });
    h.calls.hotkey("mute");
    await flush();
    expect(session().isMicMuted).toBe(true);

    await voiceDisconnect();
    expect(h.api.voice.setHotkeys).toHaveBeenLastCalledWith({
      mute: null,
      deafen: null,
    });
    h.calls.hotkey("mute");
    expect(session().isMicMuted).toBe(false);
  });
});
