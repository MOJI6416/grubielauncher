import { CUE_EFFECTS, type Particle } from "./effects";
import { clipOf, type Clip, type ClipName, type Cue } from "./clips";
import { add, clamp, randomSource, type Vec } from "./math";
import { blendPose, REST, type Pose } from "./pose";
import {
  cubeHome,
  drawPuppet,
  type Outfit,
  type Sheet,
  type Sprite,
} from "./rig";

export const FRAME = 1 / 15;

const BLEND = 0.2;
const BLINK = 0.13;
const CUBE_PULL = 150;
const CUBE_DRAG = 17;
const AMBIENT: readonly ClipName[] = ["look", "juggle", "scratch", "yawn"];

const ENTRY: Partial<Record<ClipName, ClipName>> = { broken: "crash" };
const EXIT: Partial<Record<ClipName, ClipName>> = {
  sleep: "wake",
  broken: "repair",
};

export interface PuppetOptions {
  mood?: ClipName;
  seed?: number;
  ambient?: readonly ClipName[];
  outfit?: Outfit;
}

export class Puppet {
  progress = 0;
  outfit: Outfit;

  private mood: ClipName;
  private name: ClipName;
  private clip: Clip;
  private time = 0;
  private repeats = 0;
  private queue: { name: ClipName; repeats: number }[] = [];
  private from: Pose | null = null;
  private blend = 0;
  private pose: Pose;
  private gaze: Vec = [0, 0];
  private gazeTarget: Vec | null = null;
  private blinkIn: number;
  private ambientIn: number;
  private spin = 0;
  private clock = 0;
  private cubeAt: Vec | null = null;
  private cubeSpeed: Vec = [0, 0];
  private particles: Particle[] = [];
  private readonly random: () => number;
  private readonly ambient: readonly ClipName[];

  constructor(
    private readonly sheet: Sheet,
    { mood = "idle", seed = 1, ambient = AMBIENT, outfit = {} }: PuppetOptions = {},
  ) {
    this.random = randomSource(seed);
    this.ambient = ambient;
    this.outfit = outfit;
    this.mood = mood;
    this.name = mood;
    this.clip = clipOf(mood);
    this.pose = this.read(0);
    this.blinkIn = 1 + this.random() * 3;
    this.ambientIn = 5 + this.random() * 6;
  }

  get playing(): ClipName {
    return this.name;
  }

  setMood(mood: ClipName): void {
    if (mood === this.mood) return;
    const leaving = EXIT[this.mood];
    const entering = ENTRY[mood];
    const settled = this.name === this.mood;
    this.mood = mood;
    this.queue = [];
    const steps = [settled ? leaving : undefined, entering].filter(
      (step): step is ClipName => step !== undefined,
    );
    const [first, ...rest] = steps.length > 0 ? steps : [mood];
    this.queue = rest.map((name) => ({ name, repeats: 1 }));
    this.start(first, 1);
  }

  react(name: ClipName, repeats = 1): void {
    this.queue = [];
    this.start(name, repeats);
  }

  then(name: ClipName, repeats = 1): void {
    this.queue.push({ name, repeats });
  }

  lookAt(target: Vec | null): void {
    this.gazeTarget = target;
  }

  settle(): void {
    this.name = this.mood;
    this.clip = clipOf(this.mood);
    this.time = this.clip.still ?? (this.clip.loop ? 0 : this.clip.length);
    this.from = null;
    this.particles = [];
    this.pose = this.read(this.time);
    this.cubeAt = cubeHome(this.pose, this.sheet);
  }

  step(delta: number = FRAME): void {
    const before = this.time;
    this.clock += delta;
    this.time += delta;
    this.blend = Math.max(0, this.blend - delta);
    this.fire(before, this.time);
    if (this.time >= this.clip.length) this.finish();
    this.trackGaze(delta);
    this.tickAmbient(delta);

    const target = this.read(this.time);
    const length = this.clip.enter ?? BLEND;
    this.pose =
      this.from && this.blend > 0 && length > 0
        ? blendPose(this.from, target, 1 - this.blend / length)
        : target;
    this.applyBlink(delta);
    this.moveCube(delta);
    this.particles = this.particles
      .map((particle) => ({ ...particle, age: particle.age + delta }))
      .filter((particle) => particle.age < particle.life);
  }

  draw(): Sprite[] {
    const cube =
      this.pose.cubeMode === "none" || !this.cubeAt
        ? null
        : { at: this.cubeAt, part: this.cubePart() };
    const sprites = drawPuppet(this.pose, this.sheet, this.outfit, cube);
    const effects = this.particles.flatMap((particle) => {
      const name = particle.frames[
        Math.min(
          particle.frames.length - 1,
          Math.floor((particle.age / particle.life) * particle.frames.length),
        )
      ];
      const part = this.sheet.parts[name];
      if (!part) return [];
      const { age } = particle;
      const y = Math.min(
        particle.floor,
        particle.at[1] + particle.speed[1] * age + particle.fall * age * age,
      );
      return [
        {
          part: name,
          x: Math.round(
            particle.at[0] +
              particle.speed[0] * age +
              Math.sin(age * 4 + particle.sway) * particle.drift,
          ) - part.px,
          y: Math.round(y) - part.py,
          behind: particle.behind,
        },
      ];
    });
    return [
      ...effects.filter((effect) => effect.behind),
      ...sprites,
      ...effects.filter((effect) => !effect.behind),
    ];
  }

  private start(name: ClipName, repeats: number): void {
    this.from = this.pose;
    this.name = name;
    this.clip = clipOf(name);
    this.blend = this.clip.enter ?? BLEND;
    this.time = 0;
    this.repeats = repeats;
  }

  private finish(): void {
    const staying =
      this.clip.loop && (this.name === this.mood || this.repeats > 1);
    if (staying && this.queue.length === 0) {
      this.time %= this.clip.length;
      if (this.name !== this.mood) this.repeats -= 1;
      return;
    }
    const queued = this.queue.shift();
    if (queued) {
      this.start(queued.name, queued.repeats);
      return;
    }
    const next = this.clip.next;
    const chained = next !== undefined && !clipOf(next).loop;
    this.start(chained ? next : this.mood, 1);
  }

  private read(time: number): Pose {
    const pose = {
      ...REST,
      ...this.clip.pose(Math.min(time, this.clip.length), {
        progress: clamp(this.progress, 0, 1),
      }),
    };
    if (!this.clip.gaze) return pose;
    return {
      ...pose,
      look: add(pose.look, this.gaze),
      headPose:
        pose.headPose === "front" && this.gazeTarget
          ? this.gaze[1] < -1.4
            ? "up"
            : this.gaze[1] > 1.5
              ? "down"
              : pose.headPose
          : pose.headPose,
    };
  }

  private trackGaze(delta: number): void {
    const target = this.gazeTarget ?? [0, 0];
    const pull = Math.min(1, delta * 9);
    this.gaze = [
      this.gaze[0] + (clamp(target[0], -1, 1) * 2 - this.gaze[0]) * pull,
      this.gaze[1] + (clamp(target[1], -1, 1) * 2 - this.gaze[1]) * pull,
    ];
  }

  private tickAmbient(delta: number): void {
    if (this.name !== "idle" || this.mood !== "idle" || this.gazeTarget) return;
    if (this.ambient.length === 0) return;
    this.ambientIn -= delta;
    if (this.ambientIn > 0) return;
    this.ambientIn = 6 + this.random() * 8;
    this.start(
      this.ambient[Math.floor(this.random() * this.ambient.length)],
      1,
    );
  }

  private applyBlink(delta: number): void {
    this.blinkIn -= delta;
    if (this.blinkIn < -BLINK) {
      this.blinkIn = this.random() < 0.2 ? 0.2 : 1.8 + this.random() * 3.6;
    }
    if (!this.clip.blink || this.blinkIn > 0) return;
    if (["closed", "happy", "dizzy", "heart"].includes(this.pose.eyes)) return;
    this.pose = {
      ...this.pose,
      eyes: this.blinkIn < -BLINK / 2 ? "half" : "closed",
      items: this.pose.items.map((entry) =>
        entry.blink ? { ...entry, part: entry.blink } : entry,
      ),
    };
  }

  private moveCube(delta: number): void {
    const home = cubeHome(this.pose, this.sheet);
    const resting = this.pose.cubeSpin === 0;
    const goal: Vec = [
      home[0],
      home[1] + (resting ? 0 : Math.sin(this.clock * 2.6) * 1.2),
    ];
    this.spin += this.pose.cubeSpin * delta;
    if (!this.cubeAt) {
      this.cubeAt = goal;
      return;
    }
    const steps = 4;
    const slice = delta / steps;
    let at = this.cubeAt;
    let speed = this.cubeSpeed;
    for (let index = 0; index < steps; index += 1) {
      speed = [
        speed[0] + ((goal[0] - at[0]) * CUBE_PULL - speed[0] * CUBE_DRAG) * slice,
        speed[1] + ((goal[1] - at[1]) * CUBE_PULL - speed[1] * CUBE_DRAG) * slice,
      ];
      at = [at[0] + speed[0] * slice, at[1] + speed[1] * slice];
    }
    this.cubeAt = at;
    this.cubeSpeed = speed;
  }

  private cubePart(): string {
    if (this.pose.cubeMode === "face") return "cube-face";
    if (this.pose.cubeMode === "off") return "cube-off";
    const turn = ((this.spin % 1) + 1) % 1;
    return `cube-${Math.floor(turn * 6) % 6}`;
  }

  private fire(from: number, to: number): void {
    for (const cue of this.clip.cues ?? []) {
      if (cue.at >= from && cue.at < to) this.emit(cue);
    }
  }

  private emit(cue: Cue): void {
    const origin: Vec = [
      cue.from[0] + this.pose.x,
      cue.from[1] - (cue.emit === "ring" || cue.emit === "dust" ? 0 : this.pose.air),
    ];
    for (let index = 0; index < (cue.count ?? 1); index += 1) {
      this.particles.push(CUE_EFFECTS[cue.emit](origin, this.random, index));
    }
  }
}
