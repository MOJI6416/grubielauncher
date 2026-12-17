import { describe, expect, it } from "vitest";
import {
  foxLoaderJarVersion,
  foxLoaderLibraryPath,
  foxLoaderMavenVersion,
  foxLoaderRuntimeFiles,
  listFoxLoaderVersions,
  replacesClientJar,
} from "./foxLoader";

const RELEASES = "https://github.com/Fox2Code/FoxLoader/releases/download";

function release(tag: string, ...files: string[]) {
  return {
    tag_name: tag,
    draft: false,
    assets: files.map((name) => ({
      name,
      browser_download_url: `${RELEASES}/${tag}/${name}`,
    })),
  };
}

describe("listFoxLoaderVersions", () => {
  it("takes the client jar under either name and keeps the release order", () => {
    expect(
      listFoxLoaderVersions([
        release(
          "2.0-alpha40",
          "foxloader-2.0-alpha40-mmc.zip",
          "foxloader-2.0-alpha40-server.jar",
          "foxloader-2.0-alpha40.jar",
        ),
        release(
          "2.0-alpha39",
          "foxloader-2.0-alpha39-installer.jar",
          "foxloader-2.0-alpha39-server.jar",
        ),
      ]),
    ).toEqual([
      {
        id: "2.0-alpha40",
        url: `${RELEASES}/2.0-alpha40/foxloader-2.0-alpha40.jar`,
      },
      {
        id: "2.0-alpha39",
        url: `${RELEASES}/2.0-alpha39/foxloader-2.0-alpha39-installer.jar`,
      },
    ]);
  });

  it("skips drafts, releases without a client jar and the ReIndev 2.8 line", () => {
    expect(
      listFoxLoaderVersions([
        { ...release("2.0-alpha41", "foxloader-2.0-alpha41.jar"), draft: true },
        release("2.0-alpha24", "foxloader-2.0-alpha24-server.jar"),
        release("1.3.3", "FoxLoader-1.3.3-installer.jar"),
      ]),
    ).toEqual([]);
    expect(listFoxLoaderVersions(null)).toEqual([]);
  });

  it("refuses a jar that lives outside the FoxLoader releases", () => {
    expect(
      listFoxLoaderVersions([
        {
          tag_name: "2.0-alpha40",
          assets: [
            {
              name: "foxloader-2.0-alpha40.jar",
              browser_download_url:
                "https://github.com/someone/FoxLoader/releases/download/2.0-alpha40/foxloader-2.0-alpha40.jar",
            },
          ],
        },
      ]),
    ).toEqual([]);
  });
});

describe("foxLoaderJarVersion", () => {
  it("reads the version from a release or maven address", () => {
    expect(
      foxLoaderJarVersion(`${RELEASES}/2.0-alpha40/foxloader-2.0-alpha40.jar`),
    ).toBe("2.0-alpha40");
    expect(
      foxLoaderJarVersion(
        "https://cdn.fox2code.com/maven/com/fox2code/FoxLoader/loader/2.0-alpha40/loader-2.0-alpha40.jar",
      ),
    ).toBe("2.0-alpha40");
  });

  it("rejects anything else", () => {
    expect(foxLoaderJarVersion("https://example.com/foxloader-2.0.jar")).toBeNull();
    expect(
      foxLoaderJarVersion(`${RELEASES}/2.0-alpha40/foxloader-2.0-alpha40-mmc.zip`),
    ).toBeNull();
    expect(
      foxLoaderJarVersion(`${RELEASES}/2.0-alpha40/../../../evil/x.jar`),
    ).toBeNull();
    expect(
      foxLoaderJarVersion(
        "https://cdn.fox2code.com/maven/com/fox2code/FoxLoader/loader/2.0-alpha40/loader-2.0-alpha39.jar",
      ),
    ).toBeNull();
    expect(foxLoaderJarVersion(undefined)).toBeNull();
  });
});

describe("foxLoaderMavenVersion", () => {
  it("offers the latest maven release when GitHub is out of reach", () => {
    expect(
      foxLoaderMavenVersion(
        "<metadata><versioning><release>2.0-alpha40</release></versioning></metadata>",
      ),
    ).toEqual({
      id: "2.0-alpha40",
      url: "https://cdn.fox2code.com/maven/com/fox2code/FoxLoader/loader/2.0-alpha40/loader-2.0-alpha40.jar",
    });
    expect(foxLoaderMavenVersion("<metadata></metadata>")).toBeNull();
    expect(foxLoaderMavenVersion(null)).toBeNull();
  });
});

describe("replacesClientJar", () => {
  it("marks the loaders whose game jar belongs to the loader build", () => {
    expect(replacesClientJar("foxloader")).toBe(true);
    expect(replacesClientJar("bta-babric")).toBe(true);
    expect(replacesClientJar("babric")).toBe(false);
    expect(replacesClientJar("vanilla")).toBe(false);
  });
});

function dependencyHelperPostUrl(name: string): string {
  const keys = name.split(":");
  return `${keys[0].replace(/\./g, "/")}/${keys[1]}/${keys[2]}/${keys[1]}-${keys[2]}.jar`;
}

const ALPHA40_REPOSITORIES = new Map([
  ["org.slf4j:slf4j-api:2.0.20", "https://repo1.maven.org/maven2"],
  ["org.ow2.asm:asm:9.11", "https://repo1.maven.org/maven2"],
  ["org.ow2.asm:asm-tree:9.11", "https://repo1.maven.org/maven2"],
  ["org.ow2.asm:asm-analysis:9.11", "https://repo1.maven.org/maven2"],
  ["org.ow2.asm:asm-commons:9.11", "https://repo1.maven.org/maven2"],
  ["org.ow2.asm:asm-util:9.11", "https://repo1.maven.org/maven2"],
  ["com.google.code.gson:gson:2.10.1", "https://repo1.maven.org/maven2"],
  ["com.google.guava:guava:21.0", "https://repo1.maven.org/maven2"],
  ["it.unimi.dsi:fastutil-core:8.5.19", "https://repo1.maven.org/maven2"],
  ["com.unascribed:ears-api:1.4.7", "https://repo.sleeping.town"],
  ["com.unascribed:ears-common:1.4.7", "https://repo.sleeping.town"],
  ["net.fabricmc:sponge-mixin:0.17.5+mixin.0.8.7", "https://maven.fabricmc.net"],
  ["io.github.llamalad7:mixinextras-common:0.5.5", "https://repo1.maven.org/maven2"],
  [
    "com.github.bawnorton.mixinsquared:mixinsquared-common:0.3.3",
    "https://cdn.fox2code.com/maven",
  ],
  ["com.fox2code:ReBuild:1.1.0", "https://cdn.fox2code.com/maven"],
  ["com.fox2code.FoxEvents:core:1.3.1", "https://cdn.fox2code.com/maven"],
  ["com.fox2code:FoxFlexVer:1.1.0", "https://cdn.fox2code.com/maven"],
  ["xyz.wagyourtail.jvmdowngrader:jvmdowngrader:1.3.6", "https://repo1.maven.org/maven2"],
  [
    "xyz.wagyourtail.jvmdowngrader:jvmdowngrader-java-api:1.3.6",
    "https://repo1.maven.org/maven2",
  ],
  ["net.silveros:reindev-slim:2.9_03", "https://cdn.fox2code.com/files/reindev-slim-2.9_03.jar"],
  ["blue.endless:jankson:2.0.0-SNAPSHOT-43", "https://repo.sleeping.town"],
  ["com.moulberry:mixinconstraints:1.1.0", "https://repo1.maven.org/maven2"],
  ["org.fusesource.jansi:jansi:2.4.3", "https://repo1.maven.org/maven2"],
  [
    "maven.modrinth:spark:1.10.187-fabric",
    "https://cdn.modrinth.com/data/l6YH9Als/versions/e3hsPc1o/spark-1.10.187-fabric.jar",
  ],
]);

describe("foxLoaderRuntimeFiles", () => {
  const files = foxLoaderRuntimeFiles("2.0-alpha40");

  it("covers every library and the ReIndev jar FoxLoader 2.0-alpha40 fetches on its first start", () => {
    expect(files.map((file) => file.name)).toEqual([...ALPHA40_REPOSITORIES.keys()]);
  });

  it("fetches each file from the repository FoxLoader names, or from where it redirects", () => {
    for (const file of files) {
      const repository = ALPHA40_REPOSITORIES.get(file.name) ?? "";
      expect(file.url).toBe(
        repository.endsWith(".jar")
          ? repository
          : `${repository}/${dependencyHelperPostUrl(file.name)}`,
      );
    }
  });

  it("keeps each file on the path DependencyHelper resolves under the libraries folder", () => {
    for (const file of files) {
      expect(foxLoaderLibraryPath(file.name)).toBe(dependencyHelperPostUrl(file.name));
    }
    expect(foxLoaderLibraryPath("net.silveros:reindev-slim:2.9_03")).toBe(
      "net/silveros/reindev-slim/2.9_03/reindev-slim-2.9_03.jar",
    );
    expect(new Set(files.map((file) => foxLoaderLibraryPath(file.name))).size).toBe(
      files.length,
    );
  });

  it("pins every file to the sha256 FoxLoader checks and to its size", () => {
    for (const file of files) {
      expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(file.size).toBeGreaterThan(0);
    }
    expect(files.find((file) => file.name.startsWith("net.silveros:"))?.sha256).toBe(
      "05acb17ba6a4d4e4354fbc6ce49fe84bc489e08c16e75d9e6d8599d44a74f188",
    );
  });

  it("downloads over https only", () => {
    const urls = files.map((file) => new URL(file.url));
    expect(urls.every((url) => url.protocol === "https:")).toBe(true);
    expect([...new Set(urls.map((url) => url.hostname))].sort()).toEqual([
      "cdn.fox2code.com",
      "cdn.modrinth.com",
      "maven.fabricmc.net",
      "repo.sleeping.town",
      "repo1.maven.org",
    ]);
  });

  it("knows nothing about another FoxLoader version, which keeps fetching its own", () => {
    expect(foxLoaderRuntimeFiles("2.0-alpha39")).toEqual([]);
    expect(foxLoaderRuntimeFiles("3.0")).toEqual([]);
    expect(foxLoaderRuntimeFiles(undefined)).toEqual([]);
    expect(foxLoaderRuntimeFiles("constructor")).toEqual([]);
  });
});

describe("foxLoaderLibraryPath", () => {
  it("refuses names that are not group:artifact:version or that climb out of the folder", () => {
    for (const name of ["a:b", "a:b:c:d", "a:..:c", "a:b:../c", "a/b:c:d", ":b:c", "a:b: c"]) {
      expect(() => foxLoaderLibraryPath(name)).toThrow(/Invalid FoxLoader library name/);
    }
  });
});
