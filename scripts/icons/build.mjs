import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { ICON_MAP } from "./map.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const OUT = path.join(ROOT, "src", "components", "icons", "index.ts");
const require = createRequire(import.meta.url);
const SET = require("@iconify-json/hugeicons/icons.json");

const ROOT_DEFAULTS = {
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "1.5",
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
};
const ALLOWED = new Set(["path", "circle", "rect", "line", "polyline", "polygon", "ellipse"]);

function camel(name) {
  return name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function attrsOf(text) {
  return Object.fromEntries([...text.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
}

function parse(body) {
  const nodes = [];
  const stack = [{}];
  for (const m of body.matchAll(/<(\/?)([a-z]+)\b([^>]*?)(\/?)>/g)) {
    const [, closing, tag, rest, selfClosing] = m;
    if (closing) {
      stack.pop();
      continue;
    }
    const attrs = { ...stack[stack.length - 1], ...attrsOf(rest) };
    if (tag === "g") {
      stack.push(attrs);
      continue;
    }
    if (!ALLOWED.has(tag)) throw new Error(`Unsupported <${tag}>`);
    nodes.push([tag, attrs]);
    if (!selfClosing) stack.push(attrs);
  }
  return nodes.map(([tag, attrs]) => {
    const clean = {};
    for (const [key, value] of Object.entries(attrs)) {
      if (["xmlns", "width", "height", "viewBox", "class", "id"].includes(key)) continue;
      if (ROOT_DEFAULTS[key] === value) continue;
      clean[camel(key)] = value;
    }
    return [tag, clean];
  });
}

function glyph(target) {
  let name = target;
  for (let i = 0; !SET.icons[name] && SET.aliases?.[name] && i < 5; i++) name = SET.aliases[name].parent;
  const icon = SET.icons[name];
  if (!icon) throw new Error(`Hugeicons has no ${target}`);
  if ((icon.width ?? SET.width ?? 24) !== 24 || (icon.height ?? SET.height ?? 24) !== 24) {
    throw new Error(`${target} is not 24x24`);
  }
  return { name, nodes: parse(icon.body) };
}

const used = new Set(
  fs
    .readFileSync(path.join(HERE, "aliases.txt"), "utf8")
    .split(/\r?\n/)
    .filter(Boolean),
);

const lines = [
  'import { createIcon } from "./createIcon";',
  "",
  'export type { IconComponent, IconNode, IconProps } from "./createIcon";',
  'export { CurseForgeLogo, DiscordLogo, ModrinthLogo, TelegramLogo } from "./brands";',
  "",
];
for (const [exported, target] of Object.entries(ICON_MAP)) {
  const { name, nodes } = glyph(target);
  lines.push(`export const ${exported} = /* @__PURE__ */ createIcon(${JSON.stringify(name)}, ${JSON.stringify(nodes)});`);
}
lines.push("");
for (const alias of [...used].sort()) {
  const base = alias.replace(/Icon$/, "");
  if (!(base in ICON_MAP)) throw new Error(`Alias ${alias} has no base`);
  lines.push(`export const ${alias} = ${base};`);
}
fs.writeFileSync(OUT, `${lines.join("\n")}\n`);
console.log(`icons: ${Object.keys(ICON_MAP).length} + ${used.size} aliases → ${path.relative(ROOT, OUT)}`);
