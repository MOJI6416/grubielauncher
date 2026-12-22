import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const SCAN_ROOTS = [
  join(ROOT, "src", "renderer", "src"),
  join(ROOT, "src", "components"),
];

export const TOTAL = "_total";

const TOKEN_START = "(?<![\\w-])";
const TOKEN_END = "(?![\\w-])";

export const UI_METRICS = {
  uppercase: new RegExp(`${TOKEN_START}uppercase${TOKEN_END}`, "g"),
  tracking: new RegExp(`${TOKEN_START}tracking-[\\w.\\[\\]-]+`, "g"),
  fontMono: new RegExp(`${TOKEN_START}font-mono${TOKEN_END}`, "g"),
  bigRadius: new RegExp(
    `${TOKEN_START}rounded(?:-[trblxyse]{1,2})?-(?:2xl|3xl|4xl)${TOKEN_END}`,
    "g",
  ),
  gradient: new RegExp(
    `${TOKEN_START}bg-(?:gradient|linear|radial|conic)-|(?:linear|radial|conic)-gradient\\(`,
    "g",
  ),
  backdropBlur: new RegExp(`${TOKEN_START}backdrop-blur`, "g"),
  borderDashed: new RegExp(`${TOKEN_START}border-dashed${TOKEN_END}`, "g"),
  microText: new RegExp(`${TOKEN_START}text-(?:3xs|4xs)${TOKEN_END}`, "g"),
  settingDescription: /<SettingRow\b(?:[^<>]|=>)*?\sdescription=/g,
};

export const METRIC_NAMES = Object.keys(UI_METRICS);

export const FORBIDDEN = new RegExp(
  `${TOKEN_START}(?:spotlight|btn-sheen|hero-drift|stage-sweep|slide-drift)${TOKEN_END}`,
  "g",
);

export const GLASS = new RegExp(`${TOKEN_START}surface-glass${TOKEN_END}`, "g");

export const GLASS_LAYERS = [
  "src/components/ui/context-menu.tsx",
  "src/components/ui/dialog.tsx",
  "src/components/ui/dropdown-menu.tsx",
  "src/components/ui/popover.tsx",
  "src/components/ui/select.tsx",
  "src/components/ui/tooltip.tsx",
  "src/components/ui/virtualized-select.tsx",
  "src/renderer/src/assets/main.css",
  "src/renderer/src/components/DropDock.tsx",
  "src/renderer/src/components/DropVeil.tsx",
  "src/renderer/src/components/ToastCard.tsx",
  "src/renderer/src/features/configs/ConfigTextEditor.tsx",
  "src/renderer/src/features/editMenu/EditContextMenu.tsx",
  "src/renderer/src/features/friends/ChatMentionList.tsx",
  "src/renderer/src/features/friends/ChatMessageList.tsx",
  "src/renderer/src/features/friends/ChatSurface.tsx",
  "src/renderer/src/features/launcherImport/LauncherImportOffer.tsx",
  "src/renderer/src/features/layout/LayoutEditBar.tsx",
  "src/renderer/src/features/mods/ContentListPane.tsx",
  "src/renderer/src/features/voice/VoiceCallToast.tsx",
  "src/renderer/src/shell/CommandPalette.tsx",
];

const SOURCE = /\.(tsx?|css)$/;
const TEST = /\.test\.tsx?$/;

export function uiFiles(directory) {
  const found = [];
  for (const entry of readdirSync(directory)) {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) {
      found.push(...uiFiles(full));
      continue;
    }
    if (SOURCE.test(entry) && !TEST.test(entry)) found.push(full);
  }
  return found;
}

export function areaOf(path) {
  const parts = path.split("/");
  if (parts[0] === "src" && parts[1] === "components") {
    return parts[2] === "ui" ? "components/ui" : "components";
  }
  const rest = parts.slice(3);
  if (rest[0] === "features" || rest[0] === "screens") {
    return rest.length > 2 ? `${rest[0]}/${rest[1]}` : rest[0];
  }
  return rest.length > 1 ? rest[0] : "root";
}

export function countMetrics(text) {
  const counts = {};
  for (const [name, pattern] of Object.entries(UI_METRICS)) {
    counts[name] = (text.match(pattern) ?? []).length;
  }
  return counts;
}

function empty() {
  return Object.fromEntries(METRIC_NAMES.map((name) => [name, 0]));
}

export function measureUi(roots = SCAN_ROOTS) {
  const areas = {};
  const total = empty();
  const files = [];
  const forbidden = [];
  const glass = [];

  for (const root of roots) {
    for (const file of uiFiles(root)) {
      const path = relative(ROOT, file).replace(/\\/g, "/");
      const text = readFileSync(file, "utf8");
      const counts = countMetrics(text);
      const area = areaOf(path);

      areas[area] ??= empty();
      for (const name of METRIC_NAMES) {
        areas[area][name] += counts[name];
        total[name] += counts[name];
      }
      files.push({ path, area, counts });

      if (GLASS.test(text)) glass.push(path);
      GLASS.lastIndex = 0;

      for (const match of text.matchAll(FORBIDDEN)) {
        const line = text.slice(0, match.index).split("\n").length;
        forbidden.push(`${match[0]} (${path}:${line})`);
      }
    }
  }

  return { areas, total, files, forbidden, glass };
}

export function budgetFrom({ areas, total }) {
  const budget = {};
  for (const name of Object.keys(areas).sort()) {
    const numbers = Object.fromEntries(
      Object.entries(areas[name]).filter(([, value]) => value > 0),
    );
    if (Object.keys(numbers).length > 0) budget[name] = numbers;
  }
  budget[TOTAL] = total;
  return budget;
}

export function overBudget({ areas, total }, budget) {
  const over = [];
  const check = (area, numbers) => {
    const limits = budget[area] ?? {};
    for (const name of METRIC_NAMES) {
      if (numbers[name] > (limits[name] ?? 0)) {
        over.push({ area, metric: name, current: numbers[name], budget: limits[name] ?? 0 });
      }
    }
  };

  for (const [area, numbers] of Object.entries(areas)) check(area, numbers);
  check(TOTAL, total);
  return over;
}
