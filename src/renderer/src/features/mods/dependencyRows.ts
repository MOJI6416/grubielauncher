import {
  DependencyType,
  type ILocalProject,
  type IProject,
  type IVersionDependency,
} from "@/types/ModManager";
import { entryKey } from "./entries";
import type { DeclaredRelation, ModRelations } from "./modRelations";
import { displayTitle } from "./titles";

export type DependencyGroup =
  | "required"
  | "optional"
  | "incompatible"
  | "requiredBy";

export type DependencyState = "installed" | "willInstall" | "missing" | "embedded";

export interface DependencyRow {
  key: string;
  group: DependencyGroup;
  title: string;
  iconUrl: string | null;
  state: DependencyState;
  installed?: ILocalProject;
  project?: IProject;
}

export const DEPENDENCY_GROUPS: DependencyGroup[] = [
  "required",
  "optional",
  "incompatible",
  "requiredBy",
];

const GROUP_OF: Partial<Record<DependencyType, DependencyGroup>> = {
  [DependencyType.REQUIRED]: "required",
  [DependencyType.EMBEDDED]: "required",
  [DependencyType.OPTIONAL]: "optional",
  [DependencyType.INCOMPATIBLE]: "incompatible",
};

function titleKey(title: string): string {
  return `title:${displayTitle(title).trim().toLowerCase()}`;
}

export function dependencyRows({
  declared,
  relations,
  findInstalled,
  isInstalled,
}: {
  declared: IVersionDependency[];
  relations: ModRelations | null;
  findInstalled: (project: IProject) => ILocalProject | undefined;
  isInstalled: boolean;
}): DependencyRow[] {
  const rows: DependencyRow[] = [];
  const seen = new Set<string>();

  const missingState = (group: DependencyGroup): DependencyState =>
    group === "required" && !isInstalled ? "willInstall" : "missing";

  const add = (row: DependencyRow, aliases: string[]) => {
    const keys = [row.key, ...aliases];
    if (keys.some((key) => seen.has(key))) return;
    keys.forEach((key) => seen.add(key));
    rows.push(row);
  };

  for (const dependency of declared) {
    const project = dependency.project;
    const group = GROUP_OF[dependency.relationType];
    if (!project || !group) continue;

    const installed = findInstalled(project);
    const key = installed
      ? entryKey(installed.provider, installed.id)
      : entryKey(project.provider, project.id);
    add(
      {
        key,
        group,
        title: project.title,
        iconUrl: project.iconUrl ?? installed?.iconUrl ?? null,
        state:
          dependency.relationType === DependencyType.EMBEDDED
            ? "embedded"
            : installed
              ? "installed"
              : missingState(group),
        installed,
        project,
      },
      [entryKey(project.provider, project.id), titleKey(project.title)],
    );
  }

  if (relations) {
    const local = (mod: ILocalProject, group: DependencyGroup) =>
      add(
        {
          key: entryKey(mod.provider, mod.id),
          group,
          title: mod.title,
          iconUrl: mod.iconUrl,
          state: "installed",
          installed: mod,
        },
        [titleKey(mod.title)],
      );
    const declaredLocal = (item: DeclaredRelation, group: DependencyGroup) =>
      item.mod
        ? local(item.mod, group)
        : add(
            {
              key: titleKey(item.title),
              group,
              title: item.title,
              iconUrl: null,
              state: missingState(group),
            },
            [],
          );

    relations.requires.forEach((mod) => local(mod, "required"));
    relations.optional.forEach((item) => declaredLocal(item, "optional"));
    relations.conflicts.forEach((item) => declaredLocal(item, "incompatible"));
    relations.embedded.forEach((id) =>
      add(
        {
          key: titleKey(id),
          group: "required",
          title: id,
          iconUrl: null,
          state: "embedded",
        },
        [],
      ),
    );
  }

  const ordered = DEPENDENCY_GROUPS.flatMap((group) =>
    rows.filter((row) => row.group === group),
  );

  return relations
    ? [
        ...ordered,
        ...relations.requiredBy.map((mod) => ({
          key: `by:${entryKey(mod.provider, mod.id)}`,
          group: "requiredBy" as const,
          title: mod.title,
          iconUrl: mod.iconUrl,
          state: "installed" as const,
          installed: mod,
        })),
      ]
    : ordered;
}
