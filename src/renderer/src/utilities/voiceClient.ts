import { getDefaultStore } from "jotai";
import { toast } from "@renderer/utilities/toast";
import type {
  ConnectionQuality,
  LocalAudioTrack,
  Participant,
  RemoteAudioTrack,
  RemoteTrack,
  RemoteTrackPublication,
  Room,
} from "livekit-client";
import i18n from "@renderer/i18n";
import { playSound } from "./sound";
import {
  type VoiceDeviceKind,
  voiceGetSavedDevice,
  voiceSaveDevice,
} from "./voiceDevices";
import { countFeature } from "@renderer/features/usage/usage";

export { voiceGetSavedDevice };
import { settingsAtom, voiceSessionAtom } from "@renderer/stores/atoms";
import { voiceLocalLevelAtom } from "@renderer/features/voice/state";
import {
  clampParticipantVolume,
  DEFAULT_PARTICIPANT_VOLUME,
  levelBucket,
  splitParticipantVolume,
  volumePercent,
} from "@renderer/features/voice/participants";
import {
  micIssueFromError,
  voiceDropKind,
  type VoiceDropKind,
} from "@renderer/features/voice/errors";
import {
  cleanDeviceLabel,
  deviceChangeAction,
  isSystemDevice,
  outputSinkId,
} from "@renderer/features/voice/devices";
import {
  intentFlags,
  OPEN_VOICE_INTENT,
  shouldRetryMic,
  shouldTransmit,
  type VoiceIntent,
  withDeafened,
  withMicMuted,
} from "@renderer/features/voice/micIntent";
import {
  audioQualityWindow,
  captureSettingsSummary,
  type InboundAudioCounters,
  isDegradedAudio,
  readInboundAudio,
} from "@renderer/features/voice/callQuality";
import { voiceRoomKind } from "@renderer/features/voice/roomModel";
import {
  createSpeakingDetector,
  rmsDb,
} from "@renderer/features/voice/speaking";
import { levelFraction } from "@renderer/features/voice/noiseGate";
import { createBoostChain } from "@renderer/features/voice/boostLimiter";
import { uiJournal } from "./journal";
import { clampGateDb } from "@/shared/voiceGate";
import {
  sameProcessingConfig,
  type VoiceProcessingConfig,
  VoiceTrackProcessor,
} from "./voiceProcessing";
import {
  INITIAL_VOICE_SESSION,
  IVoiceSessionState,
  IVoiceTokenResponse,
  VoiceMicIssue,
  VoiceQuality,
} from "@/types/Voice";
import { ignoreFailure } from "./ignoreFailure";

const VOLUMES_STORAGE_KEY = "voice.volumes";
const LOCAL_MUTES_STORAGE_KEY = "voice.localMutes";
const LEVEL_SAMPLE_MS = 60;
const LEVEL_PROBE_FFT = 1024;
const PTT_RELEASE_DELAY_MS = 180;
const DEVICE_CHANGE_DEBOUNCE_MS = 500;
const MIC_LOSS_CHECK_MS = 400;
const QUALITY_SAMPLE_MS = 10_000;
const DEGRADED_LOG_COOLDOWN_MS = 60_000;

const api = window.api;
const store = getDefaultStore();

type LivekitModule = typeof import("livekit-client");
let livekit: LivekitModule | null = null;

async function loadLivekit(): Promise<LivekitModule> {
  if (!livekit) {
    livekit = await import("livekit-client");
  }
  return livekit;
}

const MAX_STORED_VOLUMES = 200;

interface PendingJoin {
  room: Room | null;
  playback: AudioContext | null;
  processing: CaptureProcessing | null;
  liveSession: IVoiceSessionState | null;
}

let room: Room | null = null;
let pendingJoin: PendingJoin | null = null;
let playbackContext: AudioContext | null = null;
let intent: VoiceIntent = OPEN_VOICE_INTENT;
let isMicReady = false;
let pttEnabled = false;
let pttPressed = false;
let levelTimer: ReturnType<typeof setInterval> | null = null;
const audioElements = new Map<string, HTMLAudioElement[]>();
const audioTracks = new Map<string, RemoteAudioTrack[]>();
const volumes = new Map<string, number>(loadVolumes());
const localMutes = new Set<string>(loadLocalMutes());
let blockedIdentities: ReadonlySet<string> = new Set();
const qualities = new Map<string, VoiceQuality>();
const boostGains = new WeakMap<RemoteAudioTrack, GainNode>();
const inboundCounters = new WeakMap<RemoteAudioTrack, InboundAudioCounters>();
const degradedLoggedAt = new Map<string, number>();
let qualityTimer: ReturnType<typeof setInterval> | null = null;
let callStartedAt = 0;
let qualityWindows = 0;
let degradedWindows = 0;

function canTransmitByPtt(): boolean {
  const session = liveSession();
  return isInCall() && pttEnabled && !session.isMicMuted && !session.isDeafened;
}

function wantsOpenMic(): boolean {
  return shouldTransmit(liveSession(), {
    enabled: pttEnabled,
    pressed: pttPressed,
  });
}

let pttReleaseTimer: ReturnType<typeof setTimeout> | null = null;

function cancelPttRelease() {
  if (!pttReleaseTimer) return;
  clearTimeout(pttReleaseTimer);
  pttReleaseTimer = null;
}

api.voice.onPttDown(() => {
  const wasPressed = pttPressed;
  cancelPttRelease();
  pttPressed = true;
  if (!wasPressed && canTransmitByPtt()) playSound("voice-ptt-on");
  if (isInCall()) setLiveSession({ pttPressed: true });
  void applyMicState();
});

api.voice.onPttUp(() => {
  if (!pttPressed) return;
  if (canTransmitByPtt()) playSound("voice-ptt-off");

  cancelPttRelease();
  pttReleaseTimer = setTimeout(() => {
    pttReleaseTimer = null;
    pttPressed = false;
    if (isInCall()) setLiveSession({ pttPressed: false });
    void applyMicState();
  }, PTT_RELEASE_DELAY_MS);
});

api.voice.onHotkey((action) => {
  const session = getSession();
  if (action === "mute") void voiceSetMicMuted(!session.isMicMuted);
  else void voiceSetDeafened(!session.isDeafened);
});

store.sub(settingsAtom, () => {
  void syncPtt();
  void syncHotkeys();
  void syncVoiceProcessing();
  void syncCaptureProcessing();
});

type CaptureProcessing = {
  autoGainControl: boolean;
  echoCancellation: boolean;
};

let appliedProcessing: CaptureProcessing | null = null;

function captureProcessing(): CaptureProcessing {
  const settings = store.get(settingsAtom);
  return {
    autoGainControl: settings.voiceAutoGain,
    echoCancellation: settings.voiceEchoCancellation,
  };
}

async function syncCaptureProcessing() {
  if (!room || !livekit || !isInCall() || !appliedProcessing) return;

  const next = captureProcessing();
  if (
    next.autoGainControl === appliedProcessing.autoGainControl &&
    next.echoCancellation === appliedProcessing.echoCancellation
  ) {
    return;
  }

  appliedProcessing = next;
  const options = { ...room.options.audioCaptureDefaults, ...next };
  room.options.audioCaptureDefaults = options;

  const track = room.localParticipant.getTrackPublication(
    livekit.Track.Source.Microphone,
  )?.track as LocalAudioTrack | undefined;
  if (!track) return;

  try {
    await track.restartTrack(options);
    uiJournal.info("voice", "capture processing changed", { ...next });
  } catch (error) {
    console.error("[Voice] Failed to restart microphone:", error);
    uiJournal.warn("voice", "capture processing change failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function isInCall(): boolean {
  return !!room && getSession().state !== "disconnected";
}

let voiceProcessor: VoiceTrackProcessor | null = null;
let pttHookFailureReported = false;
let noiseSuppressionFailed = false;
let processingFailed = false;

function microphoneTrack(): LocalAudioTrack | undefined {
  if (!room || !livekit) return undefined;
  return room.localParticipant.getTrackPublication(
    livekit.Track.Source.Microphone,
  )?.track as LocalAudioTrack | undefined;
}

function desiredProcessing(): VoiceProcessingConfig | null {
  const settings = store.get(settingsAtom);
  const denoise = settings.voiceNoiseSuppression && !noiseSuppressionFailed;
  const gateDb = settings.voiceGate
    ? clampGateDb(settings.voiceGateThreshold)
    : null;
  return denoise || gateDb !== null ? { denoise, gateDb } : null;
}

function handleDenoiseFailure(reason: string) {
  if (noiseSuppressionFailed) return;
  noiseSuppressionFailed = true;
  console.error("[Voice] Noise suppression disabled:", reason);
  uiJournal.warn("voice", "noise suppression failed", { reason });
  toast.error(i18n.t("voice.noiseSuppressionFailed"), {
    description: i18n.t("voice.noiseSuppressionFailedHint"),
  });
  void syncVoiceProcessing();
}

async function handleProcessingFailure(reason: string) {
  if (processingFailed) return;
  processingFailed = true;

  const hadProcessor = voiceProcessor !== null;
  voiceProcessor = null;
  setLiveSession({ isNoiseSuppressionActive: false });
  if (hadProcessor) {
    await microphoneTrack()?.stopProcessor().catch(ignoreFailure);
  }
  await applyMicState();

  console.error("[Voice] Microphone processing disabled:", reason);
  uiJournal.warn("voice", "processing failed", { reason });
  toast.error(i18n.t("voice.processingFailed"), {
    description: i18n.t("voice.processingFailedHint"),
  });
}

async function syncVoiceProcessing() {
  if (!room || !livekit || !isInCall()) return;

  const settings = store.get(settingsAtom);
  if (!settings.voiceNoiseSuppression) noiseSuppressionFailed = false;
  if (!settings.voiceNoiseSuppression && !settings.voiceGate) {
    processingFailed = false;
  }
  if (processingFailed) return;

  const track = microphoneTrack();
  if (!track) return;
  const config = desiredProcessing();

  try {
    if (!config) {
      if (!voiceProcessor) return;
      voiceProcessor = null;
      await track.stopProcessor();
      setLiveSession({ isNoiseSuppressionActive: false });
      return;
    }

    if (voiceProcessor) {
      if (!sameProcessingConfig(voiceProcessor.currentConfig, config)) {
        voiceProcessor.configure(config);
        uiJournal.info("voice", "processing changed", { ...config });
      }
      setLiveSession({ isNoiseSuppressionActive: config.denoise });
      return;
    }

    const processor = new VoiceTrackProcessor(config, {
      onDenoiseFailed: handleDenoiseFailure,
      onFailed: (reason) => void handleProcessingFailure(reason),
    });
    voiceProcessor = processor;
    await track.setProcessor(processor);
    setLiveSession({ isNoiseSuppressionActive: config.denoise });
    uiJournal.info("voice", "processing on", { ...config });
  } catch (error) {
    console.error("[Voice] Failed to apply microphone processing:", error);
    await handleProcessingFailure(
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function syncPtt() {
  const settings = store.get(settingsAtom);
  const bind = settings.voicePttBind;
  pttEnabled = Boolean(settings.voicePtt && bind);

  if (!isInCall()) return;

  if (pttEnabled && bind) {
    const hookReady = await api.voice
      .setPtt({ type: bind.type, code: bind.code })
      .catch(ignoreFailure);

    if (!hookReady) {
      pttEnabled = false;
      pttPressed = false;
      await api.voice.setPtt(null).catch(ignoreFailure);

      if (!pttHookFailureReported) {
        pttHookFailureReported = true;
        toast.error(i18n.t("voice.pttUnavailable"), {
          description: i18n.t("voice.pttUnavailableHint"),
        });
      }
    } else {
      pttHookFailureReported = false;
    }
  } else {
    pttPressed = false;
    await api.voice.setPtt(null).catch(ignoreFailure);
  }

  if (!isInCall()) return;
  setLiveSession({
    pttEnabled,
    pttPressed,
    pttBindLabel: pttEnabled ? (bind?.label ?? "") : "",
  });

  await applyMicState();
}

let appliedHotkeys = "";
let hotkeyFailureReported = false;

async function syncHotkeys() {
  if (!isInCall()) return;

  const settings = store.get(settingsAtom);
  const hotkeys = {
    mute: settings.voiceMuteBind,
    deafen: settings.voiceDeafenBind,
  };
  const key = JSON.stringify(hotkeys);
  if (key === appliedHotkeys) return;
  appliedHotkeys = key;

  const ready = await api.voice.setHotkeys(hotkeys).catch(ignoreFailure);
  if (ready) {
    hotkeyFailureReported = false;
    return;
  }

  appliedHotkeys = "";
  if (hotkeyFailureReported) return;
  hotkeyFailureReported = true;
  toast.error(i18n.t("voice.hotkeysUnavailable"), {
    description: i18n.t("settings.voicePttCaptureUnavailable"),
  });
}

function clearHotkeys() {
  if (!appliedHotkeys) return;
  appliedHotkeys = "";
  void api.voice.setHotkeys({ mute: null, deafen: null }).catch(ignoreFailure);
}

async function applyMicState() {
  const target = room;
  if (!target) return;
  if (!isMicReady) {
    syncParticipants();
    return;
  }

  const shouldEnable = wantsOpenMic();

  try {
    await target.localParticipant.setMicrophoneEnabled(shouldEnable);
    if (room !== target) return;
    if (shouldEnable && liveSession().micIssue !== "none") {
      applyIntentFlags("none");
    }
  } catch (error) {
    console.error("[Voice] Failed to apply microphone state:", error);

    if (room !== target) return;
    if (shouldEnable) applyIntentFlags(micIssueFromError(error));
  }

  syncParticipants();
}

async function publishMicrophone(target: Room) {
  const [track] = await target.localParticipant.createTracks({ audio: true });
  if (!track) return;
  if (room !== target) {
    track.stop();
    return;
  }

  try {
    if (!wantsOpenMic()) await track.mute();
    await target.localParticipant.publishTrack(track);
  } catch (error) {
    track.stop();
    throw error;
  }
}

function checkMicLoss(target: Room) {
  setTimeout(() => {
    if (room !== target || !wantsOpenMic() || !microphoneTrack()?.isMuted) {
      return;
    }
    uiJournal.warn("voice", "microphone lost");
    applyIntentFlags("missing");
    syncParticipants();
  }, MIC_LOSS_CHECK_MS);
}

function loadVolumes(): [string, number][] {
  try {
    const raw = localStorage.getItem(VOLUMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Object.entries(parsed).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === "number" && entry[1] >= 0 && entry[1] <= 2,
    );
  } catch {
    return [];
  }
}

function saveVolumes() {
  try {
    const entries = [...volumes].filter(
      ([, volume]) => volume !== DEFAULT_PARTICIPANT_VOLUME,
    );

    localStorage.setItem(
      VOLUMES_STORAGE_KEY,
      JSON.stringify(Object.fromEntries(entries.slice(-MAX_STORED_VOLUMES))),
    );
  } catch {
    return;
  }
}

function loadLocalMutes(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_MUTES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function saveLocalMutes() {
  try {
    localStorage.setItem(
      LOCAL_MUTES_STORAGE_KEY,
      JSON.stringify([...localMutes].slice(-MAX_STORED_VOLUMES)),
    );
  } catch {
    return;
  }
}

function getSession(): IVoiceSessionState {
  return store.get(voiceSessionAtom);
}

function setSession(update: Partial<IVoiceSessionState>) {
  store.set(voiceSessionAtom, { ...getSession(), ...update });
}

function liveSession(): IVoiceSessionState {
  return pendingJoin?.liveSession ?? getSession();
}

function setLiveSession(update: Partial<IVoiceSessionState>) {
  if (!pendingJoin) {
    setSession(update);
  } else if (pendingJoin.liveSession) {
    pendingJoin.liveSession = { ...pendingJoin.liveSession, ...update };
  }
}

function applyIntentFlags(micIssue: VoiceMicIssue) {
  setLiveSession({ micIssue, ...intentFlags(intent, micIssue) });
  if (pendingJoin) setSession(intentFlags(intent, "none"));
}

function getVolume(identity: string): number {
  return volumes.get(identity) ?? DEFAULT_PARTICIPANT_VOLUME;
}

function applyTrackBoost(track: RemoteAudioTrack, boost: number) {
  const existing = boostGains.get(track);

  if (boost <= 1) {
    if (!existing) return;
    boostGains.delete(track);
    track.setWebAudioPlugins([]);
    return;
  }

  if (existing) {
    existing.gain.setTargetAtTime(boost, existing.context.currentTime, 0.05);
    return;
  }

  if (!playbackContext || playbackContext.state === "closed") return;

  const chain = createBoostChain(playbackContext, boost);
  boostGains.set(track, chain.gain);
  track.setWebAudioPlugins(chain.nodes);
}

function applyTrackVolume(identity: string) {
  const silenced =
    intent.deafened ||
    localMutes.has(identity) ||
    blockedIdentities.has(identity);
  const { level, boost } = splitParticipantVolume(
    silenced ? 0 : getVolume(identity),
  );
  for (const track of audioTracks.get(identity) || []) {
    applyTrackBoost(track, boost);
    track.setVolume(level);
  }
}

function applyTrackSubscriptions() {
  if (!room || !livekit) return;

  const subscribed = !intent.deafened;
  const audioKind = livekit.Track.Kind.Audio;

  for (const participant of room.remoteParticipants.values()) {
    for (const publication of participant.trackPublications.values()) {
      if (publication.kind !== audioKind) continue;
      publication.setSubscribed(subscribed);
    }
  }
}

function readQuality(participant: Participant): VoiceQuality {
  return (
    qualities.get(participant.identity) ??
    (participant.connectionQuality as VoiceQuality | undefined) ??
    "unknown"
  );
}

interface LevelProbe {
  track: MediaStreamTrack;
  source: MediaStreamAudioSourceNode;
  analyser: AnalyserNode;
  samples: Float32Array<ArrayBuffer>;
}

const levelProbes = new Map<string, LevelProbe>();
const speakingStates = new Map<string, boolean>();
const speakingDetector = createSpeakingDetector();

function attachLevelProbe(identity: string, track: MediaStreamTrack) {
  if (levelProbes.get(identity)?.track === track) return;
  detachLevelProbe(identity);
  if (!playbackContext || playbackContext.state === "closed") return;

  const source = playbackContext.createMediaStreamSource(
    new MediaStream([track]),
  );
  const analyser = playbackContext.createAnalyser();
  analyser.fftSize = LEVEL_PROBE_FFT;
  source.connect(analyser);
  levelProbes.set(identity, {
    track,
    source,
    analyser,
    samples: new Float32Array(LEVEL_PROBE_FFT),
  });
}

function detachLevelProbe(identity: string) {
  const probe = levelProbes.get(identity);
  if (!probe) return;
  probe.source.disconnect();
  levelProbes.delete(identity);
  speakingStates.delete(identity);
  speakingDetector.forget(identity);
}

function detachAllLevelProbes() {
  for (const identity of [...levelProbes.keys()]) detachLevelProbe(identity);
  speakingDetector.clear();
}

function speakingOf(identity: string, fallback: boolean): boolean {
  return speakingStates.get(identity) ?? fallback;
}

function syncParticipants() {
  if (
    !room ||
    !livekit ||
    room.state === livekit.ConnectionState.Disconnected
  ) {
    setLiveSession({ participants: [], isTransmitting: false });
    return;
  }

  const local = room.localParticipant;

  setLiveSession({
    isTransmitting: local.isMicrophoneEnabled && !liveSession().isMicMuted,
    quality: readQuality(local),
    participants: [
      {
        identity: local.identity,
        name: local.name || local.identity,
        isLocal: true,
        isSpeaking: speakingOf(local.identity, local.isSpeaking),
        isMuted: !local.isMicrophoneEnabled,
        volume: DEFAULT_PARTICIPANT_VOLUME,
        isLocallyMuted: false,
        quality: readQuality(local),
      },
      ...[...room.remoteParticipants.values()].map((participant) => ({
        identity: participant.identity,
        name: participant.name || participant.identity,
        isLocal: false,
        isSpeaking: speakingOf(participant.identity, participant.isSpeaking),
        isMuted: !participant.isMicrophoneEnabled,
        volume: getVolume(participant.identity),
        isLocallyMuted:
          localMutes.has(participant.identity) ||
          blockedIdentities.has(participant.identity),
        isBlocked: blockedIdentities.has(participant.identity),
        quality: readQuality(participant),
      })),
    ],
  });
}

function removeAudioElements() {
  for (const elements of audioElements.values()) {
    for (const element of elements) element.remove();
  }
  audioElements.clear();
  audioTracks.clear();
}

function startLevelSampling() {
  stopLevelSampling();

  levelTimer = setInterval(() => {
    if (!room) return;

    const localIdentity = room.localParticipant.identity;
    const localTrack = microphoneTrack()?.mediaStreamTrack;
    if (localTrack) attachLevelProbe(localIdentity, localTrack);

    const now = performance.now();
    let changed = false;

    for (const [identity, probe] of levelProbes) {
      probe.analyser.getFloatTimeDomainData(probe.samples);
      const db = rmsDb(probe.samples);

      if (identity === localIdentity) {
        const next = levelBucket(levelFraction(db));
        if (store.get(voiceLocalLevelAtom) !== next) {
          store.set(voiceLocalLevelAtom, next);
        }
      }

      const speaking = speakingDetector.update(identity, db, now);
      if (speakingStates.get(identity) !== speaking) {
        speakingStates.set(identity, speaking);
        changed = true;
      }
    }

    if (changed) syncParticipants();
  }, LEVEL_SAMPLE_MS);
}

function stopLevelSampling() {
  if (levelTimer) clearInterval(levelTimer);
  levelTimer = null;
  if (store.get(voiceLocalLevelAtom) !== 0) store.set(voiceLocalLevelAtom, 0);
}

async function sampleCallQuality(target: Room) {
  for (const [identity, tracks] of [...audioTracks]) {
    for (const track of tracks) {
      const report = await track.receiver?.getStats().catch(ignoreFailure);
      if (room !== target) return;

      const next = report ? readInboundAudio(report) : null;
      if (!next) continue;

      const window = audioQualityWindow(
        inboundCounters.get(track) ?? null,
        next,
      );
      inboundCounters.set(track, next);
      if (!window) continue;

      qualityWindows += 1;
      if (!isDegradedAudio(window)) continue;
      degradedWindows += 1;

      const now = Date.now();
      if (
        now - (degradedLoggedAt.get(identity) ?? 0) <
        DEGRADED_LOG_COOLDOWN_MS
      ) {
        continue;
      }
      degradedLoggedAt.set(identity, now);
      uiJournal.warn("voice", "degraded incoming audio", {
        ...window,
        volumePct: volumePercent(getVolume(identity)),
      });
    }
  }
}

function startQualityTracking(target: Room) {
  stopQualityTracking();
  callStartedAt = Date.now();
  qualityTimer = setInterval(() => {
    void sampleCallQuality(target);
  }, QUALITY_SAMPLE_MS);
}

function stopQualityTracking() {
  if (qualityTimer) clearInterval(qualityTimer);
  qualityTimer = null;

  if (callStartedAt) {
    uiJournal.info("voice", "call ended", {
      durationSec: Math.round((Date.now() - callStartedAt) / 1000),
      qualityWindows,
      degradedWindows,
    });
  }

  callStartedAt = 0;
  qualityWindows = 0;
  degradedWindows = 0;
  degradedLoggedAt.clear();
}

function closePlaybackContext() {
  const context = playbackContext;
  playbackContext = null;
  if (context && context.state !== "closed") {
    void context.close().catch(ignoreFailure);
  }
}

function releaseRoomResources() {
  flushParticipantVolumes();
  isMicReady = false;
  fallbackKinds.clear();
  cancelPttRelease();
  pttPressed = false;
  void voiceProcessor?.destroy();
  voiceProcessor = null;
  noiseSuppressionFailed = false;
  processingFailed = false;
  qualities.clear();
  stopLevelSampling();
  stopQualityTracking();
  removeAudioElements();
  detachAllLevelProbes();
  closePlaybackContext();
  appliedProcessing = null;
}

function endVoiceRuntime() {
  releaseRoomResources();
  room = null;
  watchDevices(false);
  clearHotkeys();
  void api.voice.setPtt(null).catch(ignoreFailure);
  void api.voice.setSessionActive(false).catch(ignoreFailure);
}

function cleanup() {
  const previousState = liveSession().state;
  if (previousState === "connected" || previousState === "reconnecting") {
    playSound("voice-leave");
  }

  discardJoin(pendingJoin);
  pendingJoin = null;
  endVoiceRuntime();
  intent = OPEN_VOICE_INTENT;
  store.set(voiceSessionAtom, INITIAL_VOICE_SESSION);
}

export interface VoiceRoomInfo {
  roomId: string;
  roomName: string;
  isRoomOwner: boolean;
}

export interface VoiceDrop extends VoiceRoomInfo {
  kind: VoiceDropKind;
  selfId: string;
  intent: VoiceIntent;
}

const dropListeners = new Set<(drop: VoiceDrop) => void>();

export function onVoiceDropped(
  listener: (drop: VoiceDrop) => void,
): () => void {
  dropListeners.add(listener);
  return () => dropListeners.delete(listener);
}

function handleRoomLost(lost: Room, reason: number | undefined) {
  const kind = voiceDropKind(reason);
  uiJournal.info("voice", "disconnected", { reason: reason ?? -1, kind });

  if (pendingJoin) {
    pendingJoin.liveSession = null;
    endVoiceRuntime();
    return;
  }

  const { roomId, roomName, isRoomOwner } = getSession();
  const drop: VoiceDrop = {
    kind,
    roomId,
    roomName,
    isRoomOwner,
    selfId: lost.localParticipant.identity,
    intent,
  };
  cleanup();
  for (const listener of dropListeners) listener(drop);
}

function beginJoin(info: VoiceRoomInfo & { intent?: VoiceIntent }) {
  const join: PendingJoin = {
    room: null,
    playback: null,
    processing: null,
    liveSession: room ? liveSession() : null,
  };
  discardJoin(pendingJoin);
  pendingJoin = join;
  if (info.intent) intent = info.intent;

  store.set(voiceSessionAtom, {
    ...INITIAL_VOICE_SESSION,
    ...intentFlags(intent, "none"),
    state: "connecting",
    roomId: info.roomId,
    roomName: info.roomName,
    isRoomOwner: info.isRoomOwner,
  });
  return join;
}

function discardJoin(join: PendingJoin | null) {
  if (!join) return;
  void join.room?.disconnect().catch(ignoreFailure);
  if (join.playback && join.playback.state !== "closed") {
    void join.playback.close().catch(ignoreFailure);
  }
}

function failJoin(join: PendingJoin) {
  discardJoin(join);
  pendingJoin = null;

  if (room && join.liveSession) {
    store.set(voiceSessionAtom, {
      ...join.liveSession,
      ...intentFlags(intent, join.liveSession.micIssue),
    });
    syncParticipants();
    return;
  }

  intent = OPEN_VOICE_INTENT;
  store.set(voiceSessionAtom, INITIAL_VOICE_SESSION);
}

function attachRemoteTrack(
  track: RemoteTrack,
  publication: RemoteTrackPublication,
  participant: Participant,
) {
  if (!livekit || track.kind !== livekit.Track.Kind.Audio) return;
  if (intent.deafened) {
    publication.setSubscribed(false);
    return;
  }

  const audioTrack = track as RemoteAudioTrack;
  const existingTracks = audioTracks.get(participant.identity) || [];
  if (existingTracks.includes(audioTrack)) return;

  const element = track.attach();
  document.body.appendChild(element);
  const existing = audioElements.get(participant.identity) || [];
  audioElements.set(participant.identity, [...existing, element]);
  audioTracks.set(participant.identity, [...existingTracks, audioTrack]);
  applyTrackVolume(participant.identity);
  attachLevelProbe(participant.identity, audioTrack.mediaStreamTrack);
}

function attachPresentTracks(target: Room) {
  for (const participant of target.remoteParticipants.values()) {
    for (const publication of participant.trackPublications.values()) {
      const { track } = publication;
      if (track) attachRemoteTrack(track, publication, participant);
    }
  }
}

export async function voiceConnect(
  grant: IVoiceTokenResponse,
  info: VoiceRoomInfo & { intent?: VoiceIntent },
): Promise<boolean> {
  if (!grant?.token || !grant?.url) {
    throw new Error("no_token");
  }
  if (!info.roomId.startsWith("dm_")) countFeature("voice.group");

  const join = beginJoin(info);
  let nextRoom: Room;
  try {
    const lk = await loadLivekit();
    if (pendingJoin !== join) return false;

    nextRoom = openRoom(lk, join);
    await nextRoom.connect(grant.url, grant.token);
  } catch (error) {
    if (pendingJoin !== join) return false;
    failJoin(join);
    throw error;
  }

  if (pendingJoin !== join) return false;
  return enterRoom(nextRoom, join, info.roomId);
}

function openRoom(lk: LivekitModule, join: PendingJoin): Room {
  const { RoomEvent, Track } = lk;
  const inputDeviceId = voiceGetSavedDevice("audioinput");
  const nextPlayback = new AudioContext({ latencyHint: "interactive" });
  join.playback = nextPlayback;
  join.processing = captureProcessing();
  const nextRoom = new lk.Room({
    webAudioMix: { audioContext: nextPlayback },
    audioCaptureDefaults: {
      ...(inputDeviceId ? { deviceId: { ideal: inputDeviceId } } : {}),
      ...join.processing,
    },
  });
  join.room = nextRoom;

  nextRoom
    .on(
      RoomEvent.TrackSubscribed,
      (track: RemoteTrack, publication, participant) => {
        if (room !== nextRoom) return;
        attachRemoteTrack(track, publication, participant);
      },
    )
    .on(
      RoomEvent.TrackUnsubscribed,
      (track: RemoteTrack, _pub, participant) => {
        const detached = track.detach();
        detached.forEach((element) => element.remove());
        const remaining = (
          audioElements.get(participant.identity) || []
        ).filter((element) => !detached.includes(element));
        if (remaining.length > 0) {
          audioElements.set(participant.identity, remaining);
        } else {
          audioElements.delete(participant.identity);
        }

        const remainingTracks = (
          audioTracks.get(participant.identity) || []
        ).filter((candidate) => candidate !== track);
        if (remainingTracks.length > 0) {
          audioTracks.set(participant.identity, remainingTracks);
        } else {
          audioTracks.delete(participant.identity);
          detachLevelProbe(participant.identity);
        }
      },
    )
    .on(RoomEvent.ParticipantConnected, () => {
      if (room !== nextRoom) return;
      syncParticipants();
      if (!intent.deafened) playSound("voice-join");
    })
    .on(RoomEvent.ParticipantDisconnected, (participant) => {
      if (room !== nextRoom) return;
      qualities.delete(participant.identity);
      syncParticipants();
      if (!intent.deafened) playSound("voice-leave");
    })
    .on(
      RoomEvent.ConnectionQualityChanged,
      (quality: ConnectionQuality, participant: Participant) => {
        if (room !== nextRoom) return;
        qualities.set(participant.identity, quality as VoiceQuality);
        syncParticipants();
      },
    )
    .on(RoomEvent.ActiveSpeakersChanged, () => {
      if (room !== nextRoom) return;
      syncParticipants();
    })
    .on(RoomEvent.TrackMuted, (publication, participant) => {
      if (room !== nextRoom) return;
      if (
        participant === nextRoom.localParticipant &&
        publication.source === Track.Source.Microphone
      ) {
        checkMicLoss(nextRoom);
      }
      syncParticipants();
    })
    .on(RoomEvent.TrackUnmuted, () => {
      if (room !== nextRoom) return;
      syncParticipants();
    })
    .on(RoomEvent.LocalTrackPublished, () => {
      if (room !== nextRoom) return;
      syncParticipants();
      void syncVoiceProcessing();
    })
    .on(RoomEvent.MediaDevicesError, (error: Error) => {
      if (room !== nextRoom) return;
      applyIntentFlags(micIssueFromError(error));
    })
    .on(RoomEvent.Reconnecting, () => {
      if (room !== nextRoom) return;
      setLiveSession({ state: "reconnecting" });
    })
    .on(RoomEvent.Reconnected, () => {
      if (room !== nextRoom) return;
      setLiveSession({ state: "connected" });
      syncParticipants();
      void applyMicState();
      void syncVoiceProcessing();
    })
    .on(RoomEvent.Disconnected, (reason) => {
      if (room !== nextRoom) return;
      handleRoomLost(nextRoom, reason);
    });

  return nextRoom;
}

async function enterRoom(
  nextRoom: Room,
  join: PendingJoin,
  roomId: string,
): Promise<boolean> {
  const previousRoom = room;
  pendingJoin = null;
  room = nextRoom;
  if (previousRoom) releaseRoomResources();
  playbackContext = join.playback;
  appliedProcessing = join.processing;
  attachPresentTracks(nextRoom);
  if (previousRoom) await previousRoom.disconnect().catch(ignoreFailure);
  if (room !== nextRoom) return false;

  const settings = store.get(settingsAtom);
  pttEnabled = Boolean(settings.voicePtt && settings.voicePttBind);

  let micIssue: VoiceMicIssue = "none";
  try {
    await publishMicrophone(nextRoom);
  } catch (error) {
    micIssue = micIssueFromError(error);
    console.error("[Voice] Failed to enable microphone:", error);
  }
  if (room !== nextRoom) return false;
  isMicReady = true;
  applyIntentFlags(micIssue);
  if (micIssue === "none") await applyMicState();

  await applySavedDevices(nextRoom);
  if (room !== nextRoom) return false;
  setLiveSession({ state: "connected", connectedAt: Date.now() });
  playSound("voice-join");
  void api.voice.setSessionActive(true).catch(ignoreFailure);
  startLevelSampling();
  startQualityTracking(nextRoom);
  watchDevices(true);

  const micTrack = microphoneTrack();
  uiJournal.info("voice", "connected", {
    room: voiceRoomKind(roomId),
    participants: nextRoom.remoteParticipants.size + 1,
    micIssue,
    capture: captureSettingsSummary(
      micTrack?.mediaStreamTrack.getSettings() as
        | Record<string, unknown>
        | undefined,
    ),
    playbackSampleRate: join.playback?.sampleRate,
  });
  await syncPtt();
  await syncHotkeys();
  await syncVoiceProcessing();
  syncParticipants();
  return room === nextRoom;
}

export async function voiceDisconnect() {
  const current = room;
  cleanup();
  if (current) await current.disconnect().catch(ignoreFailure);
}

export async function voiceRetryMic() {
  if (!room) return;

  intent = { ...intent, micMuted: false };
  applyIntentFlags("none");
  await applyMicState();

  if (liveSession().micIssue === "none") {
    await syncVoiceProcessing();
  }
}

export async function voiceSetMicMuted(muted: boolean) {
  if (!room && !pendingJoin) return;
  const { isMicMuted, isDeafened } = getSession();
  if (!muted && isDeafened) {
    playSound("voice-undeafen");
  } else if (isMicMuted !== muted) {
    playSound(muted ? "voice-mute" : "voice-unmute");
  }
  await applyIntent(withMicMuted(intent, muted));
}

export async function voiceSetDeafened(deafened: boolean) {
  if (!room && !pendingJoin) return;
  if (getSession().isDeafened !== deafened) {
    playSound(deafened ? "voice-deafen" : "voice-undeafen");
  }
  await applyIntent(withDeafened(intent, deafened));
}

async function applyIntent(next: VoiceIntent) {
  const wasDeafened = intent.deafened;
  const opensMic = !next.micMuted && !next.deafened;
  intent = next;
  applyIntentFlags(opensMic ? "none" : liveSession().micIssue);

  if (next.deafened !== wasDeafened) {
    for (const identity of audioTracks.keys()) applyTrackVolume(identity);
    applyTrackSubscriptions();
  }

  await applyMicState();
}

let saveVolumesTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSaveVolumes() {
  if (saveVolumesTimer) clearTimeout(saveVolumesTimer);

  saveVolumesTimer = setTimeout(() => {
    saveVolumesTimer = null;
    saveVolumes();
  }, 300);
}

export function flushParticipantVolumes() {
  if (!saveVolumesTimer) return;

  clearTimeout(saveVolumesTimer);
  saveVolumesTimer = null;
  saveVolumes();
}

export function voiceSetParticipantVolume(identity: string, volume: number) {
  const clamped = clampParticipantVolume(volume);
  volumes.delete(identity);
  volumes.set(identity, clamped);
  scheduleSaveVolumes();
  applyTrackVolume(identity);
  syncParticipants();
}

export function voiceSetParticipantMuted(identity: string, muted: boolean) {
  if (muted) {
    localMutes.add(identity);
  } else {
    localMutes.delete(identity);
  }
  saveLocalMutes();
  applyTrackVolume(identity);
  syncParticipants();
}

export function voiceSetBlocked(identities: ReadonlySet<string>) {
  const changed = [...audioTracks.keys()].filter(
    (identity) => identities.has(identity) !== blockedIdentities.has(identity),
  );
  blockedIdentities = identities;
  for (const identity of changed) applyTrackVolume(identity);
  syncParticipants();
}

export type VoiceDeviceListing = {
  devices: MediaDeviceInfo[];
  error: unknown;
};

export async function voiceGetDevices(
  kind: "audioinput" | "audiooutput",
): Promise<VoiceDeviceListing> {
  try {
    const lk = await loadLivekit();
    return { devices: await lk.Room.getLocalDevices(kind, true), error: null };
  } catch (error) {
    console.error("[Voice] Failed to list devices:", error);
    return { devices: [], error };
  }
}

const fallbackKinds = new Set<VoiceDeviceKind>();

async function applyDevice(
  target: Room,
  kind: VoiceDeviceKind,
  deviceId: string,
) {
  if (kind === "audioinput") {
    const isSystem = isSystemDevice(deviceId);
    await target.switchActiveDevice(
      kind,
      isSystem ? "default" : deviceId,
      !isSystem,
    );
    return;
  }

  const sinkId = outputSinkId(deviceId);
  if (sinkId) {
    await target.switchActiveDevice(kind, sinkId);
    return;
  }

  target.options.audioOutput = { ...target.options.audioOutput, deviceId: "" };
  const context = playbackContext as
    | (AudioContext & { setSinkId?: (sinkId: string) => Promise<void> })
    | null;
  await context?.setSinkId?.("");
  await Promise.all(
    [...audioTracks.values()].flat().map((track) => track.setSinkId("")),
  );
}

async function listDevices(kind: VoiceDeviceKind): Promise<MediaDeviceInfo[]> {
  const devices = await livekit?.Room.getLocalDevices(kind, false).catch(
    ignoreFailure,
  );
  return (devices ?? []).filter((device) => device.deviceId);
}

async function applySavedDevices(target: Room) {
  for (const kind of ["audioinput", "audiooutput"] as const) {
    const savedId = voiceGetSavedDevice(kind);
    if (isSystemDevice(savedId)) continue;

    const devices = await listDevices(kind);
    if (room !== target) return;
    if (
      devices.length > 0 &&
      !devices.some((device) => device.deviceId === savedId)
    ) {
      fallbackKinds.add(kind);
      continue;
    }
    if (kind === "audiooutput") {
      await applyDevice(target, kind, savedId).catch(ignoreFailure);
    }
  }
}

export async function voiceSwitchDevice(
  kind: "audioinput" | "audiooutput",
  deviceId: string,
): Promise<{ ok: boolean; error: unknown }> {
  const target = room;
  if (target) {
    try {
      await applyDevice(target, kind, deviceId);
    } catch (error) {
      console.error("[Voice] Failed to switch device:", error);
      const previousId = fallbackKinds.has(kind)
        ? ""
        : voiceGetSavedDevice(kind);
      await applyDevice(target, kind, previousId).catch(ignoreFailure);
      return { ok: false, error };
    }
  }

  fallbackKinds.delete(kind);
  voiceSaveDevice(
    kind,
    kind === "audiooutput" ? outputSinkId(deviceId) : deviceId,
  );
  if (
    kind === "audioinput" &&
    shouldRetryMic(intent, liveSession().micIssue, 1)
  ) {
    void voiceRetryMic();
  }
  return { ok: true, error: null };
}

async function handleDeviceChange() {
  const target = room;
  if (!target) return;

  for (const kind of ["audioinput", "audiooutput"] as const) {
    const savedId = voiceGetSavedDevice(kind);
    const devices = await listDevices(kind);
    if (room !== target) return;

    const action = deviceChangeAction({
      savedId,
      availableIds: devices.map((device) => device.deviceId),
      isFallback: fallbackKinds.has(kind),
    });

    if (action === "restore") {
      await restoreDevice(target, kind, savedId, devices);
    } else if (action === "fallback") {
      fallbackKinds.add(kind);
      await applyDevice(target, kind, "").catch(ignoreFailure);
      if (devices.length > 0) warnDeviceGone(kind);
    } else if (
      kind === "audiooutput" &&
      (isSystemDevice(savedId) || fallbackKinds.has(kind))
    ) {
      await applyDevice(target, kind, "").catch(ignoreFailure);
    }
    if (room !== target) return;

    if (
      kind === "audioinput" &&
      shouldRetryMic(intent, liveSession().micIssue, devices.length)
    ) {
      await voiceRetryMic();
    }
  }
}

async function restoreDevice(
  target: Room,
  kind: VoiceDeviceKind,
  savedId: string,
  devices: MediaDeviceInfo[],
) {
  try {
    await applyDevice(target, kind, savedId);
  } catch (error) {
    console.error("[Voice] Failed to return to the saved device:", error);
    await applyDevice(target, kind, "").catch(ignoreFailure);
    return;
  }

  fallbackKinds.delete(kind);
  const device = devices.find((entry) => entry.deviceId === savedId);
  toast.success(
    i18n.t(
      kind === "audioinput"
        ? "voice.inputDeviceBack"
        : "voice.outputDeviceBack",
    ),
    { subject: cleanDeviceLabel(device?.label ?? "") },
  );
}

function warnDeviceGone(kind: VoiceDeviceKind) {
  toast.warning(
    i18n.t(
      kind === "audioinput"
        ? "voice.inputDeviceGone"
        : "voice.outputDeviceGone",
    ),
    {
      description: i18n.t(
        kind === "audioinput"
          ? "voice.inputDeviceGoneHint"
          : "voice.outputDeviceGoneHint",
      ),
    },
  );
}

let deviceChangeTimer: ReturnType<typeof setTimeout> | null = null;
let isWatchingDevices = false;

function onDeviceChange() {
  if (deviceChangeTimer) clearTimeout(deviceChangeTimer);
  deviceChangeTimer = setTimeout(() => {
    deviceChangeTimer = null;
    void handleDeviceChange();
  }, DEVICE_CHANGE_DEBOUNCE_MS);
}

function watchDevices(watch: boolean) {
  if (watch === isWatchingDevices) return;
  isWatchingDevices = watch;

  if (watch) {
    navigator.mediaDevices?.addEventListener?.("devicechange", onDeviceChange);
    return;
  }

  navigator.mediaDevices?.removeEventListener?.("devicechange", onDeviceChange);
  if (deviceChangeTimer) clearTimeout(deviceChangeTimer);
  deviceChangeTimer = null;
}
