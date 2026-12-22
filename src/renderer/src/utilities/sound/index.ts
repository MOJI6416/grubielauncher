import { getDefaultStore } from "jotai";
import { isRunningAtom, settingsAtom } from "@renderer/stores/atoms";
import type { SoundSet } from "@/types/Settings";
import { ignoreFailure } from "../ignoreFailure";
import { voiceGetSavedDevice } from "../voiceDevices";
import {
  GROUP_PREVIEW,
  SOUNDS,
  type SoundGroup,
  type SoundId,
} from "./catalog";
import {
  forgetGameSounds,
  hasGameSounds,
  preloadGroup,
  soundBuffer,
  soundSources,
} from "./library";
import { volumeGain } from "./mix";
import { playBuffer, wakeOutput, type PlayingSound } from "./output";
import {
  createSoundGate,
  isGroupEnabled,
  jitteredRate,
  nextVariant,
} from "./policy";

export type { SoundGroup, SoundId } from "./catalog";
export { SOUND_GROUPS } from "./catalog";
export { groupSetting } from "./policy";
export { hasGameSounds };

const STALE_CLICK_MS = 200;
const PREVIEW_GAP_MS = 260;

const allowed = createSoundGate();
const lastVariant = new Map<SoundId, number>();
let playedCount = 0;

interface StartOptions {
  volume?: number;
  set?: SoundSet;
  loop?: boolean;
  patient?: boolean;
}

function currentSettings() {
  return getDefaultStore().get(settingsAtom);
}

function sinkFor(id: SoundId): string {
  return SOUNDS[id].group === "voice" ? voiceGetSavedDevice("audiooutput") : "";
}

async function start(
  id: SoundId,
  { volume, set, loop, patient }: StartOptions = {},
): Promise<PlayingSound | null> {
  const askedAt = performance.now();
  const settings = currentSettings();
  const soundSet = set ?? settings.soundSet;
  const definition = SOUNDS[id];

  const sources = await soundSources(id, soundSet);
  const variant = nextVariant(sources.length, lastVariant.get(id));
  lastVariant.set(id, variant);
  const buffer = await soundBuffer(id, soundSet, sources[variant], variant);
  if (!buffer) return null;

  const late = performance.now() - askedAt > STALE_CLICK_MS;
  if (late && !patient && definition.group === "interface") return null;

  return await playBuffer(buffer, sinkFor(id), {
    gain: volumeGain(volume ?? settings.soundVolume),
    rate: jitteredRate(definition.jitter),
    loop,
  });
}

function moment() {
  return {
    now: performance.now(),
    gameRunning: getDefaultStore().get(isRunningAtom),
    focused: globalThis.document?.hasFocus() ?? true,
  };
}

export function playSound(id: SoundId, { urgent }: { urgent?: boolean } = {}) {
  if (!allowed(id, currentSettings(), { ...moment(), urgent })) return;
  playedCount += 1;
  void start(id).catch(ignoreFailure);
}

export function playSoundUnlessOther(id: SoundId, isDue = () => true) {
  const before = playedCount;
  setTimeout(() => {
    if (playedCount === before && isDue()) playSound(id);
  });
}

export function testSound(id: SoundId) {
  void start(id, { patient: true }).catch(ignoreFailure);
}

export function previewVolume(volume: number) {
  void start("message", { volume, patient: true }).catch(ignoreFailure);
}

let previewRun = 0;

export async function previewGroup(group: SoundGroup, set?: SoundSet) {
  previewRun += 1;
  const run = previewRun;
  for (const id of GROUP_PREVIEW[group]) {
    if (run !== previewRun) return;
    await start(id, { set, patient: true }).catch(ignoreFailure);
    await new Promise((resolve) => setTimeout(resolve, PREVIEW_GAP_MS));
  }
}

export function loopSound(id: SoundId): () => void {
  if (!isGroupEnabled(currentSettings(), SOUNDS[id].group)) return () => {};
  let stopped = false;
  let playing: PlayingSound | null = null;
  void start(id, { loop: true })
    .then((sound) => {
      if (stopped) sound?.stop();
      else playing = sound;
    })
    .catch(ignoreFailure);
  return () => {
    stopped = true;
    playing?.stop();
    playing = null;
  };
}

export function warmUpSounds() {
  const settings = currentSettings();
  if (!isGroupEnabled(settings, "interface")) return;
  void preloadGroup("interface", settings.soundSet).catch(ignoreFailure);
}

export function wakeSounds() {
  if (isGroupEnabled(currentSettings(), "interface")) wakeOutput();
}

export function refreshGameSounds() {
  forgetGameSounds();
  warmUpSounds();
}
