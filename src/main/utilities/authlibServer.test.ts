import fs from "fs";
import os from "os";
import path from "path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getYggdrasilMetadataMock = vi.fn();
const axiosGetMock = vi.fn();
const userData = fs.mkdtempSync(path.join(os.tmpdir(), "authlib-cache-"));

vi.mock("electron", () => ({
  app: { getPath: () => userData },
}));

vi.mock("./apiHost", () => ({
  getApiBaseUrl: () => "https://api.grubielauncher.com",
}));

vi.mock("../services/Backend", () => ({
  Backend: class {
    getYggdrasilMetadata = getYggdrasilMetadataMock;
  },
}));

vi.mock("axios", () => ({
  default: { get: (...args: unknown[]) => axiosGetMock(...args) },
}));

import {
  encodeAuthlibMetadata,
  fallbackAuthlibUrl,
  resetAuthlibCacheForTests,
  resolveAuthlibServer,
} from "./authlibServer";

const metadata = {
  meta: { serverName: "Grubie Launcher" },
  skinDomains: ["cdn.grubielauncher.com"],
  signaturePublickey: "-----BEGIN PUBLIC KEY-----\nKEY\n-----END PUBLIC KEY-----",
};

function decode(value: string): unknown {
  return JSON.parse(Buffer.from(value, "base64").toString("utf8"));
}

describe("encodeAuthlibMetadata", () => {
  it("encodes metadata that carries a signature key", () => {
    const encoded = encodeAuthlibMetadata(metadata);
    expect(encoded && decode(encoded)).toEqual(metadata);
  });

  it("rejects responses that are not authlib-injector metadata", () => {
    expect(encodeAuthlibMetadata(null)).toBeNull();
    expect(encodeAuthlibMetadata("<!DOCTYPE html>")).toBeNull();
    expect(encodeAuthlibMetadata([metadata])).toBeNull();
    expect(encodeAuthlibMetadata({ meta: {} })).toBeNull();
  });
});

describe("resolveAuthlibServer", () => {
  beforeEach(() => {
    getYggdrasilMetadataMock.mockReset();
    axiosGetMock.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    fs.rmSync(path.join(userData, "authlib-metadata.json"), { force: true });
    resetAuthlibCacheForTests();
  });

  it("uses the Grubie API host that answered, including the direct route", async () => {
    getYggdrasilMetadataMock.mockResolvedValue({
      baseUrl: "https://direct.grubielauncher.com",
      metadata,
    });

    const server = await resolveAuthlibServer("discord");

    expect(server?.url).toBe("https://direct.grubielauncher.com/yggdrasil");
    expect(server && decode(server.prefetched)).toEqual(metadata);
  });

  it("returns null when Grubie metadata is unavailable", async () => {
    getYggdrasilMetadataMock.mockResolvedValue(null);
    expect(await resolveAuthlibServer("discord")).toBeNull();
  });

  it("prefetches Ely.by metadata from its authlib-injector API", async () => {
    axiosGetMock.mockResolvedValue({ data: metadata });

    const server = await resolveAuthlibServer("elyby");

    expect(axiosGetMock).toHaveBeenCalledWith(
      "https://account.ely.by/api/authlib-injector",
      expect.objectContaining({ timeout: expect.any(Number) }),
    );
    expect(server?.url).toBe("https://account.ely.by/api/authlib-injector");
  });

  it("prefetches LittleSkin metadata from its Yggdrasil API root", async () => {
    axiosGetMock.mockResolvedValue({ data: metadata });

    const server = await resolveAuthlibServer("littleskin");

    expect(axiosGetMock).toHaveBeenCalledWith(
      "https://littleskin.cn/api/yggdrasil",
      expect.objectContaining({ timeout: expect.any(Number) }),
    );
    expect(server?.url).toBe("https://littleskin.cn/api/yggdrasil");
    expect(server && decode(server.prefetched)).toEqual(metadata);
  });

  it("prefetches a custom server from the root the account was made on", async () => {
    axiosGetMock.mockResolvedValue({ data: metadata });

    const server = await resolveAuthlibServer(
      "yggdrasil",
      "https://skin.example.com/api/yggdrasil",
    );

    expect(axiosGetMock).toHaveBeenCalledWith(
      "https://skin.example.com/api/yggdrasil",
      expect.objectContaining({ timeout: expect.any(Number) }),
    );
    expect(server?.url).toBe("https://skin.example.com/api/yggdrasil");
  });

  it("has nothing to prefetch for a custom account without a server", async () => {
    expect(await resolveAuthlibServer("yggdrasil")).toBeNull();
    expect(axiosGetMock).not.toHaveBeenCalled();
  });

  it("returns null when Ely.by is unreachable", async () => {
    axiosGetMock.mockRejectedValue(new Error("ETIMEDOUT"));
    expect(await resolveAuthlibServer("elyby")).toBeNull();
  });

  // GRB-Y515-BEV6, GRB-N13S-61KF: a network blip at launch left the agent with
  // nothing prefetched, and authlib-injector hung the game for good.
  it("falls back to the last good metadata when the server does not answer", async () => {
    getYggdrasilMetadataMock.mockResolvedValueOnce({
      baseUrl: "https://direct.grubielauncher.com",
      metadata,
    });
    await resolveAuthlibServer("discord");

    getYggdrasilMetadataMock.mockResolvedValueOnce(null);
    const server = await resolveAuthlibServer("discord");

    expect(server?.url).toBe("https://api.grubielauncher.com/yggdrasil");
    expect(server && decode(server.prefetched)).toEqual(metadata);
  });

  it("keeps the copy on disk for the next launcher session", async () => {
    axiosGetMock.mockResolvedValueOnce({ data: metadata });
    await resolveAuthlibServer("elyby");

    resetAuthlibCacheForTests();
    axiosGetMock.mockRejectedValueOnce(new Error("ETIMEDOUT"));
    const server = await resolveAuthlibServer("elyby");

    expect(server?.url).toBe("https://account.ely.by/api/authlib-injector");
    expect(server && decode(server.prefetched)).toEqual(metadata);
  });

  it("does not hand one custom server's copy to another", async () => {
    axiosGetMock.mockResolvedValueOnce({ data: metadata });
    await resolveAuthlibServer("yggdrasil", "https://a.example.com/api");

    axiosGetMock.mockRejectedValueOnce(new Error("ETIMEDOUT"));
    expect(
      await resolveAuthlibServer("yggdrasil", "https://b.example.com/api"),
    ).toBeNull();
  });

  it("ignores a broken copy on disk", async () => {
    fs.writeFileSync(path.join(userData, "authlib-metadata.json"), "{oops");
    getYggdrasilMetadataMock.mockResolvedValue(null);
    expect(await resolveAuthlibServer("discord")).toBeNull();
  });
});

describe("fallbackAuthlibUrl", () => {
  it("sends Grubie accounts to the API, not the site root", () => {
    expect(fallbackAuthlibUrl("discord")).toBe(
      "https://api.grubielauncher.com/yggdrasil",
    );
  });

  it("leaves other servers to their own defaults", () => {
    expect(fallbackAuthlibUrl("elyby")).toBeUndefined();
  });
});
