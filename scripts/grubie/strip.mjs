import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { encodePng } from "./png.mjs";
import { canvas, loadEngine, paint } from "./render.mjs";

const out = resolve(process.argv[2]);
const CELL = { width: 48, height: 53, center: 24, ground: 52, scale: 1, top: 0 };
const WALK_FRAMES = 8;

const engine = await loadEngine();
const { REST, GRUBIE_SHEET, clipOf, drawPuppet } = engine;
const walk = clipOf("walk");
const poses = [
  {},
  { eyes: "closed" },
  { eyes: "wide", mouth: "effort", handL: [-4, -9], handR: [4, -9] },
  { eyes: "sad", mouth: "worry", handL: [-5, -11], handR: [5, -11], head: [0, 1] },
  ...Array.from({ length: WALK_FRAMES }, (_, index) =>
    walk.pose((index / WALK_FRAMES) * walk.length, { progress: 0 }),
  ),
];
const strip = canvas(poses.length * CELL.width, CELL.height);
poses.forEach((pose, index) => {
  paint(engine, strip, drawPuppet({ ...REST, ...pose }, GRUBIE_SHEET), {
    ...CELL,
    left: index * CELL.width,
  });
});
const png = encodePng(strip);
if (out.endsWith(".png")) {
  writeFileSync(out, png);
} else {
  writeFileSync(
    out,
    [
      "// Grubie, the launcher's mascot. Made by `node scripts/grubie/strip.mjs` in the",
      "// launcher's repository; do not edit by hand. Frames from the left: standing,",
      `// blinking, two in the lava, ${WALK_FRAMES} of one walking cycle.`,
      `export const GRUBIE_CELL = { width: ${CELL.width}, height: ${CELL.height}, frames: ${poses.length} };`,
      `export const GRUBIE = 'url("data:image/png;base64,${png.toString("base64")}")';`,
      "",
    ].join("\n"),
  );
}
console.log(out, png.length, "bytes");
