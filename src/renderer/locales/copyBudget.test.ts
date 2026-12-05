import { describe, expect, it } from "vitest";
import {
  budgetFrom,
  measureBundle,
  overBudget,
} from "../../../scripts/copy-metrics.mjs";
import budget from "./copyBudget.json";
import ru from "./ru.json";

const REWRITE = "node scripts/copy-audit.mjs --write-budget";

const { over, missing } = overBudget(budgetFrom(measureBundle(ru)), budget);

describe("ru.json copy budget", () => {
  it("has a budget for every section", () => {
    expect(
      missing,
      `ru.json has sections without a budget in copyBudget.json. Run \`${REWRITE}\` to add them.`,
    ).toEqual([]);
  });

  it("keeps every section within its budget", () => {
    const lines = over.map(
      (item: { section: string; metric: string; current: number; budget: number }) =>
        `${item.section}: ${item.metric} is ${item.current}, budget ${item.budget}`,
    );

    expect(
      lines,
      `The interface copy grew past copyBudget.json. Shrink the text, or if the growth is justified, run \`${REWRITE}\`.`,
    ).toEqual([]);
  });
});

describe("copy metrics", () => {
  it("counts an i18next format as the bare placeholder the player sees", async () => {
    const { visibleText } = await import("../../../scripts/copy-metrics.mjs");
    expect(visibleText("{{count, number}} чанков")).toBe("{{count}} чанков");
    expect(visibleText("{{value}} МБ")).toBe("{{value}} МБ");
  });
});
