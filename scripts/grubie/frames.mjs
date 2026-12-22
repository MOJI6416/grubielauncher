import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { canvas, loadEngine, paint, play } from "./render.mjs";
import { encodePng } from "./png.mjs";

const VIEW = { width: 96, height: 80, center: 48, ground: 74, scale: 1 };

const target = process.argv[2];
const clips = process.argv.slice(3);
if (!target || clips.length === 0) {
  console.error("Usage: node scripts/grubie/frames.mjs <folder> <clip…>");
  process.exit(1);
}

const engine = await loadEngine();
const out = resolve(target);
for (const name of clips) {
  const folder = join(out, name);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const { length, loop } = engine.clipOf(name);
  const lead = loop ? Math.round(length / engine.FRAME) : 0;
  play(engine, name, { lead }).forEach((sprites, index) => {
    const frame = canvas(VIEW.width, VIEW.height);
    paint(engine, frame, sprites, { left: 0, top: 0, ...VIEW });
    writeFileSync(
      join(folder, `${String(index).padStart(3, "0")}.png`),
      encodePng(frame),
    );
  });
}
console.log(`${clips.length} clips in ${out}`);
