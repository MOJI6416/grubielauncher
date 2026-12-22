import { describe, expect, it } from "vitest";

import {
  applyUpdates,
  collectUnavailable,
  collectUpdatable,
  isCheckableProject,
  planQuickInstall,
  toLocalProject,
  UpdateState,
} from "./updates";
import {
  DependencyType,
  ILocalProject,
  IProject,
  IVersion as ModVersion,
  IVersionDependency,
  ProjectType,
  Provider,
} from "@/types/ModManager";

function version(overrides: Partial<ModVersion> = {}): ModVersion {
  return {
    id: "v1",
    name: "1.0.0",
    dependencies: [],
    downloads: 0,
    files: [
      {
        filename: `${overrides.id ?? "v1"}.jar`,
        size: 1,
        sha1: "sha",
        url: "https://example.test/mod.jar",
        isServer: true,
        isClient: true,
      },
    ],
    ...overrides,
  };
}

function localMod(overrides: Partial<ILocalProject> = {}): ILocalProject {
  return {
    id: "id",
    provider: Provider.MODRINTH,
    title: "Title",
    description: "desc",
    projectType: ProjectType.MOD,
    iconUrl: null,
    url: "",
    version: { id: "v1", dependencies: [], files: [] },
    ...overrides,
  };
}

function project(overrides: Partial<IProject> = {}): IProject {
  return {
    id: "p1",
    provider: Provider.MODRINTH,
    title: "Project",
    description: "desc",
    projectType: ProjectType.MOD,
    iconUrl: null,
    url: "",
    versions: [],
    gallery: [],
    body: "",
    ...overrides,
  };
}

describe("isCheckableProject", () => {
  it("accepts remote providers only", () => {
    expect(isCheckableProject(localMod({ provider: Provider.MODRINTH }))).toBe(true);
    expect(isCheckableProject(localMod({ provider: Provider.CURSEFORGE }))).toBe(true);
    expect(isCheckableProject(localMod({ provider: Provider.LOCAL }))).toBe(false);
    expect(isCheckableProject(localMod({ provider: Provider.OTHER }))).toBe(false);
  });
});

describe("collect helpers", () => {
  const states = new Map<string, UpdateState>([
    ["a", { status: "update", latest: version() }],
    ["b", { status: "current", latest: version() }],
    ["c", { status: "unavailable", latest: null }],
  ]);

  it("splits updatable and unavailable keys", () => {
    expect([...collectUpdatable(states)]).toEqual(["a"]);
    expect([...collectUnavailable(states)]).toEqual(["c"]);
  });
});

describe("toLocalProject", () => {
  it("maps a catalog project and version into an installed entry", () => {
    const result = toLocalProject(project(), version({ id: "v5" }));

    expect(result.id).toBe("p1");
    expect(result.version?.id).toBe("v5");
    expect(result.version?.files[0].localPath).toBeUndefined();
    expect(result.version?.files[0].disabled).toBeUndefined();
  });

  it("stamps when the version was put in place", () => {
    const result = toLocalProject(project(), version(), {
      updatedAt: "2026-09-24T10:00:00.000Z",
    });

    expect(result.updatedAt).toBe("2026-09-24T10:00:00.000Z");
    expect(Date.parse(toLocalProject(project(), version()).updatedAt ?? "")).not.toBeNaN();
  });

  it("keeps the disabled flag when asked", () => {
    const result = toLocalProject(project(), version(), { disabled: true });
    expect(result.version?.files.every((file) => file.disabled)).toBe(true);
  });

  it("maps dependencies down to titles and ids", () => {
    const dependency: IVersionDependency = {
      projectId: "dep",
      versionId: null,
      relationType: DependencyType.REQUIRED,
      project: project({ id: "dep", title: "Fabric API" }),
    };

    const result = toLocalProject(project(), version({ dependencies: [dependency] }));

    expect(result.version?.dependencies).toEqual([
      { title: "Fabric API", projectId: "dep", relationType: DependencyType.REQUIRED },
    ]);
  });
});

describe("applyUpdates", () => {
  it("replaces only the versions that have an update", () => {
    const mods = [localMod({ id: "a" }), localMod({ id: "b" })];
    const { mods: next, updated } = applyUpdates(
      mods,
      new Map([[`${Provider.MODRINTH}:a`, version({ id: "v9" })]]),
      new Set(),
    );

    expect(updated).toBe(1);
    expect(next[0].version?.id).toBe("v9");
    expect(next[1]).toBe(mods[1]);
  });

  it("keeps the disabled state of an updated mod", () => {
    const { mods: next } = applyUpdates(
      [localMod({ id: "a" })],
      new Map([[`${Provider.MODRINTH}:a`, version()]]),
      new Set([`${Provider.MODRINTH}:a`]),
    );

    expect(next[0].version?.files.every((file) => file.disabled)).toBe(true);
  });
});

describe("planQuickInstall", () => {
  const fabricApi = project({ id: "api", title: "Fabric API" });

  function fetchers(map: Record<string, ModVersion[]>) {
    return {
      fetchVersions: async (item: IProject) => map[item.id] ?? [],
      fetchDependencies: async (_item: IProject, deps: IVersionDependency[]) => deps,
    };
  }

  it("adds the root project", async () => {
    const plan = await planQuickInstall(
      project(),
      [],
      fetchers({ p1: [version({ id: "v1" })] }),
    );

    expect(plan.rootMissingVersion).toBe(false);
    expect(plan.added.map((item) => item.id)).toEqual(["p1"]);
  });

  it("marks only the project the player chose", async () => {
    const root = project({ id: "root", title: "Root" });
    const plan = await planQuickInstall(
      root,
      [],
      {
        fetchVersions: async (item) => [
          version({
            id: `${item.id}-v`,
            files: [],
            dependencies:
              item.id === "root"
                ? [
                    {
                      projectId: "api",
                      versionId: null,
                      relationType: DependencyType.REQUIRED,
                      project: fabricApi,
                    },
                  ]
                : [],
          }),
        ],
        fetchDependencies: async (_project, deps) => deps,
      },
      { standalone: true },
    );

    expect(plan.added.map((mod) => [mod.id, mod.standalone])).toEqual([
      ["root", true],
      ["api", undefined],
    ]);
  });

  it("walks required dependencies breadth-first", async () => {
    const dependency: IVersionDependency = {
      projectId: "api",
      versionId: null,
      relationType: DependencyType.REQUIRED,
      project: fabricApi,
    };

    const plan = await planQuickInstall(
      project(),
      [],
      fetchers({
        p1: [version({ id: "v1", dependencies: [dependency] })],
        api: [version({ id: "apiv1" })],
      }),
    );

    expect(plan.added.map((item) => item.id)).toEqual(["p1", "api"]);
  });

  it("installs only the root with the chosen loader when dependencies are off", async () => {
    const dependency: IVersionDependency = {
      projectId: "api",
      versionId: null,
      relationType: DependencyType.REQUIRED,
      project: fabricApi,
    };

    const plan = await planQuickInstall(
      project(),
      [],
      fetchers({
        p1: [version({ id: "v1", dependencies: [dependency] })],
        api: [version({ id: "apiv1" })],
      }),
      { loader: "fabric", dependencies: false },
    );

    expect(plan.added.map((item) => item.id)).toEqual(["p1"]);
    expect(plan.added[0].loader).toBe("fabric");
    expect(plan.skippedDependencies).toBe(true);
  });

  it("skips optional and incompatible dependencies", async () => {
    const optional: IVersionDependency = {
      projectId: "api",
      versionId: null,
      relationType: DependencyType.OPTIONAL,
      project: fabricApi,
    };

    const plan = await planQuickInstall(
      project(),
      [],
      fetchers({ p1: [version({ dependencies: [optional] })], api: [version()] }),
    );

    expect(plan.added.map((item) => item.id)).toEqual(["p1"]);
  });

  it("skips what is already installed, by id and by title", async () => {
    const dependency: IVersionDependency = {
      projectId: "api",
      versionId: null,
      relationType: DependencyType.REQUIRED,
      project: fabricApi,
    };

    const plan = await planQuickInstall(
      project(),
      [localMod({ id: "unrelated", title: "Fabric API" })],
      fetchers({ p1: [version({ dependencies: [dependency] })], api: [version()] }),
    );

    expect(plan.added.map((item) => item.id)).toEqual(["p1"]);
  });

  it("flags a root without a compatible version", async () => {
    const plan = await planQuickInstall(project(), [], fetchers({}));

    expect(plan.added).toHaveLength(0);
    expect(plan.rootMissingVersion).toBe(true);
  });

  it("does not loop on circular dependencies", async () => {
    const toApi: IVersionDependency = {
      projectId: "api",
      versionId: null,
      relationType: DependencyType.REQUIRED,
      project: fabricApi,
    };
    const toRoot: IVersionDependency = {
      projectId: "p1",
      versionId: null,
      relationType: DependencyType.REQUIRED,
      project: project(),
    };

    const plan = await planQuickInstall(
      project(),
      [],
      fetchers({
        p1: [version({ dependencies: [toApi] })],
        api: [version({ id: "apiv1", dependencies: [toRoot] })],
      }),
    );

    expect(plan.added.map((item) => item.id)).toEqual(["p1", "api"]);
  });

  it("skips a dependency whose file another catalog already installed", async () => {
    const dependency: IVersionDependency = {
      projectId: "api",
      versionId: null,
      relationType: DependencyType.REQUIRED,
      project: fabricApi,
    };
    const installed = localMod({
      id: "P7dR8mSH",
      title: "FAPI",
      version: {
        id: "mr",
        dependencies: [],
        files: [
          {
            filename: "apiv1.jar",
            size: 1,
            url: "",
            sha1: "",
            isServer: true,
          },
        ],
      },
    });

    const plan = await planQuickInstall(
      project(),
      [installed],
      fetchers({
        p1: [version({ id: "v1", dependencies: [dependency] })],
        api: [version({ id: "apiv1" })],
      }),
    );

    expect(plan.added.map((item) => item.id)).toEqual(["p1"]);
  });

  it("lets the picker choose a dependency version for the version that needs it", async () => {
    const dependency: IVersionDependency = {
      projectId: "api",
      versionId: null,
      relationType: DependencyType.REQUIRED,
      project: fabricApi,
    };
    const calls: [string[], string | undefined][] = [];

    const plan = await planQuickInstall(project(), [], {
      ...fetchers({
        p1: [version({ id: "v2", dependencies: [dependency] })],
        api: [version({ id: "api-new" }), version({ id: "api-old" })],
      }),
      pickVersion: async (versions, requiredBy) => {
        calls.push([versions.map((item) => item.id), requiredBy?.id]);
        return requiredBy ? versions[versions.length - 1] : undefined;
      },
    });

    expect(calls).toEqual([
      [["v2"], undefined],
      [["api-new", "api-old"], "v2"],
    ]);
    expect(plan.added.map((item) => item.version?.id)).toEqual(["v2", "api-old"]);
  });

  it("passes an explicit parent version to the picker", async () => {
    const parents: (string | undefined)[] = [];

    await planQuickInstall(
      fabricApi,
      [],
      {
        ...fetchers({ api: [version({ id: "apiv1" })] }),
        pickVersion: async (versions, requiredBy) => {
          parents.push(requiredBy?.id);
          return versions[0];
        },
      },
      { requiredBy: version({ id: "chosen" }) },
    );

    expect(parents).toEqual(["chosen"]);
  });

  it("installs the newest release, not a newer beta", async () => {
    const plan = await planQuickInstall(
      project(),
      [],
      fetchers({
        p1: [
          version({ id: "0.9.3-beta.4", releaseType: "beta" }),
          version({ id: "0.9.2", releaseType: "release" }),
          version({ id: "0.9.1", releaseType: "release" }),
        ],
      }),
    );

    expect(plan.added[0].version?.id).toBe("0.9.2");
  });

  it("follows a wider update channel", async () => {
    const plan = await planQuickInstall(
      project(),
      [],
      fetchers({
        p1: [
          version({ id: "alpha", releaseType: "alpha" }),
          version({ id: "beta", releaseType: "beta" }),
          version({ id: "release", releaseType: "release" }),
        ],
      }),
      { channel: "beta" },
    );

    expect(plan.added[0].version?.id).toBe("beta");
  });

  it("falls back to the most stable version the channel does not cover", async () => {
    const plan = await planQuickInstall(
      project(),
      [],
      fetchers({
        p1: [
          version({ id: "alpha", releaseType: "alpha" }),
          version({ id: "beta-new", releaseType: "beta" }),
          version({ id: "beta-old", releaseType: "beta" }),
        ],
      }),
    );

    expect(plan.added[0].version?.id).toBe("beta-new");
  });

  it("offers the picker only versions of the channel", async () => {
    const seen: string[][] = [];

    await planQuickInstall(project(), [], {
      ...fetchers({
        p1: [
          version({ id: "beta", releaseType: "beta" }),
          version({ id: "release", releaseType: "release" }),
        ],
      }),
      pickVersion: async (versions) => {
        seen.push(versions.map((item) => item.id));
        return versions[0];
      },
    });

    expect(seen).toEqual([["release"]]);
  });

  it("names a required dependency that has no version for this game", async () => {
    const proxLib = project({ id: "prox", title: "ProxLib" });
    const toProx: IVersionDependency = {
      projectId: "prox",
      versionId: null,
      relationType: DependencyType.REQUIRED,
      project: proxLib,
    };
    const toApi: IVersionDependency = {
      projectId: "api",
      versionId: null,
      relationType: DependencyType.REQUIRED,
      project: fabricApi,
    };

    const plan = await planQuickInstall(
      project(),
      [],
      fetchers({
        p1: [version({ id: "v1", dependencies: [toProx, toApi] })],
        api: [version({ id: "apiv1", dependencies: [toProx] })],
      }),
    );

    expect(plan.added.map((item) => item.id)).toEqual(["p1", "api"]);
    expect(plan.missingDependencies.map((item) => item.id)).toEqual(["prox"]);
    expect(plan.rootMissingVersion).toBe(false);
  });

  it("counts a missing root as a missing dependency when a parent needs it", async () => {
    const plan = await planQuickInstall(fabricApi, [], fetchers({}), {
      requiredBy: version({ id: "parent" }),
    });

    expect(plan.rootMissingVersion).toBe(true);
    expect(plan.missingDependencies.map((item) => item.id)).toEqual(["api"]);
  });

  it("does not report a missing root as a dependency", async () => {
    const plan = await planQuickInstall(project(), [], fetchers({}));

    expect(plan.missingDependencies).toEqual([]);
  });
});
