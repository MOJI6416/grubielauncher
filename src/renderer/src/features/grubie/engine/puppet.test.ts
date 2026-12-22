import { describe, expect, it } from "vitest";
import { CLIP_NAMES, clipOf, type ClipName } from "./clips";
import { CUE_EFFECTS } from "./effects";
import { FRAME, Puppet } from "./puppet";
import { REST, type Palm, type Pose } from "./pose";
import { drawPuppet } from "./rig";
import { GRUBIE_SHEET } from "./sheet";

const PROGRESS = [0, 0.5, 1];
const VIEW = { left: -48, right: 48, top: -74, bottom: 6 };

const SHOULDER = { l: [-7, -23], r: [7, -23] } as const;
const ARM_LENGTH = 17;
const PALM_MIDDLE: Record<Palm, readonly [number, number]> = {
  fist: [3, 5],
  none: [3, 5],
  open: [1, -5],
  point: [4, 0],
  under: [4, -2],
};

function reach(pose: Pose, side: "l" | "r"): number {
  const outward = side === "l" ? -1 : 1;
  const [handX, handY] = side === "l" ? pose.handL : pose.handR;
  const [middleX, middleY] = PALM_MIDDLE[side === "l" ? pose.palmL : pose.palmR];
  const wrist = GRUBIE_SHEET.rest[`fist-${side}`];
  return Math.hypot(
    wrist[0] + handX + middleX * outward - SHOULDER[side][0],
    wrist[1] + handY + middleY - SHOULDER[side][1],
  );
}

function frames(name: ClipName, progress: number) {
  const { length, pose } = clipOf(name);
  return Array.from({ length: Math.ceil(length / FRAME) }, (_, index) => ({
    ...REST,
    ...pose(index * FRAME, { progress }),
  }));
}

describe("grubie clips", () => {
  it.each(CLIP_NAMES)("%s only uses parts that exist in the atlas", (name) => {
    const missing = new Set<string>();
    for (const progress of PROGRESS) {
      for (const pose of frames(name, progress)) {
        for (const item of pose.items) {
          for (const part of [item.part, item.blink ?? item.part]) {
            if (!GRUBIE_SHEET.parts[part]) missing.add(part);
          }
        }
      }
    }
    for (const cue of clipOf(name).cues ?? []) {
      const particle = CUE_EFFECTS[cue.emit](cue.from, () => 0.5, 0);
      for (const part of particle.frames) {
        if (!GRUBIE_SHEET.parts[part]) missing.add(part);
      }
    }
    expect([...missing]).toEqual([]);
  });

  it.each(CLIP_NAMES)("%s hides a hand only behind a drawing that has it", (name) => {
    for (const pose of frames(name, 1)) {
      const hidden = [pose.palmL, pose.palmR].includes("none");
      if (hidden) expect(pose.items.length).toBeGreaterThan(0);
    }
  });

  it.each(CLIP_NAMES)("%s stays inside the canvas", (name) => {
    const outside = new Set<string>();
    for (const pose of frames(name, 1)) {
      if (pose.air > 20 || pose.dip > 20) continue;
      for (const { part, x, y } of drawPuppet(pose, GRUBIE_SHEET)) {
        const { w, h } = GRUBIE_SHEET.parts[part];
        const fits =
          x >= VIEW.left &&
          x + w <= VIEW.right &&
          y >= VIEW.top &&
          y + h <= VIEW.bottom;
        if (!fits) outside.add(`${part} ${x},${y}`);
      }
    }
    expect([...outside]).toEqual([]);
  });

  it.each(CLIP_NAMES)("%s keeps both arms at one length", (name) => {
    const stretched = new Set<string>();
    for (const pose of frames(name, 1)) {
      if (pose.pile > 0) continue;
      for (const side of ["l", "r"] as const) {
        if (pose.missing === side) continue;
        const length = reach(pose, side);
        if (length > ARM_LENGTH) stretched.add(`${side} ${length.toFixed(1)}`);
      }
    }
    expect([...stretched]).toEqual([]);
  });

  it.each(CLIP_NAMES)("%s loops or leads to another clip", (name) => {
    const clip = clipOf(name);
    expect(clip.loop === true || clip.next !== undefined).toBe(true);
  });
});

describe("Puppet", () => {
  const play = (puppet: Puppet, seconds: number): ClipName[] => {
    const seen: ClipName[] = [];
    for (let time = 0; time < seconds; time += FRAME) {
      puppet.step();
      if (seen[seen.length - 1] !== puppet.playing) seen.push(puppet.playing);
    }
    return seen;
  };

  it("falls apart before it stays broken and is repaired on the way out", () => {
    const puppet = new Puppet(GRUBIE_SHEET);
    puppet.setMood("broken");
    expect(play(puppet, 4)).toEqual(["crash", "broken"]);
    puppet.setMood("idle");
    expect(play(puppet, 3)[0]).toBe("repair");
  });

  it("returns to its mood after a reaction", () => {
    const puppet = new Puppet(GRUBIE_SHEET, { mood: "sleep" });
    puppet.react("wave");
    expect(play(puppet, 4)).toEqual(["wave", "sleep"]);
  });

  it("plays the whole chain after a collapse", () => {
    const puppet = new Puppet(GRUBIE_SHEET, { mood: "build" });
    puppet.react("collapse");
    expect(play(puppet, 8)).toEqual(["collapse", "rebuild", "wave", "build"]);
  });

  it("draws the same frame for the same seed", () => {
    const run = () => {
      const puppet = new Puppet(GRUBIE_SHEET, { mood: "cheer", seed: 7 });
      play(puppet, 2);
      return puppet.draw();
    };
    expect(run()).toEqual(run());
  });

  it("keeps a settled pose free of particles", () => {
    const puppet = new Puppet(GRUBIE_SHEET, { mood: "cheer" });
    play(puppet, 1);
    puppet.settle();
    expect(puppet.draw().some(({ part }) => part.startsWith("confetti"))).toBe(false);
  });
});
