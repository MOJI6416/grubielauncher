import {
  DependencyType,
  ILocalProject,
  IProject,
  IVersion as ModVersion,
  IVersionDependency,
  ProjectType,
  Provider,
} from "@/types/ModManager";
import type { Loader } from "@/types/Loader";
import type { TSettings } from "@/types/Settings";
import {
  DEFAULT_UPDATE_CHANNEL,
  resolveUpdateChannel,
  type UpdateChannel,
} from "@/shared/updateChannel";
import { Version } from "@renderer/classes/Version";
import { Mods } from "@renderer/classes/Mods";
import { checkBlockedMods } from "@renderer/utilities/blockedMods";
import {
  buildInstalledIndex,
  findInstalledProject,
} from "@renderer/utilities/mod";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import {
  planQuickInstall,
  toLocalProject,
  type QuickInstallFetchers,
} from "@renderer/features/mods/updates";
import { sharedTagLoader } from "@renderer/features/mods/catalogLoader";
import { entryKey } from "@renderer/features/mods/entries";
import { forgetAllModFiles } from "@renderer/features/mods/modFiles";
import {
  filesToSync,
  itemsWithoutFile,
} from "@renderer/features/mods/requiredFiles";
import { bumpInstanceDataRevision } from "@renderer/features/instances/instanceRevision";
import { readServerConf } from "@renderer/features/instances/serverConf";

const api = window.api;

export const INSTALL_BLOCKED = "catalog-install-blocked";

export type InstallOutcome =
  | {
      status: "installed";
      added: ILocalProject[];
      missingDependencies: IProject[];
    }
  | { status: "already" }
  | { status: "noVersion" };

export function instanceFetchers(instance: Version): QuickInstallFetchers {
  const conf = instance.version;
  const loader = conf.loader.name;

  return {
    fetchVersions: async (project: IProject) => {
      const request = (target: Loader) =>
        api.modManager
          .getVersions(project.provider, project.id, {
            loader: target,
            version: conf.version.id,
            projectType: project.projectType,
            modUrl: project.url,
          })
          .catch(ignoreFailure)
          .then((list) => list ?? []);

      const versions = await request(loader || "vanilla");
      const fallback = sharedTagLoader(
        loader,
        loader || "vanilla",
        project.projectType,
      );
      return versions.length > 0 || !fallback ? versions : request(fallback);
    },
    fetchDependencies: async (
      project: IProject,
      deps: IVersionDependency[],
    ) =>
      (await api.modManager
        .getDependencies(project.provider, project.id, deps)
        .catch(ignoreFailure)) ?? [],
  };
}

export function findInInstance(
  instance: Version,
  project: Pick<IProject, "provider" | "id" | "title" | "projectType">,
): ILocalProject | undefined {
  return findInstalledProject(
    buildInstalledIndex(instance.version.loader.mods ?? []),
    project,
  );
}

export async function findWithoutFile(
  instance: Version,
  project: Pick<IProject, "provider" | "id" | "title" | "projectType">,
): Promise<ILocalProject | undefined> {
  const installed = findInInstance(instance, project);
  if (!installed) return undefined;
  const [absent] = await itemsWithoutFile(instance.versionPath, [installed]);
  return absent;
}

export async function planInstallInto(
  instance: Version,
  project: IProject,
  versionId?: string,
  globalChannel: UpdateChannel = DEFAULT_UPDATE_CHANNEL,
): Promise<InstallOutcome> {
  const mods = instance.version.loader.mods ?? [];
  if (findInInstance(instance, project)) {
    const absent = await findWithoutFile(instance, project);
    return absent
      ? { status: "installed", added: [absent], missingDependencies: [] }
      : { status: "already" };
  }

  const fetchers = instanceFetchers(instance);
  const channel = resolveUpdateChannel({
    instance: instance.version.updateChannel,
    global: globalChannel,
    gameVersionType: instance.version.version.type,
  });

  if (versionId) {
    const versions = await fetchers.fetchVersions(project);
    const explicit = versions.find((item) => item.id === versionId);
    if (explicit) {
      const local = toLocalProject(project, explicit, {
        disabled: false,
        standalone: true,
      });
      let next = [...mods, local];
      const added = [local];
      const missingDependencies: IProject[] = [];
      const required = (explicit.dependencies ?? []).filter(
        (dep) => dep.relationType === DependencyType.REQUIRED && dep.project,
      );
      for (const dep of required) {
        if (!dep.project) continue;
        if (findInstalledProject(buildInstalledIndex(next), dep.project)) {
          continue;
        }
        const plan = await planQuickInstall(dep.project, next, fetchers, {
          requiredBy: explicit,
          channel,
        });
        next = [...next, ...plan.added];
        added.push(...plan.added);
        missingDependencies.push(...plan.missingDependencies);
      }
      return { status: "installed", added, missingDependencies };
    }
  }

  const plan = await planQuickInstall(project, mods, fetchers, {
    channel,
    standalone: true,
  });
  if (plan.added.length === 0) {
    return plan.rootMissingVersion
      ? { status: "noVersion" }
      : { status: "already" };
  }
  return {
    status: "installed",
    added: plan.added,
    missingDependencies: plan.missingDependencies,
  };
}

export async function commitInstallInto(
  instance: Version,
  added: ILocalProject[],
  settings: TSettings,
): Promise<void> {
  const conf = instance.version;
  const previous = conf.loader.mods ?? [];
  const known = new Set(previous.map((mod) => entryKey(mod.provider, mod.id)));
  const checked = await checkBlockedMods(
    [
      ...previous,
      ...added.filter((mod) => !known.has(entryKey(mod.provider, mod.id))),
    ],
    instance.versionPath,
  );
  if (checked.blockedMods.length > 0) throw new Error(INSTALL_BLOCKED);

  conf.loader.mods = checked.mods;
  try {
    const server = await readServerConf(instance);
    await new Mods(settings, conf, server).check({
      changedFiles: await filesToSync(
        instance.versionPath,
        previous,
        checked.mods,
        added,
      ),
      downloadReasons: Object.fromEntries(
        added.map((mod, index) => [
          mod.id,
          index === 0 ? "standalone" : "dependency",
        ]),
      ),
    });
    if (!(await instance.save())) throw new Error("version save failed");
  } catch (error) {
    conf.loader.mods = previous;
    throw error;
  }

  forgetAllModFiles(instance.versionPath);
  bumpInstanceDataRevision();
}

export function isCatalogProvider(
  provider: Provider,
): provider is Provider.MODRINTH | Provider.CURSEFORGE {
  return provider === Provider.MODRINTH || provider === Provider.CURSEFORGE;
}

export const INSTALLABLE_TYPES = new Set<ProjectType>([
  ProjectType.MOD,
  ProjectType.RESOURCEPACK,
  ProjectType.SHADER,
  ProjectType.DATAPACK,
]);

export function pickModpackVersion(
  versions: ModVersion[],
  versionId?: string,
): ModVersion | undefined {
  return (
    (versionId && versions.find((item) => item.id === versionId)) ||
    versions[0]
  );
}
