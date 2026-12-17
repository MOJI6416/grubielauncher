import net from "node:net";
import { describe, expect, it } from "vitest";
import { CONNECT_ATTEMPT_TIMEOUT_MS } from "./networkDefaults";

describe("networkDefaults", () => {
  it("gives every connect attempt more than Node's 250 ms", () => {
    expect(net.getDefaultAutoSelectFamilyAttemptTimeout()).toBe(
      CONNECT_ATTEMPT_TIMEOUT_MS,
    );
  });
});
