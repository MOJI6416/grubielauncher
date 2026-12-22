import type { SoundSet } from "@/types/Settings";
import { ignoreFailure } from "../ignoreFailure";
import {
  SOUND_GROUPS,
  SOUND_IDS,
  SOUNDS,
  availableVariants,
  gameSoundNames,
  type SoundGroup,
  type SoundId,
  type SoundLayer,
  type SoundRecipe,
} from "./catalog";
import { SOUND_RATE, decibels, finishSound, firstAudibleFrame } from "./mix";

const LAYER_FADE_SECONDS = 0.008;

const OWN_FILES = import.meta.glob<string>("../../assets/sounds/*.ogg", {
  eager: true,
  query: "?no-inline",
  import: "default",
});

type GameFiles = Record<string, Uint8Array>;

export type SoundSource =
  | { kind: "own"; file: string }
  | { kind: "game"; recipe: SoundRecipe; files: GameFiles };

const gameFiles = new Map<SoundGroup, Promise<GameFiles>>();
const sources = new Map<string, Promise<SoundSource[]>>();
const buffers = new Map<string, Promise<AudioBuffer | null>>();

export function ownSoundUrl(name: string): string | undefined {
  return OWN_FILES[`../../assets/sounds/${name}.ogg`];
}

async function requestGameFiles(group: SoundGroup): Promise<GameFiles> {
  try {
    return await window.api.other.gameSounds(gameSoundNames(group));
  } catch {
    return {};
  }
}

function loadGameFiles(group: SoundGroup): Promise<GameFiles> {
  const known = gameFiles.get(group);
  if (known) return known;
  const loading = requestGameFiles(group);
  gameFiles.set(group, loading);
  return loading;
}

function ownSources(id: SoundId): SoundSource[] {
  return SOUNDS[id].own.map((file) => ({ kind: "own", file }));
}

async function findSources(id: SoundId, set: SoundSet): Promise<SoundSource[]> {
  if (set === "grubie") return ownSources(id);
  const files = await loadGameFiles(SOUNDS[id].group);
  const variants = availableVariants(SOUNDS[id], (name) => name in files);
  if (!variants) return ownSources(id);
  return variants.map((recipe) => ({ kind: "game", recipe, files }));
}

export function soundSources(id: SoundId, set: SoundSet): Promise<SoundSource[]> {
  const key = `${set}:${id}`;
  const known = sources.get(key);
  if (known) return known;
  const finding = findSources(id, set);
  sources.set(key, finding);
  return finding;
}

function channelsOf(buffer: AudioBuffer): Float32Array[] {
  return Array.from({ length: buffer.numberOfChannels }, (_, index) =>
    buffer.getChannelData(index),
  );
}

function decode(data: ArrayBuffer): Promise<AudioBuffer> {
  return new OfflineAudioContext(2, 1, SOUND_RATE).decodeAudioData(data);
}

function layerTiming(layer: SoundLayer, decoded: AudioBuffer) {
  const rate = layer.rate ?? 1;
  const offset =
    (layer.from ?? 0) + firstAudibleFrame(channelsOf(decoded)) / SOUND_RATE;
  const whole = Math.max(0, decoded.duration - offset) / rate;
  const length = Math.min(whole, layer.length ?? whole);
  return { rate, offset, length, at: layer.at ?? 0 };
}

async function renderRecipe(
  recipe: SoundRecipe,
  files: GameFiles,
): Promise<AudioBuffer> {
  const layers = await Promise.all(
    recipe.map(async (layer) => {
      const decoded = await decode(files[layer.sound].slice().buffer);
      return { layer, decoded, timing: layerTiming(layer, decoded) };
    }),
  );

  const seconds = Math.max(
    ...layers.map(({ timing }) => timing.at + timing.length),
  );
  const context = new OfflineAudioContext(
    2,
    Math.max(1, Math.ceil(seconds * SOUND_RATE)),
    SOUND_RATE,
  );

  for (const { layer, decoded, timing } of layers) {
    const { at, rate, offset, length } = timing;
    const source = context.createBufferSource();
    source.buffer = decoded;
    source.playbackRate.value = rate;

    const level = decibels(layer.gain ?? 0);
    const fade = Math.min(length, layer.fade ?? LAYER_FADE_SECONDS);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(level, at);
    envelope.gain.setValueAtTime(level, at + length - fade);
    envelope.gain.linearRampToValueAtTime(0, at + length);

    if (layer.lowpass) {
      const lowpass = context.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = layer.lowpass;
      source.connect(lowpass).connect(envelope);
    } else {
      source.connect(envelope);
    }
    envelope.connect(context.destination);
    source.start(at, offset);
    source.stop(at + length);
  }

  return context.startRendering();
}

async function readOwn(file: string): Promise<AudioBuffer | null> {
  const url = ownSoundUrl(file);
  if (!url) return null;
  const response = await fetch(url);
  return decode(await response.arrayBuffer());
}

function toStereo(channels: Float32Array[]): Float32Array[] {
  return channels.length === 1 ? [channels[0], channels[0]] : channels;
}

export function loopSeconds(id: SoundId, source: SoundSource): number | null {
  return SOUNDS[id].loop?.[source.kind] ?? null;
}

async function prepare(
  id: SoundId,
  source: SoundSource,
): Promise<AudioBuffer | null> {
  const raw =
    source.kind === "own"
      ? await readOwn(source.file)
      : await renderRecipe(source.recipe, source.files);
  if (!raw) return null;

  const loop = loopSeconds(id, source);
  const channels = finishSound(toStereo(channelsOf(raw)), {
    level: SOUNDS[id].level,
    loopFrames: loop ? Math.round(loop * SOUND_RATE) : undefined,
  });
  if (!channels) return null;

  const buffer = new AudioBuffer({
    numberOfChannels: channels.length,
    length: channels[0].length,
    sampleRate: SOUND_RATE,
  });
  channels.forEach((channel, index) =>
    buffer.copyToChannel(Float32Array.from(channel), index),
  );
  return buffer;
}

export function soundBuffer(
  id: SoundId,
  set: SoundSet,
  source: SoundSource,
  variant: number,
): Promise<AudioBuffer | null> {
  const key = `${set}:${id}:${variant}`;
  const known = buffers.get(key);
  if (known) return known;
  const preparing = prepare(id, source).catch((error) => {
    if (source.kind === "own") throw error;
    return prepare(id, ownSources(id)[0]);
  });
  buffers.set(key, preparing);
  return preparing;
}

export async function preloadGroup(group: SoundGroup, set: SoundSet) {
  for (const id of SOUND_IDS) {
    if (SOUNDS[id].group !== group) continue;
    const found = await soundSources(id, set);
    for (const [variant, source] of found.entries()) {
      await soundBuffer(id, set, source, variant).catch(ignoreFailure);
    }
  }
}

export function forgetGameSounds() {
  gameFiles.clear();
  for (const cache of [sources, buffers]) {
    for (const key of cache.keys()) {
      if (key.startsWith("minecraft:")) cache.delete(key);
    }
  }
}

export async function hasGameSounds(): Promise<boolean> {
  const groups = await Promise.all(SOUND_GROUPS.map(loadGameFiles));
  return groups.some((files) => Object.keys(files).length > 0);
}
