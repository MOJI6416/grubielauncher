import { describe, expect, it } from "vitest";
import {
  classifyError,
  isSourceUnreachable,
  isTransientNetworkFailure,
} from "./errors";

function axiosError(status: number, url: string) {
  return {
    isAxiosError: true,
    message: `Request failed with status code ${status}`,
    config: { url },
    response: { status },
  };
}

describe("classifyError", () => {
  it("maps backend http errors to the grubie side", () => {
    const info = classifyError(
      axiosError(503, "https://api.grubielauncher.com/modpacks/abc"),
    );

    expect(info.side).toBe("grubie");
    expect(info.cause).toBe("serverError");
    expect(info.status).toBe(503);
    expect(info.code).toBe("GRB-503");
  });

  it("keeps the reason the backend sent with a rejected request", () => {
    const error = axiosError(
      409,
      "https://api.grubielauncher.com/modpacks",
    ) as any;
    error.response.data = {
      statusCode: 409,
      message: "The modpack already exists",
    };

    const info = classifyError(error, { channel: "backend:shareModpack" });

    expect(info.code).toBe("GRB-409");
    expect(info.message).toBe(
      "Request failed with status code 409: The modpack already exists",
    );
  });

  it("ignores an html error page as a reason", () => {
    const error = axiosError(502, "https://api.grubielauncher.com/modpacks") as any;
    error.response.data = "<html><body>502 Bad Gateway</body></html>";

    const info = classifyError(error);

    expect(info.message).toBe("Request failed with status code 502");
  });

  it("maps forgecdn 403 to curseforge", () => {
    const info = classifyError(
      axiosError(403, "https://mediafilez.forgecdn.net/files/1/2/mod.jar"),
    );

    expect(info.side).toBe("curseforge");
    expect(info.cause).toBe("forbidden");
    expect(info.code).toBe("CF-403");
  });

  it("reads a CurseForge 401 as a key wall, not as the player's sign-in", () => {
    const info = classifyError(
      axiosError(401, "https://edge.forgecdn.net/files/1/2/mod.jar"),
    );

    expect(info.side).toBe("curseforge");
    expect(info.cause).toBe("keyRequired");
    expect(info.code).toBe("CF-401");

    const fromBatch = classifyError("Request failed with status code 401", {
      url: "https://edge.forgecdn.net/files/1/2/mod.jar",
    });
    expect(fromBatch.cause).toBe("keyRequired");

    expect(
      classifyError(axiosError(401, "https://api.grubielauncher.com/users/me"))
        .cause,
    ).toBe("unauthorized");
  });

  it("treats dns failures as a network problem", () => {
    const info = classifyError({
      code: "ENOTFOUND",
      message: "getaddrinfo ENOTFOUND api.modrinth.com",
    });

    expect(info.side).toBe("network");
    expect(info.cause).toBe("dns");
    expect(info.code).toBe("NET-DNS");
  });

  it("detects a full disk", () => {
    const info = classifyError({
      code: "ENOSPC",
      message: "ENOSPC: no space left on device, write",
    });

    expect(info.side).toBe("disk");
    expect(info.cause).toBe("diskFull");
    expect(info.code).toBe("DISK-FULL");
  });

  it("detects busy files behind a plain string message", () => {
    const info = classifyError(
      "Error: EBUSY: resource busy or locked, unlink 'mods/test.jar'",
    );

    expect(info.side).toBe("disk");
    expect(info.cause).toBe("fileBusy");
  });

  it("detects a checksum mismatch", () => {
    const info = classifyError(
      new Error("Checksum mismatch for fabric-api.jar (expected sha1)"),
    );

    expect(info.cause).toBe("checksum");
  });

  it("detects blocked mods that require a manual download", () => {
    const info = classifyError(new Error("Manual download required"));

    expect(info.cause).toBe("blockedMod");
  });

  it("explains a local file the launcher is not allowed to read", () => {
    const info = classifyError(
      "Refused local source outside allowed roots: D:\\Millida\\mods\\a.jar",
    );

    expect(info.cause).toBe("pathPolicy");
    expect(info.side).toBe("launcher");
  });

  it("reports a local source that disappeared as a missing file", () => {
    const info = classifyError(
      "ENOENT: local source file is missing: D:\\Millida\\mods\\a.jar",
    );

    expect(info.cause).toBe("fileMissing");
  });

  it("recognizes a Mac without Rosetta as its own cause", () => {
    const info = classifyError(
      new Error(
        "Rosetta 2 is not installed: this Java runs on Apple Silicon only through it",
      ),
    );

    expect(info.cause).toBe("rosettaMissing");
    expect(info.side).toBe("game");
    expect(info.code).toBe("GAME-ROSETTA");
  });

  it("keeps cancellations recognizable", () => {
    expect(classifyError(new Error("AbortError")).cause).toBe("cancelled");
  });

  it("reads a failed voice signal connection as a network problem", () => {
    const timedOut = classifyError(
      new Error("could not establish signal connection: Abort handler called"),
      { side: "grubie" },
    );
    expect(timedOut.cause).toBe("timeout");
    expect(timedOut.code).toBe("GRB-TIMEOUT");

    const blocked = classifyError(
      new Error("could not establish signal connection: Failed to fetch"),
      { side: "grubie" },
    );
    expect(blocked.cause).toBe("refused");
    expect(
      isTransientNetworkFailure(
        new Error("could not establish signal connection: websocket error"),
      ),
    ).toBe(true);
  });

  // GRB-YCRF-0VPP, GRB-N13S-61KF: the headers said 200, then the body was cut
  // off. That is a dropped connection, not a rejected request.
  it("treats a body cut off after a success as a dropped connection", () => {
    const streamAborted = classifyError({
      isAxiosError: true,
      code: "ERR_BAD_RESPONSE",
      message: "stream has been aborted",
      config: { url: "https://cdn.grubielauncher.com/themes/a.zip" },
      response: { status: 200 },
    });
    expect(streamAborted.cause).toBe("reset");
    expect(streamAborted.side).toBe("network");
    expect(streamAborted.code).not.toContain("400");

    const reset = classifyError({
      isAxiosError: true,
      code: "ECONNRESET",
      message: "aborted",
      config: { url: "https://api.grubielauncher.com/yggdrasil" },
      response: { status: 200 },
    });
    expect(reset.cause).toBe("reset");
  });

  it("asks a read again when its body was cut off, never a write", () => {
    const cutOff = (method: string) => ({
      isAxiosError: true,
      code: "ECONNRESET",
      message: "aborted",
      config: { url: "https://api.grubielauncher.com/yggdrasil", method },
      response: { status: 200 },
    });
    expect(isTransientNetworkFailure(cutOff("get"))).toBe(true);
    expect(isTransientNetworkFailure(cutOff("post"))).toBe(false);
    expect(
      isTransientNetworkFailure(
        axiosError(503, "https://api.grubielauncher.com/yggdrasil"),
      ),
    ).toBe(false);
  });

  it("honours an explicit side from the context", () => {
    const info = classifyError(new Error("boom"), { side: "elyby" });

    expect(info.side).toBe("elyby");
    expect(info.code).toBe("ELY-UNKNOWN");
  });

  it("attributes a batch download failure to the host that actually failed", () => {
    const info = classifyError(
      new Error(
        "Failed to download 1 file(s): fabric.json from https://meta.fabricmc.net",
      ),
    );

    expect(info.side).toBe("loader");
  });

  it("treats a dropped connection as worth one more try", () => {
    expect(isTransientNetworkFailure({ code: "ECONNRESET" })).toBe(true);
    expect(isTransientNetworkFailure({ code: "ETIMEDOUT" })).toBe(true);
    expect(isTransientNetworkFailure({ code: "ERR_NETWORK" })).toBe(true);
  });

  it("never retries an answer the server actually gave", () => {
    expect(
      isTransientNetworkFailure({
        code: "ECONNRESET",
        response: { status: 409 },
      }),
    ).toBe(false);
    expect(isTransientNetworkFailure({ response: { status: 400 } })).toBe(false);
    expect(
      isTransientNetworkFailure({ code: "ENOTFOUND", response: { status: 404 } }),
    ).toBe(false);
    expect(isTransientNetworkFailure(new Error("boom"))).toBe(false);
    expect(isTransientNetworkFailure({ code: "ENOSPC" })).toBe(false);
  });

  it("separates an unreachable source from an honest empty answer", () => {
    expect(isSourceUnreachable({ isAxiosError: true, code: "ECONNREFUSED" })).toBe(
      true,
    );
    expect(isSourceUnreachable({ isAxiosError: true, code: "ENOTFOUND" })).toBe(true);
    expect(
      isSourceUnreachable({ isAxiosError: true, response: { status: 503 } }),
    ).toBe(true);
    expect(
      isSourceUnreachable({ isAxiosError: true, response: { status: 404 } }),
    ).toBe(false);
    expect(
      isSourceUnreachable({ isAxiosError: true, response: { status: 403 } }),
    ).toBe(false);
    expect(isSourceUnreachable(new Error("bad json"))).toBe(false);
  });

  it("keeps the channel for later correlation", () => {
    const info = classifyError(new Error("boom"), {
      channel: "backend:getModpack",
    });

    expect(info.channel).toBe("backend:getModpack");
  });
});
