import axios from "axios";
import { LITTLESKIN_YGGDRASIL_URL } from "@/shared/config";
import { Backend } from "../services/Backend";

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

export async function resolveAuthlibServer(
  accountType: AuthlibAccountType,
  customServer?: string,
): Promise<AuthlibServer | null> {
  const server =
    accountType === "discord"
      ? await fetchGrubieServer()
      : accountType === "yggdrasil"
        ? customServer
          ? await fetchPublicServer(customServer)
          : null
        : await fetchPublicServer(
            accountType === "littleskin"
              ? LITTLESKIN_YGGDRASIL_URL
              : ELYBY_API_URL,
          );

  if (!server) {
    console.warn(
      `[authlib] could not prefetch ${accountType} metadata, authlib-injector will fetch it itself`,
    );
  }

  return server;
}
