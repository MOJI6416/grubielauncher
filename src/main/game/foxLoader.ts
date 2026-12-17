import path from "path";
import fs from "fs-extra";
import type { DownloadItem } from "@/types/Downloader";
import type { IVersionManifest } from "@/types/IVersionManifest";
import type { LoaderVersion } from "@/types/VersionsService";
import {
  FOXLOADER_MAIN_CLASS,
  foxLoaderJarVersion,
  foxLoaderLibraryPath,
  type FoxLoaderRuntimeFile,
} from "@/shared/foxLoader";

const LAUNCHWRAPPER_LIBRARIES =
  /^(?:net\.minecraft:launchwrapper|net\.sf\.jopt-simple:jopt-simple|org\.ow2\.asm:asm-all):/;

// FoxLoader downloads its own libraries and ReIndev on the first start, with a
// connect timeout but no read timeout: a stalled transfer hung the game for
// good (GRB-YCRF-0VPP). After 30 s of silence the download now fails instead,
// the crash card says why, and the next start resumes from the files kept.
export const FOXLOADER_JVM_ARGUMENTS = [
  "-Dsun.net.client.defaultReadTimeout=30000",
];

export function assertFoxLoaderBuild(build: LoaderVersion): LoaderVersion {
  if (foxLoaderJarVersion(build.url) !== build.id) {
    throw new Error(`Refused untrusted FoxLoader download url: ${String(build.url)}`);
  }
  return build;
}

export function applyFoxLoaderLayer(
  manifest: IVersionManifest,
  build: LoaderVersion,
): IVersionManifest {
  return {
    ...manifest,
    id: build.id,
    mainClass: FOXLOADER_MAIN_CLASS,
    libraries: manifest.libraries.filter(
      (library) => !LAUNCHWRAPPER_LIBRARIES.test(library.name),
    ),
    downloads: {
      ...manifest.downloads,
      client: { url: build.url, sha1: "", size: 0 },
    },
  };
}

export function hasFoxLoaderLayer(
  manifest: IVersionManifest | undefined,
  loaderVersionId: string,
): boolean {
  return (
    manifest?.mainClass === FOXLOADER_MAIN_CLASS && manifest.id === loaderVersionId
  );
}

export function foxLoaderRuntimeDownloads(
  librariesPath: string,
  files: readonly FoxLoaderRuntimeFile[],
): DownloadItem[] {
  return files.map((file) => ({
    url: file.url,
    destination: path.join(librariesPath, ...foxLoaderLibraryPath(file.name).split("/")),
    checksum: file.sha256,
    checksumType: "sha256",
    size: file.size,
    group: "libraries",
  }));
}

export async function missingFoxLoaderRuntime(
  items: DownloadItem[],
): Promise<DownloadItem[]> {
  const present = await Promise.all(
    items.map(async (item) => {
      const stats = await fs.stat(item.destination).catch(() => null);
      return stats?.isFile() === true && stats.size === item.size;
    }),
  );
  return items.filter((_, index) => !present[index]);
}
