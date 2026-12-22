import { describe, expect, it, vi } from "vitest";
import type { TFunction } from "i18next";
import {
  ILocalProject,
  IProject,
  ProjectType,
  Provider,
} from "@/types/ModManager";

vi.stubGlobal("window", { api: {} });

import {
  type ContentActionContext,
  type ContentActionSections,
  detailContentActions,
  rowContentActions,
} from "./contentActions";
import { type ContentEntry, fromCatalogProject } from "./entries";

const installed = {
  id: "sodium-modrinth",
  provider: Provider.MODRINTH,
  title: "Sodium",
  description: "",
  projectType: ProjectType.MOD,
  iconUrl: null,
  url: "https://modrinth.com/mod/sodium",
  version: {
    id: "v1",
    dependencies: [],
    files: [
      { filename: "sodium.jar", size: 1, sha1: "", url: "", isServer: false },
    ],
  },
} as ILocalProject;

const project = {
  id: "394468",
  provider: Provider.CURSEFORGE,
  title: "Sodium",
  description: "",
  projectType: ProjectType.MOD,
  iconUrl: null,
  url: "https://www.curseforge.com/minecraft/mc-mods/sodium",
  versions: [],
  gallery: [],
  body: "",
} as IProject;

function contextWith(
  overrides: Partial<ContentActionContext> = {},
): ContentActionContext {
  return {
    t: ((key: string) => key) as unknown as TFunction,
    canEdit: true,
    isBusy: false,
    isEnabled: () => true,
    canToggle: () => true,
    hasUpdate: () => false,
    hasFile: () => true,
    isFileMissing: () => false,
    groups: null,
    canFindCulprit: false,
    onUpdate: vi.fn(),
    onSetEnabled: vi.fn(),
    onSetPinned: vi.fn(),
    onMoveToGroup: vi.fn(),
    onCreateGroup: vi.fn(),
    onSaveToSet: vi.fn(),
    onFindCulprit: vi.fn(),
    onDelete: vi.fn(),
    onRestore: vi.fn(),
    onInstall: vi.fn(),
    onFetch: vi.fn(),
    onOpenPage: vi.fn(),
    onShowFile: vi.fn(),
    ...overrides,
  };
}

function find(sections: ContentActionSections, id: string) {
  return sections.flat().find((action) => action.id === id);
}

function catalogMenu(context: ContentActionContext, entry: ContentEntry) {
  return rowContentActions(context, entry, [entry], false);
}

describe("catalog row menu", () => {
  it("deletes the installed copy even when it came from the other catalog", () => {
    const context = contextWith();
    const menu = catalogMenu(context, fromCatalogProject(project, installed));

    expect(find(menu, "install")).toBeUndefined();
    find(menu, "delete")?.onSelect?.();

    const [[target]] = vi.mocked(context.onDelete).mock.calls[0];
    expect(target.key).toBe(`${Provider.MODRINTH}:sodium-modrinth`);
    expect(target.installed).toBe(installed);
  });

  it("offers to install again when the file is gone from the folder", () => {
    const context = contextWith({ isFileMissing: () => true });
    const menu = catalogMenu(context, fromCatalogProject(project, installed));

    find(menu, "install")?.onSelect?.();

    expect(context.onFetch).toHaveBeenCalledOnce();
    expect(context.onInstall).not.toHaveBeenCalled();
    expect(find(menu, "delete")).toBeDefined();
  });

  it("only installs a project the instance does not have", () => {
    const context = contextWith();
    const menu = catalogMenu(context, fromCatalogProject(project, null));

    expect(find(menu, "delete")).toBeUndefined();
    find(menu, "install")?.onSelect?.();
    expect(context.onInstall).toHaveBeenCalledOnce();
  });

  it("changes nothing in an instance that cannot be edited", () => {
    const menu = catalogMenu(
      contextWith({ canEdit: false }),
      fromCatalogProject(project, installed),
    );

    expect(find(menu, "delete")).toBeUndefined();
    expect(find(menu, "install")).toBeUndefined();
    expect(find(menu, "page")).toBeDefined();
  });
});

describe("library menu", () => {
  it("still opens the page and the file in an instance that cannot be edited", () => {
    const entry = fromCatalogProject(project, installed);
    const menu = rowContentActions(
      contextWith({ canEdit: false, hasFile: () => true }),
      entry,
      [entry],
      true,
    );

    expect(menu.flat().map((item) => item.id)).toEqual(["page", "file"]);
  });
});

describe("detail menu", () => {
  it("shows the file of the installed copy", () => {
    const context = contextWith();
    const sections = detailContentActions(
      context,
      fromCatalogProject(project, installed),
      { isFavorite: false },
    );

    find(sections, "file")?.onSelect?.();

    const [target] = vi.mocked(context.onShowFile).mock.calls[0];
    expect(target.fileName).toBe("sodium.jar");
    expect(target.provider).toBe(Provider.MODRINTH);
  });
});
