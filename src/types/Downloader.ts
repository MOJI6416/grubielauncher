import type { ModrinthDownloadMeta } from "../shared/modrinthDownloadMeta";

export interface DownloadItem {
  url: string;
  destination: string;
  group: string;
  sha1?: string;
  checksum?: string;
  checksumType?: "sha1" | "sha256";
  size?: number;
  modrinthMeta?: ModrinthDownloadMeta;
  options?: {
    extract?: boolean;
    extractFolder?: string;
    extractDelete?: boolean;
    keepExistingWorlds?: boolean;
    silent?: boolean;
    maxBytes?: number;
    trustSize?: boolean;
  };
}

export interface DownloaderInfo {
  totalItems: number;
  completedItems: number;
  failedItems: number;
  progressPercent: number;
  currentGroup?: string;
  currentFileName?: string;
  downloadSpeed?: number;
  estimatedTimeRemaining?: number;
  totalBytes: number;
  downloadedBytes: number;
  checking?: { done: number; total: number };
}

export interface DownloaderFailureItem {
  fileName: string;
  destination: string;
  url: string;
  group: string;
  error: string;
}

export interface DownloaderFailuresInfo {
  totalItems: number;
  completedItems: number;
  failedItems: number;
  failures: DownloaderFailureItem[];
  versionName?: string;
}
