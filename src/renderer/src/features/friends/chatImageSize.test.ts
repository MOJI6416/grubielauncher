import { describe, expect, it } from "vitest";
import { fitChatImage, imageSizeFromUrl, withImageSize } from "./chatImageSize";

const URL = "https://cdn.example.com/chat/a.png";

describe("withImageSize", () => {
  it("round-trips the size through the link", () => {
    const url = withImageSize(URL, { width: 1280, height: 719.6 });
    expect(url).toBe(`${URL}#size=1280x720`);
    expect(imageSizeFromUrl(url)).toEqual({ width: 1280, height: 720 });
  });

  it("leaves the link alone when the size is unknown", () => {
    expect(withImageSize(URL, null)).toBe(URL);
    expect(withImageSize(URL, { width: 0, height: 10 })).toBe(URL);
  });
});

describe("imageSizeFromUrl", () => {
  it("ignores links without a usable size", () => {
    expect(imageSizeFromUrl(URL)).toBeNull();
    expect(imageSizeFromUrl(`${URL}#size=0x0`)).toBeNull();
    expect(imageSizeFromUrl(`${URL}#size=1x`)).toBeNull();
    expect(imageSizeFromUrl(`${URL}?size=10x10`)).toBeNull();
  });
});

describe("fitChatImage", () => {
  it("shrinks a tall image and keeps its proportions", () => {
    expect(fitChatImage({ width: 1920, height: 1080 })).toEqual({
      width: 398,
      height: 224,
    });
  });

  it("never stretches a small one", () => {
    expect(fitChatImage({ width: 64, height: 32 })).toEqual({
      width: 64,
      height: 32,
    });
  });

  it("keeps at least a pixel of an extreme shape", () => {
    expect(fitChatImage({ width: 1, height: 9000 })).toEqual({
      width: 1,
      height: 224,
    });
  });
});
