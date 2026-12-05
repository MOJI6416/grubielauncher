import { beforeEach, describe, expect, it, vi } from "vitest";

const getMock = vi.fn();
const postMock = vi.fn();

vi.mock("axios", () => ({
  default: {
    get: (...args: unknown[]) => getMock(...args),
    post: (...args: unknown[]) => postMock(...args),
    isAxiosError: (value: unknown) =>
      Boolean((value as { isAxiosError?: boolean })?.isAxiosError),
  },
}));

vi.mock("../utilities/axiosLog", () => ({ logAxiosError: vi.fn() }));

import {
  authenticateYggdrasil,
  normalizeServerRoot,
  parseServerAddress,
  resolveYggdrasilServer,
  YGGDRASIL_INVALID_ADDRESS,
  YGGDRASIL_INVALID_CREDENTIALS,
  YGGDRASIL_NOT_A_SERVER,
  YGGDRASIL_UNREACHABLE,
  YGGDRASIL_USE_ELYBY,
  YGGDRASIL_USE_LITTLESKIN,
} from "./Yggdrasil";

const metadata = {
  meta: {
    serverName: "Skin Example",
    links: { homepage: "https://skin.example.com/", register: "https://skin.example.com/auth/register" },
    "feature.non_email_login": true,
  },
  skinDomains: ["skin.example.com"],
  signaturePublickey: "-----BEGIN PUBLIC KEY-----\nKEY\n-----END PUBLIC KEY-----",
};

function response(url: string, data: unknown, headers: Record<string, string> = {}) {
  return { data, headers, request: { res: { responseUrl: url } } };
}

function axiosError(status?: number, data?: unknown, code?: string) {
  return Object.assign(new Error("Request failed"), {
    isAxiosError: true,
    code,
    response: status ? { status, data } : undefined,
  });
}

describe("parseServerAddress", () => {
  it("reads the drag-and-drop link authlib-injector defines", () => {
    expect(
      parseServerAddress(
        `authlib-injector:yggdrasil-server:${encodeURIComponent("https://skin.example.com/api/yggdrasil")}`,
      ),
    ).toBe("https://skin.example.com/api/yggdrasil");
  });

  it("takes a bare host and upgrades plain http", () => {
    expect(parseServerAddress("skin.example.com")).toBe("https://skin.example.com/");
    expect(parseServerAddress("http://skin.example.com/api")).toBe("https://skin.example.com/api");
  });

  it("refuses what is not a web address", () => {
    expect(parseServerAddress("")).toBeNull();
    expect(parseServerAddress("ftp://skin.example.com")).toBeNull();
    expect(parseServerAddress("https://user:pass@skin.example.com")).toBeNull();
  });
});

describe("normalizeServerRoot", () => {
  it("writes the API root the way the API expects it", () => {
    expect(normalizeServerRoot("https://Skin.Example.com:443/api/yggdrasil/")).toBe(
      "https://skin.example.com/api/yggdrasil",
    );
    expect(normalizeServerRoot("http://skin.example.com/api")).toBeNull();
    expect(normalizeServerRoot("https://intranet/api")).toBeNull();
  });
});

describe("resolveYggdrasilServer", () => {
  beforeEach(() => {
    getMock.mockReset();
  });

  it("follows the API location the site points to", async () => {
    getMock
      .mockResolvedValueOnce(
        response("https://skin.example.com/", "<html></html>", {
          "x-authlib-injector-api-location": "/api/yggdrasil/",
        }),
      )
      .mockResolvedValueOnce(response("https://skin.example.com/api/yggdrasil/", metadata));

    const server = await resolveYggdrasilServer("skin.example.com");

    expect(getMock).toHaveBeenLastCalledWith(
      "https://skin.example.com/api/yggdrasil/",
      expect.anything(),
    );
    expect(server).toEqual({
      url: "https://skin.example.com/api/yggdrasil",
      name: "Skin Example",
      nonEmailLogin: true,
      homepage: "https://skin.example.com/",
      register: "https://skin.example.com/auth/register",
    });
  });

  it("does not ask again when the address already is the API root", async () => {
    getMock.mockResolvedValueOnce(
      response("https://skin.example.com/api/yggdrasil", metadata, {
        "x-authlib-injector-api-location": "https://skin.example.com/api/yggdrasil/",
      }),
    );

    const server = await resolveYggdrasilServer("https://skin.example.com/api/yggdrasil");

    expect(getMock).toHaveBeenCalledTimes(1);
    expect(server.url).toBe("https://skin.example.com/api/yggdrasil");
  });

  it("names the host when the server has no name", async () => {
    getMock.mockResolvedValueOnce(
      response("https://auth.example.org/", { signaturePublickey: "KEY" }),
    );

    const server = await resolveYggdrasilServer("auth.example.org");

    expect(server).toEqual({ url: "https://auth.example.org", name: "auth.example.org", nonEmailLogin: false });
  });

  it("tells a site without authlib-injector from an unreachable one", async () => {
    getMock.mockResolvedValueOnce(response("https://example.com/", "<html></html>"));
    await expect(resolveYggdrasilServer("example.com")).rejects.toThrow(YGGDRASIL_NOT_A_SERVER);

    getMock.mockRejectedValueOnce(axiosError(404));
    await expect(resolveYggdrasilServer("example.com")).rejects.toThrow(YGGDRASIL_NOT_A_SERVER);

    getMock.mockRejectedValueOnce(axiosError(undefined, undefined, "ENOTFOUND"));
    await expect(resolveYggdrasilServer("example.com")).rejects.toThrow(YGGDRASIL_UNREACHABLE);

    await expect(resolveYggdrasilServer("not a host")).rejects.toThrow(YGGDRASIL_INVALID_ADDRESS);
  });

  it("sends LittleSkin and Ely.by to their own sign-in", async () => {
    getMock.mockResolvedValueOnce(response("https://littleskin.cn/api/yggdrasil", metadata));
    await expect(resolveYggdrasilServer("https://littleskin.cn/api/yggdrasil")).rejects.toThrow(
      YGGDRASIL_USE_LITTLESKIN,
    );

    getMock.mockResolvedValueOnce(
      response("https://account.ely.by/api/authlib-injector", metadata),
    );
    await expect(
      resolveYggdrasilServer("https://account.ely.by/api/authlib-injector"),
    ).rejects.toThrow(YGGDRASIL_USE_ELYBY);
  });
});

describe("authenticateYggdrasil", () => {
  beforeEach(() => {
    postMock.mockReset();
  });

  it("signs in on the chosen server", async () => {
    postMock.mockResolvedValue({
      data: {
        accessToken: "token",
        clientToken: "client",
        selectedProfile: { id: "0123456789abcdef0123456789abcdef", name: "Steve" },
        availableProfiles: [{ id: "0123456789abcdef0123456789abcdef", name: "Steve" }],
      },
    });

    const result = await authenticateYggdrasil(
      "https://skin.example.com/api/yggdrasil",
      "steve@example.com",
      "hunter2",
    );

    expect(postMock).toHaveBeenCalledWith(
      "https://skin.example.com/api/yggdrasil/authserver/authenticate",
      expect.objectContaining({ username: "steve@example.com", password: "hunter2" }),
      expect.objectContaining({ maxRedirects: 0 }),
    );
    expect(result.selectedProfile).toEqual({ id: "0123456789abcdef0123456789abcdef", name: "Steve" });
  });

  it("reports a wrong password without the request in the error", async () => {
    postMock.mockRejectedValue(axiosError(403, { error: "ForbiddenOperationException" }));

    await expect(
      authenticateYggdrasil("https://skin.example.com/api/yggdrasil", "steve", "hunter2"),
    ).rejects.toThrow(YGGDRASIL_INVALID_CREDENTIALS);
  });

  it("never sends a password to an address that is not an https root", async () => {
    await expect(
      authenticateYggdrasil("http://skin.example.com/api", "steve", "hunter2"),
    ).rejects.toThrow(YGGDRASIL_INVALID_ADDRESS);
    expect(postMock).not.toHaveBeenCalled();
  });
});
