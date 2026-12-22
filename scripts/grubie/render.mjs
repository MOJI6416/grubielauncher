import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { decodePng } from "./png.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ENGINE = join(HERE, "../../src/renderer/src/features/grubie/engine");
export const STAND = resolve(HERE, "../../.stand/grubie");

export async function loadEngine(folder = STAND) {
  mkdirSync(folder, { recursive: true });
  const bundle = join(folder, "engine.mjs");
  await build({
    stdin: {
      contents: `export * from "./puppet"; export * from "./clips"; export * from "./sheet"; export * from "./materials"; export * from "./pose"; export * from "./rig";`,
      resolveDir: ENGINE,
      loader: "ts",
    },
    bundle: true,
    format: "esm",
    outfile: bundle,
  });
  const engine = await import(`${pathToFileURL(bundle).href}?${Date.now()}`);
  return { ...engine, atlas: decodePng(readFileSync(join(ENGINE, "atlas.png"))) };
}

export function canvas(width, height, background) {
  const pixels = Buffer.alloc(width * height * 4);
  if (background) {
    for (let index = 0; index < pixels.length; index += 4) pixels.set(background, index);
  }
  return { width, height, pixels };
}

export function paint(engine, target, sprites, { left, top, width, height, center, ground, scale }) {
  const { atlas, GRUBIE_SHEET } = engine;
  for (const sprite of sprites) {
    const part = GRUBIE_SHEET.parts[sprite.part];
    for (let y = 0; y < part.h; y += 1) {
      for (let x = 0; x < part.w; x += 1) {
        const from = ((part.y + y) * atlas.width + part.x + x) * 4;
        if (atlas.pixels[from + 3] === 0) continue;
        const px = sprite.x + x + center;
        const py = sprite.y + y + ground;
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        for (let row = 0; row < scale; row += 1) {
          for (let column = 0; column < scale; column += 1) {
            const to =
              ((top + py * scale + row) * target.width + left + px * scale + column) * 4;
            atlas.pixels.copy(target.pixels, to, from, from + 4);
          }
        }
      }
    }
  }
}

export function play(engine, name, { progress = 0.7, hat = null, seed = 1, lead = 0 } = {}) {
  const { Puppet, FRAME, GRUBIE_SHEET, clipOf } = engine;
  const clip = clipOf(name);
  const total = Math.round(clip.length / FRAME);
  const puppet = new Puppet(GRUBIE_SHEET, {
    mood: clip.loop ? name : "idle",
    ambient: [],
    seed,
  });
  puppet.outfit = { hat };
  puppet.progress = progress;
  puppet.settle();
  if (!clip.loop) puppet.react(name);
  for (let index = 0; index < lead; index += 1) puppet.step();
  return Array.from({ length: total }, () => {
    puppet.step();
    return puppet.draw();
  });
}
