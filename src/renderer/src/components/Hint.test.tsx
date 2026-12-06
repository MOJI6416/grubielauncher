import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Hint, HintProvider } from "./Hint";

const render = (disabled: boolean | undefined) =>
  renderToStaticMarkup(
    <HintProvider>
      <Hint content="Подсказка" wrapperClassName="min-w-0">
        <button type="button" disabled={disabled}>
          Кнопка
        </button>
      </Hint>
    </HintProvider>,
  );

const outerTags = (markup: string) =>
  [...markup.matchAll(/<(\w+)/g)].map((match) => match[1]);

describe("Hint", () => {
  it("keeps the same elements whether the child is disabled or not", () => {
    const enabled = render(false);
    const disabled = render(true);
    expect(outerTags(enabled)).toEqual(["span", "button"]);
    expect(outerTags(disabled)).toEqual(outerTags(enabled));
    expect(enabled).toContain('<span class="contents">');
    expect(disabled).toContain('<span class="inline-grid min-w-0">');
  });

  it("adds no wrapper when the child cannot be disabled", () => {
    const markup = renderToStaticMarkup(
      <HintProvider>
        <Hint content="Подсказка">
          <span className="truncate">Текст</span>
        </Hint>
      </HintProvider>,
    );
    expect(outerTags(markup)).toEqual(["span"]);
    expect(markup).not.toContain("contents");
  });
});
