import {
  DependencyType,
  ILocalProject,
  IProject,
  IVersion as ModVersion,
  IVersionDependency,
  Provider,
} from "@/types/ModManager";
import { Loader } from "@/types/Loader";
import {
  allowsReleaseType,
  channelRank,
  DEFAULT_UPDATE_CHANNEL,
  type UpdateChannel,
} from "@/shared/updateChannel";
import { normalizeProjectTitle, sharesFile } from "@renderer/utilities/mod";
import { applyDisabledState, entryKey } from "./entries";

export type UpdateStatus = "current" | "update" | "unavailable" | "unknown";

export interface UpdateState {
  status: UpdateStatus;
  latest: ModVersion | null;
}

export function isCheckableProject(mod: ILocalProject): boolean {
  return mod.provider === Provider.CURSEFORGE ||
    mod.provider === Provider.MODRINTH
    ? Boolean(mod.id)
    : false;
}

export function collectUpdatable(
  states: ReadonlyMap<string, UpdateState>,
): Set<string> {
  const keys = new Set<string>();
  for (const [key, state] of states) {
    if (state.status === "update") keys.add(key);
  }
  return keys;
}

export function collectUnavailable(
  states: ReadonlyMap<string, UpdateState>,
): Set<string> {
  const keys = new Set<string>();
  for (const [key, state] of states) {
    if (state.status === "unavailable") keys.add(key);
  }
  return keys;
}

export function toLocalDependencies(deps: IVersionDependency[]) {
  return deps.map((dep) => ({
    title: dep.project?.title || "",
    projectId: dep.projectId ? String(dep.projectId) : undefined,
    relationType: dep.relationType,
  }));
}

export function toLocalProject(
  project: Pick<
    IProject,
    "title" | "description" | "projectType" | "iconUrl" | "url" | "provider" | "id"
  >,
  version: ModVersion,
  options: {
    disabled?: boolean;
    keepLocalPath?: boolean;
    updatedAt?: string;
    loader?: Loader;
    standalone?: boolean;
  } = {},
): ILocalProject {
  const files = version.files.map((file) => ({
    filename: file.filename,
    size: file.size,
    isServer: file.isServer,
    isClient: file.isClient,
    url: file.url,
    sha1: file.sha1,
    localPath: options.keepLocalPath ? file.localPath : undefined,
  }));

  return {
    title: project.title,
    description: project.description,
    projectType: project.projectType,
    iconUrl: project.iconUrl,
    url: project.url,
    provider: project.provider,
    id: project.id,
    version: {
      id: version.id,
      files: applyDisabledState(files, options.disabled === true),
      dependencies: toLocalDependencies(version.dependencies ?? []),
    },
    updatedAt: options.updatedAt ?? new Date().toISOString(),
    ...(options.loader ? { loader: options.loader } : {}),
    ...(options.standalone ? { standalone: true } : {}),
  };
}

export function applyUpdates(
  mods: ILocalProject[],
  updates: ReadonlyMap<string, ModVersion>,
  disabledKeys: ReadonlySet<string>,
): { mods: ILocalProject[]; updated: number } {
  let updated = 0;

  const next = mods.map((mod) => {
    const key = entryKey(mod.provider, mod.id);
    const version = updates.get(key);
    if (!version) return mod;

    updated += 1;
    return toLocalProject(mod, version, {
      disabled: disabledKeys.has(key),
      loader: mod.loader,
      standalone: mod.standalone,
    });
  });

  return { mods: next, updated };
}

export interface QuickInstallFetchers {
  fetchVersions: (project: IProject) => Promise<ModVersion[]>;
  fetchDependencies: (
    project: IProject,
    deps: IVersionDependency[],
  ) => Promise<IVersionDependency[]>;
  pickVersion?: (
    versions: ModVersion[],
    requiredBy?: ModVersion,
  ) => Promise<ModVersion | undefined>;
}

export interface QuickInstallPlan {
  added: ILocalProject[];
  rootMissingVersion: boolean;
  skippedDependencies: boolean;
  missingDependencies: IProject[];
}

export function channelVersions(
  versions: ModVersion[],
  channel: UpdateChannel,
): ModVersion[] {
  const allowed = versions.filter((item) =>
    allowsReleaseType(channel, item.releaseType),
  );
  if (allowed.length > 0) return allowed;

  const stablest = Math.min(
    ...versions.map((item) => channelRank(item.releaseType)),
  );
  return versions.filter((item) => channelRank(item.releaseType) === stablest);
}

export async function planQuickInstall(
  root: IProject,
  installed: ILocalProject[],
  fetchers: QuickInstallFetchers,
  options: {
    loader?: Loader;
    dependencies?: boolean;
    requiredBy?: ModVersion;
    channel?: UpdateChannel;
    standalone?: boolean;
  } = {},
): Promise<QuickInstallPlan> {
  const withDependencies = options.dependencies !== false;
  const channel = options.channel ?? DEFAULT_UPDATE_CHANNEL;
  let skippedDependencies = false;

  const seenIds = new Set(
    installed.map((mod) => entryKey(mod.provider, mod.id)),
  );
  const seenTitles = new Set(
    installed.map((mod) => normalizeProjectTitle(mod.title)).filter(Boolean),
  );

  const isHandled = (project: IProject) => {
    const title = normalizeProjectTitle(project.title);
    return (
      seenIds.has(entryKey(project.provider, project.id)) ||
      (!!title && seenTitles.has(title))
    );
  };

  const added: ILocalProject[] = [];
  const queue: { project: IProject; requiredBy?: ModVersion }[] = [
    { project: root, requiredBy: options.requiredBy },
  ];
  let rootMissingVersion = false;
  const missingDependencies: IProject[] = [];

  while (queue.length) {
    const { project, requiredBy } = queue.shift()!;
    if (isHandled(project)) continue;

    const versions = channelVersions(
      await fetchers.fetchVersions(project),
      channel,
    );
    const latest =
      (await fetchers.pickVersion?.(versions, requiredBy)) ?? versions[0];

    if (!latest) {
      if (project.id === root.id && project.provider === root.provider) {
        rootMissingVersion = true;
      }
      if (requiredBy) missingDependencies.push(project);
      seenIds.add(entryKey(project.provider, project.id));
      continue;
    }

    if (
      !withDependencies &&
      latest.dependencies?.some(
        (dep) => dep.relationType === DependencyType.REQUIRED,
      )
    ) {
      skippedDependencies = true;
    }

    const candidate = toLocalProject(project, latest, {
      disabled: false,
      loader: options.loader,
    });
    if ([...installed, ...added].some((mod) => sharesFile(mod, candidate))) {
      seenIds.add(entryKey(project.provider, project.id));
      continue;
    }

    const dependencies =
      withDependencies && latest.dependencies?.length
        ? await fetchers.fetchDependencies(project, latest.dependencies)
        : (latest.dependencies ?? []);

    added.push(
      toLocalProject(
        project,
        { ...latest, dependencies },
        {
          disabled: false,
          loader: options.loader,
          standalone: options.standalone === true && project === root,
        },
      ),
    );

    seenIds.add(entryKey(project.provider, project.id));
    const title = normalizeProjectTitle(project.title);
    if (title) seenTitles.add(title);

    for (const dep of withDependencies ? dependencies : []) {
      if (dep.relationType !== DependencyType.REQUIRED) continue;
      if (!dep.project) continue;
      if (isHandled(dep.project)) continue;
      queue.push({ project: dep.project, requiredBy: latest });
    }
  }

  return { added, rootMissingVersion, skippedDependencies, missingDependencies };
}
