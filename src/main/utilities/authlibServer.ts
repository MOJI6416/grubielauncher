import axios from "axios";
import { app } from "electron";
import fs from "fs/promises";
import path from "path";
import { LITTLESKIN_YGGDRASIL_URL } from "@/shared/config";
import { Backend } from "../services/Backend";
import { getApiBaseUrl } from "./apiHost";

export const AUTHLIB_PREFETCHED_PROPERTY =
  "-Dauthlibinjector.yggdrasil.prefetched";

const METADATA_TIMEOUT_MS = 8000;
const ELYBY_API_URL = "https://account.ely.by/api/authlib-injector";

export interface AuthlibServer {
  url: string;
  prefetched: string;
}

export function encodeAuthlibMetadata(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata))
    return null;

  const { signaturePublickey } = metadata as { signaturePublickey?: unknown };
  if (typeof signaturePublickey !== "string" || !signaturePublickey)
    return null;

  return Buffer.from(JSON.stringify(metadata), "utf8").toString("base64");
}

async function fetchGrubieServer(): Promise<AuthlibServer | null> {
  const result = await new Backend().getYggdrasilMetadata(METADATA_TIMEOUT_MS);
  if (!result) return null;

  const prefetched = encodeAuthlibMetadata(result.metadata);
  return prefetched ? { url: `${result.baseUrl}/yggdrasil`, prefetched } : null;
}

async function fetchPublicServer(url: string): Promise<AuthlibServer | null> {
  try {
    const response = await axios.get(url, {
      timeout: METADATA_TIMEOUT_MS,
    });
    const prefetched = encodeAuthlibMetadata(response.data);
    return prefetched ? { url, prefetched } : null;
  } catch {
    return null;
  }
}

export type AuthlibAccountType =
  | "elyby"
  | "discord"
  | "littleskin"
  | "yggdrasil";

// The last metadata each auth server answered with, kept in memory and in
// userData. authlib-injector itself fetches metadata with no timeouts at all:
// handed only an address during a network blip, it hung the game before
// Minecraft started, for good (GRB-Y515-BEV6, GRB-N13S-61KF). Metadata is the
// server's name, skin domains and signature key — it does not change between
// launches, so yesterday's copy is as good as a fresh one and lets the agent
// start without touching the network.
const CACHE_FILE = "authlib-metadata.json";
let memoryCache: Record<string, AuthlibServer> | null = null;

function cacheKey(
  accountType: AuthlibAccountType,
  customServer?: string,
): string {
  return accountType === "yggdrasil"
    ? `yggdrasil|${customServer || ""}`
    : accountType;
}

function cachePath(): string | null {
  try {
    const userData = app?.getPath?.("userData");
    return userData ? path.join(userData, CACHE_FILE) : null;
  } catch {
    return null;
  }
}

function isCachedServer(value: unknown): value is AuthlibServer {
  if (!value || typeof value !== "object") return false;
  const { url, prefetched } = value as Partial<AuthlibServer>;
  return (
    typeof url === "string" &&
    !!url &&
    typeof prefetched === "string" &&
    !!prefetched
  );
}

async function readCache(): Promise<Record<string, AuthlibServer>> {
  if (memoryCache) return memoryCache;

  const file = cachePath();
  const loaded: Record<string, AuthlibServer> = {};
  if (file) {
    try {
      const parsed = JSON.parse(await fs.readFile(file, "utf8"));
      if (parsed && typeof parsed === "object") {
        for (const [key, value] of Object.entries(parsed)) {
          if (isCachedServer(value)) loaded[key] = value;
        }
      }
    } catch {
      // No copy yet, or a broken one: the next good answer replaces it.
    }
  }

  memoryCache = loaded;
  return loaded;
}

async function rememberServer(key: string, server: AuthlibServer) {
  const cache = await readCache();
  const previous = cache[key];
  cache[key] = server;
  if (
    previous?.url === server.url &&
    previous?.prefetched === server.prefetched
  )
    return;

  const file = cachePath();
  if (!file) return;
  try {
    await fs.writeFile(file, JSON.stringify(cache), "utf8");
  } catch (error) {
    console.warn("[authlib] could not save the metadata copy", error);
  }
}

async function fetchServer(
  accountType: AuthlibAccountType,
  customServer?: string,
): Promise<AuthlibServer | null> {
  if (accountType === "discord") return fetchGrubieServer();
  if (accountType === "yggdrasil")
    return customServer ? fetchPublicServer(customServer) : null;
  return fetchPublicServer(
    accountType === "littleskin" ? LITTLESKIN_YGGDRASIL_URL : ELYBY_API_URL,
  );
}

export async function resolveAuthlibServer(
  accountType: AuthlibAccountType,
  customServer?: string,
): Promise<AuthlibServer | null> {
  const key = cacheKey(accountType, customServer);
  const server = await fetchServer(accountType, customServer);
  if (server) {
    await rememberServer(key, server);
    return server;
  }

  const saved = (await readCache())[key];
  if (saved) {
    console.warn(
      `[authlib] could not prefetch ${accountType} metadata, using the saved copy`,
    );
    // Grubie's API answers on two hosts; the one the launcher is using now is
    // the better bet than the one that answered last time.
    return accountType === "discord"
      ? { ...saved, url: `${getApiBaseUrl()}/yggdrasil` }
      : saved;
  }

  console.warn(
    `[authlib] could not prefetch ${accountType} metadata, authlib-injector will fetch it itself`,
  );
  return null;
}

// Where authlib-injector goes on its own when nothing could be prefetched.
// For Grubie accounts that is the API, not the site root: the root only
// redirects to it (ALI header) and costs authlib-injector, which has no
// timeouts, one more request that can hang.
export function fallbackAuthlibUrl(
  accountType: AuthlibAccountType,
): string | undefined {
  return accountType === "discord" ? `${getApiBaseUrl()}/yggdrasil` : undefined;
}

export function resetAuthlibCacheForTests(): void {
  memoryCache = null;
}
