import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LANGUAGES } from "@/types/Settings";
import { CountryFlag } from "./CountryFlag";

const FLAGS_DIR = join(__dirname, "../assets/flags");

function flagFileName(country: string): string {
  return `${country.toLowerCase()}.svg`;
}

describe("CountryFlag", () => {
  it("ships exactly the flags the languages need", () => {
    const expected = LANGUAGES.map(({ country }) => flagFileName(country));
    expect(readdirSync(FLAGS_DIR).sort()).toEqual(expected.sort());
  });

  it("draws every flag from inside the bundle", () => {
    const sources = LANGUAGES.map(({ country }) => {
      const markup = renderToStaticMarkup(
        createElement(CountryFlag, { country }),
      );
      return markup.match(/ src="([^"]+)"/)?.[1] ?? "";
    });
    for (const source of sources) expect(source).toMatch(/^data:image\/svg/);
    expect(new Set(sources).size).toBe(LANGUAGES.length);
  });

  it.each(LANGUAGES)("keeps $country self-contained", ({ country }) => {
    const svg = readFileSync(join(FLAGS_DIR, flagFileName(country)), "utf8");
    expect(svg).toContain('viewBox="0 0 24 18"');
    expect(svg.length).toBeLessThan(1024);
    expect(svg.replace('xmlns="http://www.w3.org/2000/svg"', "")).not.toMatch(
      /https?:|<image|<script|<use/,
    );
  });
});
