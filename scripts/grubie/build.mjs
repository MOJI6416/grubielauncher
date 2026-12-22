import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng, encodePng } from "./png.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const PARTS = join(HERE, "parts");
const OUT = join(HERE, "../../src/renderer/src/features/grubie/engine");
const ATLAS_WIDTH = 256;

const read = (path) => JSON.parse(readFileSync(join(PARTS, path), "utf8"));
const body = read("body/parts.json");
const props = read("props/props.json");
const holds = read("holds/holds.json");

const images = [
  ...Object.entries(body.parts).map(([name, part]) => ({ name, dir: "body", part })),
  ...Object.entries(props).map(([name, part]) => ({ name, dir: "props", part })),
  ...Object.entries(holds).map(([name, part]) => ({ name, dir: "holds", part })),
].map(({ name, dir, part }) => {
  const image = decodePng(readFileSync(join(PARTS, dir, part.file)));
  if (image.width !== part.w || image.height !== part.h) {
    throw new Error(`${name}: ${image.width}x${image.height}, expected ${part.w}x${part.h}`);
  }
  return { name, image, pivot: part.pivot };
});

const names = new Set();
for (const { name } of images) {
  if (names.has(name)) throw new Error(`Duplicate part: ${name}`);
  names.add(name);
}

const placed = {};
let x = 0;
let y = 0;
let shelf = 0;
const sorted = [...images].sort(
  (a, b) => b.image.height - a.image.height || a.name.localeCompare(b.name),
);
for (const { name, image, pivot } of sorted) {
  if (x + image.width > ATLAS_WIDTH) {
    x = 0;
    y += shelf;
    shelf = 0;
  }
  placed[name] = {
    x,
    y,
    w: image.width,
    h: image.height,
    px: Math.round(pivot[0]),
    py: Math.round(pivot[1]),
  };
  x += image.width;
  shelf = Math.max(shelf, image.height);
}
const height = y + shelf;

const pixels = Buffer.alloc(ATLAS_WIDTH * height * 4);
for (const { name, image } of images) {
  const at = placed[name];
  for (let row = 0; row < image.height; row += 1) {
    image.pixels.copy(
      pixels,
      ((at.y + row) * ATLAS_WIDTH + at.x) * 4,
      row * image.width * 4,
      (row + 1) * image.width * 4,
    );
  }
}

const center = Math.round(body.center);
const rest = Object.fromEntries(
  body.neutral.map(([name, px, py]) => [
    name,
    [Math.round(px) - center, Math.round(py) - body.ground],
  ]),
);
const heads = Object.fromEntries(
  Object.entries(body.heads).map(([name, points]) => [
    name,
    Object.fromEntries(
      Object.entries(points)
        .filter(([, point]) => Array.isArray(point))
        .map(([key, point]) => [key, point.map(Math.round)]),
    ),
  ]),
);

const list = (record) =>
  Object.entries(record)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => `    ${JSON.stringify(name)}: ${JSON.stringify(value)},`)
    .join("\n");

writeFileSync(join(OUT, "atlas.png"), encodePng({ width: ATLAS_WIDTH, height, pixels }));
writeFileSync(
  join(OUT, "sheet.ts"),
  `import type { Sheet } from "./rig";

export const GRUBIE_SHEET: Sheet = {
  width: ${ATLAS_WIDTH},
  height: ${height},
  parts: {
${list(placed)}
  },
  heads: {
${list(heads)}
  },
  rest: {
${list(rest)}
  },
};
`,
);
console.log(`${images.length} parts, atlas ${ATLAS_WIDTH}x${height}`);
