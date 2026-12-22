import { cpSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SOURCE = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../src/renderer/src/features/grubie",
);
const target = process.argv[2];
if (!target) {
  console.error("Usage: node scripts/grubie/export.mjs <folder>");
  process.exit(1);
}

const out = resolve(target);
rmSync(join(out, "engine"), { recursive: true, force: true });
mkdirSync(join(out, "engine"), { recursive: true });
for (const name of readdirSync(join(SOURCE, "engine"))) {
  if (name.endsWith(".test.ts")) continue;
  cpSync(join(SOURCE, "engine", name), join(out, "engine", name));
}
cpSync(join(SOURCE, "reactions.ts"), join(out, "reactions.ts"));
console.log(`Grubie engine copied to ${out}`);
