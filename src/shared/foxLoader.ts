import type { LoaderVersion } from "@/types/VersionsService";
import { shipsOwnClientJar } from "./btaLoader";

export const FOXLOADER_MINECRAFT_VERSION = "b1.7.3";

export const FOXLOADER_MAIN_CLASS = "com.fox2code.foxloader.launcher.ClientMain";

export const FOXLOADER_RELEASES_URL =
  "https://api.github.com/repos/Fox2Code/FoxLoader/releases?per_page=100";

const MAVEN_LOADER = "https://cdn.fox2code.com/maven/com/fox2code/FoxLoader/loader";

export const FOXLOADER_MAVEN_METADATA_URL = `${MAVEN_LOADER}/maven-metadata.xml`;

const RELEASE_JAR_URL =
  /^https:\/\/github\.com\/Fox2Code\/FoxLoader\/releases\/download\/([0-9A-Za-z][0-9A-Za-z._+-]*)\/[0-9A-Za-z][0-9A-Za-z._+-]*\.jar$/;
const MAVEN_JAR_URL =
  /^https:\/\/cdn\.fox2code\.com\/maven\/com\/fox2code\/FoxLoader\/loader\/([0-9A-Za-z][0-9A-Za-z._+-]*)\/loader-([0-9A-Za-z][0-9A-Za-z._+-]*)\.jar$/;
const VERSION_ID = /^[0-9A-Za-z][0-9A-Za-z._+-]{0,127}$/;
const SUPPORTED_MAJOR = 2;

interface FoxLoaderAsset {
  name?: unknown;
  browser_download_url?: unknown;
}

interface FoxLoaderRelease {
  tag_name?: unknown;
  draft?: unknown;
  assets?: unknown;
}

export function replacesClientJar(loader: unknown): boolean {
  return shipsOwnClientJar(loader) || loader === "foxloader";
}

export function foxLoaderJarVersion(url: unknown): string | null {
  if (typeof url !== "string") return null;

  const release = RELEASE_JAR_URL.exec(url);
  if (release) return release[1];

  const maven = MAVEN_JAR_URL.exec(url);
  return maven && maven[1] === maven[2] ? maven[1] : null;
}

function isSupportedVersion(id: string): boolean {
  return VERSION_ID.test(id) && Number(/^(\d+)\./.exec(id)?.[1]) === SUPPORTED_MAJOR;
}

function clientJarOf(release: FoxLoaderRelease, id: string): string | null {
  const assets = Array.isArray(release.assets)
    ? (release.assets as FoxLoaderAsset[])
    : [];
  const byName = new Map(
    assets
      .filter(
        (asset) =>
          typeof asset?.name === "string" &&
          typeof asset.browser_download_url === "string",
      )
      .map((asset) => [
        String(asset.name).toLowerCase(),
        String(asset.browser_download_url),
      ]),
  );

  const name = id.toLowerCase();
  const url =
    byName.get(`foxloader-${name}.jar`) ??
    byName.get(`foxloader-${name}-installer.jar`);
  return url && foxLoaderJarVersion(url) === id ? url : null;
}

export function listFoxLoaderVersions(releases: unknown): LoaderVersion[] {
  if (!Array.isArray(releases)) return [];

  const versions: LoaderVersion[] = [];
  for (const release of releases as FoxLoaderRelease[]) {
    if (!release || release.draft === true) continue;

    const id = typeof release.tag_name === "string" ? release.tag_name.trim() : "";
    if (!isSupportedVersion(id)) continue;

    const url = clientJarOf(release, id);
    if (url && !versions.some((version) => version.id === id)) {
      versions.push({ id, url });
    }
  }

  return versions;
}

export function foxLoaderMavenVersion(metadata: unknown): LoaderVersion | null {
  if (typeof metadata !== "string") return null;

  const id = /<release>\s*([^<\s]+)\s*<\/release>/.exec(metadata)?.[1] ?? "";
  if (!isSupportedVersion(id)) return null;

  return { id, url: `${MAVEN_LOADER}/${id}/loader-${id}.jar` };
}
export interface FoxLoaderRuntimeFile {
  name: string;
  url: string;
  sha256: string;
  size: number;
}

const MAVEN_CENTRAL = "https://repo1.maven.org/maven2";
const FABRIC_MAVEN = "https://maven.fabricmc.net";
const FOX2CODE_MAVEN = "https://cdn.fox2code.com/maven";
const SLEEPING_TOWN_MAVEN = "https://repo.sleeping.town";
const MAVEN_SEGMENT = /^[0-9A-Za-z][0-9A-Za-z._+-]*$/;

export function foxLoaderLibraryPath(name: string): string {
  const parts = name.split(":");
  if (parts.length !== 3 || !parts.every((part) => MAVEN_SEGMENT.test(part))) {
    throw new Error(`Invalid FoxLoader library name: ${name}`);
  }

  const [group, artifact, version] = parts;
  return `${group.replace(/\./g, "/")}/${artifact}/${version}/${artifact}-${version}.jar`;
}

function fromMaven(
  repository: string,
  name: string,
  sha256: string,
  size: number,
): FoxLoaderRuntimeFile {
  return {
    name,
    url: `${repository}/${foxLoaderLibraryPath(name)}`,
    sha256,
    size,
  };
}

const FOXLOADER_RUNTIME = new Map<string, readonly FoxLoaderRuntimeFile[]>([
  [
    "2.0-alpha40",
    [
      fromMaven(
        MAVEN_CENTRAL,
        "org.slf4j:slf4j-api:2.0.20",
        "7e1446499b359675d8aabe6af2de86b85e72ae8a2a932c0b40d0e5ba57097439",
        70255,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "org.ow2.asm:asm:9.11",
        "5fe3b469b8646e5bc53a897840952d63b712d4923d2a7a26aebc585f1fec7676",
        131056,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "org.ow2.asm:asm-tree:9.11",
        "da8ad24d0bf7efb0674a906f59a7d441692b641718371f3bce6762b191a169fd",
        51954,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "org.ow2.asm:asm-analysis:9.11",
        "a1421c20978ca0a330f241b17923a751a23fb1c9423fda1aba7591bb086b01d8",
        39663,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "org.ow2.asm:asm-commons:9.11",
        "fcff37e6a0227a9f5ee81a7c07f51249307fa15889b56a359ae6f773c164c22b",
        77917,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "org.ow2.asm:asm-util:9.11",
        "d5a23a677f31b8a7d2419895906e1fcbd9ac995beffb20944c8610c1bc377609",
        98078,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "com.google.code.gson:gson:2.10.1",
        "4241c14a7727c34feea6507ec801318a3d4a90f070e4525681079fb94ee4c593",
        283367,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "com.google.guava:guava:21.0",
        "972139718abc8a4893fa78cba8cf7b2c903f35c97aaf44fa3031b0669948b480",
        2521113,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "it.unimi.dsi:fastutil-core:8.5.19",
        "57ad7ac9f7aef23317446e996732236b18e1eaf07638c4325b6f464cf69c18ab",
        6648095,
      ),
      fromMaven(
        SLEEPING_TOWN_MAVEN,
        "com.unascribed:ears-api:1.4.7",
        "6482fe4f9473c1b49e0513684e95647a95dca289528b5fdcad3347c193500871",
        25303,
      ),
      fromMaven(
        SLEEPING_TOWN_MAVEN,
        "com.unascribed:ears-common:1.4.7",
        "8ec4fb89e30901abf1f9d35c5ed5ac4d0d57d212dc4f4260566b33fbc826ca0d",
        80316,
      ),
      fromMaven(
        FABRIC_MAVEN,
        "net.fabricmc:sponge-mixin:0.17.5+mixin.0.8.7",
        "03f0065023bfc3045d71bfb99872451d9ad5a0800a5a0dac34ab8c7d5c134f5d",
        1551593,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "io.github.llamalad7:mixinextras-common:0.5.5",
        "6aca5ce982d7924413c0a65fb8709735c09a59cc2354fc0430932549b5ca24ce",
        725859,
      ),
      fromMaven(
        FOX2CODE_MAVEN,
        "com.github.bawnorton.mixinsquared:mixinsquared-common:0.3.3",
        "5ae421a724f2cc9b06ade3da79fb3224e8073fdeac9a35df6f16ae59147a1abb",
        101936,
      ),
      fromMaven(
        FOX2CODE_MAVEN,
        "com.fox2code:ReBuild:1.1.0",
        "6bb4ac7ae84ec752e505c4dc885c003e2550baf4c327a5c9f9c44379a756e43d",
        17304,
      ),
      fromMaven(
        FOX2CODE_MAVEN,
        "com.fox2code.FoxEvents:core:1.3.1",
        "316fe03dae63f306e8462db752732b1e3359f23f8177fbc4fb02dbabf0271e01",
        19682,
      ),
      fromMaven(
        FOX2CODE_MAVEN,
        "com.fox2code:FoxFlexVer:1.1.0",
        "4cf356d6c05c1a7008d90500945df21e4bac32e3a09309efc012a5a373431c0b",
        16410,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "xyz.wagyourtail.jvmdowngrader:jvmdowngrader:1.3.6",
        "16587d404fc69e04ab9647e1ce138d63c393f295f3f43a74050c7b4f003da537",
        220640,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "xyz.wagyourtail.jvmdowngrader:jvmdowngrader-java-api:1.3.6",
        "d533215c52ab81a28dc88c6a9315e933ee3ac616a8c80b415cab400d98dcf044",
        1502493,
      ),
      {
        name: "net.silveros:reindev-slim:2.9_03",
        url: "https://cdn.fox2code.com/files/reindev-slim-2.9_03.jar",
        sha256:
          "05acb17ba6a4d4e4354fbc6ce49fe84bc489e08c16e75d9e6d8599d44a74f188",
        size: 24982614,
      },
      fromMaven(
        SLEEPING_TOWN_MAVEN,
        "blue.endless:jankson:2.0.0-SNAPSHOT-43",
        "c698bf0722a97c90332a9e36507ecb6b3de26f8708b8d9845123130d9f08add5",
        217603,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "com.moulberry:mixinconstraints:1.1.0",
        "67e1fca9cb518f8afb356105c7816587e02880c2acca3bbdb6e08c8e967fc1be",
        28116,
      ),
      fromMaven(
        MAVEN_CENTRAL,
        "org.fusesource.jansi:jansi:2.4.3",
        "ec168cf31c4c3849348dfff7a04e90170615f7784f1255ee6747b98a854c04c5",
        258321,
      ),
      {
        name: "maven.modrinth:spark:1.10.187-fabric",
        url: "https://cdn.modrinth.com/data/l6YH9Als/versions/e3hsPc1o/spark-1.10.187-fabric.jar",
        sha256:
          "3fc00663caa542b1e78333730609b4eb2568326628e3666a3938ad58cbc9acc6",
        size: 3838499,
      },
    ],
  ],
]);

export function foxLoaderRuntimeFiles(
  versionId: unknown,
): readonly FoxLoaderRuntimeFile[] {
  return (
    (typeof versionId === "string" && FOXLOADER_RUNTIME.get(versionId)) || []
  );
}
