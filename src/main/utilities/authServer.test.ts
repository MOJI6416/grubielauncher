import { beforeEach, describe, expect, it, vi } from "vitest";

type Handler = (
  req: { url: string },
  res: Record<string, unknown>,
) => Promise<void>;

const http = vi.hoisted(() => ({ handlers: [] as unknown[] }));

vi.mock("http", () => ({
  createServer: (handler: unknown) => {
    http.handlers.push(handler);
    return {
      on: () => {},
      listen: () => {},
      close: (done: () => void) => done(),
    };
  },
}));

import { OAuthCancelledError, startOAuthServer } from "./authServer";

const STATE = "discord:0123456789abcdef-0123";

async function answer(query: string) {
  const outcome = startOAuthServer(STATE).then(
    (value) => value,
    (error: Error) => error,
  );
  await vi.waitFor(() => expect(http.handlers.length).toBeGreaterThan(0));

  const res = { setHeader: vi.fn(), end: vi.fn(), statusCode: 0 };
  await (http.handlers[0] as Handler)(
    { url: `/callback?state=${encodeURIComponent(STATE)}&${query}` },
    res,
  );
  return { outcome: await outcome, res };
}

describe("startOAuthServer", () => {
  beforeEach(() => {
    http.handlers.length = 0;
  });

  it("returns the code of a finished sign-in", async () => {
    const { outcome } = await answer("code=abc");

    expect(outcome).toEqual({ code: "abc", provider: "discord" });
  });

  it("treats a refusal on the provider page as a cancelled sign-in", async () => {
    const { outcome, res } = await answer("error=access_denied");

    expect(outcome).toBeInstanceOf(OAuthCancelledError);
    expect(res.setHeader).toHaveBeenCalledWith(
      "Location",
      "https://grubielauncher.com/auth/failed",
    );
  });

  it("keeps any other provider error as a failure", async () => {
    const { outcome } = await answer("error=server_error");

    expect(outcome).not.toBeInstanceOf(OAuthCancelledError);
    expect((outcome as Error).message).toBe("OAuth provider error: server_error");
  });

  it("does not pass on text that is not an error code", async () => {
    const { outcome } = await answer("error=%3Cb%3Ehello%3C%2Fb%3E");

    expect((outcome as Error).message).toBe("OAuth provider error: missing code");
  });
});
