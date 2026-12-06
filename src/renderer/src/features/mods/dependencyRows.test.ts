import { describe, expect, it } from "vitest";
import {
  DependencyType,
  type ILocalProject,
  type IProject,
  type IVersionDependency,
  ProjectType,
  Provider,
} from "@/types/ModManager";
import { dependencyRows } from "./dependencyRows";
import type { ModRelations } from "./modRelations";

function project(id: string, title: string): IProject {
  return {
    id,
    title,
    description: "",
    projectType: ProjectType.MOD,
    iconUrl: `https://cdn/${id}.png`,
    versions: [],
    provider: Provider.MODRINTH,
    url: "",
    gallery: [],
    body: "",
  };
}

function local(id: string, title: string): ILocalProject {
  return {
    id,
    title,
    description: "",
    projectType: ProjectType.MOD,
    iconUrl: null,
    url: "",
    provider: Provider.MODRINTH,
    version: { id: `${id}-v`, files: [], dependencies: [] },
  };
}

function dep(item: IProject, relationType: DependencyType): IVersionDependency {
  return { projectId: item.id, versionId: null, project: item, relationType };
}

const none: ModRelations = {
  requires: [],
  requiredBy: [],
  optional: [],
  embedded: [],
  conflicts: [],
};

const summary = (rows: ReturnType<typeof dependencyRows>) =>
  rows.map((row) => `${row.group}:${row.title}:${row.state}`);

describe("dependencyRows", () => {
  const api = project("api", "Fabric API");
  const lib = project("lib", "BCLib");
  const emi = project("emi", "EMI");
  const opti = project("opti", "OptiFabric");

  it("marks required mods of a catalog mod as installed or installed along", () => {
    const rows = dependencyRows({
      declared: [
        dep(api, DependencyType.REQUIRED),
        dep(lib, DependencyType.REQUIRED),
        dep(emi, DependencyType.OPTIONAL),
        dep(opti, DependencyType.INCOMPATIBLE),
      ],
      relations: null,
      findInstalled: (item) =>
        item.id === "api" ? local("api", "Fabric API") : undefined,
      isInstalled: false,
    });

    expect(summary(rows)).toEqual([
      "required:Fabric API:installed",
      "required:BCLib:willInstall",
      "optional:EMI:missing",
      "incompatible:OptiFabric:missing",
    ]);
  });

  it("shows a missing required mod of an installed mod as missing", () => {
    const rows = dependencyRows({
      declared: [dep(lib, DependencyType.REQUIRED)],
      relations: none,
      findInstalled: () => undefined,
      isInstalled: true,
    });

    expect(summary(rows)).toEqual(["required:BCLib:missing"]);
  });

  it("lists each mod once when the catalog and the instance both know it", () => {
    const installedApi = local("api", "Fabric API");
    const rows = dependencyRows({
      declared: [dep(api, DependencyType.REQUIRED), dep(emi, DependencyType.OPTIONAL)],
      relations: {
        ...none,
        requires: [installedApi],
        optional: [{ title: "EMI" }, { title: "Trinkets" }],
        embedded: ["mixinextras"],
        requiredBy: [local("end", "BetterEnd")],
      },
      findInstalled: (item) => (item.id === "api" ? installedApi : undefined),
      isInstalled: true,
    });

    expect(summary(rows)).toEqual([
      "required:Fabric API:installed",
      "required:mixinextras:embedded",
      "optional:EMI:missing",
      "optional:Trinkets:missing",
      "requiredBy:BetterEnd:installed",
    ]);
    expect(rows[0].iconUrl).toBe("https://cdn/api.png");
    expect(rows[0].installed).toBe(installedApi);
  });

  it("skips declared dependencies whose mod could not be loaded", () => {
    const rows = dependencyRows({
      declared: [
        { projectId: "x", versionId: null, project: null, relationType: DependencyType.REQUIRED },
      ],
      relations: null,
      findInstalled: () => undefined,
      isInstalled: false,
    });

    expect(rows).toEqual([]);
  });
});
