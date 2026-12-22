import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DependencyType,
  ProjectType,
  Provider,
  type ILocalProject,
} from "@/types/ModManager";

const folder = vi.hoisted(() => ({ files: [] as string[] }));

vi.hoisted(() => {
  vi.stubGlobal("window", {
    api: {
      path: { join: async (...parts: string[]) => parts.join("/") },
      fs: {
        pathExists: async () => true,
        readdir: async () => folder.files,
      },
      modManager: { ptToFolder: async () => "mods" },
    },
  });
});

import { filesToSync, requiredItems } from "./requiredFiles";

function mod(id: string, requires: string[] = []): ILocalProject {
  return {
    id,
    provider: Provider.MODRINTH,
    title: id,
    description: "",
    projectType: ProjectType.MOD,
    iconUrl: null,
    url: "",
    version: {
      id: `${id}-v1`,
      files: [
        {
          filename: `${id}.jar`,
          size: 1,
          sha1: "",
          url: "",
          isServer: true,
          isClient: true,
        },
      ],
      dependencies: requires.map((projectId) => ({
        title: projectId,
        projectId,
        relationType: DependencyType.REQUIRED,
      })),
    },
  };
}

const api = mod("fabric-api");
const lib = mod("placeholder-api", ["fabric-api"]);
const menu = mod("modmenu", ["placeholder-api"]);
const sodium = mod("sodium");

describe("requiredItems", () => {
  it("follows requirements through other libraries", () => {
    expect(requiredItems([api, lib, menu, sodium], [menu])).toEqual([api, lib]);
  });
});

describe("filesToSync", () => {
  beforeEach(() => {
    folder.files = [];
  });

  it("brings back a library whose file was deleted by hand", async () => {
    folder.files = ["placeholder-api.jar"];
    expect(
      await filesToSync("pack", [api, lib, sodium], [api, lib, sodium, menu]),
    ).toEqual(["modmenu.jar", "fabric-api.jar"]);
  });

  it("leaves other mods deleted by hand alone", async () => {
    folder.files = ["fabric-api.jar.disabled", "placeholder-api.jar"];
    expect(
      await filesToSync("pack", [api, lib, sodium], [api, lib, sodium, menu]),
    ).toEqual(["modmenu.jar"]);
  });

  it("brings nothing back when a mod is only removed or pinned", async () => {
    expect(await filesToSync("pack", [api, lib, menu], [api, lib])).toEqual([]);
    expect(
      await filesToSync(
        "pack",
        [api, lib, menu],
        [api, lib, { ...menu, pinned: true }],
      ),
    ).toEqual(["modmenu.jar"]);
  });

  it("brings the libraries of a mod that is downloaded again", async () => {
    const mods = [api, lib, menu];
    expect(await filesToSync("pack", mods, mods, [menu])).toEqual([
      "modmenu.jar",
      "fabric-api.jar",
      "placeholder-api.jar",
    ]);
  });
});
