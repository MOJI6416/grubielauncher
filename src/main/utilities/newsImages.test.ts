import { describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({ session: {} }));

import { withoutElectronAgent } from "./newsImages";

describe("withoutElectronAgent", () => {
  it("drops the Electron token so minecraft.net serves news pictures", () => {
    expect(
      withoutElectronAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.7871.250 Electron/43.8.3 Safari/537.36",
      ),
    ).toBe(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.7871.250 Safari/537.36",
    );
  });

  it("keeps a browser agent as it is", () => {
    const agent = "Mozilla/5.0 Chrome/150.0 Safari/537.36";
    expect(withoutElectronAgent(agent)).toBe(agent);
  });
});
