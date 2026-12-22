import { describe, expect, it, vi } from "vitest";
import { createReadMarker } from "./readMarker";

describe("createReadMarker", () => {
  it("reports a message as read while the launcher is in front", () => {
    const send = vi.fn();
    createReadMarker(send, () => true).mark();

    expect(send).toHaveBeenCalledOnce();
  });

  it("waits for the player to come back from the game", () => {
    const send = vi.fn();
    const marker = createReadMarker(send, () => false);

    marker.mark();
    marker.mark();
    expect(send).not.toHaveBeenCalled();

    marker.flush();
    expect(send).toHaveBeenCalledOnce();

    marker.flush();
    expect(send).toHaveBeenCalledOnce();
  });
});
