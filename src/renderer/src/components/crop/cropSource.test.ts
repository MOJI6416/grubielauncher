import { describe, expect, it } from "vitest";
import { pickImageFile } from "./cropSource";

const file = (name: string, type: string) => new File(["x"], name, { type });

describe("pickImageFile", () => {
  it("takes the first picture among other files", () => {
    const files = [
      file("notes.txt", "text/plain"),
      file("cover.png", "image/png"),
      file("second.jpg", "image/jpeg"),
    ];
    expect(pickImageFile(files)?.name).toBe("cover.png");
  });

  it("keeps a file without a known type so the loader can judge it", () => {
    expect(pickImageFile([file("cover", "")])?.name).toBe("cover");
  });

  it("finds nothing when no files came", () => {
    expect(pickImageFile([])).toBeUndefined();
    expect(pickImageFile(null)).toBeUndefined();
    expect(pickImageFile(undefined)).toBeUndefined();
  });
});
