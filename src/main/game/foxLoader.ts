import type { IVersionManifest } from "@/types/IVersionManifest";
import type { LoaderVersion } from "@/types/VersionsService";
import { FOXLOADER_MAIN_CLASS, foxLoaderJarVersion } from "@/shared/foxLoader";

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
