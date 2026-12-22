import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { encodePng } from "./png.mjs";
import { canvas, loadEngine, paint, play, STAND } from "./render.mjs";

const out = resolve(process.argv[2] ?? STAND);
const only = process.argv.slice(3);
const COLUMNS = 8;
const CELL = { width: 88, height: 78, center: 44, ground: 73, scale: 3 };
const BACKGROUND = [14, 12, 21, 255];

const engine = await loadEngine(out);
for (const name of only.length > 0 ? only : engine.CLIP_NAMES) {
  const frames = play(engine, name);
  const count = Math.min(frames.length, COLUMNS * 2);
  const shown = Array.from(
    { length: count },
    (_, index) => frames[Math.floor((index * frames.length) / count)],
  );
  const sheet = canvas(
    Math.min(count, COLUMNS) * CELL.width * CELL.scale,
    Math.ceil(count / COLUMNS) * CELL.height * CELL.scale,
    BACKGROUND,
  );
  shown.forEach((sprites, index) => {
    paint(engine, sheet, sprites, {
      ...CELL,
      left: (index % COLUMNS) * CELL.width * CELL.scale,
      top: Math.floor(index / COLUMNS) * CELL.height * CELL.scale,
    });
  });
  writeFileSync(join(out, `${name}.png`), encodePng(sheet));
}
console.log(out);
