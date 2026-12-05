import { describe, expect, it } from "vitest";
import { toProgressTransferFailure } from "./progressTransferResult";

function httpError(status: number, data: unknown) {
  return { response: { status, data } };
}

describe("toProgressTransferFailure", () => {
  it("keeps the date a cooldown ends", () => {
    expect(
      toProgressTransferFailure(
        httpError(429, {
          message: "cooldown",
          retryAt: "2027-01-02T00:00:00.000Z",
        }),
      ),
    ).toEqual({
      ok: false,
      error: "cooldown",
      retryAt: "2027-01-02T00:00:00.000Z",
    });
  });

  it("recognises the refusals the api names", () => {
    expect(
      toProgressTransferFailure(httpError(403, { message: "invalid_source" }))
        .error,
    ).toBe("invalid_source");
    expect(
      toProgressTransferFailure(
        httpError(400, { message: "nothing_to_transfer" }),
      ).error,
    ).toBe("nothing_to_transfer");
  });

  it("calls anything else a failure, an old api without the route included", () => {
    expect(
      toProgressTransferFailure(httpError(404, { message: "Cannot POST" })),
    ).toEqual({ ok: false, error: "failed", retryAt: null });
    expect(toProgressTransferFailure(new Error("socket hang up")).error).toBe(
      "failed",
    );
  });
});
