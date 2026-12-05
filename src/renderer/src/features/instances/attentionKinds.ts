import type { VersionDiffence } from "./atoms";

export type AttentionKind =
  | "broken"
  | "sync"
  | "publishedAhead"
  | "modpack"
  | "loader"
  | "mods";

export interface AttentionInput {
  hasManifest: boolean;
  versionDiffence: VersionDiffence;
  isDownloaded: boolean;
  hasModpackUpdate: boolean;
  hasLoaderUpdate: boolean;
  modUpdates: number;
}

export function attentionKinds(input: AttentionInput): AttentionKind[] {
  const kinds: AttentionKind[] = [];

  if (!input.hasManifest) kinds.push("broken");
  if (input.versionDiffence === "old") {
    kinds.push(input.isDownloaded ? "sync" : "publishedAhead");
  }
  if (input.hasModpackUpdate) kinds.push("modpack");
  if (input.hasLoaderUpdate) kinds.push("loader");
  if (input.modUpdates > 0) kinds.push("mods");

  return kinds;
}
