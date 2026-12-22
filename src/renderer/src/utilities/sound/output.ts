import { ignoreFailure } from "../ignoreFailure";
import { LIMITER_RANGE, limiterCurve } from "./mix";

const IDLE_MS = 12_000;
const RELEASE_SECONDS = 0.06;

type SinkContext = AudioContext & {
  setSinkId?: (id: string) => Promise<void>;
};

export interface PlayingSound {
  stop: () => void;
}

export interface PlayOptions {
  gain: number;
  rate?: number;
  loop?: boolean;
}

interface Output {
  context: AudioContext;
  input: AudioNode;
  ready: Promise<void>;
  playing: number;
  idleTimer: ReturnType<typeof setTimeout> | null;
}

const outputs = new Map<string, Output>();

function createOutput(sinkId: string): Output {
  const context: SinkContext = new AudioContext({ latencyHint: "interactive" });
  const input = context.createGain();
  input.gain.value = 1 / LIMITER_RANGE;
  const limiter = context.createWaveShaper();
  limiter.curve = limiterCurve();
  limiter.oversample = "2x";
  input.connect(limiter).connect(context.destination);

  const ready =
    sinkId && context.setSinkId
      ? context.setSinkId(sinkId).catch(ignoreFailure)
      : Promise.resolve();
  return { context, input, ready, playing: 0, idleTimer: null };
}

function outputFor(sinkId: string): Output {
  const known = outputs.get(sinkId);
  if (known && known.context.state !== "closed") return known;
  const created = createOutput(sinkId);
  outputs.set(sinkId, created);
  return created;
}

function rest(output: Output) {
  if (output.idleTimer) clearTimeout(output.idleTimer);
  output.idleTimer = setTimeout(() => {
    output.idleTimer = null;
    if (output.playing > 0 || output.context.state !== "running") return;
    void output.context.suspend().catch(ignoreFailure);
  }, IDLE_MS);
}

async function wake(output: Output) {
  rest(output);
  await output.ready;
  if (output.context.state !== "running") await output.context.resume();
}

export function wakeOutput(sinkId = "") {
  void wake(outputFor(sinkId)).catch(ignoreFailure);
}

export async function playBuffer(
  buffer: AudioBuffer,
  sinkId: string,
  { gain, rate = 1, loop = false }: PlayOptions,
): Promise<PlayingSound> {
  const output = outputFor(sinkId);
  await wake(output);

  const { context } = output;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  source.loop = loop;

  const volume = context.createGain();
  volume.gain.value = gain;
  source.connect(volume).connect(output.input);

  output.playing += 1;
  source.onended = () => {
    output.playing -= 1;
    volume.disconnect();
    rest(output);
  };
  source.start();

  let stopped = false;
  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      const now = context.currentTime;
      volume.gain.setValueAtTime(gain, now);
      volume.gain.linearRampToValueAtTime(0, now + RELEASE_SECONDS);
      source.stop(now + RELEASE_SECONDS);
    },
  };
}
