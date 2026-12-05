import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  METRIC_NAMES,
  ROOT,
  TOTAL,
  budgetFrom,
  measureUi,
} from "./ui-metrics.mjs";

const BUDGET_FILE = join(ROOT, "src", "renderer", "src", "components", "uiBudget.json");

const args = new Set(process.argv.slice(2));
const result = measureUi();

const width = Math.max(...Object.keys(result.areas).map((area) => area.length), 8);
const header = ["area".padEnd(width), ...METRIC_NAMES.map((name) => name.padStart(name.length))].join("  ");
console.log(header);

const rows = Object.entries(result.areas)
  .map(([area, numbers]) => ({ area, numbers, sum: METRIC_NAMES.reduce((acc, name) => acc + numbers[name], 0) }))
  .filter((row) => row.sum > 0)
  .sort((a, b) => b.sum - a.sum);

for (const row of rows) {
  console.log(
    [row.area.padEnd(width), ...METRIC_NAMES.map((name) => String(row.numbers[name]).padStart(name.length))].join("  "),
  );
}
console.log(
  [TOTAL.padEnd(width), ...METRIC_NAMES.map((name) => String(result.total[name]).padStart(name.length))].join("  "),
);

if (args.has("--files")) {
  console.log("\nFiles");
  for (const file of result.files) {
    const sum = METRIC_NAMES.reduce((acc, name) => acc + file.counts[name], 0);
    if (sum === 0) continue;
    const parts = METRIC_NAMES.filter((name) => file.counts[name] > 0).map((name) => `${name} ${file.counts[name]}`);
    console.log(`  ${file.path}: ${parts.join(", ")}`);
  }
}

if (result.forbidden.length > 0) {
  console.log("\nForbidden decor");
  for (const entry of result.forbidden) console.log(`  ${entry}`);
}

if (args.has("--write-budget")) {
  writeFileSync(BUDGET_FILE, `${JSON.stringify(budgetFrom(result), null, 2)}\n`);
  console.log(`\nBudget written to ${BUDGET_FILE}`);
}
