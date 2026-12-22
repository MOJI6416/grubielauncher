import { describe, expect, it } from "vitest";
import { questionAnswer } from "./questionAnswer";

const OPTIONS = ["Sodium", "Iris", "Lithium"];

describe("questionAnswer", () => {
  it("sends the picked options together with the typed text", () => {
    expect(questionAnswer(OPTIONS, ["Lithium", "Sodium"], " and a map mod ")).toBe(
      "Sodium, Lithium; and a map mod",
    );
  });

  it("sends either part alone", () => {
    expect(questionAnswer(OPTIONS, ["Iris"], "  ")).toBe("Iris");
    expect(questionAnswer(OPTIONS, [], "something else")).toBe("something else");
  });

  it("is empty when nothing was answered", () => {
    expect(questionAnswer(OPTIONS, [], " ")).toBe("");
  });
});
