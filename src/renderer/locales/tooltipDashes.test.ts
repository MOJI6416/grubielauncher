import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LANGUAGES } from "@/types/Settings";
import {
  hasLongDash,
  hintContentKeys,
  isTooltipKey,
  tooltipDashes,
} from "../../../scripts/copy-metrics.mjs";

const SOURCES = [resolve(__dirname, "../src"), resolve(__dirname, "../../components")];
const SOURCE_FILE = /\.tsx?$/;
const TEST_FILE = /\.test\.tsx?$/;

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return SOURCE_FILE.test(entry) && !TEST_FILE.test(entry) ? [full] : [];
  });
}

const hintKeys = new Set<string>(
  SOURCES.flatMap(sourceFiles).flatMap((file) =>
    hintContentKeys(readFileSync(file, "utf-8")),
  ),
);

describe("tooltip copy", () => {
  it.each(LANGUAGES.map((language) => language.code))(
    "%s has no long dash in a tooltip",
    (code) => {
      const bundle = JSON.parse(readFileSync(join(__dirname, `${code}.json`), "utf-8"));

      expect(
        tooltipDashes(bundle, hintKeys),
        "A tooltip reads better without a long dash: write a colon, a comma, a conjunction or two sentences.",
      ).toEqual([]);
    },
  );

  it("knows a tooltip by its key or by the Hint it is shown in", () => {
    expect(isTooltipKey("mods.updateHint")).toBe(true);
    expect(isTooltipKey("agent.errors.auth.hint")).toBe(true);
    expect(isTooltipKey("mods.title")).toBe(false);
    expect(isTooltipKey("serverManager.friendsOpen", new Set(["serverManager.friendsOpen"]))).toBe(true);
    expect(isTooltipKey("versions.worldsLostHint_few")).toBe(true);
    expect(
      hintContentKeys(`<Hint side="top" content={t("a.b")}><Hint content={ t('c.d', { n }) }>`),
    ).toEqual(["a.b", "c.d"]);
  });

  it("counts a spaced dash as a long dash but leaves number ranges alone", () => {
    expect(hasLongDash("Готово — можно играть")).toBe(true);
    expect(hasLongDash("Bereit – jetzt spielen")).toBe(true);
    expect(hasLongDash("1–5 игроков")).toBe(false);
    expect(hasLongDash("Shift+Enter")).toBe(false);
  });
});
