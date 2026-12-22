import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  CurseForgeLogo,
  DiscordLogo,
  ModrinthLogo,
  TelegramLogo,
} from "@/components/icons";

const LOGOS = [
  { name: "discord", Logo: DiscordLogo },
  { name: "telegram", Logo: TelegramLogo },
  { name: "modrinth", Logo: ModrinthLogo },
  { name: "curseforge", Logo: CurseForgeLogo },
];

describe("brand logos", () => {
  it.each(LOGOS)("draws $name as one filled outline", ({ name, Logo }) => {
    const markup = renderToStaticMarkup(
      createElement(Logo, { className: "size-4" }),
    );
    expect(markup).toContain('viewBox="0 0 24 24"');
    expect(markup).toContain('aria-hidden="true"');
    expect(markup).toContain(`class="icon icon-${name} size-4"`);
    expect(markup.match(/<path /g)).toHaveLength(1);
    expect(markup).toMatch(/<path [^>]*fill="currentColor" stroke="none"/);
  });

  it("keeps the four outlines apart", () => {
    const outlines = LOGOS.map(
      ({ Logo }) =>
        renderToStaticMarkup(createElement(Logo)).match(/ d="([^"]+)"/)?.[1],
    );
    expect(new Set(outlines).size).toBe(LOGOS.length);
  });
});
