import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/types/Settings";
import {
  GROUP_PREVIEW,
  SOUND_GROUPS,
  SOUND_IDS,
  SOUNDS,
  availableVariants,
  gameSoundNames,
} from "./catalog";
import { controlSound, readControl, type ControlFacts } from "./controls";
import {
  SOUND_RATE,
  decibels,
  finishSound,
  firstAudibleFrame,
  limited,
  limiterCurve,
  loudnessOf,
  peakOf,
  volumeGain,
} from "./mix";
import { createSoundGate, jitteredRate, nextVariant } from "./policy";

const OWN_FOLDER = join(__dirname, "../../assets/sounds");
const GAME_NAME = /^[a-z0-9_]+(\/[a-z0-9_]+)+$/;

function tone(seconds: number, amplitude: number, lead = 0): Float32Array {
  const samples = new Float32Array(Math.round((seconds + lead) * SOUND_RATE));
  const start = Math.round(lead * SOUND_RATE);
  for (let index = start; index < samples.length; index += 1) {
    samples[index] =
      amplitude * Math.sin((2 * Math.PI * 997 * (index - start)) / SOUND_RATE);
  }
  return samples;
}

describe("sound catalog", () => {
  it("has an own recording for every sound and no spare files", () => {
    const used = new Set(SOUND_IDS.flatMap((id) => SOUNDS[id].own));
    for (const name of used) {
      expect(existsSync(join(OWN_FOLDER, `${name}.ogg`)), name).toBe(true);
    }
    const files = readdirSync(OWN_FOLDER).map((file) =>
      file.replace(/\.ogg$/, ""),
    );
    expect(files.filter((file) => !used.has(file))).toEqual([]);
  });

  it("asks the game only for names the launcher accepts", () => {
    for (const group of SOUND_GROUPS) {
      const names = gameSoundNames(group);
      expect(names.length).toBeLessThanOrEqual(200);
      expect(names.filter((name) => !GAME_NAME.test(name))).toEqual([]);
    }
  });

  it("previews a group only with its own sounds", () => {
    for (const group of SOUND_GROUPS) {
      for (const id of GROUP_PREVIEW[group]) {
        expect(SOUNDS[id].group).toBe(group);
      }
    }
  });

  it("falls back to an older name and then to nothing", () => {
    const old = availableVariants(
      SOUNDS.open,
      (name) => name === "random/chestopen",
    );
    expect(old?.[0][0].sound).toBe("random/chestopen");
    expect(availableVariants(SOUNDS.open, () => false)).toBeNull();
  });

  it("keeps only variants whose every layer exists", () => {
    const variants = availableVariants(
      SOUNDS.launch,
      (name) => name !== "block/end_portal/eyeplace2",
    );
    expect(variants).toHaveLength(2);
  });
});

describe("sound mixing", () => {
  it("measures a full-scale sine near the reference loudness", () => {
    expect(loudnessOf([tone(1, 1)])).toBeCloseTo(-3, 0);
    expect(loudnessOf([tone(1, 1), tone(1, 1)])).toBeCloseTo(0, 0);
  });

  it("brings quiet and loud sources to one level", () => {
    for (const amplitude of [0.02, 0.9]) {
      const done = finishSound([tone(0.6, amplitude), tone(0.6, amplitude)], {
        level: -24,
      });
      expect(loudnessOf(done!)).toBeCloseTo(-24, 0);
    }
  });

  it("never lets a short click clip", () => {
    const click = new Float32Array(SOUND_RATE / 10);
    click[10] = 0.5;
    const done = finishSound([click, click], { level: -10 });
    expect(peakOf(done!)).toBeLessThanOrEqual(decibels(-1) + 1e-6);
  });

  it("finds where the sound starts and cuts the silent tail", () => {
    const late = tone(0.2, 0.5, 0.065);
    expect(firstAudibleFrame([late]) / SOUND_RATE).toBeCloseTo(0.065, 2);
    const padded = new Float32Array(SOUND_RATE);
    padded.set(tone(0.2, 0.5));
    const done = finishSound([padded], { level: -24 });
    expect(done![0].length / SOUND_RATE).toBeLessThan(0.22);
    expect(done![0].at(-1)).toBeCloseTo(0, 5);
  });

  it("folds a loop into its exact length", () => {
    const done = finishSound([tone(1.3, 0.4)], {
      level: -20,
      loopFrames: SOUND_RATE,
    });
    expect(done![0]).toHaveLength(SOUND_RATE);
  });

  it("skips silence", () => {
    expect(finishSound([new Float32Array(100)], { level: -20 })).toBeNull();
  });

  it("raises volume smoothly and limits only the loud part", () => {
    expect(volumeGain(0)).toBe(0);
    expect(volumeGain(40)).toBeCloseTo(decibels(-4.9), 1);
    expect(volumeGain(100)).toBeGreaterThan(volumeGain(80));
    expect(limited(0.5)).toBe(0.5);
    expect(limited(-3)).toBeGreaterThanOrEqual(-0.98);
    const curve = limiterCurve(9);
    expect(curve[4]).toBe(0);
  });
});

describe("sound policy", () => {
  const moment = { now: 10_000, gameRunning: false, focused: true };

  it("follows the master switch, the volume and the group switches", () => {
    const off = { ...DEFAULT_SETTINGS, sounds: false };
    const silent = { ...DEFAULT_SETTINGS, soundVolume: 0 };
    const quiet = { ...DEFAULT_SETTINGS, soundInterface: false };
    expect(createSoundGate()("tap", off, moment)).toBe(false);
    expect(createSoundGate()("tap", silent, moment)).toBe(false);
    expect(createSoundGate()("tap", quiet, moment)).toBe(false);
    expect(createSoundGate()("message", quiet, moment)).toBe(true);
  });

  it("does not repeat a sound during its cooldown", () => {
    const allowed = createSoundGate();
    expect(allowed("message", DEFAULT_SETTINGS, moment)).toBe(true);
    const soon = { ...moment, now: moment.now + 300 };
    expect(allowed("message", DEFAULT_SETTINGS, soon)).toBe(false);
    const later = { ...moment, now: moment.now + 1500 };
    expect(allowed("message", DEFAULT_SETTINGS, later)).toBe(true);
  });

  it("stays out of the game except for people and crashes", () => {
    const inGame = { ...moment, gameRunning: true, focused: false };
    expect(createSoundGate()("install-done", DEFAULT_SETTINGS, inGame)).toBe(
      false,
    );
    expect(createSoundGate()("message", DEFAULT_SETTINGS, inGame)).toBe(true);
    expect(createSoundGate()("crash", DEFAULT_SETTINGS, inGame)).toBe(true);
  });

  it("drops a small toast sound after a big one and in the background", () => {
    const allowed = createSoundGate();
    expect(allowed("install-done", DEFAULT_SETTINGS, moment)).toBe(true);
    const next = { ...moment, now: moment.now + 200 };
    expect(allowed("success", DEFAULT_SETTINGS, next)).toBe(false);
    expect(allowed("error", DEFAULT_SETTINGS, next)).toBe(true);

    const away = { ...moment, focused: false };
    expect(createSoundGate()("warning", DEFAULT_SETTINGS, away)).toBe(false);
    const urgent = { ...away, urgent: true };
    expect(createSoundGate()("warning", DEFAULT_SETTINGS, urgent)).toBe(true);
  });

  it("never plays the same variant twice in a row", () => {
    let previous = nextVariant(4, undefined);
    for (let turn = 0; turn < 200; turn += 1) {
      const next = nextVariant(4, previous);
      expect(next).not.toBe(previous);
      expect(next).toBeLessThan(4);
      previous = next;
    }
    expect(nextVariant(1, 0)).toBe(0);
  });

  it("keeps pitched sounds in tune", () => {
    expect(jitteredRate(undefined)).toBe(1);
    expect(jitteredRate(0.03, () => 1)).toBeCloseTo(1.03);
  });
});

describe("control sounds", () => {
  function facts(attributes: Record<string, string>): ControlFacts {
    return readControl({
      getAttribute: (name: string) => attributes[name] ?? null,
      hasAttribute: (name: string) => name in attributes,
    } as unknown as Element);
  }

  it("answers by what the control does", () => {
    const button = { "data-slot": "button" };
    expect(controlSound(facts({ ...button, "data-variant": "default" }))).toBe(
      "press",
    );
    expect(controlSound(facts({ ...button, "data-variant": "ghost" }))).toBe(
      "tap",
    );
    expect(
      controlSound(facts({ role: "switch", "aria-checked": "false" })),
    ).toBe("toggle-on");
    expect(
      controlSound(facts({ role: "switch", "aria-checked": "true" })),
    ).toBe("toggle-off");
    expect(controlSound(facts({ "data-nav-row": "" }))).toBe("nav");
  });

  it("keeps quiet when nothing changes", () => {
    expect(
      controlSound(facts({ role: "tab", "aria-selected": "true" })),
    ).toBeNull();
    expect(
      controlSound(facts({ "data-nav-row": "", "aria-current": "page" })),
    ).toBeNull();
    expect(controlSound(facts({ "aria-disabled": "true" }))).toBeNull();
    expect(controlSound(facts({ "data-sound": "none" }))).toBeNull();
    expect(controlSound(facts({ "aria-haspopup": "menu" }))).toBeNull();
    expect(controlSound(facts({ "data-slot": "dialog-close" }))).toBeNull();
  });
});
